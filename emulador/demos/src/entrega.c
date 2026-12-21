/* Entrega Expressa — minijogo original para testar o emulador Brasa.
 *
 * Roda na CPU PowerPC emulada: este arquivo é compilado para PowerPC 64-bit
 * big-endian (como o código de um jogo de Xbox 360) e desenha a cidade pixel
 * por pixel numa imagem de 320x180 na memória emulada.
 *
 * Você dirige uma van de entregas numa cidade gerada por código: pegue o
 * pacote no ponto laranja e leve até o ponto verde antes do tempo acabar.
 */
#include "brasa.h"

#define W 320
#define H 180
#define MAPW 64
#define MAPH 64
#define FPS 30

static u32 fb[W * H] __attribute__((aligned(128)));

enum { T_BLDG, T_ROAD, T_WALK, T_PARK, T_TREE, T_WATER };
static u8 map[MAPH][MAPW];
static u8 roof[MAPH][MAPW];
static u8 bridge[MAPH][MAPW];
static i32 sintab[256]; /* seno * 4096 */

static i32 isin(int a) { return sintab[a & 255]; }
static i32 icos(int a) { return sintab[(a + 64) & 255]; }

static const u32 roofs[8] = {
  RGB(178, 84, 60), RGB(92, 100, 116), RGB(204, 182, 140), RGB(58, 128, 130),
  RGB(150, 72, 62), RGB(222, 212, 182), RGB(128, 128, 136), RGB(116, 44, 56),
};

/* ---- fonte 5x7 ------------------------------------------------------- */
static const u8 glyph_digits[10][7] = {
  {0x0E,0x11,0x13,0x15,0x19,0x11,0x0E},{0x04,0x0C,0x04,0x04,0x04,0x04,0x0E},{0x0E,0x11,0x01,0x02,0x04,0x08,0x1F},
  {0x1F,0x02,0x04,0x02,0x01,0x11,0x0E},{0x02,0x06,0x0A,0x12,0x1F,0x02,0x02},{0x1F,0x10,0x1E,0x01,0x01,0x11,0x0E},
  {0x06,0x08,0x10,0x1E,0x11,0x11,0x0E},{0x1F,0x01,0x02,0x04,0x08,0x08,0x08},{0x0E,0x11,0x11,0x0E,0x11,0x11,0x0E},
  {0x0E,0x11,0x11,0x0F,0x01,0x02,0x0C}};
static const u8 glyph_alpha[26][7] = {
  {0x0E,0x11,0x11,0x1F,0x11,0x11,0x11},{0x1E,0x11,0x11,0x1E,0x11,0x11,0x1E},{0x0E,0x11,0x10,0x10,0x10,0x11,0x0E},
  {0x1C,0x12,0x11,0x11,0x11,0x12,0x1C},{0x1F,0x10,0x10,0x1E,0x10,0x10,0x1F},{0x1F,0x10,0x10,0x1E,0x10,0x10,0x10},
  {0x0E,0x11,0x10,0x17,0x11,0x11,0x0F},{0x11,0x11,0x11,0x1F,0x11,0x11,0x11},{0x0E,0x04,0x04,0x04,0x04,0x04,0x0E},
  {0x07,0x02,0x02,0x02,0x02,0x12,0x0C},{0x11,0x12,0x14,0x18,0x14,0x12,0x11},{0x10,0x10,0x10,0x10,0x10,0x10,0x1F},
  {0x11,0x1B,0x15,0x15,0x11,0x11,0x11},{0x11,0x11,0x19,0x15,0x13,0x11,0x11},{0x0E,0x11,0x11,0x11,0x11,0x11,0x0E},
  {0x1E,0x11,0x11,0x1E,0x10,0x10,0x10},{0x0E,0x11,0x11,0x11,0x15,0x12,0x0D},{0x1E,0x11,0x11,0x1E,0x14,0x12,0x11},
  {0x0F,0x10,0x10,0x0E,0x01,0x01,0x1E},{0x1F,0x04,0x04,0x04,0x04,0x04,0x04},{0x11,0x11,0x11,0x11,0x11,0x11,0x0E},
  {0x11,0x11,0x11,0x11,0x11,0x0A,0x04},{0x11,0x11,0x11,0x15,0x15,0x15,0x0A},{0x11,0x11,0x0A,0x04,0x0A,0x11,0x11},
  {0x11,0x11,0x11,0x0A,0x04,0x04,0x04},{0x1F,0x01,0x02,0x04,0x08,0x10,0x1F}};
