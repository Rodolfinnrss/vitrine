/* Cliente RFB (protocolo do VNC) mínimo.
 *
 * Suporta RFB 3.3, 3.7 e 3.8; segurança "None" e "VNC Authentication";
 * codificações Raw, CopyRect, Hextile e ZRLE; pseudo-codificações
 * DesktopSize e ExtendedDesktopSize (rotação/mudança de resolução do
 * Android).
 *
 * Threads: rfb_connect()/rfb_run() rodam na thread de rede; o framebuffer
 * é lido pela thread de vídeo protegido por fb_lock; rfb_send_*() podem ser
 * chamados de qualquer thread (protegidos por send_lock).
 */
#ifndef DROIDLINK_RFB_H
#define DROIDLINK_RFB_H

#include <stddef.h>
#include <stdint.h>

#include <SDL.h>
#include <zlib.h>

/* Codificações que o cliente anuncia (Raw é sempre anunciada). */
enum {
  RFB_ALLOW_ZRLE     = 1 << 0,
  RFB_ALLOW_HEXTILE  = 1 << 1,
  RFB_ALLOW_COPYRECT = 1 << 2,
  RFB_ALLOW_ALL      = 0x7
};

/* Botões do ponteiro no PointerEvent. */
enum {
  RFB_BUTTON_LEFT       = 1 << 0,
  RFB_BUTTON_MIDDLE     = 1 << 1,
  RFB_BUTTON_RIGHT      = 1 << 2,
  RFB_BUTTON_WHEEL_UP   = 1 << 3,
  RFB_BUTTON_WHEEL_DOWN = 1 << 4
};

typedef struct rfb_client {
  int sock;
  int ver_minor;            /* 3, 7 ou 8 */
  char name[128];           /* nome do desktop informado pelo servidor */

  /* Formato de pixel pedido ao servidor: 32 bpp little-endian com estes
     deslocamentos, igual ao da superfície de vídeo (cópia direta). */
  int rshift, gshift, bshift;
  int cpixel_hi;            /* ZRLE: CPIXEL ocupa os 3 bytes mais altos */
  unsigned allow;           /* RFB_ALLOW_* */

  /* Framebuffer remoto, protegido por fb_lock. */
  SDL_mutex *fb_lock;
  uint32_t *fb;
  int fb_w, fb_h;
  int dirty;                /* há região alterada desde a última leitura */
  int dx0, dy0, dx1, dy1;   /* caixa da região alterada [x0,x1) x [y0,y1) */
  int resized;              /* tamanho mudou desde a última leitura */

  SDL_mutex *send_lock;

  /* Leitura com buffer. */
  uint8_t rbuf[1 << 16];
  size_t rpos, rlen;

  /* Buffers de decodificação (só a thread de rede usa). */
  uint32_t *tmp;  size_t tmp_cap;   /* pixels */
  uint8_t  *zin;  size_t zin_cap;   /* bytes */
  uint8_t  *zout; size_t zout_cap;  /* bytes */
  z_stream zs;
  int zs_ready;
  int need_full;

  int debug;                /* imprime cada retângulo recebido */
  volatile int closing;
  int auth_failed;          /* erro que não adianta repetir sem mudar a senha */
  char error[256];
} rfb_client_t;

int  rfb_init(rfb_client_t *c);
void rfb_destroy(rfb_client_t *c);

/* Conecta e faz o handshake completo. Retorna 0 ou -1 (c->error). */
int  rfb_connect(rfb_client_t *c, const char *host, int port,
                 const char *password, int timeout_ms);

/* Processa mensagens até a conexão cair ou rfb_shutdown(). Retorna -1. */
int  rfb_run(rfb_client_t *c);

/* Fecha o socket e limpa o estado da conexão (thread de rede). */
void rfb_disconnect(rfb_client_t *c);

/* Interrompe rfb_run() a partir de outra thread. */
void rfb_shutdown(rfb_client_t *c);

int  rfb_send_pointer(rfb_client_t *c, int buttons, int x, int y);
int  rfb_send_key(rfb_client_t *c, uint32_t keysym, int down);

/* Interpreta "host", "host:porta", "host:display" (<100) ou "host::porta". */
int  rfb_parse_address(const char *addr, char *host, size_t hostlen, int *port);

#endif
