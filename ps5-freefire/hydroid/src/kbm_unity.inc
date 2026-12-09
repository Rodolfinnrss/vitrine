// kbm_unity.inc - o teclado e o mouse USB num jogo Unity (included by unity_host.c).
// Copyright (C) 2026 Rodolfinnrss
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Touches as the BlueStacks game controls make them (kbm_map.c), from the console's USB keyboard
// and mouse (kbm_ps5.c). The game folder's kbmap.txt, else the app's /app0/kbmap.txt, places the
// joystick, the aim area and each key's spot in the game's 1920x1080 points; F12 in the game opens
// the editor and saves the game folder's. With no file the mouse is still a finger (the cursor,
// the left button touches there, the wheel scrolls) and Esc is Android's Back.
// Its fingers are touch slots KBM_SLOT0.. (SLOTS grew by KBM_FINGERS for them).
#include "kbm_ps5.h"

#define KBM_SLOT0 22
#define KBM_SRC_KEYBOARD 0x101 // AINPUT_SOURCE_KEYBOARD

extern volatile int droid_game_paused; // quick_menu.c
int sceUserServiceGetInitialUser(int32_t *user_id);
void droid_notify(const char *msg); // app_main.c: a line on the screen

volatile int droid_kbm_editing; // mapper.h: the overlays draw the editor's markers
static kbm kbm_st;
static int kbm_on = -1; // -1 not started, 0 no keyboard or mouse library, 1 on
static int kbm_message_seen, kbm_cursor_owned;

static float kbm_sx(float x) { return x * SCREEN_W / KBM_SCREEN_W; }
static float kbm_sy(float y) { return y * SCREEN_H / KBM_SCREEN_H; }

static void kbm_finger(void *ctx, int id, int down, float x, float y) {
    (void)ctx;
    touch(KBM_SLOT0 + id, down, kbm_sx(x), kbm_sy(y));
}

// the keys with no spot that a phone game still knows: Esc as Back, Enter
static int kbm_android_key(int hid) {
    if (hid == KBM_HID_ESC) return 4;    // AKEYCODE_BACK (Unity: KeyCode.Escape)
    if (hid == KBM_HID_ENTER) return 66; // AKEYCODE_ENTER
    return 0;
}

static void kbm_key_in(void *ctx, int key, int down) {
    (void)ctx;
    int64_t t = now_ns();
    if (kbm_key(&kbm_st, key, down, t)) return;
    int code = kbm_android_key(key);
    if (code) send(java_key_event(down ? 0 : 1, code, KBM_SRC_KEYBOARD, 1, 0, t, t));
}
static void kbm_move_in(void *ctx, int dx, int dy) { (void)ctx; kbm_mouse_move(&kbm_st, dx, dy, now_ns()); }
static void kbm_wheel_in(void *ctx, int clicks) { (void)ctx; kbm_wheel(&kbm_st, clicks, now_ns()); }

static void kbm_load(void) {
    kbm_profile p;
    char path[300], err[160] = "";
    const char *from = "the game folder's kbmap.txt";
    FILE *f = fopen(game_path(path, sizeof(path), "kbmap.txt"), "r");
    if (!f) {
        f = fopen(APP0 "/kbmap.txt", "r");
        from = "the app's kbmap.txt";
    }
    if (f) {
        int lines = kbm_profile_parse(&p, f, err, sizeof(err));
        fclose(f);
        droid_log("kbm: %s: %d lines (joystick %s, aim area %s, %d keys)%s%s", from, lines,
                  p.has_stick ? "yes" : "no", p.has_look ? "yes" : "no", p.n, err[0] ? "; not read: " : "", err);
    } else {
        kbm_profile_default(&p);
        droid_log("kbm: no kbmap.txt: the mouse is a finger, Esc is Back, F12 makes a layout");
    }
    kbm_init(&kbm_st, &p);
}

static void kbm_save(void) {
    char path[300];
    FILE *f = fopen(game_path(path, sizeof(path), "kbmap.txt"), "w");
    if (!f) {
        droid_log("kbm: %s not written", path);
        return;
    }
    kbm_profile_write(&kbm_st.p, f);
    fclose(f);
    droid_log("kbm: saved %s (%d keys)", path, kbm_st.p.n);
}

// the touch slots were let go by someone else (the pad's mapper): ours are up, without events
static void kbm_unity_forget(void) {
    if (kbm_on <= 0) return;
    for (int i = 0; i < KBM_FINGERS; i++) kbm_st.f[i].down = 0;
}

static void kbm_unity_tick(void) {
    if (kbm_on < 0) {
        FILE *off = fopen(APP0 "/kbm_off.txt", "r"); // the way out, if the libraries misbehave on a console
        if (off) {
            fclose(off);
            kbm_on = 0;
            droid_log("kbm: off (kbm_off.txt in the app's folder)");
            return;
        }
        int32_t user = -1;
        sceUserServiceGetInitialUser(&user);
        kbm_load();
        kbm_on = kbm_ps5_open(user);
        droid_log("kbm: USB keyboard and mouse %s", kbm_on ? "on" : "off (no library)");
    }
    if (!kbm_on) return;
    if (droid_game_paused) { // the Quick menu: nothing held for the game
        kbm_release_all(&kbm_st, kbm_finger, NULL);
        return;
    }
    int64_t t = now_ns();
    const kbm_input_sink sink = { kbm_key_in, kbm_move_in, kbm_wheel_in, NULL };
    kbm_ps5_poll(&sink, t);
    kbm_tick(&kbm_st, t, kbm_finger, NULL);
    // the cursor is the mouse's while it's in use (the right stick's again after)
    if (kbm_ps5_mouse_used()) {
        if (kbm_cursor_visible(&kbm_st, t)) {
            droid_cursor_x = kbm_sx(kbm_st.cur_x);
            droid_cursor_y = kbm_sy(kbm_st.cur_y);
            droid_cursor_shown = 1;
            kbm_cursor_owned = 1;
        } else if (kbm_cursor_owned) {
            droid_cursor_shown = 0;
            kbm_cursor_owned = 0;
        }
    }
    // the editor's markers, drawn by the overlays as the pad mapper's are
    if (kbm_st.editing) {
        kbm_marker m[DROID_MARKERS];
        int n = kbm_markers(&kbm_st, m, DROID_MARKERS);
        for (int i = 0; i < n; i++) {
            droid_markers[i].x = m[i].x;
            droid_markers[i].y = m[i].y;
            droid_markers[i].size = m[i].size;
            memcpy(droid_markers[i].rgb, m[i].rgb, sizeof(m[i].rgb));
        }
        droid_marker_count = n;
        droid_kbm_editing = 1;
    } else if (droid_kbm_editing) {
        droid_kbm_editing = 0;
        droid_marker_count = 0;
        if (droid_mapper_on) markers_make(); // the pad mapper's own again
    }
    if (kbm_st.saved) {
        kbm_st.saved = 0;
        kbm_save();
    }
    if (kbm_st.message_serial != kbm_message_seen) {
        kbm_message_seen = kbm_st.message_serial;
        droid_log("kbm: %s", kbm_st.message);
        droid_notify(kbm_st.message);
    }
}
