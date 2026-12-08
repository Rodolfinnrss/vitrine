/* Configuração: argumentos de linha de comando + arquivo key=valor. */
#ifndef DROIDLINK_CONFIG_H
#define DROIDLINK_CONFIG_H

#include <stddef.h>

#include "keymap.h"

typedef struct {
  char host[128];
  int port;
  char password[64];
  kb_layout_t layout;
  double mouse_speed;   /* multiplicador do mouse e do analógico */
  unsigned allow;       /* codificações (RFB_ALLOW_*) */
  int win_w, win_h;     /* só no PC */
  char path[256];       /* arquivo de configuração */
} config_t;

void config_defaults(config_t *c);
int  config_load(config_t *c);   /* 0 se leu o arquivo */
int  config_save(const config_t *c);
/* Retorna 0, ou -1 com a mensagem em err. Pede ajuda: retorna 1. */
int  config_parse_args(config_t *c, int argc, char **argv, char *err,
                       size_t errlen);

#endif
