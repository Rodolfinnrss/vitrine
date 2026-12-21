// Gera um programa PowerPC64 em assembly com milhares de casos de teste
// aleatórios (uma instrução por caso). O mesmo binário roda no qemu e no
// emulador; as saídas (registradores depois de cada instrução) são comparadas.
//
// uso: node fuzz-gen.mjs <saida.S> <casos.json> [semente] [quantidade] [grupos]

import { writeFileSync } from 'node:fs';

const [, , outS, outJson, seedArg = '1', countArg = '3000', groupsArg = 'all'] = process.argv;

let seed = BigInt(seedArg) * 0x9E3779B97F4A7C15n + 1n;
function rnd64() {
  // xorshift64*
  seed ^= seed >> 12n; seed ^= (seed << 25n) & 0xFFFFFFFFFFFFFFFFn; seed ^= seed >> 27n;
  seed &= 0xFFFFFFFFFFFFFFFFn;
  return (seed * 0x2545F4914F6CDD1Dn) & 0xFFFFFFFFFFFFFFFFn;
}
const rnd = (n) => Number(rnd64() % BigInt(n));
const pick = (a) => a[rnd(a.length)];

const SPECIAL = [0n, 1n, 2n, 0xFFFFFFFFFFFFFFFFn, 0x7FFFFFFFn, 0x80000000n, 0xFFFFFFFFn, 0xFFFFFFFF80000000n,
  0x7FFFFFFFFFFFFFFFn, 0x8000000000000000n, 0x100000000n, 0x00000000FFFF0000n, 31n, 32n, 63n, 64n, 0x1Fn];

function value() {
  switch (rnd(6)) {
    case 0: return pick(SPECIAL);
    case 1: { const v = rnd64() & 0xFFFFFFFFn; return BigInt.asUintN(64, BigInt.asIntN(32, v)); } // 32 bits com sinal
    case 2: return rnd64() & 0xFFFFFFFFn; // 32 bits sem sinal
    case 3: return BigInt(rnd(200)); // pequeno
    case 4: return BigInt.asUintN(64, -BigInt(rnd(200))); // pequeno negativo
    default: return rnd64();
  }
}

const F_SPECIAL = [0, -0, 1, -1, 0.5, 2, 3, 1.5, -2.5, Infinity, -Infinity, NaN, 1e300, -1e-300, 5e-324, 2.2250738585072014e-308,
  2147483647.5, -2147483648.6, 4294967296, 9007199254740993, 1e19, -1e19, 0.1, 1 / 3, 3.4028234663852886e38, 1.401298464324817e-45];
const fdv = new DataView(new ArrayBuffer(8));
function fvalue() {
  switch (rnd(5)) {
    case 0: return pick(F_SPECIAL);
    case 1: return (rnd(2000000) - 1000000) / (rnd(1000) + 1);
    case 2: return Math.fround((rnd(2000000) - 1000000) / 1024);
    case 3: { // padrão de bits qualquer
      fdv.setBigUint64(0, rnd64());
      return fdv.getFloat64(0);
    }
    default: return (rnd(2) ? -1 : 1) * Math.pow(2, rnd(80) - 40) * (1 + rnd(1 << 20) / (1 << 20));
  }
}
function fbits(x) { fdv.setFloat64(0, x); return fdv.getBigUint64(0); }

const R = [0, 3, 4, 5, 6, 7, 8, 9, 10]; // registradores usados nos casos
const RN0 = [3, 4, 5, 6, 7, 8, 9, 10];
const F = [1, 2, 3, 4, 5, 6];
const rr = () => pick(R);
const rn = () => pick(RN0);
const ff = () => pick(F);
const s16 = () => rnd(65536) - 32768;
const u16 = () => rnd(65536);
const dot = () => (rnd(2) ? '.' : '');
const oe = () => (rnd(3) === 0 ? 'o' : '');

