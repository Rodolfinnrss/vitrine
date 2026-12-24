// Interpretador PowerPC: VMX (AltiVec) e a extensão VMX128 do Xenon.
#include <algorithm>
#include <cmath>
#include <limits>
#include "cpu.h"
#include "fields.h"

namespace brasa {
#define VD c.vr[RD]
#define VA c.vr[RA]
#define VB c.vr[RB]
#define VC c.vr[RCF]
// No VMX128 os registradores têm 7 bits, com a parte alta espalhada na instrução.
#define VD128 c.vr[RD | ((i >> 2) & 3) << 5]
#define VA128 c.vr[RA | ((i >> 5) & 1) << 5 | ((i >> 10) & 1) << 6]
#define VB128 c.vr[RB | (i & 3) << 5]

using Un = void (*)(Cpu&, V128&, const V128&);
using Bin = void (*)(Cpu&, V128&, const V128&, const V128&);
using Tri = void (*)(Cpu&, V128&, const V128&, const V128&, const V128&);
template <Un F> static void vx1(Cpu& c, u32 i) { V128 r; F(c, r, VB); VD = r; }
template <Un F> static void vx1_128(Cpu& c, u32 i) { V128 r; F(c, r, VB128); VD128 = r; }
template <Bin F> static void vx(Cpu& c, u32 i) { V128 r; F(c, r, VA, VB); VD = r; }
template <Bin F> static void vx_128(Cpu& c, u32 i) { V128 r; F(c, r, VA128, VB128); VD128 = r; }
template <Tri F> static void va(Cpu& c, u32 i) { V128 r; F(c, r, VA, VB, VC); VD = r; }

#define UN(name) static void name([[maybe_unused]] Cpu& c, V128& d, const V128& b)
#define BIN(name) static void name([[maybe_unused]] Cpu& c, V128& d, const V128& a, const V128& b)
#define TRI(name) static void name([[maybe_unused]] Cpu& c, V128& d, const V128& a, const V128& b, const V128& m)
#define EACH(n) for (int k = 0; k < (n); k++)

// ---------------------------------------------------------------- por elemento
template <class T> static inline T get(const V128& v, int k) {
  if constexpr (sizeof(T) == 1) return T(v.byte(k));
  else if constexpr (sizeof(T) == 2) return T(v.half(k));
  else return T(v.w[k]);
}
template <class T> static inline void put(V128& v, int k, T x) {
  if constexpr (sizeof(T) == 1) v.byte(k) = u8(x);
  else if constexpr (sizeof(T) == 2) v.half(k, u16(x));
  else v.w[k] = u32(x);
}
template <class T> static inline T sat(Cpu& c, s64 v) {
  s64 lo = std::numeric_limits<T>::min(), hi = std::numeric_limits<T>::max();
  if (v < lo) { c.vscr_sat = true; return T(lo); }
  if (v > hi) { c.vscr_sat = true; return T(hi); }
  return T(v);
}
enum VOp { VAdd, VSub, VAddS, VSubS, VMax, VMin, VAvg, VRl, VSl, VSr };
template <class T, VOp O> BIN(elem) {
  constexpr u32 bw = sizeof(T) * 8;
  using U = std::make_unsigned_t<T>;
  EACH(16 / int(sizeof(T))) {
    s64 x = get<T>(a, k), y = get<T>(b, k);
    u32 n = u32(y) & (bw - 1);
    T r;
    switch (O) {
      case VAdd: r = T(x + y); break;
      case VSub: r = T(x - y); break;
      case VAddS: r = sat<T>(c, x + y); break;
      case VSubS: r = sat<T>(c, x - y); break;
      case VMax: r = T(x > y ? x : y); break;
      case VMin: r = T(x < y ? x : y); break;
      case VAvg: r = T((x + y + 1) >> 1); break;
      case VRl: r = T(n ? (U(x) << n) | (U(x) >> (bw - n)) : U(x)); break;
      case VSl: r = T(u64(U(x)) << n); break;
      case VSr: r = T(x >> n); break;  // aritmético se T tem sinal
    }
    put<T>(d, k, r);
  }
}
BIN(vaddcuw) { EACH(4) d.w[k] = u32((u64(a.w[k]) + b.w[k]) >> 32); }
BIN(vsubcuw) { EACH(4) d.w[k] = a.w[k] >= b.w[k]; }
BIN(vand) { EACH(4) d.w[k] = a.w[k] & b.w[k]; }
BIN(vandc) { EACH(4) d.w[k] = a.w[k] & ~b.w[k]; }
BIN(vor) { EACH(4) d.w[k] = a.w[k] | b.w[k]; }
BIN(vxor) { EACH(4) d.w[k] = a.w[k] ^ b.w[k]; }
BIN(vnor) { EACH(4) d.w[k] = ~(a.w[k] | b.w[k]); }

template <class T, class W, int Odd> BIN(vmul) {
  EACH(16 / int(sizeof(W))) put<W>(d, k, W(s64(get<T>(a, 2 * k + Odd)) * get<T>(b, 2 * k + Odd)));
}

// ------------------------------------------------------------- embaralhamento
template <class T, bool Low> BIN(vmrg) {
  constexpr int n = 16 / sizeof(T), o = Low ? n / 2 : 0;
  EACH(n / 2) { put<T>(d, 2 * k, get<T>(a, o + k)); put<T>(d, 2 * k + 1, get<T>(b, o + k)); }
}
template <class From, class To, bool Sat> BIN(vpk) {
  constexpr int n = 16 / sizeof(From);
  EACH(2 * n) { From x = get<From>(k < n ? a : b, k % n); put<To>(d, k, Sat ? sat<To>(c, x) : To(x)); }
}
template <class From, class To, bool Low> UN(vupk) {
  constexpr int n = 16 / sizeof(To);
  EACH(n) put<To>(d, k, To(get<From>(b, k + (Low ? n : 0))));
}
BIN(vpkpx) {
  EACH(8) { u32 x = k < 4 ? a.w[k] : b.w[k - 4]; d.half(k, u16((x >> 9 & 0x8000) | (x >> 9 & 0x7C00) | (x >> 6 & 0x3E0) | (x >> 3 & 0x1F))); }
}
template <bool Low> UN(vupkpx) {
  EACH(4) { u32 x = b.half(k + (Low ? 4 : 0)); d.w[k] = (x & 0x8000 ? 0xFF000000u : 0) | (x >> 10 & 31) << 16 | (x >> 5 & 31) << 8 | (x & 31); }
}
TRI(vperm) { EACH(16) { u8 s = m.byte(k) & 31; d.byte(k) = s < 16 ? a.byte(s) : b.byte(s - 16); } }
TRI(vsel) { EACH(4) d.w[k] = (a.w[k] & ~m.w[k]) | (b.w[k] & m.w[k]); }
static void sldoi(V128& d, const V128& a, const V128& b, u32 sh) { EACH(16) { u32 s = k + sh; d.byte(k) = s < 16 ? a.byte(s) : b.byte(s - 16); } }

static unsigned __int128 to128(const V128& v) { unsigned __int128 r = 0; EACH(4) r = r << 32 | v.w[k]; return r; }
static void from128(V128& d, unsigned __int128 v) { EACH(4) d.w[k] = u32(v >> (96 - 32 * k)); }
BIN(vsl) { from128(d, to128(a) << (b.w[3] & 7)); }
BIN(vsr) { from128(d, to128(a) >> (b.w[3] & 7)); }
BIN(vslo) { from128(d, to128(a) << (b.w[3] & 0x78)); }
BIN(vsro) { from128(d, to128(a) >> (b.w[3] & 0x78)); }

template <class T> static void op_vsplt(Cpu& c, u32 i) { T x = get<T>(VB, RA & (16 / sizeof(T) - 1)); V128 r; EACH(16 / int(sizeof(T))) put<T>(r, k, x); VD = r; }
template <class T> static void op_vspltis(Cpu& c, u32 i) { T x = T(s32(RA << 27) >> 27); EACH(16 / int(sizeof(T))) put<T>(VD, k, x); }

// ----------------------------------------------------------- multiplica e soma
TRI(vmhaddshs) { EACH(8) d.half(k, u16(sat<s16>(c, (s32(s16(a.half(k))) * s16(b.half(k)) >> 15) + s16(m.half(k))))); }
TRI(vmhraddshs) { EACH(8) d.half(k, u16(sat<s16>(c, ((s32(s16(a.half(k))) * s16(b.half(k)) + 0x4000) >> 15) + s16(m.half(k))))); }
TRI(vmladduhm) { EACH(8) d.half(k, u16(u32(a.half(k)) * b.half(k) + m.half(k))); }
TRI(vmsumubm) { EACH(4) { u32 s = m.w[k]; for (int j = 0; j < 4; j++) s += u32(a.byte(4 * k + j)) * b.byte(4 * k + j); d.w[k] = s; } }
TRI(vmsummbm) { EACH(4) { u32 s = m.w[k]; for (int j = 0; j < 4; j++) s += u32(s32(s8(a.byte(4 * k + j))) * b.byte(4 * k + j)); d.w[k] = s; } }
template <class T, class W, bool Sat> TRI(vmsumh) {
  EACH(4) {
    s64 s = W(m.w[k]);
    for (int j = 0; j < 2; j++) s += s64(T(a.half(2 * k + j))) * T(b.half(2 * k + j));
    d.w[k] = Sat ? u32(sat<W>(c, s)) : u32(s);
  }
}
BIN(vsum4ubs) { EACH(4) { s64 s = b.w[k]; for (int j = 0; j < 4; j++) s += a.byte(4 * k + j); d.w[k] = sat<u32>(c, s); } }
BIN(vsum4sbs) { EACH(4) { s64 s = b.sw[k]; for (int j = 0; j < 4; j++) s += s8(a.byte(4 * k + j)); d.w[k] = u32(sat<s32>(c, s)); } }
BIN(vsum4shs) { EACH(4) d.w[k] = u32(sat<s32>(c, s64(b.sw[k]) + s16(a.half(2 * k)) + s16(a.half(2 * k + 1)))); }
BIN(vsum2sws) { d.w[0] = d.w[2] = 0; for (int k : {1, 3}) d.w[k] = u32(sat<s32>(c, s64(b.sw[k]) + a.sw[k - 1] + a.sw[k])); }
BIN(vsumsws) { d.w[0] = d.w[1] = d.w[2] = 0; d.w[3] = u32(sat<s32>(c, s64(b.sw[3]) + a.sw[0] + a.sw[1] + a.sw[2] + a.sw[3])); }

// ------------------------------------------------------------ ponto flutuante
static inline bool nan32(u32 w) { return (w & 0x7FFFFFFF) > 0x7F800000; }
// Com VSCR[NJ] ligado (padrão no console), números subnormais viram zero.
static inline u32 flush(const Cpu& c, u32 w) { return c.vscr_nj && !(w & 0x7F800000) ? w & 0x80000000 : w; }
static inline float in(const Cpu& c, u32 w) { return bits<float>(flush(c, w)); }
static inline u32 out(const Cpu& c, float r, u32 a, u32 b, u32 m = 0) {
  u32 w = bits<u32>(r);
  if (UNLIKELY(nan32(w))) {
    for (u32 v : {a, b, m}) if (nan32(v)) return v | 0x400000;
    return 0x7FC00000;
  }
  return flush(c, w);
}
BIN(vaddfp) { EACH(4) d.w[k] = out(c, in(c, a.w[k]) + in(c, b.w[k]), a.w[k], b.w[k]); }
BIN(vsubfp) { EACH(4) d.w[k] = out(c, in(c, a.w[k]) - in(c, b.w[k]), a.w[k], b.w[k]); }
BIN(vmulfp) { EACH(4) d.w[k] = out(c, in(c, a.w[k]) * in(c, b.w[k]), a.w[k], b.w[k]); }
template <bool Max> BIN(vminmax) {
  EACH(4) {
    u32 x = flush(c, a.w[k]), y = flush(c, b.w[k]);
    if (nan32(x) || nan32(y)) { d.w[k] = (nan32(x) ? x : y) | 0x400000; continue; }
    float fx = bits<float>(x), fy = bits<float>(y);
    bool take_a = fx == fy ? (Max ? !(x >> 31) : x >> 31) : (Max ? fx > fy : fx < fy);
    d.w[k] = take_a ? x : y;
  }
}
// vmaddfp calcula a*m + b
TRI(vmaddfp) { EACH(4) d.w[k] = out(c, std::fmaf(in(c, a.w[k]), in(c, m.w[k]), in(c, b.w[k])), a.w[k], b.w[k], m.w[k]); }
TRI(vnmsubfp) {
  EACH(4) {
    u32 r = out(c, std::fmaf(in(c, a.w[k]), in(c, m.w[k]), -in(c, b.w[k])), a.w[k], b.w[k], m.w[k]);
    d.w[k] = nan32(r) ? r : r ^ 0x80000000;
  }
}
template <int N> BIN(vmsumfp) {
  float s = 0;
  EACH(N) s += in(c, a.w[k]) * in(c, b.w[k]);
  EACH(4) d.w[k] = out(c, s, 0, 0);
}
UN(vrefp) { EACH(4) d.w[k] = out(c, 1.0f / in(c, b.w[k]), b.w[k], 0); }
UN(vrsqrtefp) { EACH(4) d.w[k] = out(c, 1.0f / std::sqrt(in(c, b.w[k])), b.w[k], 0); }
UN(vexptefp) { EACH(4) d.w[k] = out(c, std::exp2(in(c, b.w[k])), b.w[k], 0); }
UN(vlogefp) { EACH(4) d.w[k] = out(c, std::log2(in(c, b.w[k])), b.w[k], 0); }
enum Rnd { Near, Zero, Up, Down };
template <Rnd R> UN(vrfi) {
  EACH(4) { float x = in(c, b.w[k]); d.w[k] = out(c, R == Near ? std::nearbyint(x) : R == Zero ? std::trunc(x) : R == Up ? std::ceil(x) : std::floor(x), b.w[k], 0); }
}
static u32 to_int(Cpu& c, u32 w, u32 scale, bool sign) {
  if (nan32(w)) return 0;
  double v = std::trunc(std::ldexp(double(in(c, w)), int(scale)));
  double lo = sign ? -2147483648.0 : 0.0, hi = sign ? 2147483647.0 : 4294967295.0;
  if (v < lo) { c.vscr_sat = true; v = lo; }
  if (v > hi) { c.vscr_sat = true; v = hi; }
  return sign ? u32(s32(v)) : u32(v);
}
static float from_int(u32 w, u32 scale, bool sign) { return std::ldexp(sign ? float(s32(w)) : float(w), -int(scale)); }
template <bool Sign> static void op_vct(Cpu& c, u32 i) { V128 r; EACH(4) r.w[k] = to_int(c, VB.w[k], RA, Sign); VD = r; }
template <bool Sign> static void op_vcf(Cpu& c, u32 i) { V128 r; EACH(4) r.f[k] = from_int(VB.w[k], RA, Sign); VD = r; }
template <bool Sign> static void op_vct128(Cpu& c, u32 i) { V128 r; EACH(4) r.w[k] = to_int(c, VB128.w[k], RA, Sign); VD128 = r; }
template <bool Sign> static void op_vcf128(Cpu& c, u32 i) { V128 r; EACH(4) r.f[k] = from_int(VB128.w[k], RA, Sign); VD128 = r; }

// --------------------------------------------------------------- comparações
enum Cmp { Eq, Gt, Ge, Bounds };
template <class T, Cmp C> static void cmp_int(Cpu&, V128& d, const V128& a, const V128& b) {
  EACH(16 / int(sizeof(T))) { T x = get<T>(a, k), y = get<T>(b, k); put<T>(d, k, T((C == Eq ? x == y : x > y) ? -1 : 0)); }
}
template <Cmp C> static void cmp_fp(Cpu& c, V128& d, const V128& a, const V128& b) {
  EACH(4) {
    float x = in(c, a.w[k]), y = in(c, b.w[k]);
    if (C == Bounds) d.w[k] = (x <= y ? 0 : 0x80000000u) | (x >= -y ? 0 : 0x40000000u);
    else d.w[k] = (C == Eq ? x == y : C == Gt ? x > y : x >= y) ? ~0u : 0;
  }
}
template <bool Bnd> static void set_cr6(Cpu& c, const V128& r) {
  u32 all = r.w[0] & r.w[1] & r.w[2] & r.w[3], any = r.w[0] | r.w[1] | r.w[2] | r.w[3];
  c.set_cr(6, Bnd ? (any ? 0 : 2) : (all == ~0u ? 8 : 0) | (any ? 0 : 2));
}
template <Bin F, bool Bnd = false> static void vxr(Cpu& c, u32 i) { V128 r; F(c, r, VA, VB); VD = r; if (i & 0x400) set_cr6<Bnd>(c, r); }
template <Bin F, bool Bnd = false> static void vxr_128(Cpu& c, u32 i) { V128 r; F(c, r, VA128, VB128); VD128 = r; if (i & 0x40) set_cr6<Bnd>(c, r); }

// ------------------------------------------------------- memória e controle
#define OP(name) static void name(Cpu& c, [[maybe_unused]] u32 i)
static inline u32 ea_x(Cpu& c, u32 i) { return u32((RA ? c.gpr[RA] : 0) + c.gpr[RB]); }

static void lvx(Cpu& c, V128& d, u32 ea) {
  ea &= ~15u;
  u8* p = c.mem->fast(ea, 16);
  if (UNLIKELY(!p)) { c.read<u32>(ea); return; }
  EACH(4) d.w[k] = load_be<u32>(p + 4 * k);
}
static void stvx(Cpu& c, const V128& s, u32 ea) {
  ea &= ~15u;
  u8* p = c.mem->fast(ea, 16);
  if (UNLIKELY(!p)) { c.write<u32>(ea, 0); return; }
  EACH(4) store_be<u32>(p + 4 * k, s.w[k]);
}
static void lvl(Cpu& c, V128& d, u32 ea) { V128 v; lvx(c, v, ea); int s = ea & 15; EACH(16) d.byte(k) = k + s < 16 ? v.byte(k + s) : 0; }
static void lvr(Cpu& c, V128& d, u32 ea) {
  int s = ea & 15;
  if (!s) { d = V128{}; return; }
  V128 v; lvx(c, v, ea);
  EACH(16) d.byte(k) = k >= 16 - s ? v.byte(k - (16 - s)) : 0;
}
static void stvl(Cpu& c, const V128& v, u32 ea) { int s = ea & 15; EACH(16 - s) c.write<u8>(ea + k, v.byte(k)); }
static void stvr(Cpu& c, const V128& v, u32 ea) { int s = ea & 15; EACH(s) c.write<u8>((ea & ~15u) + k, v.byte(16 - s + k)); }
static void lvs_l(Cpu&, V128& d, u32 ea) { EACH(16) d.byte(k) = u8((ea & 15) + k); }
static void lvs_r(Cpu&, V128& d, u32 ea) { EACH(16) d.byte(k) = u8(16 - (ea & 15) + k); }
template <class T> static void stve(Cpu& c, const V128& v, u32 ea) { ea &= ~u32(sizeof(T) - 1); c.write<T>(ea, get<T>(v, (ea & 15) / sizeof(T))); }

using VLoad = void (*)(Cpu&, V128&, u32);
using VStore = void (*)(Cpu&, const V128&, u32);
template <VLoad F> OP(mem_ld) { F(c, VD, ea_x(c, i)); }
template <VLoad F> OP(mem_ld128) { F(c, VD128, ea_x(c, i)); }
template <VStore F> OP(mem_st) { F(c, VD, ea_x(c, i)); }
template <VStore F> OP(mem_st128) { F(c, VD128, ea_x(c, i)); }

OP(op_mfvscr) { VD = V128{}; VD.w[3] = u32(c.vscr_nj) << 16 | u32(c.vscr_sat); }
OP(op_mtvscr) { c.vscr_nj = VB.w[3] >> 16 & 1; c.vscr_sat = VB.w[3] & 1; }
OP(op_vsldoi) { V128 r; sldoi(r, VA, VB, (i >> 6) & 15); VD = r; }

// Só no VMX128: o destino também é operando nas de três entradas.
OP(op_vsldoi128) { V128 r; sldoi(r, VA128, VB128, (i >> 6) & 15); VD128 = r; }
OP(op_vperm128) { V128 r; vperm(c, r, VA128, VB128, c.vr[(i >> 6) & 7]); VD128 = r; }
OP(op_vsel128) { V128 r; vsel(c, r, VA128, VB128, VD128); VD128 = r; }
OP(op_vmaddfp128) { V128 r; vmaddfp(c, r, VA128, VD128, VB128); VD128 = r; }     // a*b + d
OP(op_vmaddcfp128) { V128 r; vmaddfp(c, r, VA128, VB128, VD128); VD128 = r; }    // a*d + b
OP(op_vnmsubfp128) { V128 r; vnmsubfp(c, r, VA128, VD128, VB128); VD128 = r; }   // d - a*b
OP(op_vpermwi128) { u32 p = RA | ((i >> 6) & 7) << 5; V128 r; EACH(4) r.w[k] = VB128.w[(p >> (6 - 2 * k)) & 3]; VD128 = r; }
OP(op_vrlimi128) { V128 b = VB128; u32 z = (i >> 6) & 3; EACH(4) if (RA & (8 >> k)) VD128.w[k] = b.w[(k + z) & 3]; }
OP(op_vspltw128) { u32 x = VB128.w[RA & 3]; EACH(4) VD128.w[k] = x; }
OP(op_vspltisw128) { u32 x = u32(s32(RA << 27) >> 27); EACH(4) VD128.w[k] = x; }

// --------------------------------------------------------------- decodificação
static std::array<Handler, 2048> make_op4() {
  std::array<Handler, 2048> t{};
#define EL(xo, T, O) t[xo] = vx<elem<T, O>>
  EL(0, u8, VAdd); EL(64, u16, VAdd); EL(128, u32, VAdd); EL(1024, u8, VSub); EL(1088, u16, VSub); EL(1152, u32, VSub);
  EL(512, u8, VAddS); EL(576, u16, VAddS); EL(640, u32, VAddS); EL(768, s8, VAddS); EL(832, s16, VAddS); EL(896, s32, VAddS);
  EL(1536, u8, VSubS); EL(1600, u16, VSubS); EL(1664, u32, VSubS); EL(1792, s8, VSubS); EL(1856, s16, VSubS); EL(1920, s32, VSubS);
  EL(2, u8, VMax); EL(66, u16, VMax); EL(130, u32, VMax); EL(258, s8, VMax); EL(322, s16, VMax); EL(386, s32, VMax);
  EL(514, u8, VMin); EL(578, u16, VMin); EL(642, u32, VMin); EL(770, s8, VMin); EL(834, s16, VMin); EL(898, s32, VMin);
  EL(1026, u8, VAvg); EL(1090, u16, VAvg); EL(1154, u32, VAvg); EL(1282, s8, VAvg); EL(1346, s16, VAvg); EL(1410, s32, VAvg);
  EL(4, u8, VRl); EL(68, u16, VRl); EL(132, u32, VRl); EL(260, u8, VSl); EL(324, u16, VSl); EL(388, u32, VSl);
  EL(516, u8, VSr); EL(580, u16, VSr); EL(644, u32, VSr); EL(772, s8, VSr); EL(836, s16, VSr); EL(900, s32, VSr);
#undef EL
  t[384] = vx<vaddcuw>; t[1408] = vx<vsubcuw>;
  t[452] = vx<vsl>; t[708] = vx<vsr>; t[1036] = vx<vslo>; t[1100] = vx<vsro>;
  t[1028] = vx<vand>; t[1092] = vx<vandc>; t[1156] = vx<vor>; t[1220] = vx<vxor>; t[1284] = vx<vnor>;
  t[8] = vx<vmul<u8, u16, 1>>;   t[72] = vx<vmul<u16, u32, 1>>;  t[264] = vx<vmul<s8, s16, 1>>; t[328] = vx<vmul<s16, s32, 1>>;
  t[520] = vx<vmul<u8, u16, 0>>; t[584] = vx<vmul<u16, u32, 0>>; t[776] = vx<vmul<s8, s16, 0>>; t[840] = vx<vmul<s16, s32, 0>>;
  t[1544] = vx<vsum4ubs>; t[1800] = vx<vsum4sbs>; t[1608] = vx<vsum4shs>; t[1672] = vx<vsum2sws>; t[1928] = vx<vsumsws>;
  t[10] = vx<vaddfp>; t[74] = vx<vsubfp>; t[1034] = vx<vminmax<true>>; t[1098] = vx<vminmax<false>>;
  t[266] = vx1<vrefp>; t[330] = vx1<vrsqrtefp>; t[394] = vx1<vexptefp>; t[458] = vx1<vlogefp>;
  t[522] = vx1<vrfi<Near>>; t[586] = vx1<vrfi<Zero>>; t[650] = vx1<vrfi<Up>>; t[714] = vx1<vrfi<Down>>;
  t[778] = op_vcf<false>; t[842] = op_vcf<true>; t[906] = op_vct<false>; t[970] = op_vct<true>;
  t[12] = vx<vmrg<u8, false>>; t[76] = vx<vmrg<u16, false>>; t[140] = vx<vmrg<u32, false>>;
  t[268] = vx<vmrg<u8, true>>; t[332] = vx<vmrg<u16, true>>; t[396] = vx<vmrg<u32, true>>;
  t[524] = op_vsplt<u8>; t[588] = op_vsplt<u16>; t[652] = op_vsplt<u32>;
  t[780] = op_vspltis<s8>; t[844] = op_vspltis<s16>; t[908] = op_vspltis<s32>;
  t[14] = vx<vpk<u16, u8, false>>; t[78] = vx<vpk<u32, u16, false>>; t[142] = vx<vpk<u16, u8, true>>; t[206] = vx<vpk<u32, u16, true>>;
  t[270] = vx<vpk<s16, u8, true>>; t[334] = vx<vpk<s32, u16, true>>; t[398] = vx<vpk<s16, s8, true>>; t[462] = vx<vpk<s32, s16, true>>;
  t[526] = vx1<vupk<s8, s16, false>>; t[590] = vx1<vupk<s16, s32, false>>; t[654] = vx1<vupk<s8, s16, true>>; t[718] = vx1<vupk<s16, s32, true>>;
  t[782] = vx<vpkpx>; t[846] = vx1<vupkpx<false>>; t[974] = vx1<vupkpx<true>>;
  t[1540] = op_mfvscr; t[1604] = op_mtvscr;
  auto cmp = [&](int xo, Handler h) { t[xo] = t[xo | 1024] = h; };
  cmp(6, vxr<cmp_int<u8, Eq>>); cmp(70, vxr<cmp_int<u16, Eq>>); cmp(134, vxr<cmp_int<u32, Eq>>);
  cmp(518, vxr<cmp_int<u8, Gt>>); cmp(582, vxr<cmp_int<u16, Gt>>); cmp(646, vxr<cmp_int<u32, Gt>>);
  cmp(774, vxr<cmp_int<s8, Gt>>); cmp(838, vxr<cmp_int<s16, Gt>>); cmp(902, vxr<cmp_int<s32, Gt>>);
  cmp(198, vxr<cmp_fp<Eq>>); cmp(454, vxr<cmp_fp<Ge>>); cmp(710, vxr<cmp_fp<Gt>>); cmp(966, vxr<cmp_fp<Bounds>, true>);
  return t;
}

static Handler decode4(u32 i) {
  static const auto table = make_op4();
  if (i & 0x10) return op_vsldoi128;
  if ((i & 0x23) == 0x03) {
    switch (i & 0x7F3) {
      case 0x003: return mem_ld128<lvs_l>;            case 0x043: return mem_ld128<lvs_r>;
      case 0x083: case 0x0C3: case 0x2C3: return mem_ld128<lvx>;
      case 0x183: return mem_st128<stve<u32>>;        case 0x1C3: case 0x3C3: return mem_st128<stvx>;
      case 0x403: case 0x603: return mem_ld128<lvl>;  case 0x443: case 0x643: return mem_ld128<lvr>;
      case 0x503: case 0x703: return mem_st128<stvl>; case 0x543: case 0x743: return mem_st128<stvr>;
      default: return nullptr;
    }
  }
  switch (i & 63) {
    case 32: return va<vmhaddshs>;  case 33: return va<vmhraddshs>; case 34: return va<vmladduhm>;
    case 36: return va<vmsumubm>;   case 37: return va<vmsummbm>;   case 38: return va<vmsumh<u16, u32, false>>;
    case 39: return va<vmsumh<u16, u32, true>>; case 40: return va<vmsumh<s16, s32, false>>; case 41: return va<vmsumh<s16, s32, true>>;
    case 42: return va<vsel>;       case 43: return va<vperm>;      case 44: return op_vsldoi;
    case 46: return va<vmaddfp>;    case 47: return va<vnmsubfp>;
    default: return table[i & 2047];
  }
}
static Handler decode5(u32 i) {
  if (!(i & 0x210)) return op_vperm128;
  switch (i & 0x3D0) {
    case 0x010: return vx_128<vaddfp>;     case 0x050: return vx_128<vsubfp>;     case 0x090: return vx_128<vmulfp>;
    case 0x0D0: return op_vmaddfp128;      case 0x110: return op_vmaddcfp128;     case 0x150: return op_vnmsubfp128;
    case 0x190: return vx_128<vmsumfp<3>>; case 0x1D0: return vx_128<vmsumfp<4>>;
    case 0x200: return vx_128<vpk<s16, s8, true>>;  case 0x240: return vx_128<vpk<s16, u8, true>>;
    case 0x280: return vx_128<vpk<s32, s16, true>>; case 0x2C0: return vx_128<vpk<s32, u16, true>>;
    case 0x300: return vx_128<vpk<u16, u8, false>>; case 0x340: return vx_128<vpk<u16, u8, true>>;
    case 0x380: return vx_128<vpk<u32, u16, false>>;case 0x3C0: return vx_128<vpk<u32, u16, true>>;
    case 0x210: return vx_128<vand>;  case 0x250: return vx_128<vandc>; case 0x290: return vx_128<vnor>;
    case 0x2D0: return vx_128<vor>;   case 0x310: return vx_128<vxor>;  case 0x350: return op_vsel128;
    case 0x390: return vx_128<vslo>;  case 0x3D0: return vx_128<vsro>;
    default: return nullptr;
  }
}
static Handler decode6(u32 i) {
  if ((i & 0x630) == 0x210) return op_vpermwi128;
  if ((i & 0x730) == 0x710) return op_vrlimi128;
  switch (i & 0x7F0) {
    case 0x230: return op_vct128<true>;       case 0x270: return op_vct128<false>;
    case 0x2B0: return op_vcf128<true>;       case 0x2F0: return op_vcf128<false>;
    case 0x330: return vx1_128<vrfi<Down>>;   case 0x370: return vx1_128<vrfi<Near>>;
    case 0x3B0: return vx1_128<vrfi<Up>>;     case 0x3F0: return vx1_128<vrfi<Zero>>;
    case 0x630: return vx1_128<vrefp>;        case 0x670: return vx1_128<vrsqrtefp>;
    case 0x6B0: return vx1_128<vexptefp>;     case 0x6F0: return vx1_128<vlogefp>;
    case 0x730: return op_vspltw128;          case 0x770: return op_vspltisw128;
  }
  switch (i & 0x3D0) {
    case 0x050: return vx_128<elem<u32, VRl>>; case 0x0D0: return vx_128<elem<u32, VSl>>;
    case 0x150: return vx_128<elem<s32, VSr>>; case 0x1D0: return vx_128<elem<u32, VSr>>;
    case 0x280: return vx_128<vminmax<true>>;  case 0x2C0: return vx_128<vminmax<false>>;
    case 0x300: return vx_128<vmrg<u32, false>>; case 0x340: return vx_128<vmrg<u32, true>>;
    case 0x380: return vx1_128<vupk<s8, s16, false>>; case 0x3C0: return vx1_128<vupk<s8, s16, true>>;
  }
  if (!(i & 0x10)) switch (i & 0x380) {
    case 0x000: return vxr_128<cmp_fp<Eq>>; case 0x080: return vxr_128<cmp_fp<Ge>>;
    case 0x100: return vxr_128<cmp_fp<Gt>>; case 0x180: return vxr_128<cmp_fp<Bounds>, true>;
    case 0x200: return vxr_128<cmp_int<u32, Eq>>;
  }
  return nullptr;
}
Handler decode_vmx(u32 i) {
  switch (i >> 26) { case 4: return decode4(i); case 5: return decode5(i); default: return decode6(i); }
}
Handler decode_vmx_mem(u32 xo) {
  switch (xo) {
    case 6: return mem_ld<lvs_l>;             case 38: return mem_ld<lvs_r>;
    // Para lvebx/lvehx/lvewx o resto do registrador é indefinido: ler tudo serve.
    case 7: case 39: case 71: case 103: case 359: return mem_ld<lvx>;
    case 135: return mem_st<stve<u8>>;        case 167: return mem_st<stve<u16>>;
    case 199: return mem_st<stve<u32>>;       case 231: case 487: return mem_st<stvx>;
    case 519: case 775: return mem_ld<lvl>;   case 551: case 807: return mem_ld<lvr>;
    case 647: case 903: return mem_st<stvl>;  case 679: case 935: return mem_st<stvr>;
    default: return nullptr;
  }
}
}  // namespace brasa
