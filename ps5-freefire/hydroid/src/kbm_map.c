// kbm_map.c - teclado e mouse como toques na tela, no estilo do BlueStacks (kbm_map.h).
// Copyright (C) 2026 Rodolfinnrss
// SPDX-License-Identifier: GPL-3.0-or-later
#include "kbm_map.h"

#include <ctype.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

// ---- key names ---------------------------------------------------------------------------

typedef struct {
    const char *name; // in kbmap.txt
    int key;
    const char *label; // on screen
} key_name;

static const key_name names[] = {
    { "ENTER", 0x28, "Enter" }, { "ESC", 0x29, "Esc" }, { "BACKSPACE", 0x2a, "Backspace" },
    { "TAB", 0x2b, "Tab" }, { "SPACE", 0x2c, "Espaço" }, { "MINUS", 0x2d, "-" }, { "EQUAL", 0x2e, "=" },
    { "LBRACKET", 0x2f, "[" }, { "RBRACKET", 0x30, "]" }, { "BACKSLASH", 0x31, "\\" },
    { "NONUS_HASH", 0x32, "~" }, { "SEMICOLON", 0x33, "Ç" }, { "APOSTROPHE", 0x34, "'" },
    { "GRAVE", 0x35, "`" }, { "COMMA", 0x36, "," }, { "PERIOD", 0x37, "." }, { "SLASH", 0x38, ";" },
    { "CAPSLOCK", 0x39, "Caps Lock" }, { "PRINTSCREEN", 0x46, "Print Screen" },
    { "SCROLLLOCK", 0x47, "Scroll Lock" }, { "PAUSE", 0x48, "Pause" }, { "INSERT", 0x49, "Insert" },
    { "HOME", 0x4a, "Home" }, { "PAGEUP", 0x4b, "Page Up" }, { "DELETE", 0x4c, "Delete" },
    { "END", 0x4d, "End" }, { "PAGEDOWN", 0x4e, "Page Down" }, { "RIGHT", 0x4f, "Seta direita" },
    { "LEFT", 0x50, "Seta esquerda" }, { "DOWN", 0x51, "Seta para baixo" }, { "UP", 0x52, "Seta para cima" },
    { "KP_SLASH", 0x54, "/ (teclado numérico)" }, { "KP_STAR", 0x55, "* (teclado numérico)" },
    { "KP_MINUS", 0x56, "- (teclado numérico)" }, { "KP_PLUS", 0x57, "+ (teclado numérico)" },
    { "KP_ENTER", 0x58, "Enter (teclado numérico)" }, { "KP_PERIOD", 0x63, ". (teclado numérico)" },
    { "INTL_SLASH", 0x87, "/ ?" },
    { "LCTRL", 0xe0, "Ctrl esquerdo" }, { "LSHIFT", 0xe1, "Shift esquerdo" }, { "LALT", 0xe2, "Alt esquerdo" },
    { "LGUI", 0xe3, "Windows esquerdo" }, { "RCTRL", 0xe4, "Ctrl direito" }, { "RSHIFT", 0xe5, "Shift direito" },
    { "RALT", 0xe6, "AltGr" }, { "RGUI", 0xe7, "Windows direito" },
    { "MOUSE_LEFT", KBM_MOUSE_LEFT, "Clique esquerdo" }, { "MOUSE_RIGHT", KBM_MOUSE_RIGHT, "Clique direito" },
    { "MOUSE_MIDDLE", KBM_MOUSE_MIDDLE, "Clique do meio" }, { "MOUSE_X1", KBM_MOUSE_X1, "Botão lateral 1" },
    { "MOUSE_X2", KBM_MOUSE_X2, "Botão lateral 2" }, { "WHEEL_UP", KBM_WHEEL_UP, "Roda para cima" },
    { "WHEEL_DOWN", KBM_WHEEL_DOWN, "Roda para baixo" },
};
#define NAMES ((int)(sizeof(names) / sizeof(names[0])))

static int ieq(const char *a, const char *b) {
    for (; *a && *b; a++, b++)
        if (toupper((unsigned char)*a) != toupper((unsigned char)*b)) return 0;
    return *a == *b;
}

