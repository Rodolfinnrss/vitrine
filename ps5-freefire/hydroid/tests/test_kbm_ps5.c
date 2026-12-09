// Testes das partes puras do kbm_ps5.c: as mudanças entre dois estados do teclado e dos botões do mouse.
#include <stdio.h>
#include <string.h>

#include "kbm_map.h"
#include "kbm_ps5.h"

void droid_log(const char *fmt, ...) { (void)fmt; }

static int failures, checks;
#define CHECK(c)                                                            \
    do {                                                                    \
        checks++;                                                           \
        if (!(c)) {                                                         \
            failures++;                                                     \
            fprintf(stderr, "%s:%d: falhou: %s\n", __FILE__, __LINE__, #c); \
        }                                                                   \
    } while (0)

static int got[64][2], n;
static void key(void *ctx, int k, int down) { (void)ctx; if (n < 64) got[n][0] = k, got[n][1] = down, n++; }
static void move(void *ctx, int dx, int dy) { (void)ctx; (void)dx; (void)dy; }
static void wheel(void *ctx, int c) { (void)ctx; (void)c; }
static const kbm_input_sink sink = { key, move, wheel, NULL };
static int saw(int k, int down) {
    for (int i = 0; i < n; i++)
        if (got[i][0] == k && got[i][1] == down) return 1;
    return 0;
}

int main(void) {
    kbm_kb_snapshot a, b;
    memset(&a, 0, sizeof(a));
    memset(&b, 0, sizeof(b));
    b.keys[0] = 0x1a; // W
    b.keys[1] = 0x07; // D
    b.mods = 0x02;    // Left Shift
    n = 0;
    kbm_kb_diff(&a, &b, &sink);
    CHECK(n == 3 && saw(0x1a, 1) && saw(0x07, 1) && saw(0xe1, 1));
    // W let go: D moves to slot 0, and is not pressed again
    a = b;
    memset(b.keys, 0, sizeof(b.keys));
    b.keys[0] = 0x07;
    n = 0;
    kbm_kb_diff(&a, &b, &sink);
    CHECK(n == 1 && saw(0x1a, 0));
    // the error codes (1-3: too many keys) are not keys; a key listed twice is one press
    a = b;
    b.keys[1] = 0x01;
    b.keys[2] = 0x2c;
    b.keys[3] = 0x2c;
    n = 0;
    kbm_kb_diff(&a, &b, &sink);
    CHECK(n == 1 && saw(0x2c, 1));
    // unplugged: every key and modifier let go
    a = b;
    memset(&b, 0, sizeof(b));
    n = 0;
    kbm_kb_diff(&a, &b, &sink);
    CHECK(n == 3 && saw(0x07, 0) && saw(0x2c, 0) && saw(0xe1, 0));
    // the mouse's buttons
    n = 0;
    kbm_mouse_buttons_diff(0, 0x1 | 0x4, &sink);
    CHECK(n == 2 && saw(KBM_MOUSE_LEFT, 1) && saw(KBM_MOUSE_MIDDLE, 1));
    n = 0;
    kbm_mouse_buttons_diff(0x5, 0x2 | 0x10, &sink);
    CHECK(n == 4 && saw(KBM_MOUSE_LEFT, 0) && saw(KBM_MOUSE_RIGHT, 1) && saw(KBM_MOUSE_MIDDLE, 0) && saw(KBM_MOUSE_X2, 1));
    // the stubs (not a console)
    CHECK(kbm_ps5_open(1) == 0 && !kbm_ps5_has_keyboard() && !kbm_ps5_has_mouse());
    printf("%d verificações, %d falhas\n", checks, failures);
    return failures ? 1 : 0;
}
