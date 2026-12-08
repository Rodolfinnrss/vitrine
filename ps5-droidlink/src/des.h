/* DES mínimo, usado apenas na autenticação "VNC Authentication" (tipo 2). */
#ifndef DROIDLINK_DES_H
#define DROIDLINK_DES_H

#include <stdint.h>

/* Cifra um bloco de 8 bytes com DES (ECB). */
void des_encrypt_block(const uint8_t key[8], const uint8_t in[8], uint8_t out[8]);

/* Responde ao desafio de 16 bytes do servidor VNC usando a senha
   (até 8 caracteres, com os bits de cada byte espelhados, como manda o RFB). */
void vnc_encrypt_challenge(uint8_t challenge[16], const char *password);

#endif