int kbm_key_from_name(const char *s) {
    if (!s || !*s) return -1;
    if (s[1] == 0) {
        int c = toupper((unsigned char)s[0]);
        if (c >= 'A' && c <= 'Z') return 0x04 + (c - 'A');
        if (c >= '1' && c <= '9') return 0x1e + (c - '1');
        if (c == '0') return 0x27;
    }
    if ((s[0] == 'F' || s[0] == 'f') && isdigit((unsigned char)s[1])) {
        char *end;
        long n = strtol(s + 1, &end, 10);
        if (!*end && n >= 1 && n <= 12) return KBM_HID_F1 + (int)(n - 1);
        if (!*end && n >= 13 && n <= 24) return 0x68 + (int)(n - 13);
    }
    if (!strncmp(s, "KP", 2) && isdigit((unsigned char)s[2]) && !s[3]) // KP0..KP9
        return s[2] == '0' ? 0x62 : 0x59 + (s[2] - '1');
    if (s[0] == '0' && (s[1] == 'x' || s[1] == 'X')) { // a raw usage
        char *end;
        long v = strtol(s, &end, 16);
        if (!*end && v > 0 && v < KBM_KEY_COUNT) return (int)v;
        return -1;
    }
    for (int i = 0; i < NAMES; i++)
        if (ieq(s, names[i].name)) return names[i].key;
    return -1;
}

const char *kbm_key_name(int key, char *buf, size_t n) {
    if (key >= 0x04 && key <= 0x1d) snprintf(buf, n, "%c", 'A' + (key - 0x04));
    else if (key >= 0x1e && key <= 0x26) snprintf(buf, n, "%c", '1' + (key - 0x1e));
    else if (key == 0x27) snprintf(buf, n, "0");
    else if (key >= KBM_HID_F1 && key <= KBM_HID_F12) snprintf(buf, n, "F%d", key - KBM_HID_F1 + 1);
    else if (key >= 0x68 && key <= 0x73) snprintf(buf, n, "F%d", key - 0x68 + 13);
    else if (key >= 0x59 && key <= 0x61) snprintf(buf, n, "KP%d", key - 0x59 + 1);
    else if (key == 0x62) snprintf(buf, n, "KP0");
    else {
        for (int i = 0; i < NAMES; i++)
            if (names[i].key == key) {
                snprintf(buf, n, "%s", names[i].name);
                return buf;
            }
        snprintf(buf, n, "0x%02x", key);
    }
    return buf;
}

const char *kbm_key_label(int key, char *buf, size_t n) {
    for (int i = 0; i < NAMES; i++)
        if (names[i].key == key) {
            snprintf(buf, n, "%s", names[i].label);
            return buf;
        }
    if (key >= 0x59 && key <= 0x62) {
        char b[16];
        snprintf(buf, n, "%s (teclado numérico)", kbm_key_name(key, b, sizeof(b)) + 2);
        return buf;
    }
    return kbm_key_name(key, buf, n);
}

// ---- profiles ------------------------------------------------------------------------------

void kbm_profile_default(kbm_profile *p) {
    memset(p, 0, sizeof(*p));
    p->k_up = 0x1a;    // W
    p->k_left = 0x04;  // A
    p->k_down = 0x16;  // S
    p->k_right = 0x07; // D
    p->k_walk = 0xe0;  // Left Ctrl
    p->walk = 0.5f;
    p->sens = 1.0f;
    p->k_aim = KBM_HID_F1;
    p->k_cursor = KBM_HID_LALT;
    p->k_edit = KBM_HID_F12;
    p->cursor_speed = 1.0f;
}

static int is_stick_key(const kbm_profile *p, int key) {
    return p->has_stick && key > 0 &&
           (key == p->k_up || key == p->k_left || key == p->k_down || key == p->k_right || key == p->k_walk);
}

static int find_control(const kbm_profile *p, int key) {
    for (int i = 0; i < p->n; i++)
        if (p->c[i].key == key) return i;
    return -1;
}

static float clampf(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }

#define MAXTOK 16
static int tokens(char *line, char **tok) {
    int n = 0;
    for (char *s = strtok(line, " \t\r\n"); s && n < MAXTOK; s = strtok(NULL, " \t\r\n")) {
        if (*s == '#') break;
        tok[n++] = s;
    }
    return n;
}

static int num(const char *s, float *out) {
    char *end;
    double v = strtod(s, &end);
    if (end == s || *end) return 0;
    *out = (float)v;
    return 1;
}