const groups = {
  arith() {
    const ops = ['add', 'addc', 'adde', 'subf', 'subfc', 'subfe', 'mullw', 'mulhw', 'mulhwu', 'mulld', 'mulhd', 'mulhdu'];
    const op = pick(ops);
    const o = /mulh/.test(op) ? '' : oe();
    return `${op}${o}${dot()} ${rr()}, ${rr()}, ${rr()}`;
  },
  arith1() {
    const op = pick(['addze', 'addme', 'subfze', 'subfme', 'neg']);
    return `${op}${oe()}${dot()} ${rr()}, ${rr()}`;
  },
  div() {
    const op = pick(['divw', 'divwu', 'divd', 'divdu']);
    return { asm: `${op}${dot()} ${rn()}, 3, 4`, div: op };
  },
  imm() {
    const op = pick(['addi', 'addis', 'addic', 'addic.', 'subfic', 'mulli']);
    return `${op} ${rr()}, ${rr()}, ${s16()}`;
  },
  logimm() {
    const op = pick(['andi.', 'andis.', 'ori', 'oris', 'xori', 'xoris']);
    return `${op} ${rr()}, ${rr()}, ${u16()}`;
  },
  cmp() {
    switch (rnd(4)) {
      case 0: return `cmp ${rnd(8)}, ${rnd(2)}, ${rr()}, ${rr()}`;
      case 1: return `cmpl ${rnd(8)}, ${rnd(2)}, ${rr()}, ${rr()}`;
      case 2: return `cmpi ${rnd(8)}, ${rnd(2)}, ${rr()}, ${s16()}`;
      default: return `cmpli ${rnd(8)}, ${rnd(2)}, ${rr()}, ${u16()}`;
    }
  },
  logic() {
    const op = pick(['and', 'andc', 'or', 'orc', 'xor', 'nand', 'nor', 'eqv']);
    return `${op}${dot()} ${rr()}, ${rr()}, ${rr()}`;
  },
  unary() {
    const op = pick(['extsb', 'extsh', 'extsw', 'cntlzw', 'cntlzd']);
    return `${op}${dot()} ${rr()}, ${rr()}`;
  },
  shift() {
    switch (rnd(4)) {
      case 0: return `${pick(['slw', 'srw', 'sraw', 'sld', 'srd', 'srad'])}${dot()} ${rr()}, ${rr()}, ${rr()}`;
      case 1: return `srawi${dot()} ${rr()}, ${rr()}, ${rnd(32)}`;
      case 2: return `sradi${dot()} ${rr()}, ${rr()}, ${rnd(64)}`;
      default: return `${pick(['slw', 'srw', 'sraw', 'sld', 'srd', 'srad'])}${dot()} ${rr()}, ${rr()}, ${rr()}`;
    }
  },
  rot() {
    switch (rnd(9)) {
      case 0: return `rlwinm${dot()} ${rr()}, ${rr()}, ${rnd(32)}, ${rnd(32)}, ${rnd(32)}`;
      case 1: return `rlwimi${dot()} ${rr()}, ${rr()}, ${rnd(32)}, ${rnd(32)}, ${rnd(32)}`;
      case 2: return `rlwnm${dot()} ${rr()}, ${rr()}, ${rr()}, ${rnd(32)}, ${rnd(32)}`;
      case 3: return `rldicl${dot()} ${rr()}, ${rr()}, ${rnd(64)}, ${rnd(64)}`;
      case 4: return `rldicr${dot()} ${rr()}, ${rr()}, ${rnd(64)}, ${rnd(64)}`;
      case 5: return `rldic${dot()} ${rr()}, ${rr()}, ${rnd(64)}, ${rnd(64)}`;
      case 6: return `rldimi${dot()} ${rr()}, ${rr()}, ${rnd(64)}, ${rnd(64)}`;
      case 7: return `rldcl${dot()} ${rr()}, ${rr()}, ${rr()}, ${rnd(64)}`;
      default: return `rldcr${dot()} ${rr()}, ${rr()}, ${rr()}, ${rnd(64)}`;
    }
  },
  crops() {
    switch (rnd(4)) {
      case 0: return `${pick(['crand', 'cror', 'crxor', 'crnand', 'crnor', 'creqv', 'crandc', 'crorc'])} ${rnd(32)}, ${rnd(32)}, ${rnd(32)}`;
      case 1: return `mcrf ${rnd(8)}, ${rnd(8)}`;
      case 2: return `mtcrf ${rnd(256)}, ${rr()}`;
      default: return `mfcr ${rr()}`;
    }
  },
  branch() {
    const BO = pick([0, 2, 4, 8, 10, 12, 16, 18, 20, 1, 3, 5, 9, 11, 13, 17, 19]);
    const BI = rnd(32);
    const kind = rnd(3);
    const br = kind === 0 ? `bc ${BO}, ${BI}, 1f` : kind === 1 ? `bclr ${BO}, ${BI}` : `bcctr ${BO | 4}, ${BI}`;
    // r10 = 1 se não desviou; lr/ctr apontam para o rótulo 1
    return {
      pre: `mtctr 3\n  ${kind === 2 ? 'lis 30, 1f@ha\n  addi 30, 30, 1f@l\n  mtctr 30' : ''}\n  lis 30, 1f@ha\n  addi 30, 30, 1f@l\n  mtlr 30\n  li 10, 0`,
      asm: br,
      post: `li 10, 1\n1:\n  mfctr 9`,
    };
  },
  mem() {
    // base r31 aponta para o meio de uma área de rascunho de 128 bytes
    const d = rnd(30) * 4 - 56;
    const rd = rn();
    switch (rnd(8)) {
      case 0: return `${pick(['lwz', 'lbz', 'lhz', 'lha'])} ${rd}, ${d + rnd(4)}(31)`;
      case 1: return `${pick(['stw', 'stb', 'sth'])} ${rr()}, ${d + rnd(4)}(31)`;
      case 2: return `${pick(['ld', 'lwa'])} ${rd}, ${d}(31)`;
      case 3: return `std ${rr()}, ${d}(31)`;
      case 4: return { pre: `li 4, ${d + 64}`, asm: `${pick(['lwzx', 'lbzx', 'lhzx', 'lhax', 'lwax', 'ldx', 'lwbrx', 'lhbrx'])} ${pick([3, 5, 6, 7, 8])}, 31, 4` };
      case 5: return { pre: `li 4, ${d + 64}`, asm: `${pick(['stwx', 'stbx', 'sthx', 'stdx', 'stwbrx', 'sthbrx'])} ${pick([3, 5, 6, 7, 8])}, 31, 4` };
      case 6: {
        const op = pick(['lwzu', 'lbzu', 'lhzu', 'lhau', 'stwu', 'stbu', 'sthu']);
        const t = op.startsWith('st') ? pick([3, 5, 6]) : pick([3, 5, 6]);
        return { pre: `addi 9, 31, -64\n  li 4, 0`, asm: `${op} ${t}, ${d + 64 + rnd(4)}(9)` };
      }
      default: {
        const op = pick(['ldu', 'stdu']);
        return { pre: `addi 9, 31, -64`, asm: `${op} ${pick([3, 5, 6])}, ${d + 64}(9)` };
      }
    }
  },
  fp() {
    const a = ff(), b = ff(), c = ff(), d = ff();
    switch (rnd(6)) {
      case 0: return `${pick(['fadd', 'fsub', 'fmul', 'fdiv', 'fadds', 'fsubs', 'fmuls', 'fdivs'])} ${d}, ${a}, ${b}`;
      case 1: return `${pick(['fmadd', 'fmsub', 'fnmadd', 'fnmsub', 'fmadds', 'fmsubs', 'fnmadds', 'fnmsubs'])} ${d}, ${a}, ${c}, ${b}`;
      case 2: return `${pick(['fsqrt', 'fsqrts', 'fneg', 'fabs', 'fnabs', 'fmr', 'frsp', 'fctiw', 'fctiwz', 'fctid', 'fctidz', 'fcfid'])} ${d}, ${b}`;
      case 3: return `fsel ${d}, ${a}, ${c}, ${b}`;
      case 4: return `${pick(['fcmpu', 'fcmpo'])} ${rnd(8)}, ${a}, ${b}`;
      default: return { pre: `li 4, ${rnd(14) * 4}`, asm: `${pick(['lfs', 'lfd', 'stfs', 'stfd'])} ${d}, ${rnd(14) * 4 - 56}(31)` };
    }
  },
  fpmem() {
    const d = ff();
    switch (rnd(3)) {
      case 0: return { pre: `addi 5, 31, 64`, asm: `${pick(['lfsu', 'lfdu', 'stfsu', 'stfdu'])} ${d}, ${rnd(14) * 8 - 56}(5)` };
      case 1: return { pre: `addi 5, 31, 8\n  li 4, ${rnd(14) * 8}`, asm: `${pick(['lfsux', 'lfdux', 'stfsux', 'stfdux'])} ${d}, 5, 4` };
      default: return { pre: `li 4, ${rnd(14) * 8 + 8}`, asm: `${pick(['lfsx', 'lfdx', 'stfsx', 'stfdx', 'stfiwx'])} ${d}, 31, 4` };
    }
  },
};

