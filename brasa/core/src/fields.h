#pragma once
// Campos das instruções PowerPC. Esperam a instrução em uma variável "i".
#define RD ((i >> 21) & 31)
#define RS RD
#define RA ((i >> 16) & 31)
#define RB ((i >> 11) & 31)
#define RCF ((i >> 6) & 31)
#define SIMM s64(s16(i))
#define UIMM u16(i)
#define Rc (i & 1)
#define OE ((i >> 10) & 1)
#define MB32 ((i >> 6) & 31)
#define ME32 ((i >> 1) & 31)