static int parse_line(kbm_profile *p, char **t, int n) {
    float a, b, c, d;
    if (ieq(t[0], "joystick")) {
        if (n < 4 || !num(t[1], &a) || !num(t[2], &b) || !num(t[3], &c) || c <= 0) return 0;
        p->has_stick = 1, p->sx = a, p->sy = b, p->sr = c;
        for (int i = 4; i < n;) {
            if (ieq(t[i], "keys")) {
                if (i + 4 >= n) return 0; // four names after it: up, left, down, right
                int k[4];
                for (int j = 0; j < 4; j++)
                    if ((k[j] = kbm_key_from_name(t[i + 1 + j])) < 0) return 0;
                p->k_up = k[0], p->k_left = k[1], p->k_down = k[2], p->k_right = k[3];
                i += 5;
            } else if (ieq(t[i], "walk") && i + 2 < n) {
                int k = kbm_key_from_name(t[i + 1]);
                if (k < 0 || !num(t[i + 2], &a) || a <= 0 || a > 1) return 0;
                p->k_walk = k, p->walk = a;
                i += 3;
            } else {
                return 0;
            }
        }
        return 1;
    }
    if (ieq(t[0], "look")) {
        if (n < 5 || !num(t[1], &a) || !num(t[2], &b) || !num(t[3], &c) || !num(t[4], &d) || c < 40 || d < 40) return 0;
        p->has_look = 1, p->lx = a, p->ly = b, p->lw = c, p->lh = d;
        for (int i = 5; i < n;) {
            if (ieq(t[i], "sens") && i + 1 < n && num(t[i + 1], &a) && a > 0) p->sens = a, i += 2;
            else if (ieq(t[i], "invert")) p->invert_y = 1, i++;
            else return 0;
        }
        return 1;
    }
    if (ieq(t[0], "aim") || ieq(t[0], "cursor") || ieq(t[0], "edit")) {
        if (n != 2) return 0;
        int k = ieq(t[1], "none") ? 0 : kbm_key_from_name(t[1]);
        if (k < 0) return 0;
        if (ieq(t[0], "aim")) p->k_aim = k;
        else if (ieq(t[0], "cursor")) p->k_cursor = k;
        else p->k_edit = k;
        return 1;
    }
    if (ieq(t[0], "start")) {
        if (n != 2) return 0;
        if (ieq(t[1], "aim")) p->aim_at_start = 1;
        else if (ieq(t[1], "cursor")) p->aim_at_start = 0;
        else return 0;
        return 1;
    }
    if (ieq(t[0], "cursorspeed")) {
        if (n != 2 || !num(t[1], &a) || a <= 0) return 0;
        p->cursor_speed = a;
        return 1;
    }
    if (ieq(t[0], "key") || ieq(t[0], "tap")) {
        if (n != 4 || !num(t[2], &a) || !num(t[3], &b)) return 0;
        int k = kbm_key_from_name(t[1]);
        if (k < 0 || p->n >= KBM_MAX_CONTROLS) return 0;
        kbm_control *ct = &p->c[p->n++];
        ct->type = ieq(t[0], "tap") ? KBM_TAP : KBM_KEY;
        ct->key = k;
        ct->x = clampf(a, 0, KBM_SCREEN_W - 1);
        ct->y = clampf(b, 0, KBM_SCREEN_H - 1);
        return 1;
    }
    return 0;
}

int kbm_profile_parse(kbm_profile *p, FILE *f, char *err, size_t errn) {
    kbm_profile_default(p);
    if (err && errn) err[0] = 0;
    char line[256];
    int lines = 0, at = 0;
    while (fgets(line, sizeof(line), f)) {
        at++;
        char copy[256];
        snprintf(copy, sizeof(copy), "%s", line);
        char *t[MAXTOK];
        int n = tokens(line, t);
        if (!n) continue;
        if (parse_line(p, t, n)) lines++;
        else if (err && errn && !err[0]) {
            copy[strcspn(copy, "\r\n")] = 0;
            snprintf(err, errn, "linha %d: %s", at, copy);
        }
    }
    return lines;
}

