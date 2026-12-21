/* Runtime mínimo para os programas de teste (sem libc). */
typedef unsigned long u64; typedef long i64; typedef unsigned int u32; typedef int i32;
typedef unsigned short u16; typedef short i16; typedef unsigned char u8; typedef signed char i8;

static long sc3(long n, long a, long b, long c) {
  register long r0 __asm__("r0") = n; register long r3 __asm__("r3") = a;
  register long r4 __asm__("r4") = b; register long r5 __asm__("r5") = c;
  __asm__ volatile("sc" : "+r"(r0), "+r"(r3), "+r"(r4), "+r"(r5) :: "memory", "cr0", "r6", "r7", "r8", "r9", "r10", "r11", "r12", "ctr", "xer");
  return r3;
}
static char obuf[4096]; static int olen;
__attribute__((used)) void flush(void) { if (olen) sc3(4, 1, (long)obuf, olen); olen = 0; }
static void putc_(char c) { if (olen == sizeof obuf) flush(); obuf[olen++] = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(u64 v) { char b[24]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void puti(i64 v) { if (v < 0) { putc_('-'); putu(-(u64)v); } else putu(v); }
static void puthex(u64 v, int w) { for (int i = w - 1; i >= 0; i--) putc_("0123456789abcdef"[(v >> (4 * i)) & 15]); }
static u64 dbits(double d) { union { double d; u64 u; } x; x.d = d; return x.u; }
static u32 fbits(float f) { union { float f; u32 u; } x; x.f = f; return x.u; }
static void putd(const char *n, double d) { puts_(n); puts_("="); puthex(dbits(d), 16); putc_('\n'); }
static void kv(const char *n, u64 v) { puts_(n); puts_("="); puthex(v, 16); putc_('\n'); }

static u64 rng_s = 88172645463325252ull;
static u64 rng(void) { rng_s ^= rng_s << 13; rng_s ^= rng_s >> 7; rng_s ^= rng_s << 17; return rng_s; }

void *memset(void *d, int c, unsigned long n) { u8 *p = d; while (n--) *p++ = (u8)c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { u8 *p = d; const u8 *q = s; while (n--) *p++ = *q++; return d; }
void *memmove(void *d, const void *s, unsigned long n) { u8 *p = d; const u8 *q = s; if (p < q) while (n--) *p++ = *q++; else { p += n; q += n; while (n--) *--p = *--q; } return d; }
int memcmp(const void *a, const void *b, unsigned long n) { const u8 *p = a, *q = b; for (; n; n--, p++, q++) if (*p != *q) return *p - *q; return 0; }

int main(void);
__asm__(".section .text._start,\"ax\",@progbits\n.globl _start\n_start:\n bcl 20,31,1f\n1: mflr 12\n addis 2,12,(.TOC.-1b)@ha\n addi 2,2,(.TOC.-1b)@l\n li 0,0\n stdu 0,-128(1)\n bl main\n nop\n mr 31,3\n bl flush\n nop\n mr 3,31\n li 0,1\n sc\n.text\n");