static const u8 glyph_colon[7] = {0x00,0x0C,0x0C,0x00,0x0C,0x0C,0x00};
static const u8 glyph_dash[7] = {0x00,0x00,0x00,0x1F,0x00,0x00,0x00};
static const u8 glyph_bang[7] = {0x04,0x04,0x04,0x04,0x04,0x00,0x04};
static const u8 glyph_dot[7] = {0x00,0x00,0x00,0x00,0x00,0x0C,0x0C};

static const u8 *glyph(char ch) {
  if (ch >= '0' && ch <= '9') return glyph_digits[ch - '0'];
  if (ch >= 'A' && ch <= 'Z') return glyph_alpha[ch - 'A'];
  if (ch == ':') return glyph_colon;
  if (ch == '-') return glyph_dash;
  if (ch == '!') return glyph_bang;
  if (ch == '.') return glyph_dot;
  return 0;
}

static void pset(int x, int y, u32 c) { if ((unsigned)x < W && (unsigned)y < H) fb[y * W + x] = c; }
static u32 darken(u32 p) { return ((p >> 1) & 0x7F7F7F00u) | 0xFFu; }
static u32 mix(u32 a, u32 b) { return (((a >> 1) & 0x7F7F7F00u) + ((b >> 1) & 0x7F7F7F00u)) | 0xFFu; }

static int text(int x, int y, const char *s, u32 c, int scale) {
  for (; *s; s++, x += 6 * scale) {
    const u8 *g = glyph(*s);
    if (!g) continue;
    for (int r = 0; r < 7; r++)
      for (int k = 0; k < 5; k++)
        if (g[r] & (0x10 >> k))
          for (int a = 0; a < scale; a++)
            for (int b = 0; b < scale; b++) {
              pset(x + k * scale + b + 1, y + r * scale + a + 1, RGB(10, 10, 14));
              pset(x + k * scale + b, y + r * scale + a, c);
            }
  }
  return x;
}

static char *fmt(char *p, const char *s) { while (*s) *p++ = *s++; *p = 0; return p; }
static char *fmtn(char *p, int v, int width) {
  char b[12]; int n = 0;
  if (v < 0) v = 0;
  do { b[n++] = '0' + v % 10; v /= 10; } while (v);
  while (n < width) b[n++] = '0';
  while (n) *p++ = b[--n];
  *p = 0;
  return p;
}

/* ---- cidade ------------------------------------------------------------ */
static int is_road_row(int t) { return (t & 7) < 2; }

static void gen_city(void) {
  for (int y = 0; y < MAPH; y++)
    for (int x = 0; x < MAPW; x++) {
      int rr = is_road_row(y), rc = is_road_row(x);
      int iy = y & 7, ix = x & 7;
      if (rr || rc) map[y][x] = T_ROAD;
      else if (iy == 2 || iy == 7 || ix == 2 || ix == 7) map[y][x] = T_WALK;
      else map[y][x] = T_BLDG;
    }
  /* quarteirões que viram praça */
  for (int by = 0; by < MAPH / 8; by++)
    for (int bx = 0; bx < MAPW / 8; bx++) {
      int park = (rnd() % 5) == 0;
      for (int y = 3; y < 7; y++)
        for (int x = 3; x < 7; x++) {
          int ty = by * 8 + y, tx = bx * 8 + x;
          if (park) map[ty][tx] = (rnd() % 3 == 0) ? T_TREE : T_PARK;
          else roof[ty][tx] = 0; /* definido abaixo por prédio */
        }
      /* cores dos 4 prédios do quarteirão (2x2 lotes de 2x2 blocos) */
      for (int ly = 0; ly < 2; ly++)
        for (int lx = 0; lx < 2; lx++) {
          u8 col = rnd() & 7;
          for (int y = 0; y < 2; y++)
            for (int x = 0; x < 2; x++) roof[by * 8 + 3 + ly * 2 + y][bx * 8 + 3 + lx * 2 + x] = col;
        }
    }
  /* rio que atravessa a cidade, com pontes nas avenidas */
  for (int x = 0; x < MAPW; x++) {
    int cy = 44 + (isin(x * 5) * 3 >> 12);
    for (int y = cy - 1; y <= cy + 1; y++) {
      if (y < 0 || y >= MAPH) continue;
      if (map[y][x] == T_ROAD) { if (is_road_row(x) && !is_road_row(y)) bridge[y][x] = 1; else map[y][x] = T_WATER; }
      else map[y][x] = T_WATER;
    }
  }
}