int kbm_profile_write(const kbm_profile *p, FILE *f) {
    char a[24], b[24], c[24], d[24], e[24];
    fprintf(f, "# Hydroid: teclado e mouse (posições em pontos de 1920x1080). F12 no jogo abre o editor.\n");
    if (p->has_stick)
        fprintf(f, "joystick %.0f %.0f %.0f keys %s %s %s %s walk %s %.2f\n", p->sx, p->sy, p->sr,
                kbm_key_name(p->k_up, a, sizeof(a)), kbm_key_name(p->k_left, b, sizeof(b)),
                kbm_key_name(p->k_down, c, sizeof(c)), kbm_key_name(p->k_right, d, sizeof(d)),
                kbm_key_name(p->k_walk, e, sizeof(e)), p->walk);
    if (p->has_look)
        fprintf(f, "look %.0f %.0f %.0f %.0f sens %.2f%s\n", p->lx, p->ly, p->lw, p->lh, p->sens,
                p->invert_y ? " invert" : "");
    fprintf(f, "aim %s\n", p->k_aim ? kbm_key_name(p->k_aim, a, sizeof(a)) : "none");
    fprintf(f, "cursor %s\n", p->k_cursor ? kbm_key_name(p->k_cursor, a, sizeof(a)) : "none");
    fprintf(f, "edit %s\n", p->k_edit ? kbm_key_name(p->k_edit, a, sizeof(a)) : "none");
    fprintf(f, "start %s\n", p->aim_at_start ? "aim" : "cursor");
    fprintf(f, "cursorspeed %.2f\n", p->cursor_speed);
    for (int i = 0; i < p->n; i++)
        fprintf(f, "%s %s %.0f %.0f\n", p->c[i].type == KBM_TAP ? "tap" : "key",
                kbm_key_name(p->c[i].key, a, sizeof(a)), p->c[i].x, p->c[i].y);
    return ferror(f) ? -1 : 0;
}

// ---- state -----------------------------------------------------------------------------------

void kbm_init(kbm *k, const kbm_profile *p) {
    memset(k, 0, sizeof(*k));
    if (p) k->p = *p;
    else kbm_profile_default(&k->p);
    k->aim = k->p.aim_at_start && k->p.has_look;
    k->cur_x = KBM_SCREEN_W / 2;
    k->cur_y = KBM_SCREEN_H / 2;
    k->drag = -1;
}

static void say(kbm *k, const char *fmt, const char *a, const char *b) {
    snprintf(k->message, sizeof(k->message), fmt, a ? a : "", b ? b : "");
    k->message_serial++;
}

int kbm_aiming(const kbm *k) {
    return k->aim && k->p.has_look && !k->editing && !(k->p.k_cursor && k->held[k->p.k_cursor]);
}

int kbm_cursor_visible(const kbm *k, int64_t t) {
    if (k->editing) return 1;
    if (kbm_aiming(k)) return 0;
    if (k->aim && k->p.has_look) return 1; // aim mode, the cursor key held
    return k->mouse_seen_ns && t - k->mouse_seen_ns < 3000000000LL;
}

// what is under the editor's cursor: a control, 100 the joystick, 101 the aim area, -1 nothing
static int hover(const kbm *k) {
    float best = 45 * 45;
    int at = -1;
    for (int i = 0; i < k->p.n; i++) {
        float dx = k->p.c[i].x - k->cur_x, dy = k->p.c[i].y - k->cur_y;
        if (dx * dx + dy * dy < best) best = dx * dx + dy * dy, at = i;
    }
    if (k->p.has_stick) {
        float dx = k->p.sx - k->cur_x, dy = k->p.sy - k->cur_y;
        if (dx * dx + dy * dy < best) best = dx * dx + dy * dy, at = 100;
    }
    if (k->p.has_look) {
        float dx = k->p.lx - k->cur_x, dy = k->p.ly - k->cur_y;
        if (dx * dx + dy * dy < best) at = 101;
    }
    return at;
}

static void remove_control(kbm_profile *p, int i) {
    for (int j = i; j + 1 < p->n; j++) p->c[j] = p->c[j + 1];
    p->n--;
}

