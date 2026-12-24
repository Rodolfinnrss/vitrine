// Faísca: jogo original de demonstração do Brasa.
// Você é uma brasa que esfria aos poucos. Colha faíscas para se manter acesa e
// fuja da cinza. Tudo é desenhado pela CPU, somando luz com instruções VMX.
#include "console.h"
#define W 640
#define H 360
typedef vector unsigned char v16;

// ------------------------------------------------------------------ utilidades
static u32 seed = 1;
static u32 rnd(void) { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return seed; }
static float frnd(float a, float b) { return a + (b - a) * (float)(rnd() & 0xFFFF) * (1.0f / 65536.0f); }
static float absf(float x) { return __builtin_fabsf(x); }
static float root(float x) { return __builtin_sqrtf(x); }
static float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static float sine(float x) {
  x *= 0.159154943f;
  x -= (float)(s32)(x + (x < 0 ? -0.5f : 0.5f));
  float y = 8 * x - 16 * x * absf(x);
  return y * (0.775f + 0.225f * absf(y));
}
static float cosine(float x) { return sine(x + 1.57079633f); }

// ------------------------------------------------------------------- desenho
static u32* screen;
typedef struct { int size, stride; u32* px; } Sprite;
static u32 sprite_mem[80000] __attribute__((aligned(16)));
static u32 sprite_used;

// Bola de luz: núcleo claro e borda suave. Guarda 4 pixels de folga de cada lado
// para poder deslocar a imagem dentro do bloco de 16 bytes.
static Sprite make_glow(int size, u32 rgb, float core, float hollow) {
  Sprite s = {size, (size + 3) / 4 * 4 + 8, sprite_mem + sprite_used};
  sprite_used += s.stride * size;
  float c = (size - 1) * 0.5f;
  for (int y = 0; y < size; y++)
    for (int x = 0; x < size; x++) {
      float dx = (x - c) / c, dy = (y - c) / c, r = root(dx * dx + dy * dy);
      if (r >= 1) continue;
      float f = (1 - r) * (1 - r), hot = r < core ? 1 - r / core : 0;
      if (hollow > 0) { float q = 1 - absf(r - hollow) * 4; f = q > 0 ? q * q * 0.8f + f * 0.25f : f * 0.25f; }
      u32 out = 0;
      for (int k = 16; k >= 0; k -= 8) out |= (u32)clampf((float)(rgb >> k & 255) * f + 255 * hot, 0, 255) << k;
      s.px[y * s.stride + 4 + x] = out;
    }
  return s;
}
static void draw(const Sprite* s, float fx, float fy) {
  int x = (int)(fx + 1000) - 1000 - s->size / 2, y = (int)(fy + 1000) - 1000 - s->size / 2;
  int shift = x & 3, x0 = x - shift, blocks = (shift + s->size + 3) / 4;
  for (int row = 0; row < s->size; row++) {
    int sy = y + row;
    if (sy < 0 || sy >= H) continue;
    const u8* src = (const u8*)(s->px + row * s->stride + 4 - shift);
    u8* dst = (u8*)(screen + sy * W + x0);
    v16 perm = vec_lvsl(0, src), prev = vec_ld(0, src);
    for (int b = 0; b < blocks; b++) {
      v16 next = vec_ld(16 * b + 15, src), p = vec_perm(prev, next, perm);
      prev = vec_ld(16 * b + 16, src);
      if (x0 + 4 * b >= 0 && x0 + 4 * b < W) vec_st(vec_adds(vec_ld(16 * b, dst), p), 16 * b, dst);
    }
  }
}
static void rect(int x, int y, int w, int h, u32 color) {
  for (int j = y < 0 ? 0 : y; j < y + h && j < H; j++)
    for (int i = x < 0 ? 0 : x; i < x + w && i < W; i++) screen[j * W + i] = color;
}

