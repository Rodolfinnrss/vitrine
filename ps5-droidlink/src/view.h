/* Desenha o framebuffer remoto escalado (mantendo a proporção) na
 * superfície da janela, só nas regiões que mudaram. */
#ifndef DROIDLINK_VIEW_H
#define DROIDLINK_VIEW_H

#include <SDL.h>
#include <stdint.h>

typedef struct view {
  SDL_Surface *surf;
  int sw, sh;          /* tamanho da tela */
  uint32_t amask;      /* canal alfa da superfície (forçado a opaco) */
  uint32_t bg;         /* cor das barras laterais */
  int rw, rh;          /* tamanho do Android */
  int ox, oy, dw, dh;  /* onde a imagem fica na tela */
  int *xmap, *ymap;    /* coluna/linha de origem de cada pixel da tela */
} view_t;

void view_init(view_t *v);
void view_free(view_t *v);
void view_set_surface(view_t *v, SDL_Surface *surf);
void view_layout(view_t *v, int rw, int rh);

/* Redesenha um retângulo da tela a partir do framebuffer (NULL = fundo). */
void view_draw(view_t *v, const uint32_t *fb, SDL_Rect r);

/* Retângulo da tela coberto por uma região [x0,x1)x[y0,y1) do Android. */
SDL_Rect view_screen_rect(const view_t *v, int x0, int y0, int x1, int y1);

void view_to_remote(const view_t *v, double sx, double sy, double *rx,
                    double *ry);
void view_to_screen(const view_t *v, double rx, double ry, int *sx, int *sy);

/* Pixels da tela por pixel do Android. */
double view_scale(const view_t *v);

#endif
