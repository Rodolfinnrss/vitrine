#pragma once
#include <atomic>
#include <vector>
#include "common.h"

namespace brasa {

// 512 MB de RAM física e um espaço de endereços de 32 bits em páginas de 64 KB.
// As janelas 0xA0000000, 0xC0000000 e 0xE0000000 são espelhos da RAM física.
class Memory {
 public:
  static constexpr u32 kPhysSize = 512u << 20;
  static constexpr u32 kPageShift = 16, kPageSize = 1u << kPageShift;

  Memory();
  ~Memory();
  Memory(const Memory&) = delete;
  Memory& operator=(const Memory&) = delete;
  bool ok() const { return phys_ != nullptr; }

  // Acesso rápido: nullptr se a faixa não estiver mapeada ou cruzar uma página.
  u8* fast(u32 ea, u32 size) const {
    u8* p = table_[ea >> kPageShift];
    u32 o = ea & (kPageSize - 1);
    return LIKELY(p != nullptr) && LIKELY(o + size <= kPageSize) ? p + o : nullptr;
  }
  bool copy_in(u32 ea, const void* src, u32 size);   // host -> console
  bool copy_out(void* dst, u32 ea, u32 size) const;  // console -> host
  bool fill(u32 ea, u8 value, u32 size);
  bool mapped(u32 ea, u32 size) const;

  template <class T> T read(u32 ea) const { u8 b[sizeof(T)] = {}; copy_out(b, ea, sizeof(T)); return load_be<T>(b); }
  template <class T> bool write(u32 ea, T v) { u8 b[sizeof(T)]; store_be<T>(b, v); return copy_in(ea, b, sizeof(T)); }

  // Memória virtual. As faixas são arredondadas para páginas de 64 KB.
  bool reserve(u32 base, u32 size);
  bool commit(u32 base, u32 size);
  u32 find_free(u32 size, u32 lo, u32 hi) const;
  u32 alloc(u32 size, u32 lo, u32 hi);  // reserva + confirma; 0 se não couber
  bool release(u32 base);
  bool decommit(u32 base, u32 size);

  // Memória física contígua. Devolve o endereço físico, ou ~0u se faltar.
  u32 alloc_phys(u32 size, u32 align);
  bool free_phys(u32 pa);
  u32 to_physical(u32 ea) const;  // ~0u se não mapeado
  u32 free_bytes() const { return kPhysSize - used_bytes(); }
  u32 used_bytes() const { return used_pages_ << kPageShift; }  // pode ser lido de outra thread

 private:
  static constexpr u32 kPages = 1u << (32 - kPageShift);
  static constexpr u32 kPhysPages = kPhysSize >> kPageShift;
  struct VPage { u32 base = 0; u32 count = 0; bool reserved = false; };

  int take_phys_page();
  void clean_phys(u32 page);
  void drop_phys(u32 page) { used_pages_ -= used_[page]; used_[page] = 0; }

  u8* phys_ = nullptr;
  std::vector<u8*> table_;
  std::vector<VPage> vpages_;
  std::vector<u8> used_, dirty_;
  std::vector<u32> run_;  // tamanho do bloco físico contíguo iniciado na página
  u32 hint_ = 0;
  std::atomic<u32> used_pages_{0};
};
}  // namespace brasa