static void editor_key(kbm *k, int key) {
    kbm_profile *p = &k->p;
    char a[48], pos[32];
    snprintf(pos, sizeof(pos), "%.0f, %.0f", k->cur_x, k->cur_y);
    if (key == KBM_HID_ESC) { // close without saving
        *p = k->before_edit;
        k->editing = 0;
        k->dirty = 0;
        k->drag = -1;
        say(k, "Editor fechado sem salvar", NULL, NULL);
        return;
    }
    if (key == KBM_MOUSE_LEFT) { // drag what is under the cursor
        int h = hover(k);
        k->drag = h;
        if (h >= 0 && h < 100) k->drag_dx = p->c[h].x - k->cur_x, k->drag_dy = p->c[h].y - k->cur_y;
        else if (h == 100) k->drag_dx = p->sx - k->cur_x, k->drag_dy = p->sy - k->cur_y;
        else if (h == 101) k->drag_dx = p->lx - k->cur_x, k->drag_dy = p->ly - k->cur_y;
        return;
    }
    if (key == KBM_HID_DELETE || key == KBM_HID_BACKSPACE) {
        int h = hover(k);
        if (h >= 0 && h < 100) {
            say(k, "Removido: %s", kbm_key_label(p->c[h].key, a, sizeof(a)), NULL);
            remove_control(p, h);
            k->dirty = 1;
        } else if (h == 100) {
            p->has_stick = 0;
            k->dirty = 1;
            say(k, "Joystick removido", NULL, NULL);
        } else if (h == 101) {
            p->has_look = 0;
            k->aim = 0;
            k->dirty = 1;
            say(k, "Área de mira removida", NULL, NULL);
        }
        return;
    }
    if (key == p->k_aim) { // the aim area's centre here (made if there was none)
        if (!p->has_look) p->has_look = 1, p->lw = 900, p->lh = 700, p->sens = p->sens > 0 ? p->sens : 1;
        p->lx = k->cur_x, p->ly = k->cur_y;
        k->dirty = 1;
        say(k, "Área de mira em %s", pos, NULL);
        return;
    }
    if (key == p->k_cursor) return;
    if (is_stick_key(p, key) || (!p->has_stick && (key == p->k_up || key == p->k_left || key == p->k_down ||
                                                    key == p->k_right))) {
        if (!p->has_stick) p->has_stick = 1, p->sr = 130;
        p->sx = k->cur_x, p->sy = k->cur_y;
        k->dirty = 1;
        say(k, "Joystick em %s", pos, NULL);
        return;
    }
    int h = hover(k);
    if (h >= 0 && h < 100) { // the spot under the cursor gets this key
        for (int j = p->n - 1; j >= 0; j--)
            if (j != h && p->c[j].key == key) {
                remove_control(p, j);
                if (j < h) h--;
            }
        p->c[h].key = key;
        k->dirty = 1;
        say(k, "%s neste botão", kbm_key_label(key, a, sizeof(a)), NULL);
        return;
    }
    int at = find_control(p, key);
    if (at < 0) {
        if (p->n >= KBM_MAX_CONTROLS) {
            say(k, "Limite de %s botões", "24", NULL);
            return;
        }
        at = p->n++;
        p->c[at].type = KBM_KEY;
        p->c[at].key = key;
    }
    p->c[at].x = k->cur_x;
    p->c[at].y = k->cur_y;
    k->dirty = 1;
    say(k, "%s em %s", kbm_key_label(key, a, sizeof(a)), pos);
}

static void editor_toggle(kbm *k) {
    if (!k->editing) {
        k->editing = 1;
        k->before_edit = k->p;
        k->dirty = 0;
        k->drag = -1;
        say(k, "Editor: arraste com o mouse, aperte uma tecla sobre um ponto, Delete apaga, F12 salva", NULL, NULL);
    } else {
        k->editing = 0;
        k->drag = -1;
        if (k->dirty) {
            k->saved = 1;
            say(k, "Teclas salvas", NULL, NULL);
        } else {
            say(k, "Editor fechado", NULL, NULL);
        }
        k->dirty = 0;
    }
}

int kbm_key(kbm *k, int key, int down, int64_t t) {
    (void)t;
    if (key <= 0 || key >= KBM_KEY_COUNT) return 0;
    int was = k->held[key];
    k->held[key] = (uint8_t)(down != 0);
    if (key >= KBM_MOUSE_LEFT) k->mouse_seen_ns = t;
    if (down && was) return k->editing || is_stick_key(&k->p, key) || find_control(&k->p, key) >= 0 ||
                            key >= KBM_MOUSE_LEFT || key == k->p.k_cursor; // a repeat
    if (down) k->pressed[key] = 1;
    kbm_profile *p = &k->p;
    if (p->k_edit && key == p->k_edit) {
        if (down) editor_toggle(k);
        return 1;
    }
    if (k->editing) {
        if (down) editor_key(k, key);
        else if (key == KBM_MOUSE_LEFT) {
            if (k->drag >= 0) k->dirty = 1;
            k->drag = -1;
        }
        return 1;
    }
    if (p->k_aim && key == p->k_aim) {
        if (down && p->has_look) {
            k->aim = !k->aim;
            static const char *once[2] = { "Modo cursor", "Modo mira: o mouse mira, Alt mostra o cursor" };
            say(k, "%s", once[k->aim], NULL);
        }
        return p->has_look;
    }
    if (p->k_cursor && key == p->k_cursor) return k->aim && p->has_look;
    if (key >= KBM_MOUSE_LEFT) return 1;
    return is_stick_key(p, key) || find_control(p, key) >= 0;
}