static int tile_at(int wx, int wy) {
  if (wx < 0 || wy < 0) return T_WATER;
  int tx = wx >> 4, ty = wy >> 4;
  if (tx >= MAPW || ty >= MAPH) return T_WATER;
  return map[ty][tx];
}

static int solid(int t) { return t == T_BLDG || t == T_TREE || t == T_WATER; }

static u32 noise(int x, int y) { u32 h = (u32)x * 73856093u ^ (u32)y * 19349663u; h ^= h >> 13; return h * 0x5bd1e995u >> 28; }

static int frame;

static u32 shade(int wx, int wy) {
  if (wx < 0 || wy < 0 || wx >= MAPW * 16 || wy >= MAPH * 16) return RGB(30, 70, 140);
  int tx = wx >> 4, ty = wy >> 4, lx = wx & 15, ly = wy & 15;
  switch (map[ty][tx]) {
    case T_ROAD: {
      u32 n = noise(wx, wy) & 7;
      u32 base = RGB(56 + n, 58 + n, 64 + n);
      int rr = is_road_row(ty), rc = is_road_row(tx);
      if (bridge[ty][tx]) {
        if (((tx & 7) == 0 && lx < 2) || ((tx & 7) == 1 && lx > 13)) return RGB(180, 176, 168);
        if (((tx & 7) == 0 && lx < 3) || ((tx & 7) == 1 && lx > 12)) return RGB(30, 30, 34);
      }
      if (rr && !rc) {
        if (((ty & 7) == 0 && ly == 15) || ((ty & 7) == 1 && ly == 0)) return ((wx >> 3) & 1) ? RGB(230, 186, 40) : base;
      } else if (rc && !rr) {
        if (((tx & 7) == 0 && lx == 15) || ((tx & 7) == 1 && lx == 0)) return ((wy >> 3) & 1) ? RGB(230, 186, 40) : base;
      } else if (rr && rc) {
        /* faixa de pedestres na borda do cruzamento */
        if ((ty & 7) == 0 && ly < 3 && !is_road_row(ty - 1)) return ((wx >> 2) & 1) ? RGB(220, 220, 214) : base;
        if ((tx & 7) == 0 && lx < 3 && !is_road_row(tx - 1)) return ((wy >> 2) & 1) ? RGB(220, 220, 214) : base;
      }
      return base;
    }
    case T_WALK: {
      if ((lx & 7) == 0 || (ly & 7) == 0) return RGB(132, 132, 126);
      u32 n = noise(wx, wy) & 3;
      return RGB(164 + n, 162 + n, 154 + n);
    }
    case T_BLDG: {
      u32 c = roofs[roof[ty][tx]];
      int bx = ((tx - 3) & 1) * 16 + lx, by = ((ty - 3) & 1) * 16 + ly;
      if (bx < 2 || by < 2) return mix(c, RGB(255, 255, 255));
      if (bx > 29 || by > 29) return darken(c);
      if ((roof[ty][tx] & 1) && bx > 7 && bx < 14 && by > 7 && by < 14) return bx == 8 || by == 8 ? RGB(200, 200, 200) : RGB(150, 150, 150);
      if (!(roof[ty][tx] & 1) && bx > 18 && bx < 25 && by > 18 && by < 25) return darken(darken(c));
      return c;
    }
    case T_PARK: {
      u32 n = noise(wx, wy) & 15;
      return RGB(64 + n, 132 + n, 58);
    }
    case T_TREE: {
      int dx = lx - 8, dy = ly - 8, d = dx * dx + dy * dy;
      if (d < 30) return (dx < 0 && dy < 0 && d < 12) ? RGB(70, 150, 70) : RGB(34, 96, 42);
      if (d < 46) return RGB(24, 64, 30);
      u32 n = noise(wx, wy) & 15;
      return RGB(64 + n, 132 + n, 58);
    }
    default: { /* água */
      int w = ((wx + (wy >> 1) + (frame >> 1)) & 31);
      if (w < 2 && ((wy >> 2) & 1)) return RGB(110, 160, 220);
      return RGB(36, 88, 168);
    }
  }
}

