// Os leitores que acham a classe Application do jogo (game_file.c do Hydroid com o patch):
// axml_tag_attr (o <application android:name> do manifesto binário) e dex_superclass (a classe
// mãe num classes.dex). Arquivos montados aqui, no formato do Android, sem nada de jogo nenhum.
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "game_file.h"

void droid_log(const char *fmt, ...) { (void)fmt; } // (game_file.c loga; aqui não importa)

static int checks, fails;
#define CHECK(c) do { checks++; if (!(c)) { fails++; printf("FALHOU %s:%d: %s\n", __FILE__, __LINE__, #c); } } while (0)

static uint8_t buf[4096];
static size_t at;
static void p16(uint32_t v) { buf[at++] = v & 0xff; buf[at++] = (v >> 8) & 0xff; }
static void p32(uint32_t v) { p16(v & 0xffff); p16(v >> 16); }
static void put32(size_t o, uint32_t v) { buf[o] = v & 0xff; buf[o + 1] = (v >> 8) & 0xff; buf[o + 2] = (v >> 16) & 0xff; buf[o + 3] = v >> 24; }

// <manifest package="com.x"><uses-sdk name="nao-e-esta"/><application name="com.x.App"/></manifest>
static size_t make_axml(void) {
    static const char *const s[] = { "manifest", "package", "com.x", "uses-sdk", "name", "nao-e-esta", "application", "com.x.App" };
    const int n = 8;
    at = 0;
    p16(0x0003); p16(8); p32(0); // o arquivo (tamanho no fim)
    const size_t pool = at;
    p16(0x0001); p16(28); p32(0); p32(n); p32(0); p32(0x100); p32(28 + n * 4); p32(0);
    const size_t offs = at;
    at += n * 4;
    const size_t strings = at;
    for (int i = 0; i < n; i++) {
        put32(offs + i * 4, (uint32_t)(at - strings));
        const size_t l = strlen(s[i]);
        buf[at++] = (uint8_t)l; buf[at++] = (uint8_t)l;
        memcpy(buf + at, s[i], l); at += l; buf[at++] = 0;
    }
    while (at % 4) buf[at++] = 0;
    put32(pool + 4, (uint32_t)(at - pool));
    // uma tag com um atributo name=<valor>
    #define TAG(tag, attr, value) do { const size_t t = at; p16(0x0102); p16(16); p32(0); p32(1); p32(0xffffffff); \
        p32(0xffffffff); p32(tag); p16(20); p16(20); p16(1); p16(0); p16(0); p16(0); \
        p32(0xffffffff); p32(attr); p32(value); p16(8); buf[at++] = 0; buf[at++] = 0x03; p32(value); \
        put32(t + 4, (uint32_t)(at - t)); } while (0)
    TAG(0, 1, 2);  // <manifest package="com.x">
    TAG(3, 4, 5);  // <uses-sdk name="nao-e-esta">
    TAG(6, 4, 7);  // <application name="com.x.App">
    put32(4, (uint32_t)at);
    return at;
}

// três classes: LApp; -> LAno; -> Landroid/app/Application; (esta não está no DEX)
static size_t make_dex(void) {
    static const char *const s[] = { "LAno;", "LApp;", "Landroid/app/Application;" };
    memset(buf, 0, sizeof(buf));
    memcpy(buf, "dex\n035", 8);
    at = 0x70;
    const size_t string_ids = at;
    at += 3 * 4;
    const size_t type_ids = at;
    for (int i = 0; i < 3; i++) p32((uint32_t)i);
    const size_t class_defs = at;
    p32(1); p32(1); p32(0); for (int k = 0; k < 5; k++) p32(0); // LApp; extends LAno;
    p32(0); p32(1); p32(2); for (int k = 0; k < 5; k++) p32(0); // LAno; extends Application
    for (int i = 0; i < 3; i++) {
        put32(string_ids + i * 4, (uint32_t)at);
        const size_t l = strlen(s[i]);
        buf[at++] = (uint8_t)l;
        memcpy(buf + at, s[i], l + 1); at += l + 1;
    }
    put32(0x38, 3); put32(0x3C, (uint32_t)string_ids);
    put32(0x40, 3); put32(0x44, (uint32_t)type_ids);
    put32(0x60, 2); put32(0x64, (uint32_t)class_defs);
    return at;
}

int main(void) {
    char out[64];
    size_t n = make_axml();
    CHECK(axml_tag_attr(buf, n, "application", "name", out, sizeof(out)) == 1);
    CHECK(!strcmp(out, "com.x.App")); // o da <application>, não o primeiro "name" do arquivo
    CHECK(axml_tag_attr(buf, n, "activity", "name", out, sizeof(out)) == 0 && !out[0]);
    CHECK(axml_tag_attr(buf, 7, "application", "name", out, sizeof(out)) == 0); // cortado
    n = make_dex();
    CHECK(dex_superclass(buf, n, "LApp;", out, sizeof(out)) == 1 && !strcmp(out, "LAno;"));
    CHECK(dex_superclass(buf, n, "LAno;", out, sizeof(out)) == 1 && !strcmp(out, "Landroid/app/Application;"));
    CHECK(dex_superclass(buf, n, "Landroid/app/Application;", out, sizeof(out)) == 0); // fora do DEX
    CHECK(dex_superclass(buf, 0x40, "LApp;", out, sizeof(out)) == 0); // cortado
    buf[0] = 'x';
    CHECK(dex_superclass(buf, n, "LApp;", out, sizeof(out)) == 0); // não é um DEX
    printf("%d verificações, %d falhas\n", checks, fails);
    return fails != 0;
}