void kbm_mouse_move(kbm *k, int dx, int dy, int64_t t) {
    k->mdx += (float)dx;
    k->mdy += (float)dy;
    if (dx || dy) k->mouse_seen_ns = t;
}

void kbm_wheel(kbm *k, int clicks, int64_t t) {
    if (!clicks) return;
    k->wheel += clicks;
    k->mouse_seen_ns = t;
    if (k->editing) { // the joystick's reach, the aim's sensitivity
        int h = hover(k);
        char v[32];
        if (h == 100) {
            k->p.sr = clampf(k->p.sr + 10 * clicks, 30, 400);
            snprintf(v, sizeof(v), "%.0f", k->p.sr);
            say(k, "Alcance do joystick: %s", v, NULL);
            k->dirty = 1;
        } else if (h == 101) {
            k->p.sens = clampf(k->p.sens + 0.1f * clicks, 0.1f, 5.0f);
            snprintf(v, sizeof(v), "%.1f", k->p.sens);
            say(k, "Sensibilidade da mira: %s", v, NULL);
            k->dirty = 1;
        }
        k->wheel = 0;
        return;
    }
    int key = clicks > 0 ? KBM_WHEEL_UP : KBM_WHEEL_DOWN;
    if (kbm_aiming(k) && find_control(&k->p, key) >= 0) {
        k->pressed[key] = 1; // a tap on its spot (no swipe)
        k->wheel = 0;
    }
}

// ---- fingers ------------------------------------------------------------------------------

static void finger(kbm *k, int id, int down, float x, float y, kbm_finger_fn f, void *ctx) {
    if (!down) {
        if (!k->f[id].down) return;
        k->f[id].down = 0;
        f(ctx, id, 0, k->f[id].x, k->f[id].y);
        return;
    }
    x = clampf(x, 0, KBM_SCREEN_W - 1);
    y = clampf(y, 0, KBM_SCREEN_H - 1);
    if (k->f[id].down && k->f[id].x == x && k->f[id].y == y) return;
    k->f[id].down = 1;
    k->f[id].x = x;
    k->f[id].y = y;
    f(ctx, id, 1, x, y);
}

// held now, or pressed since the last tick (a click shorter than a frame is still one frame's touch)
static int down(const kbm *k, int key) { return key > 0 && key < KBM_KEY_COUNT && (k->held[key] || k->pressed[key]); }

static void tick_stick(kbm *k, kbm_finger_fn f, void *ctx) {
    const kbm_profile *p = &k->p;
    float dx = 0, dy = 0;
    if (p->has_stick && !k->editing) {
        // (a key let go in the same frame it went down still counts for this one: down())
        dx = (float)(down(k, p->k_right) - down(k, p->k_left));
        dy = (float)(down(k, p->k_down) - down(k, p->k_up));
    }
    if (dx == 0 && dy == 0) {
        finger(k, KBM_FINGER_STICK, 0, 0, 0, f, ctx);
        k->stick_fresh = 0;
        return;
    }
    if (!k->f[KBM_FINGER_STICK].down) { // down at the centre now, out to the edge next frame
        finger(k, KBM_FINGER_STICK, 1, p->sx, p->sy, f, ctx);
        k->stick_fresh = 1;
        return;
    }
    k->stick_fresh = 0;
    float m = sqrtf(dx * dx + dy * dy);
    float reach = p->sr * (p->k_walk && k->held[p->k_walk] ? p->walk : 1.0f);
    finger(k, KBM_FINGER_STICK, 1, p->sx + dx / m * reach, p->sy + dy / m * reach, f, ctx);
}