/* ---- veículos ---------------------------------------------------------- */
typedef struct { i32 x, y; int ang; i32 speed; } Player; /* x, y em 1/256 px */
typedef struct { int x, y, dir, speed, turned; u32 color; } Npc;  /* x, y em px */

static Player me;
#define NNPC 18
static Npc npc[NNPC];
static const int DX[4] = {1, 0, -1, 0}, DY[4] = {0, 1, 0, -1}; /* L, S, O, N */
static const u32 npc_colors[6] = { RGB(210, 50, 50), RGB(40, 120, 220), RGB(240, 240, 240), RGB(250, 200, 40), RGB(60, 170, 90), RGB(30, 30, 36) };

/* centro da faixa: mão direita. Ruas horizontais: linha 0 = oeste, 1 = leste.
 * Ruas verticais: coluna 0 = sul, 1 = norte. */
static int lane_center(int road_tile_base, int dir) {
  int off = (dir == 0 || dir == 3) ? 1 : 0;
  return (road_tile_base + off) * 16 + 8;
}

static void spawn_npc(Npc *n, int i) {
  int horizontal = i & 1;
  int road = ((rnd() % (MAPW / 8)) * 8);
  n->dir = horizontal ? ((rnd() & 1) ? 0 : 2) : ((rnd() & 1) ? 1 : 3);
  n->speed = 1 + (rnd() & 1);
  int along = ((rnd() % 60) + 2) * 16 + 8;
  if (horizontal) { n->y = lane_center(road, n->dir); n->x = along; }
  else { n->x = lane_center(road, n->dir); n->y = along; }
  n->color = npc_colors[i % 6];
  n->turned = 0;
}

static void move_npc(Npc *n) {
  for (int s = 0; s < n->speed; s++) {
    n->x += DX[n->dir];
    n->y += DY[n->dir];
    if (n->x < 24 || n->y < 24 || n->x > MAPW * 16 - 24 || n->y > MAPH * 16 - 24) {
      /* fim do mapa: retorno */
      int nd = (n->dir + 2) & 3;
      if (n->dir == 0 || n->dir == 2) n->y = lane_center((n->y >> 4) & ~7, nd);
      else n->x = lane_center((n->x >> 4) & ~7, nd);
      n->dir = nd;
      n->x += DX[nd] * 4; n->y += DY[nd] * 4;
      continue;
    }
    int tx = n->x >> 4, ty = n->y >> 4;
    if (!(is_road_row(tx) && is_road_row(ty))) { n->turned = 0; continue; }
    if (n->turned || (n->x & 15) != 8 || (n->y & 15) != 8) continue;
    /* no cruzamento, nas faixas de destino: talvez vire */
    int r = rnd() % 3;
    int nd = r == 0 ? (n->dir + 1) & 3 : r == 1 ? (n->dir + 3) & 3 : n->dir;
    if (nd == n->dir) continue;
    int horiz_new = nd == 0 || nd == 2;
    if (horiz_new) { if (n->y != lane_center(ty & ~7, nd)) continue; }
    else { if (n->x != lane_center(tx & ~7, nd)) continue; }
    n->dir = nd;
    n->turned = 1;
  }
}

