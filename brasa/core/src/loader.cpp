#include "loader.h"
#include <algorithm>

namespace brasa {
namespace {
// Leitura com limite: arquivo truncado ou malicioso vira erro, nunca estouro.
struct Reader {
  const std::vector<u8>& d;
  bool bad = false;
  bool has(u64 at, u64 n) { if (at + n > d.size()) bad = true; return !bad; }
  u32 u32at(u64 at) { return has(at, 4) ? load_be<u32>(&d[at]) : 0; }
  u16 u16at(u64 at) { return has(at, 2) ? load_be<u16>(&d[at]) : 0; }
};
Image fail(const char* why) { Image i; i.error = why; return i; }
constexpr u32 kMaxImage = 256u << 20;
}  // namespace

Image load_xex(const std::vector<u8>& file, Memory& mem) {
  Reader r{file};
  if (file.size() < 24) return fail("O arquivo está incompleto.");
  if (memcmp(file.data(), "XEX2", 4)) return fail("Este arquivo não é um executável XEX2.");
  u32 data = r.u32at(8), sec = r.u32at(16), count = r.u32at(20);
  if (r.bad || count > 256) return fail("O cabeçalho do XEX está corrompido.");

  Image img;
  u32 image_size = r.u32at(sec + 4), format = 0, imports = 0;
  img.base = r.u32at(sec + 0x110);
  for (u32 k = 0; k < count; k++) {
    u32 key = r.u32at(24 + 8 * k), val = r.u32at(28 + 8 * k);
    switch (key) {
      case 0x000003FF: format = val; break;
      case 0x00010100: img.entry = val; break;
      case 0x00010201: img.base = val; break;
      case 0x000103FF: imports = val; break;
      case 0x00020200: if (val) img.stack_size = std::clamp(val, 64u << 10, 16u << 20); break;
      case 0x00020104:
        img.tls_slots = std::clamp(r.u32at(val), 64u, 1024u);
        img.tls_raw = r.u32at(val + 4); img.tls_data_size = r.u32at(val + 8); img.tls_raw_size = r.u32at(val + 12);
        break;
      case 0x00040006: img.title_id = r.u32at(val + 12); break;
    }
  }
  if (r.bad || !format) return fail("O cabeçalho do XEX está corrompido.");
  u32 info = r.u32at(format);
  u16 encryption = r.u16at(format + 4), compression = r.u16at(format + 6);
  if (encryption) return fail("Este XEX está criptografado, como os jogos comerciais. O Brasa só abre XEX sem criptografia.");
  if (compression > 1) return fail("Este XEX usa compressão LZX, que o Brasa ainda não abre.");
  if (!image_size || image_size > kMaxImage || img.tls_data_size > (1u << 20) || img.tls_raw_size > img.tls_data_size)
    return fail("O cabeçalho do XEX está corrompido.");

  std::vector<u8> out(image_size, 0);
  if (compression == 0) {
    u64 n = std::min<u64>(image_size, file.size() > data ? file.size() - data : 0);
    if (!n) return fail("O arquivo está incompleto.");
    memcpy(out.data(), &file[data], n);
  } else {
    u64 in = data, at = 0;
    for (u32 b = format + 8; b + 8 <= format + info; b += 8) {
      u32 n = r.u32at(b), zeros = r.u32at(b + 4);
      if (!r.has(in, n) || at + n + zeros > image_size) return fail("O arquivo está incompleto ou corrompido.");
      if (n) memcpy(&out[at], &file[in], n);
      in += n; at += u64(n) + zeros;
    }
  }
  img.size = image_size;
  if (!mem.reserve(img.base, image_size) || !mem.commit(img.base, image_size) || !mem.copy_in(img.base, out.data(), image_size))
    return fail("Não há memória para carregar este programa.");

  // Alguns programas consultam o próprio cabeçalho, então ele fica na memória.
  if (u32 h = data <= file.size() ? mem.alloc(data, 0x30000000, 0x40000000) : 0) {
    mem.copy_in(h, file.data(), data);
    img.header_address = h;
  }

  if (imports) {
    u32 total = r.u32at(imports), strings = r.u32at(imports + 4), libs = r.u32at(imports + 8);
    std::vector<std::string> names;
    std::string cur;
    if (!r.has(imports + 12, strings) || libs > 64) return fail("A tabela de importações está corrompida.");
    for (u32 k = 0; k < strings; k++) {
      char ch = char(file[imports + 12 + k]);
      if (ch) cur += ch;
      else if (!cur.empty()) names.push_back(std::move(cur)), cur.clear();
    }
    u32 at = imports + 12 + strings;
    for (u32 l = 0; l < libs && at + 40 <= imports + total; l++) {
      u32 size = r.u32at(at), n = r.u16at(at + 38), name = r.u16at(at + 36);
      if (r.bad || size < 40 || name >= names.size()) return fail("A tabela de importações está corrompida.");
      for (u32 k = 0; k < n; k++) {
        u32 addr = r.u32at(at + 40 + 4 * k), v = mem.read<u32>(addr);
        img.imports.push_back({names[name], v & 0xFFFF, (v >> 24) == 1, addr});
      }
      at += size;
    }
    if (r.bad) return fail("A tabela de importações está corrompida.");
  }
  if (img.entry < img.base || img.entry >= img.base + image_size) return fail("O ponto de entrada do programa é inválido.");
  return img;
}

Image load_elf(const std::vector<u8>& f, Memory& mem) {
  Reader r{f};
  if (f.size() < 64 || memcmp(f.data(), "\x7F" "ELF", 4) || f[5] != 2) return fail("ELF inválido.");
  Image img;
  img.is64 = f[4] == 2;
  u32 ph = img.is64 ? r.u32at(36) : r.u32at(28), n = r.u16at(img.is64 ? 56 : 44), step = r.u16at(img.is64 ? 54 : 42);
  img.entry = img.is64 ? r.u32at(28) : r.u32at(24);
  for (u32 k = 0; k < n; k++) {
    u32 p = ph + k * step;
    if (r.u32at(p) != 1) continue;
    u32 off = img.is64 ? r.u32at(p + 12) : r.u32at(p + 4), va = img.is64 ? r.u32at(p + 20) : r.u32at(p + 8);
    u32 fs = img.is64 ? r.u32at(p + 36) : r.u32at(p + 16), ms = img.is64 ? r.u32at(p + 44) : r.u32at(p + 20);
    if (!r.has(off, fs)) return fail("ELF truncado.");
    // Segmentos vizinhos podem dividir uma página de 64 KB.
    for (u64 a = va & ~0xFFFFu; a < u64(va) + ms; a += 0x10000)
      if (!mem.mapped(u32(a), 1) && !(mem.reserve(u32(a), 0x10000) && mem.commit(u32(a), 0x10000))) return fail("Sem memória.");
    if (fs) mem.copy_in(va, &f[off], fs);
  }
  if (r.bad) return fail("ELF inválido.");
  return img;
}
}  // namespace brasa
