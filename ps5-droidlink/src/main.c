/* DroidLink: mostra um Android (via VNC) na tela do PS5 e repassa mouse,
 * teclado e controle para ele.
 *
 * Duas threads:
 *   - rede: conecta, decodifica o vídeo no framebuffer e reconecta sozinha;
 *   - principal: eventos de entrada, ponteiro, desenho e interface.
 */
#include <math.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <SDL.h>

#include "config.h"
#include "font.h"
#include "keymap.h"
#include "ps5_mouse.h"
#include "rfb.h"
#include "view.h"

#define APP_NAME    "DroidLink"
#define APP_VERSION "1.0"

#define MAX_RECTS   48

typedef enum {
  ST_WAITING,     /* sem endereço configurado */
  ST_CONNECTING,
  ST_CONNECTED,
  ST_ERROR
} state_t;

typedef struct app {
  config_t cfg;
  rfb_client_t rfb;
  view_t view;
  SDL_Window *win;
  SDL_Surface *surf;
  SDL_GameController *pad;
  kb_state_t kb;

  /* Estado compartilhado com a thread de rede (state_lock). */
  SDL_mutex *state_lock;
  state_t state;
  char status[320];
  int serial;               /* muda a cada troca de estado */
  volatile int quit;
  volatile int retry_now;
  SDL_Thread *net;
  char startup_error[160];  /* erro nos argumentos, mostrado na tela */

  /* Ponteiro, em coordenadas do Android. */
  double px, py;
  int mouse_buttons, pad_buttons;
  int sent_x, sent_y, sent_buttons;
  double scroll_acc;
  double lx, ly, ry;        /* analógicos normalizados */
  int ps5_mouse;
  Uint32 ps5_mouse_retry;

  /* Interface. */
  int seen_serial;
  int was_connected;
  int full_redraw;
  int help;
  int overlay_shown;        /* toast/ajuda desenhado no último quadro */
  Uint32 toast_until;
  char toast[160];
  int cursor_scale;
  int cursor_drawn;
  SDL_Rect cursor_prev;
  SDL_Rect prev_rects[MAX_RECTS];
  int nprev;
  char edit[128];           /* endereço sendo digitado na tela inicial */
  int edit_dirty;
  int ime_active;
  Uint32 ime_started;
  int swallow_return;
} app_t;

/* ------------------------------------------------------------------ */
/* Estado                                                               */
/* ------------------------------------------------------------------ */

static void set_state(app_t *a, state_t st, const char *fmt, ...) {
  va_list ap;
  SDL_LockMutex(a->state_lock);
  a->state = st;
  va_start(ap, fmt);
  vsnprintf(a->status, sizeof a->status, fmt, ap);
  va_end(ap);
  a->serial++;
  SDL_UnlockMutex(a->state_lock);
  printf("[droidlink] %s\n", a->status);
}

static state_t get_state(app_t *a, char *status, size_t len, int *serial) {
  SDL_LockMutex(a->state_lock);
  state_t st = a->state;
  if (status) {
    snprintf(status, len, "%s", a->status);
  }
  if (serial) {
    *serial = a->serial;
  }
  SDL_UnlockMutex(a->state_lock);
  return st;
}

/* ------------------------------------------------------------------ */
/* Thread de rede                                                       */
/* ------------------------------------------------------------------ */

static int net_main(void *arg) {
  app_t *a = arg;

  while (!a->quit) {
    char host[128], password[64];
    int port;

    /* Zera os pedidos antes de ler o endereço: um IP novo digitado depois
       desta leitura deixa retry_now ligado e a volta seguinte o usa. */
    a->retry_now = 0;
    a->rfb.closing = 0;

    SDL_LockMutex(a->state_lock);
    snprintf(host, sizeof host, "%s", a->cfg.host);
    snprintf(password, sizeof password, "%s", a->cfg.password);
    port = a->cfg.port;
    SDL_UnlockMutex(a->state_lock);

    if (!host[0]) {
      set_state(a, ST_WAITING,
                "%sDigite o IP do Android (com o servidor VNC ligado) e "
                "aperte Enter.", a->startup_error);
      a->startup_error[0] = 0;
      while (!a->quit && !a->retry_now) SDL_Delay(50);
      continue;
    }

    set_state(a, ST_CONNECTING, "Conectando a %s:%d...", host, port);

    if (rfb_connect(&a->rfb, host, port, password, 5000) == 0 &&
        !a->retry_now) {
      set_state(a, ST_CONNECTED, "%s", a->rfb.name);
      rfb_run(&a->rfb);
    }
    rfb_disconnect(&a->rfb);
    if (a->quit) {
      break;
    }

    int fatal = a->rfb.auth_failed;
    if (a->retry_now) {
      continue; /* endereço trocado: reconecta já */
    }
    set_state(a, ST_ERROR, "%s%s", a->rfb.error[0] ? a->rfb.error :
              "Conexão perdida.", fatal ? "" : " Nova tentativa em 3 s.");

    Uint32 until = SDL_GetTicks() + 3000;
    while (!a->quit && !a->retry_now &&
           (fatal || (Sint32)(until - SDL_GetTicks()) > 0)) {
      SDL_Delay(50);
    }
  }
  return 0;
}

