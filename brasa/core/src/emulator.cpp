#include "emulator.h"
#include <algorithm>
#include <chrono>
#include <cstdarg>
#include <filesystem>
#include <fstream>
#include <iterator>

namespace brasa {
using namespace std::chrono;
static constexpr s64 kSlice = 50000;  // instruções por vez de cada thread
static constexpr u32 kPcrSize = 0x400, kThreadObjectSize = 0xAB0;
static constexpr u32 kHyperReturn = 0;  // índice reservado: a thread voltou da função inicial

u64 Emulator::now_ns() { return u64(duration_cast<nanoseconds>(steady_clock::now().time_since_epoch()).count()); }
u64 Emulator::system_time() {
  return u64(duration_cast<nanoseconds>(system_clock::now().time_since_epoch()).count()) / 100 + 116444736000000000ull;
}
static u64 timebase() { return Emulator::now_ns() / 20; }  // 50 MHz

static void hypercall(Cpu& c, u32 index) {
  auto& e = *static_cast<Emulator*>(c.user);
  if (index >= e.exports.size()) return c.fault("chamada de sistema inválida %u", index);
  e.exports[index].fn(e, c);
}
static void thread_returned(Emulator& e, Cpu& c) { e.end_thread(e.current(), u32(c.gpr[3])); }

Emulator::Emulator() { exports.push_back({"fim da thread", thread_returned}); }
Emulator::~Emulator() { stop_requested = true; wake_host(); join(); }

void Emulator::log(const char* fmt, ...) {
  char buf[1024];
  va_list ap; va_start(ap, fmt); vsnprintf(buf, sizeof buf, fmt, ap); va_end(ap);
  std::lock_guard lock(text_mutex);
  if (log_text.size() > 256 * 1024) log_text.erase(0, 128 * 1024);
  log_text += buf;
}

bool Emulator::load(const std::string& path) {
  auto fail = [&](std::string why) { std::lock_guard lock(text_mutex); error = std::move(why); return false; };
  if (status != BRASA_IDLE || !threads_.empty()) return fail("Já existe um programa carregado.");
  if (!mem.ok()) return fail("O sistema não liberou memória para o emulador.");
  std::ifstream in(path, std::ios::binary);
  if (!in) return fail("Não foi possível abrir o arquivo.");
  std::vector<u8> file((std::istreambuf_iterator<char>(in)), {});
  image = load_xex(file, mem);
  if (!image.error.empty()) return fail(image.error);
  size_t slash = path.rfind('/');
  game_dir = slash == std::string::npos ? "." : path.substr(0, slash);

  kernel_page = mem.alloc(0x10000, 0x20000000, 0x30000000);
  if (!kernel_page) return fail("Não há memória para carregar este programa.");
  return_stub_ = kernel_page;
  mem.write<u32>(return_stub_, 1u << 26 | kHyperReturn);
  module_handle = kernel_page + 0x100;  // descrição do módulo: base, tamanho e cabeçalho
  mem.write<u32>(module_handle + 0x1C, image.base);
  mem.write<u32>(module_handle + 0x24, image.size);
  mem.write<u32>(module_handle + 0x58, image.header_address);
  mem.write<u32>(kernel_page + 0x200, module_handle);
  if (!link_imports()) return fail("Este programa importa funções demais.");
  if (!create_thread(image.entry, 0, 0, image.stack_size, false)) return fail("Não há memória para a thread principal.");
  return true;
}

static void missing_export(Emulator& e, Cpu& c) {
  const char* name = e.exports[load_be<u32>(e.mem.fast(c.pc, 4)) & 0x3FFFFFF].name;
  e.log("Função do sistema não emulada: %s\n", name);
  c.gpr[3] = 0xC0000002;  // STATUS_NOT_IMPLEMENTED
}

bool Emulator::link_imports() {
  // Os nomes das funções desconhecidas precisam durar tanto quanto a tabela.
  static std::mutex names_mutex;
  static std::map<std::string, int> names;
  // Cada função aparece duas vezes: o ponteiro (tratado como variável) e o desvio.
  std::map<std::pair<std::string, u32>, u32> thunks;
  for (const Import& im : image.imports) if (im.function) thunks[{im.library, im.ordinal}] = im.address;
  for (const Import& im : image.imports) {
    char label[96]; snprintf(label, sizeof label, "%s #%u", im.library.c_str(), im.ordinal);
    if (im.function) {
      const Export* ex = find_export(im.library, im.ordinal);
      if (exports.size() >= 0x10000) return false;
      if (ex) exports.push_back(*ex);
      else {
        std::lock_guard lock(names_mutex);
        exports.push_back({names.emplace(label, 0).first->first.c_str(), missing_export});
      }
      mem.write<u32>(im.address, 1u << 26 | u32(exports.size() - 1));
      mem.write<u32>(im.address + 4, 0x4E800020);  // blr
    } else {
      auto thunk = thunks.find({im.library, im.ordinal});
      u32 v = thunk != thunks.end() ? thunk->second : export_variable(*this, im.library, im.ordinal);
      if (!v) { log("Variável do sistema não emulada: %s\n", label); v = kernel_page + 0x8000; }
      mem.write<u32>(im.address, v);
    }
  }
  code.invalidate(image.base, image.size);
  return true;
}

u32 Emulator::new_object(u8 type, s32 signal, u32 size) {
  size = (size + 15) & ~15u;
  if (!object_page_ || object_used_ + size > 0x10000) {
    object_page_ = mem.alloc(0x10000, 0x20000000, 0x30000000);
    object_used_ = 0;
    if (!object_page_) return 0;
  }
  u32 at = object_page_ + object_used_;
  object_used_ += size;
  mem.write<u8>(at, type);
  mem.write<u32>(at + 4, u32(signal));
  return at;
}

Thread* Emulator::create_thread(u32 entry, u64 a0, u64 a1, u32 stack_size, bool suspended) {
  auto t = std::make_unique<Thread>();
  stack_size = std::clamp((stack_size + 0xFFFF) & ~0xFFFFu, 0x10000u, 16u << 20);
  u32 tls_size = image.tls_slots * 4 + image.tls_data_size;
  t->stack = mem.alloc(stack_size, 0x70000000, 0x7F000000);
  t->object = new_object(6, 0, kThreadObjectSize);
  u32 block = mem.alloc(kPcrSize + tls_size, 0x20000000, 0x30000000);
  if (!t->stack || !t->object || !block) return nullptr;
  t->id = next_thread_id_++;
  t->pcr = block;
  t->tls = block + kPcrSize;
  if (image.tls_raw_size) {
    std::vector<u8> raw(image.tls_raw_size);
    if (mem.copy_out(raw.data(), image.tls_raw, u32(raw.size()))) mem.copy_in(t->tls + image.tls_slots * 4, raw.data(), u32(raw.size()));
  }
  u32 top = t->stack + stack_size;
  mem.write<u32>(t->pcr + 0x00, t->tls);
  mem.write<u32>(t->pcr + 0x30, t->pcr);
  mem.write<u32>(t->pcr + 0x70, top);
  mem.write<u32>(t->pcr + 0x74, t->stack);
  mem.write<u32>(t->pcr + 0x100, t->object);
  mem.write<u8>(t->pcr + 0x10C, u8(t->id % 6));
  mem.write<u32>(t->object + 0x5C, top);
  mem.write<u32>(t->object + 0x60, t->stack);
  mem.write<u32>(t->object + 0x14C, t->id);

  Cpu& c = t->cpu;
  c.mem = &mem; c.code = &code; c.hyper = hypercall; c.timebase = timebase; c.user = this;
  c.pc = entry; c.lr = return_stub_;
  c.gpr[1] = top - 0x100; c.gpr[3] = a0; c.gpr[4] = a1; c.gpr[13] = t->pcr;
  t->suspended = suspended;
  threads_.push_back(std::move(t));
  thread_count++;
  return threads_.back().get();
}

void Emulator::end_thread(Thread& t, u32 code_) {
  mem.write<u32>(t.object + 0x7C, code_);
  mem.write<u32>(t.object + 4, 1);  // quem espera pela thread acorda
  t.done = true;
  t.cpu.yield();
}
Thread* Emulator::thread_by_object(u32 object) {
  for (auto& t : threads_) if (t->object == object) return t.get();
  return nullptr;
}
void Emulator::exit_title(const char* why) {
  log("%s\n", why);
  status = BRASA_EXITED;
  current_->cpu.yield();
}

// Tipos: 0 evento manual, 1 evento automático, 2 mutex, 5 semáforo, 6 thread.
bool Emulator::signaled(u32 obj, const Thread& t) {
  if (mem.read<u8>(obj) == 2) { u32 owner = mem.read<u32>(obj + 0x18); return !owner || owner == t.object; }
  return s32(mem.read<u32>(obj + 4)) > 0;
}
void Emulator::consume(u32 obj, Thread& t) {
  switch (mem.read<u8>(obj)) {
    case 1: mem.write<u32>(obj + 4, 0); break;
    case 5: mem.write<u32>(obj + 4, mem.read<u32>(obj + 4) - 1); break;
    case 2: mem.write<u32>(obj + 0x18, t.object); mem.write<u32>(obj + 0x10, mem.read<u32>(obj + 0x10) + 1); break;
  }
}
void Emulator::wait(std::vector<u32> objects, bool all, u64 deadline) {
  Thread& t = *current_;
  t.wait_objects = std::move(objects); t.wait_all = all; t.deadline = deadline; t.waiting = true;
  if (!try_wake(t, now_ns())) t.cpu.yield();
}
bool Emulator::try_wake(Thread& t, u64 now) {
  size_t hits = 0, first = 0;
  for (size_t k = 0; k < t.wait_objects.size(); k++)
    if (signaled(t.wait_objects[k], t) && hits++ == 0) first = k;
  if (hits && (!t.wait_all || hits == t.wait_objects.size())) {
    if (t.wait_all) for (u32 o : t.wait_objects) consume(o, t);
    else consume(t.wait_objects[first], t);
    t.cpu.gpr[3] = t.wait_all ? 0 : first;
  } else if (now >= t.deadline) {
    t.cpu.gpr[3] = t.wait_objects.empty() ? 0 : 0x102;  // STATUS_TIMEOUT
  } else return false;
  t.waiting = false;
  return true;
}
u64 Emulator::parse_timeout(u32 ptr) {
  if (!ptr) return kForever;
  s64 v = s64(mem.read<u64>(ptr));
  if (v > 0) v = -std::max<s64>(0, v - s64(system_time()));  // instante absoluto
  return now_ns() + std::min<u64>(u64(-v), 1ull << 56) * 100;
}

bool Emulator::start() {
  if (threads_.empty() || status != BRASA_IDLE) return false;
  status = BRASA_RUNNING;
  next_vblank = now_ns();
  host_ = std::thread([this] { run_loop(); });
  return true;
}
void Emulator::idle(u64 until) {
  // No máximo 2 ms, para reagir rápido a pausa, parada e novos sinais.
  u64 now = now_ns();
  if (until <= now) return;
  std::unique_lock lock(idle_mutex_);
  idle_cv_.wait_for(lock, nanoseconds(std::min<u64>(until - now, 2000000)));
}

// Escalonador cooperativo: as threads do console se revezam em uma do host.
void Emulator::run_loop() {
  size_t next = 0;
  while (!stop_requested && status == BRASA_RUNNING) {
    if (paused) { idle(kForever); continue; }
    std::erase_if(threads_, [&](auto& t) {
      if (!t->done) return false;
      mem.release(t->stack); mem.release(t->pcr);
      thread_count--;
      return true;
    });
    if (threads_.empty()) { log("O programa terminou.\n"); status = BRASA_EXITED; break; }

    u64 now = now_ns(), soonest = kForever;
    Thread* pick = nullptr;
    bool blocked_forever = true;
    for (size_t k = 0; k < threads_.size(); k++) {
      Thread& t = *threads_[(next + k) % threads_.size()];
      if (t.suspended) continue;
      if (t.waiting && !try_wake(t, now)) {
        soonest = std::min(soonest, t.deadline);
        blocked_forever &= t.deadline == kForever;
        continue;
      }
      pick = &t;
      next = (next + k + 1) % threads_.size();
      break;
    }
    if (!pick) {
      if (blocked_forever) {
        std::lock_guard lock(text_mutex);
        error = "Todas as threads do programa ficaram esperando para sempre.";
        status = BRASA_FAULTED;
        break;
      }
      idle(soonest);
      continue;
    }
    current_ = pick;
    Cpu& c = pick->cpu;
    u64 before = c.icount;
    c.resv = false;
    c.run(kSlice);
    instructions += c.icount - before;
    if (c.stop == Stop::Fault) {
      log("Falha na thread %u, PC 0x%08X, LR 0x%08X: %s\n", pick->id, c.pc, u32(c.lr), c.fault_msg);
      std::lock_guard lock(text_mutex);
      error = c.fault_msg;
      status = BRASA_FAULTED;
    }
  }
}

// O console não diferencia maiúsculas de minúsculas nos nomes; o iOS diferencia.
static bool same_name(const std::string& a, const std::string& b) {
  return a.size() == b.size() && std::equal(a.begin(), a.end(), b.begin(), [](char x, char y) { return tolower(u8(x)) == tolower(u8(y)); });
}
static std::string find_entry(const std::string& dir, const std::string& name) {
  std::error_code ec;
  if (std::filesystem::exists(dir + "/" + name, ec)) return dir + "/" + name;
  for (std::filesystem::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec))
    if (same_name(it->path().filename().string(), name)) return it->path().string();
  return {};
}

