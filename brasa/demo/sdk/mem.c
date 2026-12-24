#include "console.h"
void* memset(void* d, int v, size_t n) { volatile u8* p = d; while (n--) *p++ = (u8)v; return d; }
void* memcpy(void* d, const void* s, size_t n) { volatile u8* p = d; const u8* q = s; while (n--) *p++ = *q++; return d; }