static void request_reconnect(app_t *a) {
  a->retry_now = 1;
  rfb_shutdown(&a->rfb); /* derruba a conexão atual ou a que está abrindo */
}

/* "192.168.0.20:5900 senha" -> configura e reconecta. */
static int apply_address(app_t *a, const char *text) {
  char buf[192], host[128];
  int port;

  snprintf(buf, sizeof buf, "%s", text);
  char *s = buf;
  while (*s == ' ') s++;
  char *pw = strchr(s, ' ');
  if (pw) {
    *pw++ = 0;
    while (*pw == ' ') pw++;
  }
  if (!*s) {
    return -1;
  }
  if (rfb_parse_address(s, host, sizeof host, &port)) {
    set_state(a, ST_ERROR, "Endereço inválido: %s", s);
    return -1;
  }
  SDL_LockMutex(a->state_lock);
  snprintf(a->cfg.host, sizeof a->cfg.host, "%s", host);
  a->cfg.port = port;
  if (pw && *pw) {
    snprintf(a->cfg.password, sizeof a->cfg.password, "%s", pw);
  }
  SDL_UnlockMutex(a->state_lock);
  request_reconnect(a);
  return 0;
}

/* ------------------------------------------------------------------ */
/* Entrada                                                              */
/* ------------------------------------------------------------------ */

static int connected(app_t *a) {
  return get_state(a, NULL, 0, NULL) == ST_CONNECTED;
}

static void clamp_pointer(app_t *a) {
  int w = a->view.rw > 0 ? a->view.rw : 1;
  int h = a->view.rh > 0 ? a->view.rh : 1;
  if (a->px < 0) a->px = 0;
  if (a->py < 0) a->py = 0;
  if (a->px > w - 1) a->px = w - 1;
  if (a->py > h - 1) a->py = h - 1;
}

/* Move o ponteiro em pixels da tela (mouse relativo e analógico). */
static void move_pointer_screen(app_t *a, double dx, double dy) {
  double s = view_scale(&a->view);
  if (s <= 0) {
    s = 1;
  }
  a->px += dx / s;
  a->py += dy / s;
  clamp_pointer(a);
}

static void send_keys(app_t *a, const kb_out_t *out, int n) {
  for (int i = 0; i < n; i++) {
    rfb_send_key(&a->rfb, out[i].keysym, out[i].down);
  }
}

static void tap_key(app_t *a, uint32_t keysym, int down) {
  if (connected(a)) {
    rfb_send_key(&a->rfb, keysym, down);
  }
}

static void send_wheel(app_t *a, int up) {
  if (!connected(a)) {
    return;
  }
  int mask = a->mouse_buttons | a->pad_buttons;
  int bit = up ? RFB_BUTTON_WHEEL_UP : RFB_BUTTON_WHEEL_DOWN;
  rfb_send_pointer(&a->rfb, mask | bit, (int)a->px, (int)a->py);
  rfb_send_pointer(&a->rfb, mask, (int)a->px, (int)a->py);
}

static void flush_pointer(app_t *a) {
  if (!connected(a)) {
    return;
  }
  int x = (int)a->px, y = (int)a->py;
  int mask = a->mouse_buttons | a->pad_buttons;
  if (x != a->sent_x || y != a->sent_y || mask != a->sent_buttons) {
    rfb_send_pointer(&a->rfb, mask, x, y);
    a->sent_x = x;
    a->sent_y = y;
    a->sent_buttons = mask;
  }
}

static void show_toast(app_t *a, Uint32 ms, const char *fmt, ...) {
  va_list ap;
  va_start(ap, fmt);
  vsnprintf(a->toast, sizeof a->toast, fmt, ap);
  va_end(ap);
  a->toast_until = SDL_GetTicks() + ms;
  a->full_redraw = 1;
}

static void open_screen_keyboard(app_t *a) {
#ifdef DROIDLINK_PS5
  a->ime_active = 1;
  a->ime_started = SDL_GetTicks();
  SDL_StartTextInput();
#else
  show_toast(a, 2500, "Teclado na tela só existe no PS5.");
#endif
}

static void handle_text(app_t *a, const char *text) {
  if (!a->ime_active) {
    return;
  }
  a->ime_active = 0;
  SDL_StopTextInput();
#ifdef DROIDLINK_PS5
  a->swallow_return = 1; /* o diálogo do PS5 manda um Enter no final */
#endif
  if (connected(a)) {
    kb_out_t out[512];
    int n = kb_text(text, out, 512);
    send_keys(a, out, n);
  } else {
    apply_address(a, text);
  }
}

