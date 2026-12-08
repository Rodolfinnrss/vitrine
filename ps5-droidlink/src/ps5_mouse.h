/* Mouse USB no PS5 via libSceMouse (carregada em tempo de execução).
 * O SDL do PS5 não trata mouse; no Linux estas funções não fazem nada. */
#ifndef DROIDLINK_PS5_MOUSE_H
#define DROIDLINK_PS5_MOUSE_H

#include <stdint.h>

typedef struct {
  int dx, dy;        /* deslocamento desta amostra */
  int wheel;         /* rolagem (+ = para cima) */
  uint32_t buttons;  /* bit0 esquerdo, bit1 direito, bit2 meio */
} ps5_mouse_event_t;

/* Retorna 0 se o mouse do sistema pôde ser aberto. */
int  ps5_mouse_open(void);
/* Lê as amostras pendentes, em ordem (cliques rápidos não se perdem).
   Retorna quantas foram escritas em ev. */
int  ps5_mouse_read(ps5_mouse_event_t *ev, int max);
void ps5_mouse_close(void);
/* Explica por que o mouse não abriu (para mostrar na tela). */
const char *ps5_mouse_error(void);

#endif
