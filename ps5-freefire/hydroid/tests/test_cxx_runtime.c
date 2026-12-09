// Testes do cxx_runtime.c no PC: new / delete no malloc do jogo, guardas com várias threads,
// settimeofday e os nomes que não são dele.
#include <assert.h>
#include <errno.h>
#include <pthread.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

#include "cxx_runtime.h"

void droid_log(const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    vfprintf(stderr, fmt, ap);
    va_end(ap);
    fputc('\n', stderr);
}

// o "malloc do jogo" (bionic_shim.c no Hydroid): conta as chamadas
static int mallocs, frees, memaligns;
#define HUGE ((size_t)1 << 40) // mais que isso: o malloc do jogo falha (sem o ASan reclamar)
static void *game_malloc(size_t n) { mallocs++; return n > HUGE ? NULL : malloc(n); }
static void game_free(void *p) { frees++; free(p); }
static int game_memalign(void **p, size_t a, size_t n) { memaligns++; return n > HUGE ? ENOMEM : posix_memalign(p, a, n); }
static void game_abort(void) { _exit(42); }

static void *libc(const char *name) {
    if (!strcmp(name, "malloc")) return (void *)game_malloc;
    if (!strcmp(name, "free")) return (void *)game_free;
    if (!strcmp(name, "posix_memalign")) return (void *)game_memalign;
    if (!strcmp(name, "abort")) return (void *)game_abort;
    return NULL;
}

static void *get(const char *name) {
    void *p = cxx_runtime_resolve(name, libc);
    if (!p) fprintf(stderr, "faltou %s\n", name);
    assert(p);
    return p;
}

static void test_new_delete(void) {
    void *(*nw)(size_t) = (void *(*)(size_t))get("_Znwm");
    void *(*na)(size_t) = (void *(*)(size_t))get("_Znam");
    void *(*nw_nothrow)(size_t) = (void *(*)(size_t))get("_ZnwmRKSt9nothrow_t");
    void (*dl)(void *) = (void (*)(void *))get("_ZdlPv");
    void (*da)(void *) = (void (*)(void *))get("_ZdaPv");
    void (*dl_sized)(void *, size_t) = (void (*)(void *, size_t))get("_ZdlPvm");

    int m0 = mallocs, f0 = frees;
    char *a = nw(8), *b = na(1024), *z = nw(0), *c = nw_nothrow(16);
    assert(a && b && z && c && z != a);
    memset(a, 1, 8);
    memset(b, 2, 1024);
    memset(c, 3, 16);
    assert(mallocs == m0 + 4);
    dl(a);
    da(b);
    dl_sized(z, 0);
    dl(c);
    dl(NULL); // delete de NULL: nada
    assert(frees == f0 + 4);
}

static void test_aligned(void) {
    void *(*nw)(size_t, size_t) = (void *(*)(size_t, size_t))get("_ZnwmSt11align_val_t");
    void *(*na)(size_t, size_t) = (void *(*)(size_t, size_t))get("_ZnamSt11align_val_tRKSt9nothrow_t");
    void (*dl)(void *, size_t) = (void (*)(void *, size_t))get("_ZdlPvSt11align_val_t");
    void (*da)(void *, size_t, size_t) = (void (*)(void *, size_t, size_t))get("_ZdaPvmSt11align_val_t");
    int a0 = memaligns;
    void *p = nw(100, 64), *q = na(10, 4096), *r = nw(1, 1);
    assert(p && q && r);
    assert(((uintptr_t)p & 63) == 0 && ((uintptr_t)q & 4095) == 0 && ((uintptr_t)r & 7) == 0);
    assert(memaligns == a0 + 3);
    dl(p, 64);
    da(q, 10, 4096);
    dl(r, 1);
}

