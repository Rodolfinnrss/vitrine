// Testes do que não dá para exercitar por dentro do console: arquivos
// corrompidos, imagens da GPU e limites da memória.
#include <cstdio>
#include <random>
#include <set>
#include "../src/emulator.h"
using namespace brasa;
static int bad = 0;
#define CHECK(x) do { if (!(x)) { printf("ERRO %s:%d %s\n", __FILE__, __LINE__, #x); bad++; } } while (0)

static std::vector<u8> read(const char* p) {
  std::vector<u8> v;
  if (FILE* f = fopen(p, "rb")) { u8 b[4096]; while (size_t n = fread(b, 1, sizeof b, f)) v.insert(v.end(), b, b + n); fclose(f); }
  return v;
}
static void test_memory() {
  Memory m;
  CHECK(m.ok());
  CHECK(!m.fast(0, 4) && !m.fast(0x40000000, 1));  // página zero e memória livre não existem
  u32 a = m.alloc(0x30000, 0x40000000, 0x50000000);
  CHECK(a && m.write<u32>(a + 0xFFFE, 0x12345678));  // cruza páginas de 64 KB
  CHECK(m.read<u8>(a + 0xFFFE) == 0x12 && m.read<u32>(a + 0xFFFE) == 0x12345678);
  CHECK(!m.copy_in(a + 0x2FFFF, "ab", 2));  // passa do fim
  CHECK(!m.reserve(a + 0x10000, 0x10000));  // sobreposta
  u32 used = m.used_bytes();
  CHECK(m.release(a) && !m.release(a) && m.used_bytes() == used - 0x30000);
  u32 b = m.alloc(0x30000, 0x40000000, 0x50000000);
  bool zero = true;
  for (u32 k = 0; k < 0x30000; k += 4) zero &= m.read<u32>(b + k) == 0;
  CHECK(zero);  // página reaproveitada volta limpa
  CHECK(m.alloc(0x7FFFFFFF, 0x40000000, 0xA0000000) == 0 && m.alloc_phys(0xFFFFFFFF, 0) == ~0u);
  u32 p = m.alloc_phys(1 << 20, 1 << 20);
  CHECK(p != ~0u && !(p & 0xFFFFF) && m.free_phys(p) && !m.free_phys(p));
}
static void test_surface() {
  for (u32 w : {64u, 640u, 1280u}) {  // o ladrilhamento precisa ser uma permutação
    std::set<u32> seen;
    for (u32 y = 0; y < 64; y++) for (u32 x = 0; x < w; x++) seen.insert(tiled_offset_2d(x, y, w));
    CHECK(seen.size() == size_t(w) * 64 && *seen.rbegin() == w * 64 - 1);
  }
  Memory m;
  u32 pa = m.alloc_phys(64 * 32 * 4, 4096);
  for (u32 y = 0; y < 32; y++) for (u32 x = 0; x < 64; x++) m.write<u32>(0xA0000000 + pa + 4 * tiled_offset_2d(x, y, 64), 0xFF000000 | x << 16 | y << 8 | 7);
  u32 f[6] = {1u << 31 | 2u << 22 | 2, 6 | 2 << 6, 0, 0xC14, 0, 0};
  std::vector<u32> out;
  CHECK(decode_surface(m, f, pa, 60, 30, out));
  bool ok = true;
  for (u32 y = 0; y < 30; y++) for (u32 x = 0; x < 60; x++) ok &= out[y * 60 + x] == (0xFF000000 | 7 << 16 | y << 8 | x);  // RGBA
  CHECK(ok);
  f[1] = 20; CHECK(!decode_surface(m, f, pa, 60, 30, out));  // formato desconhecido
  f[1] = 6; CHECK(!decode_surface(m, f, pa, 5000, 30, out));
  CHECK(!decode_surface(m, f, 0x1FFFF000, 1920, 1080, out));  // passa do fim da RAM
}
static void test_loader(const std::vector<u8>& xex) {
  auto load = [](const std::vector<u8>& f) { Memory m; return load_xex(f, m).error; };
  CHECK(!xex.empty() && load(xex).empty());
  CHECK(!load({}).empty() && !load(std::vector<u8>(100, 0)).empty());
  // Bits trocados e cortes ao acaso: pode recusar, mas não pode estourar.
  std::mt19937 rng(7);
  for (int k = 0; k < 400; k++) {
    auto f = xex;
    for (int n = 0; n < 1 + k % 6; n++) f[rng() % (k % 2 ? 0x400 : f.size())] = u8(rng());
    if (k % 3 == 0) f.resize(rng() % f.size());
    load(f);
  }
}
int main() {
  test_memory();
  test_surface();
  test_loader(read(XEX_DIR "/faisca/faisca.xex"));
  puts(bad ? "falhou" : "unidade: tudo certo");
  return bad != 0;
}
