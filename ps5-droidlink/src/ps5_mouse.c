/* Mouse USB no PS5 (veja ps5_mouse.h).
 *
 * A libSceMouse não tem stub no SDK, então é aberta com dlopen. A
 * estrutura SceMouseData segue a do SDK do PS4 (mesma família de APIs).
 * Isto não pôde ser testado num PS5 real; se falhar, o app continua
 * funcionando com o controle (analógico como ponteiro).
 */
#include "ps5_mouse.h"

#include <stdio.h>
#include <string.h>

#ifdef DROIDLINK_PS5

#include <dlfcn.h>

typedef struct {
  uint64_t timestamp;
  uint8_t connected;
  uint32_t buttons;
  int32_t x_axis;
  int32_t y_axis;
  int32_t wheel;
  int32_t tilt;
  uint8_t reserve[8];
} SceMouseData;

typedef struct {
  uint8_t behavior_flag;  /* 1 = junta todos os mouses numa porta */
  uint8_t reserve[7];
} SceMouseOpenParam;

#define SCE_MOUSE_PORT_TYPE_STANDARD 0
#define SCE_MOUSE_OPEN_PARAM_MERGED  1
#define SCE_MOUSE_MAX_DATA           64

int sceUserServiceGetForegroundUser(int *user_id);

static int (*p_init)(void);
static int (*p_open)(int, int, int, const SceMouseOpenParam *);
static int (*p_read)(int, SceMouseData *, int);
static int (*p_close)(int);

static void *g_lib;
static int g_handle = -1;
static char g_error[160] = "mouse não iniciado";

int ps5_mouse_open(void) {
  int user_id = -1;
  int err;

  if (!g_lib) {
    g_lib = dlopen("libSceMouse.sprx", RTLD_LAZY);
    if (!g_lib) {
      g_lib = dlopen("/system/common/lib/libSceMouse.sprx", RTLD_LAZY);
    }
    if (!g_lib) {
      snprintf(g_error, sizeof g_error, "libSceMouse indisponível");
      return -1;
    }
    p_init = (int (*)(void))dlsym(g_lib, "sceMouseInit");
    p_open = (int (*)(int, int, int, const SceMouseOpenParam *))
        dlsym(g_lib, "sceMouseOpen");
    p_read = (int (*)(int, SceMouseData *, int))dlsym(g_lib, "sceMouseRead");
    p_close = (int (*)(int))dlsym(g_lib, "sceMouseClose");
    if (!p_init || !p_open || !p_read) {
      snprintf(g_error, sizeof g_error, "funções da libSceMouse ausentes");
      return -1;
    }
    err = p_init();
    if (err != 0 && err != (int)0x80DF0003 /* já iniciado */) {
      printf("[droidlink] sceMouseInit: 0x%08x\n", err);
    }
  }

  if ((err = sceUserServiceGetForegroundUser(&user_id)) != 0) {
    snprintf(g_error, sizeof g_error, "usuário não encontrado (0x%08x)", err);
    return -1;
  }

  SceMouseOpenParam param;
  memset(&param, 0, sizeof param);
  param.behavior_flag = SCE_MOUSE_OPEN_PARAM_MERGED;
  g_handle = p_open(user_id, SCE_MOUSE_PORT_TYPE_STANDARD, 0, &param);
  if (g_handle < 0) {
    snprintf(g_error, sizeof g_error, "sceMouseOpen: 0x%08x", g_handle);
    g_handle = -1;
    return -1;
  }
  printf("[droidlink] mouse aberto (handle %d)\n", g_handle);
  g_error[0] = 0;
  return 0;
}

int ps5_mouse_read(ps5_mouse_event_t *ev, int max) {
  /* Folga no fim caso a estrutura do PS5 seja maior que a do PS4. */
  static SceMouseData data[SCE_MOUSE_MAX_DATA + 8];

  if (g_handle < 0) {
    return 0;
  }
  if (max > SCE_MOUSE_MAX_DATA) {
    max = SCE_MOUSE_MAX_DATA;
  }
  int n = p_read(g_handle, data, max);
  if (n <= 0) {
    return 0;
  }
  for (int i = 0; i < n; i++) {
    ev[i].dx = data[i].x_axis;
    ev[i].dy = data[i].y_axis;
    ev[i].wheel = data[i].wheel;
    ev[i].buttons = data[i].connected ? data[i].buttons : 0;
  }
  return n;
}

void ps5_mouse_close(void) {
  if (g_handle >= 0 && p_close) {
    p_close(g_handle);
  }
  g_handle = -1;
}

const char *ps5_mouse_error(void) {
  return g_error;
}

#else /* Linux/PC: o SDL entrega o mouse normalmente. */

int ps5_mouse_open(void) {
  return -1;
}

int ps5_mouse_read(ps5_mouse_event_t *ev, int max) {
  (void)ev;
  (void)max;
  return 0;
}

void ps5_mouse_close(void) {
}

const char *ps5_mouse_error(void) {
  return "não é PS5";
}

#endif