std::string Emulator::host_path(std::string p) const {
  std::replace(p.begin(), p.end(), '\\', '/');
  std::string low = p;
  for (char& ch : low) if (ch >= 'A' && ch <= 'Z') ch += 32;
  bool found = false;
  for (const char* pre : {"game:", "d:", "/device/cdrom0", "/?\?/d:", "/?\?/game:"}) {
    if (low.rfind(pre, 0) == 0) { p.erase(0, strlen(pre)); found = true; break; }
  }
  if (!found) return {};
  // Nunca sai da pasta do jogo: ".." é recusado.
  std::string out = game_dir, part;
  for (size_t k = 0; k <= p.size(); k++) {
    if (k < p.size() && p[k] != '/') { part += p[k]; continue; }
    if (part == "..") return {};
    if (!part.empty() && part != ".") {
      out = find_entry(out, part);
      if (out.empty()) return {};
    }
    part.clear();
  }
  std::error_code ec;
  return std::filesystem::is_regular_file(out, ec) ? out : std::string();
}
}  // namespace brasa

// --------------------------------------------------------------------- API em C
struct brasa_emu { brasa::Emulator e; };
using brasa::u32; using brasa::u64;

brasa_emu* brasa_create(void) { return new brasa_emu; }
void brasa_destroy(brasa_emu* emu) { delete emu; }
bool brasa_load(brasa_emu* emu, const char* path) { return emu->e.load(path); }
bool brasa_start(brasa_emu* emu) { return emu->e.start(); }
void brasa_set_paused(brasa_emu* emu, bool p) { emu->e.paused = p; emu->e.wake_host(); }
brasa_status brasa_get_status(brasa_emu* emu) { return emu->e.status; }
const char* brasa_get_error(brasa_emu* emu) {
  static thread_local std::string copy;
  std::lock_guard lock(emu->e.text_mutex);
  copy = emu->e.error;
  return copy.c_str();
}
void brasa_get_stats(brasa_emu* emu, brasa_stats* out) {
  *out = {emu->e.instructions, emu->e.frames, emu->e.thread_count, emu->e.mem.used_bytes()};
}
void brasa_set_pad(brasa_emu* emu, uint32_t user, bool connected, const brasa_pad* pad) {
  if (user >= 4) return;
  std::lock_guard lock(emu->e.pad_mutex);
  auto& p = emu->e.pads[user];
  brasa_pad next = pad ? *pad : brasa_pad{};
  if (p.connected != connected || memcmp(&p.pad, &next, sizeof next)) p.packet++;
  p.connected = connected; p.pad = next;
}
bool brasa_copy_frame(brasa_emu* emu, uint64_t* serial, void* dst, size_t cap, uint32_t* w, uint32_t* h) {
  std::lock_guard lock(emu->e.frame_mutex);
  size_t n = emu->e.frame.size() * 4;
  if (!n || *serial == emu->e.frame_serial || n > cap) return false;
  memcpy(dst, emu->e.frame.data(), n);
  *serial = emu->e.frame_serial; *w = emu->e.frame_w; *h = emu->e.frame_h;
  return true;
}
size_t brasa_take_log(brasa_emu* emu, char* dst, size_t cap) {
  std::lock_guard lock(emu->e.text_mutex);
  size_t n = std::min(cap, emu->e.log_text.size());
  memcpy(dst, emu->e.log_text.data(), n);
  emu->e.log_text.erase(0, n);
  return n;
}