static void draw_car(int cx, int cy, int ang, u32 body, int is_player) {
  i32 c = icos(ang), s = isin(ang);
  for (int dy = -10; dy <= 10; dy++) {
    for (int dx = -10; dx <= 10; dx++) {
      int lx = (dx * c + dy * s) >> 12;
      int ly = (-dx * s + dy * c) >> 12;
      int px = cx + dx, py = cy + dy;
      /* sombra */
      int sx = ((dx - 2) * c + (dy - 2) * s) >> 12, sy = (-(dx - 2) * s + (dy - 2) * c) >> 12;
      if (sx >= -7 && sx <= 7 && sy >= -4 && sy <= 4 && !(lx >= -7 && lx <= 7 && ly >= -4 && ly <= 4)) {
        if ((unsigned)px < W && (unsigned)py < H) fb[py * W + px] = darken(fb[py * W + px]);
        continue;
      }
      if (lx < -7 || lx > 7 || ly < -4 || ly > 4) continue;
      u32 col = body;
      if (lx == 7 && (ly == -3 || ly == 3)) col = RGB(255, 250, 200);
      else if (lx == -7 && (ly == -3 || ly == 3)) col = RGB(230, 30, 30);
      else if (lx == -7 || lx == 7 || ly == -4 || ly == 4) col = darken(body);
      else if (lx >= 2 && lx <= 4) col = RGB(40, 60, 90);
      else if (lx >= -5 && lx <= -4) col = RGB(50, 70, 100);
      else if (is_player && lx >= -3 && lx <= 1) col = (ly == 0) ? RGB(255, 140, 30) : mix(body, RGB(255, 255, 255));
      pset(px, py, col);
    }
  }
}

/* ---- missão ------------------------------------------------------------ */
static int tgt_x, tgt_y, carrying, deadline, score, deliveries, crashes, msg_until;
static const char *msg;

static void new_target(void) {
  for (int tries = 0; tries < 500; tries++) {
    int tx = rnd() % MAPW, ty = rnd() % MAPH;
    if (map[ty][tx] != T_WALK) continue;
    int x = tx * 16 + 8, y = ty * 16 + 8;
    int dx = x - (me.x >> 8), dy = y - (me.y >> 8);
    if (dx * dx + dy * dy < 260 * 260) continue;
    tgt_x = x; tgt_y = y;
    return;
  }
}

