#include "rt.h"
double sqrt(double x) { double r; __asm__("fsqrt %0,%1" : "=f"(r) : "f"(x)); return r; }
static double m1[12][12], m2[12][12], m3[12][12];
__attribute__((noinline)) static double newton_sqrt(double x) { double g = x > 1 ? x / 2 : 1; for (int i = 0; i < 40; i++) g = 0.5 * (g + x / g); return g; }
__attribute__((noinline)) static float sinf_(float x) { float x2 = x * x; return x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72)))); }
int main(void) {
  for (int i = 0; i < 12; i++) for (int j = 0; j < 12; j++) { m1[i][j] = (double)((i32)rng() % 1000) / 37.0; m2[i][j] = (double)(i - j) * 0.125 + (i32)(rng() % 100) * 1e-3; }
  for (int r = 0; r < 20; r++)
    for (int i = 0; i < 12; i++) for (int j = 0; j < 12; j++) { double s = 0; for (int k = 0; k < 12; k++) s += m1[i][k] * m2[k][j]; m3[i][j] = s; m1[i][j] = s * 1e-3 + m1[i][j]; }
  u64 h = 0; for (int i = 0; i < 12; i++) for (int j = 0; j < 12; j++) h = h * 1000003 ^ dbits(m3[i][j]);
  kv("matmul", h);
  double acc = 0; float facc = 0; u64 hc = 0;
  for (int i = 1; i < 4000; i++) {
    double x = (double)(i32)rng() / 1048576.0;
    float y = (float)(i32)rng() / 65536.0f;
    acc += newton_sqrt(x < 0 ? -x : x) * (i & 1 ? -1 : 1);
    facc += sinf_(y / 10000.0f);
    i32 ti = (i32)(x * 3.5); i64 tl = (i64)(x * 1e6); u32 tu = (u32)(y < 0 ? -y : y);
    hc = hc * 31 + (u32)ti + (u64)tl + tu + fbits((float)x) + dbits((double)y * 1.25) + (x < y) + (x == (double)y);
    hc ^= dbits(__builtin_sqrt(x < 0 ? -x : x));
    hc += dbits(x * y + acc) ^ fbits(y * y - facc);
  }
  putd("acc", acc); kv("facc", fbits(facc)); kv("conv", hc);
  double z = 0.0; putd("inf", 1.0 / (z + 1e-320)); putd("nan", (z - z) / (z * 0));
  return 0;
}