// Letras de 5x7, uma linha por grupo de 5 bits, de cima para baixo.
static const char glyphs[] = "ABCDEFGHIJLMNOPQRSTUVXZ0123456789:-.!";
static const u8 font[][7] = {
  {14,17,17,31,17,17,17},{30,17,17,30,17,17,30},{14,17,16,16,16,17,14},{30,17,17,17,17,17,30},{31,16,16,30,16,16,31},{31,16,16,30,16,16,16},
  {14,17,16,23,17,17,15},{17,17,17,31,17,17,17},{14,4,4,4,4,4,14},{7,2,2,2,2,18,12},{16,16,16,16,16,16,31},{17,27,21,21,17,17,17},{17,25,21,19,17,17,17},
  {14,17,17,17,17,17,14},{30,17,17,30,16,16,16},{14,17,17,17,21,18,13},{30,17,17,30,20,18,17},{15,16,16,14,1,1,30},{31,4,4,4,4,4,4},
  {17,17,17,17,17,17,14},{17,17,17,17,17,10,4},{17,17,10,4,10,17,17},{31,1,2,4,8,16,31},
  {14,17,19,21,25,17,14},{4,12,4,4,4,4,14},{14,17,1,6,8,16,31},{31,2,4,2,1,17,14},{2,6,10,18,31,2,2},{31,16,30,1,1,17,14},{6,8,16,30,17,17,14},
  {31,1,2,4,8,8,8},{14,17,17,14,17,17,14},{14,17,17,15,1,2,12},{0,4,4,0,4,4,0},{0,0,0,14,0,0,0},{0,0,0,0,0,4,4},{4,4,4,4,4,0,4},
};
static int text_width(const char* s, int k) { int n = 0; while (*s++) n += 6 * k; return n - k; }
static void text(const char* s, int x, int y, int k, u32 color) {
  for (; *s; s++, x += 6 * k) {
    for (int g = 0; glyphs[g]; g++) {
      if (glyphs[g] != *s) continue;
      for (int r = 0; r < 7; r++) for (int c = 0; c < 5; c++) if (font[g][r] >> (4 - c) & 1) rect(x + c * k, y + r * k, k, k, color);
    }
  }
}
static void centered(const char* s, int y, int k, u32 color) { text(s, (W - text_width(s, k)) / 2, y, k, color); }
static const char* number(u32 v) {
  static char b[12]; int k = 11;
  do b[--k] = '0' + v % 10; while (v /= 10);
  return b + k;
}

// ---------------------------------------------------------------------- jogo
enum { PARTICLES = 160, STARS = 90, ASHES = 14 };
typedef struct { float x, y, vx, vy, life; int kind; } Particle;
typedef struct { float x, y, vx, vy, spin; } Body;
static Particle parts[PARTICLES];
static struct { float x, y, z; } stars[STARS];
static Body player, spark, ash[ASHES];
static int part_next, ash_count, combo, playing, shown;
static float heat = 1, score, best, spark_age, cam, flash, hurt;
static Sprite s_player, s_cool, s_spark, s_ash, s_big, s_mid, s_small, s_star, s_dim;

static void emit(float x, float y, float vx, float vy, float life, int kind) {
  parts[part_next] = (Particle){x, y, vx, vy, life, kind};
  part_next = (part_next + 1) % PARTICLES;
}
static void burst(float x, float y, int n, float power) {
  while (n--) { float a = frnd(0, 6.283f), p = frnd(0.2f, power); emit(x, y, cosine(a) * p, sine(a) * p, frnd(0.5f, 1), 0); }
}
static void place_spark(void) {
  do { spark.x = frnd(40, W - 40); spark.y = frnd(60, H - 40); }
  while (absf(spark.x - player.x) + absf(spark.y - player.y) < 140);
  spark_age = 0;
}
static void add_ash(void) {
  if (ash_count >= ASHES) return;
  Body* a = &ash[ash_count++];
  a->x = player.x < W / 2 ? W + 30 : -30; a->y = frnd(40, H - 40);
  a->vx = a->vy = 0; a->spin = frnd(0.6f, 1.3f);
}
static void begin(void) {
  player = (Body){W / 2, H / 2, 0, 0, 0};
  heat = 1; score = 0; combo = 0; ash_count = 0; playing = 1; hurt = 0;
  place_spark(); add_ash(); add_ash();
  DbgPrint("Partida iniciada\n");
}

