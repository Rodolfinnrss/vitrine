/* Converte teclas físicas (scancodes USB HID, iguais aos do SDL) em keysyms
 * X11, que é o que o protocolo VNC transmite.
 *
 * O layout é resolvido aqui no cliente (ABNT2 ou US), inclusive as teclas
 * mortas do português (´ ` ~ ^ ¨): "~" + "a" vira "ã" antes de sair para o
 * Android, então não depende do layout configurado no servidor.
 */
#ifndef DROIDLINK_KEYMAP_H
#define DROIDLINK_KEYMAP_H

#include <stdint.h>

typedef enum {
  KB_LAYOUT_ABNT2 = 0,
  KB_LAYOUT_US = 1
} kb_layout_t;

typedef struct {
  uint32_t keysym;
  int down;
} kb_out_t;

typedef struct {
  kb_layout_t layout;
  int shift_l, shift_r, ctrl_l, ctrl_r, alt_l, alt_r, gui;
  int caps;
  uint32_t dead;         /* tecla morta pendente (código interno) ou 0 */
  uint32_t sent[512];    /* keysym enviado no "aperta", por scancode */
} kb_state_t;

void kb_init(kb_state_t *s, kb_layout_t layout);

/* Processa uma tecla. Escreve até 'max' eventos em 'out' e retorna quantos. */
int kb_event(kb_state_t *s, int scancode, int down, int repeat,
             kb_out_t *out, int max);

/* Solta todas as teclas pressionadas (ao perder a conexão ou o foco). */
int kb_release_all(kb_state_t *s, kb_out_t *out, int max);

/* Converte texto UTF-8 (teclado na tela do PS5) em pares aperta/solta. */
int kb_text(const char *utf8, kb_out_t *out, int max);

int kb_ctrl(const kb_state_t *s);
int kb_alt(const kb_state_t *s);

/* "abnt2"/"br" ou "us". Retorna -1 se desconhecido. */
int kb_layout_from_name(const char *name, kb_layout_t *out);
const char *kb_layout_name(kb_layout_t layout);

/* Decodifica um caractere UTF-8; avança *s. Retorna 0 no fim da string. */
uint32_t utf8_next(const char **s);

#endif
