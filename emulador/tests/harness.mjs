// Roda um ELF PowerPC no emulador (Node), com chamadas de sistema no estilo
// Linux: write (4), exit (1) e exit_group (234). Usado pelos testes.

import { readFileSync } from 'node:fs';
import { Memory } from '../js/memory.js';
import { CPU } from '../js/cpu.js';
import { loadELF } from '../js/elf.js';
import { JIT } from '../js/jit.js';

export function runELF(path, { maxInstr = 2e9, jit = process.env.EMU_JIT === '1' } = {}) {
  const bytes = new Uint8Array(readFileSync(path));
  const mem = new Memory(1024);
  const cpu = new CPU(mem);
  const out = [];
  let exitCode = null;
  cpu.onSyscall = (c) => {
    const n = c.lo[0];
    switch (n) {
      case 1: case 234:
        exitCode = c.lo[3] | 0;
        c.halted = true;
        break;
      case 4: {
        const buf = c.lo[4], len = c.lo[5];
        out.push(mem.read(buf, len));
        c.setU32(3, len);
        break;
      }
      default:
        throw new Error('syscall desconhecida ' + n);
    }
    c.cr = (c.cr & ~0x10000000) >>> 0;
  };
  loadELF(bytes, mem, cpu);
  let error = null;
  const t0 = performance.now();
  const engine = jit ? new JIT(cpu) : cpu;
  try {
    while (!cpu.halted && cpu.icount < maxInstr) engine.run(1e6);
  } catch (e) {
    error = e;
  }
  const ms = performance.now() - t0;
  const total = out.reduce((a, b) => a + b.length, 0);
  const stdout = new Uint8Array(total);
  let o = 0;
  for (const b of out) { stdout.set(b, o); o += b.length; }
  return { stdout, exitCode, error, cpu, mem, ms, icount: cpu.icount, engine };
}