static void step(const PadState* pad) {
  const float dt = 1.0f / 60;
  float mx = pad->lx / 32768.0f, my = -pad->ly / 32768.0f, m = root(mx * mx + my * my);
  if (m < 0.2f) mx = my = 0;
  if (pad->buttons & PAD_LEFT) mx = -1;
  if (pad->buttons & PAD_RIGHT) mx = 1;
  if (pad->buttons & PAD_UP) my = -1;
  if (pad->buttons & PAD_DOWN) my = 1;
  int boost = pad->rt > 60 || (pad->buttons & PAD_A);
  float acc = boost ? 0.42f : 0.24f;
  player.vx = (player.vx + mx * acc) * 0.955f;
  player.vy = (player.vy + my * acc) * 0.955f;
  player.x += player.vx; player.y += player.vy;
  if (player.x < 16 || player.x > W - 16) { player.vx = -player.vx; player.x = clampf(player.x, 16, W - 16); }
  if (player.y < 16 || player.y > H - 16) { player.vy = -player.vy; player.y = clampf(player.y, 16, H - 16); }
  heat -= dt * (0.055f + 0.0012f * score) * (boost ? 1.7f : 1);
  spark_age += dt;

  emit(player.x + frnd(-4, 4), player.y + frnd(-4, 4), -player.vx * 0.2f + frnd(-0.3f, 0.3f), -player.vy * 0.2f - frnd(0.1f, 0.9f), 0.8f, boost ? 2 : 1);

  float dx = spark.x - player.x, dy = spark.y - player.y;
  if (dx * dx + dy * dy < 28 * 28) {
    combo = spark_age < 2.5f ? combo + 1 : 1;
    score += combo < 5 ? combo : 5;
    heat = clampf(heat + 0.3f, 0, 1);
    flash = 1;
    burst(spark.x, spark.y, 36, 4.5f);
    place_spark();
    if ((int)score / 6 + 2 > ash_count) add_ash();
  }
  for (int k = 0; k < ash_count; k++) {
    Body* a = &ash[k];
    dx = player.x - a->x; dy = player.y - a->y;
    float d = root(dx * dx + dy * dy) + 1;
    a->vx = (a->vx + dx / d * 0.035f * a->spin) * 0.985f;
    a->vy = (a->vy + dy / d * 0.035f * a->spin) * 0.985f;
    for (int j = 0; j < k; j++) {  // as nuvens se empurram para não virar uma só
      float ex = a->x - ash[j].x, ey = a->y - ash[j].y, q = ex * ex + ey * ey;
      if (q < 60 * 60 && q > 1) { a->vx += ex / q; a->vy += ey / q; }
    }
    a->x += a->vx; a->y += a->vy;
    if (d < 30) {
      heat -= 0.22f; hurt = 1; combo = 0;
      a->vx = -dx / d * 5; a->vy = -dy / d * 5;
      player.vx += dx / d * 4; player.vy += dy / d * 4;
      burst(player.x, player.y, 14, 3);
    }
  }
  if (heat <= 0) { heat = 0; playing = 0; if (score > best) best = score; burst(player.x, player.y, 90, 6); DbgPrint("Fim da partida: %d pontos\n", (int)score); }
}

static void background(float yaw, float pitch) {
  float sy = sine(yaw), cy = cosine(yaw), sp = sine(pitch), cp = cosine(pitch);
  for (int k = 0; k < STARS; k++) {
    float x = stars[k].x * cy + stars[k].z * sy, z = stars[k].z * cy - stars[k].x * sy;
    float y = stars[k].y * cp - z * sp;
    z = stars[k].y * sp + z * cp + 2.2f;
    if (z < 0.3f) continue;
    draw(z < 1.7f ? &s_star : &s_dim, W / 2 + x * 330 / z, H / 2 + y * 330 / z);
  }
}
static void particles(void) {
  for (int k = 0; k < PARTICLES; k++) {
    Particle* p = &parts[k];
    if (p->life <= 0) continue;
    p->life -= 1.0f / 45;
    p->x += p->vx; p->y += p->vy; p->vy -= 0.02f; p->vx *= 0.98f;
    draw(p->life > 0.55f ? (p->kind == 2 ? &s_big : &s_mid) : &s_small, p->x, p->y);
  }
}
static void hud(void) {
  text("PONTOS", 16, 14, 2, 0xFFC88A5A);
  text(number((u32)shown), 16, 34, 3, 0xFFFFE9C9);
  if (combo > 1) { text("COMBO", 16, 62, 2, 0xFFFFB347); text(number(combo), 84, 62, 2, 0xFFFFE9C9); }
  int full = 180, x = W - full - 18, w = (int)(heat * full);
  text("CALOR", x, 14, 2, 0xFFC88A5A);
  rect(x - 2, 34, full + 4, 12, 0xFF3A221A);
  rect(x, 36, w, 8, heat > 0.5f ? 0xFFFFB02E : heat > 0.25f ? 0xFFFF6A1F : 0xFFE0301A);
}

