// Funções do sistema do console (xboxkrnl.exe e xam.xex), reescritas aqui.
// Os programas as importam por número (ordinal), não por nome.
#include <algorithm>
#include <fstream>
#include <iterator>
#include "emulator.h"

namespace brasa {
namespace {
constexpr u32 kOk = 0, kInvalidHandle = 0xC0000008, kInvalidParameter = 0xC000000D, kNoMemory = 0xC0000017;
constexpr u32 kNotFound = 0xC0000034, kEndOfFile = 0xC0000011, kAccessDenied = 0xC0000022, kUnsuccessful = 0xC0000001;

#define HLE(name) void name([[maybe_unused]] Emulator& e, [[maybe_unused]] Cpu& c)
inline u32 arg(Cpu& c, int n) {
  if (n < 8) return u32(c.gpr[3 + n]);
  return u32(c.read<u64>(u32(c.gpr[1]) + 0x50 + (n - 8) * 8));  // o resto vem pela pilha
}
inline void ret(Cpu& c, u32 v) { c.gpr[3] = v; }
inline void put32(Cpu& c, u32 ptr, u32 v) { if (ptr) c.write<u32>(ptr, v); }

std::string read_string(Cpu& c, u32 ptr, u32 max = 4096) {
  std::string s;
  while (ptr && s.size() < max && c.mem->mapped(ptr, 1)) {
    char ch = char(c.read<u8>(ptr++));
    if (!ch) break;
    s += ch;
  }
  return s;
}
std::string object_name(Cpu& c, u32 attributes) {  // OBJECT_ATTRIBUTES -> ANSI_STRING
  u32 str = attributes ? c.read<u32>(attributes + 4) : 0;
  if (!str) return {};
  return read_string(c, c.read<u32>(str + 4), c.read<u16>(str));
}

// ------------------------------------------------------------------- diversos
HLE(DbgPrint) {
  std::string f = read_string(c, arg(c, 0)), out;
  int next = 1;
  for (size_t k = 0; k < f.size(); k++) {
    if (f[k] != '%') { out += f[k]; continue; }
    std::string spec = "%";
    while (++k < f.size() && strchr("-+ #0123456789.", f[k])) spec += f[k];
    bool wide = false;
    while (k < f.size() && strchr("hlIwq", f[k])) { wide |= f.compare(k, 2, "ll") == 0 || f[k] == 'I'; k++; }
    if (k >= f.size()) break;
    if (f[k] == '%') { out += '%'; continue; }
    if (spec.size() > 12) spec = "%";
    int n = next++;
    u64 v = n < 8 ? c.gpr[3 + n] : c.read<u64>(u32(c.gpr[1]) + 0x50 + (n - 8) * 8);
    char buf[512] = "";
    if (strchr("di", f[k])) snprintf(buf, sizeof buf, (spec + "lld").c_str(), wide ? (long long)v : (long long)s32(v));
    else if (strchr("uxXo", f[k])) snprintf(buf, sizeof buf, (spec + "ll" + f[k]).c_str(), wide ? (unsigned long long)v : (unsigned long long)u32(v));
    else if (strchr("fgeE", f[k])) snprintf(buf, sizeof buf, (spec + f[k]).c_str(), bits<double>(v));
    else if (f[k] == 'p') snprintf(buf, sizeof buf, "%08X", u32(v));
    else if (f[k] == 'c') snprintf(buf, sizeof buf, "%c", int(v & 255));
    else if (f[k] == 's') snprintf(buf, sizeof buf, (spec + "s").c_str(), read_string(c, u32(v), 500).c_str());
    out += buf;
  }
  e.log("%s", out.c_str());
  ret(c, kOk);
}
HLE(ReturnZero) { ret(c, 0); }
HLE(KeBugCheck) { c.fault("o programa parou com o erro 0x%08X", arg(c, 0)); }
HLE(HalReturnToFirmware) { e.exit_title("O programa pediu para sair."); }
HLE(KeGetCurrentProcessType) { ret(c, 1); }
HLE(KeQueryPerformanceFrequency) { ret(c, 50000000); }
HLE(KeQuerySystemTime) { if (u32 p = arg(c, 0)) c.write<u64>(p, Emulator::system_time()); }
HLE(XexCheckExecutablePrivilege) { ret(c, 0); }
HLE(XexGetModuleHandle) {
  // Só o próprio executável está carregado como módulo.
  bool self = arg(c, 0) == 0;
  put32(c, arg(c, 1), self ? e.module_handle : 0);
  ret(c, self ? kOk : kNotFound);
}
HLE(RtlImageXexHeaderField) {
  u32 h = arg(c, 0), key = arg(c, 1), n = h ? c.read<u32>(h + 20) : 0;
  for (u32 k = 0; k < std::min(n, 256u); k++) {
    if (c.read<u32>(h + 24 + 8 * k) != key) continue;
    u32 at = h + 28 + 8 * k, size = key & 255;
    return ret(c, size == 0 ? c.read<u32>(at) : size == 1 ? at : h + c.read<u32>(at));
  }
  ret(c, 0);
}
HLE(RtlNtStatusToDosError) {
  switch (arg(c, 0)) {
    case kOk: return ret(c, 0);
    case kNotFound: return ret(c, 2);
    case kAccessDenied: return ret(c, 5);
    case kInvalidHandle: return ret(c, 6);
    case kNoMemory: return ret(c, 8);
    case kEndOfFile: return ret(c, 38);
    case kInvalidParameter: return ret(c, 87);
    default: return ret(c, 317);
  }
}
HLE(RtlInitAnsiString) {
  u32 dst = arg(c, 0), src = arg(c, 1), n = u32(read_string(c, src, 0xFFFE).size());
  c.write<u16>(dst, u16(n)); c.write<u16>(dst + 2, u16(src ? n + 1 : 0)); c.write<u32>(dst + 4, src);
}
HLE(RtlFillMemoryUlong) { for (u32 p = arg(c, 0), n = arg(c, 1) / 4, v = arg(c, 2); n && c.stop == Stop::None; n--, p += 4) c.write<u32>(p, v); }

// -------------------------------------------------------------------- memória
HLE(NtAllocateVirtualMemory) {
  u32 pbase = arg(c, 0), psize = arg(c, 1), type = arg(c, 2);
  u32 base = c.read<u32>(pbase), size = c.read<u32>(psize);
  if (!size || size > Memory::kPhysSize || !(type & 0x3000)) return ret(c, kInvalidParameter);
  bool commit = type & 0x1000, reserve = type & 0x2000;
  if (!base) {
    base = e.mem.find_free(size, 0x40000000, 0x70000000);
    reserve = true;
    if (!base) return ret(c, kNoMemory);
  } else {
    size += base & 0xFFFF; base &= ~0xFFFFu;
  }
  bool fresh = reserve && e.mem.reserve(base, size);
  if (reserve && !fresh && !commit) return ret(c, kNoMemory);
  if (commit && !e.mem.commit(base, size)) { if (fresh) e.mem.release(base); return ret(c, kNoMemory); }
  c.write<u32>(pbase, base);
  c.write<u32>(psize, (size + 0xFFFF) & ~0xFFFFu);
  ret(c, kOk);
}
HLE(NtFreeVirtualMemory) {
  u32 base = c.read<u32>(arg(c, 0)), type = arg(c, 2);
  bool ok = type & 0x8000 ? e.mem.release(base) : e.mem.decommit(base, c.read<u32>(arg(c, 1)));
  ret(c, ok ? kOk : kInvalidParameter);
}
HLE(MmAllocatePhysicalMemoryEx) {
  u32 pa = e.mem.alloc_phys(arg(c, 1), arg(c, 5));
  ret(c, pa == ~0u ? 0 : 0xA0000000 + pa);
}
HLE(MmFreePhysicalMemory) { e.mem.free_phys(arg(c, 1) & 0x1FFFFFFF); }
HLE(MmGetPhysicalAddress) { u32 pa = e.mem.to_physical(arg(c, 0)); ret(c, pa == ~0u ? 0 : pa); }

// -------------------------------------------------------------------- threads
HLE(ExCreateThread) {
  u32 startup = arg(c, 3), fn = arg(c, 4), ctx = arg(c, 5), flags = arg(c, 6);
  Thread* t = startup ? e.create_thread(startup, fn, ctx, arg(c, 1) ? arg(c, 1) : e.image.stack_size, flags & 1)
                      : e.create_thread(fn, ctx, 0, arg(c, 1) ? arg(c, 1) : e.image.stack_size, flags & 1);
  if (!t) return ret(c, kNoMemory);
  put32(c, arg(c, 0), e.add_handle({t->object, nullptr}));
  put32(c, arg(c, 2), t->id);
  ret(c, kOk);
}
HLE(ExTerminateThread) { e.end_thread(e.current(), arg(c, 0)); }
HLE(NtResumeThread) {
  Handle* h = e.find_handle(arg(c, 0));
  Thread* t = h ? e.thread_by_object(h->object) : nullptr;
  if (!t) return ret(c, kInvalidHandle);
  put32(c, arg(c, 1), t->suspended);
  t->suspended = false;
  ret(c, kOk);
}
HLE(KeDelayExecutionThread) { e.wait({}, false, e.parse_timeout(arg(c, 2))); }
HLE(KeTlsAlloc) {
  for (u32 k = 0; k < e.image.tls_slots; k++) if (!e.tls_used[k]) { e.tls_used[k] = true; return ret(c, k); }
  ret(c, ~0u);
}
HLE(KeTlsFree) { u32 k = arg(c, 0); bool ok = k < e.image.tls_slots && e.tls_used[k]; if (ok) e.tls_used[k] = false; ret(c, ok); }
HLE(KeTlsGetValue) { u32 k = arg(c, 0); ret(c, k < e.image.tls_slots ? c.read<u32>(e.current().tls + 4 * k) : 0); }
HLE(KeTlsSetValue) { u32 k = arg(c, 0); bool ok = k < e.image.tls_slots; if (ok) c.write<u32>(e.current().tls + 4 * k, arg(c, 1)); ret(c, ok); }

// -------------------------------------------------------------- sincronização
u32 set_signal(Cpu& c, u32 obj, u32 v) { u32 old = c.read<u32>(obj + 4); c.write<u32>(obj + 4, v); return old; }
HLE(KeSetEvent) { ret(c, set_signal(c, arg(c, 0), 1)); }
HLE(KeResetEvent) { ret(c, set_signal(c, arg(c, 0), 0)); }
u32 release_semaphore(Cpu& c, u32 obj, u32 n, u32& old) {
  old = c.read<u32>(obj + 4);
  u32 limit = c.read<u32>(obj + 0x10);
  if (u64(old) + n > limit) return 0xC0000047;  // STATUS_SEMAPHORE_LIMIT_EXCEEDED
  c.write<u32>(obj + 4, old + n);
  return kOk;
}
HLE(KeReleaseSemaphore) { u32 old; release_semaphore(c, arg(c, 0), arg(c, 2), old); ret(c, old); }
HLE(NtCreateEvent) { put32(c, arg(c, 0), e.add_handle({e.new_object(u8(arg(c, 2) & 1), arg(c, 3) != 0), nullptr})); ret(c, kOk); }
HLE(NtCreateSemaphore) {
  u32 o = e.new_object(5, s32(arg(c, 2)));
  c.write<u32>(o + 0x10, arg(c, 3));
  put32(c, arg(c, 0), e.add_handle({o, nullptr}));
  ret(c, kOk);
}
HLE(NtCreateMutant) {
  u32 o = e.new_object(2, 1);
  if (arg(c, 2)) { c.write<u32>(o + 0x18, e.current().object); c.write<u32>(o + 0x10, 1); }
  put32(c, arg(c, 0), e.add_handle({o, nullptr}));
  ret(c, kOk);
}
u32 object_of(Emulator& e, u32 handle) { Handle* h = e.find_handle(handle); return h ? h->object : 0; }
HLE(NtSetEvent) { u32 o = object_of(e, arg(c, 0)); if (!o) return ret(c, kInvalidHandle); put32(c, arg(c, 1), set_signal(c, o, 1)); ret(c, kOk); }
HLE(NtClearEvent) { u32 o = object_of(e, arg(c, 0)); if (!o) return ret(c, kInvalidHandle); set_signal(c, o, 0); ret(c, kOk); }
HLE(NtReleaseSemaphore) {
  u32 o = object_of(e, arg(c, 0)), old = 0;
  if (!o) return ret(c, kInvalidHandle);
  u32 st = release_semaphore(c, o, arg(c, 1), old);
  put32(c, arg(c, 2), old);
  ret(c, st);
}
HLE(NtReleaseMutant) {
  u32 o = object_of(e, arg(c, 0));
  if (!o) return ret(c, kInvalidHandle);
  if (c.read<u32>(o + 0x18) != e.current().object) return ret(c, 0xC0000046);  // STATUS_MUTANT_NOT_OWNED
  u32 n = c.read<u32>(o + 0x10) - 1;
  c.write<u32>(o + 0x10, n);
  if (!n) c.write<u32>(o + 0x18, 0);
  ret(c, kOk);
}
HLE(KeWaitForSingleObject) { e.wait({arg(c, 0)}, false, e.parse_timeout(arg(c, 4))); }
HLE(NtWaitForSingleObjectEx) {
  u32 o = object_of(e, arg(c, 0));
  if (!o) return ret(c, kInvalidHandle);
  e.wait({o}, false, e.parse_timeout(arg(c, 3)));
}
void wait_many(Emulator& e, Cpu& c, bool handles, u32 timeout) {
  u32 n = arg(c, 0), list = arg(c, 1);
  if (!n || n > 64) return ret(c, kInvalidParameter);
  std::vector<u32> objs;
  for (u32 k = 0; k < n; k++) {
    u32 v = c.read<u32>(list + 4 * k);
    if (handles && !(v = object_of(e, v))) return ret(c, kInvalidHandle);
    objs.push_back(v);
  }
  e.wait(std::move(objs), arg(c, 2) == 0, e.parse_timeout(timeout));  // 0 = todos, 1 = qualquer um
}
HLE(KeWaitForMultipleObjects) { wait_many(e, c, false, arg(c, 6)); }
HLE(NtWaitForMultipleObjectsEx) { wait_many(e, c, true, arg(c, 5)); }

// RTL_CRITICAL_SECTION: +0x10 contagem (-1 livre), +0x14 recursão, +0x18 dono
HLE(RtlInitializeCriticalSection) {
  u32 cs = arg(c, 0);
  e.mem.fill(cs, 0, 0x1C);
  c.write<u8>(cs, 1);
  c.write<u32>(cs + 0x10, ~0u);
  ret(c, kOk);
}
bool try_enter(Emulator& e, Cpu& c, u32 cs) {
  u32 me = e.current().object, owner = c.read<u32>(cs + 0x18);
  if (owner && owner != me) return false;
  c.write<u32>(cs + 0x10, c.read<u32>(cs + 0x10) + 1);
  c.write<u32>(cs + 0x14, c.read<u32>(cs + 0x14) + 1);
  c.write<u32>(cs + 0x18, me);
  return true;
}
HLE(RtlEnterCriticalSection) { if (!try_enter(e, c, arg(c, 0))) e.retry_later(c); }
HLE(RtlTryEnterCriticalSection) { ret(c, try_enter(e, c, arg(c, 0))); }
HLE(RtlLeaveCriticalSection) {
  u32 cs = arg(c, 0), n = c.read<u32>(cs + 0x14) - 1;
  c.write<u32>(cs + 0x10, c.read<u32>(cs + 0x10) - 1);
  c.write<u32>(cs + 0x14, n);
  if (!n) c.write<u32>(cs + 0x18, 0);
}
HLE(KfAcquireSpinLock) {
  u32 l = arg(c, 0);
  if (c.read<u32>(l)) return e.retry_later(c);
  c.write<u32>(l, e.current().object);
  ret(c, 0);  // IRQL anterior
}
HLE(KfReleaseSpinLock) { c.write<u32>(arg(c, 0), 0); }

// ------------------------------------------------------------------- arquivos
// Só leitura: o Brasa nunca altera os arquivos do jogo.
void io_status(Cpu& c, u32 iosb, u32 st, u32 info) { if (iosb) { c.write<u32>(iosb, st); c.write<u32>(iosb + 4, info); } }
u32 open_file(Emulator& e, Cpu& c, u32 out, u32 attrs, u32 iosb) {
  std::string name = object_name(c, attrs), path = e.host_path(name);
  std::ifstream in;
  if (!path.empty()) in.open(path, std::ios::binary);
  if (!in.is_open()) { e.log("Arquivo não encontrado: %s\n", name.c_str()); io_status(c, iosb, kNotFound, 0); return kNotFound; }
  auto f = std::make_shared<FileHandle>();
  f->data.assign(std::istreambuf_iterator<char>(in), {});
  put32(c, out, e.add_handle({e.new_object(0, 1), std::move(f)}));
  io_status(c, iosb, kOk, 1);
  return kOk;
}
HLE(NtCreateFile) { ret(c, open_file(e, c, arg(c, 0), arg(c, 2), arg(c, 3))); }
HLE(NtOpenFile) { ret(c, open_file(e, c, arg(c, 0), arg(c, 2), arg(c, 3))); }
HLE(NtReadFile) {
  Handle* h = e.find_handle(arg(c, 0));
  u32 ev = arg(c, 1), iosb = arg(c, 4), buf = arg(c, 5), len = arg(c, 6), poff = arg(c, 7);
  if (!h || !h->file) return ret(c, kInvalidHandle);
  FileHandle& f = *h->file;
  if (poff && c.read<u64>(poff) < 0xFFFFFFFE00000000ull) f.pos = c.read<u64>(poff);
  u32 n = f.pos < f.data.size() ? u32(std::min<u64>(len, f.data.size() - f.pos)) : 0;
  u32 st = !n && len ? kEndOfFile : kOk;
  if (n && !e.mem.copy_in(buf, &f.data[f.pos], n)) return ret(c, 0xC0000005);
  f.pos += n;
  io_status(c, iosb, st, n);
  if (u32 o = object_of(e, ev)) set_signal(c, o, 1);
  ret(c, st);
}
HLE(NtWriteFile) { io_status(c, arg(c, 4), kAccessDenied, 0); ret(c, kAccessDenied); }
HLE(NtQueryInformationFile) {
  Handle* h = e.find_handle(arg(c, 0));
  u32 iosb = arg(c, 1), out = arg(c, 2), cls = arg(c, 4);
  if (!h || !h->file) return ret(c, kInvalidHandle);
  u64 size = h->file->data.size();
  if (cls == 5) {  // tamanho
    c.write<u64>(out, size); c.write<u64>(out + 8, size); c.write<u32>(out + 16, 1); c.write<u32>(out + 20, 0);
    io_status(c, iosb, kOk, 24); return ret(c, kOk);
  }
  if (cls == 14) { c.write<u64>(out, h->file->pos); io_status(c, iosb, kOk, 8); return ret(c, kOk); }
  if (cls == 34) {  // tamanho e datas
    e.mem.fill(out, 0, 56); c.write<u64>(out + 32, size); c.write<u64>(out + 40, size); c.write<u32>(out + 48, 0x80);
    io_status(c, iosb, kOk, 56); return ret(c, kOk);
  }
  ret(c, kUnsuccessful);
}
HLE(NtSetInformationFile) {
  Handle* h = e.find_handle(arg(c, 0));
  if (!h || !h->file) return ret(c, kInvalidHandle);
  if (arg(c, 4) != 14) return ret(c, kAccessDenied);
  h->file->pos = c.read<u64>(arg(c, 2));
  io_status(c, arg(c, 1), kOk, 0);
  ret(c, kOk);
}
HLE(NtClose) { ret(c, e.close_handle(arg(c, 0)) ? kOk : kInvalidHandle); }

// ------------------------------------------------------------ vídeo e controle
HLE(VdQueryVideoMode) {
  u32 p = arg(c, 0);
  e.mem.fill(p, 0, 48);
  c.write<u32>(p, 1280); c.write<u32>(p + 4, 720); c.write<u32>(p + 12, 1); c.write<u32>(p + 16, 1);
  c.write<u32>(p + 20, bits<u32>(60.0f)); c.write<u32>(p + 24, 1);
}
HLE(VdSwap) {
  u32 pfront = arg(c, 5), pw = arg(c, 8), ph = arg(c, 9);
  e.present(arg(c, 1), pfront ? c.read<u32>(pfront) : 0, pw ? c.read<u32>(pw) : 0, ph ? c.read<u32>(ph) : 0);
  // Segura a thread até a próxima atualização da tela, a 60 Hz.
  constexpr u64 kFrame = 1000000000ull / 60;
  u64 now = Emulator::now_ns();
  e.next_vblank += kFrame;
  if (e.next_vblank + kFrame < now) e.next_vblank = now + kFrame;  // tolera no máximo um quadro de atraso
  e.wait({}, false, e.next_vblank);
}
HLE(XamInputGetState) {
  u32 user = arg(c, 0) == 0xFF ? 0 : arg(c, 0), out = arg(c, 2);
  std::lock_guard lock(e.pad_mutex);
  if (user >= 4 || !e.pads[user].connected) return ret(c, 0x48F);  // ERROR_DEVICE_NOT_CONNECTED
  if (out) {
    const brasa_pad& p = e.pads[user].pad;
    c.write<u32>(out, e.pads[user].packet); c.write<u16>(out + 4, p.buttons);
    c.write<u8>(out + 6, p.left_trigger); c.write<u8>(out + 7, p.right_trigger);
    c.write<u16>(out + 8, u16(p.lx)); c.write<u16>(out + 10, u16(p.ly)); c.write<u16>(out + 12, u16(p.rx)); c.write<u16>(out + 14, u16(p.ry));
  }
  ret(c, 0);
}

#define E(ord, fn) {ord, {#fn, fn}}
#define NOP(ord, name) {ord, {#name, ReturnZero}}
const std::unordered_map<u32, Export> kernel = {
  E(0x003, DbgPrint), E(0x00D, ExCreateThread), E(0x019, ExTerminateThread), E(0x028, HalReturnToFirmware),
  E(0x052, KeBugCheck), E(0x05A, KeDelayExecutionThread), NOP(0x05F, KeEnterCriticalRegion), E(0x066, KeGetCurrentProcessType),
  NOP(0x07D, KeLeaveCriticalRegion), E(0x083, KeQueryPerformanceFrequency), E(0x084, KeQuerySystemTime), NOP(0x085, KeRaiseIrqlToDpcLevel),
  E(0x088, KeReleaseSemaphore), E(0x08F, KeResetEvent), NOP(0x097, KeSetAffinityThread), NOP(0x099, KeSetBasePriorityThread),
  E(0x09D, KeSetEvent), E(0x0AF, KeWaitForMultipleObjects), E(0x0B0, KeWaitForSingleObject), E(0x0B1, KfAcquireSpinLock),
  NOP(0x0B3, KfLowerIrql), E(0x0B4, KfReleaseSpinLock), E(0x0BA, MmAllocatePhysicalMemoryEx), E(0x0BD, MmFreePhysicalMemory),
  E(0x0BE, MmGetPhysicalAddress), E(0x0CC, NtAllocateVirtualMemory), E(0x0CD, NtClearEvent), E(0x0CF, NtClose),
  E(0x0D1, NtCreateEvent), E(0x0D2, NtCreateFile), E(0x0D4, NtCreateMutant), E(0x0D5, NtCreateSemaphore),
  E(0x0DC, NtFreeVirtualMemory), E(0x0DF, NtOpenFile), E(0x0E8, NtQueryInformationFile), E(0x0F0, NtReadFile),
  E(0x0F2, NtReleaseMutant), E(0x0F3, NtReleaseSemaphore), E(0x0F5, NtResumeThread), E(0x0F6, NtSetEvent),
  E(0x0F7, NtSetInformationFile), E(0x0FD, NtWaitForSingleObjectEx), E(0x0FE, NtWaitForMultipleObjectsEx), E(0x0FF, NtWriteFile),
  E(0x125, RtlEnterCriticalSection), E(0x126, RtlFillMemoryUlong), E(0x12B, RtlImageXexHeaderField), E(0x12C, RtlInitAnsiString),
  E(0x12E, RtlInitializeCriticalSection), {0x12F, {"RtlInitializeCriticalSectionAndSpinCount", RtlInitializeCriticalSection}},
  E(0x130, RtlLeaveCriticalSection), E(0x135, RtlNtStatusToDosError), E(0x141, RtlTryEnterCriticalSection),
  E(0x152, KeTlsAlloc), E(0x153, KeTlsFree), E(0x154, KeTlsGetValue), E(0x155, KeTlsSetValue),
  E(0x194, XexCheckExecutablePrivilege), E(0x195, XexGetModuleHandle), E(0x1CA, VdQueryVideoMode), E(0x25B, VdSwap),
};
const std::unordered_map<u32, Export> xam = { E(0x191, XamInputGetState) };
}  // namespace

const Export* find_export(const std::string& lib, u32 ord) {
  const auto& t = lib == "xam.xex" ? xam : kernel;
  if (&t == &kernel && lib != "xboxkrnl.exe") return nullptr;
  auto it = t.find(ord);
  return it == t.end() ? nullptr : &it->second;
}
u32 export_variable(Emulator& e, const std::string& lib, u32 ord) {
  if (lib != "xboxkrnl.exe") return 0;
  switch (ord) {
    case 0x193: return e.kernel_page + 0x200;  // XexExecutableModuleHandle
    default: return 0;
  }
}
}  // namespace brasa
