// Compila os programas C de teste com clang e gcc (vários níveis de
// otimização), roda no qemu-ppc64 e no emulador, e compara as saídas.
//
// uso: node tests/progs.mjs [filtro]

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runELF } from './harness.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'progs');
const out = join(here, '..', '.build', 'progs');
mkdirSync(out, { recursive: true });
const filter = process.argv[2] || '';

const common = ['-ffreestanding', '-nostdlib', '-static', '-fno-pic', '-mcpu=970', '-mno-altivec', '-fno-stack-protector', '-fno-builtin'];
const compilers = [
  ['clang', ['clang', '--target=powerpc64-unknown-linux-gnu', '-mabi=elfv2', '-fuse-ld=lld', '-Wl,-e,_start', '-w']],
  ['gcc', ['powerpc64-linux-gnu-gcc', '-mabi=elfv2', '-Wl,-e,_start', '-w']],
];
const levels = ['-O0', '-O1', '-O2', '-O3', '-Os'];

let fails = 0, total = 0, instr = 0, ms = 0;
for (const f of readdirSync(src).filter(f => f.endsWith('.c') && f.includes(filter))) {
  for (const [cname, cc] of compilers) {
    for (const lv of levels) {
      const exe = join(out, `${basename(f, '.c')}-${cname}${lv}.elf`);
      try { execFileSync(cc[0], [...cc.slice(1), ...common, lv, join(src, f), '-o', exe], { stdio: 'pipe' }); }
      catch (e) { console.log(`ERRO DE COMPILAÇÃO ${f} ${cname} ${lv}\n${e.stderr}`); fails++; total++; continue; }
      const ref = execFileSync('qemu-ppc64', [exe]).toString();
      const r = runELF(exe);
      const got = Buffer.from(r.stdout).toString();
      total++;
      instr += r.icount; ms += r.ms;
      const ok = !r.error && got === ref;
      if (!ok) {
        fails++;
        console.log(`FALHOU ${f} ${cname} ${lv}` + (r.error ? ` erro: ${r.error.message} pc=0x${(r.error.pc >>> 0).toString(16)}` : ''));
        const a = ref.split('\n'), b = got.split('\n');
        for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { console.log(`  linha ${i}: qemu="${a[i]}" emu="${b[i]}"`); break; }
      } else {
        console.log(`ok     ${f.padEnd(8)} ${cname.padEnd(5)} ${lv.padEnd(4)} ${(r.icount / 1e6).toFixed(1).padStart(6)} M instr  ${(r.icount / r.ms / 1000).toFixed(1).padStart(5)} MIPS`);
      }
    }
  }
}
console.log(`\n${total - fails}/${total} programas idênticos ao qemu; média ${(instr / ms / 1000).toFixed(1)} milhões de instruções/s`);
process.exit(fails ? 1 : 0);
