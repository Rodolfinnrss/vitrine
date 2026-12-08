/* Teste do DES com o vetor clássico e com a resposta VNC conhecida. */
#include "../src/des.h"

#include <stdio.h>
#include <string.h>

static int check(const char *name, const uint8_t *got, const uint8_t *want) {
  if (memcmp(got, want, 8) != 0) {
    printf("FALHOU %s: ", name);
    for (int i = 0; i < 8; i++) printf("%02x", got[i]);
    printf("\n");
    return 1;
  }
  printf("ok %s\n", name);
  return 0;
}

int main(void) {
  int fails = 0;
  /* Vetor do exemplo clássico de DES (chave 133457799BBCDFF1). */
  const uint8_t key[8] = {0x13,0x34,0x57,0x79,0x9B,0xBC,0xDF,0xF1};
  const uint8_t pt[8]  = {0x01,0x23,0x45,0x67,0x89,0xAB,0xCD,0xEF};
  const uint8_t ct[8]  = {0x85,0xE8,0x13,0x54,0x0F,0x0A,0xB4,0x05};
  uint8_t out[8];
  des_encrypt_block(key, pt, out);
  fails += check("des-classico", out, ct);

  /* Vetores do NIST SP 800-17 (variable plaintext, chave 0101..01). */
  const uint8_t k1[8] = {1,1,1,1,1,1,1,1};
  const uint8_t p1[8] = {0x80,0,0,0,0,0,0,0};
  const uint8_t c1[8] = {0x95,0xF8,0xA5,0xE5,0xDD,0x31,0xD9,0x00};
  des_encrypt_block(k1, p1, out);
  fails += check("nist-vp-1", out, c1);

  return fails ? 1 : 0;
}