int main(void) {
  u32* buffers[2];
  for (int k = 0; k < 2; k++) buffers[k] = MmAllocatePhysicalMemoryEx(0, W * H * 4, 0x20000004, 0, ~0u, 4096);
  seed = timebase() | 1;
  s_player = make_glow(88, 0xFF6A14, 0.42f, 0); s_cool = make_glow(72, 0xB02A10, 0.22f, 0);
  s_spark = make_glow(52, 0xFFD23C, 0.35f, 0);  s_ash = make_glow(76, 0x5878C8, 0, 0.55f);
  s_big = make_glow(26, 0xFF8A2A, 0.2f, 0);     s_mid = make_glow(18, 0xE85A18, 0.1f, 0);
  s_small = make_glow(10, 0x9A3010, 0, 0);      s_star = make_glow(9, 0xA8583A, 0.2f, 0);
  s_dim = make_glow(6, 0x603828, 0.1f, 0);
  for (int k = 0; k < STARS; k++) { stars[k].x = frnd(-1.6f, 1.6f); stars[k].y = frnd(-1.2f, 1.2f); stars[k].z = frnd(-1.4f, 1.4f); }
  DbgPrint("Faisca pronta: %d KB de imagens\n", sprite_used / 256);

  u32 before = 0;
  float tilt = 0;
  for (u32 frame = 0;; frame++) {
    PadState pad = {0};
    if (XamInputGetState(0, 0, &pad)) memset(&pad, 0, sizeof pad);
    u32 pressed = pad.buttons & ~before;
    before = pad.buttons;
    if (!playing && (pressed & (PAD_A | PAD_START))) begin();
    else if (playing) step(&pad);

    screen = buffers[frame & 1];
    for (u32 k = 0; k < W * H * 4; k += 128) zero_line((u8*)screen + k);

    float t = frame / 60.0f;
    cam += 0.0025f + (playing ? player.vx * 0.0006f : 0) + pad.rx / 32768.0f * 0.03f;
    tilt += (sine(t * 0.3f) * 0.25f + pad.ry / 32768.0f * 0.6f - tilt) * 0.05f;
    background(cam, tilt);
    particles();
    if (shown < (int)score && frame % 3 == 0) shown++;
    if (shown > (int)score) shown = (int)score;

    if (playing) {
      for (int k = 0; k < ash_count; k++) draw(&s_ash, ash[k].x, ash[k].y + 3 * sine(t * 2 + k));
      draw(&s_spark, spark.x, spark.y + 4 * sine(t * 4));
      if (sine(t * 9) > 0) draw(&s_big, spark.x, spark.y + 4 * sine(t * 4));
      if (heat > 0.3f || (frame & 8)) draw(&s_player, player.x, player.y);
      else draw(&s_cool, player.x, player.y);
      if (flash > 0.3f) draw(&s_spark, player.x, player.y);
      hud();
      if (hurt > 0.3f) { rect(0, 0, W, 3, 0xFFE0301A); rect(0, H - 3, W, 3, 0xFFE0301A); }
      flash *= 0.9f; hurt *= 0.92f;
    } else {
      float bob = 6 * sine(t * 1.6f);
      draw(&s_player, W / 2, 92 + bob);
      if (rnd() % 2) emit(W / 2 + frnd(-10, 10), 86 + bob, frnd(-0.4f, 0.4f), frnd(-1.6f, -0.4f), 1, 1);
      if (heat <= 0) {
        centered("A BRASA APAGOU", 150, 5, 0xFFFFC27A);
        centered("PONTOS", 204, 2, 0xFFC88A5A);
        centered(number((u32)score), 224, 4, 0xFFFFE9C9);
        text("RECORDE:", W / 2 - 66, 266, 2, 0xFFC88A5A); text(number((u32)best), W / 2 + 38, 266, 2, 0xFFFFE9C9);
      } else {
        centered("FAISCA", 146, 9, 0xFFFFC27A);
        rect(W / 2 - 9, 132, 9, 9, 0xFFFFC27A);  // acento do I
        rect(W / 2 - 18, 137, 9, 6, 0xFFFFC27A);
        centered("COLHA FAISCAS E FUJA DA CINZA", 236, 2, 0xFFC88A5A);
        centered("GATILHO DIREITO: IMPULSO", 262, 2, 0xFF8A5A40);
      }
      if (frame / 30 % 2 == 0) centered("APERTE A PARA ACENDER", 312, 2, 0xFFFFE9C9);
    }
    // O canal alfa é ignorado na saída, então não precisa ser preenchido.
    show_frame(screen, W, H);
  }
}
