// kbm_ps5.c - o teclado e o mouse USB do PS5, para o kbm_map (kbm_ps5.h).
// Copyright (C) 2026 Rodolfinnrss
// SPDX-License-Identifier: GPL-3.0-or-later
//
// The keyboard's state is libSceKeyboard's (sceKeyboardReadState: the modifier bits and up to
// 16 usages held, the layout the PS5 port of SDL reads), the mouse's libSceMouse's (sceMouseRead:
// samples with relative motion, the wheel and the buttons, the PS4 SDK's layout). Neither has
// been tried on a console by this code's author: each step is logged, and a failure only leaves
// the game on the DualSense.
#include "kbm_ps5.h"

#include <stdio.h>
#include <string.h>

#include "kbm_map.h"

void droid_log(const char *fmt, ...); // app_main.c

// ---- the pure parts -----------------------------------------------------------------------

static int has(const uint16_t *keys, uint16_t k) {
    for (int i = 0; i < 16; i++)
        if (keys[i] == k) return 1;
    return 0;
}

void kbm_kb_diff(const kbm_kb_snapshot *prev, const kbm_kb_snapshot *cur, const kbm_input_sink *s) {
    // as sets, not slot by slot: a key let go moves the others down a slot
    for (int i = 0; i < 16; i++) {
        uint16_t k = prev->keys[i];
        if (k < 4 || k >= 0xe0 || has(cur->keys, k)) continue;
        int dup = 0; // listed twice: one release
        for (int j = 0; j < i; j++) dup |= prev->keys[j] == k;
        if (!dup) s->key(s->ctx, k, 0);
    }
    uint8_t changed = prev->mods ^ cur->mods;
    for (int b = 0; b < 8; b++)
        if (changed & (1u << b)) s->key(s->ctx, 0xe0 + b, (cur->mods >> b) & 1);
    for (int i = 0; i < 16; i++) {
        uint16_t k = cur->keys[i];
        // 1-3: the keyboard's "too many keys" / error codes; modifiers come as bits
        if (k < 4 || k >= 0xe0 || has(prev->keys, k)) continue;
        int dup = 0; // listed twice: one press
        for (int j = 0; j < i; j++) dup |= cur->keys[j] == k;
        if (!dup) s->key(s->ctx, k, 1);
    }
}

void kbm_mouse_buttons_diff(uint32_t prev, uint32_t cur, const kbm_input_sink *s) {
    // the PS4 SDK's bits: primary, secondary, optional (middle), optional 2 and 3 (side buttons)
    static const int code[5] = { KBM_MOUSE_LEFT, KBM_MOUSE_RIGHT, KBM_MOUSE_MIDDLE, KBM_MOUSE_X1, KBM_MOUSE_X2 };
    uint32_t changed = prev ^ cur;
    for (int b = 0; b < 5; b++)
        if (changed & (1u << b)) s->key(s->ctx, code[b], (cur >> b) & 1);
}

// ---- the console ----------------------------------------------------------------------------

#if defined(DROID_PC) || defined(KBM_PS5_TEST)

int kbm_ps5_open(int32_t user_id) { (void)user_id; return 0; }
void kbm_ps5_poll(const kbm_input_sink *s, int64_t t_ns) { (void)s; (void)t_ns; }
int kbm_ps5_has_keyboard(void) { return 0; }
int kbm_ps5_has_mouse(void) { return 0; }
int kbm_ps5_mouse_used(void) { return 0; }

#else

#include <stddef.h>

int sceKernelLoadStartModule(const char *path, size_t args, const void *argp, uint32_t flags, const void *opt,
                             int *res) __attribute__((weak));
int sceKernelDlsym(int handle, const char *name, void **fn) __attribute__((weak));

// sceKeyboardReadState's state (the same layout as the PS5 port of SDL), with room past it
typedef union {
    struct {
        uint64_t reserved0[2];
        uint8_t available; // a keyboard is connected
        uint32_t reserved1[2];
        uint32_t modifiers;
        uint16_t keys[16];
        uint64_t reserved2[4];
    } s;
    uint8_t room[512];
} kb_state;

typedef struct {
    uint64_t timestamp;
    uint8_t connected;
    uint32_t buttons;
    int32_t x, y, wheel, tilt;
    uint8_t reserved[8];
} mouse_sample;
#define MOUSE_SAMPLES 32

static int (*kb_init)(void);
static int (*kb_open)(int32_t user, int type, int index, void *param);
static int (*kb_read)(int handle, kb_state *st);
static int (*ms_init)(void);
static int (*ms_open)(int32_t user, int type, int index, const void *param);
static int (*ms_read)(int handle, mouse_sample *data, int count);

static int32_t user = -1;
static int kb_handle = -1, ms_handle = -1;
static int64_t kb_retry_ns, ms_retry_ns;
static kbm_kb_snapshot kb_prev;
static uint32_t ms_prev_buttons;
static int ms_used;

static int load(const char *name) {
    if (!sceKernelLoadStartModule) return -1;
    char path[96];
    const char *dirs[] = { "", "/system/common/lib/", "/system/priv/lib/" };
    for (int i = 0; i < 3; i++) {
        snprintf(path, sizeof(path), "%s%s", dirs[i], name);
        int m = sceKernelLoadStartModule(path, 0, NULL, 0, NULL, NULL);
        if (m >= 0) return m;
    }
    return -1;
}

