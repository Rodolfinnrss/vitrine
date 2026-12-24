// Interpretador PowerPC: ponto flutuante escalar.
#include <cmath>
#include <limits>
#include "cpu.h"
#include "fields.h"

namespace brasa {
#define OP(name) static void name(Cpu& c, [[maybe_unused]] u32 i)
#define FD c.fpr[RD]
#define FA c.fpr[RA]
#define FB c.fpr[RB]
#define FC c.fpr[RCF]

// lfs/stfs copiam os bits (sem arredondar nem mexer em NaN), como manda o manual.
static double single_to_double(u32 w) {
  u32 e = (w >> 23) & 255, f = w & 0x7FFFFF;
  if (e == 255 && f) return bits<double>(u64(w >> 31) << 63 | 0x7FFull << 52 | u64(f) << 29);
  return bits<float>(w);
}
static u32 double_to_single_bits(double d) {
  u64 b = bits<u64>(d);
  u32 e = (b >> 52) & 0x7FF;
  if (e > 896 || !(b << 1)) return u32(b >> 32 & 0xC0000000) | u32(b >> 29 & 0x3FFFFFFF);
  if (e < 874) return u32(b >> 32) & 0x80000000;
  u64 frac = (b & 0xFFFFFFFFFFFFFull) | 1ull << 52;
  return (u32(b >> 32) & 0x80000000) | u32(frac >> (29 + 897 - e));
}

static inline bool is_nan(double v) { return v != v; }
static inline double quiet(double v) { return bits<double>(bits<u64>(v) | 1ull << 51); }
// Regra do PowerPC: vale o primeiro operando NaN na ordem A, B, C.
static double pick_nan(double a, double b, double c) {
  if (is_nan(a)) return quiet(a);
  if (is_nan(b)) return quiet(b);
  if (is_nan(c)) return quiet(c);
  return bits<double>(0x7FF8000000000000ull);
}
static inline double fix(double r, double a, double b, double c = 0) { return UNLIKELY(is_nan(r)) ? pick_nan(a, b, c) : r; }
static double to_single(double v) {
  if (is_nan(v)) return bits<double>(bits<u64>(v) & ~0x1FFFFFFFull);
  return double(float(v));
}

static inline void cr1(Cpu& c, u32 i) { if (Rc) c.set_cr(1, c.fpscr >> 28); }

enum FpOp { Add, Sub, Mul, Div, Sqrt };
template <FpOp O, bool Single> static void op_arith(Cpu& c, u32 i) {
  double a = FA, b = O == Mul ? FC : FB, r;
  switch (O) {
    case Add: r = a + b; break;
    case Sub: r = a - b; break;
    case Mul: r = a * b; break;
    case Div: r = a / b; break;
    case Sqrt: a = b; r = std::sqrt(b); break;
  }
  r = fix(r, a, b);
  FD = Single ? to_single(r) : r;
  cr1(c, i);
}
template <bool Single, bool SubB, bool Neg> static void op_madd(Cpu& c, u32 i) {
  double a = FA, m = FC, b = FB, r;
  float fa = float(a), fm = float(m), fb = float(b);
  // Com operandos simples, fmaf arredonda uma vez só, como o hardware.
  if (Single && fa == a && fm == m && fb == b) r = std::fmaf(fa, fm, SubB ? -fb : fb);
  else { r = std::fma(a, m, SubB ? -b : b); if (Single && !is_nan(r)) r = float(r); }
  if (is_nan(r)) { r = pick_nan(a, b, m); if (Single) r = to_single(r); }
  else if (Neg) r = -r;
  FD = r;
  cr1(c, i);
}
OP(op_fmr)   { FD = FB; cr1(c, i); }
OP(op_fneg)  { FD = bits<double>(bits<u64>(FB) ^ 1ull << 63); cr1(c, i); }
OP(op_fabs)  { FD = bits<double>(bits<u64>(FB) & ~(1ull << 63)); cr1(c, i); }
OP(op_fnabs) { FD = bits<double>(bits<u64>(FB) | 1ull << 63); cr1(c, i); }
OP(op_fsel)  { FD = FA >= 0.0 ? FC : FB; cr1(c, i); }
OP(op_frsp)  { double b = FB; FD = to_single(is_nan(b) ? quiet(b) : b); cr1(c, i); }
OP(op_fres)  { double b = FB; FD = to_single(fix(1.0 / b, b, b)); cr1(c, i); }
OP(op_frsqrte) { double b = FB; FD = fix(1.0 / std::sqrt(b), b, b); cr1(c, i); }

static double round_mode(const Cpu& c, double v) {
  switch (c.fpscr & 3) {
    case 0: return std::nearbyint(v);
    case 1: return std::trunc(v);
    case 2: return std::ceil(v);
    default: return std::floor(v);
  }
}
template <class T, bool Trunc> static void op_fcti(Cpu& c, u32 i) {
  constexpr double lim = sizeof(T) == 4 ? 2147483648.0 : 9223372036854775808.0;
  double b = FB, r = Trunc ? std::trunc(b) : round_mode(c, b);
  T v;
  if (is_nan(b) || r < -lim) v = std::numeric_limits<T>::min();
  else if (r >= lim) v = std::numeric_limits<T>::max();
  else v = T(r);
  FD = bits<double>(u64(s64(v)));
  cr1(c, i);
}
OP(op_fcfid) { FD = double(bits<s64>(FB)); cr1(c, i); }

OP(op_fcmp) {
  double a = FA, b = FB;
  u32 v = is_nan(a) || is_nan(b) ? 1 : a < b ? 8 : a > b ? 4 : 2;
  c.set_cr((i >> 23) & 7, v);
  c.fpscr = (c.fpscr & ~0xF000u) | v << 12;
}
OP(op_mffs) { FD = bits<double>(u64(c.fpscr)); cr1(c, i); }
OP(op_mtfsf) {
  u32 fm = (i >> 17) & 255, m = 0, v = u32(bits<u64>(FB));
  for (int f = 0; f < 8; f++) if (fm & (0x80 >> f)) m |= 0xFu << (28 - 4 * f);
  c.fpscr = (c.fpscr & ~m) | (v & m);
  cr1(c, i);
}
OP(op_mtfsfi) { int s = 28 - 4 * ((i >> 23) & 7); c.fpscr = (c.fpscr & ~(0xFu << s)) | ((i >> 12) & 15) << s; cr1(c, i); }
OP(op_mtfsb0) { c.fpscr &= ~(1u << (31 - RD)); cr1(c, i); }
OP(op_mtfsb1) { c.fpscr |= 1u << (31 - RD); cr1(c, i); }
OP(op_mcrfs) { c.set_cr((i >> 23) & 7, (c.fpscr >> (28 - 4 * ((i >> 18) & 7))) & 15); }

template <bool Indexed, bool Upd, class T> static void op_lf(Cpu& c, u32 i) {
  u32 ea = u32((RA ? c.gpr[RA] : 0) + (Indexed ? c.gpr[RB] : u64(SIMM)));
  T v = c.read<T>(ea);
  if (c.stop != Stop::None) return;
  if constexpr (sizeof(T) == 4) FD = single_to_double(v); else FD = bits<double>(v);
  if (Upd) c.gpr[RA] = ea;
}
template <bool Indexed, bool Upd, class T> static void op_stf(Cpu& c, u32 i) {
  u32 ea = u32((RA ? c.gpr[RA] : 0) + (Indexed ? c.gpr[RB] : u64(SIMM)));
  if constexpr (sizeof(T) == 4) c.write<u32>(ea, double_to_single_bits(FD)); else c.write<u64>(ea, bits<u64>(FD));
  if (Upd && c.stop == Stop::None) c.gpr[RA] = ea;
}
OP(op_stfiwx) { c.write<u32>(u32((RA ? c.gpr[RA] : 0) + c.gpr[RB]), u32(bits<u64>(FD))); }

template <bool S> static Handler arith5(u32 xo) {
  switch (xo) {
    case 18: return op_arith<Div, S>;  case 20: return op_arith<Sub, S>;  case 21: return op_arith<Add, S>;
    case 22: return op_arith<Sqrt, S>; case 25: return op_arith<Mul, S>;
    case 28: return op_madd<S, true, false>;  case 29: return op_madd<S, false, false>;
    case 30: return op_madd<S, true, true>;   case 31: return op_madd<S, false, true>;
    default: return nullptr;
  }
}

Handler decode_fp(u32 i) {
  u32 xo = (i >> 1) & 1023;
  switch (i >> 26) {
    case 48: return op_lf<false, false, u32>;  case 49: return op_lf<false, true, u32>;
    case 50: return op_lf<false, false, u64>;  case 51: return op_lf<false, true, u64>;
    case 52: return op_stf<false, false, u32>; case 53: return op_stf<false, true, u32>;
    case 54: return op_stf<false, false, u64>; case 55: return op_stf<false, true, u64>;
    case 31:
      switch (xo) {
        case 535: return op_lf<true, false, u32>;  case 567: return op_lf<true, true, u32>;
        case 599: return op_lf<true, false, u64>;  case 631: return op_lf<true, true, u64>;
        case 663: return op_stf<true, false, u32>; case 695: return op_stf<true, true, u32>;
        case 727: return op_stf<true, false, u64>; case 759: return op_stf<true, true, u64>;
        case 983: return op_stfiwx;
        default: return nullptr;
      }
    case 59: return (xo & 31) == 24 ? op_fres : arith5<true>(xo & 31);
    case 63:
      if ((xo & 31) == 23) return op_fsel;
      if ((xo & 31) == 26) return op_frsqrte;
      if (Handler h = (xo & 16) ? arith5<false>(xo & 31) : nullptr) return h;
      switch (xo) {
        case 0: case 32: return op_fcmp;
        case 12: return op_frsp;   case 14: return op_fcti<s32, false>;  case 15: return op_fcti<s32, true>;
        case 40: return op_fneg;   case 72: return op_fmr;   case 136: return op_fnabs; case 264: return op_fabs;
        case 38: return op_mtfsb1; case 70: return op_mtfsb0; case 64: return op_mcrfs; case 134: return op_mtfsfi;
        case 583: return op_mffs;  case 711: return op_mtfsf;
        case 814: return op_fcti<s64, false>; case 815: return op_fcti<s64, true>; case 846: return op_fcfid;
        default: return nullptr;
      }
    default: return nullptr;
  }
}
}  // namespace brasa
