#include "memory.h"
#include <sys/mman.h>
#include <algorithm>

namespace brasa {
static constexpr u32 kEWindowBias = 0x1000;  // a janela 0xE0000000 começa em 0x1000

Memory::Memory() : table_(kPages, nullptr), vpages_(kPages), used_(kPhysPages, 0), dirty_(kPhysPages, 0), run_(kPhysPages, 0) {
  // Anônima e privada: o sistema só gasta RAM nas páginas realmente tocadas.
  void* p = mmap(nullptr, size_t(kPhysSize) + kEWindowBias, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANON | MAP_NORESERVE, -1, 0);
  if (p == MAP_FAILED) return;
  phys_ = static_cast<u8*>(p);
  for (u32 i = 0; i < kPhysPages; i++) {
    u8* host = phys_ + (size_t(i) << kPageShift);
    table_[0xA000 + i] = host;
    table_[0xC000 + i] = host;
    if (i < kPhysPages - 0x40) table_[0xE000 + i] = host + kEWindowBias;
  }
}

Memory::~Memory() { if (phys_) munmap(phys_, size_t(kPhysSize) + kEWindowBias); }

template <class F> static bool each_chunk(u32 ea, u32 size, F f) {
  u32 done = 0;
  while (done < size) {
    u32 at = ea + done;
    u32 n = std::min(size - done, Memory::kPageSize - (at & (Memory::kPageSize - 1)));
    if (!f(at, done, n)) return false;
    done += n;
  }
  return true;
}

bool Memory::mapped(u32 ea, u32 size) const {
  return each_chunk(ea, size, [&](u32 at, u32, u32) { return table_[at >> kPageShift] != nullptr; });
}
bool Memory::copy_in(u32 ea, const void* src, u32 size) {
  if (!mapped(ea, size)) return false;
  return each_chunk(ea, size, [&](u32 at, u32 off, u32 n) { memcpy(fast(at, n), static_cast<const u8*>(src) + off, n); return true; });
}
bool Memory::copy_out(void* dst, u32 ea, u32 size) const {
  if (!mapped(ea, size)) return false;
  return each_chunk(ea, size, [&](u32 at, u32 off, u32 n) { memcpy(static_cast<u8*>(dst) + off, fast(at, n), n); return true; });
}
bool Memory::fill(u32 ea, u8 value, u32 size) {
  if (!mapped(ea, size)) return false;
  return each_chunk(ea, size, [&](u32 at, u32, u32 n) { memset(fast(at, n), value, n); return true; });
}

int Memory::take_phys_page() {
  for (u32 k = 0; k < kPhysPages; k++) {
    u32 i = (hint_ + k) % kPhysPages;
    if (!used_[i]) { hint_ = i + 1; clean_phys(i); return int(i); }
  }
  return -1;
}
void Memory::clean_phys(u32 page) {
  // Páginas novas do mmap já vêm zeradas; só limpa as reaproveitadas.
  if (dirty_[page]) memset(phys_ + (size_t(page) << kPageShift), 0, kPageSize);
  used_[page] = dirty_[page] = 1;
  used_pages_++;
}

static void page_range(u32 base, u32 size, u32& first, u32& count) {
  first = base >> Memory::kPageShift;
  count = u32((u64(base & (Memory::kPageSize - 1)) + size + Memory::kPageSize - 1) >> Memory::kPageShift);
}

bool Memory::reserve(u32 base, u32 size) {
  u32 first, n; page_range(base, size, first, n);
  if (!n || first == 0 || u64(first) + n > 0xA000) return false;
  for (u32 i = first; i < first + n; i++) if (vpages_[i].reserved) return false;
  for (u32 i = first; i < first + n; i++) vpages_[i] = {first, n, true};
  return true;
}
bool Memory::commit(u32 base, u32 size) {
  u32 first, n; page_range(base, size, first, n);
  if (!n || u64(first) + n > 0xA000) return false;
  u32 missing = 0;
  for (u32 i = first; i < first + n; i++) {
    if (!vpages_[i].reserved) return false;
    missing += table_[i] == nullptr;
  }
  if (u64(missing) << kPageShift > free_bytes()) return false;
  for (u32 i = first; i < first + n; i++)
    if (!table_[i]) table_[i] = phys_ + (size_t(take_phys_page()) << kPageShift);
  return true;
}
u32 Memory::find_free(u32 size, u32 lo, u32 hi) const {
  u32 need = u32((u64(size) + kPageSize - 1) >> kPageShift), run = 0;
  if (!need) return 0;
  for (u32 i = std::max(lo >> kPageShift, 1u); i < (hi >> kPageShift); i++) {
    run = vpages_[i].reserved ? 0 : run + 1;
    if (run == need) return (i + 1 - need) << kPageShift;
  }
  return 0;
}
u32 Memory::alloc(u32 size, u32 lo, u32 hi) {
  u32 base = find_free(size, lo, hi);
  if (!base || !reserve(base, size)) return 0;
  if (!commit(base, size)) { release(base); return 0; }
  return base;
}
bool Memory::decommit(u32 base, u32 size) {
  // Só libera páginas de 64 KB inteiras dentro da faixa pedida.
  u32 first = u32((u64(base) + kPageSize - 1) >> kPageShift), last = u32((u64(base) + size) >> kPageShift);
  for (u32 i = first; i < last && i < 0xA000; i++) {
    if (!table_[i]) continue;
    drop_phys(u32((table_[i] - phys_) >> kPageShift));
    table_[i] = nullptr;
  }
  return true;
}
bool Memory::release(u32 base) {
  u32 p = base >> kPageShift;
  if (p >= 0xA000 || !vpages_[p].reserved) return false;
  VPage v = vpages_[p];
  decommit(v.base << kPageShift, v.count << kPageShift);
  for (u32 i = v.base; i < v.base + v.count; i++) vpages_[i] = {};
  return true;
}

u32 Memory::alloc_phys(u32 size, u32 align) {
  u32 need = u32((u64(size) + kPageSize - 1) >> kPageShift);
  u32 step = std::max(1u, align >> kPageShift);
  // A janela 0xE0000000 não alcança os últimos 4 MB, então ninguém recebe esse trecho.
  constexpr u32 top = kPhysPages - 0x40;
  if (!need || need > top) return ~0u;
  // Do topo para baixo, para não disputar com as páginas virtuais avulsas.
  for (s64 at = s64((top - need) / step) * step; at >= 0; at -= step) {
    u32 n = 0;
    while (n < need && !used_[at + n]) n++;
    if (n < need) continue;
    for (u32 i = 0; i < need; i++) clean_phys(u32(at) + i);
    run_[at] = need;
    return u32(at) << kPageShift;
  }
  return ~0u;
}
bool Memory::free_phys(u32 pa) {
  u32 p = pa >> kPageShift;
  if (p >= kPhysPages || !run_[p]) return false;
  for (u32 i = 0; i < run_[p]; i++) drop_phys(p + i);
  run_[p] = 0;
  return true;
}
u32 Memory::to_physical(u32 ea) const {
  u8* p = fast(ea, 1);
  return p ? u32(p - phys_) : ~0u;
}
}  // namespace brasa