/* Digitação do endereço na tela inicial (teclado USB). */
static void edit_key(app_t *a, const kb_out_t *out, int n) {
  for (int i = 0; i < n; i++) {
    uint32_t ks = out[i].keysym;
    if (!out[i].down) {
      continue;
    }
    size_t len = strlen(a->edit);
    if (ks == 0xff08) { /* BackSpace */
      while (len > 0 && ((unsigned char)a->edit[len - 1] & 0xc0) == 0x80) len--;
      if (len > 0) len--;
      a->edit[len] = 0;
    } else if (ks == 0xff0d) { /* Enter */
      if (a->edit[0]) {
        if (apply_address(a, a->edit) == 0) {
          a->edit[0] = 0;
        }
      } else {
        a->retry_now = 1;
      }
    } else if (ks == 0xff1b) { /* Esc */
      a->edit[0] = 0;
    } else if (ks >= 0x20 && ks <= 0xff && len + 3 < sizeof a->edit) {
      /* Endereço nunca tem ç: num teclado US com layout ABNT2, Shift+;
         vira Ç. Aceita como ":" para não travar quem errou o layout. */
      if (ks == 0xe7 || ks == 0xc7) {
        ks = ':';
      }
      if (ks < 0x80) {
        a->edit[len++] = (char)ks;
      } else {
        a->edit[len++] = (char)(0xc0 | (ks >> 6));
        a->edit[len++] = (char)(0x80 | (ks & 0x3f));
      }
      a->edit[len] = 0;
    }
  }
  a->edit_dirty = 1;
}

static void quit_app(app_t *a) {
  a->quit = 1;
  rfb_shutdown(&a->rfb);
}

/* Ctrl+Alt+K: alterna ABNT2/US e guarda a escolha. */
static void toggle_layout(app_t *a) {
  kb_out_t out[64];
  int n = kb_release_all(&a->kb, out, 64);
  if (connected(a)) {
    send_keys(a, out, n);
  }
  kb_layout_t next = a->kb.layout == KB_LAYOUT_US ? KB_LAYOUT_ABNT2
                                                  : KB_LAYOUT_US;
  kb_init(&a->kb, next);
  SDL_LockMutex(a->state_lock);
  a->cfg.layout = next;
  if (a->cfg.host[0]) {
    config_save(&a->cfg);
  }
  SDL_UnlockMutex(a->state_lock);
  show_toast(a, 2500, "Teclado: %s", next == KB_LAYOUT_US ? "US" : "ABNT2");
  a->edit_dirty = 1;
}

static void handle_key(app_t *a, const SDL_KeyboardEvent *k) {
  int down = k->type == SDL_KEYDOWN;
  int sc = k->keysym.scancode;
  kb_out_t out[8];

  if (sc == SDL_SCANCODE_RETURN && a->swallow_return) {
    if (!down) a->swallow_return = 0;
    return;
  }

  /* Atalhos do próprio app: Ctrl+Alt+Q sai, Ctrl+Alt+H mostra a ajuda. */
  if (down && kb_ctrl(&a->kb) && (a->kb.alt_l || a->kb.alt_r)) {
    if (sc == SDL_SCANCODE_Q) {
      quit_app(a);
      return;
    }
    if (sc == SDL_SCANCODE_H) {
      a->help = !a->help;
      a->full_redraw = 1;
      return;
    }
    if (sc == SDL_SCANCODE_K) {
      toggle_layout(a);
      return;
    }
  }

  int n = kb_event(&a->kb, sc, down, k->repeat, out, 8);
  if (connected(a)) {
    send_keys(a, out, n);
  } else {
    edit_key(a, out, n);
  }
}

static void handle_mouse_button(app_t *a, int button, int down) {
  int bit = 0;
  switch (button) {
  case SDL_BUTTON_LEFT:   bit = RFB_BUTTON_LEFT; break;
  case SDL_BUTTON_MIDDLE: bit = RFB_BUTTON_MIDDLE; break;
  case SDL_BUTTON_RIGHT:  bit = RFB_BUTTON_RIGHT; break;
  default: return;
  }
  if (down) {
    a->mouse_buttons |= bit;
  } else {
    a->mouse_buttons &= ~bit;
  }
  /* Envia na hora: aperto e soltura podem chegar no mesmo quadro. */
  flush_pointer(a);
  if (!connected(a) && down && bit == RFB_BUTTON_LEFT) {
    a->retry_now = 1;
  }
}

static void handle_pad_button(app_t *a, int button, int down) {
  int conn = connected(a);

  if (down && a->pad &&
      SDL_GameControllerGetButton(a->pad, SDL_CONTROLLER_BUTTON_BACK) &&
      SDL_GameControllerGetButton(a->pad, SDL_CONTROLLER_BUTTON_START)) {
    quit_app(a); /* Create + Options */
    return;
  }

  switch (button) {
  case SDL_CONTROLLER_BUTTON_A: /* X (cruz): toque / clique */
    if (conn) {
      if (down) a->pad_buttons |= RFB_BUTTON_LEFT;
      else a->pad_buttons &= ~RFB_BUTTON_LEFT;
      flush_pointer(a);
    } else if (down) {
      if (a->edit[0]) {
        if (apply_address(a, a->edit) == 0) a->edit[0] = 0;
      } else {
        a->retry_now = 1;
      }
    }
    break;
  case SDL_CONTROLLER_BUTTON_LEFTSHOULDER: /* L1: clique direito */
    if (down) a->pad_buttons |= RFB_BUTTON_RIGHT;
    else a->pad_buttons &= ~RFB_BUTTON_RIGHT;
    flush_pointer(a);
    break;
  case SDL_CONTROLLER_BUTTON_B: /* O (círculo): voltar / sair */
    if (conn) tap_key(a, 0xff1b, down);
    else if (down) quit_app(a);
    break;
  case SDL_CONTROLLER_BUTTON_X: /* Quadrado: Enter */
    tap_key(a, 0xff0d, down);
    break;
  case SDL_CONTROLLER_BUTTON_RIGHTSHOULDER: /* R1: Tab */
    tap_key(a, 0xff09, down);
    break;
  case SDL_CONTROLLER_BUTTON_Y: /* Triângulo: teclado na tela */
    if (down) open_screen_keyboard(a);
    break;
  case SDL_CONTROLLER_BUTTON_DPAD_UP:    tap_key(a, 0xff52, down); break;
  case SDL_CONTROLLER_BUTTON_DPAD_DOWN:  tap_key(a, 0xff54, down); break;
  case SDL_CONTROLLER_BUTTON_DPAD_LEFT:  tap_key(a, 0xff51, down); break;
  case SDL_CONTROLLER_BUTTON_DPAD_RIGHT: tap_key(a, 0xff53, down); break;
  case SDL_CONTROLLER_BUTTON_START: /* Options: ajuda */
    if (down) {
      a->help = !a->help;
      a->full_redraw = 1;
    }
    break;
  default:
    break;
  }
}

