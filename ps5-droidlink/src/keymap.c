/* Teclado: scancodes USB HID -> keysyms X11 (veja keymap.h). */
#include "keymap.h"

#include <string.h>

/* Scancodes USB HID (iguais a SDL_SCANCODE_*). */
enum {
  SC_A = 4, SC_Z = 29, SC_1 = 30, SC_0 = 39,
  SC_RETURN = 40, SC_ESCAPE = 41, SC_BACKSPACE = 42, SC_TAB = 43,
  SC_SPACE = 44, SC_MINUS = 45, SC_EQUALS = 46, SC_LBRACKET = 47,
  SC_RBRACKET = 48, SC_BACKSLASH = 49, SC_NONUSHASH = 50,
  SC_SEMICOLON = 51, SC_APOSTROPHE = 52, SC_GRAVE = 53, SC_COMMA = 54,
  SC_PERIOD = 55, SC_SLASH = 56, SC_CAPSLOCK = 57, SC_F1 = 58,
  SC_F12 = 69, SC_PRINTSCREEN = 70, SC_SCROLLLOCK = 71, SC_PAUSE = 72,
  SC_INSERT = 73, SC_HOME = 74, SC_PAGEUP = 75, SC_DELETE = 76,
  SC_END = 77, SC_PAGEDOWN = 78, SC_RIGHT = 79, SC_LEFT = 80,
  SC_DOWN = 81, SC_UP = 82, SC_NUMLOCK = 83, SC_KP_DIVIDE = 84,
  SC_KP_MULTIPLY = 85, SC_KP_MINUS = 86, SC_KP_PLUS = 87,
  SC_KP_ENTER = 88, SC_KP_1 = 89, SC_KP_9 = 97, SC_KP_0 = 98,
  SC_KP_PERIOD = 99, SC_NONUSBACKSLASH = 100, SC_APPLICATION = 101,
  SC_KP_COMMA = 133, SC_INTERNATIONAL1 = 135,
  SC_LCTRL = 224, SC_LSHIFT = 225, SC_LALT = 226, SC_LGUI = 227,
  SC_RCTRL = 228, SC_RSHIFT = 229, SC_RALT = 230, SC_RGUI = 231
};

/* Keysyms X11 usados. */
enum {
  XK_BackSpace = 0xff08, XK_Tab = 0xff09, XK_Return = 0xff0d,
  XK_Pause = 0xff13, XK_Scroll_Lock = 0xff14, XK_Escape = 0xff1b,
  XK_Home = 0xff50, XK_Left = 0xff51, XK_Up = 0xff52, XK_Right = 0xff53,
  XK_Down = 0xff54, XK_Page_Up = 0xff55, XK_Page_Down = 0xff56,
  XK_End = 0xff57, XK_Print = 0xff61, XK_Insert = 0xff63,
  XK_Menu = 0xff67, XK_Num_Lock = 0xff7f, XK_F1 = 0xffbe,
  XK_Shift_L = 0xffe1, XK_Shift_R = 0xffe2, XK_Control_L = 0xffe3,
  XK_Control_R = 0xffe4, XK_Alt_L = 0xffe9, XK_Alt_R = 0xffea,
  XK_Super_L = 0xffeb, XK_Super_R = 0xffec, XK_Delete = 0xffff
};

/* Teclas mortas (códigos internos, fora do Unicode). */
#define DEAD_ACUTE      0x80000001u
#define DEAD_GRAVE      0x80000002u
#define DEAD_TILDE      0x80000003u
#define DEAD_CIRCUMFLEX 0x80000004u
#define DEAD_DIAERESIS  0x80000005u
#define IS_DEAD(c)      (((c) & 0x80000000u) != 0)

typedef struct {
  uint32_t normal, shifted, altgr;
} keydef_t;

static uint32_t keysym_from_cp(uint32_t cp) {
  if (cp == '\n' || cp == '\r') {
    return XK_Return;
  }
  if (cp == '\t') {
    return XK_Tab;
  }
  if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff)) {
    return cp; /* Latin-1: keysym = código */
  }
  return 0x01000000u | cp; /* demais Unicode */
}

