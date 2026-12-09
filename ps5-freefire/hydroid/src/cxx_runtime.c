// cxx_runtime.c — the C++ runtime that Android's /system/lib64/libstdc++.so gives every app.
// Part of the Free Fire patch for Hydroid (GPL-3.0-or-later).
//
// A library built with the NDK's "system" STL has no operator new of its own: it imports
// operator new / delete, the guards of its function-local statics (__cxa_guard_*) and
// __cxa_pure_virtual from the phone's libstdc++.so, which every Android ships. Hydroid had no
// answer for them, so they got the "missing import" stub (returns 0): new gave NULL and the
// library wrote through it. Free Fire 1.132.1's libanort.so, which libil2cpp.so needs, stopped
// there ("arm: BAD write at 0x1", libanort.so+0x120c88, right after _Znwm), libil2cpp's
// constructor failed, Unity found no il2cpp_init and the game stayed on its logo.
//
// These answer them as a phone does: new and delete on the game's malloc / free, guards that
// one thread runs while the others wait. arm_imports.c asks here last, just before the stub, so
// a library that brings its own new, or a libc++_shared.so in the APK, keeps its own.
//
// It's only what the system library does on a phone, so that a game's libraries start as they
// would there. It answers no anti-cheat call and hides nothing from one.

#include "cxx_runtime.h"

#include <errno.h>
#include <pthread.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

void droid_log(const char *fmt, ...);

static void *(*rt_malloc)(size_t);
static void (*rt_free)(void *);
static int (*rt_memalign)(void **, size_t, size_t);
static void (*rt_abort)(void);

static void bind_libc(void *(*libc)(const char *)) {
    void *m = libc ? libc("malloc") : NULL, *f = libc ? libc("free") : NULL;
    void *a = libc ? libc("posix_memalign") : NULL, *x = libc ? libc("abort") : NULL;
    // (all four the game's, or none: a block from one allocator never goes to the other's free)
    if (!m || !f || !a) m = (void *)malloc, f = (void *)free, a = (void *)posix_memalign;
    rt_malloc = (void *(*)(size_t))m;
    rt_free = (void (*)(void *))f;
    rt_memalign = (int (*)(void **, size_t, size_t))a;
    rt_abort = x ? (void (*)(void))x : abort;
}

static void out_of_memory(const char *what, size_t n) {
    droid_log("c++: %s of %zu bytes: no memory (on a phone: std::bad_alloc, the game ends)", what, n);
    rt_abort();
    abort();
}

// operator new(size_t) and new[]; the nothrow ones (a second argument, the tag) give NULL instead
static void *op_new(size_t n) {
    void *p = rt_malloc(n ? n : 1);
    if (!p) out_of_memory("operator new", n);
    return p;
}
static void *op_new_nothrow(size_t n) { return rt_malloc(n ? n : 1); }

// operator new(size_t, std::align_val_t) and new[]; the nothrow ones give NULL instead
static void *aligned(size_t n, size_t align) {
    void *p = NULL;
    if (align < sizeof(void *)) align = sizeof(void *);
    return rt_memalign(&p, align, n ? n : 1) == 0 ? p : NULL;
}
static void *op_new_aligned(size_t n, size_t align) {
    void *p = aligned(n, align);
    if (!p) out_of_memory("aligned operator new", n);
    return p;
}
static void *op_new_aligned_nothrow(size_t n, size_t align) { return aligned(n, align); }

// every operator delete: the size, alignment or tag after the pointer change nothing here
static void op_delete(void *p) {
    if (p) rt_free(p);
}

// The guard of a function-local static (AArch64: the generic Itanium ABI, 64 bits). Byte 0 is
// set once the object is made: the compiler's own code reads it before calling here. Byte 1:
// a thread is making it now. The others wait for it, then find byte 0 set; if its constructor
// threw (__cxa_guard_abort), one of them makes it instead.
static pthread_mutex_t guard_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t guard_done = PTHREAD_COND_INITIALIZER;

