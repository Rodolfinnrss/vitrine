/* Testes do mapeamento de teclado (ABNT2 com teclas mortas e US). */
#include "../src/keymap.h"

#include <stdio.h>
#include <string.h>

static int fails;

/* Aperta e solta uma tecla; junta os keysyms "aperta" emitidos. */
static int press(kb_state_t *s, int sc, uint32_t *got, int max) {
  kb_out_t out[16];
  int k = 0;
  int n = kb_event(s, sc, 1, 0, out, 16);
  for (int i = 0; i < n && k < max; i++) if (out[i].down) got[k++] = out[i].keysym;
  n = kb_event(s, sc, 0, 0, out, 16);
  (void)n;
  return k;
}

static void expect(const char *name, const uint32_t *got, int n,
                   const uint32_t *want, int m) {
  if (n != m || memcmp(got, want, sizeof(uint32_t) * (size_t)m)) {
    printf("FALHOU %s: obtido", name);
    for (int i = 0; i < n; i++) printf(" %#x", got[i]);
    printf("\n");
    fails++;
  } else {
    printf("ok %s\n", name);
  }
}

int main(void) {
  kb_state_t s;
  uint32_t got[16];
  int n;
  kb_out_t out[16];

  kb_init(&s, KB_LAYOUT_ABNT2);
  n = press(&s, 51, got, 16);
  expect("abnt2 ç", got, n, (uint32_t[]){0xe7}, 1);

  n = press(&s, 52, got, 16);                 /* ~ morta */
  n += press(&s, 4, got + n, 16 - n);         /* a */
  expect("abnt2 ~ + a = ã", got, n, (uint32_t[]){0xe3}, 1);

  kb_event(&s, 225, 1, 0, out, 16);           /* Shift */
  n = press(&s, 52, got, 16);                 /* ^ morta */
  kb_event(&s, 225, 0, 0, out, 16);
  n += press(&s, 8, got + n, 16 - n);         /* e */
  expect("abnt2 ^ + e = ê", got, n, (uint32_t[]){0xea}, 1);

  n = press(&s, 47, got, 16);                 /* ´ morta */
  n += press(&s, 6, got + n, 16 - n);         /* c */
  expect("abnt2 ´ + c = ç", got, n, (uint32_t[]){0xe7}, 1);

  n = press(&s, 47, got, 16);
  n += press(&s, 44, got + n, 16 - n);        /* espaço */
  expect("abnt2 ´ + espaço = ´", got, n, (uint32_t[]){0xb4}, 1);

  n = press(&s, 52, got, 16);
  n += press(&s, 5, got + n, 16 - n);         /* b: não compõe */
  expect("abnt2 ~ + b = ~b", got, n, (uint32_t[]){'~', 'b'}, 2);

  kb_event(&s, 225, 1, 0, out, 16);
  n = press(&s, 35, got, 16);                 /* Shift+6 = ¨ morta */
  kb_event(&s, 225, 0, 0, out, 16);
  n += press(&s, 24, got + n, 16 - n);        /* u */
  expect("abnt2 ¨ + u = ü", got, n, (uint32_t[]){0xfc}, 1);

  kb_event(&s, 230, 1, 0, out, 16);           /* AltGr (não é enviado) */
  n = press(&s, 20, got, 16);                 /* q */
  kb_event(&s, 230, 0, 0, out, 16);
  expect("abnt2 AltGr+q = /", got, n, (uint32_t[]){'/'}, 1);

  n = press(&s, 135, got, 16);
  expect("abnt2 tecla /?", got, n, (uint32_t[]){'/'}, 1);

  n = press(&s, 57, got, 16);                 /* Caps Lock */
  n += press(&s, 4, got + n, 16 - n);
  n += press(&s, 51, got + n, 16 - n);
  expect("abnt2 caps: A Ç", got, n, (uint32_t[]){'A', 0xc7}, 2);
  press(&s, 57, got, 16);

  /* Soltar envia o mesmo keysym que foi apertado. */
  n = kb_event(&s, 4, 1, 0, out, 16);
  kb_event(&s, 225, 1, 0, out + n, 16 - n);
  n = kb_event(&s, 4, 0, 0, out, 16);
  expect("soltar mantém keysym", (uint32_t[]){out[0].keysym}, 1,
         (uint32_t[]){'a'}, 1);
  kb_event(&s, 225, 0, 0, out, 16);

  kb_init(&s, KB_LAYOUT_US);
  n = kb_event(&s, 225, 1, 0, out, 16);
  expect("us shift enviado", (uint32_t[]){out[0].keysym}, n,
         (uint32_t[]){0xffe1}, 1);
  n = press(&s, 31, got, 16);                 /* Shift+2 */
  kb_event(&s, 225, 0, 0, out, 16);
  expect("us shift+2 = @", got, n, (uint32_t[]){'@'}, 1);

  n = press(&s, 40, got, 16);
  expect("enter", got, n, (uint32_t[]){0xff0d}, 1);

  n = kb_text("Olá, ç!", out, 16);
  uint32_t t[8];
  int k = 0;
  for (int i = 0; i < n; i++) if (out[i].down) t[k++] = out[i].keysym;
  expect("texto da tela", t, k,
         (uint32_t[]){'O', 'l', 0xe1, ',', ' ', 0xe7, '!'}, 7);

  return fails ? 1 : 0;
}
