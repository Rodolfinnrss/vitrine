// kbm_map.h - teclado e mouse como toques na tela, no estilo do BlueStacks.
// Copyright (C) 2026 Rodolfinnrss
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Platform-neutral: the host feeds key and mouse events (USB HID usages, relative motion) and,
// once a frame, kbm_tick() hands back the fingers to put on the game's screen. Positions are
// the game's 1920x1080 points, as Hydroid's touchmap.txt.
//
// What it does, as the BlueStacks "game controls" do:
//   - joystick: WASD drag a finger from the on-screen joystick's centre to its edge
//     (down at the centre first, out on the next frame: floating joysticks anchor where they're touched)
//   - aim mode (toggled, F1 by default): the mouse drags a finger in the camera area; when it
//     reaches the area's edge it is lifted and put back at the centre; mouse buttons are buttons
//   - cursor mode: the mouse moves a cursor, the left button touches there (drags while held),
//     the wheel swipes; a key held (Left Alt) shows the cursor during aim mode
//   - keys: each key held keeps a finger on its spot ("key"), or taps it once ("tap")
//   - editor (F12): move every spot with the mouse, bind a key by pressing it over a spot,
//     Delete removes one, the wheel resizes the joystick or changes the aim's sensitivity
#ifndef KBM_MAP_H
#define KBM_MAP_H

#include <stdint.h>
#include <stdio.h>

// Keys are USB HID keyboard usages (0x04 'A' .. 0xE7 Right GUI); the mouse gets its own codes.
#define KBM_MOUSE_LEFT 0x101
#define KBM_MOUSE_RIGHT 0x102
#define KBM_MOUSE_MIDDLE 0x103
#define KBM_MOUSE_X1 0x104
#define KBM_MOUSE_X2 0x105
#define KBM_WHEEL_UP 0x106
#define KBM_WHEEL_DOWN 0x107
#define KBM_KEY_COUNT 0x108

#define KBM_HID_ESC 0x29
#define KBM_HID_ENTER 0x28
#define KBM_HID_BACKSPACE 0x2a
#define KBM_HID_DELETE 0x4c
#define KBM_HID_F1 0x3a
#define KBM_HID_F12 0x45
#define KBM_HID_LALT 0xe2

#define KBM_SCREEN_W 1920.0f
#define KBM_SCREEN_H 1080.0f

#define KBM_MAX_CONTROLS 24
// fingers: 0 the joystick, 1 the aim, 2 the cursor, 3.. one per control
#define KBM_FINGER_STICK 0
#define KBM_FINGER_LOOK 1
#define KBM_FINGER_CURSOR 2
#define KBM_FINGERS (3 + KBM_MAX_CONTROLS)

#define KBM_TAP_NS 60000000LL // a "tap" control lifts its finger after this long

enum { KBM_KEY = 1, KBM_TAP = 2 };

typedef struct {
    int type; // KBM_KEY: held while the key is; KBM_TAP: one short touch per press
    int key;
    float x, y;
} kbm_control;

typedef struct {
    // the on-screen joystick
    int has_stick;
    float sx, sy, sr;
    int k_up, k_left, k_down, k_right, k_walk;
    float walk; // the reach while k_walk is held (0..1)
    // the camera area (aim mode)
    int has_look;
    float lx, ly, lw, lh; // its centre and size
    float sens;           // screen points per mouse count
    int invert_y;
    // mode keys
    int k_aim, k_cursor, k_edit;
    int aim_at_start;
    float cursor_speed;
    int n;
    kbm_control c[KBM_MAX_CONTROLS];
} kbm_profile;

typedef void (*kbm_finger_fn)(void *ctx, int finger, int down, float x, float y);

typedef struct {
    kbm_profile p;
    kbm_profile before_edit;
    uint8_t held[KBM_KEY_COUNT];
    uint8_t pressed[KBM_KEY_COUNT]; // went down since the last tick (taps, toggles)
    int aim;     // aim mode on
    int editing; // the editor is open
    float cur_x, cur_y;
    float mdx, mdy;       // mouse motion since the last tick
    int wheel;            // wheel clicks since the last tick (+ up)
    int64_t mouse_seen_ns; // last mouse use (the cursor shows for a while after)
    // the fingers as the game has them
    struct { int down; float x, y; } f[KBM_FINGERS];
    int stick_fresh, look_fresh; // put down this tick: move from the next one
    int64_t look_moved_ns;
    int64_t tap_until[KBM_MAX_CONTROLS];
    int tap_armed[KBM_MAX_CONTROLS]; // a tap waits for its key to be let go before the next
    int scroll_phase;                // the wheel's swipe in cursor mode: 0 none, 1 down, 2 moved
    float scroll_dy;
    // the editor
    int drag;             // what the left button drags: -1 nothing, 0.. a control, 100 joystick, 101 aim area
    float drag_dx, drag_dy;
    int dirty;            // the profile changed: save it
    int saved;            // the editor closed with changes (the host writes the file, then clears it)
    char message[128];    // a line for the screen (the host shows it, then clears it)
    int message_serial;
} kbm;

void kbm_profile_default(kbm_profile *p); // no controls: the mouse as a finger, Esc as Back
int kbm_profile_parse(kbm_profile *p, FILE *f, char *err, size_t errn); // lines read; err: the first bad one
int kbm_profile_write(const kbm_profile *p, FILE *f);

void kbm_init(kbm *k, const kbm_profile *p);
// a key or a mouse button (KBM_MOUSE_*) went down / up. 1: the mapping used it; 0: the host may
// send it to the game as a key (Esc as Back...)
int kbm_key(kbm *k, int key, int down, int64_t t_ns);
void kbm_mouse_move(kbm *k, int dx, int dy, int64_t t_ns);
void kbm_wheel(kbm *k, int clicks, int64_t t_ns); // + up
// once a frame: the fingers that changed go through f
void kbm_tick(kbm *k, int64_t t_ns, kbm_finger_fn f, void *ctx);
void kbm_release_all(kbm *k, kbm_finger_fn f, void *ctx);

int kbm_aiming(const kbm *k);                   // aim mode, cursor hidden
int kbm_cursor_visible(const kbm *k, int64_t t_ns);

typedef struct {
    float x, y;
    int size;
    float rgb[3];
} kbm_marker;
int kbm_markers(const kbm *k, kbm_marker *out, int max); // the editor's squares

int kbm_key_from_name(const char *name);       // "W", "SPACE", "MOUSE_LEFT", "0x87": -1 unknown
const char *kbm_key_name(int key, char *buf, size_t n); // the file's name for it
const char *kbm_key_label(int key, char *buf, size_t n); // a name for the screen (Portuguese)

#endif