static void tick_look(kbm *k, int aiming, int64_t t, kbm_finger_fn f, void *ctx) {
    const kbm_profile *p = &k->p;
    if (!aiming) {
        finger(k, KBM_FINGER_LOOK, 0, 0, 0, f, ctx);
        k->look_fresh = 0;
        return; // (the motion is the cursor's)
    }
    float mx = k->mdx * p->sens, my = k->mdy * p->sens * (p->invert_y ? -1 : 1);
    if (k->mdx != 0 || k->mdy != 0) k->look_moved_ns = t;
    if (!k->f[KBM_FINGER_LOOK].down) { // back at the centre; the motion waits for the next frame
        finger(k, KBM_FINGER_LOOK, 1, p->lx, p->ly, f, ctx);
        k->look_fresh = 1;
        return;
    }
    k->look_fresh = 0;
    k->mdx = k->mdy = 0;
    float x0 = p->lx - p->lw / 2, x1 = p->lx + p->lw / 2, y0 = p->ly - p->lh / 2, y1 = p->ly + p->lh / 2;
    float nx = k->f[KBM_FINGER_LOOK].x + mx, ny = k->f[KBM_FINGER_LOOK].y + my;
    float cx = clampf(nx, x0, x1), cy = clampf(ny, y0, y1);
    if (cx != nx || cy != ny) { // the edge: as far as it goes, lifted, the rest after the recentre
        finger(k, KBM_FINGER_LOOK, 1, cx, cy, f, ctx);
        finger(k, KBM_FINGER_LOOK, 0, 0, 0, f, ctx);
        float rest = p->sens > 0 ? 1.0f / p->sens : 1.0f;
        k->mdx = (nx - cx) * rest;
        k->mdy = (ny - cy) * rest * (p->invert_y ? -1 : 1);
        return;
    }
    finger(k, KBM_FINGER_LOOK, 1, nx, ny, f, ctx);
    // still a while and far from the centre: back to the centre, for room in every direction
    if (t - k->look_moved_ns > 250000000LL &&
        (fabsf(nx - p->lx) > p->lw * 0.125f || fabsf(ny - p->ly) > p->lh * 0.125f))
        finger(k, KBM_FINGER_LOOK, 0, 0, 0, f, ctx);
}

static void tick_cursor(kbm *k, int aiming, kbm_finger_fn f, void *ctx) {
    const kbm_profile *p = &k->p;
    if (!aiming) {
        k->cur_x = clampf(k->cur_x + k->mdx * p->cursor_speed, 0, KBM_SCREEN_W - 1);
        k->cur_y = clampf(k->cur_y + k->mdy * p->cursor_speed, 0, KBM_SCREEN_H - 1);
        k->mdx = k->mdy = 0;
    }
    if (k->editing) {
        if (k->drag >= 0 && k->drag < 100 && k->drag < k->p.n) {
            k->p.c[k->drag].x = clampf(k->cur_x + k->drag_dx, 0, KBM_SCREEN_W - 1);
            k->p.c[k->drag].y = clampf(k->cur_y + k->drag_dy, 0, KBM_SCREEN_H - 1);
        } else if (k->drag == 100) {
            k->p.sx = k->cur_x + k->drag_dx, k->p.sy = k->cur_y + k->drag_dy;
        } else if (k->drag == 101) {
            k->p.lx = k->cur_x + k->drag_dx, k->p.ly = k->cur_y + k->drag_dy;
        }
    }
    if (aiming || k->editing) {
        finger(k, KBM_FINGER_CURSOR, 0, 0, 0, f, ctx);
        k->scroll_phase = 0;
        k->wheel = 0;
        return;
    }
    if (down(k, KBM_MOUSE_LEFT)) { // a touch at the cursor, a drag while held (a quick click: one frame)
        k->scroll_phase = 0;
        k->wheel = 0;
        finger(k, KBM_FINGER_CURSOR, 1, k->cur_x, k->cur_y, f, ctx);
        return;
    }
    // the wheel: a short swipe at the cursor (up: the finger goes down the screen, as a list is pulled)
    if (k->scroll_phase == 0 && k->wheel != 0) {
        if (k->f[KBM_FINGER_CURSOR].down) finger(k, KBM_FINGER_CURSOR, 0, 0, 0, f, ctx);
        k->scroll_dy = clampf((float)k->wheel * 120.0f, -360, 360);
        k->wheel = 0;
        k->scroll_phase = 1;
        finger(k, KBM_FINGER_CURSOR, 1, k->cur_x, k->cur_y, f, ctx);
        return;
    }
    if (k->scroll_phase == 1 || k->scroll_phase == 2) {
        float y = k->cur_y + k->scroll_dy * (k->scroll_phase == 1 ? 0.5f : 1.0f);
        finger(k, KBM_FINGER_CURSOR, 1, k->cur_x, y, f, ctx);
        k->scroll_phase++;
        return;
    }
    if (k->scroll_phase == 3) k->scroll_phase = 0;
    finger(k, KBM_FINGER_CURSOR, 0, 0, 0, f, ctx);
}

