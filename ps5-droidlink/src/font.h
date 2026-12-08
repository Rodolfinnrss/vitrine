/* Fonte bitmap e cursor desenhados direto na superfície de vídeo. */
#ifndef DROIDLINK_FONT_H
#define DROIDLINK_FONT_H

#include <SDL.h>

int font_char_width(int scale);
int font_line_height(int scale);
int font_text_width(const char *utf8, int scale);

/* Desenha texto (minúsculas viram maiúsculas). Retorna a largura. */
int font_draw(SDL_Surface *s, int x, int y, int scale, uint32_t color,
              const char *utf8);
int font_draw_centered(SDL_Surface *s, int cx, int y, int scale,
                       uint32_t color, const char *utf8);
/* Quebra em linhas de até max_width pixels. Retorna a altura usada. */
int font_draw_wrapped(SDL_Surface *s, int cx, int y, int scale,
                      uint32_t color, int max_width, const char *utf8);

void cursor_size(int scale, int *w, int *h);
void cursor_draw(SDL_Surface *s, int x, int y, int scale);

#endif
