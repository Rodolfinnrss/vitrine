#pragma once
#include <cstdint>
#include <cstring>

namespace brasa {
using u8 = uint8_t;   using s8 = int8_t;
using u16 = uint16_t; using s16 = int16_t;
using u32 = uint32_t; using s32 = int32_t;
using u64 = uint64_t; using s64 = int64_t;

#define LIKELY(x) __builtin_expect(!!(x), 1)
#define UNLIKELY(x) __builtin_expect(!!(x), 0)

inline u8 bswap(u8 v) { return v; }
inline u16 bswap(u16 v) { return __builtin_bswap16(v); }
inline u32 bswap(u32 v) { return __builtin_bswap32(v); }
inline u64 bswap(u64 v) { return __builtin_bswap64(v); }

// O console é big-endian; iPhone e PC são little-endian.
template <class T> inline T load_be(const void* p) { T v; memcpy(&v, p, sizeof v); return bswap(v); }
template <class T> inline void store_be(void* p, T v) { v = bswap(v); memcpy(p, &v, sizeof v); }

template <class To, class From> inline To bits(From f) {
  static_assert(sizeof(To) == sizeof(From));
  To t; memcpy(&t, &f, sizeof t); return t;
}

// Registrador vetorial. w[0] é o elemento mais significativo; dentro de cada
// palavra os bytes ficam na ordem do host, daí os índices com XOR.
union alignas(16) V128 {
  u32 w[4]; s32 sw[4]; float f[4];
  u8& byte(int i) { return reinterpret_cast<u8*>(w)[i ^ 3]; }
  u8 byte(int i) const { return reinterpret_cast<const u8*>(w)[i ^ 3]; }
  u16 half(int i) const { return u16(w[i >> 1] >> ((i & 1) ? 0 : 16)); }
  void half(int i, u16 v) {
    int s = (i & 1) ? 0 : 16;
    w[i >> 1] = (w[i >> 1] & ~(0xFFFFu << s)) | (u32(v) << s);
  }
};
}  // namespace brasa