static void update(u32 in) {
  /* direção e aceleração da van */
  if (in & BTN_UP) me.speed += 22;
  else if (in & BTN_DOWN) me.speed -= 30;
  else me.speed = me.speed * 15 / 16;
  int maxs = (in & BTN_A) ? 900 : 640;
  if (me.speed > maxs) me.speed = maxs;
  if (me.speed < -320) me.speed = -320;
  int steer = ((in & BTN_RIGHT) ? 1 : 0) - ((in & BTN_LEFT) ? 1 : 0);
  if (me.speed > 40 || me.speed < -40) me.ang = (me.ang + steer * (me.speed > 0 ? 4 : -4)) & 255;

  int t = tile_at(me.x >> 8, me.y >> 8);
  if (t == T_WALK) me.speed = me.speed * 30 / 32;
  if (t == T_PARK) me.speed = me.speed * 28 / 32;

  i32 nx = me.x + ((icos(me.ang) * me.speed) >> 12);
  i32 ny = me.y + ((isin(me.ang) * me.speed) >> 12);
  int hit = 0;
  /* testa a frente e o centro do carro */
  int fx = (nx >> 8) + ((icos(me.ang) * 7 * (me.speed >= 0 ? 1 : -1)) >> 12);
  int fy = (ny >> 8) + ((isin(me.ang) * 7 * (me.speed >= 0 ? 1 : -1)) >> 12);
  if (solid(tile_at(fx, fy)) || solid(tile_at(nx >> 8, ny >> 8))) hit = 1;
  if (!hit) { me.x = nx; me.y = ny; }
  else {
    if (me.speed > 300 || me.speed < -300) { crashes++; msg = "BATIDA!"; msg_until = frame + FPS; }
    me.speed = -me.speed / 3;
  }

  for (int i = 0; i < NNPC; i++) {
    move_npc(&npc[i]);
    int dx = npc[i].x - (me.x >> 8), dy = npc[i].y - (me.y >> 8);
    if (dx * dx + dy * dy < 100) {
      if (me.speed > 200 || me.speed < -200) { crashes++; msg = "BATIDA!"; msg_until = frame + FPS; }
      me.speed = -me.speed / 2;
      me.x -= dx * 64; me.y -= dy * 64;
    }
  }

  int dx = tgt_x - (me.x >> 8), dy = tgt_y - (me.y >> 8);
  if (dx * dx + dy * dy < 18 * 18) {
    if (!carrying) {
      carrying = 1; deadline = frame + 50 * FPS;
      msg = "PACOTE COLETADO!"; msg_until = frame + 2 * FPS;
    } else {
      int left = (deadline - frame) / FPS;
      carrying = 0; deliveries++; score += 100 + left * 5;
      msg = "ENTREGUE!"; msg_until = frame + 2 * FPS;
    }
    new_target();
  }
  if (carrying && frame > deadline) {
    carrying = 0; msg = "TEMPO ESGOTADO"; msg_until = frame + 2 * FPS;
    new_target();
  }
}

static void render(void) {
  int px = me.x >> 8, py = me.y >> 8;
  int camx = px - W / 2, camy = py - H / 2;
  if (camx < 0) camx = 0;
  if (camy < 0) camy = 0;
  if (camx > MAPW * 16 - W) camx = MAPW * 16 - W;
  if (camy > MAPH * 16 - H) camy = MAPH * 16 - H;

  for (int sy = 0; sy < H; sy++) {
    u32 *row = fb + sy * W;
    int wy = camy + sy;
    for (int sx = 0; sx < W; sx++) row[sx] = shade(camx + sx, wy);
  }

  /* marcador do objetivo (anel pulsante) */
  {
    int mx = tgt_x - camx, my = tgt_y - camy;
    int r = 9 + ((frame >> 2) & 3);
    u32 col = carrying ? RGB(60, 220, 110) : RGB(255, 150, 30);
    for (int dy = -r - 1; dy <= r + 1; dy++)
      for (int dx = -r - 1; dx <= r + 1; dx++) {
        int d = dx * dx + dy * dy;
        if (d <= r * r && d >= (r - 2) * (r - 2)) pset(mx + dx, my + dy, col);
        else if (d < 9) pset(mx + dx, my + dy, col);
      }
  }

  for (int i = 0; i < NNPC; i++) {
    int x = npc[i].x - camx, y = npc[i].y - camy;
    if (x < -12 || y < -12 || x > W + 12 || y > H + 12) continue;
    draw_car(x, y, npc[i].dir * 64, npc[i].color, 0);
  }
  draw_car(px - camx, py - camy, me.ang, RGB(240, 110, 30), 1);

  /* seta que aponta para o objetivo */
  {
    int dx = tgt_x - px, dy = tgt_y - py;
    int best = 0, bestv = -0x7fffffff;
    for (int a = 0; a < 256; a += 2) { int v = dx * icos(a) / 64 + dy * isin(a) / 64; if (v > bestv) { bestv = v; best = a; } }
    u32 col = carrying ? RGB(60, 220, 110) : RGB(255, 150, 30);
    for (int k = 0; k < 4; k++) {
      int rr = 16 + k * 3;
      int ax = px - camx + ((icos(best) * rr) >> 12), ay = py - camy + ((isin(best) * rr) >> 12);
      for (int q = -1; q <= 1; q++) for (int w = -1; w <= 1; w++) if (k > 1 || (q == 0 && w == 0)) pset(ax + q, ay + w, col);
    }
  }

  /* minimapa */
  {
    int ox = W - 70, oy = H - 70;
    for (int y = 0; y < 64; y++)
      for (int x = 0; x < 64; x++) {
        int t = map[y][x];
        u32 c = t == T_ROAD ? RGB(120, 120, 124) : t == T_WATER ? RGB(40, 90, 170) : (t == T_PARK || t == T_TREE) ? RGB(60, 120, 60) : t == T_WALK ? RGB(80, 80, 82) : RGB(46, 44, 50);
        fb[(oy + y) * W + ox + x] = c;
      }
    for (int k = -1; k <= 1; k++) { pset(ox + (px >> 4) + k, oy + (py >> 4), RGB(255, 255, 255)); pset(ox + (px >> 4), oy + (py >> 4) + k, RGB(255, 255, 255)); }
    if ((frame >> 3) & 1) for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) pset(ox + (tgt_x >> 4) + k, oy + (tgt_y >> 4) + j, carrying ? RGB(60, 220, 110) : RGB(255, 150, 30));
  }

  /* barra superior */
  for (int y = 0; y < 12; y++) for (int x = 0; x < W; x++) fb[y * W + x] = darken(darken(fb[y * W + x]));
  char line[96]; char *p = line;
  p = fmt(p, "PONTOS "); p = fmtn(p, score, 4);
  p = fmt(p, "  ENTREGAS "); p = fmtn(p, deliveries, 1);
  if (carrying) { p = fmt(p, "  TEMPO "); p = fmtn(p, (deadline - frame) / FPS, 2); }
  text(4, 3, line, RGB(255, 255, 255), 1);
  text(4, H - 11, carrying ? "LEVE AO PONTO VERDE" : "PEGUE O PACOTE NO PONTO LARANJA", carrying ? RGB(120, 240, 150) : RGB(255, 190, 90), 1);
  if (msg && frame < msg_until) {
    int len = 0; while (msg[len]) len++;
    text(W / 2 - len * 6, 40, msg, RGB(255, 255, 255), 2);
  }
}

