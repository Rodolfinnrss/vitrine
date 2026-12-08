/* Escala por vizinho mais próximo com tabelas de índice. */
#include "view.h"

#include <stdlib.h>
#include <string.h>

void view_init(view_t *v) {
  memset(v, 0, sizeof *v);
}

void view_free(view_t *v) {
  free(v->xmap);
  free(v->ymap);
  v->xmap = v->ymap = NULL;
}

void view_set_surface(view_t *v, SDL_Surface *surf) {
  v->surf = surf;
  v->sw = surf->w;
  v->sh = surf->h;
  v->amask = surf->format->Amask;
  v->bg = SDL_MapRGB(surf->format, 0, 0, 0);
  if (v->rw && v->rh) {
    view_layout(v, v->rw, v->rh);
  }
}

void view_layout(view_t *v, int rw, int rh) {
  v->rw = rw;
  v->rh = rh;
  if (rw <= 0 || rh <= 0 || !v->surf) {
    v->dw = v->dh = 0;
    return;
  }

  /* Ajusta à tela mantendo a proporção (barras pretas onde sobrar). */
  if ((long long)rw * v->sh > (long long)rh * v->sw) {
    v->dw = v->sw;
    v->dh = (int)((long long)rh * v->sw / rw);
  } else {
    v->dh = v->sh;
    v->dw = (int)((long long)rw * v->sh / rh);
  }
  if (v->dw < 1) v->dw = 1;
  if (v->dh < 1) v->dh = 1;
  v->ox = (v->sw - v->dw) / 2;
  v->oy = (v->sh - v->dh) / 2;

  free(v->xmap);
  free(v->ymap);
  v->xmap = malloc(sizeof(int) * (size_t)v->dw);
  v->ymap = malloc(sizeof(int) * (size_t)v->dh);
  if (!v->xmap || !v->ymap) {
    v->dw = v->dh = 0;
    return;
  }
  /* Amostra no centro de cada pixel de destino. */
  for (int i = 0; i < v->dw; i++) {
    v->xmap[i] = (int)(((2LL * i + 1) * rw) / (2LL * v->dw));
  }
  for (int i = 0; i < v->dh; i++) {
    v->ymap[i] = (int)(((2LL * i + 1) * rh) / (2LL * v->dh));
  }
}

static int clip(SDL_Rect *r, int w, int h) {
  int x0 = r->x < 0 ? 0 : r->x;
  int y0 = r->y < 0 ? 0 : r->y;
  int x1 = r->x + r->w > w ? w : r->x + r->w;
  int y1 = r->y + r->h > h ? h : r->y + r->h;
  if (x1 <= x0 || y1 <= y0) {
    return 0;
  }
  r->x = x0;
  r->y = y0;
  r->w = x1 - x0;
  r->h = y1 - y0;
  return 1;
}

void view_draw(view_t *v, const uint32_t *fb, SDL_Rect r) {
  if (!v->surf || !clip(&r, v->sw, v->sh)) {
    return;
  }
  int locked = SDL_MUSTLOCK(v->surf) && SDL_LockSurface(v->surf) == 0;
  const uint32_t a = v->amask;

  /* Faixa horizontal [ix0, ix1) da tela que tem imagem. */
  int ix0 = r.x > v->ox ? r.x : v->ox;
  int ix1 = r.x + r.w < v->ox + v->dw ? r.x + r.w : v->ox + v->dw;

  for (int y = r.y; y < r.y + r.h; y++) {
    uint32_t *row = (uint32_t *)((uint8_t *)v->surf->pixels +
                                 (size_t)y * v->surf->pitch);
    int inside = fb && v->dw > 0 && y >= v->oy && y < v->oy + v->dh &&
                 ix0 < ix1;
    if (!inside) {
      for (int x = r.x; x < r.x + r.w; x++) row[x] = v->bg;
      continue;
    }
    for (int x = r.x; x < ix0; x++) row[x] = v->bg;
    const uint32_t *src = fb + (size_t)v->ymap[y - v->oy] * v->rw;
    const int *xm = v->xmap - v->ox;
    for (int x = ix0; x < ix1; x++) row[x] = src[xm[x]] | a;
    for (int x = ix1; x < r.x + r.w; x++) row[x] = v->bg;
  }

  if (locked) {
    SDL_UnlockSurface(v->surf);
  }
}

SDL_Rect view_screen_rect(const view_t *v, int x0, int y0, int x1, int y1) {
  SDL_Rect r = {0, 0, 0, 0};
  if (v->rw <= 0 || v->rh <= 0) {
    return r;
  }
  /* Margem de 1 pixel: redesenhar a mais não faz mal, a menos sim. */
  int sx0 = (int)((long long)x0 * v->dw / v->rw) - 1;
  int sy0 = (int)((long long)y0 * v->dh / v->rh) - 1;
  int sx1 = (int)(((long long)x1 * v->dw + v->rw - 1) / v->rw) + 1;
  int sy1 = (int)(((long long)y1 * v->dh + v->rh - 1) / v->rh) + 1;
  r.x = v->ox + sx0;
  r.y = v->oy + sy0;
  r.w = sx1 - sx0;
  r.h = sy1 - sy0;
  clip(&r, v->sw, v->sh);
  return r;
}

void view_to_remote(const view_t *v, double sx, double sy, double *rx,
                    double *ry) {
  if (v->dw <= 0 || v->dh <= 0) {
    *rx = *ry = 0;
    return;
  }
  *rx = (sx - v->ox) * v->rw / v->dw;
  *ry = (sy - v->oy) * v->rh / v->dh;
}

void view_to_screen(const view_t *v, double rx, double ry, int *sx, int *sy) {
  if (v->rw <= 0 || v->rh <= 0) {
    *sx = v->sw / 2;
    *sy = v->sh / 2;
    return;
  }
  *sx = v->ox + (int)(rx * v->dw / v->rw);
  *sy = v->oy + (int)(ry * v->dh / v->rh);
}

double view_scale(const view_t *v) {
  return v->rw > 0 ? (double)v->dw / v->rw : 1.0;
}
