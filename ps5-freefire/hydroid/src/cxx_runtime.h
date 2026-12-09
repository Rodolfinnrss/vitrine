// cxx_runtime.h — the C++ runtime that Android's /system/lib64/libstdc++.so gives every app
// (cxx_runtime.c). Part of the Free Fire patch for Hydroid (GPL-3.0-or-later).
#pragma once

// The host function for an ARM import of operator new / delete, the static-local guards
// (__cxa_guard_*), __cxa_pure_virtual or settimeofday; NULL for any other name. libc resolves
// the game's "malloc", "free", "posix_memalign" and "abort" (bionic_shim.c), so what new gives
// is the game's own memory; NULL there: the host's.
void *cxx_runtime_resolve(const char *name, void *(*libc)(const char *));