static double deadzone(double v) {
  const double dz = 0.15;
  if (fabs(v) < dz) {
    return 0;
  }
  return (v - (v > 0 ? dz : -dz)) / (1 - dz);
}

static void update_sticks(app_t *a, double dt) {
  double lx = deadzone(a->lx), ly = deadzone(a->ly);
  if (lx != 0 || ly != 0) {
    double mag = sqrt(lx * lx + ly * ly);
    if (mag > 1) mag = 1;
    /* Curva quadrática: precisão perto do centro, rápido na borda. */
    double speed = 1500.0 * a->cfg.mouse_speed * mag;
    move_pointer_screen(a, lx * speed * dt, ly * speed * dt);
  }

  double ry = deadzone(a->ry);
  if (ry != 0) {
    a->scroll_acc += ry * fabs(ry) * 14.0 * dt;
    while (a->scroll_acc >= 1) {
      send_wheel(a, 0);
      a->scroll_acc -= 1;
    }
    while (a->scroll_acc <= -1) {
      send_wheel(a, 1);
      a->scroll_acc += 1;
    }
  } else {
    a->scroll_acc = 0;
  }
}

static void poll_ps5_mouse(app_t *a) {
  if (!a->ps5_mouse) {
#ifdef DROIDLINK_PS5
    if (SDL_GetTicks() >= a->ps5_mouse_retry) {
      a->ps5_mouse = ps5_mouse_open() == 0;
      a->ps5_mouse_retry = SDL_GetTicks() + 5000;
      if (!a->ps5_mouse) {
        printf("[droidlink] mouse: %s\n", ps5_mouse_error());
      }
    }
#endif
    return;
  }

  ps5_mouse_event_t evs[64];
  int n = ps5_mouse_read(evs, 64);
  for (int i = 0; i < n; i++) {
    const ps5_mouse_event_t *e = &evs[i];
    if (e->dx || e->dy) {
      move_pointer_screen(a, e->dx * a->cfg.mouse_speed,
                          e->dy * a->cfg.mouse_speed);
    }
    int mask = 0;
    if (e->buttons & 1) mask |= RFB_BUTTON_LEFT;
    if (e->buttons & 2) mask |= RFB_BUTTON_RIGHT;
    if (e->buttons & 4) mask |= RFB_BUTTON_MIDDLE;
    if (mask != a->mouse_buttons) {
      if ((mask & RFB_BUTTON_LEFT) && !(a->mouse_buttons & RFB_BUTTON_LEFT) &&
          !connected(a)) {
        a->retry_now = 1;
      }
      a->mouse_buttons = mask;
      flush_pointer(a); /* cada amostra com botão diferente vai na hora */
    }
    for (int k = 0; k < e->wheel; k++) send_wheel(a, 1);
    for (int k = 0; k > e->wheel; k--) send_wheel(a, 0);
  }
}

static void open_pad(app_t *a) {
  if (a->pad) {
    return;
  }
  for (int i = 0; i < SDL_NumJoysticks(); i++) {
    if (SDL_IsGameController(i) && (a->pad = SDL_GameControllerOpen(i))) {
      printf("[droidlink] controle: %s\n", SDL_GameControllerName(a->pad));
      return;
    }
  }
}