static void tick_controls(kbm *k, int aiming, int64_t t, kbm_finger_fn f, void *ctx) {
    const kbm_profile *p = &k->p;
    for (int i = 0; i < KBM_MAX_CONTROLS; i++) {
        int id = 3 + i;
        if (i >= p->n || k->editing) {
            finger(k, id, 0, 0, 0, f, ctx);
            k->tap_until[i] = 0;
            k->tap_armed[i] = 0;
            continue;
        }
        const kbm_control *c = &p->c[i];
        int mouse = c->key >= KBM_MOUSE_LEFT;
        int usable = !mouse || aiming || c->key != KBM_MOUSE_LEFT; // left click: the cursor's outside aim mode
        if (mouse && !aiming && c->key >= KBM_WHEEL_UP) usable = 0; // the wheel scrolls outside it
        int wheel = c->key == KBM_WHEEL_UP || c->key == KBM_WHEEL_DOWN;
        if (c->type == KBM_KEY && !wheel) {
            finger(k, id, usable && down(k, c->key), c->x, c->y, f, ctx);
            continue;
        }
        // a tap: one short touch for each press
        if (k->f[id].down) {
            if (t >= k->tap_until[i]) finger(k, id, 0, 0, 0, f, ctx);
        } else if (usable && k->pressed[c->key] && !k->tap_armed[i]) {
            finger(k, id, 1, c->x, c->y, f, ctx);
            k->tap_until[i] = t + KBM_TAP_NS;
            k->tap_armed[i] = !wheel;
        }
        if (k->tap_armed[i] && !k->held[c->key]) k->tap_armed[i] = 0;
    }
}

void kbm_tick(kbm *k, int64_t t, kbm_finger_fn f, void *ctx) {
    int aiming = kbm_aiming(k);
    tick_look(k, aiming, t, f, ctx);
    tick_cursor(k, aiming, f, ctx);
    tick_stick(k, f, ctx);
    tick_controls(k, aiming, t, f, ctx);
    memset(k->pressed, 0, sizeof(k->pressed));
    if (aiming) k->wheel = 0;
}

void kbm_release_all(kbm *k, kbm_finger_fn f, void *ctx) {
    for (int i = 0; i < KBM_FINGERS; i++) finger(k, i, 0, 0, 0, f, ctx);
    memset(k->held, 0, sizeof(k->held));
    memset(k->pressed, 0, sizeof(k->pressed));
    k->stick_fresh = k->look_fresh = 0;
    k->scroll_phase = 0;
    k->wheel = 0;
    k->mdx = k->mdy = 0;
}

int kbm_markers(const kbm *k, kbm_marker *out, int max) {
    int n = 0;
    if (!k->editing) return 0;
    const kbm_profile *p = &k->p;
    for (int i = 0; i < p->n && n < max; i++) {
        kbm_marker *m = &out[n++];
        m->x = p->c[i].x, m->y = p->c[i].y, m->size = 36;
        if (p->c[i].key >= KBM_MOUSE_LEFT) m->rgb[0] = 1.0f, m->rgb[1] = 0.4f, m->rgb[2] = 0.85f; // mouse: pink
        else if (p->c[i].type == KBM_TAP) m->rgb[0] = 1.0f, m->rgb[1] = 0.85f, m->rgb[2] = 0.2f; // tap: yellow
        else m->rgb[0] = 0.25f, m->rgb[1] = 0.8f, m->rgb[2] = 1.0f;                               // key: blue
    }
    if (p->has_stick && n + 5 <= max) { // centre and reach, orange
        static const float dx[5] = { 0, 1, -1, 0, 0 }, dy[5] = { 0, 0, 0, 1, -1 };
        for (int j = 0; j < 5; j++) {
            kbm_marker *m = &out[n++];
            m->x = p->sx + dx[j] * p->sr, m->y = p->sy + dy[j] * p->sr, m->size = j ? 16 : 44;
            m->rgb[0] = 1.0f, m->rgb[1] = 0.55f, m->rgb[2] = 0.1f;
        }
    }
    if (p->has_look && n + 5 <= max) { // centre and corners, green
        static const float cx[5] = { 0, -0.5f, 0.5f, -0.5f, 0.5f }, cy[5] = { 0, -0.5f, -0.5f, 0.5f, 0.5f };
        for (int j = 0; j < 5; j++) {
            kbm_marker *m = &out[n++];
            m->x = p->lx + cx[j] * p->lw, m->y = p->ly + cy[j] * p->lh, m->size = j ? 16 : 44;
            m->rgb[0] = 0.2f, m->rgb[1] = 0.9f, m->rgb[2] = 0.4f;
        }
    }
    return n;
}
