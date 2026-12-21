// Roda um ELF no recompilador e no interpretador em passo travado e mostra
// o primeiro bloco em que os registradores divergem.
// uso: node tests/lockstep.mjs programa.elf

import { readFileSync } from 'node:fs';
import { Memory } from '../js/memory.js';
import { CPU } from '../js/cpu.js';
import { loadELF } from '../js/elf.js';
import { JIT } from '../js/jit.js';

const bytes = new Uint8Array(readFileSync(process.argv[2]));
function make() {
  const mem = new Memory(1024);
  const cpu = new CPU(mem);
  cpu.onSyscall = (c) => {
    if (c.lo[0] === 1 || c.lo[0] === 234) c.halted = true;
    else c.setU32(3, c.lo[5]);
  };
  loadELF(bytes, mem, cpu);
  return cpu;
}
const A = make(), B = make();
const jit = new JIT(A);
const hex = (v) => (v >>> 0).toString(16).padStart(8, '0');
function state(c) {
  const s = [];
  for (let i = 0; i < 32; i++) s.push(`r${i}=${hex(c.hi[i])}${hex(c.lo[i])}`);
  for (let i = 0; i < 32; i++) s.push(`f${i}=${hex(c.fw[2 * i + 1])}${hex(c.fw[2 * i])}`);
  s.push(`cr=${hex(c.cr)}`, `xer=${hex(c.xer)}`, `lr=${hex(c.lr)}`, `ctr=${hex(c.ctr)}`, `pc=${hex(c.pc)}`);
  return s;
}
let blocks = 0;
while (!A.halted && blocks < 5e6) {
  const pc = A.pc;
  const b = jit.lookup(pc);
  A.pc = b.fn(A);
  // o interpretador executa instruções até chegar ao mesmo ponto de saída
  let n = 0;
  do { B.step(); n++; } while (n < b.n);
  blocks++;
  const sa = state(A), sb = state(B);
  const diff = sa.filter((v, i) => v !== sb[i]).map((v, i) => v);
  if (diff.length) {
    console.log(`divergência no bloco #${blocks} que começa em ${hex(pc)} (${b.n} instruções)`);
    for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) console.log(`  jit: ${sa[i]}   interp: ${sb[i]}`);
    console.log(b.src);
    process.exit(1);
  }
}
console.log('sem divergências em', blocks, 'blocos');