static void handle_event(app_t *a, const SDL_Event *ev) {
  switch (ev->type) {
  case SDL_QUIT:
    quit_app(a);
    break;

  case SDL_WINDOWEVENT:
    if (ev->window.event == SDL_WINDOWEVENT_SIZE_CHANGED ||
        ev->window.event == SDL_WINDOWEVENT_EXPOSED) {
      a->surf = SDL_GetWindowSurface(a->win);
      if (a->surf) {
        view_set_surface(&a->view, a->surf);
      }
      a->full_redraw = 1;
      a->nprev = 0;
    } else if (ev->window.event == SDL_WINDOWEVENT_FOCUS_LOST) {
      kb_out_t out[64];
      int n = kb_release_all(&a->kb, out, 64);
      if (connected(a)) send_keys(a, out, n);
      a->mouse_buttons = 0;
    }
    break;

  case SDL_KEYDOWN:
  case SDL_KEYUP:
    handle_key(a, &ev->key);
    break;

  case SDL_TEXTINPUT:
    handle_text(a, ev->text.text);
    break;

  case SDL_MOUSEMOTION: {
    double rx, ry;
    view_to_remote(&a->view, ev->motion.x, ev->motion.y, &rx, &ry);
    a->px = rx;
    a->py = ry;
    clamp_pointer(a);
    break;
  }

  case SDL_MOUSEBUTTONDOWN:
  case SDL_MOUSEBUTTONUP:
    handle_mouse_button(a, ev->button.button, ev->type == SDL_MOUSEBUTTONDOWN);
    break;

  case SDL_MOUSEWHEEL: {
    int y = ev->wheel.y;
    if (ev->wheel.direction == SDL_MOUSEWHEEL_FLIPPED) y = -y;
    for (int i = 0; i < y; i++) send_wheel(a, 1);
    for (int i = 0; i > y; i--) send_wheel(a, 0);
    break;
  }

  case SDL_CONTROLLERDEVICEADDED:
    open_pad(a);
    break;

  case SDL_CONTROLLERDEVICEREMOVED:
    if (a->pad && ev->cdevice.which ==
        SDL_JoystickInstanceID(SDL_GameControllerGetJoystick(a->pad))) {
      SDL_GameControllerClose(a->pad);
      a->pad = NULL;
      a->pad_buttons = 0;
      a->lx = a->ly = a->ry = 0;
      open_pad(a);
    }
    break;

  case SDL_CONTROLLERBUTTONDOWN:
  case SDL_CONTROLLERBUTTONUP:
    handle_pad_button(a, ev->cbutton.button,
                      ev->type == SDL_CONTROLLERBUTTONDOWN);
    break;

  case SDL_CONTROLLERAXISMOTION: {
    double v = ev->caxis.value / 32767.0;
    if (ev->caxis.axis == SDL_CONTROLLER_AXIS_LEFTX) a->lx = v;
    else if (ev->caxis.axis == SDL_CONTROLLER_AXIS_LEFTY) a->ly = v;
    else if (ev->caxis.axis == SDL_CONTROLLER_AXIS_RIGHTY) a->ry = v;
    break;
  }

  default:
    break;
  }
}

/* ------------------------------------------------------------------ */
/* Desenho                                                              */
/* ------------------------------------------------------------------ */

static uint32_t rgb(app_t *a, int r, int g, int b) {
  return SDL_MapRGB(a->surf->format, (Uint8)r, (Uint8)g, (Uint8)b);
}

static int ui_scale(app_t *a, int base) {
  int s = (int)(base * a->surf->h / 1080.0 + 0.5);
  return s < 1 ? 1 : s;
}

static int rects_intersect(const SDL_Rect *r, int n, const SDL_Rect *b) {
  for (int i = 0; i < n; i++) {
    if (SDL_HasIntersection(&r[i], b)) {
      return 1;
    }
  }
  return 0;
}

static void draw_status_screen(app_t *a, state_t st, const char *status) {
  SDL_Surface *s = a->surf;
  int cx = s->w / 2;
  SDL_FillRect(s, NULL, rgb(a, 14, 18, 24));

  /* Faixa verde no topo. */
  SDL_Rect bar = {0, 0, s->w, ui_scale(a, 10)};
  SDL_FillRect(s, &bar, rgb(a, 61, 220, 132));

  int y = s->h * 16 / 100;
  font_draw_centered(s, cx, y, ui_scale(a, 14), rgb(a, 61, 220, 132),
                     APP_NAME);
  y += font_line_height(ui_scale(a, 14)) + ui_scale(a, 10);
  font_draw_centered(s, cx, y, ui_scale(a, 4), rgb(a, 150, 160, 170),
                     "Android no PS5 com mouse e teclado");

  y = s->h * 45 / 100;
  uint32_t color = st == ST_ERROR ? rgb(a, 255, 120, 110)
                                  : rgb(a, 235, 240, 245);
  y += font_draw_wrapped(s, cx, y, ui_scale(a, 5), color, s->w * 85 / 100,
                         status);

  char line[256];
  y += ui_scale(a, 30);
  if (a->edit[0] || st == ST_WAITING) {
    snprintf(line, sizeof line, "Endereço: %s_", a->edit);
    font_draw_centered(s, cx, y, ui_scale(a, 5), rgb(a, 255, 220, 120), line);
    snprintf(line, sizeof line, "Teclado: %s  (Ctrl+Alt+K troca)",
             a->kb.layout == KB_LAYOUT_US ? "US" : "ABNT2");
    font_draw_centered(s, cx, y + font_line_height(ui_scale(a, 5)) +
                       ui_scale(a, 14), ui_scale(a, 3), rgb(a, 150, 160, 170),
                       line);
  } else {
    char host[128];
    int port;
    SDL_LockMutex(a->state_lock);
    snprintf(host, sizeof host, "%s", a->cfg.host);
    port = a->cfg.port;
    SDL_UnlockMutex(a->state_lock);
    snprintf(line, sizeof line,
             "Servidor: %s:%d   Teclado: %s (Ctrl+Alt+K troca)", host, port,
             a->kb.layout == KB_LAYOUT_US ? "US" : "ABNT2");
    font_draw_centered(s, cx, y, ui_scale(a, 4), rgb(a, 150, 160, 170), line);
  }

  int hs = ui_scale(a, 3);
  int lh = font_line_height(hs) + ui_scale(a, 8);
  y = s->h - 4 * lh - ui_scale(a, 30);
  uint32_t gray = rgb(a, 120, 130, 140);
  font_draw_centered(s, cx, y, hs, gray,
                     "Digite outro IP no teclado e aperte Enter "
                     "(ou Triângulo para o teclado na tela)");
  font_draw_centered(s, cx, y + lh, hs, gray,
                     "Formato: 192.168.0.20:5900 senha");
  font_draw_centered(s, cx, y + 2 * lh, hs, gray,
                     "X ou clique: conectar de novo     O: sair     "
                     "Ctrl+Alt+Q: sair");
  font_draw_centered(s, cx, y + 3 * lh, hs, rgb(a, 70, 80, 90),
                     "v" APP_VERSION " - homebrew, sem relação com a Sony "
                     "ou o Google");
}

