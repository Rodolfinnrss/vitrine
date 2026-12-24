// Interpretador PowerPC: inteiros, desvios, memória e controle.
#include <cstdarg>
#include <cstdio>
#include "cpu.h"
#include "fields.h"

namespace brasa {

// ---------------------------------------------------------------- CPU e cache
Cpu::Cpu() { memset(static_cast<void*>(this), 0, sizeof *this); vscr_nj = true; }

void Cpu::fault(const char* fmt, ...) {
  if (stop == Stop::Fault) return;  // a primeira falha é a que interessa
  va_list ap; va_start(ap, fmt);
  vsnprintf(fault_msg, sizeof fault_msg, fmt, ap);
  va_end(ap);
  npc = pc;
  stop = Stop::Fault;
  halt();
}
void Cpu::bad_access(u32 ea, bool write) {
  if (ea >= 0x7FC80000 && ea < 0x7FD00000)
    fault("acesso aos registradores da GPU (0x%08X), ainda não emulados", ea);
  else
    fault("%s em endereço não mapeado 0x%08X", write ? "gravação" : "leitura", ea);
}

static void op_unmapped_code(Cpu& c, u32) { c.fault("execução em endereço não mapeado 0x%08X", c.pc); }

CodeCache::Page* CodeCache::build(u32 pc, const Memory& mem) {
  auto page = std::make_unique<Page>();
  u32 base = pc & ~0xFFFu;
  const u8* src = mem.fast(base, 4096);
  if (!src) {
    static Page bad = [] { Page p; for (int i = 0; i < 1024; i++) p.fn[i] = op_unmapped_code, p.raw[i] = 0; return p; }();
    return &bad;
  }
  for (int i = 0; i < 1024; i++) {
    page->raw[i] = load_be<u32>(src + i * 4);
    page->fn[i] = decode(page->raw[i]);
  }
  return (pages_[pc >> 12] = std::move(page)).get();
}
void CodeCache::invalidate(u32 ea, u32 size) {
  if (!size) return;
  for (u64 p = ea >> 12; p <= (u64(ea) + size - 1) >> 12 && p < pages_.size(); p++)
    if (pages_[p]) retired_.push_back(std::move(pages_[p]));
}

void Cpu::run(s64 n) {
  code->retired_.clear();
  stop = Stop::None;
  budget = n;
  icount += u64(n);
  while (budget-- > 0) {
    u32 at = pc;
    CodeCache::Page* p = code->get(at, *mem);
    u32 i = (at >> 2) & 1023;
    npc = at + 4;
    p->fn[i](*this, p->raw[i]);
    pc = npc;
  }
}

// ------------------------------------------------------------------ auxiliares
static inline void set_cr0(Cpu& c, u64 v) {
  s64 s = c.sf ? s64(v) : s64(s32(v));
  c.set_cr(0, (s < 0 ? 8 : s > 0 ? 4 : 2) | c.so);
}
static inline void set_ov(Cpu& c, bool v) { c.ov = v; c.so |= u8(v); }

static inline u64 mask64(u32 mb, u32 me) {
  u64 a = ~0ull >> mb, b = ~0ull << (63 - me);
  return mb <= me ? a & b : a | b;
}
static inline u32 rotl32(u32 v, u32 n) { n &= 31; return n ? (v << n) | (v >> (32 - n)) : v; }
static inline u64 rotl64(u64 v, u32 n) { n &= 63; return n ? (v << n) | (v >> (64 - n)) : v; }

template <bool SetCA, bool HasOE>
static inline void add_carry(Cpu& c, u32 i, u64 a, u64 b, u64 ci) {
  u64 r = a + b + ci;
  if (SetCA) c.ca = c.sf ? (r < a || (ci && r == a)) : u8((u64(u32(a)) + u32(b) + ci) >> 32);
  if (HasOE && OE) set_ov(c, (((a ^ r) & (b ^ r)) >> (c.sf ? 63 : 31)) & 1);
  c.gpr[RD] = r;
  if (Rc) set_cr0(c, r);
}
static inline void logic(Cpu& c, u32 i, u64 r) { c.gpr[RA] = r; if (Rc) set_cr0(c, r); }
static inline void arith(Cpu& c, u32 i, u64 r) { c.gpr[RD] = r; if (Rc) set_cr0(c, r); }

static inline u32 ea_d(Cpu& c, u32 i) { return u32((RA ? c.gpr[RA] : 0) + SIMM); }
static inline u32 ea_ds(Cpu& c, u32 i) { return u32((RA ? c.gpr[RA] : 0) + s64(s16(i & 0xFFFC))); }
static inline u32 ea_x(Cpu& c, u32 i) { return u32((RA ? c.gpr[RA] : 0) + c.gpr[RB]); }

#define OP(name) static void name(Cpu& c, [[maybe_unused]] u32 i)

OP(op_invalid) { c.fault("instrução não suportada 0x%08X em 0x%08X", i, c.pc); }
OP(op_nop) { (void)c; }
OP(op_hyper) { if (c.hyper) c.hyper(c, i & 0x3FFFFFF); else op_invalid(c, i); }
OP(op_sc) { if (c.syscall) c.syscall(c); else c.fault("instrução sc em 0x%08X", c.pc); }

// ------------------------------------------------------- aritmética imediata
OP(op_addi)  { c.gpr[RD] = (RA ? c.gpr[RA] : 0) + SIMM; }
OP(op_addis) { c.gpr[RD] = (RA ? c.gpr[RA] : 0) + (SIMM * 65536); }
static inline void addic(Cpu& c, u32 i, u64 a, u64 ci) {
  u64 b = u64(SIMM), r = a + b + ci;
  c.ca = c.sf ? (r < a || (ci && r == a)) : u8((u64(u32(a)) + u32(b) + ci) >> 32);
  c.gpr[RD] = r;
}
OP(op_addic)   { addic(c, i, c.gpr[RA], 0); }
OP(op_addic_)  { addic(c, i, c.gpr[RA], 0); set_cr0(c, c.gpr[RD]); }
OP(op_subfic)  { addic(c, i, ~c.gpr[RA], 1); }
OP(op_mulli)   { c.gpr[RD] = c.gpr[RA] * u64(SIMM); }

template <class T> static inline void compare(Cpu& c, int f, T a, T b) {
  c.set_cr(f, (a < b ? 8 : a > b ? 4 : 2) | c.so);
}
#define CRF ((i >> 23) & 7)
#define CMPL ((i >> 21) & 1)
OP(op_cmpi)  { if (CMPL) compare<s64>(c, CRF, s64(c.gpr[RA]), SIMM); else compare<s32>(c, CRF, s32(c.gpr[RA]), s32(SIMM)); }
OP(op_cmpli) { if (CMPL) compare<u64>(c, CRF, c.gpr[RA], UIMM); else compare<u32>(c, CRF, u32(c.gpr[RA]), UIMM); }
OP(op_cmp)   { if (CMPL) compare<s64>(c, CRF, s64(c.gpr[RA]), s64(c.gpr[RB])); else compare<s32>(c, CRF, s32(c.gpr[RA]), s32(c.gpr[RB])); }
OP(op_cmpl)  { if (CMPL) compare<u64>(c, CRF, c.gpr[RA], c.gpr[RB]); else compare<u32>(c, CRF, u32(c.gpr[RA]), u32(c.gpr[RB])); }

OP(op_ori)   { c.gpr[RA] = c.gpr[RS] | UIMM; }
OP(op_oris)  { c.gpr[RA] = c.gpr[RS] | (u64(UIMM) << 16); }
OP(op_xori)  { c.gpr[RA] = c.gpr[RS] ^ UIMM; }
OP(op_xoris) { c.gpr[RA] = c.gpr[RS] ^ (u64(UIMM) << 16); }
OP(op_andi)  { c.gpr[RA] = c.gpr[RS] & UIMM; set_cr0(c, c.gpr[RA]); }
OP(op_andis) { c.gpr[RA] = c.gpr[RS] & (u64(UIMM) << 16); set_cr0(c, c.gpr[RA]); }

// ------------------------------------------------------------------- desvios
static inline bool branch_taken(Cpu& c, u32 i) {
  u32 bo = RD, bi = RA;
  bool ctr_ok = true;
  if (!(bo & 4)) {
    c.ctr--;
    bool zero = c.sf ? c.ctr == 0 : u32(c.ctr) == 0;
    ctr_ok = zero == bool(bo & 2);
  }
  return ctr_ok && ((bo & 16) || ((c.cr >> (31 - bi)) & 1) == ((bo >> 3) & 1));
}
OP(op_b) {
  s32 d = s32(i << 6) >> 6 & ~3;
  if (i & 1) c.lr = c.pc + 4;
  c.npc = (i & 2 ? 0 : c.pc) + u32(d);
}
OP(op_bc) {
  bool t = branch_taken(c, i);
  if (i & 1) c.lr = c.pc + 4;
  if (t) c.npc = (i & 2 ? 0 : c.pc) + u32(s32(s16(i & 0xFFFC)));
}
OP(op_bclr) {
  u32 target = u32(c.lr) & ~3u;
  bool t = branch_taken(c, i);
  if (i & 1) c.lr = c.pc + 4;
  if (t) c.npc = target;
}
OP(op_bcctr) {
  u32 target = u32(c.ctr) & ~3u;
  bool t = branch_taken(c, i | (4u << 21));  // bcctr nunca decrementa o CTR
  if (i & 1) c.lr = c.pc + 4;
  if (t) c.npc = target;
}

template <int Op> static void op_crlogic(Cpu& c, u32 i) {
  u32 a = (c.cr >> (31 - RA)) & 1, b = (c.cr >> (31 - RB)) & 1, r;
  switch (Op) {
    case 33: r = ~(a | b); break;   case 129: r = a & ~b; break;
    case 193: r = a ^ b; break;     case 225: r = ~(a & b); break;
    case 257: r = a & b; break;     case 289: r = ~(a ^ b); break;
    case 417: r = a | ~b; break;    default: r = a | b; break;
  }
  u32 s = 31 - RD;
  c.cr = (c.cr & ~(1u << s)) | ((r & 1) << s);
}
OP(op_mcrf) { c.set_cr(CRF, (c.cr >> (28 - 4 * ((i >> 18) & 7))) & 15); }

// ------------------------------------------------------------------ rotações
static inline u64 rlw(u32 v, u32 sh) { u64 r = rotl32(v, sh); return r | (r << 32); }
OP(op_rlwinm) { logic(c, i, rlw(u32(c.gpr[RS]), RB) & mask64(32 + MB32, 32 + ME32)); }
OP(op_rlwnm)  { logic(c, i, rlw(u32(c.gpr[RS]), u32(c.gpr[RB]) & 31) & mask64(32 + MB32, 32 + ME32)); }
OP(op_rlwimi) {
  u64 m = mask64(32 + MB32, 32 + ME32);
  logic(c, i, (rlw(u32(c.gpr[RS]), RB) & m) | (c.gpr[RA] & ~m));
}
#define SH64 (((i >> 11) & 31) | ((i & 2) << 4))
#define MB64 (((i >> 6) & 31) | (i & 0x20))
OP(op_rldicl) { logic(c, i, rotl64(c.gpr[RS], SH64) & mask64(MB64, 63)); }
OP(op_rldicr) { logic(c, i, rotl64(c.gpr[RS], SH64) & mask64(0, MB64)); }
OP(op_rldic)  { logic(c, i, rotl64(c.gpr[RS], SH64) & mask64(MB64, 63 - SH64)); }
OP(op_rldimi) { u64 m = mask64(MB64, 63 - SH64); logic(c, i, (rotl64(c.gpr[RS], SH64) & m) | (c.gpr[RA] & ~m)); }
OP(op_rldcl)  { logic(c, i, rotl64(c.gpr[RS], u32(c.gpr[RB]) & 63) & mask64(MB64, 63)); }
OP(op_rldcr)  { logic(c, i, rotl64(c.gpr[RS], u32(c.gpr[RB]) & 63) & mask64(0, MB64)); }

// ------------------------------------------------- opcode 31: lógica e contas
OP(op_and)  { logic(c, i, c.gpr[RS] & c.gpr[RB]); }
OP(op_andc) { logic(c, i, c.gpr[RS] & ~c.gpr[RB]); }
OP(op_or)   { logic(c, i, c.gpr[RS] | c.gpr[RB]); }
OP(op_orc)  { logic(c, i, c.gpr[RS] | ~c.gpr[RB]); }
OP(op_xor)  { logic(c, i, c.gpr[RS] ^ c.gpr[RB]); }
OP(op_eqv)  { logic(c, i, ~(c.gpr[RS] ^ c.gpr[RB])); }
OP(op_nor)  { logic(c, i, ~(c.gpr[RS] | c.gpr[RB])); }
OP(op_nand) { logic(c, i, ~(c.gpr[RS] & c.gpr[RB])); }
OP(op_extsb) { logic(c, i, u64(s64(s8(c.gpr[RS])))); }
OP(op_extsh) { logic(c, i, u64(s64(s16(c.gpr[RS])))); }
OP(op_extsw) { logic(c, i, u64(s64(s32(c.gpr[RS])))); }
OP(op_cntlzw) { u32 v = u32(c.gpr[RS]); logic(c, i, v ? __builtin_clz(v) : 32); }
OP(op_cntlzd) { u64 v = c.gpr[RS]; logic(c, i, v ? __builtin_clzll(v) : 64); }
OP(op_slw) { u32 n = c.gpr[RB] & 63; logic(c, i, n < 32 ? u32(c.gpr[RS]) << n : 0u); }
OP(op_srw) { u32 n = c.gpr[RB] & 63; logic(c, i, n < 32 ? u32(c.gpr[RS]) >> n : 0u); }
OP(op_sld) { u32 n = c.gpr[RB] & 127; logic(c, i, n < 64 ? c.gpr[RS] << n : 0); }
OP(op_srd) { u32 n = c.gpr[RB] & 127; logic(c, i, n < 64 ? c.gpr[RS] >> n : 0); }
static inline void sraw(Cpu& c, u32 i, u32 n) {
  s32 v = s32(c.gpr[RS]);
  s32 r = v >> (n > 31 ? 31 : n);
  c.ca = v < 0 && (n > 31 || (u32(v) & ((1u << n) - 1)));
  logic(c, i, u64(s64(r)));
}
static inline void srad(Cpu& c, u32 i, u32 n) {
  s64 v = s64(c.gpr[RS]);
  c.ca = v < 0 && (n > 63 || (u64(v) & ((1ull << n) - 1)));
  logic(c, i, u64(v >> (n > 63 ? 63 : n)));
}
OP(op_sraw)  { sraw(c, i, c.gpr[RB] & 63); }
OP(op_srawi) { sraw(c, i, RB); }
OP(op_srad)  { srad(c, i, c.gpr[RB] & 127); }
OP(op_sradi) { srad(c, i, SH64); }

OP(op_add)   { add_carry<false, true>(c, i, c.gpr[RA], c.gpr[RB], 0); }
OP(op_addc)  { add_carry<true, true>(c, i, c.gpr[RA], c.gpr[RB], 0); }
OP(op_adde)  { add_carry<true, true>(c, i, c.gpr[RA], c.gpr[RB], c.ca); }
OP(op_addze) { add_carry<true, true>(c, i, c.gpr[RA], 0, c.ca); }
OP(op_addme) { add_carry<true, true>(c, i, c.gpr[RA], ~0ull, c.ca); }
OP(op_subf)  { add_carry<false, true>(c, i, ~c.gpr[RA], c.gpr[RB], 1); }
OP(op_subfc) { add_carry<true, true>(c, i, ~c.gpr[RA], c.gpr[RB], 1); }
OP(op_subfe) { add_carry<true, true>(c, i, ~c.gpr[RA], c.gpr[RB], c.ca); }
OP(op_subfze){ add_carry<true, true>(c, i, ~c.gpr[RA], 0, c.ca); }
OP(op_subfme){ add_carry<true, true>(c, i, ~c.gpr[RA], ~0ull, c.ca); }
OP(op_neg)   { add_carry<false, true>(c, i, ~c.gpr[RA], 0, 1); }

OP(op_mullw) {
  s64 r = s64(s32(c.gpr[RA])) * s32(c.gpr[RB]);
  if (OE) set_ov(c, r != s32(r));
  arith(c, i, u64(r));
}
OP(op_mulhw)  { arith(c, i, u32(u64(s64(s32(c.gpr[RA])) * s32(c.gpr[RB])) >> 32)); }
OP(op_mulhwu) { arith(c, i, (u64(u32(c.gpr[RA])) * u32(c.gpr[RB])) >> 32); }
OP(op_mulld) {
  __int128 r = __int128(s64(c.gpr[RA])) * s64(c.gpr[RB]);
  if (OE) set_ov(c, r != s64(r));
  arith(c, i, u64(r));
}
OP(op_mulhd)  { arith(c, i, u64((__int128(s64(c.gpr[RA])) * s64(c.gpr[RB])) >> 64)); }
OP(op_mulhdu) { arith(c, i, u64((static_cast<unsigned __int128>(c.gpr[RA]) * c.gpr[RB]) >> 64)); }
template <class T, class R> static inline void divide(Cpu& c, u32 i) {
  T a = T(c.gpr[RA]), b = T(c.gpr[RB]);
  bool bad = b == 0;
  if constexpr (T(-1) < T(0)) bad = bad || (b == T(-1) && a == T(R(1) << (sizeof(T) * 8 - 1)));
  R r = bad ? 0 : R(a / b);
  if (OE) set_ov(c, bad);
  arith(c, i, r);
}
OP(op_divw)  { divide<s32, u32>(c, i); }
OP(op_divwu) { divide<u32, u32>(c, i); }
OP(op_divd)  { divide<s64, u64>(c, i); }
OP(op_divdu) { divide<u64, u64>(c, i); }

template <class S, class U> static inline bool trap_cond(u32 to, S a, S b) {
  return ((to & 16) && a < b) || ((to & 8) && a > b) || ((to & 4) && a == b) || ((to & 2) && U(a) < U(b)) || ((to & 1) && U(a) > U(b));
}
static inline void trap(Cpu& c, u32 i, bool hit) { if (hit) c.fault("o programa parou sozinho (trap 0x%08X em 0x%08X)", i, c.pc); }
OP(op_tw)  { trap(c, i, trap_cond<s32, u32>(RD, s32(c.gpr[RA]), s32(c.gpr[RB]))); }
OP(op_twi) { trap(c, i, trap_cond<s32, u32>(RD, s32(c.gpr[RA]), s32(SIMM))); }
OP(op_td)  { trap(c, i, trap_cond<s64, u64>(RD, s64(c.gpr[RA]), s64(c.gpr[RB]))); }
OP(op_tdi) { trap(c, i, trap_cond<s64, u64>(RD, s64(c.gpr[RA]), SIMM)); }

// ---------------------------------------------------- registradores especiais
OP(op_mfcr) {
  if (i & (1u << 20)) {  // mfocrf: só o campo pedido
    u32 fxm = (i >> 12) & 0xFF, m = 0;
    for (int f = 0; f < 8; f++) if (fxm & (0x80 >> f)) m |= 0xFu << (28 - 4 * f);
    c.gpr[RD] = c.cr & m;
  } else c.gpr[RD] = c.cr;
}
OP(op_mtcrf) {
  u32 fxm = (i >> 12) & 0xFF, m = 0;
  for (int f = 0; f < 8; f++) if (fxm & (0x80 >> f)) m |= 0xFu << (28 - 4 * f);
  c.cr = (c.cr & ~m) | (u32(c.gpr[RS]) & m);
}
OP(op_mcrxr) { c.set_cr(CRF, u32(c.so << 3 | c.ov << 2 | c.ca << 1)); c.so = c.ov = c.ca = 0; }
#define SPR (((i >> 16) & 31) | ((i >> 6) & 0x3E0))
OP(op_mfspr) {
  switch (SPR) {
    case 1: c.gpr[RD] = u32(c.so) << 31 | u32(c.ov) << 30 | u32(c.ca) << 29; break;
    case 8: c.gpr[RD] = c.lr; break;
    case 9: c.gpr[RD] = c.ctr; break;
    case 256: c.gpr[RD] = c.vrsave; break;
    case 268: c.gpr[RD] = c.timebase ? c.timebase() : 0; break;
    case 269: c.gpr[RD] = c.timebase ? c.timebase() >> 32 : 0; break;
    default: c.fault("leitura do registrador especial %u em 0x%08X", SPR, c.pc);
  }
}
OP(op_mtspr) {
  u64 v = c.gpr[RS];
  switch (SPR) {
    case 1: c.so = v >> 31 & 1; c.ov = v >> 30 & 1; c.ca = v >> 29 & 1; break;
    case 8: c.lr = v; break;
    case 9: c.ctr = v; break;
    case 256: c.vrsave = u32(v); break;
    default: c.fault("gravação no registrador especial %u em 0x%08X", SPR, c.pc);
  }
}
OP(op_mfmsr) { c.gpr[RD] = 0x9030; }  // EE, ME, IR e DR ligados

// ------------------------------------------------------------------- memória
using EaFn = u32 (*)(Cpu&, u32);
template <class T, class Ext, EaFn Ea, bool Upd> static void op_load(Cpu& c, u32 i) {
  u32 ea = Ea(c, i);
  T v = c.read<T>(ea);
  if (UNLIKELY(c.stop != Stop::None)) return;
  c.gpr[RD] = u64(Ext(static_cast<std::make_signed_t<T>>(v)));
  if constexpr (std::is_same_v<Ext, u64>) c.gpr[RD] = v;
  if (Upd) c.gpr[RA] = ea;
}
template <class T, EaFn Ea, bool Upd> static void op_store(Cpu& c, u32 i) {
  u32 ea = Ea(c, i);
  c.write<T>(ea, T(c.gpr[RS]));
  if (Upd && c.stop == Stop::None) c.gpr[RA] = ea;
}
template <class T> static void op_loadrev(Cpu& c, u32 i) { c.gpr[RD] = bswap(c.read<T>(ea_x(c, i))); }
template <class T> static void op_storerev(Cpu& c, u32 i) { c.write<T>(ea_x(c, i), bswap(T(c.gpr[RS]))); }

OP(op_ld_ds) {
  switch (i & 3) {
    case 0: return op_load<u64, u64, ea_ds, false>(c, i);
    case 1: return op_load<u64, u64, ea_ds, true>(c, i);
    case 2: return op_load<u32, s64, ea_ds, false>(c, i);
    default: return op_invalid(c, i);
  }
}
OP(op_std_ds) {
  switch (i & 3) {
    case 0: return op_store<u64, ea_ds, false>(c, i);
    case 1: return op_store<u64, ea_ds, true>(c, i);
    default: return op_invalid(c, i);
  }
}
OP(op_lmw) { u32 ea = ea_d(c, i); for (u32 r = RD; r < 32; r++, ea += 4) c.gpr[r] = c.read<u32>(ea); }
OP(op_stmw) { u32 ea = ea_d(c, i); for (u32 r = RS; r < 32; r++, ea += 4) c.write<u32>(ea, u32(c.gpr[r])); }

static void load_string(Cpu& c, u32 r, u32 ea, u32 n) {
  for (u32 k = 0; k < n; k++, ea++) {
    if (k % 4 == 0) { if (k) r = (r + 1) & 31; c.gpr[r] = 0; }
    c.gpr[r] |= u64(c.read<u8>(ea)) << (24 - 8 * (k % 4));
  }
}
static void store_string(Cpu& c, u32 r, u32 ea, u32 n) {
  for (u32 k = 0; k < n; k++, ea++) {
    if (k && k % 4 == 0) r = (r + 1) & 31;
    c.write<u8>(ea, u8(c.gpr[r] >> (24 - 8 * (k % 4))));
  }
}
#define EA_REG_OR_ZERO u32(RA ? c.gpr[RA] : 0)
OP(op_lswi)  { load_string(c, RD, EA_REG_OR_ZERO, RB ? RB : 32); }
OP(op_stswi) { store_string(c, RS, EA_REG_OR_ZERO, RB ? RB : 32); }

// Todas as threads do console rodam em uma só thread do host, então a reserva
// só precisa ser desfeita quando o escalonador troca de thread.
template <class T> static void op_larx(Cpu& c, u32 i) {
  u32 ea = ea_x(c, i);
  T v = c.read<T>(ea);
  c.gpr[RD] = v; c.resv = true; c.resv_ea = ea; c.resv_val = v;
}
template <class T> static void op_stcx(Cpu& c, u32 i) {
  u32 ea = ea_x(c, i);
  bool ok = c.resv && c.resv_ea == ea && c.read<T>(ea) == T(c.resv_val);
  if (ok) c.write<T>(ea, T(c.gpr[RS]));
  c.resv = false;
  c.set_cr(0, (ok ? 2 : 0) | c.so);
}
OP(op_dcbz) {
  bool big = (i >> 21) & 1;  // dcbz128: a linha inteira do Xenon
  u32 size = big ? 128 : 32, ea = ea_x(c, i) & ~(size - 1);
  if (u8* p = c.mem->fast(ea, size)) memset(p, 0, size); else c.write<u8>(ea, 0);
}
OP(op_icbi) { c.code->invalidate(ea_x(c, i) & ~127u, 128); }

// --------------------------------------------------------------- decodificação
static std::array<Handler, 1024> make_op31() {
  std::array<Handler, 1024> t; t.fill(op_invalid);
  auto oe = [&](int xo, Handler h) { t[xo] = t[xo | 512] = h; };
  oe(8, op_subfc); oe(10, op_addc); oe(40, op_subf); oe(104, op_neg); oe(136, op_subfe); oe(138, op_adde);
  oe(200, op_subfze); oe(202, op_addze); oe(232, op_subfme); oe(234, op_addme); oe(235, op_mullw); oe(266, op_add);
  oe(233, op_mulld); oe(457, op_divdu); oe(459, op_divwu); oe(489, op_divd); oe(491, op_divw);
  t[11] = op_mulhwu; t[75] = op_mulhw; t[9] = op_mulhdu; t[73] = op_mulhd;
  t[0] = op_cmp; t[32] = op_cmpl; t[4] = op_tw; t[68] = op_td;
  t[28] = op_and; t[60] = op_andc; t[124] = op_nor; t[284] = op_eqv; t[316] = op_xor; t[412] = op_orc; t[444] = op_or; t[476] = op_nand;
  t[26] = op_cntlzw; t[58] = op_cntlzd; t[922] = op_extsh; t[954] = op_extsb; t[986] = op_extsw;
  t[24] = op_slw; t[27] = op_sld; t[536] = op_srw; t[539] = op_srd; t[792] = op_sraw; t[794] = op_srad;
  t[824] = op_srawi; t[826] = t[827] = op_sradi;
  t[19] = op_mfcr; t[144] = op_mtcrf; t[339] = t[371] = op_mfspr; t[467] = op_mtspr; t[512] = op_mcrxr;
  t[83] = op_mfmsr; t[146] = t[178] = op_nop;
  t[23] = op_load<u32, u64, ea_x, false>; t[55] = op_load<u32, u64, ea_x, true>;
  t[87] = op_load<u8, u64, ea_x, false>;  t[119] = op_load<u8, u64, ea_x, true>;
  t[279] = op_load<u16, u64, ea_x, false>; t[311] = op_load<u16, u64, ea_x, true>;
  t[343] = op_load<u16, s64, ea_x, false>; t[375] = op_load<u16, s64, ea_x, true>;
  t[341] = op_load<u32, s64, ea_x, false>; t[373] = op_load<u32, s64, ea_x, true>;
  t[21] = op_load<u64, u64, ea_x, false>;  t[53] = op_load<u64, u64, ea_x, true>;
  t[151] = op_store<u32, ea_x, false>; t[183] = op_store<u32, ea_x, true>;
  t[215] = op_store<u8, ea_x, false>;  t[247] = op_store<u8, ea_x, true>;
  t[407] = op_store<u16, ea_x, false>; t[439] = op_store<u16, ea_x, true>;
  t[149] = op_store<u64, ea_x, false>; t[181] = op_store<u64, ea_x, true>;
  t[534] = op_loadrev<u32>; t[790] = op_loadrev<u16>; t[532] = op_loadrev<u64>;
  t[662] = op_storerev<u32>; t[918] = op_storerev<u16>; t[660] = op_storerev<u64>;
  t[20] = op_larx<u32>; t[84] = op_larx<u64>; t[150] = op_stcx<u32>; t[214] = op_stcx<u64>;
  t[597] = op_lswi; t[725] = op_stswi;
  for (int xo : {54, 86, 246, 278, 342, 374, 598, 822, 854}) t[xo] = op_nop;  // cache e barreiras
  t[1014] = op_dcbz; t[982] = op_icbi;
  return t;
}
static std::array<Handler, 1024> make_op19() {
  std::array<Handler, 1024> t; t.fill(op_invalid);
  t[0] = op_mcrf; t[16] = op_bclr; t[528] = op_bcctr; t[150] = op_nop;
  t[33] = op_crlogic<33>; t[129] = op_crlogic<129>; t[193] = op_crlogic<193>; t[225] = op_crlogic<225>;
  t[257] = op_crlogic<257>; t[289] = op_crlogic<289>; t[417] = op_crlogic<417>; t[449] = op_crlogic<449>;
  return t;
}

Handler decode(u32 i) {
  static const auto op31 = make_op31();
  static const auto op19 = make_op19();
  switch (i >> 26) {
    case 1: return op_hyper;   case 2: return op_tdi;     case 3: return op_twi;
    case 4: case 5: case 6: { Handler h = decode_vmx(i); return h ? h : op_invalid; }
    case 7: return op_mulli;   case 8: return op_subfic;  case 10: return op_cmpli;
    case 11: return op_cmpi;   case 12: return op_addic;  case 13: return op_addic_;
    case 14: return op_addi;   case 15: return op_addis;  case 16: return op_bc;
    case 17: return op_sc;     case 18: return op_b;      case 19: return op19[(i >> 1) & 1023];
    case 20: return op_rlwimi; case 21: return op_rlwinm; case 23: return op_rlwnm;
    case 24: return op_ori;    case 25: return op_oris;   case 26: return op_xori;
    case 27: return op_xoris;  case 28: return op_andi;   case 29: return op_andis;
    case 30:
      switch ((i >> 2) & 7) {
        case 0: return op_rldicl; case 1: return op_rldicr; case 2: return op_rldic; case 3: return op_rldimi;
        case 4: return (i & 2) ? op_rldcr : op_rldcl;
        default: return op_invalid;
      }
    case 31: {
      u32 xo = (i >> 1) & 1023;
      if (op31[xo] != op_invalid) return op31[xo];
      if (Handler h = decode_vmx_mem(xo)) return h;
      Handler h = decode_fp(i);
      return h ? h : op_invalid;
    }
    case 32: return op_load<u32, u64, ea_d, false>; case 33: return op_load<u32, u64, ea_d, true>;
    case 34: return op_load<u8, u64, ea_d, false>;  case 35: return op_load<u8, u64, ea_d, true>;
    case 36: return op_store<u32, ea_d, false>;     case 37: return op_store<u32, ea_d, true>;
    case 38: return op_store<u8, ea_d, false>;      case 39: return op_store<u8, ea_d, true>;
    case 40: return op_load<u16, u64, ea_d, false>; case 41: return op_load<u16, u64, ea_d, true>;
    case 42: return op_load<u16, s64, ea_d, false>; case 43: return op_load<u16, s64, ea_d, true>;
    case 44: return op_store<u16, ea_d, false>;     case 45: return op_store<u16, ea_d, true>;
    case 46: return op_lmw;                         case 47: return op_stmw;
    case 58: return op_ld_ds;                       case 62: return op_std_ds;
    default: { Handler h = decode_fp(i); return h ? h : op_invalid; }
  }
}
}  // namespace brasa
