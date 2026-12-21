#include "rt.h"
struct item { i32 key; u16 tag; u8 flag : 3, mode : 5; i64 big; };
static struct item arr[3000];
static int cmp_items(const struct item *a, const struct item *b) { return a->key < b->key ? -1 : a->key > b->key; }
static void qs(struct item *a, int n, int (*cmp)(const struct item *, const struct item *)) {
  while (n > 1) {
    struct item p = a[n / 2]; int i = 0, j = n - 1;
    while (i <= j) { while (cmp(&a[i], &p) < 0) i++; while (cmp(&a[j], &p) > 0) j--; if (i <= j) { struct item t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
    if (j + 1 < n - i) { qs(a, j + 1, cmp); a += i; n -= i; } else { qs(a + i, n - i, cmp); n = j + 1; }
  }
}
static u32 crc_table[256];
static u32 crc32(const u8 *p, int n) { u32 c = ~0u; while (n--) c = crc_table[(c ^ *p++) & 255] ^ (c >> 8); return ~c; }
static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
static const char *names[] = { "zero", "um", "dois", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove" };
__attribute__((noinline)) static int sw(int x) {
  switch (x) { case 0: return 11; case 1: return 23; case 2: return 37; case 3: return 41; case 4: return 59; case 5: return 61; case 6: return 79; case 7: return 83; case 9: return 97; default: return -x; }
}
static u8 sieve[100000];
int main(void) {
  for (u32 i = 0; i < 256; i++) { u32 c = i; for (int k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320u ^ (c >> 1) : c >> 1; crc_table[i] = c; }
  for (int i = 0; i < 3000; i++) { arr[i].key = (i32)rng() % 100000; arr[i].tag = i; arr[i].flag = i & 7; arr[i].mode = (i >> 3) & 31; arr[i].big = (i64)rng(); }
  qs(arr, 3000, cmp_items);
  u64 h = 0; int sorted = 1;
  for (int i = 0; i < 3000; i++) { h = h * 31 + arr[i].key + arr[i].tag * 7 + arr[i].flag * 3 + arr[i].mode + (u64)arr[i].big; if (i && arr[i - 1].key > arr[i].key) sorted = 0; }
  kv("sort", h); kv("sorted", sorted);
  kv("crc", crc32((const u8 *)arr, sizeof arr));
  kv("fib25", fib(25));
  int primes = 0; for (int i = 2; i < 100000; i++) if (!sieve[i]) { primes++; for (int j = i * 2; j < 100000; j += i) sieve[j] = 1; }
  kv("primes", primes);
  int s = 0; for (int i = -5; i < 20; i++) s = s * 3 + sw(i); kv("switch", (u32)s);
  char buf[64]; int n = 0; for (int i = 0; i < 10; i++) { const char *p = names[i]; while (*p) buf[n++ % 64] ^= *p++; }
  u64 hb = 0; for (int i = 0; i < 64; i++) hb = hb * 131 + (u8)buf[i]; kv("str", hb);
  i64 acc = 0; for (i64 k = 1; k < 5000; k++) acc += (k * k * k) % 9973 - (acc >> 3);
  kv("acc", acc);
  return 0;
}
