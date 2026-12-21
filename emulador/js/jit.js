// Recompilador dinâmico: traduz blocos de código PowerPC para JavaScript.
//
// O iOS não deixa apps nem páginas gerarem código de máquina, mas o próprio
// Safari compila JavaScript para código nativo. Então cada bloco básico do
// jogo (sequência de instruções até um desvio) vira uma função JavaScript,
// que o Safari otimiza como qualquer outro código. Instruções sem tradução
// especial chamam o interpretador (cpu.exec) dentro do bloco.

import { fma, fmas } from './fma.js';
import { mulhu, mulhs } from './cpu.js';

const MAX_BLOCK = 96;
const H = (v) => '0x' + (v >>> 0).toString(16);

// Funções auxiliares puras usadas pelo código gerado (K.*).
const K = {
  lo: 0,
  ca: 0,
  // deslocamento aritmético de 64 bits; devolve a parte alta, parte baixa e
  // carry ficam em K.lo e K.ca (mesmas regras de cpu.sar64)
  sar64(h, l, n) {
    const neg = (h | 0) < 0;
    if (n >= 64) {
      K.ca = neg && (h !== 0 || l !== 0) ? 1 : 0;
      K.lo = neg ? 0xFFFFFFFF : 0;
      return neg ? 0xFFFFFFFF : 0;
    }
    let lost = false;
    if (n > 0) {
      if (n >= 32) lost = l !== 0 || (n > 32 && (h & ((1 << (n - 32)) - 1)) !== 0);
      else lost = (l & ((1 << n) - 1)) !== 0;
    }
    K.ca = neg && lost ? 1 : 0;
    if (n === 0) { K.lo = l; return h; }
    if (n >= 32) { K.lo = ((h | 0) >> (n - 32)) >>> 0; return neg ? 0xFFFFFFFF : 0; }
    K.lo = ((l >>> n) | (h << (32 - n))) >>> 0;
    return ((h | 0) >> n) >>> 0;
  },
};

// Métodos da CPU que o código gerado pode chamar sem mexer nos registradores
// inteiros nem no CR (só memória e ponto flutuante).
const NEUTRAL = new Set(['setFW', 'fHiW', 'fLoW', 'lfs', 'stfs', 'fres', 'isNaNReg', 'mulhs', 'mulhu', 'toInt32', 'toInt64']);

function closeParen(src, i) {
  let depth = 0;
  for (let k = i; k < src.length; k++) {
    const ch = src[k];
    if (ch === '(') depth++;
    else if (ch === ')' && --depth === 0) return k;
  }
  throw new Error('parênteses desbalanceados no bloco');
}

function stmtEnd(src, i) {
  let depth = 0;
  for (let k = i; k < src.length; k++) {
    const ch = src[k];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === ';' && depth === 0) return k;
  }
  throw new Error('fim de instrução não encontrado no bloco');
}