static void test_guard_one_thread(void) {
    int (*acq)(uint64_t *) = (int (*)(uint64_t *))get("__cxa_guard_acquire");
    void (*rel)(uint64_t *) = (void (*)(uint64_t *))get("__cxa_guard_release");
    void (*abo)(uint64_t *) = (void (*)(uint64_t *))get("__cxa_guard_abort");
    uint64_t g = 0;
    assert(acq(&g) == 1);
    rel(&g);
    assert(*(uint8_t *)&g == 1); // o byte que o código do compilador lê
    assert(acq(&g) == 0);
    uint64_t h = 0;
    assert(acq(&h) == 1);
    abo(&h); // o construtor jogou uma exceção: o próximo faz de novo
    assert(*(uint8_t *)&h == 0);
    assert(acq(&h) == 1);
    rel(&h);
    assert(acq(&h) == 0);
}

// várias threads no mesmo static: uma só constrói, as outras esperam e veem o objeto pronto
static uint64_t race_guard;
static int made, value;
static pthread_barrier_t start;
static void *racer(void *arg) {
    int (*acq)(uint64_t *) = (int (*)(uint64_t *))cxx_runtime_resolve("__cxa_guard_acquire", libc);
    void (*rel)(uint64_t *) = (void (*)(uint64_t *))cxx_runtime_resolve("__cxa_guard_release", libc);
    pthread_barrier_wait(&start);
    if (!__atomic_load_n((uint8_t *)&race_guard, __ATOMIC_ACQUIRE) && acq(&race_guard)) {
        __atomic_add_fetch(&made, 1, __ATOMIC_RELAXED);
        usleep(20000); // um construtor lento
        value = 1234;
        rel(&race_guard);
    }
    *(int *)arg = value;
    return NULL;
}
static void test_guard_threads(void) {
    enum { N = 16 };
    pthread_t t[N];
    int seen[N];
    pthread_barrier_init(&start, NULL, N);
    for (int i = 0; i < N; i++) assert(pthread_create(&t[i], NULL, racer, &seen[i]) == 0);
    for (int i = 0; i < N; i++) pthread_join(t[i], NULL);
    pthread_barrier_destroy(&start);
    assert(made == 1);
    for (int i = 0; i < N; i++) assert(seen[i] == 1234);
}

static void test_settimeofday(void) {
    int (*st)(const void *, const void *) = (int (*)(const void *, const void *))get("settimeofday");
    errno = 0;
    assert(st(NULL, NULL) == -1 && errno == EPERM);
}

// sem memória o new não devolve NULL: termina o jogo (no celular: std::bad_alloc); o nothrow dá NULL
static void test_out_of_memory(void) {
    pid_t pid = fork();
    assert(pid >= 0);
    if (pid == 0) {
        void *(*nw)(size_t) = (void *(*)(size_t))get("_Znwm");
        nw(HUGE * 2); // grande demais: o malloc falha
        _exit(0);
    }
    int st;
    waitpid(pid, &st, 0);
    assert(WIFEXITED(st) && WEXITSTATUS(st) == 42); // o abort do jogo
    void *(*nothrow)(size_t) = (void *(*)(size_t))get("_ZnamRKSt9nothrow_t");
    assert(nothrow(HUGE * 2) == NULL);
    void *(*al)(size_t, size_t) = (void *(*)(size_t, size_t))get("_ZnwmSt11align_val_tRKSt9nothrow_t");
    assert(al(HUGE * 2, 64) == NULL);
}

static void test_pure_virtual(void) {
    pid_t pid = fork();
    assert(pid >= 0);
    if (pid == 0) {
        ((void (*)(void))get("__cxa_pure_virtual"))();
        _exit(0);
    }
    int st;
    waitpid(pid, &st, 0);
    assert(WIFEXITED(st) && WEXITSTATUS(st) == 42);
}

static void test_not_ours(void) {
    assert(cxx_runtime_resolve("malloc", libc) == NULL);
    assert(cxx_runtime_resolve("_Znwmx", libc) == NULL);
    assert(cxx_runtime_resolve("", libc) == NULL);
    assert(cxx_runtime_resolve("xxxxXXXXxxxx", libc) == NULL);
}

int main(void) {
    test_new_delete();
    test_aligned();
    test_guard_one_thread();
    test_guard_threads();
    test_settimeofday();
    test_out_of_memory();
    test_pure_virtual();
    test_not_ours();
    puts("test_cxx_runtime: ok");
    return 0;
}
