// Teste diferencial: gera casos aleatórios, roda no qemu-ppc64 e no emulador,
// e compara registrador por registrador.
//
// uso: node tests/fuzz.mjs [semente] [quantidade] [grupos]

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runELF } from './harness.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [, , seed = '1', count = '3000', groups = 'all'] = process.argv;
const dir = process.env.FUZZ_DIR || join(here, '..', '.build', 'fuzz');
mkdirSync(dir, { recursive: true });
const S = join(dir, `fuzz-${seed}.S`), J = join(dir, `fuzz-${seed}.json`), O = join(dir, `fuzz-${seed}.o`), E = join(dir, `fuzz-${seed}.elf`);

execFileSync('node', [join(here, 'fuzz-gen.mjs'), S, J, seed, count, groups]);
execFileSync('clang', ['--target=powerpc64-unknown-linux-gnu', '-mabi=elfv2', '-c', S, '-o', O]);
execFileSync('ld.lld', ['-static', '-e', '_start', O, '-o', E]);
const meta = JSON.parse(readFileSync(J, 'utf8'));
const ref = execFileSync('qemu-ppc64', [E], { maxBuffer: 1 << 28 });
const got = runELF(E);
if (got.error) console.log('Emulador parou com erro:', got.error.message, 'pc=0x' + (got.error.pc >>> 0).toString(16));

const nR = meta.R.length, nF = meta.F.length;
const REC = (nR + nF + 3 + 16) * 8;
let out = got.stdout;
if (got.error) {
  // lê o que já foi despejado direto da memória (do rótulo "out" até r27)
  const nm = execFileSync('llvm-nm', [E]).toString();
  const start = parseInt(nm.split('\n').find(l => / out$/.test(l)).split(' ')[0], 16);
  out = got.mem.read(start, got.cpu.lo[27] - start);
  const i = Math.floor(out.length / REC);
  console.log('  parou no caso #' + i + ': ' + meta.cases[i]?.asm);
}
const ndone = Math.floor(out.length / REC);
const names = [...meta.R.map(r => 'r' + r), ...meta.F.map(f => 'f' + f), 'cr', 'xer', 'ctr', ...Array.from({ length: 16 }, (_, i) => 'mem' + (i * 8 - 64))];
const rv = new DataView(ref.buffer, ref.byteOffset, ref.byteLength);
const gv = new DataView(out.buffer, out.byteOffset, out.byteLength);
let bad = 0;
const byGroup = {};
for (let i = 0; i < ndone; i++) {
  const diffs = [];
  for (let k = 0; k < names.length; k++) {
    const o = i * REC + k * 8;
    let a = rv.getBigUint64(o), b = gv.getBigUint64(o);
    if (names[k] === 'xer') { a &= 0xE0000000n; b &= 0xE0000000n; }
    if (a !== b) diffs.push(`${names[k]}: qemu=${a.toString(16)} emu=${b.toString(16)}`);
  }
  const c = meta.cases[i];
  byGroup[c.group] = byGroup[c.group] || { ok: 0, bad: 0 };
  if (diffs.length) {
    byGroup[c.group].bad++;
    if (bad < 25) {
      console.log(`\n#${i} [${c.group}] ${c.pre ? c.pre.replace(/\n\s*/g, '; ') + '; ' : ''}${c.asm}`);
      console.log('  entrada: ' + meta.R.map((r, j) => `r${r}=${BigInt(c.regs[j]).toString(16)}`).join(' '));
      if (c.group.startsWith('fp')) console.log('  fprs: ' + c.fr.join(', '));
      for (const d of diffs) console.log('  ' + d);
    }
    bad++;
  } else byGroup[c.group].ok++;
}
console.log(`\nsemente ${seed}: ${ndone}/${meta.cases.length} casos executados, ${bad} divergências`);
for (const [g, v] of Object.entries(byGroup)) console.log(`  ${g.padEnd(8)} ok=${v.ok} erro=${v.bad}`);
console.log(`  velocidade: ${(got.icount / got.ms / 1000).toFixed(1)} milhões de instruções/s`);
process.exit(bad || got.error ? 1 : 0);