// Reescreve o corpo de um bloco para guardar os registradores inteiros e o
// CR em variáveis locais (que o compilador JavaScript mantém em registradores
// da máquina) e só gravá-los de volta na CPU na saída do bloco ou antes de
// chamar o interpretador.
export function localize(body) {
  // CR0 de forma direta, sem chamar c.cr0()
  let src = body.replace(/c\.cr0\((\d+)\)/g, (_, n) =>
    `cr = ((cr & 0x0fffffff) | ((((hi[${n}] | 0) < 0 ? 8 : (hi[${n}] !== 0 || lo[${n}] !== 0) ? 4 : 2) | c.so) << 28)) >>> 0`);
  // escritas: lo[N] = expr;  ->  rlN = (expr) >>> 0;
  const written = new Set();
  const used = new Set();
  let out = '';
  let i = 0;
  const wre = /(lo|hi)\[(\d+)\] = (?!=)/g;
  for (let mt; (mt = wre.exec(src));) {
    const n = +mt[2];
    written.add(n);
    const start = mt.index + mt[0].length;
    const end = stmtEnd(src, start);
    out += src.slice(i, mt.index) + `${mt[1] === 'lo' ? 'rl' : 'rh'}${n} = (${src.slice(start, end)}) >>> 0`;
    i = end;
    wre.lastIndex = end;
  }
  src = out + src.slice(i);
  // leituras
  src = src.replace(/(lo|hi)\[(\d+)\]/g, (_, w, n) => {
    used.add(+n);
    return (w === 'lo' ? 'rl' : 'rh') + n;
  });
  for (const n of written) used.add(n);
  src = src.replace(/c\.cr(?![\w])/g, 'cr');
  const regs = [...used].sort((a, b) => a - b);
  const wregs = [...written].sort((a, b) => a - b);
  const flush = wregs.map((n) => `lo[${n}] = rl${n}, hi[${n}] = rh${n}`).concat('c.cr = cr').join(', ');
  const reload = regs.map((n) => `rl${n} = lo[${n}], rh${n} = hi[${n}]`).concat('cr = c.cr').join(', ');
  // chamadas que podem ler ou mudar registradores: sincroniza antes e depois
  out = '';
  i = 0;
  const cre = /c\.(\w+)\(/g;
  for (let mt; (mt = cre.exec(src));) {
    const name = mt[1];
    if (NEUTRAL.has(name)) continue;
    const end = closeParen(src, mt.index + mt[0].length - 1) + 1;
    const call = src.slice(mt.index, end);
    out += src.slice(i, mt.index);
    out += name === 'condOk' ? `(c.cr = cr, ${call})` : `(${flush}, ${call}, ${reload})`;
    i = end;
    cre.lastIndex = end;
  }
  src = out + src.slice(i);
  // saídas do bloco: um único ponto grava tudo de volta
  src = src.replace(/return ([^;]+);/g, '{ npc = $1; break out; }');
  const decl = regs.map((n) => `rl${n} = lo[${n}], rh${n} = hi[${n}]`).concat('cr = c.cr').join(', ');
  const wb = wregs.map((n) => `lo[${n}] = rl${n}; hi[${n}] = rh${n};`).concat('c.cr = cr;').join(' ');
  return `let npc = 0, ${decl};\nout: {\n${src}\n}\n${wb}\nreturn npc;`;
}

function mask32(a, b) {
  return ((0xFFFFFFFF >>> a) & (0xFFFFFFFF << (31 - b))) >>> 0;
}

function mask64(mb, me) {
  let mH, mL;
  if (mb <= me) {
    mH = mb <= 31 ? mask32(mb, Math.min(me, 31)) : 0;
    mL = me >= 32 ? mask32(Math.max(mb, 32) - 32, me - 32) : 0;
  } else {
    const aH = mb <= 31 ? mask32(mb, 31) : 0;
    const aL = mask32(Math.max(mb, 32) - 32, 31);
    const bH = mask32(0, Math.min(me, 31));
    const bL = me >= 32 ? mask32(0, me - 32) : 0;
    mH = (aH | bH) >>> 0;
    mL = (aL | bL) >>> 0;
  }
  return [mH, mL];
}

export function jitAvailable() {
  try {
    return new Function('return 7')() === 7;
  } catch {
    return false;
  }
}

export class JIT {
  constructor(cpu) {
    this.cpu = cpu;
    this.mem = cpu.mem;
    this.pages = new Map(); // página de 4 KB -> Map(pc -> bloco)
    this.blocks = 0;
    this.compiledInstr = 0;
    this.fallbacks = new Map(); // instruções que caem no interpretador (estatística)
    this.locals = true; // registradores em variáveis locais dentro do bloco
    this.mem.onCodeWrite = (a) => this.invalidate(a);
  }

  reset() {
    for (const [p, page] of this.pages) {
      this.mem.code[p] = 0;
      for (const b of page.values()) b.valid = false;
    }
    this.pages.clear();
    this.blocks = 0;
    this.compiledInstr = 0;
  }

  invalidate(a) {
    const p = a >>> 12;
    const page = this.pages.get(p);
    if (!page) return;
    for (const b of page.values()) b.valid = false;
    this.pages.delete(p);
    this.mem.code[p] = 0;
  }

  lookup(pc) {
    const page = this.pages.get(pc >>> 12);
    let b = page && page.get(pc);
    if (!b) b = this.compile(pc);
    return b;
  }

  // Executa até ~n instruções usando blocos compilados.
  run(n) {
    const cpu = this.cpu;
    let done = 0;
    cpu.stopReq = false;
    try {
      // encadeamento: cada bloco lembra o último sucessor, e assim a maioria
      // dos saltos não precisa procurar no mapa de blocos
      let prev = null;
      while (done < n && !cpu.halted && !cpu.stopReq) {
        const pc = cpu.pc;
        let b;
        if (prev !== null && prev.nextPc === pc && prev.next.valid) b = prev.next;
        else {
          b = this.lookup(pc);
          if (prev !== null) { prev.nextPc = pc; prev.next = b; }
        }
        cpu.pc = b.fn(cpu);
        done += b.n;
        prev = b;
      }
    } catch (e) {
      if (e && e.pc !== undefined) cpu.pc = e.pc >>> 0;
      cpu.icount += done;
      throw e;
    }
    cpu.icount += done;
    return done;
  }

  compile(start) {
    const mem = this.mem;
    const lines = [];
    let pc = start;
    let n = 0;
    let ended = false;
    const pageEnd = (((start >>> 12) + 1) * 4096);
    while (n < MAX_BLOCK && !ended) {
      if (pc >= pageEnd && n > 0) {
        lines.push(`return ${H(pc)};`);
        break;
      }
      const ins = mem.r32(pc);
      const r = this.gen(ins, pc);
      lines.push(`// ${H(pc)}: ${H(ins)}`);
      lines.push(r.code);
      n++;
      if (r.end) ended = true;
      pc = (pc + 4) >>> 0;
    }
    if (!ended && n === MAX_BLOCK) lines.push(`return ${H(pc)};`);
    const body = `"use strict";
const hi = c.hi, lo = c.lo, m = c.mem, f = c.f;
let t = 0, u = 0, s = 0, x = 0, y = 0;
${this.locals ? localize(lines.join('\n')) : lines.join('\n')}`;
    let fn;
    try {
      fn = new Function('fma', 'fmas', 'mulhu', 'mulhs', 'K', 'return function bloco(c) {\n' + body + '\n};')(fma, fmas, mulhu, mulhs, K);
    } catch (e) {
      throw new Error('Falha ao compilar bloco em ' + H(start) + ': ' + e.message);
    }
    const block = { fn, n, start, end: pc, src: body, valid: true, nextPc: -1, next: null };
    const p = start >>> 12;
    let page = this.pages.get(p);
    if (!page) { page = new Map(); this.pages.set(p, page); }
    page.set(start, block);
    // marca as páginas de 4 KB que contêm este código
    for (let a = start >>> 12; a <= ((pc - 1) >>> 12); a++) mem.code[a] = 1;
    this.blocks++;
    this.compiledInstr += n;
    return block;
  }

  fallback(ins, pc, end) {
    const op = ins >>> 26;
    const key = op === 31 ? '31/' + ((ins >>> 1) & 0x3FF) : op === 19 ? '19/' + ((ins >>> 1) & 0x3FF) : op === 63 ? '63/' + ((ins >>> 1) & 0x3FF) : String(op);
    this.fallbacks.set(key, (this.fallbacks.get(key) || 0) + 1);
    if (end) {
      // instruções que podem mudar o fluxo (sc, trap, rfi): o interpretador
      // decide o próximo endereço em c.npc
      return { code: `c.pc = ${H(pc)}; c.npc = ${H(pc + 4)}; c.exec(${H(ins)}, ${H(pc)}); return c.npc;`, end: true };
    }
    return { code: `c.exec(${H(ins)}, ${H(pc)});` };
  }

  // Gera o JavaScript de uma instrução. Retorna { code, end }.
  gen(ins, pc) {
    const op = ins >>> 26;
    const d = (ins >>> 21) & 31, a = (ins >>> 16) & 31, b = (ins >>> 11) & 31;
    const simm = (ins << 16) >> 16;
    const uimm = ins & 0xFFFF;
    const sH = simm < 0 ? '0xffffffff' : '0';
    const next = H(pc + 4);
    const rc = ins & 1;
    const cr0 = (r) => (rc ? ` c.cr0(${r});` : '');
    // soma de 64 bits: rD = (aH:aL) + (bH:bL) + cin, com carry opcional em c.ca
    const add = (dst, aH, aL, bH, bL, cin, carry) =>
      `s = ${aL} + ${bL}${cin ? ' + ' + cin : ''}; x = ${aH} + ${bH} + (s > 4294967295 ? 1 : 0); lo[${dst}] = s; hi[${dst}] = x;` +
      (carry ? ' c.ca = x > 4294967295 ? 1 : 0;' : '');
    const crf = (field, expr) => {
      const sh = 28 - 4 * field;
      return `c.cr = ((c.cr & ${H(~(0xF << sh))}) | ((${expr}) << ${sh})) >>> 0;`;
    };
    // condição de desvio (BO, BI) em linha: decrementa o CTR quando pedido
    const cond = (BO, BI, useCtr) => {
      const dec = useCtr && !(BO & 4);
      const pre = dec ? 'if (c.ctr === 0) { c.ctr = 0xffffffff; c.ctrH = (c.ctrH - 1) >>> 0; } else c.ctr = c.ctr - 1; ' : '';
      const parts = [];
      if (!(BO & 4)) parts.push((BO & 2) ? '(c.ctr === 0 && c.ctrH === 0)' : '(c.ctr !== 0 || c.ctrH !== 0)');
      if (!(BO & 16)) parts.push((BO & 8) ? `((c.cr >>> ${31 - BI}) & 1) === 1` : `((c.cr >>> ${31 - BI}) & 1) === 0`);
      return { pre, expr: parts.length ? parts.join(' && ') : 'true' };
    };

    switch (op) {
      case 14: // addi
        if (a === 0) return { code: `lo[${d}] = ${simm}; hi[${d}] = ${sH};` };
        return { code: add(d, `hi[${a}]`, `lo[${a}]`, sH, H(simm >>> 0)) };
      case 15: { // addis
        const v = ins << 16;
        const vH = v < 0 ? '0xffffffff' : '0';
        if (a === 0) return { code: `lo[${d}] = ${H(v >>> 0)}; hi[${d}] = ${vH};` };
        return { code: add(d, `hi[${a}]`, `lo[${a}]`, vH, H(v >>> 0)) };
      }
      case 12: case 13: // addic, addic.
        return { code: add(d, `hi[${a}]`, `lo[${a}]`, sH, H(simm >>> 0), 0, true) + (op === 13 ? ` c.cr0(${d});` : '') };
      case 8: // subfic
        return { code: `t = (~hi[${a}]) >>> 0; u = (~lo[${a}]) >>> 0; ` + add(d, 't', 'u', sH, H(simm >>> 0), '1', true) };
      case 7: // mulli
        return { code: `t = lo[${a}]; x = (mulhu(t, ${H(simm >>> 0)}) + Math.imul(hi[${a}], ${simm})${simm < 0 ? ' - t' : ''}) >>> 0; lo[${d}] = Math.imul(t, ${simm}); hi[${d}] = x;` };
      case 10: { // cmpli
        const L = d & 1;
        if (L) return { code: crf(d >>> 2, `(hi[${a}] !== 0 ? 4 : (lo[${a}] < ${uimm} ? 8 : lo[${a}] > ${uimm} ? 4 : 2)) | c.so`) };
        return { code: `t = lo[${a}]; ` + crf(d >>> 2, `(t < ${uimm} ? 8 : t > ${uimm} ? 4 : 2) | c.so`) };
      }
      case 11: { // cmpi
        const L = d & 1;
        if (L) {
          const sh = simm >> 31;
          return { code: `t = hi[${a}] | 0; u = lo[${a}]; ` + crf(d >>> 2, `(t !== ${sh} ? (t < ${sh} ? 8 : 4) : (u < ${simm >>> 0} ? 8 : u > ${simm >>> 0} ? 4 : 2)) | c.so`) };
        }
        return { code: `t = lo[${a}] | 0; ` + crf(d >>> 2, `(t < ${simm} ? 8 : t > ${simm} ? 4 : 2) | c.so`) };
      }
      case 24: return { code: `lo[${a}] = lo[${d}] | ${uimm}; hi[${a}] = hi[${d}];` };
      case 25: return { code: `lo[${a}] = lo[${d}] | ${H(uimm << 16)}; hi[${a}] = hi[${d}];` };
      case 26: return { code: `lo[${a}] = lo[${d}] ^ ${uimm}; hi[${a}] = hi[${d}];` };
      case 27: return { code: `lo[${a}] = lo[${d}] ^ ${H(uimm << 16)}; hi[${a}] = hi[${d}];` };
      case 28: return { code: `lo[${a}] = lo[${d}] & ${uimm}; hi[${a}] = 0; c.cr0(${a});` };
      case 29: return { code: `lo[${a}] = lo[${d}] & ${H(uimm << 16)}; hi[${a}] = 0; c.cr0(${a});` };
      case 21: { // rlwinm
        const sh = b, mb = (ins >>> 6) & 31, me = (ins >>> 1) & 31;
        const rot = sh === 0 ? `t = lo[${d}];` : `t = lo[${d}]; t = ((t << ${sh}) | (t >>> ${32 - sh})) >>> 0;`;
        if (mb <= me) return { code: `${rot} lo[${a}] = t & ${H(mask32(mb, me))}; hi[${a}] = 0;` + cr0(a) };
        return { code: `${rot} lo[${a}] = t & ${H(mask32(0, me) | mask32(mb, 31))}; hi[${a}] = t;` + cr0(a) };
      }
      case 20: { // rlwimi
        const sh = b, mb = (ins >>> 6) & 31, me = (ins >>> 1) & 31;
        const rot = sh === 0 ? `t = lo[${d}];` : `t = lo[${d}]; t = ((t << ${sh}) | (t >>> ${32 - sh})) >>> 0;`;
        if (mb <= me) {
          const m = mask32(mb, me);
          return { code: `${rot} lo[${a}] = (t & ${H(m)}) | (lo[${a}] & ${H(~m)});` + cr0(a) };
        }
        const m = (mask32(0, me) | mask32(mb, 31)) >>> 0;
        return { code: `${rot} lo[${a}] = (t & ${H(m)}) | (lo[${a}] & ${H(~m)}); hi[${a}] = t;` + cr0(a) };
      }
      case 30: { // rldicl, rldicr, rldic (constantes)
        const xo = (ins >>> 2) & 7;
        if (xo > 3) return this.fallback(ins, pc);
        const mbf = ((ins >>> 6) & 0x1F) | (ins & 0x20);
        const sh = b | ((ins & 2) << 4);
        const [mH, mL] = xo === 0 ? mask64(mbf, 63) : xo === 1 ? mask64(0, mbf) : mask64(mbf, 63 - sh);
        if (xo === 3) { // rldimi
          let n3 = sh, sa3 = `hi[${d}]`, sb3 = `lo[${d}]`;
          if (n3 >= 32) { [sa3, sb3] = [sb3, sa3]; n3 -= 32; }
          const rot3 = n3 === 0
            ? `x = ${sa3}; y = ${sb3};`
            : `t = ${sa3}; u = ${sb3}; x = ((t << ${n3}) | (u >>> ${32 - n3})) >>> 0; y = ((u << ${n3}) | (t >>> ${32 - n3})) >>> 0;`;
          return { code: `${rot3} hi[${a}] = (x & ${H(mH)}) | (hi[${a}] & ${H(~mH)}); lo[${a}] = (y & ${H(mL)}) | (lo[${a}] & ${H(~mL)});` + cr0(a) };
        }
        let n = sh, sa = `hi[${d}]`, sb = `lo[${d}]`;
        if (n >= 32) { [sa, sb] = [sb, sa]; n -= 32; }
        const rot = n === 0
          ? `x = ${sa}; y = ${sb};`
          : `t = ${sa}; u = ${sb}; x = ((t << ${n}) | (u >>> ${32 - n})) >>> 0; y = ((u << ${n}) | (t >>> ${32 - n})) >>> 0;`;
        return { code: `${rot} hi[${a}] = x & ${H(mH)}; lo[${a}] = y & ${H(mL)};` + cr0(a) };
      }
      case 16: { // bc
        const bd = ((ins << 16) >> 16) & ~3;
        const target = H((ins & 2) ? bd : pc + bd);
        const link = (ins & 1) ? `c.lr = ${next}; c.lrH = 0; ` : '';
        const BO = d, BI = a;
        if ((BO & 0x14) === 0x14) return { code: `${link}return ${target};`, end: true };
        const k = cond(BO, BI, true);
        return { code: `${k.pre}${link}if (${k.expr}) return ${target}; return ${next};`, end: true };
      }
      case 18: { // b
        const li = ((ins << 6) >> 6) & ~3;
        const target = H((ins & 2) ? li : pc + li);
        const link = (ins & 1) ? `c.lr = ${next}; c.lrH = 0; ` : '';
        return { code: `${link}return ${target};`, end: true };
      }
      case 19: {
        const xo = (ins >>> 1) & 0x3FF;
        const link = (ins & 1) ? `c.lr = ${next}; c.lrH = 0; ` : '';
        if (xo === 16) { // bclr
          if ((d & 0x14) === 0x14) return { code: `t = (c.lr & 0xfffffffc) >>> 0; ${link}return t;`, end: true };
          const k = cond(d, a, true);
          return { code: `t = (c.lr & 0xfffffffc) >>> 0; ${k.pre}u = ${k.expr} ? 1 : 0; ${link}return u ? t : ${next};`, end: true };
        }
        if (xo === 528) { // bcctr
          if ((d & 0x14) === 0x14) return { code: `${link}return (c.ctr & 0xfffffffc) >>> 0;`, end: true };
          const k = cond(d, a, false);
          return { code: `u = ${k.expr} ? 1 : 0; ${link}return u ? (c.ctr & 0xfffffffc) >>> 0 : ${next};`, end: true };
        }
        if (xo === 150) return { code: '' }; // isync
        if (xo === 0) { // mcrf
          const df = d >>> 2, sf = a >>> 2;
          return { code: `t = (c.cr >>> ${28 - 4 * sf}) & 15; ` + crf(df, 't') };
        }
        const CROPS = {
          33: (A, B) => `(~(${A} | ${B})) & 1`, 129: (A, B) => `(${A} & ~${B}) & 1`, 193: (A, B) => `${A} ^ ${B}`,
          225: (A, B) => `(~(${A} & ${B})) & 1`, 257: (A, B) => `${A} & ${B}`, 289: (A, B) => `(~(${A} ^ ${B})) & 1`,
          417: (A, B) => `(${A} | ~${B}) & 1`, 449: (A, B) => `${A} | ${B}`,
        };
        if (CROPS[xo]) {
          const sh = 31 - d;
          const e = CROPS[xo]('t', 'u');
          return { code: `t = (c.cr >>> ${31 - a}) & 1; u = (c.cr >>> ${31 - b}) & 1; x = ${e}; c.cr = ((c.cr & ${H(~(1 << sh))}) | (x << ${sh})) >>> 0;` };
        }
        if (xo === 18 || xo === 50) return this.fallback(ins, pc, true);
        return this.fallback(ins, pc);
      }
      case 17: case 2: case 3: // sc, tdi, twi
        return this.fallback(ins, pc, true);

      // carregamentos e gravações
      case 32: case 33: case 34: case 35: case 40: case 41: case 42: case 43: {
        const upd = op & 1;
        const ea = (a === 0 && !upd) ? `${simm >>> 0}` : `(lo[${a}] + ${simm}) >>> 0`;
        const rd = op < 34 ? 'm.r32(t)' : op < 36 ? 'm.r8(t)' : 'm.r16(t)';
        const updc = upd ? ' ' + add(a, `hi[${a}]`, `lo[${a}]`, sH, H(simm >>> 0)) : '';
        if (op === 42 || op === 43) return { code: `t = ${ea}; u = (m.r16(t) << 16) >> 16;${updc} lo[${d}] = u; hi[${d}] = u < 0 ? 0xffffffff : 0;` };
        return { code: `t = ${ea}; u = ${rd};${updc} lo[${d}] = u; hi[${d}] = 0;` };
      }
      case 36: case 37: case 38: case 39: case 44: case 45: {
        const upd = op & 1;
        const ea = (a === 0 && !upd) ? `${simm >>> 0}` : `(lo[${a}] + ${simm}) >>> 0`;
        const wr = op < 38 ? `m.w32(t, lo[${d}])` : op < 40 ? `m.w8(t, lo[${d}] & 255)` : `m.w16(t, lo[${d}] & 65535)`;
        const updc = upd ? ' ' + add(a, `hi[${a}]`, `lo[${a}]`, sH, H(simm >>> 0)) : '';
        return { code: `t = ${ea}; ${wr};${updc}` };
      }
      case 58: { // ld, ldu, lwa
        const x = ins & 3, ds = simm & ~3;
        const dsH = ds < 0 ? '0xffffffff' : '0';
        const ea = (a === 0 && x !== 1) ? `${ds >>> 0}` : `(lo[${a}] + ${ds}) >>> 0`;
        if (x === 0) return { code: `t = ${ea}; x = m.r32(t); y = m.r32((t + 4) >>> 0); hi[${d}] = x; lo[${d}] = y;` };
        if (x === 1) return { code: `t = ${ea}; u = m.r32(t); y = m.r32((t + 4) >>> 0); ${add(a, `hi[${a}]`, `lo[${a}]`, dsH, H(ds >>> 0))} hi[${d}] = u; lo[${d}] = y;` };
        if (x === 2) return { code: `t = ${ea}; u = m.r32(t); lo[${d}] = u; hi[${d}] = (u | 0) < 0 ? 0xffffffff : 0;` };
        return this.fallback(ins, pc);
      }
      case 62: { // std, stdu
        const x = ins & 3, ds = simm & ~3;
        const dsH = ds < 0 ? '0xffffffff' : '0';
        const ea = (a === 0 && x === 0) ? `${ds >>> 0}` : `(lo[${a}] + ${ds}) >>> 0`;
        if (x === 0) return { code: `t = ${ea}; m.w32(t, hi[${d}]); m.w32((t + 4) >>> 0, lo[${d}]);` };
        if (x === 1) return { code: `t = ${ea}; m.w32(t, hi[${d}]); m.w32((t + 4) >>> 0, lo[${d}]); ${add(a, `hi[${a}]`, `lo[${a}]`, dsH, H(ds >>> 0))}` };
        return this.fallback(ins, pc);
      }
      case 49: case 51: case 53: case 55: { // lfsu, lfdu, stfsu, stfdu
        if (a === 0) return this.fallback(ins, pc);
        const updc = add(a, `hi[${a}]`, `lo[${a}]`, sH, H(simm >>> 0));
        const ea = `t = (lo[${a}] + ${simm}) >>> 0;`;
        if (op === 49) return { code: `${ea} c.lfs(${d}, t); ${updc}` };
        if (op === 51) return { code: `${ea} c.setFW(${d}, m.r32(t), m.r32((t + 4) >>> 0)); ${updc}` };
        if (op === 53) return { code: `${ea} c.stfs(${d}, t); ${updc}` };
        return { code: `${ea} m.w32(t, c.fHiW(${d})); m.w32((t + 4) >>> 0, c.fLoW(${d})); ${updc}` };
      }
      case 50: // lfd
        if (a === 0) return this.fallback(ins, pc);
        return { code: `t = (lo[${a}] + ${simm}) >>> 0; c.setFW(${d}, m.r32(t), m.r32((t + 4) >>> 0));` };
      case 54: // stfd
        if (a === 0) return this.fallback(ins, pc);
        return { code: `t = (lo[${a}] + ${simm}) >>> 0; m.w32(t, c.fHiW(${d})); m.w32((t + 4) >>> 0, c.fLoW(${d}));` };
      case 48: // lfs
        if (a === 0) return this.fallback(ins, pc);
        return { code: `c.lfs(${d}, (lo[${a}] + ${simm}) >>> 0);` };
      case 52: // stfs
        if (a === 0) return this.fallback(ins, pc);
        return { code: `c.stfs(${d}, (lo[${a}] + ${simm}) >>> 0);` };
      case 31: return this.gen31(ins, pc, d, a, b);
      case 59: case 63: return this.genFP(ins, pc, op, d, a, b);
      default:
        return this.fallback(ins, pc);
    }
  }

  gen31(ins, pc, d, a, b) {
    const xo = (ins >>> 1) & 0x3FF;
    const rc = ins & 1;
    const cr0 = (r) => (rc ? ` c.cr0(${r});` : '');
    const H2 = H;
    const logic = (exprH, exprL) => ({ code: `x = ${exprH}; y = ${exprL}; hi[${a}] = x; lo[${a}] = y;` + cr0(a) });
    const eaX = (upd) => (a === 0 && !upd) ? `lo[${b}]` : `(lo[${a}] + lo[${b}]) >>> 0`;
    const updX = `s = lo[${a}] + lo[${b}]; x = hi[${a}] + hi[${b}] + (s > 4294967295 ? 1 : 0); lo[${a}] = s; hi[${a}] = x;`;
    const crf = (field, expr) => {
      const sh = 28 - 4 * field;
      return `c.cr = ((c.cr & ${H2(~(0xF << sh))}) | ((${expr}) << ${sh})) >>> 0;`;
    };
    switch (xo) {
      case 28: return logic(`hi[${d}] & hi[${b}]`, `lo[${d}] & lo[${b}]`);
      case 60: return logic(`hi[${d}] & ~hi[${b}]`, `lo[${d}] & ~lo[${b}]`);
      case 124: return logic(`~(hi[${d}] | hi[${b}])`, `~(lo[${d}] | lo[${b}])`);
      case 284: return logic(`~(hi[${d}] ^ hi[${b}])`, `~(lo[${d}] ^ lo[${b}])`);
      case 316: return logic(`hi[${d}] ^ hi[${b}]`, `lo[${d}] ^ lo[${b}]`);
      case 412: return logic(`hi[${d}] | ~hi[${b}]`, `lo[${d}] | ~lo[${b}]`);
      case 444: return logic(`hi[${d}] | hi[${b}]`, `lo[${d}] | lo[${b}]`);
      case 476: return logic(`~(hi[${d}] & hi[${b}])`, `~(lo[${d}] & lo[${b}])`);
      case 922: return { code: `u = (lo[${d}] << 16) >> 16; lo[${a}] = u; hi[${a}] = u < 0 ? 0xffffffff : 0;` + cr0(a) };
      case 954: return { code: `u = (lo[${d}] << 24) >> 24; lo[${a}] = u; hi[${a}] = u < 0 ? 0xffffffff : 0;` + cr0(a) };
      case 986: return { code: `u = lo[${d}]; lo[${a}] = u; hi[${a}] = (u | 0) < 0 ? 0xffffffff : 0;` + cr0(a) };
      case 26: return { code: `lo[${a}] = Math.clz32(lo[${d}]); hi[${a}] = 0;` + cr0(a) };
      case 58: return { code: `t = hi[${d}]; lo[${a}] = t !== 0 ? Math.clz32(t) : 32 + Math.clz32(lo[${d}]); hi[${a}] = 0;` + cr0(a) };
      case 27: // sld
        return { code: `u = lo[${b}] & 127; t = hi[${d}]; s = lo[${d}]; if (u & 64) { x = 0; y = 0; } else if (u === 0) { x = t; y = s; } else if (u >= 32) { x = s << (u - 32); y = 0; } else { x = (t << u) | (s >>> (32 - u)); y = s << u; } hi[${a}] = x; lo[${a}] = y;` + cr0(a) };
      case 539: // srd
        return { code: `u = lo[${b}] & 127; t = hi[${d}]; s = lo[${d}]; if (u & 64) { x = 0; y = 0; } else if (u === 0) { x = t; y = s; } else if (u >= 32) { x = 0; y = t >>> (u - 32); } else { x = t >>> u; y = (s >>> u) | (t << (32 - u)); } hi[${a}] = x; lo[${a}] = y;` + cr0(a) };
      case 792: // sraw
        return { code: `u = lo[${b}] & 63; t = lo[${d}] | 0; if (u & 32) { x = t < 0 ? -1 : 0; c.ca = t < 0 ? 1 : 0; } else { x = t >> u; c.ca = (t < 0 && u > 0 && (t & ((1 << u) - 1)) !== 0) ? 1 : 0; } lo[${a}] = x; hi[${a}] = x < 0 ? 0xffffffff : 0;` + cr0(a) };
      case 794: // srad
        return { code: `x = K.sar64(hi[${d}], lo[${d}], lo[${b}] & 127); c.ca = K.ca; hi[${a}] = x; lo[${a}] = K.lo;` + cr0(a) };
      case 826: case 827: { // sradi
        const n = b | ((ins & 2) << 4);
        return { code: `x = K.sar64(hi[${d}], lo[${d}], ${n}); c.ca = K.ca; hi[${a}] = x; lo[${a}] = K.lo;` + cr0(a) };
      }
      case 144: { // mtcrf
        const fxm = (ins >>> 12) & 0xFF;
        let mk = 0;
        for (let i = 0; i < 8; i++) if (fxm & (0x80 >>> i)) mk |= 0xF << (28 - 4 * i);
        return { code: `c.cr = ((lo[${d}] & ${H(mk)}) | (c.cr & ${H(~mk)})) >>> 0;` };
      }
      case 24: return { code: `u = lo[${b}] & 63; lo[${a}] = u & 32 ? 0 : lo[${d}] << u; hi[${a}] = 0;` + cr0(a) };
      case 536: return { code: `u = lo[${b}] & 63; lo[${a}] = u & 32 ? 0 : lo[${d}] >>> u; hi[${a}] = 0;` + cr0(a) };
      case 824: { // srawi
        const n = b;
        if (n === 0) return { code: `u = lo[${d}] | 0; lo[${a}] = u; hi[${a}] = u < 0 ? 0xffffffff : 0; c.ca = 0;` + cr0(a) };
        return { code: `u = lo[${d}] | 0; c.ca = (u < 0 && (u & ${H2((1 << n) - 1)}) !== 0) ? 1 : 0; u = u >> ${n}; lo[${a}] = u; hi[${a}] = u < 0 ? 0xffffffff : 0;` + cr0(a) };
      }
      case 0: case 32: { // cmp, cmpl
        const field = d >>> 2, L = d & 1;
        if (!L) {
          if (xo === 0) return { code: `t = lo[${a}] | 0; u = lo[${b}] | 0; ` + crf(field, `(t < u ? 8 : t > u ? 4 : 2) | c.so`) };
          return { code: `t = lo[${a}]; u = lo[${b}]; ` + crf(field, `(t < u ? 8 : t > u ? 4 : 2) | c.so`) };
        }
        if (xo === 0) return { code: `t = hi[${a}] | 0; u = hi[${b}] | 0; x = lo[${a}]; y = lo[${b}]; ` + crf(field, `(t !== u ? (t < u ? 8 : 4) : (x < y ? 8 : x > y ? 4 : 2)) | c.so`) };
        return { code: `t = hi[${a}]; u = hi[${b}]; x = lo[${a}]; y = lo[${b}]; ` + crf(field, `(t !== u ? (t < u ? 8 : 4) : (x < y ? 8 : x > y ? 4 : 2)) | c.so`) };
      }
      case 339: { // mfspr
        const spr = ((ins >>> 16) & 0x1F) | (((ins >>> 11) & 0x1F) << 5);
        if (spr === 8) return { code: `lo[${d}] = c.lr; hi[${d}] = c.lrH;` };
        if (spr === 9) return { code: `lo[${d}] = c.ctr; hi[${d}] = c.ctrH;` };
        return this.fallback(ins, pc);
      }
      case 467: { // mtspr
        const spr = ((ins >>> 16) & 0x1F) | (((ins >>> 11) & 0x1F) << 5);
        if (spr === 8) return { code: `c.lr = lo[${d}]; c.lrH = hi[${d}];` };
        if (spr === 9) return { code: `c.ctr = lo[${d}]; c.ctrH = hi[${d}];` };
        return this.fallback(ins, pc);
      }
      case 19: return { code: `lo[${d}] = c.cr; hi[${d}] = 0;` };
      case 23: case 55: return { code: `t = ${eaX(xo === 55)}; u = m.r32(t);${xo === 55 ? ' ' + updX : ''} lo[${d}] = u; hi[${d}] = 0;` };
      case 87: case 119: return { code: `t = ${eaX(xo === 119)}; u = m.r8(t);${xo === 119 ? ' ' + updX : ''} lo[${d}] = u; hi[${d}] = 0;` };
      case 279: case 311: return { code: `t = ${eaX(xo === 311)}; u = m.r16(t);${xo === 311 ? ' ' + updX : ''} lo[${d}] = u; hi[${d}] = 0;` };
      case 343: return { code: `t = ${eaX(false)}; u = (m.r16(t) << 16) >> 16; lo[${d}] = u; hi[${d}] = u < 0 ? 0xffffffff : 0;` };
      case 21: return { code: `t = ${eaX(false)}; x = m.r32(t); y = m.r32((t + 4) >>> 0); hi[${d}] = x; lo[${d}] = y;` };
      case 151: case 183: return { code: `t = ${eaX(xo === 183)}; m.w32(t, lo[${d}]);${xo === 183 ? ' ' + updX : ''}` };
      case 215: case 247: return { code: `t = ${eaX(xo === 247)}; m.w8(t, lo[${d}] & 255);${xo === 247 ? ' ' + updX : ''}` };
      case 407: case 439: return { code: `t = ${eaX(xo === 439)}; m.w16(t, lo[${d}] & 65535);${xo === 439 ? ' ' + updX : ''}` };
      case 149: return { code: `t = ${eaX(false)}; m.w32(t, hi[${d}]); m.w32((t + 4) >>> 0, lo[${d}]);` };
      case 599: return { code: `t = ${eaX(false)}; c.setFW(${d}, m.r32(t), m.r32((t + 4) >>> 0));` };
      case 727: return { code: `t = ${eaX(false)}; m.w32(t, c.fHiW(${d})); m.w32((t + 4) >>> 0, c.fLoW(${d}));` };
      case 535: return { code: `c.lfs(${d}, ${eaX(false)});` };
      case 567: return { code: `t = ${eaX(true)}; c.lfs(${d}, t); ${updX}` };
      case 631: return { code: `t = ${eaX(true)}; c.setFW(${d}, m.r32(t), m.r32((t + 4) >>> 0)); ${updX}` };
      case 695: return { code: `t = ${eaX(true)}; c.stfs(${d}, t); ${updX}` };
      case 759: return { code: `t = ${eaX(true)}; m.w32(t, c.fHiW(${d})); m.w32((t + 4) >>> 0, c.fLoW(${d})); ${updX}` };
      case 983: return { code: `t = ${eaX(false)}; m.w32(t, c.fLoW(${d}));` };
      case 663: return { code: `c.stfs(${d}, ${eaX(false)});` };
      case 54: case 86: case 246: case 278: case 470: case 598: case 854: case 982:
        return { code: '' }; // dicas de cache e sincronização
      case 4: case 68: // tw, td
        return this.fallback(ins, pc, true);
    }
    // formas XO
    const xo9 = xo & 0x1FF;
    const oe = (ins >>> 10) & 1;
    if (oe) return this.fallback(ins, pc);
    switch (xo9) {
      case 266: // add
        return { code: `s = lo[${a}] + lo[${b}]; x = hi[${a}] + hi[${b}] + (s > 4294967295 ? 1 : 0); lo[${d}] = s; hi[${d}] = x;` + cr0(d) };
      case 40: // subf
        return { code: `s = ((~lo[${a}]) >>> 0) + lo[${b}] + 1; x = ((~hi[${a}]) >>> 0) + hi[${b}] + (s > 4294967295 ? 1 : 0); lo[${d}] = s; hi[${d}] = x;` + cr0(d) };
      case 104: // neg
        return { code: `s = ((~lo[${a}]) >>> 0) + 1; x = ((~hi[${a}]) >>> 0) + (s > 4294967295 ? 1 : 0); lo[${d}] = s; hi[${d}] = x;` + cr0(d) };
      case 10: case 8: case 138: case 136: case 202: case 200: case 234: case 232: {
        // addc, subfc, adde, subfe, addze, subfze, addme, subfme
        const neg = xo9 === 8 || xo9 === 136 || xo9 === 200 || xo9 === 232;
        const aH = neg ? `((~hi[${a}]) >>> 0)` : `hi[${a}]`, aL = neg ? `((~lo[${a}]) >>> 0)` : `lo[${a}]`;
        let bH, bL;
        if (xo9 === 202 || xo9 === 200) { bH = '0'; bL = '0'; }
        else if (xo9 === 234 || xo9 === 232) { bH = '0xffffffff'; bL = '0xffffffff'; }
        else { bH = `hi[${b}]`; bL = `lo[${b}]`; }
        const cin = (xo9 === 10) ? '0' : (xo9 === 8) ? '1' : 'c.ca';
        return { code: `s = ${aL} + ${bL} + ${cin}; x = ${aH} + ${bH} + (s > 4294967295 ? 1 : 0); lo[${d}] = s; hi[${d}] = x; c.ca = x > 4294967295 ? 1 : 0;` + cr0(d) };
      }
      case 233: // mulld (64 bits baixos do produto, sem BigInt)
        return { code: `t = lo[${a}]; u = lo[${b}]; x = (mulhu(t, u) + Math.imul(hi[${a}], u) + Math.imul(t, hi[${b}])) >>> 0; lo[${d}] = Math.imul(t, u); hi[${d}] = x;` + cr0(d) };
      case 489: case 457: { // divd, divdu: caminho rápido quando cabem em 32 bits
        const sgn = xo9 === 489;
        const fits = sgn
          ? `(hi[${a}] | 0) === ((lo[${a}] | 0) >> 31) && (hi[${b}] | 0) === ((lo[${b}] | 0) >> 31)`
          : `hi[${a}] === 0 && hi[${b}] === 0`;
        const va = sgn ? `lo[${a}] | 0` : `lo[${a}]`, vb = sgn ? `lo[${b}] | 0` : `lo[${b}]`;
        return { code: `if (${fits} && lo[${b}] !== 0) { s = Math.trunc((${va}) / (${vb})); lo[${d}] = s; hi[${d}] = Math.floor(s / 4294967296);${rc ? ` c.cr0(${d});` : ''} } else c.exec(${H(ins)}, ${H(pc)});` };
      }
      case 235: // mullw
        return { code: `t = lo[${a}]; u = lo[${b}]; lo[${d}] = Math.imul(t, u); hi[${d}] = mulhs(t, u);` + cr0(d) };
      case 75: // mulhw (parte alta zero, como no qemu)
        return { code: `lo[${d}] = mulhs(lo[${a}], lo[${b}]); hi[${d}] = 0;` + cr0(d) };
      case 11: // mulhwu
        return { code: `lo[${d}] = mulhu(lo[${a}], lo[${b}]); hi[${d}] = 0;` + cr0(d) };
      case 491: // divw
        return { code: `t = lo[${a}] | 0; u = lo[${b}] | 0; lo[${d}] = (u === 0 || (t === -2147483648 && u === -1)) ? 0 : (t / u) | 0; hi[${d}] = 0;` + cr0(d) };
      case 459: // divwu
        return { code: `t = lo[${a}]; u = lo[${b}]; lo[${d}] = u === 0 ? 0 : Math.floor(t / u); hi[${d}] = 0;` + cr0(d) };
    }
    return this.fallback(ins, pc);
  }

  genFP(ins, pc, op, d, a, b) {
    const xo5 = (ins >>> 1) & 31;
    const c_ = (ins >>> 6) & 31;
    if (ins & 1) return this.fallback(ins, pc);
    const single = op === 59;
    const res = (expr, ra, rb, rc) =>
      ({ code: `t = ${expr}; if (t === t) f[${d}] = ${single ? 'Math.fround(t)' : 't'}; else c.fres(${d}, t, ${ra}, ${rb}, ${rc}, ${single});` });
    if (op === 63 && xo5 < 18) {
      const xo = (ins >>> 1) & 0x3FF;
      switch (xo) {
        case 72: return { code: `c.setFW(${d}, c.fHiW(${b}), c.fLoW(${b}));` };
        case 846: return { code: `f[${d}] = (c.fHiW(${b}) | 0) * 4294967296 + c.fLoW(${b});` };
        case 14: case 15: return { code: `t = f[${b}]; u = c.toInt32(t, ${xo === 15 ? '1' : '(c.fpscr & 3)'}); c.setFW(${d}, (u | 0) < 0 && t === t ? 0xffffffff : 0, u);` };
        case 814: case 815: return { code: `c.toInt64(${d}, f[${b}], ${xo === 815 ? '1' : '(c.fpscr & 3)'});` };
        case 40: return { code: `c.setFW(${d}, (c.fHiW(${b}) ^ 0x80000000) >>> 0, c.fLoW(${b}));` };
        case 264: return { code: `c.setFW(${d}, (c.fHiW(${b}) & 0x7fffffff) >>> 0, c.fLoW(${b}));` };
        case 0: case 32: return { code: `c.fcmp(${d >>> 2}, f[${a}], f[${b}]);` };
        case 12: return { code: `if (c.isNaNReg(${b})) c.fres(${d}, NaN, ${b}, -1, -1, true); else f[${d}] = Math.fround(f[${b}]);` };
      }
      return this.fallback(ins, pc);
    }
    switch (xo5) {
      case 18: return res(`f[${a}] / f[${b}]`, a, b, -1);
      case 20: return res(`f[${a}] - f[${b}]`, a, b, -1);
      case 21: return res(`f[${a}] + f[${b}]`, a, b, -1);
      case 25: return res(`f[${a}] * f[${c_}]`, a, c_, -1);
      case 22: return res(`Math.sqrt(f[${b}])`, b, -1, -1);
      case 29: return res(`fma(f[${a}], f[${c_}], f[${b}])`, a, b, c_);
      case 28: return res(`fma(f[${a}], f[${c_}], -f[${b}])`, a, b, c_);
    }
    return this.fallback(ins, pc);
  }
}
