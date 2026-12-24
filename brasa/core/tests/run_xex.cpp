// Roda um XEX sem tela. Mostra o registro e pode salvar quadros em PPM.
// Uso: run_xex programa.xex [segundos] [prefixo dos quadros] [quadro,quadro...]
// O controle segue um roteiro simples para o jogo de demonstração andar.
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>
#include <vector>
#include "../include/brasa.h"

int main(int argc, char** argv) {
  if (argc < 2) return 2;
  double limit = argc > 2 ? atof(argv[2]) : 10;
  std::string prefix = argc > 3 ? argv[3] : "", want = argc > 4 ? "," + std::string(argv[4]) + "," : "";
  brasa_emu* emu = brasa_create();
  if (!brasa_load(emu, argv[1])) { fprintf(stderr, "%s\n", brasa_get_error(emu)); return 3; }
  brasa_start(emu);
  auto t0 = std::chrono::steady_clock::now();
  std::vector<uint32_t> px(BRASA_MAX_FRAME_BYTES / 4);
  uint64_t serial = 0; uint32_t w = 0, h = 0;
  std::string log; char buf[4096];
  auto drain = [&] { while (size_t n = brasa_take_log(emu, buf, sizeof buf)) { log.append(buf, n); fwrite(buf, 1, n, stdout); } fflush(stdout); };
  double t = 0;
  while (brasa_get_status(emu) == BRASA_RUNNING && t < limit) {
    t = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    brasa_pad pad{};
    if (t > 1 && t < 1.2) pad.buttons = BRASA_A;
    if (t > 1.2) { pad.lx = int16_t(30000 * std::sin(t * 1.7)); pad.ly = int16_t(30000 * std::cos(t * 1.1)); pad.right_trigger = std::fmod(t, 2) > 1.4 ? 255 : 0; }
    brasa_set_pad(emu, 0, true, &pad);
    if (brasa_copy_frame(emu, &serial, px.data(), px.size() * 4, &w, &h) && want.find("," + std::to_string(serial) + ",") != std::string::npos) {
      FILE* f = fopen((prefix + std::to_string(serial) + ".ppm").c_str(), "wb");
      fprintf(f, "P6 %u %u 255\n", w, h);
      for (uint32_t k = 0; k < w * h; k++) fwrite(&px[k], 1, 3, f);
      fclose(f);
    }
    drain();
    std::this_thread::sleep_for(std::chrono::milliseconds(3));
  }
  drain();
  brasa_stats s; brasa_get_stats(emu, &s);
  auto st = brasa_get_status(emu);
  fprintf(stderr, "[%.1fs] %llu quadros (%ux%u), %.0f milhões de instruções/s, %u MB\n", t, (unsigned long long)s.frames, w, h, double(s.instructions) / t / 1e6, s.memory_used >> 20);
  if (st == BRASA_FAULTED) fprintf(stderr, "FALHA: %s\n", brasa_get_error(emu));
  brasa_destroy(emu);
  if (st == BRASA_FAULTED) return 4;
  return log.find("ERRO") != std::string::npos ? 1 : 0;
}
