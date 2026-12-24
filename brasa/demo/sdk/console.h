// SDK mínimo para escrever programas que rodam no Brasa.
#pragma once
#include <altivec.h>
#include <stddef.h>
#include <stdint.h>
typedef uint8_t u8; typedef int8_t s8; typedef uint16_t u16; typedef int16_t s16;
typedef uint32_t u32; typedef int32_t s32; typedef uint64_t u64; typedef int64_t s64;

typedef struct { u16 length, max; const char* text; } AnsiString;
typedef struct { u32 root; AnsiString* name; u32 attributes; } ObjectAttributes;
typedef struct { u32 status, info; } IoStatus;
typedef struct { u32 packet; u16 buttons; u8 lt, rt; s16 lx, ly, rx, ry; } PadState;

u32 DbgPrint(const char* fmt, ...);
u32 ExCreateThread(u32* handle, u32 stack, u32* id, void* startup, void (*fn)(void*), void* ctx, u32 flags);
void ExTerminateThread(u32 code);
u32 KeDelayExecutionThread(u32 mode, u32 alertable, const s64* interval);
u32 KeTlsAlloc(void); u32 KeTlsGetValue(u32 slot); u32 KeTlsSetValue(u32 slot, u32 value);
u32 NtAllocateVirtualMemory(u32* base, u32* size, u32 type, u32 protect, u32 debug);
u32 NtFreeVirtualMemory(u32* base, u32* size, u32 type, u32 debug);
void* MmAllocatePhysicalMemoryEx(u32 type, u32 size, u32 protect, u32 min, u32 max, u32 align);
void MmFreePhysicalMemory(u32 type, void* p);
u32 MmGetPhysicalAddress(const void* p);
u32 NtClose(u32 handle);
u32 NtCreateEvent(u32* handle, void* attrs, u32 type, u32 signaled);
u32 NtSetEvent(u32 handle, u32* previous);
u32 NtCreateSemaphore(u32* handle, void* attrs, u32 count, u32 limit);
u32 NtReleaseSemaphore(u32 handle, u32 count, u32* previous);
u32 NtWaitForSingleObjectEx(u32 handle, u32 mode, u32 alertable, const s64* timeout);
u32 NtWaitForMultipleObjectsEx(u32 count, const u32* handles, u32 any, u32 mode, u32 alertable, const s64* timeout);
u32 NtOpenFile(u32* handle, u32 access, ObjectAttributes* attrs, IoStatus* io, u32 share, u32 options);
u32 NtReadFile(u32 handle, u32 event, void* apc, void* apc_ctx, IoStatus* io, void* buf, u32 len, const u64* offset);
u32 RtlInitializeCriticalSection(void* cs);
void RtlEnterCriticalSection(void* cs); void RtlLeaveCriticalSection(void* cs);
void RtlInitAnsiString(AnsiString* s, const char* text);
void HalReturnToFirmware(u32 mode);
u32 XamInputGetState(u32 user, u32 flags, PadState* state);
u32 NaoExiste(void);  // ordinal inexistente, só para o autoteste

// Mostra um quadro 0xAARRGGBB linear e espera a próxima atualização da tela.
void show_frame(const u32* pixels, u32 width, u32 height);

void* memset(void* d, int v, size_t n);
void* memcpy(void* d, const void* s, size_t n);

enum { PAD_UP = 1, PAD_DOWN = 2, PAD_LEFT = 4, PAD_RIGHT = 8, PAD_START = 16, PAD_BACK = 32, PAD_A = 0x1000, PAD_B = 0x2000 };
static inline u32 timebase(void) { u32 v; __asm__ volatile("mftb %0" : "=r"(v)); return v; }
// Zera uma linha de cache de 128 bytes de uma vez (dcbz128, exclusiva do Xenon).
static inline void zero_line(void* p) {
  register void* r11 __asm__("r11") = p;
  __asm__ volatile(".long 0x7C205FEC" :: "r"(r11) : "memory");
}