static uint32_t special_keysym(int sc) {
  switch (sc) {
  case SC_RETURN:      return XK_Return;
  case SC_KP_ENTER:    return XK_Return;
  case SC_ESCAPE:      return XK_Escape;
  case SC_BACKSPACE:   return XK_BackSpace;
  case SC_TAB:         return XK_Tab;
  case SC_PRINTSCREEN: return XK_Print;
  case SC_SCROLLLOCK:  return XK_Scroll_Lock;
  case SC_PAUSE:       return XK_Pause;
  case SC_INSERT:      return XK_Insert;
  case SC_HOME:        return XK_Home;
  case SC_PAGEUP:      return XK_Page_Up;
  case SC_DELETE:      return XK_Delete;
  case SC_END:         return XK_End;
  case SC_PAGEDOWN:    return XK_Page_Down;
  case SC_RIGHT:       return XK_Right;
  case SC_LEFT:        return XK_Left;
  case SC_DOWN:        return XK_Down;
  case SC_UP:          return XK_Up;
  case SC_NUMLOCK:     return XK_Num_Lock;
  case SC_APPLICATION: return XK_Menu;
  default:
    if (sc >= SC_F1 && sc <= SC_F12) {
      return XK_F1 + (uint32_t)(sc - SC_F1);
    }
    return 0;
  }
}

static keydef_t layout_key(kb_layout_t layout, int sc) {
  keydef_t k = {0, 0, 0};
  static const char us_digits[] = "!@#$%^&*()";
  static const char br_digits[] = "!@#$%\0&*()";

  if (sc >= SC_A && sc <= SC_Z) {
    k.normal = 'a' + (uint32_t)(sc - SC_A);
    k.shifted = 'A' + (uint32_t)(sc - SC_A);
    if (layout == KB_LAYOUT_ABNT2) {
      if (sc == SC_A + ('q' - 'a')) k.altgr = '/';
      if (sc == SC_A + ('w' - 'a')) k.altgr = '?';
      if (sc == SC_A + ('e' - 'a')) k.altgr = 0xb0; /* ° */
    }
    return k;
  }
  if (sc >= SC_1 && sc <= SC_0) {
    int i = sc - SC_1;
    k.normal = i == 9 ? '0' : '1' + (uint32_t)i;
    if (layout == KB_LAYOUT_ABNT2) {
      static const uint32_t altgr[10] = {0xb9, 0xb2, 0xb3, 0xa3, 0xa2, 0xac,
                                         0, 0, 0, 0};
      k.shifted = i == 5 ? DEAD_DIAERESIS : (uint32_t)br_digits[i];
      k.altgr = altgr[i];
    } else {
      k.shifted = (uint32_t)us_digits[i];
    }
    return k;
  }
  if (sc >= SC_KP_1 && sc <= SC_KP_9) {
    k.normal = k.shifted = '1' + (uint32_t)(sc - SC_KP_1);
    return k;
  }

  int br = layout == KB_LAYOUT_ABNT2;
  switch (sc) {
  case SC_SPACE:     k.normal = k.shifted = ' '; break;
  case SC_KP_0:      k.normal = k.shifted = '0'; break;
  case SC_KP_DIVIDE: k.normal = k.shifted = '/'; break;
  case SC_KP_MULTIPLY: k.normal = k.shifted = '*'; break;
  case SC_KP_MINUS:  k.normal = k.shifted = '-'; break;
  case SC_KP_PLUS:   k.normal = k.shifted = '+'; break;
  case SC_KP_PERIOD: k.normal = k.shifted = br ? ',' : '.'; break;
  case SC_KP_COMMA:  k.normal = k.shifted = br ? '.' : ','; break;
  case SC_MINUS:     k.normal = '-'; k.shifted = '_'; break;
  case SC_EQUALS:
    k.normal = '='; k.shifted = '+';
    if (br) k.altgr = 0xa7; /* § */
    break;
  case SC_LBRACKET:
    if (br) { k.normal = DEAD_ACUTE; k.shifted = DEAD_GRAVE; }
    else { k.normal = '['; k.shifted = '{'; }
    break;
  case SC_RBRACKET:
    if (br) { k.normal = '['; k.shifted = '{'; k.altgr = 0xaa; /* ª */ }
    else { k.normal = ']'; k.shifted = '}'; }
    break;
  case SC_BACKSLASH:
  case SC_NONUSHASH:
    if (br) { k.normal = ']'; k.shifted = '}'; k.altgr = 0xba; /* º */ }
    else { k.normal = '\\'; k.shifted = '|'; }
    break;
  case SC_SEMICOLON:
    if (br) { k.normal = 0xe7; k.shifted = 0xc7; } /* ç Ç */
    else { k.normal = ';'; k.shifted = ':'; }
    break;
  case SC_APOSTROPHE:
    if (br) { k.normal = DEAD_TILDE; k.shifted = DEAD_CIRCUMFLEX; }
    else { k.normal = '\''; k.shifted = '"'; }
    break;
  case SC_GRAVE:
    if (br) { k.normal = '\''; k.shifted = '"'; }
    else { k.normal = '`'; k.shifted = '~'; }
    break;
  case SC_COMMA:     k.normal = ','; k.shifted = '<'; break;
  case SC_PERIOD:    k.normal = '.'; k.shifted = '>'; break;
  case SC_SLASH:
    if (br) { k.normal = ';'; k.shifted = ':'; }
    else { k.normal = '/'; k.shifted = '?'; }
    break;
  case SC_NONUSBACKSLASH: k.normal = '\\'; k.shifted = '|'; break;
  case SC_INTERNATIONAL1:
    k.normal = '/'; k.shifted = '?';
    if (br) k.altgr = 0xb0;
    break;
  default:
    break;
  }
  return k;
}

