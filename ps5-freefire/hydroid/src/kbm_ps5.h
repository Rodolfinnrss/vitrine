// kbm_ps5.h - o teclado e o mouse USB do PS5, para o kbm_map.
// Copyright (C) 2026 Rodolfinnrss
// SPDX-License-Identifier: GPL-3.0-or-later
//
// libSceKeyboard and libSceMouse are loaded when the game starts (sceKernelLoadStartModule +
// sceKernelDlsym, as gles_bridge.c finds sceVideoOutGetFlipStatus), so the engine links no new
// import: with neither there, nothing changes. Each poll hands the changes over as key codes
// (USB HID usages, KBM_MOUSE_* for the buttons), mouse motion and wheel clicks.
#ifndef KBM_PS5_H
#define KBM_PS5_H

#include <stdint.h>

typedef struct {
    void (*key)(void *ctx, int key, int down);
    void (*move)(void *ctx, int dx, int dy);
    void (*wheel)(void *ctx, int clicks); // + up
    void *ctx;
} kbm_input_sink;

int kbm_ps5_open(int32_t user_id); // 1: a keyboard or a mouse library is there
void kbm_ps5_poll(const kbm_input_sink *s, int64_t t_ns);
int kbm_ps5_has_keyboard(void);
int kbm_ps5_has_mouse(void);
int kbm_ps5_mouse_used(void); // a mouse sent something (the cursor is the mouse's from then on)

// the pure parts (tests): a keyboard's state as the system gives it, and the changes between two
typedef struct {
    uint8_t mods;      // HID modifier bits: 0 Left Ctrl .. 7 Right GUI (usages 0xE0..0xE7)
    uint16_t keys[16]; // usages held (0: none)
} kbm_kb_snapshot;
void kbm_kb_diff(const kbm_kb_snapshot *prev, const kbm_kb_snapshot *cur, const kbm_input_sink *s);
void kbm_mouse_buttons_diff(uint32_t prev, uint32_t cur, const kbm_input_sink *s);

#endif
