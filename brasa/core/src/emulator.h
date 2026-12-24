#pragma once
#include <atomic>
#include <condition_variable>
#include <map>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include "../include/brasa.h"
#include "cpu.h"
#include "loader.h"
#include "memory.h"

namespace brasa {
constexpr u64 kForever = ~0ull;

// Uma thread do console. Espera por "objetos do despachante": estruturas na
// memória do console com o tipo no byte 0 e o estado de sinal no byte 4.
struct Thread {
  Cpu cpu;
  u32 id = 0, object = 0, stack = 0, pcr = 0, tls = 0;
  bool suspended = false, done = false, waiting = false, wait_all = false;
  std::vector<u32> wait_objects;
  u64 deadline = kForever;
};

struct Emulator;
using HleFn = void (*)(Emulator&, Cpu&);
struct Export { const char* name; HleFn fn; };

struct FileHandle { std::vector<u8> data; u64 pos = 0; };
struct Handle { u32 object = 0; std::shared_ptr<FileHandle> file; };

struct Emulator {
  Emulator();
  ~Emulator();

  bool load(const std::string& path);
  bool start();
  void run_loop();

  // --- threads e sincronização
  Thread* create_thread(u32 entry, u64 arg0, u64 arg1, u32 stack_size, bool suspended);
  Thread& current() { return *current_; }
  void end_thread(Thread& t, u32 code);
  u32 new_object(u8 type, s32 signal, u32 size = 0x20);
  u32 add_handle(Handle h) { u32 id = next_handle_ += 4; handles_[id] = std::move(h); return id; }
  Handle* find_handle(u32 id) { auto it = handles_.find(id); return it == handles_.end() ? nullptr : &it->second; }
  bool close_handle(u32 id) { return handles_.erase(id) != 0; }
  // Põe a thread atual para dormir até um dos objetos sinalizar ou o prazo acabar.
  void wait(std::vector<u32> objects, bool all, u64 deadline);
  void retry_later(Cpu& c) { c.npc = c.pc; c.yield(); }  // repete a chamada na próxima vez
  Thread* thread_by_object(u32 object);

  // --- saída
  void log(const char* fmt, ...) __attribute__((format(printf, 2, 3)));
  void exit_title(const char* why);
  void present(u32 fetch, u32 front, u32 width, u32 height);
  std::string host_path(std::string guest) const;  // vazio se for inválido

  static u64 now_ns();
  static u64 system_time();  // unidades de 100 ns desde 1601
  u64 parse_timeout(u32 ptr);

  Memory mem;
  CodeCache code;
  Image image;
  std::string game_dir;
  std::vector<Export> exports;  // índice = número da chamada no opcode 1
  std::array<bool, 1024> tls_used{};
  u32 kernel_page = 0, module_handle = 0;

  std::atomic<brasa_status> status{BRASA_IDLE};
  std::atomic<bool> stop_requested{false}, paused{false};
  std::atomic<u64> instructions{0}, frames{0};
  std::atomic<u32> thread_count{0};

  std::mutex pad_mutex;
  struct { bool connected = false; brasa_pad pad{}; u32 packet = 0; } pads[4];

  std::mutex frame_mutex;
  std::vector<u32> frame;
  u32 frame_w = 0, frame_h = 0;
  u64 frame_serial = 0, next_vblank = 0;

  std::mutex text_mutex;
  std::string log_text, error;

 private:
  bool link_imports();
  bool try_wake(Thread& t, u64 now);
  bool signaled(u32 object, const Thread& t);
  void consume(u32 object, Thread& t);
  void idle(u64 until);

  std::vector<std::unique_ptr<Thread>> threads_;
  std::unordered_map<u32, Handle> handles_;
  Thread* current_ = nullptr;
  u32 next_handle_ = 0xF8000000, next_thread_id_ = 1;
  u32 return_stub_ = 0, trampoline_ = 0;
  u32 object_page_ = 0, object_used_ = 0;
  std::thread host_;
  std::mutex idle_mutex_;
  std::condition_variable idle_cv_;
  friend struct ::brasa_emu;
 public:
  void wake_host() { idle_cv_.notify_all(); }
  void join() { if (host_.joinable()) host_.join(); }
};

const Export* find_export(const std::string& library, u32 ordinal);
u32 export_variable(Emulator& e, const std::string& library, u32 ordinal);  // 0 se não existir

// Decodifica uma imagem da GPU para RGBA8888. "fetch" são as 6 palavras da
// textura. Devolve false se o formato não for conhecido.
bool decode_surface(const Memory& mem, const u32 fetch[6], u32 address, u32 width, u32 height, std::vector<u32>& out);
u32 tiled_offset_2d(u32 x, u32 y, u32 width);  // em pixels de 32 bits
}  // namespace brasa