static uint32_t dead_spacing(uint32_t dead) {
  switch (dead) {
  case DEAD_ACUTE:      return 0xb4; /* ´ */
  case DEAD_GRAVE:      return '`';
  case DEAD_TILDE:      return '~';
  case DEAD_CIRCUMFLEX: return '^';
  case DEAD_DIAERESIS:  return 0xa8; /* ¨ */
  default:              return 0;
  }
}

static const uint16_t acute_to[] = {0xe1, 0xe9, 0xed, 0xf3, 0xfa, 0xfd, 0xc1,
                                    0xc9, 0xcd, 0xd3, 0xda, 0xdd, 0xe7, 0xc7};
static const uint16_t grave_to[] = {0xe0, 0xe8, 0xec, 0xf2, 0xf9,
                                    0xc0, 0xc8, 0xcc, 0xd2, 0xd9};
static const uint16_t tilde_to[] = {0xe3, 0xf5, 0xf1, 0xc3, 0xd5, 0xd1};
static const uint16_t circ_to[] = {0xe2, 0xea, 0xee, 0xf4, 0xfb,
                                   0xc2, 0xca, 0xce, 0xd4, 0xdb};
static const uint16_t diaer_to[] = {0xe4, 0xeb, 0xef, 0xf6, 0xfc, 0xff,
                                    0xc4, 0xcb, 0xcf, 0xd6, 0xdc};

static uint32_t compose(uint32_t dead, uint32_t base) {
  static const struct {
    uint32_t dead;
    const char *from;
    const uint16_t *to;
  } table[] = {
    {DEAD_ACUTE, "aeiouyAEIOUYcC", acute_to},
    {DEAD_GRAVE, "aeiouAEIOU", grave_to},
    {DEAD_TILDE, "aonAON", tilde_to},
    {DEAD_CIRCUMFLEX, "aeiouAEIOU", circ_to},
    {DEAD_DIAERESIS, "aeiouyAEIOU", diaer_to},
  };

  for (size_t t = 0; t < sizeof table / sizeof table[0]; t++) {
    if (table[t].dead != dead) {
      continue;
    }
    for (int i = 0; table[t].from[i]; i++) {
      if ((uint32_t)(unsigned char)table[t].from[i] == base) {
        return table[t].to[i];
      }
    }
  }
  return 0;
}