static void *sym(int m, const char *name) {
    void *fn = NULL;
    if (m >= 0 && sceKernelDlsym && sceKernelDlsym(m, name, &fn) != 0) fn = NULL;
    return fn;
}

static void kb_try_open(int64_t t) {
    if (!kb_open || kb_handle >= 0 || t < kb_retry_ns) return;
    char param[64];
    memset(param, 0, sizeof(param));
    int h = kb_open(user, 0, 0, param);
    if (h > 0) {
        kb_handle = h;
        droid_log("kbm: keyboard open (handle %d)", h);
    } else {
        kb_retry_ns = t + 5000000000LL; // none yet: try again in 5 s (plugged in later)
        static int told;
        if (told++ < 3) droid_log("kbm: sceKeyboardOpen %#x (again in 5 s)", h);
    }
}

static void ms_try_open(int64_t t) {
    if (!ms_open || ms_handle >= 0 || t < ms_retry_ns) return;
    uint8_t param[8] = { 1 }; // every mouse merged into one port
    int h = ms_open(user, 0, 0, param);
    if (h >= 0) {
        ms_handle = h;
        droid_log("kbm: mouse open (handle %d)", h);
    } else {
        ms_retry_ns = t + 5000000000LL;
        static int told;
        if (told++ < 3) droid_log("kbm: sceMouseOpen %#x (again in 5 s)", h);
    }
}

int kbm_ps5_open(int32_t user_id) {
    user = user_id;
    int km = load("libSceKeyboard.sprx");
    kb_init = (int (*)(void))sym(km, "sceKeyboardInit");
    kb_open = (int (*)(int32_t, int, int, void *))sym(km, "sceKeyboardOpen");
    kb_read = (int (*)(int, kb_state *))sym(km, "sceKeyboardReadState");
    if (kb_init && kb_open && kb_read) {
        int r = kb_init();
        droid_log("kbm: libSceKeyboard %#x, sceKeyboardInit %#x", km, r);
    } else {
        kb_open = NULL;
        droid_log("kbm: libSceKeyboard not there (module %#x): no keyboard", km);
    }
    int mm = load("libSceMouse.sprx");
    ms_init = (int (*)(void))sym(mm, "sceMouseInit");
    ms_open = (int (*)(int32_t, int, int, const void *))sym(mm, "sceMouseOpen");
    ms_read = (int (*)(int, mouse_sample *, int))sym(mm, "sceMouseRead");
    if (ms_init && ms_open && ms_read) {
        int r = ms_init();
        droid_log("kbm: libSceMouse %#x, sceMouseInit %#x", mm, r);
    } else {
        ms_open = NULL;
        droid_log("kbm: libSceMouse not there (module %#x): no mouse", mm);
    }
    kb_try_open(0);
    ms_try_open(0);
    return kb_open || ms_open;
}

void kbm_ps5_poll(const kbm_input_sink *s, int64_t t) {
    kb_try_open(t);
    ms_try_open(t);
    if (kb_handle >= 0) {
        kb_state st;
        memset(&st, 0, sizeof(st));
        int r = kb_read(kb_handle, &st);
        kbm_kb_snapshot cur;
        memset(&cur, 0, sizeof(cur));
        if (r == 0 && st.s.available) {
            cur.mods = (uint8_t)st.s.modifiers;
            memcpy(cur.keys, st.s.keys, sizeof(cur.keys));
        } else if (r != 0) {
            static int told;
            if (told++ < 3) droid_log("kbm: sceKeyboardReadState %#x", r);
        }
        kbm_kb_diff(&kb_prev, &cur, s); // (unplugged: every key let go)
        kb_prev = cur;
    }
    if (ms_handle >= 0) {
        mouse_sample data[MOUSE_SAMPLES + 4]; // (room, in case the console's sample is bigger)
        int n = ms_read(ms_handle, data, MOUSE_SAMPLES);
        if (n < 0) {
            static int told;
            if (told++ < 3) droid_log("kbm: sceMouseRead %#x", n);
            n = 0;
        }
        for (int i = 0; i < n && i < MOUSE_SAMPLES; i++) { // in order: a click inside one frame stays a click
            uint32_t b = data[i].connected ? data[i].buttons : 0;
            if (data[i].x || data[i].y) s->move(s->ctx, data[i].x, data[i].y);
            if (data[i].wheel) s->wheel(s->ctx, data[i].wheel);
            kbm_mouse_buttons_diff(ms_prev_buttons, b, s);
            if (!ms_used && (data[i].x || data[i].y || b)) {
                ms_used = 1;
                droid_log("kbm: the mouse moved: it's the cursor now");
            }
            ms_prev_buttons = b;
        }
    }
}

int kbm_ps5_has_keyboard(void) { return kb_handle >= 0; }
int kbm_ps5_has_mouse(void) { return ms_handle >= 0; }
int kbm_ps5_mouse_used(void) { return ms_used; }

#endif
