// Roda um ELF PowerPC de Linux no interpretador, só com write() e exit().
// O mesmo ELF roda no QEMU, e cpu_diff.py compara as saídas.
#include <unistd.h>
#include <cstdio>
#include <fstream>
#include <iterator>
#include "../src/cpu.h"
#include "../src/loader.h"
using namespace brasa;

static int exit_code = -1;
static void linux_syscall(Cpu& c) {
  if (c.gpr[0] == 4) {
    std::vector<u8> b(u32(c.gpr[5]));
    c.mem->copy_out(b.data(), u32(c.gpr[4]), u32(b.size()));
    c.gpr[3] = fwrite(b.data(), 1, b.size(), stdout);
    c.set_cr(0, 0);
  } else { exit_code = int(c.gpr[3]); c.yield(); }
}
int main(int argc, char** argv) {
  if (argc < 2) return 2;
  std::ifstream in(argv[1], std::ios::binary);
  std::vector<u8> file((std::istreambuf_iterator<char>(in)), {});
  Memory mem; CodeCache code; Cpu c;
  Image img = load_elf(file, mem);
  if (!img.error.empty()) { fprintf(stderr, "%s\n", img.error.c_str()); return 2; }
  c.mem = &mem; c.code = &code; c.syscall = linux_syscall; c.sf = img.is64;
  c.pc = img.entry; c.gpr[1] = mem.alloc(1 << 20, 0x70000000, 0x78000000) + 0xFF000;
  while (exit_code < 0) {
    c.run(1000000);
    if (c.stop == Stop::Fault) { fflush(stdout); fprintf(stderr, "falha em 0x%08X: %s\n", c.pc, c.fault_msg); return 3; }
  }
  fflush(stdout);
  if (argc > 2) fprintf(stderr, "%llu instrucoes\n", (unsigned long long)c.icount);
  return exit_code;
}