static int emit(kb_out_t *out, int n, int max, uint32_t keysym, int down) {
  if (n < max && keysym) {
    out[n].keysym = keysym;
    out[n].down = down;
    n++;
  }
  return n;
}

void kb_init(kb_state_t *s, kb_layout_t layout) {
  memset(s, 0, sizeof *s);
  s->layout = layout;
}

int kb_ctrl(const kb_state_t *s) {
  return s->ctrl_l || s->ctrl_r;
}

int kb_alt(const kb_state_t *s) {
  return s->alt_l || (s->layout == KB_LAYOUT_US && s->alt_r);
}

int kb_event(kb_state_t *s, int sc, int down, int repeat, kb_out_t *out,
             int max) {
  int n = 0;

  if (sc <= 0 || sc >= 512) {
    return 0;
  }

  /* Modificadores: repassados ao servidor como keysyms próprios. */
  uint32_t mod = 0;
  int *flag = NULL;
  switch (sc) {
  case SC_LSHIFT: mod = XK_Shift_L;   flag = &s->shift_l; break;
  case SC_RSHIFT: mod = XK_Shift_R;   flag = &s->shift_r; break;
  case SC_LCTRL:  mod = XK_Control_L; flag = &s->ctrl_l;  break;
  case SC_RCTRL:  mod = XK_Control_R; flag = &s->ctrl_r;  break;
  case SC_LALT:   mod = XK_Alt_L;     flag = &s->alt_l;   break;
  case SC_LGUI:   mod = XK_Super_L;   flag = &s->gui;     break;
  case SC_RGUI:   mod = XK_Super_R;   flag = &s->gui;     break;
  case SC_RALT:
    s->alt_r = down;
    /* No ABNT2 o AltGr só escolhe caracteres (/, ?, °, ¹...) aqui. */
    if (s->layout == KB_LAYOUT_ABNT2) {
      return 0;
    }
    mod = XK_Alt_R;
    break;
  case SC_CAPSLOCK:
    /* Caps Lock é resolvido no cliente; não muda o estado do servidor. */
    if (down && !repeat) {
      s->caps = !s->caps;
    }
    return 0;
  default:
    break;
  }
  if (mod) {
    if (flag) {
      *flag = down;
    }
    if (repeat) {
      return 0;
    }
    return emit(out, n, max, mod, down);
  }

  if (!down) {
    uint32_t ks = s->sent[sc];
    s->sent[sc] = 0;
    return emit(out, n, max, ks, 0);
  }

  uint32_t ks = special_keysym(sc);
  if (ks) {
    if (s->dead && sc == SC_BACKSPACE) {
      s->dead = 0; /* backspace cancela o acento pendente */
      return 0;
    }
    s->dead = 0;
    s->sent[sc] = ks;
    return emit(out, n, max, ks, 1);
  }

  keydef_t k = layout_key(s->layout, sc);
  int shift = s->shift_l || s->shift_r;
  uint32_t ch;

  if (s->layout == KB_LAYOUT_ABNT2 && s->alt_r) {
    ch = k.altgr;
  } else {
    ch = shift ? k.shifted : k.normal;
    /* Caps Lock inverte maiúsculas/minúsculas só de letras (e ç). */
    uint32_t lower = k.normal;
    if (s->caps && ((lower >= 'a' && lower <= 'z') || lower == 0xe7)) {
      ch = shift ? k.normal : k.shifted;
    }
  }
  if (!ch) {
    return 0;
  }

  /* Com Ctrl/Alt (atalhos) as teclas mortas viram o caractere simples. */
  if (IS_DEAD(ch) && (kb_ctrl(s) || kb_alt(s))) {
    ch = dead_spacing(ch);
  }

  if (IS_DEAD(ch)) {
    if (repeat) {
      return 0;
    }
    if (s->dead) {
      /* Duas mortas seguidas: escreve o acento anterior e guarda a nova;
         a mesma duas vezes escreve o acento uma vez. */
      uint32_t prev = dead_spacing(s->dead);
      n = emit(out, n, max, prev, 1);
      n = emit(out, n, max, prev, 0);
      s->dead = s->dead == ch ? 0 : ch;
      return n;
    }
    s->dead = ch;
    return 0;
  }

  if (s->dead) {
    uint32_t dead = s->dead;
    uint32_t composed = compose(dead, ch);
    s->dead = 0;
    if (composed) {
      ks = keysym_from_cp(composed);
      s->sent[sc] = ks;
      return emit(out, n, max, ks, 1);
    }
    uint32_t acc = dead_spacing(dead);
    n = emit(out, n, max, acc, 1);
    n = emit(out, n, max, acc, 0);
    if (ch == ' ') {
      return n; /* acento + espaço = só o acento */
    }
  }

  ks = keysym_from_cp(ch);
  if (s->sent[sc] && s->sent[sc] != ks) {
    n = emit(out, n, max, s->sent[sc], 0);
  }
  s->sent[sc] = ks;
  return emit(out, n, max, ks, 1);
}

