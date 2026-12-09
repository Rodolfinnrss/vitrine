// Testes do mapeador de teclado e mouse (kbm_map.c), sem PS5: teclas e mouse simulados,
// os dedos que ele põe na tela conferidos um a um.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "kbm_map.h"

static int failures, checks;
#define CHECK(c)                                                                 \
    do {                                                                         \
        checks++;                                                                \
        if (!(c)) {                                                              \
            failures++;                                                          \
            fprintf(stderr, "%s:%d: falhou: %s\n", __FILE__, __LINE__, #c);      \
        }                                                                        \
    } while (0)

typedef struct { int finger, down; float x, y; } ev;
static ev evs[256];
static int nev;
static void rec(void *ctx, int finger, int down, float x, float y) {
    (void)ctx;
    if (nev < 256) evs[nev++] = (ev){ finger, down, x, y };
}
static int64_t now = 1000000000LL;
static void tick(kbm *k) {
    nev = 0;
    now += 16000000LL;
    kbm_tick(k, now, rec, NULL);
}
static int near(float a, float b) { return fabsf(a - b) < 0.6f; }
static const ev *find(int finger) {
    for (int i = nev - 1; i >= 0; i--)
        if (evs[i].finger == finger) return &evs[i];
    return NULL;
}

#define K_W 0x1a
#define K_A 0x04
#define K_S 0x16
#define K_D 0x07
#define K_Q 0x14
#define K_C 0x06
#define K_P 0x13
#define K_SPACE 0x2c
#define K_LCTRL 0xe0

static const char *PROFILE =
    "# comentário\n"
    "joystick 300 800 100 keys W A S D walk LCTRL 0.5\n"
    "look 1300 450 800 600 sens 2\n"
    "aim F1\n"
    "cursor LALT\n"
    "edit F12\n"
    "cursorspeed 1.5\n"
    "key MOUSE_LEFT 1640 690   # tiro\n"
    "key SPACE 1780 820\n"
    "tap C 1620 960\n"
    "tap WHEEL_UP 1500 300\n"
    "isto não existe\n";

static void load(kbm *k) {
    kbm_profile p;
    char err[128];
    FILE *f = fmemopen((void *)PROFILE, strlen(PROFILE), "r");
    int n = kbm_profile_parse(&p, f, err, sizeof(err));
    fclose(f);
    CHECK(n == 10);
    CHECK(strstr(err, "linha 12") != NULL);
    kbm_init(k, &p);
}

static void test_names(void) {
    char b[32];
    CHECK(kbm_key_from_name("w") == K_W);
    CHECK(kbm_key_from_name("SPACE") == K_SPACE);
    CHECK(kbm_key_from_name("space") == K_SPACE);
    CHECK(kbm_key_from_name("F1") == 0x3a);
    CHECK(kbm_key_from_name("F12") == 0x45);
    CHECK(kbm_key_from_name("0") == 0x27);
    CHECK(kbm_key_from_name("1") == 0x1e);
    CHECK(kbm_key_from_name("KP0") == 0x62);
    CHECK(kbm_key_from_name("KP1") == 0x59);
    CHECK(kbm_key_from_name("0x87") == 0x87);
    CHECK(kbm_key_from_name("MOUSE_RIGHT") == KBM_MOUSE_RIGHT);
    CHECK(kbm_key_from_name("nada") == -1);
    CHECK(kbm_key_from_name("0xzz") == -1);
    for (int key = 1; key < KBM_KEY_COUNT; key++) { // every name reads back as its key
        kbm_key_name(key, b, sizeof(b));
        if (kbm_key_from_name(b) != key) {
            fprintf(stderr, "nome %s não volta para 0x%x\n", b, key);
            failures++;
        }
    }
    checks++;
    CHECK(!strcmp(kbm_key_label(K_SPACE, b, sizeof(b)), "Espaço"));
    CHECK(!strcmp(kbm_key_label(KBM_MOUSE_LEFT, b, sizeof(b)), "Clique esquerdo"));
}

static void test_round_trip(void) {
    kbm k;
    load(&k);
    char buf[2048];
    FILE *f = fmemopen(buf, sizeof(buf), "w");
    CHECK(kbm_profile_write(&k.p, f) == 0);
    fclose(f);
    kbm_profile q;
    f = fmemopen(buf, strlen(buf), "r");
    char err[128];
    kbm_profile_parse(&q, f, err, sizeof(err));
    fclose(f);
    CHECK(err[0] == 0);
    CHECK(q.has_stick && near(q.sx, 300) && near(q.sy, 800) && near(q.sr, 100));
    CHECK(q.k_up == K_W && q.k_left == K_A && q.k_down == K_S && q.k_right == K_D && q.k_walk == K_LCTRL);
    CHECK(near(q.walk, 0.5f));
    CHECK(q.has_look && near(q.lx, 1300) && near(q.lw, 800) && near(q.sens, 2));
    CHECK(near(q.cursor_speed, 1.5f));
    CHECK(q.n == 4 && q.c[0].key == KBM_MOUSE_LEFT && q.c[2].type == KBM_TAP && q.c[3].key == KBM_WHEEL_UP);
}

static void test_joystick(void) {
    kbm k;
    load(&k);
    kbm_key(&k, K_W, 1, now);
    tick(&k); // down at the centre first
    CHECK(nev == 1 && evs[0].finger == KBM_FINGER_STICK && evs[0].down && near(evs[0].x, 300) && near(evs[0].y, 800));
    tick(&k); // then out to the edge
    CHECK(nev == 1 && evs[0].down && near(evs[0].x, 300) && near(evs[0].y, 700));
    tick(&k); // nothing changed: nothing sent
    CHECK(nev == 0);
    kbm_key(&k, K_D, 1, now);
    tick(&k); // diagonal: the same reach
    CHECK(nev == 1 && near(evs[0].x, 300 + 70.71f) && near(evs[0].y, 800 - 70.71f));
    kbm_key(&k, K_LCTRL, 1, now);
    tick(&k); // walking: half of it
    CHECK(nev == 1 && near(evs[0].x, 300 + 35.36f) && near(evs[0].y, 800 - 35.36f));
    kbm_key(&k, K_W, 0, now);
    kbm_key(&k, K_D, 0, now);
    tick(&k);
    CHECK(nev == 1 && !evs[0].down);
    kbm_key(&k, K_A, 1, now);
    kbm_key(&k, K_D, 1, now);
    tick(&k); // opposite keys: no move, no finger
    CHECK(nev == 0);
}

static void test_aim(void) {
    kbm k;
    load(&k);
    CHECK(!kbm_aiming(&k));
    CHECK(kbm_key(&k, 0x3a, 1, now) == 1); // F1
    kbm_key(&k, 0x3a, 0, now);
    CHECK(kbm_aiming(&k));
    CHECK(strstr(k.message, "mira") != NULL);
    kbm_mouse_move(&k, 50, 10, now);
    tick(&k); // the aim finger goes down at the area's centre; the motion waits
    const ev *e = find(KBM_FINGER_LOOK);
    CHECK(e && e->down && near(e->x, 1300) && near(e->y, 450));
    tick(&k); // now it moves (sensitivity 2)
    e = find(KBM_FINGER_LOOK);
    CHECK(e && e->down && near(e->x, 1400) && near(e->y, 470));
    // a big flick: to the edge (x 1700), lifted, then back at the centre with the rest
    kbm_mouse_move(&k, 200, 0, now);
    tick(&k);
    CHECK(nev == 2 && evs[0].finger == KBM_FINGER_LOOK && evs[0].down && near(evs[0].x, 1700) && !evs[1].down);
    tick(&k);
    e = find(KBM_FINGER_LOOK);
    CHECK(e && e->down && near(e->x, 1300));
    tick(&k); // the rest: 1400 + 400 - 1700 = 100 points past the edge
    e = find(KBM_FINGER_LOOK);
    CHECK(e && e->down && near(e->x, 1400) && near(e->y, 450));
    // fire: the left button holds its spot in aim mode
    kbm_key(&k, KBM_MOUSE_LEFT, 1, now);
    tick(&k);
    e = find(3);
    CHECK(e && e->down && near(e->x, 1640) && near(e->y, 690));
    CHECK(!find(KBM_FINGER_CURSOR));
    kbm_key(&k, KBM_MOUSE_LEFT, 0, now);
    tick(&k);
    e = find(3);
    CHECK(e && !e->down);
    // Alt held: the cursor for a moment, the aim finger lifted
    kbm_key(&k, 0xe2, 1, now);
    CHECK(!kbm_aiming(&k));
    CHECK(kbm_cursor_visible(&k, now));
    tick(&k);
    e = find(KBM_FINGER_LOOK);
    CHECK(e && !e->down);
    kbm_key(&k, 0xe2, 0, now);
    CHECK(kbm_aiming(&k));
    CHECK(!kbm_cursor_visible(&k, now));
}

static void test_recentre(void) {
    kbm k;
    load(&k);
    kbm_key(&k, 0x3a, 1, now);
    kbm_mouse_move(&k, 60, 0, now);
    tick(&k);
    tick(&k); // at 1420: more than 1/8 of the width from the centre
    const ev *e = find(KBM_FINGER_LOOK);
    CHECK(e && e->down && near(e->x, 1420));
    now += 300000000LL; // still for 0.3 s
    tick(&k);
    e = find(KBM_FINGER_LOOK);
    CHECK(e && !e->down);
    tick(&k);
    e = find(KBM_FINGER_LOOK);
    CHECK(e && e->down && near(e->x, 1300));
}

static void test_cursor(void) {
    kbm k;
    load(&k);
    kbm_mouse_move(&k, 100, -40, now);
    tick(&k); // cursor speed 1.5 from the centre
    CHECK(near(k.cur_x, 960 + 150) && near(k.cur_y, 540 - 60));
    CHECK(kbm_cursor_visible(&k, now));
    CHECK(nev == 0);
    kbm_key(&k, KBM_MOUSE_LEFT, 1, now);
    tick(&k); // a touch at the cursor, not the fire button
    CHECK(nev == 1 && evs[0].finger == KBM_FINGER_CURSOR && evs[0].down && near(evs[0].x, 1110));
    kbm_mouse_move(&k, 10, 0, now);
    tick(&k); // a drag
    CHECK(nev == 1 && evs[0].down && near(evs[0].x, 1125));
    kbm_key(&k, KBM_MOUSE_LEFT, 0, now);
    tick(&k);
    CHECK(nev == 1 && !evs[0].down);
    // the wheel: a swipe at the cursor, down the screen for "up"
    kbm_wheel(&k, 1, now);
    tick(&k);
    CHECK(nev == 1 && evs[0].down && near(evs[0].y, 480));
    tick(&k);
    CHECK(nev == 1 && near(evs[0].y, 540));
    tick(&k);
    CHECK(nev == 1 && near(evs[0].y, 600));
    tick(&k);
    CHECK(nev == 1 && !evs[0].down);
    tick(&k);
    CHECK(nev == 0);
    now += 4000000000LL; // not used for 4 s: hidden
    CHECK(!kbm_cursor_visible(&k, now));
}

static void test_keys(void) {
    kbm k;
    load(&k);
    CHECK(kbm_key(&k, K_SPACE, 1, now) == 1);
    tick(&k);
    const ev *e = find(4);
    CHECK(e && e->down && near(e->x, 1780) && near(e->y, 820));
    CHECK(kbm_key(&k, K_SPACE, 1, now) == 1); // auto-repeat: still held
    tick(&k);
    CHECK(nev == 0);
    kbm_key(&k, K_SPACE, 0, now);
    tick(&k);
    e = find(4);
    CHECK(e && !e->down);
    // a tap: down, up after 60 ms even with the key still held, no second one until let go
    kbm_key(&k, K_C, 1, now);
    tick(&k);
    e = find(5);
    CHECK(e && e->down);
    tick(&k);
    CHECK(!find(5));
    tick(&k);
    tick(&k);
    CHECK(!find(5)); // 48 ms: still down
    tick(&k);
    e = find(5); // 64 ms: up
    CHECK(e && !e->down);
    tick(&k);
    tick(&k);
    CHECK(!find(5));
    kbm_key(&k, K_C, 0, now);
    tick(&k);
    kbm_key(&k, K_C, 1, now);
    tick(&k);
    e = find(5);
    CHECK(e && e->down);
    // the wheel as a key in aim mode: a tap on its spot
    kbm_key(&k, 0x3a, 1, now);
    tick(&k);
    kbm_wheel(&k, 1, now);
    tick(&k);
    e = find(6);
    CHECK(e && e->down && near(e->x, 1500));
    // keys with nothing on them are the host's
    CHECK(kbm_key(&k, K_P, 1, now) == 0);
    CHECK(kbm_key(&k, KBM_HID_ESC, 1, now) == 0);
}

static void test_editor(void) {
    kbm k;
    load(&k);
    kbm_key(&k, K_SPACE, 1, now);
    tick(&k);
    CHECK(find(4) && find(4)->down);
    kbm_key(&k, 0x45, 1, now); // F12
    kbm_key(&k, 0x45, 0, now);
    CHECK(k.editing);
    CHECK(kbm_cursor_visible(&k, now));
    tick(&k); // every finger up while editing
    CHECK(find(4) && !find(4)->down);
    kbm_marker m[40];
    int nm = kbm_markers(&k, m, 40);
    CHECK(nm == 4 + 5 + 5);
    // a new key at the cursor
    kbm_mouse_move(&k, -460, -40, now); // to 500, 500 (cursor speed 1.5: -690, -60)
    tick(&k);
    float cx = k.cur_x, cy = k.cur_y;
    kbm_key(&k, K_Q, 1, now);
    kbm_key(&k, K_Q, 0, now);
    CHECK(k.p.n == 5 && k.p.c[4].key == K_Q && near(k.p.c[4].x, cx) && near(k.p.c[4].y, cy));
    // drag Space's spot by 30, 20
    kbm_mouse_move(&k, 0, 0, now);
    k.cur_x = 1785, k.cur_y = 825; // near it
    kbm_key(&k, KBM_MOUSE_LEFT, 1, now);
    k.mdx = 20, k.mdy = 0; // (cursor speed 1.5: 30)
    tick(&k);
    kbm_key(&k, KBM_MOUSE_LEFT, 0, now);
    CHECK(near(k.p.c[1].x, 1810) && near(k.p.c[1].y, 820));
    // a key pressed over a spot: that spot is the key's now
    k.cur_x = 1620, k.cur_y = 960;
    kbm_key(&k, K_P, 1, now);
    CHECK(k.p.c[2].key == K_P);
    // W over empty space: the joystick moves there
    k.cur_x = 400, k.cur_y = 850;
    kbm_key(&k, K_W, 1, now);
    kbm_key(&k, K_W, 0, now);
    CHECK(near(k.p.sx, 400) && near(k.p.sy, 850));
    // the wheel over the joystick: its reach
    kbm_wheel(&k, 2, now);
    CHECK(near(k.p.sr, 120));
    // Delete over a spot removes it
    k.cur_x = cx, k.cur_y = cy;
    kbm_key(&k, KBM_HID_DELETE, 1, now);
    CHECK(k.p.n == 4);
    // F12: saved
    kbm_key(&k, 0x45, 1, now);
    CHECK(!k.editing && k.saved);
    CHECK(near(k.p.sx, 400));
    // again, then Esc: nothing kept
    kbm_key(&k, 0x45, 0, now);
    kbm_key(&k, 0x45, 1, now);
    kbm_key(&k, 0x45, 0, now);
    k.cur_x = 100, k.cur_y = 100;
    kbm_key(&k, K_W, 1, now);
    CHECK(near(k.p.sx, 100));
    kbm_key(&k, KBM_HID_ESC, 1, now);
    CHECK(!k.editing && near(k.p.sx, 400));
}

static void test_quick_click(void) {
    kbm k;
    load(&k);
    // down and up between two frames: still a touch for one frame
    kbm_key(&k, KBM_MOUSE_LEFT, 1, now);
    kbm_key(&k, KBM_MOUSE_LEFT, 0, now);
    tick(&k);
    CHECK(nev == 1 && evs[0].finger == KBM_FINGER_CURSOR && evs[0].down);
    tick(&k);
    CHECK(nev == 1 && !evs[0].down);
    kbm_key(&k, K_SPACE, 1, now);
    kbm_key(&k, K_SPACE, 0, now);
    tick(&k);
    CHECK(find(4) && find(4)->down);
    tick(&k);
    CHECK(find(4) && !find(4)->down);
    kbm_key(&k, K_W, 1, now);
    kbm_key(&k, K_W, 0, now);
    tick(&k);
    CHECK(find(KBM_FINGER_STICK) && find(KBM_FINGER_STICK)->down);
    tick(&k);
    CHECK(find(KBM_FINGER_STICK) && !find(KBM_FINGER_STICK)->down);
}

static void test_no_profile(void) {
    kbm k;
    kbm_init(&k, NULL); // no kbmap.txt: the mouse is a finger, nothing else
    CHECK(kbm_key(&k, K_W, 1, now) == 0);
    CHECK(kbm_key(&k, 0x3a, 1, now) == 0); // F1: no aim area, no aim mode
    CHECK(!kbm_aiming(&k));
    kbm_key(&k, KBM_MOUSE_LEFT, 1, now);
    tick(&k);
    CHECK(nev == 1 && evs[0].finger == KBM_FINGER_CURSOR && near(evs[0].x, 960));
    kbm_release_all(&k, rec, NULL);
}

int main(void) {
    test_names();
    test_round_trip();
    test_joystick();
    test_aim();
    test_recentre();
    test_cursor();
    test_keys();
    test_editor();
    test_quick_click();
    test_no_profile();
    printf("%d verificações, %d falhas\n", checks, failures);
    return failures ? 1 : 0;
}