const names = groupsArg === 'all' ? Object.keys(groups) : groupsArg.split(',');
const N = Number(countArg);
const cases = [];
const table = [];

for (let i = 0; i < N; i++) {
  const g = names[i % names.length];
  let t = groups[g]();
  if (typeof t === 'string') t = { asm: t };
  const regs = R.map(() => value());
  if (t.div) {
    // evita divisão por zero e o caso MIN / -1 (resultado indefinido na ISA)
    let b = regs[R.indexOf(4)];
    if (t.div === 'divw' || t.div === 'divwu') {
      if ((b & 0xFFFFFFFFn) === 0n || (b & 0xFFFFFFFFn) === 0xFFFFFFFFn) b = 7n;
    } else if (b === 0n || b === 0xFFFFFFFFFFFFFFFFn) b = 13n;
    regs[R.indexOf(4)] = b;
  }
  const fr = F.map(() => fvalue());
  const cr = rnd64() & 0xFFFFFFFFn;
  const xer = (rnd64() & 0xE0000000n);
  const ctr = BigInt(rnd(3));
  table.push(...regs, ...fr.map(fbits), cr, xer, ctr);
  cases.push({ group: g, asm: t.asm, pre: t.pre, post: t.post, regs: regs.map(String), fr });
}

const REC = R.length + F.length + 3; // dwords por caso na tabela
let s = `
  .section .text._start,"ax",@progbits
  .globl _start
_start:
  lis 28, table@ha
  addi 28, 28, table@l
  lis 27, out@ha
  addi 27, 27, out@l
  lis 31, scratch@ha
  addi 31, 31, scratch@l
  addi 31, 31, 64
`;
cases.forEach((c, i) => {
  const L = [];
  L.push(`# caso ${i}: ${c.asm}`);
  R.forEach((r, j) => L.push(`ld ${r}, ${j * 8}(28)`));
  F.forEach((f, j) => L.push(`lfd ${f}, ${(R.length + j) * 8}(28)`));
  L.push(`ld 29, ${(R.length + F.length) * 8}(28)`, 'mtcrf 255, 29');
  L.push(`ld 29, ${(R.length + F.length + 1) * 8}(28)`, 'mtxer 29');
  L.push(`ld 29, ${(R.length + F.length + 2) * 8}(28)`, 'mtctr 29');
  L.push(`addi 28, 28, ${REC * 8}`);
  if (c.pre) L.push(c.pre);
  L.push(c.asm);
  if (c.post) L.push(c.post);
  // despejo
  R.forEach((r, j) => L.push(`std ${r}, ${j * 8}(27)`));
  F.forEach((f, j) => L.push(`stfd ${f}, ${(R.length + j) * 8}(27)`));
  L.push('mfcr 29', `std 29, ${(R.length + F.length) * 8}(27)`);
  L.push('mfxer 29', `std 29, ${(R.length + F.length + 1) * 8}(27)`);
  L.push('mfctr 29', `std 29, ${(R.length + F.length + 2) * 8}(27)`);
  for (let k = 0; k < 16; k++) L.push(`ld 29, ${k * 8 - 64}(31)`, `std 29, ${(R.length + F.length + 3 + k) * 8}(27)`);
  L.push(`addi 27, 27, ${(R.length + F.length + 3 + 16) * 8}`);
  s += '  ' + L.join('\n  ') + '\n';
});
s += `
  # write(1, out, tamanho)
  lis 4, out@ha
  addi 4, 4, out@l
  subf 5, 4, 27
  li 3, 1
  li 0, 4
  sc
  li 3, 0
  li 0, 1
  sc

  .data
  .p2align 4
scratch:
`;
for (let k = 0; k < 16; k++) s += `  .quad 0x${(rnd64()).toString(16)}\n`;
s += '  .p2align 3\ntable:\n';
for (const v of table) s += `  .quad 0x${v.toString(16)}\n`;
s += `  .bss\n  .p2align 4\nout:\n  .space ${N * (R.length + F.length + 3 + 16) * 8}\n`;

writeFileSync(outS, s);
writeFileSync(outJson, JSON.stringify({ R, F, cases }));
