// Teste da ligação com a Unity (kbm_unity.inc) fora do console: o unity_host.c de mentira
// (touch, send, cursor, marcadores) e um teclado/mouse simulado no lugar do kbm_ps5.c.
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include "kbm_map.h"
#include "kbm_ps5.h"
#include "mapper.h"

static int failures, checks;
#define CHECK(c)                                                            \
    do {                                                                    \
        checks++;                                                           \
        if (!(c)) {                                                         \
            failures++;                                                     \
            fprintf(stderr, "%s:%d: falhou: %s\n", __FILE__, __LINE__, #c); \
        }                                                                   \
    } while (0)

// ---- what unity_host.c has before the include --------------------------------------------
#define TEST_ROOT "/tmp/kbm_unity_test"
#define APP0 TEST_ROOT "/app0" // a string, as unity_host.c's
static char game_dir[256] = TEST_ROOT "/game";
typedef void *jobject;
static float screen_w = 1920, screen_h = 1080;
#define SCREEN_W screen_w
#define SCREEN_H screen_h
static int64_t clock_ns = 1000000000LL;
static int64_t now_ns(void) { return clock_ns; }
static struct { int slot, down; float x, y; } touches[64];
static int ntouch;
static void touch(int s, int down, float x, float y) {
    if (ntouch < 64) touches[ntouch].slot = s, touches[ntouch].down = down, touches[ntouch].x = x, touches[ntouch].y = y, ntouch++;
}
static int keys_sent[8][3], nkeys;
static jobject java_key_event(int action, int keycode, int source, int device, int repeat, int64_t t, int64_t d) {
    (void)device, (void)repeat, (void)t, (void)d;
    if (nkeys < 8) keys_sent[nkeys][0] = action, keys_sent[nkeys][1] = keycode, keys_sent[nkeys][2] = source, nkeys++;
    return NULL;
}
static void send(jobject e) { (void)e; }
static const char *game_path(char *out, size_t n, const char *rel) {
    snprintf(out, n, "%s/%s", game_dir, rel);
    return out;
}
void droid_log(const char *fmt, ...) { (void)fmt; }
static char notified[160];
void droid_notify(const char *msg) { snprintf(notified, sizeof(notified), "%s", msg); }
float droid_cursor_x, droid_cursor_y;
volatile int droid_cursor_shown;
droid_marker droid_markers[DROID_MARKERS];
volatile int droid_marker_count;
volatile int droid_mapper_on;
volatile int droid_game_paused;
static int markers_made;
static void markers_make(void) { markers_made++; }
int sceUserServiceGetInitialUser(int32_t *u) { *u = 7; return 0; }

// ---- the console's keyboard and mouse, scripted --------------------------------------------
static int32_t opened_user = -1;
static struct { int kind, a, b; } script[32]; // kind 1 key (a, down b), 2 move (a, b), 3 wheel (a)
static int nscript;
int kbm_ps5_open(int32_t user_id) { opened_user = user_id; return 1; }
void kbm_ps5_poll(const kbm_input_sink *s, int64_t t) {
    (void)t;
    for (int i = 0; i < nscript; i++) {
        if (script[i].kind == 1) s->key(s->ctx, script[i].a, script[i].b);
        else if (script[i].kind == 2) s->move(s->ctx, script[i].a, script[i].b);
        else s->wheel(s->ctx, script[i].a);
    }
    nscript = 0;
}
int kbm_ps5_has_keyboard(void) { return 1; }
int kbm_ps5_has_mouse(void) { return 1; }
int kbm_ps5_mouse_used(void) { return 1; }
static void key(int k, int down) { script[nscript].kind = 1, script[nscript].a = k, script[nscript].b = down, nscript++; }
static void move(int dx, int dy) { script[nscript].kind = 2, script[nscript].a = dx, script[nscript].b = dy, nscript++; }

#include "kbm_unity.inc"

static void frame(void) {
    ntouch = 0;
    nkeys = 0;
    clock_ns += 16000000LL;
    kbm_unity_tick();
}
static int touched(int slot, int down, float x, float y) {
    for (int i = 0; i < ntouch; i++)
        if (touches[i].slot == slot && touches[i].down == down && fabsf(touches[i].x - x) < 0.6f &&
            fabsf(touches[i].y - y) < 0.6f)
            return 1;
    return 0;
}

int main(void) {
    if (system("rm -rf " TEST_ROOT " && mkdir -p " APP0 " " TEST_ROOT "/game") != 0) return 2;
    char path[300];
    snprintf(path, sizeof(path), "%s/kbmap.txt", APP0);
    FILE *f = fopen(path, "w");
    fputs("joystick 300 800 100\nlook 1300 450 800 600 sens 1\nkey SPACE 1780 820\nkey MOUSE_LEFT 1640 690\n", f);
    fclose(f);

    frame(); // the first frame: the app's kbmap.txt, the console's user
    CHECK(opened_user == 7);
    CHECK(kbm_on == 1 && kbm_st.p.has_stick && kbm_st.p.n == 2);

    key(0x1a, 1); // W
    frame();
    CHECK(touched(KBM_SLOT0 + KBM_FINGER_STICK, 1, 300, 800));
    frame();
    CHECK(touched(KBM_SLOT0 + KBM_FINGER_STICK, 1, 300, 700));
    key(0x1a, 0);
    frame();
    CHECK(touched(KBM_SLOT0 + KBM_FINGER_STICK, 0, 300, 700));

    // Esc, with no spot: Android's Back as a keyboard's key
    key(KBM_HID_ESC, 1);
    key(KBM_HID_ENTER, 1);
    key(0x13, 1); // P: nothing
    frame();
    CHECK(nkeys == 2 && keys_sent[0][0] == 0 && keys_sent[0][1] == 4 && keys_sent[0][2] == 0x101);
    CHECK(keys_sent[1][1] == 66);
    key(KBM_HID_ESC, 0);
    frame();
    CHECK(nkeys == 1 && keys_sent[0][0] == 1 && keys_sent[0][1] == 4);

    // the mouse moves the cursor the overlays draw
    move(100, 50);
    frame();
    CHECK(droid_cursor_shown && fabsf(droid_cursor_x - 1060) < 0.6f && fabsf(droid_cursor_y - 590) < 0.6f);

    // F12: the editor, its markers on screen, a line for the user
    key(KBM_HID_F12, 1);
    frame();
    CHECK(droid_kbm_editing == 1 && droid_marker_count == 2 + 5 + 5);
    CHECK(strstr(notified, "Editor") != NULL);
    key(0x14, 1); // Q at the cursor
    key(0x14, 0);
    key(KBM_HID_F12, 0);
    frame();
    key(KBM_HID_F12, 1); // saved into the game folder
    frame();
    CHECK(droid_kbm_editing == 0 && droid_marker_count == 0);
    CHECK(strstr(notified, "salvas") != NULL);
    snprintf(path, sizeof(path), "%s/kbmap.txt", game_dir);
    f = fopen(path, "r");
    CHECK(f != NULL);
    if (f) {
        char buf[2048];
        size_t n = fread(buf, 1, sizeof(buf) - 1, f);
        buf[n] = 0;
        fclose(f);
        CHECK(strstr(buf, "key Q 1060 590") != NULL);
        CHECK(strstr(buf, "joystick 300 800 100") != NULL);
    }

    // the pad mapper opened meanwhile: its markers come back when ours go
    key(KBM_HID_F12, 0);
    key(KBM_HID_F12, 1);
    frame();
    droid_mapper_on = 1;
    key(KBM_HID_F12, 0);
    key(KBM_HID_ESC, 1);
    frame();
    CHECK(markers_made == 1);
    droid_mapper_on = 0;
    key(KBM_HID_ESC, 0);
    frame();

    // the Quick menu pauses the game: the held keys let go
    key(0x2c, 1); // Space
    frame();
    CHECK(touched(KBM_SLOT0 + 3, 1, 1780, 820));
    droid_game_paused = 1;
    frame();
    CHECK(touched(KBM_SLOT0 + 3, 0, 1780, 820));
    droid_game_paused = 0;

    // a phone-shaped screen (1080x1920): the 1920x1080 points scaled to it
    screen_w = 1080, screen_h = 1920;
    key(0x2c, 1);
    frame();
    CHECK(touched(KBM_SLOT0 + 3, 1, 1780 * 1080.0f / 1920, 820 * 1920.0f / 1080));

    // the next start reads the game folder's file first
    kbm_on = -1;
    frame();
    CHECK(kbm_st.p.n == 3);

    // kbm_off.txt in the app's folder: nothing at all
    snprintf(path, sizeof(path), "%s/kbm_off.txt", APP0);
    f = fopen(path, "w");
    fclose(f);
    kbm_on = -1;
    opened_user = -1;
    key(0x2c, 0);
    frame();
    CHECK(kbm_on == 0 && opened_user == -1 && ntouch == 0);

    if (system("rm -rf " TEST_ROOT) != 0) return 2;
    printf("%d verificações, %d falhas\n", checks, failures);
    return failures ? 1 : 0;
}