static void title(void) {
  for (int f = 0;; f++) {
    frame = f;
    int camx = 200 + f, camy = 300;
    for (int sy = 0; sy < H; sy++)
      for (int sx = 0; sx < W; sx++) fb[sy * W + sx] = darken(shade(camx + sx, camy + sy));
    text(W / 2 - 96, 50, "ENTREGA", RGB(255, 150, 30), 4);
    text(W / 2 - 96, 86, "EXPRESSA", RGB(255, 255, 255), 4);
    if ((f >> 4) & 1) text(W / 2 - 108, 136, "APERTE A PARA COMECAR", RGB(255, 255, 255), 1);
    text(W / 2 - 132, 160, "RODANDO NA CPU POWERPC EMULADA", RGB(170, 170, 180), 1);
    present(fb, W, H);
    if (input() & (BTN_A | BTN_START)) return;
  }
}

int main(void) {
  /* tabela de seno calculada com ponto flutuante (usa a FPU emulada) */
  for (int i = 0; i < 256; i++) {
    double a = (i / 256.0) * 6.283185307179586, x = a > 3.141592653589793 ? a - 6.283185307179586 : a;
    double x2 = x * x, s = x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110 * (1 - x2 / 156))))));
    sintab[i] = (i32)(s * 4096.0 + (s >= 0 ? 0.5 : -0.5));
  }
  print("Entrega Expressa: gerando a cidade...\n");
  gen_city();
  for (int i = 0; i < NNPC; i++) spawn_npc(&npc[i], i);
  me.x = (12 * 16 + 8) << 8; me.y = (8 * 16 + 8 + 16) << 8; me.ang = 0;
  new_target();
#ifndef TEST_FRAMES
  title();
#endif
  print("Jogo iniciado.\n");
  for (frame = 0;; frame++) {
    update(input());
    render();
    present(fb, W, H);
#ifdef TEST_FRAMES
    if (frame == TEST_FRAMES) { write_(fb, sizeof fb); return 0; }
#endif
  }
}