static int guard_acquire(uint8_t *g) {
    if (__atomic_load_n(&g[0], __ATOMIC_ACQUIRE)) return 0;
    pthread_mutex_lock(&guard_lock);
    while (!__atomic_load_n(&g[0], __ATOMIC_ACQUIRE) && __atomic_load_n(&g[1], __ATOMIC_RELAXED))
        pthread_cond_wait(&guard_done, &guard_lock);
    int make = !__atomic_load_n(&g[0], __ATOMIC_ACQUIRE);
    if (make) __atomic_store_n(&g[1], 1, __ATOMIC_RELAXED);
    pthread_mutex_unlock(&guard_lock);
    return make; // 1: the caller makes the object, then calls __cxa_guard_release
}

static void guard_release(uint8_t *g) {
    pthread_mutex_lock(&guard_lock);
    __atomic_store_n(&g[1], 0, __ATOMIC_RELAXED);
    __atomic_store_n(&g[0], 1, __ATOMIC_RELEASE);
    pthread_cond_broadcast(&guard_done);
    pthread_mutex_unlock(&guard_lock);
}

static void guard_abort(uint8_t *g) {
    pthread_mutex_lock(&guard_lock);
    __atomic_store_n(&g[1], 0, __ATOMIC_RELAXED);
    pthread_cond_broadcast(&guard_done);
    pthread_mutex_unlock(&guard_lock);
}

static void pure_virtual(void) {
    droid_log("c++: pure virtual function called (on a phone: the game ends here)");
    rt_abort();
    abort();
}

// an app may not set the clock on Android: EPERM, as there (the same number in Linux's errno)
static int no_settimeofday(const void *tv, const void *tz) {
    (void)tv;
    (void)tz;
    errno = EPERM;
    return -1;
}

static const struct {
    const char *name;
    void *fn;
} table[] = {
    { "_Znwm", (void *)op_new }, { "_Znam", (void *)op_new },
    { "_ZnwmRKSt9nothrow_t", (void *)op_new_nothrow }, { "_ZnamRKSt9nothrow_t", (void *)op_new_nothrow },
    { "_ZnwmSt11align_val_t", (void *)op_new_aligned }, { "_ZnamSt11align_val_t", (void *)op_new_aligned },
    { "_ZnwmSt11align_val_tRKSt9nothrow_t", (void *)op_new_aligned_nothrow },
    { "_ZnamSt11align_val_tRKSt9nothrow_t", (void *)op_new_aligned_nothrow },
    { "_ZdlPv", (void *)op_delete }, { "_ZdaPv", (void *)op_delete },
    { "_ZdlPvm", (void *)op_delete }, { "_ZdaPvm", (void *)op_delete },
    { "_ZdlPvRKSt9nothrow_t", (void *)op_delete }, { "_ZdaPvRKSt9nothrow_t", (void *)op_delete },
    { "_ZdlPvSt11align_val_t", (void *)op_delete }, { "_ZdaPvSt11align_val_t", (void *)op_delete },
    { "_ZdlPvmSt11align_val_t", (void *)op_delete }, { "_ZdaPvmSt11align_val_t", (void *)op_delete },
    { "_ZdlPvSt11align_val_tRKSt9nothrow_t", (void *)op_delete },
    { "_ZdaPvSt11align_val_tRKSt9nothrow_t", (void *)op_delete },
    { "__cxa_guard_acquire", (void *)guard_acquire }, { "__cxa_guard_release", (void *)guard_release },
    { "__cxa_guard_abort", (void *)guard_abort }, { "__cxa_pure_virtual", (void *)pure_virtual },
    { "settimeofday", (void *)no_settimeofday },
};

void *cxx_runtime_resolve(const char *name, void *(*libc)(const char *)) {
    for (size_t i = 0; i < sizeof(table) / sizeof(table[0]); i++) {
        if (strcmp(table[i].name, name) != 0) continue;
        if (!rt_malloc) bind_libc(libc); // (the loader's lock is held: one thread at a time)
        droid_log("c++: %s from the system C++ runtime (libstdc++.so on a phone; cxx_runtime.c)", name);
        return table[i].fn;
    }
    return NULL;
}