/* Caixa de texto com várias linhas, centralizada em (cx, y). */
static SDL_Rect draw_box(app_t *a, int cx, int y, int scale,
                         const char *const *lines, int n, int highlight) {
  SDL_Surface *s = a->surf;
  int lh = font_line_height(scale) + scale * 3;
  int w = 0;
  for (int i = 0; i < n; i++) {
    int lw = font_text_width(lines[i], scale);
    if (lw > w) w = lw;
  }
  int pad = scale * 8;
  SDL_Rect box = {cx - w / 2 - pad, y, w + 2 * pad, n * lh + 2 * pad - scale * 3};
  SDL_Rect border = {box.x - scale, box.y - scale, box.w + 2 * scale,
                     box.h + 2 * scale};
  SDL_FillRect(s, &border, rgb(a, 61, 220, 132));
  SDL_FillRect(s, &box, rgb(a, 18, 24, 30));
  for (int i = 0; i < n; i++) {
    uint32_t c = (highlight && i == 0) ? rgb(a, 61, 220, 132)
                                       : rgb(a, 230, 235, 240);
    font_draw(s, box.x + pad, box.y + pad + i * lh, scale, c, lines[i]);
  }
  return border;
}

static int draw_overlay(app_t *a, SDL_Rect *out) {
  if (a->help) {
    static char layout_line[80];
    snprintf(layout_line, sizeof layout_line,
             "Teclado: digita no Android (layout %s)",
             a->kb.layout == KB_LAYOUT_US ? "US" : "ABNT2");
    const char *lines[] = {
      "Controles",
      "Mouse: mover, clicar e rolar a página",
      layout_line,
      "Analógico esquerdo: ponteiro     X: tocar / arrastar",
      "Analógico direito: rolar         O: voltar",
      "Quadrado: Enter     R1: Tab      L1: clique direito",
      "Triângulo: teclado na tela       Setas: direcionais",
      "Ctrl+Alt+K: trocar layout do teclado (ABNT2/US)",
      "Options ou Ctrl+Alt+H: fechar esta ajuda",
      "Create + Options ou Ctrl+Alt+Q: sair",
    };
    *out = draw_box(a, a->surf->w / 2, a->surf->h / 5, ui_scale(a, 4), lines,
                    (int)(sizeof lines / sizeof lines[0]), 1);
    return 1;
  }
  if (a->toast_until && !SDL_TICKS_PASSED(SDL_GetTicks(), a->toast_until)) {
    const char *lines[] = {a->toast};
    *out = draw_box(a, a->surf->w / 2, ui_scale(a, 30), ui_scale(a, 4),
                    lines, 1, 0);
    return 1;
  }
  return 0;
}

static void present(app_t *a, const SDL_Rect *rects, int n) {
  /* O PS5 alterna entre 2 buffers de vídeo: cada quadro precisa levar
     também as áreas do quadro anterior para os dois ficarem iguais. */
  SDL_Rect all[MAX_RECTS * 2];
  int m = 0;
  int full = n >= MAX_RECTS || a->nprev >= MAX_RECTS;

  if (!full) {
    for (int i = 0; i < a->nprev; i++) all[m++] = a->prev_rects[i];
    for (int i = 0; i < n; i++) all[m++] = rects[i];
    SDL_UpdateWindowSurfaceRects(a->win, all, m);
  } else {
    SDL_UpdateWindowSurface(a->win);
  }
  a->nprev = n < MAX_RECTS ? n : MAX_RECTS;
  memcpy(a->prev_rects, rects, sizeof(SDL_Rect) * (size_t)a->nprev);
}