int kb_release_all(kb_state_t *s, kb_out_t *out, int max) {
  int n = 0;
  for (int sc = 0; sc < 512; sc++) {
    if (s->sent[sc]) {
      n = emit(out, n, max, s->sent[sc], 0);
      s->sent[sc] = 0;
    }
  }
  if (s->shift_l) n = emit(out, n, max, XK_Shift_L, 0);
  if (s->shift_r) n = emit(out, n, max, XK_Shift_R, 0);
  if (s->ctrl_l) n = emit(out, n, max, XK_Control_L, 0);
  if (s->ctrl_r) n = emit(out, n, max, XK_Control_R, 0);
  if (s->alt_l) n = emit(out, n, max, XK_Alt_L, 0);
  if (s->alt_r && s->layout == KB_LAYOUT_US) n = emit(out, n, max, XK_Alt_R, 0);
  if (s->gui) n = emit(out, n, max, XK_Super_L, 0);
  s->shift_l = s->shift_r = s->ctrl_l = s->ctrl_r = 0;
  s->alt_l = s->alt_r = s->gui = 0;
  s->dead = 0;
  return n;
}

uint32_t utf8_next(const char **sp) {
  const unsigned char *s = (const unsigned char *)*sp;
  uint32_t cp;
  int extra;

  if (!*s) {
    return 0;
  }
  if (s[0] < 0x80) {
    cp = s[0];
    extra = 0;
  } else if ((s[0] & 0xe0) == 0xc0) {
    cp = s[0] & 0x1f;
    extra = 1;
  } else if ((s[0] & 0xf0) == 0xe0) {
    cp = s[0] & 0x0f;
    extra = 2;
  } else if ((s[0] & 0xf8) == 0xf0) {
    cp = s[0] & 0x07;
    extra = 3;
  } else {
    *sp = (const char *)s + 1;
    return 0xfffd;
  }
  s++;
  for (int i = 0; i < extra; i++) {
    if ((*s & 0xc0) != 0x80) {
      *sp = (const char *)s;
      return 0xfffd;
    }
    cp = (cp << 6) | (*s++ & 0x3f);
  }
  *sp = (const char *)s;
  return cp;
}

int kb_text(const char *utf8, kb_out_t *out, int max) {
  int n = 0;
  uint32_t cp;
  while ((cp = utf8_next(&utf8)) != 0 && n + 2 <= max) {
    uint32_t ks = keysym_from_cp(cp);
    n = emit(out, n, max, ks, 1);
    n = emit(out, n, max, ks, 0);
  }
  return n;
}

int kb_layout_from_name(const char *name, kb_layout_t *out) {
  if (!strcmp(name, "abnt2") || !strcmp(name, "br") ||
      !strcmp(name, "ABNT2") || !strcmp(name, "pt-br")) {
    *out = KB_LAYOUT_ABNT2;
    return 0;
  }
  if (!strcmp(name, "us") || !strcmp(name, "US") || !strcmp(name, "en")) {
    *out = KB_LAYOUT_US;
    return 0;
  }
  return -1;
}

const char *kb_layout_name(kb_layout_t layout) {
  return layout == KB_LAYOUT_US ? "us" : "abnt2";
}
