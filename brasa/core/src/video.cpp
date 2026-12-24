#include "emulator.h"

namespace brasa {
// O Xenos guarda imagens em blocos de 32x32 espalhados por bancos de memória.
u32 tiled_offset_2d(u32 x, u32 y, u32 width) {
  constexpr u32 bpp = 2;  // log2 de 4 bytes
  u32 aligned = (width + 31) & ~31u;
  u32 macro = ((x >> 5) + (y >> 5) * (aligned >> 5)) << (bpp + 7);
  u32 micro = ((x & 7) + ((y & 6) << 2)) << bpp;
  u32 off = macro + ((micro & ~15u) << 1) + (micro & 15) + ((y & 8) << (3 + bpp)) + ((y & 1) << 4);
  return (((off & ~511u) << 3) + ((off & 448) << 2) + (off & 63) + ((y & 16) << 7) + (((((y & 8) >> 2) + (x >> 3)) & 3) << 6)) >> bpp;
}

bool decode_surface(const Memory& mem, const u32 f[6], u32 address, u32 width, u32 height, std::vector<u32>& out) {
  u32 format = f[1] & 63, endian = (f[1] >> 6) & 3, pitch = ((f[0] >> 22) & 511) * 32;
  bool tiled = f[0] >> 31;
  u32 swizzle = (f[3] >> 1) & 0xFFF;
  bool rgb10 = format == 7 || format == 54;
  if ((format != 6 && !rgb10) || !width || !height || width > 1920 || height > 1088) return false;
  if (pitch < width) pitch = (width + 31) & ~31u;
  u32 rows = tiled ? (height + 31) & ~31u : height;
  std::vector<u32> src(size_t(pitch) * rows);
  address &= 0x1FFFFFFF;
  if (address + src.size() * 4 > Memory::kPhysSize) return false;
  if (!mem.copy_out(src.data(), 0xA0000000 + address, u32(src.size() * 4))) return false;

  out.resize(size_t(width) * height);
  for (u32 y = 0; y < height; y++) {
    for (u32 x = 0; x < width; x++) {
      u32 v = src[tiled ? tiled_offset_2d(x, y, pitch) : y * pitch + x];
      if (endian == 1) v = (v & 0x00FF00FF) << 8 | (v >> 8 & 0x00FF00FF);
      else if (endian == 2) v = bswap(v);
      else if (endian == 3) v = v << 16 | v >> 16;
      u32 ch[8] = {v & 255, v >> 8 & 255, v >> 16 & 255, v >> 24, 0, 255, 0, 0};
      if (rgb10) { ch[0] = v >> 2 & 255; ch[1] = v >> 12 & 255; ch[2] = v >> 22 & 255; ch[3] = (v >> 30) * 85; }
      out[size_t(y) * width + x] = ch[swizzle & 7] | ch[swizzle >> 3 & 7] << 8 | ch[swizzle >> 6 & 7] << 16 | 0xFF000000u;
    }
  }
  return true;
}

void Emulator::present(u32 fetch, u32 front, u32 width, u32 height) {
  u32 f[6] = {};
  bool ok = fetch && mem.mapped(fetch, 24);
  for (int k = 0; ok && k < 6; k++) f[k] = mem.read<u32>(fetch + 4 * k);
  if (!ok || (f[0] & 3) != 2) {  // sem descrição da textura: supõe o formato comum
    f[0] = 2; f[1] = 6 | 2 << 6; f[3] = (2 | 1 << 3 | 0 << 6 | 3 << 9) << 1;
  } else {
    if (!width) width = (f[2] & 0x1FFF) + 1;
    if (!height) height = (f[2] >> 13 & 0x1FFF) + 1;
    if (!front) front = f[1] & ~0xFFFu;
  }
  std::vector<u32> img;
  if (!decode_surface(mem, f, front, width, height, img)) {
    log("Quadro ignorado: formato %u, %ux%u em 0x%08X\n", f[1] & 63, width, height, front);
    return;
  }
  std::lock_guard lock(frame_mutex);
  frame.swap(img);
  frame_w = width; frame_h = height;
  frame_serial++;
  frames++;
}
}  // namespace brasa