static void render(app_t *a) {
  SDL_Rect rects[MAX_RECTS];
  SDL_Rect screen = {0, 0, a->surf->w, a->surf->h};
  char status[320];
  int serial, n = 0;
  state_t st = get_state(a, status, sizeof status, &serial);

  if (serial != a->seen_serial) {
    a->seen_serial = serial;
    a->full_redraw = 1;
    if (st == ST_CONNECTED && !a->was_connected) {
      /* Acabou de conectar. */
      a->was_connected = 1;
      kb_init(&a->kb, a->kb.layout);
      a->sent_x = a->sent_y = -1;
      a->sent_buttons = -1;
      SDL_LockMutex(a->rfb.fb_lock);
      a->px = a->rfb.fb_w / 2.0;
      a->py = a->rfb.fb_h / 2.0;
      SDL_UnlockMutex(a->rfb.fb_lock);
      SDL_LockMutex(a->state_lock);
      config_save(&a->cfg);
      SDL_UnlockMutex(a->state_lock);
      show_toast(a, 5000, "Conectado: %s   (Options ou Ctrl+Alt+H: ajuda)",
                 status[0] ? status : "Android");
    } else if (st != ST_CONNECTED) {
      a->was_connected = 0;
    }
  }

  if (st != ST_CONNECTED) {
    if (a->full_redraw || a->edit_dirty) {
      draw_status_screen(a, st, status);
      rects[n++] = screen;
      a->full_redraw = 0;
      a->edit_dirty = 0;
      a->cursor_drawn = 0;
    }
  } else {
    int overlay_now = a->help ||
        (a->toast_until && !SDL_TICKS_PASSED(SDL_GetTicks(), a->toast_until));
    if (a->overlay_shown && !overlay_now) {
      a->full_redraw = 1; /* apaga o toast/ajuda */
      a->toast_until = 0;
    }

    SDL_LockMutex(a->rfb.fb_lock);
    if (a->rfb.resized || a->full_redraw) {
      if (a->rfb.resized) {
        double fx = a->view.rw > 0 ? a->px / a->view.rw : 0.5;
        double fy = a->view.rh > 0 ? a->py / a->view.rh : 0.5;
        view_layout(&a->view, a->rfb.fb_w, a->rfb.fb_h);
        a->px = fx * a->rfb.fb_w;
        a->py = fy * a->rfb.fb_h;
        clamp_pointer(a);
      }
      a->rfb.resized = 0;
      a->rfb.dirty = 0;
      a->full_redraw = 0;
      view_draw(&a->view, a->rfb.fb, screen);
      rects[n++] = screen;
      a->cursor_drawn = 0;
    } else if (a->rfb.dirty) {
      SDL_Rect r = view_screen_rect(&a->view, a->rfb.dx0, a->rfb.dy0,
                                    a->rfb.dx1, a->rfb.dy1);
      a->rfb.dirty = 0;
      if (r.w > 0 && r.h > 0) {
        view_draw(&a->view, a->rfb.fb, r);
        rects[n++] = r;
      }
    }

    /* Cursor desenhado por cima da imagem. */
    int sx, sy, cw, ch;
    view_to_screen(&a->view, a->px, a->py, &sx, &sy);
    cursor_size(a->cursor_scale, &cw, &ch);
    SDL_Rect cr = {sx, sy, cw, ch};
    int moved = !a->cursor_drawn || cr.x != a->cursor_prev.x ||
                cr.y != a->cursor_prev.y;
    if (moved && a->cursor_drawn) {
      view_draw(&a->view, a->rfb.fb, a->cursor_prev);
      rects[n++] = a->cursor_prev;
    }
    SDL_UnlockMutex(a->rfb.fb_lock);

    if (moved || rects_intersect(rects, n, &cr)) {
      cursor_draw(a->surf, cr.x, cr.y, a->cursor_scale);
      rects[n++] = cr;
      a->cursor_prev = cr;
      a->cursor_drawn = 1;
    }

    if (overlay_now && (n > 0 || !a->overlay_shown)) {
      SDL_Rect orect;
      if (draw_overlay(a, &orect)) {
        rects[n++] = orect;
      }
    }
    a->overlay_shown = overlay_now;
  }

  if (n > 0) {
    present(a, rects, n);
  }
}

/* ------------------------------------------------------------------ */
/* Inicialização                                                        */
/* ------------------------------------------------------------------ */

static void usage(void) {
  printf(APP_NAME " " APP_VERSION " - Android no PS5 via VNC\n\n"
         "Uso: droidlink [IP[:porta]] [opções]\n\n"
         "  -p, --password SENHA   senha VNC\n"
         "  -l, --layout abnt2|us  layout do teclado físico (padrão abnt2)\n"
         "  -s, --speed N          velocidade do mouse/analógico (padrão 1.0)\n"
         "  -e, --encodings LISTA  zrle,hextile,copyrect,raw (padrão: todas)\n"
         "  -w, --window LxA       tamanho da janela no PC (padrão 1280x720)\n"
         "  -c, --config ARQUIVO   arquivo de configuração\n\n"
         "Sem IP, usa o último Android conectado (salvo na configuração).\n");
}

