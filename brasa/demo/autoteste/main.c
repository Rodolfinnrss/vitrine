// Autoteste: exercita o sistema por dentro do console e escreve o resultado.
#include "console.h"
static int failures, checks;
#define CHECK(name, cond) do { checks++; if (cond) DbgPrint("ok    %s\n", name); else { failures++; DbgPrint("ERRO  %s\n", name); } } while (0)

static u8 cs[28] __attribute__((aligned(16)));
static volatile u32 atomic_total, locked_total, tls_ok;
static u32 done_sem, start_event, tls_slot;

static u32 atomic_add(volatile u32* p, u32 v) {
  u32 t;
  __asm__ volatile("1: lwarx %0,0,%2\n add %0,%0,%3\n stwcx. %0,0,%2\n bne- 1b" : "=&r"(t), "+m"(*p) : "r"(p), "r"(v) : "cr0");
  return t;
}
static void worker(void* ctx) {
  u32 id = (u32)ctx;
  KeTlsSetValue(tls_slot, id * 7);
  NtWaitForSingleObjectEx(start_event, 1, 0, 0);
  for (int k = 0; k < 20000; k++) {
    atomic_add(&atomic_total, 1);
    if (k % 20 == 0) {
      RtlEnterCriticalSection(cs);
      u32 v = locked_total;
      for (volatile int w = 0; w < 30; w++) {}
      locked_total = v + 1;
      RtlLeaveCriticalSection(cs);
    }
  }
  if (KeTlsGetValue(tls_slot) == id * 7) atomic_add(&tls_ok, 1);
  NtReleaseSemaphore(done_sem, 1, 0);
}

static void test_threads(void) {
  u32 h[4];
  s64 timeout = -50000000;  // 5 s
  RtlInitializeCriticalSection(cs);
  tls_slot = KeTlsAlloc();
  NtCreateEvent(&start_event, 0, 0, 0);
  NtCreateSemaphore(&done_sem, 0, 0, 4);
  for (u32 k = 0; k < 4; k++) ExCreateThread(&h[k], 0, 0, 0, worker, (void*)(k + 1), 0);
  s64 brief = -20000;
  CHECK("espera com prazo expira", NtWaitForSingleObjectEx(done_sem, 1, 0, &brief) == 0x102);
  NtSetEvent(start_event, 0);
  CHECK("espera por todas as threads", NtWaitForMultipleObjectsEx(4, h, 0, 1, 0, &timeout) == 0);
  CHECK("lwarx/stwcx. entre threads", atomic_total == 80000);
  CHECK("secao critica", locked_total == 4000);
  CHECK("memoria por thread (TLS)", tls_ok == 4);
  int n = 0;
  while (NtWaitForSingleObjectEx(done_sem, 1, 0, &brief) == 0) n++;
  CHECK("semaforo conta ate 4", n == 4);
  CHECK("fechar handle", NtClose(h[0]) == 0 && NtClose(h[0]) != 0);
}

static void test_memory(void) {
  u32 base = 0, size = 300000;
  CHECK("alocar memoria virtual", NtAllocateVirtualMemory(&base, &size, 0x3000, 4, 0) == 0 && base && size >= 300000);
  volatile u32* p = (u32*)base;
  int zero = 1;
  for (u32 k = 0; k < size / 4; k += 97) { zero &= p[k] == 0; p[k] = k; }
  CHECK("memoria nova vem zerada", zero);
  CHECK("liberar memoria virtual", NtFreeVirtualMemory(&base, &size, 0x8000, 0) == 0);
  u8* phys = MmAllocatePhysicalMemoryEx(0, 100000, 0x20000004, 0, ~0u, 0x10000);
  u32 pa = MmGetPhysicalAddress(phys);
  phys[5] = 0xAB;
  CHECK("janelas da memoria fisica", phys && *(volatile u8*)(0xC0000000 + pa + 5) == 0xAB && *(volatile u8*)(0xE0000000 + pa - 0x1000 + 5) == 0xAB);
  for (int k = 0; k < 256; k++) phys[k] = 1;
  zero_line(phys + 128 + 9);
  CHECK("dcbz128 zera 128 bytes", phys[127] == 1 && phys[128] == 0 && phys[255] == 0);
  MmFreePhysicalMemory(0, phys);
}

