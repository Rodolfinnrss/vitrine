// API em C do núcleo do Brasa. É só isto que o aplicativo enxerga.
#ifndef BRASA_H
#define BRASA_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif

typedef struct brasa_emu brasa_emu;

typedef enum {
  BRASA_IDLE = 0,
  BRASA_RUNNING = 1,
  BRASA_EXITED = 2,   // o programa terminou
  BRASA_FAULTED = 3,  // o programa usou algo que o núcleo não emula, ou travou
} brasa_status;

enum {
  BRASA_UP = 0x0001, BRASA_DOWN = 0x0002, BRASA_LEFT = 0x0004, BRASA_RIGHT = 0x0008,
  BRASA_START = 0x0010, BRASA_BACK = 0x0020, BRASA_LS = 0x0040, BRASA_RS = 0x0080,
  BRASA_LB = 0x0100, BRASA_RB = 0x0200,
  BRASA_A = 0x1000, BRASA_B = 0x2000, BRASA_X = 0x4000, BRASA_Y = 0x8000,
};

typedef struct {
  uint16_t buttons;
  uint8_t left_trigger, right_trigger;
  int16_t lx, ly, rx, ry;  // Y positivo é para cima
} brasa_pad;

typedef struct {
  uint64_t instructions;  // total executado
  uint64_t frames;        // total de quadros apresentados
  uint32_t threads;
  uint32_t memory_used;   // bytes
} brasa_stats;

brasa_emu* brasa_create(void);
void brasa_destroy(brasa_emu* emu);  // para a execução e libera tudo

// Carrega um .xex. A pasta do arquivo vira a unidade "game:" do console.
bool brasa_load(brasa_emu* emu, const char* path);
bool brasa_start(brasa_emu* emu);  // roda em uma thread própria
void brasa_set_paused(brasa_emu* emu, bool paused);

brasa_status brasa_get_status(brasa_emu* emu);
// Motivo da última falha, em português. Vale até a próxima chamada nesta thread.
const char* brasa_get_error(brasa_emu* emu);
void brasa_get_stats(brasa_emu* emu, brasa_stats* out);

void brasa_set_pad(brasa_emu* emu, uint32_t user, bool connected, const brasa_pad* pad);

// Copia o quadro mais novo em RGBA8888 se ele for diferente de *serial.
// Devolve false se não houver quadro novo ou se dst for pequeno demais.
#define BRASA_MAX_FRAME_BYTES (1920u * 1088u * 4u)
bool brasa_copy_frame(brasa_emu* emu, uint64_t* serial, void* dst, size_t capacity, uint32_t* width, uint32_t* height);

// Retira do registro o texto ainda não lido. Devolve quantos bytes escreveu.
size_t brasa_take_log(brasa_emu* emu, char* dst, size_t capacity);

#ifdef __cplusplus
}
#endif
#endif