int main(int argc, char **argv) {
  static app_t app;
  app_t *a = &app;
  char err[256] = "";

  signal(SIGPIPE, SIG_IGN);
  setvbuf(stdout, NULL, _IONBF, 0);

  config_defaults(&a->cfg);
  for (int i = 1; i + 1 < argc; i++) {
    if (!strcmp(argv[i], "-c") || !strcmp(argv[i], "--config")) {
      snprintf(a->cfg.path, sizeof a->cfg.path, "%s", argv[i + 1]);
    }
  }
  config_load(&a->cfg);
  int pr = config_parse_args(&a->cfg, argc, argv, err, sizeof err);
  if (pr == 1) {
    usage();
    return 0;
  }

  printf("[droidlink] " APP_NAME " " APP_VERSION " iniciando\n");

  SDL_SetHint(SDL_HINT_JOYSTICK_ALLOW_BACKGROUND_EVENTS, "1");
  if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_GAMECONTROLLER) != 0) {
    printf("[droidlink] SDL_Init: %s\n", SDL_GetError());
    return 1;
  }

#ifdef DROIDLINK_PS5
  /* A tela do PS5 é 1920x1080; uma janela do mesmo tamanho vai direto
     para o buffer de vídeo, sem mudar o modo. */
  int ww = 1920, wh = 1080;
  Uint32 wflags = 0;
#else
  int ww = a->cfg.win_w, wh = a->cfg.win_h;
  Uint32 wflags = SDL_WINDOW_RESIZABLE;
#endif
  a->win = SDL_CreateWindow(APP_NAME, SDL_WINDOWPOS_CENTERED,
                            SDL_WINDOWPOS_CENTERED, ww, wh, wflags);
  if (!a->win || !(a->surf = SDL_GetWindowSurface(a->win))) {
    printf("[droidlink] janela: %s\n", SDL_GetError());
    SDL_Quit();
    return 1;
  }
  printf("[droidlink] tela %dx%d, formato %s\n", a->surf->w, a->surf->h,
         SDL_GetPixelFormatName(a->surf->format->format));

  SDL_StopTextInput();  /* só liga quando abrir o teclado na tela */
  SDL_ShowCursor(SDL_DISABLE);

  view_init(&a->view);
  view_set_surface(&a->view, a->surf);
  kb_init(&a->kb, a->cfg.layout);
  a->cursor_scale = ui_scale(a, 2);
  a->state_lock = SDL_CreateMutex();
  a->seen_serial = -1;
  a->full_redraw = 1;

  if (rfb_init(&a->rfb) || !a->state_lock) {
    printf("[droidlink] sem memória\n");
    return 1;
  }
  /* O servidor manda os pixels já no formato da tela: cópia direta. */
  a->rfb.rshift = a->surf->format->Rshift;
  a->rfb.gshift = a->surf->format->Gshift;
  a->rfb.bshift = a->surf->format->Bshift;
  a->rfb.allow = a->cfg.allow;
  a->rfb.debug = getenv("DROIDLINK_DEBUG") != NULL;

  open_pad(a);

  if (pr < 0) {
    printf("[droidlink] %s\n", err);
    snprintf(a->startup_error, sizeof a->startup_error, "%s. ", err);
    a->cfg.host[0] = 0;
  }
  a->net = SDL_CreateThread(net_main, "droidlink-net", a);

  Uint32 last = SDL_GetTicks();
  while (!a->quit) {
    Uint32 frame_start = SDL_GetTicks();
    SDL_Event ev;
    while (SDL_PollEvent(&ev)) {
      handle_event(a, &ev);
    }
    if (a->ime_active && !SDL_IsScreenKeyboardShown(a->win) &&
        SDL_GetTicks() - a->ime_started > 1500) {
      a->ime_active = 0; /* diálogo cancelado */
      SDL_StopTextInput();
    }

    Uint32 now = SDL_GetTicks();
    double dt = (now - last) / 1000.0;
    if (dt > 0.1) dt = 0.1;
    last = now;

    poll_ps5_mouse(a);
    update_sticks(a, dt);
    flush_pointer(a);
    render(a);

    Uint32 spent = SDL_GetTicks() - frame_start;
    if (spent < 8) {
      SDL_Delay(8 - spent);
    }
  }

  printf("[droidlink] saindo\n");
  rfb_shutdown(&a->rfb);
  SDL_WaitThread(a->net, NULL);

#ifndef DROIDLINK_PS5
  /* Teste: grava o framebuffer recebido como PPM (DROIDLINK_DUMP=arquivo). */
  const char *dump = getenv("DROIDLINK_DUMP");
  FILE *f;
  if (dump && a->rfb.fb && (f = fopen(dump, "wb"))) {
    const SDL_PixelFormat *pf = a->surf->format;
    fprintf(f, "P6\n%d %d\n255\n", a->rfb.fb_w, a->rfb.fb_h);
    for (size_t i = 0; i < (size_t)a->rfb.fb_w * a->rfb.fb_h; i++) {
      uint32_t p = a->rfb.fb[i];
      uint8_t rgb3[3] = {(uint8_t)(p >> pf->Rshift), (uint8_t)(p >> pf->Gshift),
                         (uint8_t)(p >> pf->Bshift)};
      fwrite(rgb3, 1, 3, f);
    }
    fclose(f);
  }
#endif
  rfb_destroy(&a->rfb);
  ps5_mouse_close();
  view_free(&a->view);
  if (a->pad) SDL_GameControllerClose(a->pad);
  SDL_DestroyWindow(a->win);
  SDL_Quit();
  return 0;
}