static u32 read_file(const char* path, char* buf, u32 len, u32 offset, u32* got) {
  AnsiString name; IoStatus io = {0, 0}; u32 h = 0; u64 at = offset;
  ObjectAttributes oa = {0, &name, 0x40};
  RtlInitAnsiString(&name, path);
  u32 st = NtOpenFile(&h, 0x80000000, &oa, &io, 1, 0);
  if (st) return st;
  st = NtReadFile(h, 0, 0, 0, &io, buf, len, &at);
  *got = io.info;
  NtClose(h);
  return st;
}
static void test_files(void) {
  char buf[64]; u32 got = 0;
  CHECK("ler arquivo", read_file("game:\\dados.txt", buf, 5, 0, &got) == 0 && got == 5 && buf[0] == 'b' && buf[4] == 'a');
  CHECK("nome sem diferenciar maiusculas, com deslocamento", read_file("game:\\DADOS.TXT", buf, 5, 6, &got) == 0 && buf[0] == 'l' && buf[1] == 'e');
  CHECK("ler ate o fim", read_file("d:\\dados.txt", buf, 64, 9, &got) == 0 && got == 9 && buf[0] == 'a' && buf[8] == '\n');
  CHECK("fim do arquivo", read_file("game:\\dados.txt", buf, 4, 500, &got) == 0xC0000011);
  CHECK("arquivo inexistente", read_file("game:\\nada.bin", buf, 4, 0, &got) == 0xC0000034);
  CHECK("nao sai da pasta do jogo", read_file("game:\\..\\autoteste\\dados.txt", buf, 4, 0, &got) == 0xC0000034);
}

// Instruções VMX128, que o clang não conhece: montadas à mão.
// v35 = v33 op v34, para também testar os registradores acima de 31.
#define F128(d, a, b) ((((d) & 31) << 21) | (((d) >> 5) << 2) | (((a) & 31) << 16) | ((((a) >> 5) & 1) << 5) | (((a) >> 6) << 10) | (((b) & 31) << 11) | ((b) >> 5))
#define LV128(d, op) (0x10000000 | (op) | (((d) & 31) << 21) | (((d) >> 5) << 2) | (11 << 11))
#define RUN128(insn) RUN128_RAW((insn) | F128(67, 33, 98))
#define RUN128I(insn, imm) RUN128_RAW((insn) | (imm) << 16 | F128(67, 0, 98))  // VA é um imediato
#define RUN128_RAW(insn) ({ \
  register const void* pa __asm__("r11") = &va; \
  __asm__ volatile(".long %0" :: "i"(LV128(33, 0xC3)), "r"(pa) : "memory"); pa = &vb; \
  __asm__ volatile(".long %0" :: "i"(LV128(98, 0xC3)), "r"(pa) : "memory"); pa = &vr; \
  __asm__ volatile(".long %0" :: "i"(LV128(67, 0xC3)), "r"(pa) : "memory"); \
  __asm__ volatile(".long %0" :: "i"(insn)); \
  __asm__ volatile(".long %0" :: "i"(LV128(67, 0x1C3)), "r"(pa) : "memory"); })
