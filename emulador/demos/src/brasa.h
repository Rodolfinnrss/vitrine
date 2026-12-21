/* Runtime dos programas de demonstração do Brasa (sem libc).
 * Chamadas de sistema do emulador (instrução sc, número em r0):
 *   1      exit(código)
 *   4      write(fd, buf, tamanho)       -> console do emulador
 *   0x100  present(fb, largura, altura)  -> mostra a imagem (RGBA, big-endian)
 *   0x101  input()                       -> botões pressionados (bits)
 *   0x102  time_ms()                     -> milissegundos desde o início
 */
typedef unsigned long u64; typedef long i64; typedef unsigned int u32; typedef int i32;
typedef unsigned short u16; typedef short i16; typedef unsigned char u8; typedef signed char i8;

enum { BTN_UP = 1, BTN_DOWN = 2, BTN_LEFT = 4, BTN_RIGHT = 8, BTN_A = 16, BTN_B = 32, BTN_START = 64 };

static inline long sys3(long n, long a, long b, long c) {
  register long r0 __asm__("r0") = n; register long r3 __asm__("r3") = a;
  register long r4 __asm__("r4") = b; register long r5 __asm__("r5") = c;
  __asm__ volatile("sc" : "+r"(r0), "+r"(r3), "+r"(r4), "+r"(r5) :: "memory", "cr0", "r6", "r7", "r8", "r9", "r10", "r11", "r12", "ctr", "xer");
  return r3;
}

#ifdef TEST_FRAMES
/* No qemu (teste): sem tela; a entrada vem de um roteiro fixo. */
static int test_frame;
static void present(u32 *fb, int w, int h) { (void)fb; (void)w; (void)h; test_frame++; }
static u32 input(void) { int f = test_frame; return (f < 40 ? BTN_UP : 0) | (f > 20 && f < 50 ? BTN_RIGHT : 0) | (f > 60 && f < 90 ? BTN_UP | BTN_LEFT : 0); }
static u32 time_ms(void) { return test_frame * 16; }
#else
static void present(u32 *fb, int w, int h) { sys3(0x100, (long)fb, w, h); }
static u32 input(void) { return (u32)sys3(0x101, 0, 0, 0); }
static u32 time_ms(void) { return (u32)sys3(0x102, 0, 0, 0); }
#endif

static void write_(const void *p, long n) { sys3(4, 1, (long)p, n); }
static void print(const char *s) { long n = 0; while (s[n]) n++; write_(s, n); }
static void print_num(long v) {
  char b[24]; int n = 0; int neg = v < 0; unsigned long u = neg ? -(unsigned long)v : (unsigned long)v;
  do { b[n++] = '0' + u % 10; u /= 10; } while (u);
  if (neg) b[n++] = '-';
  char o[24]; for (int i = 0; i < n; i++) o[i] = b[n - 1 - i];
  write_(o, n);
}

void *memset(void *d, int c, unsigned long n) { u8 *p = d; while (n--) *p++ = (u8)c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { u8 *p = d; const u8 *q = s; while (n--) *p++ = *q++; return d; }

static u32 rng_state = 0x1234567u;
static u32 rnd(void) { rng_state ^= rng_state << 13; rng_state ^= rng_state >> 17; rng_state ^= rng_state << 5; return rng_state; }

#define RGB(r, g, b) (((u32)(r) << 24) | ((u32)(g) << 16) | ((u32)(b) << 8) | 0xFFu)

int main(void);
__asm__(".section .text._start,\"ax\",@progbits\n.globl _start\n_start:\n bcl 20,31,1f\n1: mflr 12\n addis 2,12,(.TOC.-1b)@ha\n addi 2,2,(.TOC.-1b)@l\n li 0,0\n stdu 0,-128(1)\n bl main\n nop\n li 0,1\n sc\n.text\n");
