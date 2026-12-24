#pragma once
#include <array>
#include <memory>
#include <vector>
#include "common.h"
#include "memory.h"

namespace brasa {
struct Cpu;
using Handler = void (*)(Cpu&, u32);

// Guarda cada página de 4 KB já decodificada (tratador + instrução), para não
// pagar a decodificação toda vez que o mesmo código roda.
class CodeCache {
 public:
  struct Page { Handler fn[1024]; u32 raw[1024]; };
  CodeCache() : pages_(1u << 20) {}
  Page* get(u32 pc, const Memory& mem) {
    auto& p = pages_[pc >> 12];
    return LIKELY(p != nullptr) ? p.get() : build(pc, mem);
  }
  void invalidate(u32 ea, u32 size);
 private:
  Page* build(u32 pc, const Memory& mem);
  std::vector<std::unique_ptr<Page>> pages_;
  std::vector<std::unique_ptr<Page>> retired_;  // liberadas só fora da execução
  friend struct Cpu;
};

enum class Stop : u8 { None, Yield, Fault };

struct Cpu {
  V128 vr[128];
  u64 gpr[32];
  double fpr[32];
  u64 lr, ctr;
  u32 cr, pc, npc;
  u8 ca, ov, so;
  bool sf;              // MSR[SF]: os jogos rodam em 32 bits (false)
  bool vscr_nj, vscr_sat;
  u32 fpscr, vrsave;
  bool resv; u32 resv_ea; u64 resv_val;
  s64 budget; u64 icount;
  Stop stop;
  char fault_msg[160];
  Memory* mem;
  CodeCache* code;
  u64 (*timebase)();
  void (*hyper)(Cpu&, u32);    // chamadas do sistema emuladas (opcode 1)
  void (*syscall)(Cpu&);       // instrução "sc"
  void* user;

  Cpu();
  void run(s64 instructions);  // para antes em caso de falha ou yield()
  void yield() { stop = Stop::Yield; halt(); }
  void fault(const char* fmt, ...) __attribute__((format(printf, 2, 3)));

  template <class T> T read(u32 ea) {
    if (u8* p = mem->fast(ea, sizeof(T)); LIKELY(p != nullptr)) return load_be<T>(p);
    if (!mem->mapped(ea, sizeof(T))) { bad_access(ea, false); return 0; }
    return mem->read<T>(ea);
  }
  template <class T> void write(u32 ea, T v) {
    if (u8* p = mem->fast(ea, sizeof(T)); LIKELY(p != nullptr)) return store_be<T>(p, v);
    if (!mem->mapped(ea, sizeof(T))) return bad_access(ea, true);
    mem->write<T>(ea, v);
  }
  void set_cr(int field, u32 v) { int s = 28 - 4 * field; cr = (cr & ~(0xFu << s)) | (v << s); }

 private:
  void halt() { icount -= budget > 0 ? budget : 0; budget = 0; }
  void bad_access(u32 ea, bool write);
};

Handler decode(u32 insn);
Handler decode_vmx(u32 insn);     // opcodes 4, 5 e 6
Handler decode_vmx_mem(u32 xo);   // leituras e gravações vetoriais do opcode 31
Handler decode_fp(u32 insn);      // opcodes 59 e 63
}  // namespace brasa