typedef union { float f[4]; u32 w[4]; u8 b[16]; } Vec;
static Vec va __attribute__((aligned(16))), vb __attribute__((aligned(16))), vr __attribute__((aligned(16)));
static void reset(void) { for (int k = 0; k < 4; k++) { va.f[k] = k + 1; vb.f[k] = 10 * (k + 1); vr.f[k] = 100; } }
static int is4(float a, float b, float c, float d) { return vr.f[0] == a && vr.f[1] == b && vr.f[2] == c && vr.f[3] == d; }
static void test_vmx128(void) {
  reset(); RUN128(0x14000010); CHECK("vaddfp128", is4(11, 22, 33, 44));
  reset(); RUN128(0x14000050); CHECK("vsubfp128", is4(-9, -18, -27, -36));
  reset(); RUN128(0x14000090); CHECK("vmulfp128", is4(10, 40, 90, 160));
  reset(); RUN128(0x140000D0); CHECK("vmaddfp128 (a*b+d)", is4(110, 140, 190, 260));
  reset(); RUN128(0x14000110); CHECK("vmaddcfp128 (a*d+b)", is4(110, 220, 330, 440));
  reset(); RUN128(0x14000150); CHECK("vnmsubfp128 (d-a*b)", is4(90, 60, 10, -60));
  reset(); RUN128(0x14000190); CHECK("vmsum3fp128", is4(140, 140, 140, 140));
  reset(); RUN128(0x140001D0); CHECK("vmsum4fp128", is4(300, 300, 300, 300));
  reset(); RUN128(0x18000300); CHECK("vmrghw128", is4(1, 10, 2, 20));
  reset(); RUN128(0x14000310); CHECK("vxor128", vr.w[0] == (va.w[0] ^ vb.w[0]) && vr.w[3] == (va.w[3] ^ vb.w[3]));
  reset(); RUN128I(0x18000210 | 7 << 6, 4); CHECK("vpermwi128", is4(40, 30, 20, 10));
  reset(); RUN128I(0x18000710 | 1 << 6, 9); CHECK("vrlimi128", is4(20, 100, 100, 10));
  reset(); RUN128I(0x18000730, 2); CHECK("vspltw128", is4(30, 30, 30, 30));
  reset(); RUN128I(0x18000770, 29); CHECK("vspltisw128", (s32)vr.w[0] == -3 && (s32)vr.w[3] == -3);
  reset(); vb.f[0] = -2.75f; RUN128I(0x18000230, 1); CHECK("vcfpsxws128", (s32)vr.w[0] == -5 && vr.w[1] == 40);
}

static void test_patch(void) {
  static u32 code[64] __attribute__((aligned(128)));
  u32 (*fn)(void) = (void*)code;
  int ok = 1;
  for (u32 k = 1; k <= 3; k++) {
    code[0] = 0x38600000 | k; code[1] = 0x4E800020;  // li r3,k ; blr
    __asm__ volatile("dcbst 0,%0\n sync\n icbi 0,%0\n isync" :: "r"(code) : "memory");
    ok &= fn() == k;
  }
  CHECK("codigo gerado em tempo de execucao (icbi)", ok);
}

static void test_video(void) {
  u32* fb = MmAllocatePhysicalMemoryEx(0, 64 * 32 * 4, 0x20000004, 0, ~0u, 4096);
  u32 t0 = timebase();
  for (int f = 0; f < 8; f++) {
    for (int k = 0; k < 64 * 32; k++) fb[k] = 0xFF000000 | (k % 64) << 18 | (k / 64) << 11 | 0x33;
    show_frame(fb, 64, 32);
  }
  u32 ms = (timebase() - t0) / 50000;
  CHECK("8 quadros a 60 Hz (~133 ms)", ms >= 95 && ms < 400);
}

int main(void) {
  DbgPrint("Autoteste do Brasa: %d %u 0x%08X %s %c %5d|%-4d|\n", -42, 42u, 0xBEEF, "texto", 'Z', 7, 7);
  test_memory(); test_files(); test_vmx128(); test_patch(); test_threads(); test_video();
  PadState pad;
  CHECK("controle 4 desconectado", XamInputGetState(3, 0, &pad) == 0x48F);
  CHECK("funcao desconhecida avisa e segue", NaoExiste() == 0xC0000002);
  s64 d = -300000; u32 t0 = timebase(); KeDelayExecutionThread(1, 0, &d); u32 us = (timebase() - t0) / 50;
  CHECK("dormir 30 ms", us >= 29000 && us < 200000);
  DbgPrint("RESULTADO: %d de %d com falha\n", failures, checks);
  HalReturnToFirmware(1);
  return 0;
}
