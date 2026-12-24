#pragma once
#include <string>
#include <vector>
#include "memory.h"

namespace brasa {
struct Import {
  std::string library;
  u32 ordinal;
  bool function;
  u32 address;  // onde escrever o valor (variável) ou o desvio (função)
};
struct Image {
  u32 entry = 0, base = 0, size = 0;
  u32 stack_size = 256 * 1024;
  u32 title_id = 0;
  bool is64 = false;  // só para ELF
  u32 tls_slots = 64, tls_raw = 0, tls_raw_size = 0, tls_data_size = 0;
  u32 header_address = 0;
  std::vector<Import> imports;
  std::string error;  // vazio se deu certo
};
Image load_xex(const std::vector<u8>& file, Memory& mem);
Image load_elf(const std::vector<u8>& file, Memory& mem);  // usado nos testes da CPU
}  // namespace brasa
