#include "rt.h"
static u64 h = 1469598103934665603ull;
static void mix(u64 v) { h = (h ^ v) * 1099511628211ull; }
__attribute__((noinline)) static i32 sdiv32(i32 a, i32 b) { return b ? a / b : 0; }
__attribute__((noinline)) static u32 udiv32(u32 a, u32 b) { return b ? a / b : 0; }
__attribute__((noinline)) static i64 sdiv64(i64 a, i64 b) { return (b && !(a == (i64)0x8000000000000000ull && b == -1)) ? a / b : 0; }
__attribute__((noinline)) static i64 smod64(i64 a, i64 b) { return (b && !(a == (i64)0x8000000000000000ull && b == -1)) ? a % b : 0; }
__attribute__((noinline)) static u64 udiv64(u64 a, u64 b) { return b ? a / b : 0; }
int main(void) {
  for (int i = 0; i < 20000; i++) {
    u64 a = rng(), b = rng();
    int s = rng() & 127;
    if (i & 1) a = (i32)a; if (i & 2) b &= 0xFFFF; if (i % 7 == 0) b = -(i64)(b & 31);
    i32 a32 = (i32)a, b32 = (i32)b; u32 ua = (u32)a, ub = (u32)b;
    mix(a + b); mix(a - b); mix(a * b); mix((u64)a32 * b32); mix((u64)((u64)ua * ub));
    mix(a32 + b32); mix(a32 - b32); mix(a32 * b32); mix(ua * ub);
    mix(sdiv32(a32, b32)); mix(udiv32(ua, ub)); mix(sdiv64(a, b)); mix(smod64(a, b)); mix(udiv64(a, b));
    mix(a << (s & 63)); mix(a >> (s & 63)); mix((i64)a >> (s & 63));
    mix(ua << (s & 31)); mix(ua >> (s & 31)); mix(a32 >> (s & 31));
    mix(a < b); mix((i64)a < (i64)b); mix(a32 < b32); mix(ua <= ub); mix(a == b); mix(a32 != b32);
    mix((i8)a); mix((u8)a); mix((i16)a); mix((u16)a); mix((i32)a); mix((u32)a);
    mix(__builtin_clzll(a | 1)); mix(__builtin_ctzll(b | 0x8000000000000000ull)); { u64 x = a; int c = 0; while (x) { c += x & 1; x >>= 1; } mix(c); }
    mix((a << 13) | (a >> 51)); mix((ua << 7) | (ua >> 25));
    mix(a & b); mix(a | b); mix(a ^ b); mix(~a & b); mix(a > b ? a : b); mix(a32 > b32 ? a32 : b32);
    mix(__builtin_bswap32(ua)); mix(__builtin_bswap64(a));
    if (i % 2000 == 0) { kv("h", h); }
  }
  kv("final", h);
  return 0;
}
