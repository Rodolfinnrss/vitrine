/* Fonte bitmap 5x7 (maiúsculas, números, pontuação e acentos do português)
 * e o cursor do mouse. Desenha direto numa SDL_Surface de 32 bits. */
#include "font.h"
#include "keymap.h"

#include <string.h>

typedef struct {
  char ch;
  const char *rows[7];
} glyph_t;

static const glyph_t GLYPHS[] = {
  {'A', {".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"}},
  {'B', {"####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."}},
  {'C', {".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."}},
  {'D', {"####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."}},
  {'E', {"#####", "#....", "#....", "####.", "#....", "#....", "#####"}},
  {'F', {"#####", "#....", "#....", "####.", "#....", "#....", "#...."}},
  {'G', {".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"}},
  {'H', {"#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"}},
  {'I', {".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."}},
  {'J', {"..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."}},
  {'K', {"#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"}},
  {'L', {"#....", "#....", "#....", "#....", "#....", "#....", "#####"}},
  {'M', {"#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"}},
  {'N', {"#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"}},
  {'O', {".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."}},
  {'P', {"####.", "#...#", "#...#", "####.", "#....", "#....", "#...."}},
  {'Q', {".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"}},
  {'R', {"####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"}},
  {'S', {".####", "#....", "#....", ".###.", "....#", "....#", "####."}},
  {'T', {"#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."}},
  {'U', {"#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."}},
  {'V', {"#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."}},
  {'W', {"#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."}},
  {'X', {"#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"}},
  {'Y', {"#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."}},
  {'Z', {"#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"}},
  {'0', {".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."}},
  {'1', {"..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."}},
  {'2', {".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"}},
  {'3', {"#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."}},
  {'4', {"...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."}},
  {'5', {"#####", "#....", "####.", "....#", "....#", "#...#", ".###."}},
  {'6', {"..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."}},
  {'7', {"#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."}},
  {'8', {".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."}},
  {'9', {".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."}},
  {' ', {".....", ".....", ".....", ".....", ".....", ".....", "....."}},
  {'.', {".....", ".....", ".....", ".....", ".....", ".##..", ".##.."}},
  {',', {".....", ".....", ".....", ".....", ".##..", "..#..", ".#..."}},
  {':', {".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."}},
  {';', {".....", ".##..", ".##..", ".....", ".##..", "..#..", ".#..."}},
  {'-', {".....", ".....", ".....", "#####", ".....", ".....", "....."}},
  {'_', {".....", ".....", ".....", ".....", ".....", ".....", "#####"}},
  {'+', {".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."}},
  {'=', {".....", ".....", "#####", ".....", "#####", ".....", "....."}},
  {'/', {".....", "....#", "...#.", "..#..", ".#...", "#....", "....."}},
  {'\\',{".....", "#....", ".#...", "..#..", "...#.", "....#", "....."}},
  {'!', {"..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."}},
  {'?', {".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."}},
  {'(', {"...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."}},
  {')', {".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."}},
  {'[', {".###.", ".#...", ".#...", ".#...", ".#...", ".#...", ".###."}},
  {']', {".###.", "...#.", "...#.", "...#.", "...#.", "...#.", ".###."}},
  {'<', {"...#.", "..#..", ".#...", "#....", ".#...", "..#..", "...#."}},
  {'>', {".#...", "..#..", "...#.", "....#", "...#.", "..#..", ".#..."}},
  {'"', {".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."}},
  {'\'',{"..#..", "..#..", ".....", ".....", ".....", ".....", "....."}},
  {'@', {".###.", "#...#", "#.###", "#.#.#", "#.###", "#....", ".###."}},
  {'#', {".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."}},
  {'*', {".....", "#.#.#", ".###.", "#####", ".###.", "#.#.#", "....."}},
  {'%', {"##...", "##..#", "...#.", "..#..", ".#...", "#..##", "...##"}},
  {'&', {".##..", "#..#.", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"}},
  {'|', {"..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."}},
};

/* Acentos desenhados nas 2 linhas acima da letra. */
enum { ACC_NONE, ACC_ACUTE, ACC_GRAVE, ACC_CIRC, ACC_TILDE, ACC_DIAER };

static const char *ACCENTS[][2] = {
  {".....", "....."},
  {"...#.", "..#.."},
  {".#...", "..#.."},
  {"..#..", ".#.#."},
  {".##.#", "#..#."},
  {".....", ".#.#."},
};

/* Altura total da célula: 2 (acento) + 7 (letra) + 2 (cedilha). */
#define CELL_W 6
#define CELL_H 11

static const glyph_t *find_glyph(char ch) {
  for (size_t i = 0; i < sizeof GLYPHS / sizeof GLYPHS[0]; i++) {
    if (GLYPHS[i].ch == ch) {
      return &GLYPHS[i];
    }
  }
  return NULL;
}

/* Reduz um código Unicode a letra base maiúscula + acento. */
static char decompose(uint32_t cp, int *accent, int *cedilla) {
  static const char *latin1 =
      /* C0..DF */ "AAAAAAACEEEEIIIIDNOOOOOXOUUUUYTS"
      /* E0..FF */ "AAAAAAACEEEEIIIIDNOOOOO/OUUUUYTY";
  static const char acc[] =
      /* C0..DF */ "\2\1\3\4\5\0\0\0\2\1\3\5\2\1\3\5\0\4\2\1\3\4\5\0\0\2\1\3\5\1\0\0"
      /* E0..FF */ "\2\1\3\4\5\0\0\0\2\1\3\5\2\1\3\5\0\4\2\1\3\4\5\0\0\2\1\3\5\1\0\5";

  *accent = ACC_NONE;
  *cedilla = 0;

  if (cp >= 'a' && cp <= 'z') {
    return (char)(cp - 'a' + 'A');
  }
  if (cp < 0x80) {
    return (char)cp;
  }
  if (cp >= 0xc0 && cp <= 0xff) {
    int i = (int)(cp - 0xc0);
    *accent = acc[i];
    *cedilla = cp == 0xc7 || cp == 0xe7;
    return latin1[i];
  }
  if (cp == 0xb0 || cp == 0xba || cp == 0xaa) {
    return 'o';
  }
  return '?';
}

int font_char_width(int scale) {
  return CELL_W * scale;
}

int font_line_height(int scale) {
  return CELL_H * scale;
}

int font_text_width(const char *utf8, int scale) {
  int n = 0;
  while (utf8_next(&utf8)) {
    n++;
  }
  return n * CELL_W * scale - (n ? scale : 0);
}

static void plot(SDL_Surface *s, int x, int y, int scale, uint32_t color) {
  SDL_Rect r = {x, y, scale, scale};
  SDL_FillRect(s, &r, color);
}

static void draw_rows(SDL_Surface *s, int x, int y, int scale, uint32_t color,
                      const char *const *rows, int nrows) {
  for (int ry = 0; ry < nrows; ry++) {
    for (int rx = 0; rows[ry][rx]; rx++) {
      if (rows[ry][rx] == '#') {
        plot(s, x + rx * scale, y + ry * scale, scale, color);
      }
    }
  }
}

int font_draw(SDL_Surface *s, int x, int y, int scale, uint32_t color,
              const char *utf8) {
  uint32_t cp;
  int cx = x;

  while ((cp = utf8_next(&utf8)) != 0) {
    int accent, cedilla;
    char base = decompose(cp, &accent, &cedilla);

    if (base == 'o') { /* ° º ª: bolinha no alto */
      static const char *ring[] = {".##..", "#..#.", ".##.."};
      draw_rows(s, cx, y + 2 * scale, scale, color, ring, 3);
      cx += CELL_W * scale;
      continue;
    }

    const glyph_t *g = find_glyph(base);
    if (!g) {
      g = find_glyph('?');
    }
    if (accent) {
      draw_rows(s, cx, y, scale, color, ACCENTS[accent], 2);
    }
    draw_rows(s, cx, y + 2 * scale, scale, color, g->rows, 7);
    if (cedilla) {
      static const char *ced[] = {"..#..", ".##.."};
      draw_rows(s, cx, y + 9 * scale, scale, color, ced, 2);
    }
    cx += CELL_W * scale;
  }
  return cx - x;
}

int font_draw_centered(SDL_Surface *s, int cx, int y, int scale,
                       uint32_t color, const char *utf8) {
  int w = font_text_width(utf8, scale);
  font_draw(s, cx - w / 2, y, scale, color, utf8);
  return w;
}

int font_draw_wrapped(SDL_Surface *s, int cx, int y, int scale,
                      uint32_t color, int max_width, const char *utf8) {
  char line[256];
  int lines = 0;
  const char *p = utf8;

  while (*p) {
    /* Junta palavras enquanto couberem na largura. */
    size_t len = 0;
    const char *best_end = NULL;
    const char *q = p;
    while (*q) {
      const char *word_end = q;
      while (*word_end && *word_end != ' ') word_end++;
      size_t add = (size_t)(word_end - p);
      if (add >= sizeof line) break;
      memcpy(line, p, add);
      line[add] = 0;
      if (font_text_width(line, scale) > max_width && best_end) break;
      best_end = word_end;
      len = add;
      if (!*word_end) break;
      q = word_end + 1;
    }
    if (!best_end) { /* palavra maior que a linha: corta */
      len = strlen(p) < sizeof line - 1 ? strlen(p) : sizeof line - 1;
      best_end = p + len;
    }
    memcpy(line, p, len);
    line[len] = 0;
    font_draw_centered(s, cx, y + lines * (CELL_H + 2) * scale, scale, color,
                       line);
    lines++;
    p = best_end;
    while (*p == ' ') p++;
  }
  return lines * (CELL_H + 2) * scale;
}

/* Seta clássica: X = contorno preto, o = branco, . = transparente. */
static const char *CURSOR[] = {
  "X...........",
  "XX..........",
  "XoX.........",
  "XooX........",
  "XoooX.......",
  "XooooX......",
  "XoooooX.....",
  "XooooooX....",
  "XoooooooX...",
  "XooooooooX..",
  "XoooooooooX.",
  "XooooooXXXXX",
  "XoooXooX....",
  "XooXXooX....",
  "XoX..XooX...",
  "XX...XooX...",
  "X.....XooX..",
  "......XooX..",
  ".......XX...",
};

#define CURSOR_W 12
#define CURSOR_H 19

void cursor_size(int scale, int *w, int *h) {
  *w = CURSOR_W * scale;
  *h = CURSOR_H * scale;
}

void cursor_draw(SDL_Surface *s, int x, int y, int scale) {
  uint32_t black = SDL_MapRGB(s->format, 0, 0, 0);
  uint32_t white = SDL_MapRGB(s->format, 255, 255, 255);
  for (int ry = 0; ry < CURSOR_H; ry++) {
    for (int rx = 0; rx < CURSOR_W; rx++) {
      char c = CURSOR[ry][rx];
      if (c == 'X') {
        plot(s, x + rx * scale, y + ry * scale, scale, black);
      } else if (c == 'o') {
        plot(s, x + rx * scale, y + ry * scale, scale, white);
      }
    }
  }
}
