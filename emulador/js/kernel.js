// Kernel emulado em alto nível (HLE).
//
// No Xbox 360 de verdade, o jogo chama funções do sistema (xboxkrnl.exe,
// xam.xex) por número ("ordinal"). Aqui cada chamada vira uma instrução sc
// que este módulo atende. Só existe o mínimo para os programas de teste: as
// funções do kernel real não estão implementadas e devolvem 0.
//
// Programas homebrew do Brasa usam chamadas diretas (sc com número em r0):
//   1 exit, 4 write, 0x100 present, 0x101 input, 0x102 time_ms

const ENOSYS = -38;

export class Kernel {
  constructor(machine) {
    this.m = machine;
    this.reset();
  }

  reset() {
    this.thunks = new Map();
    this.vars = new Map();
    this.varNext = 0x7FF00000;
    this.calls = new Map();
    this.unknown = new Map();
    this.start = performance.now();
  }

  thunk(addr, lib, ordinal) {
    this.thunks.set(addr >>> 0, { lib, ordinal });
  }

  variable(lib, ordinal) {
    const key = lib + '#' + ordinal;
    if (!this.vars.has(key)) {
      const a = this.varNext;
      this.varNext += 0x100;
      this.m.mem.fill(a, 0x100, 0);
      this.vars.set(key, a);
    }
    return this.vars.get(key);
  }

  // Chamado pela CPU na instrução sc.
  syscall(cpu, ins, pc) {
    const t = this.thunks.get(pc >>> 0);
    if (t) return this.systemCall(cpu, t);
    const n = cpu.lo[0];
    let ret = 0;
    switch (n) {
      case 1: case 234:
        this.m.exit(cpu.lo[3] | 0);
        break;
      case 4: {
        const len = Math.min(cpu.lo[5], 1 << 20);
        this.m.console(this.m.mem.read(cpu.lo[4], len));
        ret = len;
        break;
      }
      case 0x100:
        this.m.present(cpu.lo[3], cpu.lo[4], cpu.lo[5]);
        cpu.stopReq = true; // devolve o controle até o próximo quadro
        break;
      case 0x101:
        ret = (this.m.buttons | this.m.latched) >>> 0;
        this.m.latched = 0;
        break;
      case 0x102:
        ret = Math.floor(performance.now() - this.start) >>> 0;
        break;
      default:
        this.unknown.set(n, (this.unknown.get(n) || 0) + 1);
        if (this.unknown.get(n) === 1) this.m.log(`Chamada de sistema desconhecida: ${n} (0x${n.toString(16)})`, 'warn');
        ret = ENOSYS;
    }
    cpu.setS32(3, ret);
    cpu.cr = (cpu.cr & ~0x10000000) >>> 0;
  }

  // Funções importadas do sistema do console (não implementadas: retornam 0).
  systemCall(cpu, t) {
    const key = `${t.lib} #${t.ordinal}`;
    const n = (this.calls.get(key) || 0) + 1;
    this.calls.set(key, n);
    if (n <= 3) this.m.log(`Chamada ao sistema ${key} (0x${t.ordinal.toString(16)}): não implementada, devolvendo 0`, 'warn');
    cpu.setU32(3, 0);
  }
}
