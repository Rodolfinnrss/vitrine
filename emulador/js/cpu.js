// Interpretador da CPU Xenon (PowerPC 64-bit, big-endian) do Xbox 360.
//
// O Xenon roda no modo 64 bits, mas os jogos usam endereços de 32 bits.
// Cada registrador geral (GPR) tem 64 bits, guardados aqui em duas metades
// de 32 bits: hi[n] e lo[n]. O endereço efetivo de um acesso à memória é
// sempre a metade baixa.
//
// Este é um interpretador: lê uma instrução, decodifica e executa, uma por
// vez. É lento comparado a um recompilador (JIT), mas o iOS não deixa
// páginas web nem apps comuns gerarem código nativo em tempo de execução.

import { fma, fmas } from './fma.js';

const LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const FLO = LE ? 0 : 1; // índice da palavra baixa de um double no Uint32Array
const FHI = LE ? 1 : 0;

const TWO32 = 4294967296;

// Máscara de bits a..b (numeração IBM: bit 0 é o mais significativo) em 32 bits.
function mask32(a, b) {
  return ((0xFFFFFFFF >>> a) & (0xFFFFFFFF << (31 - b))) >>> 0;
}

function rotl32(x, n) {
  n &= 31;
  return n === 0 ? x >>> 0 : ((x << n) | (x >>> (32 - n))) >>> 0;
}

// Parte alta (32 bits) do produto sem sinal de dois valores de 32 bits.
export function mulhu(a, b) {
  a >>>= 0; b >>>= 0;
  const x = (a & 0xFFFF) * b;      // < 2^48
  const y = (a >>> 16) * b;        // < 2^48
  const yl = y % 65536;
  return (Math.floor(y / 65536) + Math.floor((yl * 65536 + x) / TWO32)) >>> 0;
}

export function mulhs(a, b) {
  let h = mulhu(a, b);
  if (a & 0x80000000) h -= b >>> 0;
  if (b & 0x80000000) h -= a >>> 0;
  return h >>> 0;
}

export class CpuError extends Error {
  constructor(msg, pc, ins) {
    super(msg);
    this.pc = pc;
    this.ins = ins;
  }
}

export class CPU {
  constructor(mem) {
    this.mem = mem;
    this.hi = new Uint32Array(32);
    this.lo = new Uint32Array(32);
    const fb = new ArrayBuffer(32 * 8);
    this.f = new Float64Array(fb);
    this.fw = new Uint32Array(fb);
    this.v = new Uint32Array(128 * 4); // registradores vetoriais VMX128
    this.vscr = 0;
    this.tmp = new DataView(new ArrayBuffer(8));
    this.onSyscall = null; // (cpu) => void
    this.onTrap = null;    // (cpu, ins) => void
    this.reset();
  }

  reset() {
    this.hi.fill(0); this.lo.fill(0); this.f.fill(0); this.v.fill(0);
    this.pc = 0; this.lr = 0; this.lrH = 0; this.ctr = 0; this.ctrH = 0; this.cr = 0;
    this.so = 0; this.ov = 0; this.ca = 0; this.xbc = 0;
    this.fpscr = 0; this.msr = 0; this.vrsave = 0;
    this.sprg = new Uint32Array(4);
    this.resv = -1;
    this.icount = 0;
    this.halted = false;
    this.stopReq = false;
  }

  // ---- utilidades de registradores --------------------------------------

  set64(d, h, l) { this.hi[d] = h; this.lo[d] = l; }
  setS32(d, v) { this.lo[d] = v; this.hi[d] = (v | 0) < 0 ? 0xFFFFFFFF : 0; }
  setU32(d, v) { this.lo[d] = v; this.hi[d] = 0; }

  // Soma de 64 bits com carry de entrada. Retorna o carry de saída.
  add64(d, aH, aL, bH, bL, cin) {
    const s = aL + bL + cin;
    const t = aH + bH + (s > 0xFFFFFFFF ? 1 : 0);
    this.lo[d] = s;
    this.hi[d] = t;
    return t > 0xFFFFFFFF ? 1 : 0;
  }

  // Overflow com sinal de a + b (+ carry) em 64 bits, olhando só os sinais.
  ovf(aH, bH, d) {
    const sa = aH >>> 31, sb = bH >>> 31, sr = this.hi[d] >>> 31;
    this.ov = (sa === sb && sr !== sa) ? 1 : 0;
    if (this.ov) this.so = 1;
  }

  setCRField(f, n) {
    const sh = 28 - 4 * f;
    this.cr = ((this.cr & ~(0xF << sh)) | (n << sh)) >>> 0;
  }

  crBit(b) { return (this.cr >>> (31 - b)) & 1; }

  setCRBit(b, v) {
    if (v) this.cr = (this.cr | (1 << (31 - b))) >>> 0;
    else this.cr = (this.cr & ~(1 << (31 - b))) >>> 0;
  }

  cr0(d) {
    const h = this.hi[d] | 0;
    let n;
    if (h < 0) n = 8;
    else if (h > 0 || this.lo[d] !== 0) n = 4;
    else n = 2;
    this.cr = ((this.cr & 0x0FFFFFFF) | ((n | this.so) << 28)) >>> 0;
  }

  get xer() {
    return ((this.so << 31) | (this.ov << 30) | (this.ca << 29) | (this.xbc & 0x7F)) >>> 0;
  }

  set xer(v) {
    this.so = (v >>> 31) & 1;
    this.ov = (v >>> 30) & 1;
    this.ca = (v >>> 29) & 1;
    this.xbc = v & 0x7F;
  }

  big(r) {
    return (BigInt(this.hi[r]) << 32n) | BigInt(this.lo[r]);
  }

  bigS(r) {
    return BigInt.asIntN(64, this.big(r));
  }

  setBig(d, v) {
    v = BigInt.asUintN(64, v);
    this.hi[d] = Number(v >> 32n);
    this.lo[d] = Number(v & 0xFFFFFFFFn);
  }

  // Máscara de 64 bits mb..me (com volta, se mb > me). Resultado em this.mH/this.mL.
  mask64(mb, me) {
    if (mb <= me) {
      this.mH = mb <= 31 ? mask32(mb, Math.min(me, 31)) : 0;
      this.mL = me >= 32 ? mask32(Math.max(mb, 32) - 32, me - 32) : 0;
    } else {
      // bits mb..63 e 0..me
      const aH = mb <= 31 ? mask32(mb, 31) : 0;
      const aL = mask32(Math.max(mb, 32) - 32, 31);
      const bH = mask32(0, Math.min(me, 31));
      const bL = me >= 32 ? mask32(0, me - 32) : 0;
      this.mH = (aH | bH) >>> 0;
      this.mL = (aL | bL) >>> 0;
    }
  }

  // Rotação à esquerda de 64 bits. Resultado em this.rH/this.rL.
  rotl64(h, l, n) {
    n &= 63;
    if (n >= 32) { const t = h; h = l; l = t; n -= 32; }
    if (n === 0) { this.rH = h >>> 0; this.rL = l >>> 0; return; }
    this.rH = ((h << n) | (l >>> (32 - n))) >>> 0;
    this.rL = ((l << n) | (h >>> (32 - n))) >>> 0;
  }

  // ---- ponto flutuante ----------------------------------------------------

  fHiW(r) { return this.fw[2 * r + FHI]; }
  fLoW(r) { return this.fw[2 * r + FLO]; }
  setFW(r, h, l) { this.fw[2 * r + FHI] = h; this.fw[2 * r + FLO] = l; }

  isNaNReg(r) {
    const h = this.fw[2 * r + FHI];
    return (h & 0x7FF00000) === 0x7FF00000 && ((h & 0xFFFFF) !== 0 || this.fw[2 * r + FLO] !== 0);
  }

  // Grava um resultado de operação FP com as regras de NaN do PowerPC:
  // se algum operando é NaN, o resultado é esse NaN (silenciado); senão,
  // o NaN padrão 0x7FF8000000000000.
  fres(d, x, a, b, c, single) {
    if (x === x) {
      this.f[d] = single ? Math.fround(x) : x;
      return;
    }
    for (const r of [a, b, c]) {
      if (r >= 0 && this.isNaNReg(r)) {
        let h = this.fw[2 * r + FHI] | 0x00080000;
        let l = this.fw[2 * r + FLO];
        if (single) l = (l & 0xE0000000) >>> 0;
        this.setFW(d, h >>> 0, l);
        return;
      }
    }
    this.setFW(d, 0x7FF80000, 0);
  }

  fcmp(crf, a, b) {
    let n;
    if (a !== a || b !== b) n = 1;
    else if (a < b) n = 8;
    else if (a > b) n = 4;
    else n = 2;
    this.setCRField(crf, n);
    this.fpscr = ((this.fpscr & ~0xF000) | (n << 12)) >>> 0;
  }

  // Converte double para inteiro com saturação. mode: 0 = mais próximo (par),
  // 1 = para zero.
  toInt32(x, mode) {
    if (x !== x) return 0x80000000;
    let r = mode === 1 ? Math.trunc(x) : roundEven(x);
    if (r > 2147483647) return 0x7FFFFFFF;
    if (r < -2147483648) return 0x80000000;
    return r >>> 0;
  }

  toInt64(d, x, mode) {
    if (x !== x) { this.setFW(d, 0x80000000, 0); return; }
    let r = mode === 1 ? Math.trunc(x) : roundEven(x);
    if (r >= 9223372036854775808) { this.setFW(d, 0x7FFFFFFF, 0xFFFFFFFF); return; }
    if (r < -9223372036854775808) { this.setFW(d, 0x80000000, 0); return; }
    let h = Math.floor(r / TWO32);
    let l = r - h * TWO32;
    this.setFW(d, h >>> 0, l >>> 0);
  }

  roundMode() { return this.fpscr & 3; }

  // ---- execução -----------------------------------------------------------

  // Executa até n instruções. Retorna quantas executou.
  run(n) {
    const mem = this.mem;
    let i = 0;
    this.stopReq = false;
    while (i < n && !this.halted && !this.stopReq) {
      const pc = this.pc;
      const ins = mem.r32(pc);
      this.npc = (pc + 4) >>> 0;
      this.exec(ins, pc);
      this.pc = this.npc;
      i++;
    }
    this.icount += i;
    return i;
  }

  step() {
    return this.run(1);
  }

  bad(ins, pc) {
    throw new CpuError('Instrução não implementada: 0x' + (ins >>> 0).toString(16).padStart(8, '0'), pc, ins);
  }

  exec(ins, pc) {
    const op = ins >>> 26;
    const rD = (ins >>> 21) & 31;
    const rA = (ins >>> 16) & 31;
    const rB = (ins >>> 11) & 31;
    const hi = this.hi, lo = this.lo, mem = this.mem;

    switch (op) {
      case 2: case 3: { // tdi, twi
        const simm = (ins << 16) >> 16;
        if (this.trapCond(rD, op === 2, hi[rA], lo[rA], simm < 0 ? 0xFFFFFFFF : 0, simm >>> 0)) this.trap(ins, pc);
        return;
      }
      case 4: this.execVMX(ins, pc); return;
      case 7: { // mulli
        const simm = (ins << 16) >> 16;
        const a = lo[rA] | 0;
        if ((hi[rA] | 0) === (a >> 31)) {
          const p = a * simm;
          lo[rD] = p;
          hi[rD] = Math.floor(p / TWO32);
        } else {
          this.setBig(rD, this.bigS(rA) * BigInt(simm));
        }
        return;
      }
      case 8: { // subfic
        const simm = (ins << 16) >> 16;
        const sH = simm < 0 ? 0xFFFFFFFF : 0;
        this.ca = this.add64(rD, (~hi[rA]) >>> 0, (~lo[rA]) >>> 0, sH, simm >>> 0, 1);
        return;
      }
      case 10: { // cmpli
        const crf = rD >>> 2;
        const L = rD & 1;
        const u = ins & 0xFFFF;
        let n;
        if (L) {
          const h = hi[rA];
          n = h !== 0 ? 4 : (lo[rA] < u ? 8 : lo[rA] > u ? 4 : 2);
        } else {
          const a = lo[rA];
          n = a < u ? 8 : a > u ? 4 : 2;
        }
        this.setCRField(crf, n | this.so);
        return;
      }
      case 11: { // cmpi
        const crf = rD >>> 2;
        const L = rD & 1;
        const simm = (ins << 16) >> 16;
        let n;
        if (L) {
          const h = hi[rA] | 0, sh = simm >> 31;
          if (h !== sh) n = h < sh ? 8 : 4;
          else { const a = lo[rA], b = simm >>> 0; n = a < b ? 8 : a > b ? 4 : 2; }
        } else {
          const a = lo[rA] | 0;
          n = a < simm ? 8 : a > simm ? 4 : 2;
        }
        this.setCRField(crf, n | this.so);
        return;
      }
      case 12: case 13: { // addic, addic.
        const simm = (ins << 16) >> 16;
        this.ca = this.add64(rD, hi[rA], lo[rA], simm < 0 ? 0xFFFFFFFF : 0, simm >>> 0, 0);
        if (op === 13) this.cr0(rD);
        return;
      }
      case 14: { // addi
        const simm = (ins << 16) >> 16;
        if (rA === 0) { lo[rD] = simm; hi[rD] = simm < 0 ? 0xFFFFFFFF : 0; }
        else this.add64(rD, hi[rA], lo[rA], simm < 0 ? 0xFFFFFFFF : 0, simm >>> 0, 0);
        return;
      }
      case 15: { // addis
        const v = ins << 16;
        if (rA === 0) { lo[rD] = v; hi[rD] = v < 0 ? 0xFFFFFFFF : 0; }
        else this.add64(rD, hi[rA], lo[rA], v < 0 ? 0xFFFFFFFF : 0, v >>> 0, 0);
        return;
      }
      case 16: { // bc
        const bd = (ins << 16) >> 16 & ~3;
        if (this.condOk(rD, rA, true)) this.npc = (ins & 2) ? (bd >>> 0) : ((pc + bd) >>> 0);
        if (ins & 1) { this.lr = (pc + 4) >>> 0; this.lrH = 0; }
        return;
      }
      case 17: // sc
        if (this.onSyscall) this.onSyscall(this, ins, pc);
        else throw new CpuError('Chamada de sistema (sc) sem kernel', pc, ins);
        return;
      case 18: { // b
        const li = (ins << 6) >> 6 & ~3;
        this.npc = (ins & 2) ? (li >>> 0) : ((pc + li) >>> 0);
        if (ins & 1) { this.lr = (pc + 4) >>> 0; this.lrH = 0; }
        return;
      }
      case 19: this.exec19(ins, pc, rD, rA, rB); return;
      case 20: { // rlwimi
        const sh = rB, mb = (ins >>> 6) & 31, me = (ins >>> 1) & 31;
        const r = rotl32(lo[rD], sh);
        if (mb <= me) {
          const m = mask32(mb, me);
          lo[rA] = (r & m) | (lo[rA] & ~m);
        } else {
          const m = (mask32(0, me) | mask32(mb, 31)) >>> 0;
          lo[rA] = (r & m) | (lo[rA] & ~m);
          hi[rA] = r;
        }
        if (ins & 1) this.cr0(rA);
        return;
      }
      case 21: case 23: { // rlwinm, rlwnm
        const sh = op === 21 ? rB : (lo[rB] & 31);
        const mb = (ins >>> 6) & 31, me = (ins >>> 1) & 31;
        const r = rotl32(lo[rD], sh);
        if (mb <= me) {
          lo[rA] = r & mask32(mb, me);
          hi[rA] = 0;
        } else {
          lo[rA] = r & (mask32(0, me) | mask32(mb, 31));
          hi[rA] = r;
        }
        if (ins & 1) this.cr0(rA);
        return;
      }
      case 24: lo[rA] = lo[rD] | (ins & 0xFFFF); hi[rA] = hi[rD]; return; // ori
      case 25: lo[rA] = lo[rD] | ((ins & 0xFFFF) << 16); hi[rA] = hi[rD]; return; // oris
      case 26: lo[rA] = lo[rD] ^ (ins & 0xFFFF); hi[rA] = hi[rD]; return; // xori
      case 27: lo[rA] = lo[rD] ^ ((ins & 0xFFFF) << 16); hi[rA] = hi[rD]; return; // xoris
      case 28: lo[rA] = lo[rD] & (ins & 0xFFFF); hi[rA] = 0; this.cr0(rA); return; // andi.
      case 29: lo[rA] = lo[rD] & ((ins & 0xFFFF) << 16); hi[rA] = 0; this.cr0(rA); return; // andis.
      case 30: this.exec30(ins, rD, rA, rB); return;
      case 31: this.exec31(ins, pc, rD, rA, rB); return;

      // ---- carregamentos e gravações com deslocamento -------------------
      case 32: case 33: { // lwz, lwzu
        const ea = this.eaD(ins, rA, op === 33);
        const v = mem.r32(ea);
        if (op === 33) this.upd(rA, ins);
        lo[rD] = v; hi[rD] = 0;
        return;
      }
      case 34: case 35: { // lbz, lbzu
        const ea = this.eaD(ins, rA, op === 35);
        const v = mem.r8(ea);
        if (op === 35) this.upd(rA, ins);
        lo[rD] = v; hi[rD] = 0;
        return;
      }
      case 36: case 37: { // stw, stwu
        const ea = this.eaD(ins, rA, op === 37);
        mem.w32(ea, lo[rD]);
        if (op === 37) this.upd(rA, ins);
        return;
      }
      case 38: case 39: { // stb, stbu
        const ea = this.eaD(ins, rA, op === 39);
        mem.w8(ea, lo[rD] & 0xFF);
        if (op === 39) this.upd(rA, ins);
        return;
      }
      case 40: case 41: { // lhz, lhzu
        const ea = this.eaD(ins, rA, op === 41);
        const v = mem.r16(ea);
        if (op === 41) this.upd(rA, ins);
        lo[rD] = v; hi[rD] = 0;
        return;
      }
      case 42: case 43: { // lha, lhau
        const ea = this.eaD(ins, rA, op === 43);
        const v = (mem.r16(ea) << 16) >> 16;
        if (op === 43) this.upd(rA, ins);
        this.setS32(rD, v);
        return;
      }
      case 44: case 45: { // sth, sthu
        const ea = this.eaD(ins, rA, op === 45);
        mem.w16(ea, lo[rD] & 0xFFFF);
        if (op === 45) this.upd(rA, ins);
        return;
      }
      case 46: { // lmw
        let ea = this.eaD(ins, rA, false);
        for (let r = rD; r < 32; r++, ea = (ea + 4) >>> 0) { lo[r] = mem.r32(ea); hi[r] = 0; }
        return;
      }
      case 47: { // stmw
        let ea = this.eaD(ins, rA, false);
        for (let r = rD; r < 32; r++, ea = (ea + 4) >>> 0) mem.w32(ea, lo[r]);
        return;
      }
      case 48: case 49: { // lfs, lfsu
        const ea = this.eaD(ins, rA, op === 49);
        this.lfs(rD, ea);
        if (op === 49) this.upd(rA, ins);
        return;
      }
      case 50: case 51: { // lfd, lfdu
        const ea = this.eaD(ins, rA, op === 51);
        this.setFW(rD, mem.r32(ea), mem.r32((ea + 4) >>> 0));
        if (op === 51) this.upd(rA, ins);
        return;
      }
      case 52: case 53: { // stfs, stfsu
        const ea = this.eaD(ins, rA, op === 53);
        this.stfs(rD, ea);
        if (op === 53) this.upd(rA, ins);
        return;
      }
      case 54: case 55: { // stfd, stfdu
        const ea = this.eaD(ins, rA, op === 55);
        mem.w32(ea, this.fHiW(rD));
        mem.w32((ea + 4) >>> 0, this.fLoW(rD));
        if (op === 55) this.upd(rA, ins);
        return;
      }
      case 58: { // ld, ldu, lwa
        const x = ins & 3;
        const ds = (ins << 16) >> 16 & ~3;
        const ea = ((rA === 0 && x !== 1 ? 0 : lo[rA]) + ds) >>> 0;
        if (x === 0 || x === 1) {
          const h = mem.r32(ea), l = mem.r32((ea + 4) >>> 0);
          if (x === 1) this.add64(rA, hi[rA], lo[rA], ds < 0 ? 0xFFFFFFFF : 0, ds >>> 0, 0);
          hi[rD] = h; lo[rD] = l;
        } else if (x === 2) {
          this.setS32(rD, mem.r32(ea));
        } else this.bad(ins, pc);
        return;
      }
      case 59: this.exec59(ins, pc, rD, rA, rB); return;
      case 62: { // std, stdu
        const x = ins & 3;
        const ds = (ins << 16) >> 16 & ~3;
        const ea = ((rA === 0 && x === 0 ? 0 : lo[rA]) + ds) >>> 0;
        if (x > 1) this.bad(ins, pc);
        mem.w32(ea, hi[rD]);
        mem.w32((ea + 4) >>> 0, lo[rD]);
        if (x === 1) this.add64(rA, hi[rA], lo[rA], ds < 0 ? 0xFFFFFFFF : 0, ds >>> 0, 0);
        return;
      }
      case 63: this.exec63(ins, pc, rD, rA, rB); return;
      default: this.bad(ins, pc);
    }
  }

  // Endereço efetivo para formas D (rA|0 + d).
  eaD(ins, rA, update) {
    const d = (ins << 16) >> 16;
    return ((rA === 0 && !update ? 0 : this.lo[rA]) + d) >>> 0;
  }

  // Atualiza rA = rA + d (64 bits) nas formas "com update".
  upd(rA, ins) {
    const d = (ins << 16) >> 16;
    this.add64(rA, this.hi[rA], this.lo[rA], d < 0 ? 0xFFFFFFFF : 0, d >>> 0, 0);
  }

  updX(rA, rB) {
    this.add64(rA, this.hi[rA], this.lo[rA], this.hi[rB], this.lo[rB], 0);
  }

  lfs(d, ea) {
    this.tmp.setUint32(0, this.mem.r32(ea));
    const v = this.tmp.getFloat32(0);
    if (v !== v) {
      // preserva o conteúdo do NaN ao converter de float para double
      const b = this.tmp.getUint32(0);
      const s = b & 0x80000000, m = b & 0x7FFFFF;
      this.setFW(d, (s | 0x7FF00000 | (m >>> 3)) >>> 0, (m << 29) >>> 0);
    } else this.f[d] = v;
  }

  // Conversão de double para float na gravação, como define a ISA: copia
  // bits (sem arredondar). Valores pequenos viram subnormais por truncamento.
  stfs(d, ea) {
    this.mem.w32(ea, this.toSingleBits(this.fHiW(d), this.fLoW(d)));
  }

  toSingleBits(h, l) {
    const exp = (h >>> 20) & 0x7FF;
    if (exp > 896 || exp === 0x7FF || (exp === 0 && (h & 0xFFFFF) === 0 && l === 0)) {
      return ((h & 0xC0000000) | ((h & 0x07FFFFFF) << 3) | (l >>> 29)) >>> 0;
    }
    const sign = h & 0x80000000;
    if (exp === 0) return sign >>> 0;
    const m = ((h & 0xFFFFF) + 0x100000) * TWO32 + l; // 53 bits, exato
    const shift = -(exp - 1023) - 97;
    const f = shift > 53 ? 0 : Math.floor(m / 2 ** shift);
    return (sign | (f & 0x7FFFFF)) >>> 0;
  }

  condOk(BO, BI, useCtr) {
    if (useCtr && !(BO & 4)) {
      if (this.ctr === 0) { this.ctr = 0xFFFFFFFF; this.ctrH = (this.ctrH - 1) >>> 0; }
      else this.ctr = this.ctr - 1;
    }
    const nz = (this.ctr !== 0 || this.ctrH !== 0) ? 1 : 0;
    const ctrOk = (BO & 4) || (nz ^ ((BO >>> 1) & 1));
    const condOk = (BO & 16) || (this.crBit(BI) === ((BO >>> 3) & 1));
    return ctrOk && condOk;
  }

  trapCond(TO, is64, aH, aL, bH, bL) {
    let lt, gt, eq, ltu, gtu;
    if (is64) {
      const ah = aH | 0, bh = bH | 0;
      if (ah !== bh) { lt = ah < bh; gt = !lt; }
      else { lt = aL < bL; gt = aL > bL; }
      if (aH !== bH) { ltu = aH < bH; gtu = !ltu; }
      else { ltu = aL < bL; gtu = aL > bL; }
      eq = aH === bH && aL === bL;
    } else {
      const a = aL | 0, b = bL | 0;
      lt = a < b; gt = a > b; eq = a === b;
      ltu = aL < bL; gtu = aL > bL;
    }
    return ((TO & 16) && lt) || ((TO & 8) && gt) || ((TO & 4) && eq) || ((TO & 2) && ltu) || ((TO & 1) && gtu);
  }

  trap(ins, pc) {
    if (this.onTrap) this.onTrap(this, ins, pc);
    else throw new CpuError('Trap (instrução de parada) executada', pc, ins);
  }

  // ---- opcode 19: desvios por registrador e lógica do CR -----------------
  exec19(ins, pc, rD, rA, rB) {
    const xo = (ins >>> 1) & 0x3FF;
    switch (xo) {
      case 0: { // mcrf
        const s = rA >>> 2, d = rD >>> 2;
        this.setCRField(d, (this.cr >>> (28 - 4 * s)) & 0xF);
        return;
      }
      case 16: { // bclr
        const target = this.lr & ~3;
        if (this.condOk(rD, rA, true)) this.npc = target >>> 0;
        if (ins & 1) { this.lr = (pc + 4) >>> 0; this.lrH = 0; }
        return;
      }
      case 528: { // bcctr
        if (this.condOk(rD, rA, false)) this.npc = (this.ctr & ~3) >>> 0;
        if (ins & 1) { this.lr = (pc + 4) >>> 0; this.lrH = 0; }
        return;
      }
      case 150: return; // isync
      case 18: case 50: return; // rfid, rfi (modo usuário: ignora)
      case 33: this.setCRBit(rD, !(this.crBit(rA) | this.crBit(rB))); return; // crnor
      case 129: this.setCRBit(rD, this.crBit(rA) & (this.crBit(rB) ^ 1)); return; // crandc
      case 193: this.setCRBit(rD, this.crBit(rA) ^ this.crBit(rB)); return; // crxor
      case 225: this.setCRBit(rD, !(this.crBit(rA) & this.crBit(rB))); return; // crnand
      case 257: this.setCRBit(rD, this.crBit(rA) & this.crBit(rB)); return; // crand
      case 289: this.setCRBit(rD, !(this.crBit(rA) ^ this.crBit(rB))); return; // creqv
      case 417: this.setCRBit(rD, this.crBit(rA) | (this.crBit(rB) ^ 1)); return; // crorc
      case 449: this.setCRBit(rD, this.crBit(rA) | this.crBit(rB)); return; // cror
      default: this.bad(ins, pc);
    }
  }

  // ---- opcode 30: rotações de 64 bits ------------------------------------
  exec30(ins, rS, rA, rB) {
    const hi = this.hi, lo = this.lo;
    const mbf = ((ins >>> 6) & 0x1F) | (ins & 0x20);
    const sh = rB | ((ins & 2) << 4);
    const xo = (ins >>> 2) & 7;
    switch (xo) {
      case 0: // rldicl
        this.rotl64(hi[rS], lo[rS], sh); this.mask64(mbf, 63);
        hi[rA] = this.rH & this.mH; lo[rA] = this.rL & this.mL;
        break;
      case 1: // rldicr
        this.rotl64(hi[rS], lo[rS], sh); this.mask64(0, mbf);
        hi[rA] = this.rH & this.mH; lo[rA] = this.rL & this.mL;
        break;
      case 2: // rldic
        this.rotl64(hi[rS], lo[rS], sh); this.mask64(mbf, 63 - sh);
        hi[rA] = this.rH & this.mH; lo[rA] = this.rL & this.mL;
        break;
      case 3: // rldimi
        this.rotl64(hi[rS], lo[rS], sh); this.mask64(mbf, 63 - sh);
        hi[rA] = (this.rH & this.mH) | (hi[rA] & ~this.mH);
        lo[rA] = (this.rL & this.mL) | (lo[rA] & ~this.mL);
        break;
      case 4: { // rldcl / rldcr (forma MDS)
        const x4 = (ins >>> 1) & 0xF;
        const n = lo[rB] & 63;
        this.rotl64(hi[rS], lo[rS], n);
        if (x4 === 8) this.mask64(mbf, 63);
        else if (x4 === 9) this.mask64(0, mbf);
        else this.bad(ins, this.pc);
        hi[rA] = this.rH & this.mH; lo[rA] = this.rL & this.mL;
        break;
      }
      default: this.bad(ins, this.pc);
    }
    if (ins & 1) this.cr0(rA);
  }

  // ---- opcode 31: operações entre registradores --------------------------
  exec31(ins, pc, rD, rA, rB) {
    const hi = this.hi, lo = this.lo, mem = this.mem;
    const xo = (ins >>> 1) & 0x3FF;
    const rc = ins & 1;
    switch (xo) {
      case 0: case 32: { // cmp, cmpl
        const crf = rD >>> 2, L = rD & 1;
        let n;
        if (xo === 0) {
          if (L) {
            const ah = hi[rA] | 0, bh = hi[rB] | 0;
            if (ah !== bh) n = ah < bh ? 8 : 4;
            else n = lo[rA] < lo[rB] ? 8 : lo[rA] > lo[rB] ? 4 : 2;
          } else {
            const a = lo[rA] | 0, b = lo[rB] | 0;
            n = a < b ? 8 : a > b ? 4 : 2;
          }
        } else {
          if (L && hi[rA] !== hi[rB]) n = hi[rA] < hi[rB] ? 8 : 4;
          else n = lo[rA] < lo[rB] ? 8 : lo[rA] > lo[rB] ? 4 : 2;
        }
        this.setCRField(crf, n | this.so);
        return;
      }
      case 4: // tw
        if (this.trapCond(rD, false, hi[rA], lo[rA], hi[rB], lo[rB])) this.trap(ins, pc);
        return;
      case 68: // td
        if (this.trapCond(rD, true, hi[rA], lo[rA], hi[rB], lo[rB])) this.trap(ins, pc);
        return;
      case 19: // mfcr / mfocrf
        lo[rD] = this.cr; hi[rD] = 0;
        return;
      case 144: { // mtcrf / mtocrf
        const fxm = (ins >>> 12) & 0xFF;
        let m = 0;
        for (let i = 0; i < 8; i++) if (fxm & (0x80 >>> i)) m |= 0xF << (28 - 4 * i);
        this.cr = ((lo[rD] & m) | (this.cr & ~m)) >>> 0;
        return;
      }
      case 512: { // mcrxr
        this.setCRField(rD >>> 2, (this.xer >>> 28) & 0xF);
        this.so = this.ov = this.ca = 0;
        return;
      }
      case 83: lo[rD] = this.msr >>> 0; hi[rD] = 0x80000000; return; // mfmsr
      case 146: case 178: this.msr = lo[rD]; return; // mtmsr, mtmsrd
      case 339: { // mfspr
        const spr = ((ins >>> 16) & 0x1F) | (((ins >>> 11) & 0x1F) << 5);
        this.mfspr(rD, spr, ins, pc);
        return;
      }
      case 467: { // mtspr
        const spr = ((ins >>> 16) & 0x1F) | (((ins >>> 11) & 0x1F) << 5);
        this.mtspr(rD, spr, ins, pc);
        return;
      }
      case 371: { // mftb
        const tbr = ((ins >>> 16) & 0x1F) | (((ins >>> 11) & 0x1F) << 5);
        const t = this.timeBase();
        if (tbr === 269) { lo[rD] = Math.floor(t / TWO32); hi[rD] = 0; }
        else { lo[rD] = t; hi[rD] = Math.floor(t / TWO32); }
        return;
      }

      // ---- lógicas -----------------------------------------------------
      case 28: hi[rA] = hi[rD] & hi[rB]; lo[rA] = lo[rD] & lo[rB]; break; // and
      case 60: hi[rA] = hi[rD] & ~hi[rB]; lo[rA] = lo[rD] & ~lo[rB]; break; // andc
      case 124: hi[rA] = ~(hi[rD] | hi[rB]); lo[rA] = ~(lo[rD] | lo[rB]); break; // nor
      case 284: hi[rA] = ~(hi[rD] ^ hi[rB]); lo[rA] = ~(lo[rD] ^ lo[rB]); break; // eqv
      case 316: hi[rA] = hi[rD] ^ hi[rB]; lo[rA] = lo[rD] ^ lo[rB]; break; // xor
      case 412: hi[rA] = hi[rD] | ~hi[rB]; lo[rA] = lo[rD] | ~lo[rB]; break; // orc
      case 444: hi[rA] = hi[rD] | hi[rB]; lo[rA] = lo[rD] | lo[rB]; break; // or
      case 476: hi[rA] = ~(hi[rD] & hi[rB]); lo[rA] = ~(lo[rD] & lo[rB]); break; // nand
      case 26: lo[rA] = Math.clz32(lo[rD]); hi[rA] = 0; break; // cntlzw
      case 58: { // cntlzd
        const h = hi[rD];
        lo[rA] = h !== 0 ? Math.clz32(h) : 32 + Math.clz32(lo[rD]);
        hi[rA] = 0;
        break;
      }
      case 922: this.setS32(rA, (lo[rD] << 16) >> 16); break; // extsh
      case 954: this.setS32(rA, (lo[rD] << 24) >> 24); break; // extsb
      case 986: this.setS32(rA, lo[rD]); break; // extsw
      case 122: { // popcntb
        let h = hi[rD], l = lo[rD];
        hi[rA] = popb(h); lo[rA] = popb(l);
        return;
      }

      // ---- deslocamentos -----------------------------------------------
      case 24: { // slw
        const n = lo[rB] & 63;
        lo[rA] = n & 32 ? 0 : lo[rD] << n; hi[rA] = 0;
        break;
      }
      case 536: { // srw
        const n = lo[rB] & 63;
        lo[rA] = n & 32 ? 0 : lo[rD] >>> n; hi[rA] = 0;
        break;
      }
      case 792: { // sraw
        const n = lo[rB] & 63;
        this.sraw(rA, lo[rD] | 0, n);
        break;
      }
      case 824: // srawi
        this.sraw(rA, lo[rD] | 0, rB);
        break;
      case 27: { // sld
        const n = lo[rB] & 127;
        if (n & 64) { hi[rA] = 0; lo[rA] = 0; }
        else this.shl64(rA, hi[rD], lo[rD], n);
        break;
      }
      case 539: { // srd
        const n = lo[rB] & 127;
        if (n & 64) { hi[rA] = 0; lo[rA] = 0; }
        else this.shr64(rA, hi[rD], lo[rD], n);
        break;
      }
      case 794: // srad
        this.sar64(rA, hi[rD], lo[rD], lo[rB] & 127);
        break;
      case 826: case 827: // sradi
        this.sar64(rA, hi[rD], lo[rD], rB | ((ins & 2) << 4));
        break;

      // ---- carregamentos/gravações indexados ---------------------------
      case 23: case 55: { // lwzx, lwzux
        const ea = this.eaX(rA, rB, xo === 55);
        const v = mem.r32(ea);
        if (xo === 55) this.updX(rA, rB);
        lo[rD] = v; hi[rD] = 0;
        return;
      }
      case 87: case 119: { // lbzx, lbzux
        const ea = this.eaX(rA, rB, xo === 119);
        const v = mem.r8(ea);
        if (xo === 119) this.updX(rA, rB);
        lo[rD] = v; hi[rD] = 0;
        return;
      }
      case 279: case 311: { // lhzx, lhzux
        const ea = this.eaX(rA, rB, xo === 311);
        const v = mem.r16(ea);
        if (xo === 311) this.updX(rA, rB);
        lo[rD] = v; hi[rD] = 0;
        return;
      }
      case 343: case 375: { // lhax, lhaux
        const ea = this.eaX(rA, rB, xo === 375);
        const v = (mem.r16(ea) << 16) >> 16;
        if (xo === 375) this.updX(rA, rB);
        this.setS32(rD, v);
        return;
      }
      case 341: case 373: { // lwax, lwaux
        const ea = this.eaX(rA, rB, xo === 373);
        const v = mem.r32(ea);
        if (xo === 373) this.updX(rA, rB);
        this.setS32(rD, v);
        return;
      }
      case 21: case 53: { // ldx, ldux
        const ea = this.eaX(rA, rB, xo === 53);
        const h = mem.r32(ea), l = mem.r32((ea + 4) >>> 0);
        if (xo === 53) this.updX(rA, rB);
        hi[rD] = h; lo[rD] = l;
        return;
      }
      case 151: case 183: { // stwx, stwux
        const ea = this.eaX(rA, rB, xo === 183);
        mem.w32(ea, lo[rD]);
        if (xo === 183) this.updX(rA, rB);
        return;
      }
      case 215: case 247: { // stbx, stbux
        const ea = this.eaX(rA, rB, xo === 247);
        mem.w8(ea, lo[rD] & 0xFF);
        if (xo === 247) this.updX(rA, rB);
        return;
      }
      case 407: case 439: { // sthx, sthux
        const ea = this.eaX(rA, rB, xo === 439);
        mem.w16(ea, lo[rD] & 0xFFFF);
        if (xo === 439) this.updX(rA, rB);
        return;
      }
      case 149: case 181: { // stdx, stdux
        const ea = this.eaX(rA, rB, xo === 181);
        mem.w32(ea, hi[rD]); mem.w32((ea + 4) >>> 0, lo[rD]);
        if (xo === 181) this.updX(rA, rB);
        return;
      }
      case 534: { // lwbrx
        const v = mem.r32(this.eaX(rA, rB, false));
        lo[rD] = bswap32(v); hi[rD] = 0;
        return;
      }
      case 790: { // lhbrx
        const v = mem.r16(this.eaX(rA, rB, false));
        lo[rD] = ((v & 0xFF) << 8) | (v >>> 8); hi[rD] = 0;
        return;
      }
      case 532: { // ldbrx
        const ea = this.eaX(rA, rB, false);
        const h = mem.r32(ea), l = mem.r32((ea + 4) >>> 0);
        hi[rD] = bswap32(l); lo[rD] = bswap32(h);
        return;
      }
      case 662: mem.w32(this.eaX(rA, rB, false), bswap32(lo[rD])); return; // stwbrx
      case 918: { // sthbrx
        const v = lo[rD] & 0xFFFF;
        mem.w16(this.eaX(rA, rB, false), ((v & 0xFF) << 8) | (v >>> 8));
        return;
      }
      case 660: { // stdbrx
        const ea = this.eaX(rA, rB, false);
        mem.w32(ea, bswap32(lo[rD])); mem.w32((ea + 4) >>> 0, bswap32(hi[rD]));
        return;
      }
      case 20: { // lwarx
        const ea = this.eaX(rA, rB, false);
        this.resv = ea;
        lo[rD] = mem.r32(ea); hi[rD] = 0;
        return;
      }
      case 84: { // ldarx
        const ea = this.eaX(rA, rB, false);
        this.resv = ea;
        hi[rD] = mem.r32(ea); lo[rD] = mem.r32((ea + 4) >>> 0);
        return;
      }
      case 150: case 214: { // stwcx., stdcx.
        const ea = this.eaX(rA, rB, false);
        let ok = this.resv === ea;
        if (ok) {
          if (xo === 150) mem.w32(ea, lo[rD]);
          else { mem.w32(ea, hi[rD]); mem.w32((ea + 4) >>> 0, lo[rD]); }
        }
        this.resv = -1;
        this.setCRField(0, (ok ? 2 : 0) | this.so);
        return;
      }
      case 535: case 567: { // lfsx, lfsux
        const ea = this.eaX(rA, rB, xo === 567);
        this.lfs(rD, ea);
        if (xo === 567) this.updX(rA, rB);
        return;
      }
      case 599: case 631: { // lfdx, lfdux
        const ea = this.eaX(rA, rB, xo === 631);
        this.setFW(rD, mem.r32(ea), mem.r32((ea + 4) >>> 0));
        if (xo === 631) this.updX(rA, rB);
        return;
      }
      case 663: case 695: { // stfsx, stfsux
        const ea = this.eaX(rA, rB, xo === 695);
        this.stfs(rD, ea);
        if (xo === 695) this.updX(rA, rB);
        return;
      }
      case 727: case 759: { // stfdx, stfdux
        const ea = this.eaX(rA, rB, xo === 759);
        mem.w32(ea, this.fHiW(rD)); mem.w32((ea + 4) >>> 0, this.fLoW(rD));
        if (xo === 759) this.updX(rA, rB);
        return;
      }
      case 983: // stfiwx
        mem.w32(this.eaX(rA, rB, false), this.fLoW(rD));
        return;
      case 1014: { // dcbz (e dcbz128 no Xenon, com o bit L)
        const size = (ins & 0x00200000) ? 128 : 32;
        const ea = (this.eaX(rA, rB, false) & ~(size - 1)) >>> 0;
        mem.fill(ea, size, 0);
        return;
      }
      // dicas de cache e sincronização: sem efeito num interpretador
      case 54: case 86: case 246: case 278: case 470: case 982: case 598: case 854:
        return;

      // ---- vetores (AltiVec/VMX) com endereço ---------------------------
      case 103: case 359: { // lvx, lvxl
        const ea = (this.eaX(rA, rB, false) & ~15) >>> 0;
        this.lvx(rD, ea);
        return;
      }
      case 231: case 487: { // stvx, stvxl
        const ea = (this.eaX(rA, rB, false) & ~15) >>> 0;
        this.stvx(rD, ea);
        return;
      }
      case 6: case 38: { // lvsl, lvsr
        const sh = this.eaX(rA, rB, false) & 15;
        const base = rD * 4;
        for (let i = 0; i < 16; i++) {
          const b = xo === 6 ? sh + i : 16 - sh + i;
          this.setVB(base, i, b);
        }
        return;
      }
      case 7: { // lvebx
        const ea = this.eaX(rA, rB, false);
        this.setVB(rD * 4, ea & 15, mem.r8(ea));
        return;
      }
      case 39: { // lvehx
        const ea = this.eaX(rA, rB, false) & ~1;
        const v = mem.r16(ea >>> 0);
        this.setVB(rD * 4, ea & 15, v >>> 8);
        this.setVB(rD * 4, (ea & 15) + 1, v & 0xFF);
        return;
      }
      case 71: { // lvewx
        const ea = (this.eaX(rA, rB, false) & ~3) >>> 0;
        this.v[rD * 4 + ((ea & 15) >>> 2)] = mem.r32(ea);
        return;
      }
      case 135: { // stvebx
        const ea = this.eaX(rA, rB, false);
        mem.w8(ea, this.getVB(rD * 4, ea & 15));
        return;
      }
      case 167: { // stvehx
        const ea = (this.eaX(rA, rB, false) & ~1) >>> 0;
        const i = ea & 15;
        mem.w16(ea, (this.getVB(rD * 4, i) << 8) | this.getVB(rD * 4, i + 1));
        return;
      }
      case 199: { // stvewx
        const ea = (this.eaX(rA, rB, false) & ~3) >>> 0;
        mem.w32(ea, this.v[rD * 4 + ((ea & 15) >>> 2)]);
        return;
      }
      default:
        this.execXO(ins, pc, rD, rA, rB, xo);
        return;
    }
    // instruções lógicas e de deslocamento: resultado em rA
    if (rc) this.cr0(rA);
  }

  // Formas XO (aritméticas), com bit OE (overflow) opcional.
  execXO(ins, pc, rD, rA, rB, xo) {
    const hi = this.hi, lo = this.lo;
    const rc = ins & 1;
    const xo9 = xo & 0x1FF;
    const oe = (ins >>> 10) & 1;
    switch (xo9) {
      case 266: { // add
        const aH = hi[rA], bH = hi[rB];
        this.add64(rD, aH, lo[rA], bH, lo[rB], 0);
        if (oe) this.ovfAdd(aH, bH, rD);
        break;
      }
      case 10: { // addc
        const aH = hi[rA], bH = hi[rB];
        this.ca = this.add64(rD, aH, lo[rA], bH, lo[rB], 0);
        if (oe) this.ovfAdd(aH, bH, rD);
        break;
      }
      case 138: { // adde
        const aH = hi[rA], bH = hi[rB];
        this.ca = this.add64(rD, aH, lo[rA], bH, lo[rB], this.ca);
        if (oe) this.ovfAdd(aH, bH, rD);
        break;
      }
      case 202: { // addze
        const aH = hi[rA];
        this.ca = this.add64(rD, aH, lo[rA], 0, 0, this.ca);
        if (oe) this.ovfAdd(aH, 0, rD);
        break;
      }
      case 234: { // addme
        const aH = hi[rA];
        this.ca = this.add64(rD, aH, lo[rA], 0xFFFFFFFF, 0xFFFFFFFF, this.ca);
        if (oe) this.ovfAdd(aH, 0xFFFFFFFF, rD);
        break;
      }
      case 40: { // subf: rD = rB - rA
        const nH = (~hi[rA]) >>> 0, bH = hi[rB];
        this.add64(rD, nH, (~lo[rA]) >>> 0, bH, lo[rB], 1);
        if (oe) this.ovfAdd(nH, bH, rD);
        break;
      }
      case 8: { // subfc
        const nH = (~hi[rA]) >>> 0, bH = hi[rB];
        this.ca = this.add64(rD, nH, (~lo[rA]) >>> 0, bH, lo[rB], 1);
        if (oe) this.ovfAdd(nH, bH, rD);
        break;
      }
      case 136: { // subfe
        const nH = (~hi[rA]) >>> 0, bH = hi[rB];
        this.ca = this.add64(rD, nH, (~lo[rA]) >>> 0, bH, lo[rB], this.ca);
        if (oe) this.ovfAdd(nH, bH, rD);
        break;
      }
      case 200: { // subfze
        const nH = (~hi[rA]) >>> 0;
        this.ca = this.add64(rD, nH, (~lo[rA]) >>> 0, 0, 0, this.ca);
        if (oe) this.ovfAdd(nH, 0, rD);
        break;
      }
      case 232: { // subfme
        const nH = (~hi[rA]) >>> 0;
        this.ca = this.add64(rD, nH, (~lo[rA]) >>> 0, 0xFFFFFFFF, 0xFFFFFFFF, this.ca);
        if (oe) this.ovfAdd(nH, 0xFFFFFFFF, rD);
        break;
      }
      case 104: { // neg
        const nH = (~hi[rA]) >>> 0;
        this.add64(rD, nH, (~lo[rA]) >>> 0, 0, 0, 1);
        if (oe) this.ovfAdd(nH, 0, rD);
        break;
      }
      case 235: { // mullw
        const a = lo[rA], b = lo[rB];
        const l = Math.imul(a, b) >>> 0;
        const h = mulhs(a, b);
        lo[rD] = l; hi[rD] = h;
        if (oe) { this.ov = ((h | 0) !== ((l | 0) >> 31)) ? 1 : 0; if (this.ov) this.so = 1; }
        break;
      }
      case 75: { // mulhw
        const h = mulhs(lo[rA], lo[rB]);
        lo[rD] = h; hi[rD] = 0; // parte alta indefinida pela ISA (zero, como no qemu)
        break;
      }
      case 11: { // mulhwu
        const h = mulhu(lo[rA], lo[rB]);
        lo[rD] = h; hi[rD] = 0;
        break;
      }
      case 233: { // mulld
        if (!oe) {
          // só os 64 bits baixos: dá para fazer em partes de 32 bits, sem BigInt
          const a = lo[rA], b = lo[rB];
          const h = (mulhu(a, b) + Math.imul(hi[rA], b) + Math.imul(a, hi[rB])) >>> 0;
          lo[rD] = Math.imul(a, b); hi[rD] = h;
          break;
        }
        const p = this.bigS(rA) * this.bigS(rB);
        this.setBig(rD, p);
        this.ov = BigInt.asIntN(64, p) !== p ? 1 : 0; if (this.ov) this.so = 1;
        break;
      }
      case 73: // mulhd
        this.setBig(rD, (this.bigS(rA) * this.bigS(rB)) >> 64n);
        break;
      case 9: // mulhdu
        this.setBig(rD, (this.big(rA) * this.big(rB)) >> 64n);
        break;
      case 491: { // divw
        const a = lo[rA] | 0, b = lo[rB] | 0;
        let bad = b === 0 || (a === -2147483648 && b === -1);
        if (bad) { lo[rD] = 0; hi[rD] = 0; }
        else { lo[rD] = (a / b) | 0; hi[rD] = 0; }
        if (oe) { this.ov = bad ? 1 : 0; if (bad) this.so = 1; }
        break;
      }
      case 459: { // divwu
        const a = lo[rA], b = lo[rB];
        if (b === 0) { lo[rD] = 0; hi[rD] = 0; }
        else { lo[rD] = Math.floor(a / b); hi[rD] = 0; }
        if (oe) { this.ov = b === 0 ? 1 : 0; if (this.ov) this.so = 1; }
        break;
      }
      case 489: { // divd
        const a = this.bigS(rA), b = this.bigS(rB);
        const bad = b === 0n || (a === -(1n << 63n) && b === -1n);
        this.setBig(rD, bad ? 0n : a / b);
        if (oe) { this.ov = bad ? 1 : 0; if (bad) this.so = 1; }
        break;
      }
      case 457: { // divdu
        const a = this.big(rA), b = this.big(rB);
        this.setBig(rD, b === 0n ? 0n : a / b);
        if (oe) { this.ov = b === 0n ? 1 : 0; if (this.ov) this.so = 1; }
        break;
      }
      default:
        this.bad(ins, pc);
    }
    if (rc) this.cr0(rD);
    return;
  }

  mulhs(a, b) { return mulhs(a, b); }

  ovfAdd(aH, bH, d) {
    this.ovf(aH, bH, d);
  }

  eaX(rA, rB, update) {
    return ((rA === 0 && !update ? 0 : this.lo[rA]) + this.lo[rB]) >>> 0;
  }

  sraw(d, x, n) {
    let r;
    if (n & 32) {
      r = x < 0 ? -1 : 0;
      this.ca = x < 0 ? 1 : 0;
    } else {
      r = x >> n;
      this.ca = (x < 0 && n > 0 && (x & ((1 << n) - 1)) !== 0) ? 1 : 0;
    }
    this.setS32(d, r);
  }

  shl64(d, h, l, n) {
    if (n === 0) { this.hi[d] = h; this.lo[d] = l; }
    else if (n >= 32) { this.hi[d] = l << (n - 32); this.lo[d] = 0; }
    else { this.hi[d] = (h << n) | (l >>> (32 - n)); this.lo[d] = l << n; }
  }

  shr64(d, h, l, n) {
    if (n === 0) { this.hi[d] = h; this.lo[d] = l; }
    else if (n >= 32) { this.lo[d] = h >>> (n - 32); this.hi[d] = 0; }
    else { this.lo[d] = (l >>> n) | (h << (32 - n)); this.hi[d] = h >>> n; }
  }

  sar64(d, h, l, n) {
    const neg = (h | 0) < 0;
    if (n >= 64) {
      this.ca = neg && (h !== 0 || l !== 0) ? 1 : 0;
      this.hi[d] = neg ? 0xFFFFFFFF : 0;
      this.lo[d] = neg ? 0xFFFFFFFF : 0;
      return;
    }
    // bits que saem pela direita
    let lost = false;
    if (n > 0) {
      if (n >= 32) lost = l !== 0 || (n > 32 && (h & ((n - 32 >= 32) ? 0xFFFFFFFF : ((1 << (n - 32)) - 1))) !== 0);
      else lost = (l & ((1 << n) - 1)) !== 0;
    }
    this.ca = neg && lost ? 1 : 0;
    if (n === 0) { this.hi[d] = h; this.lo[d] = l; }
    else if (n >= 32) { this.lo[d] = (h | 0) >> (n - 32); this.hi[d] = neg ? 0xFFFFFFFF : 0; }
    else { this.lo[d] = (l >>> n) | (h << (32 - n)); this.hi[d] = (h | 0) >> n; }
  }

  timeBase() {
    // O Xenon conta o time base a 49,875 MHz; aqui avança com as instruções.
    return Math.floor(this.icount / 4);
  }

  mfspr(d, spr, ins, pc) {
    const hi = this.hi, lo = this.lo;
    switch (spr) {
      case 1: lo[d] = this.xer; hi[d] = 0; return;
      case 8: lo[d] = this.lr; hi[d] = this.lrH; return;
      case 9: lo[d] = this.ctr; hi[d] = this.ctrH; return;
      case 256: lo[d] = this.vrsave; hi[d] = 0; return;
      case 268: { const t = this.timeBase(); lo[d] = t; hi[d] = Math.floor(t / TWO32); return; }
      case 269: lo[d] = Math.floor(this.timeBase() / TWO32); hi[d] = 0; return;
      case 287: lo[d] = 0x00710800; hi[d] = 0; return; // PVR do Xenon
      case 272: case 273: case 274: case 275: lo[d] = this.sprg[spr - 272]; hi[d] = 0; return;
      case 1023: lo[d] = 0; hi[d] = 0; return; // PIR: núcleo 0
      default:
        throw new CpuError('Registrador especial não suportado (mfspr ' + spr + ')', pc, ins);
    }
  }

  mtspr(s, spr, ins, pc) {
    const v = this.lo[s];
    switch (spr) {
      case 1: this.xer = v; return;
      case 8: this.lr = v; this.lrH = this.hi[s]; return;
      case 9: this.ctr = v; this.ctrH = this.hi[s]; return;
      case 256: this.vrsave = v; return;
      case 272: case 273: case 274: case 275: this.sprg[spr - 272] = v; return;
      default:
        throw new CpuError('Registrador especial não suportado (mtspr ' + spr + ')', pc, ins);
    }
  }

  // ---- opcode 59: ponto flutuante de precisão simples ------------------
  exec59(ins, pc, d, a, b) {
    const c = (ins >>> 6) & 31;
    const xo = (ins >>> 1) & 31;
    const f = this.f;
    switch (xo) {
      case 18: this.fres(d, f[a] / f[b], a, b, -1, true); break; // fdivs
      case 20: this.fres(d, f[a] - f[b], a, b, -1, true); break; // fsubs
      case 21: this.fres(d, f[a] + f[b], a, b, -1, true); break; // fadds
      case 22: this.fres(d, Math.sqrt(f[b]), b, -1, -1, true); break; // fsqrts
      case 24: this.fres(d, 1 / f[b], b, -1, -1, true); break; // fres
      case 25: this.fres(d, f[a] * f[c], a, c, -1, true); break; // fmuls
      case 26: this.fres(d, 1 / Math.sqrt(f[b]), b, -1, -1, true); break; // frsqrtes
      case 28: this.fres(d, fmas(f[a], f[c], -f[b]), a, b, c, true); break; // fmsubs
      case 29: this.fres(d, fmas(f[a], f[c], f[b]), a, b, c, true); break; // fmadds
      case 30: this.fnres(d, fmas(f[a], f[c], -f[b]), a, b, c, true); break; // fnmsubs
      case 31: this.fnres(d, fmas(f[a], f[c], f[b]), a, b, c, true); break; // fnmadds
      default: this.bad(ins, pc);
    }
    if (ins & 1) this.cr1();
  }

  // Resultado negado (fnmadd/fnmsub): NaN não troca de sinal.
  fnres(d, x, a, b, c, single) {
    if (x === x) this.f[d] = single ? Math.fround(-x) : -x;
    else this.fres(d, x, a, b, c, single);
  }

  cr1() {
    this.setCRField(1, (this.fpscr >>> 28) & 0xF);
  }

  // ---- opcode 63: ponto flutuante de precisão dupla --------------------
  exec63(ins, pc, d, a, b) {
    const f = this.f;
    const xo5 = (ins >>> 1) & 31;
    if (xo5 >= 18) {
      const c = (ins >>> 6) & 31;
      switch (xo5) {
        case 18: this.fres(d, f[a] / f[b], a, b, -1, false); break; // fdiv
        case 20: this.fres(d, f[a] - f[b], a, b, -1, false); break; // fsub
        case 21: this.fres(d, f[a] + f[b], a, b, -1, false); break; // fadd
        case 22: this.fres(d, Math.sqrt(f[b]), b, -1, -1, false); break; // fsqrt
        case 23: { // fsel
          const src = f[a] >= 0 ? c : b;
          this.setFW(d, this.fHiW(src), this.fLoW(src));
          break;
        }
        case 24: this.fres(d, 1 / f[b], b, -1, -1, false); break; // fre
        case 25: this.fres(d, f[a] * f[c], a, c, -1, false); break; // fmul
        case 26: this.fres(d, 1 / Math.sqrt(f[b]), b, -1, -1, false); break; // frsqrte
        case 28: this.fres(d, fma(f[a], f[c], -f[b]), a, b, c, false); break; // fmsub
        case 29: this.fres(d, fma(f[a], f[c], f[b]), a, b, c, false); break; // fmadd
        case 30: this.fnres(d, fma(f[a], f[c], -f[b]), a, b, c, false); break; // fnmsub
        case 31: this.fnres(d, fma(f[a], f[c], f[b]), a, b, c, false); break; // fnmadd
        default: this.bad(ins, pc);
      }
      if (ins & 1) this.cr1();
      return;
    }
    const xo = (ins >>> 1) & 0x3FF;
    switch (xo) {
      case 0: case 32: this.fcmp(d >>> 2, f[a], f[b]); return; // fcmpu, fcmpo
      case 12: { // frsp
        if (this.isNaNReg(b)) this.fres(d, NaN, b, -1, -1, true);
        else f[d] = Math.fround(f[b]);
        break;
      }
      case 14: case 15: { // fctiw, fctiwz
        const x = f[b];
        const v = this.toInt32(x, xo === 15 ? 1 : this.roundMode());
        this.setFW(d, (v | 0) < 0 && x === x ? 0xFFFFFFFF : 0, v);
        break;
      }
      case 814: case 815: // fctid, fctidz
        this.toInt64(d, f[b], xo === 815 ? 1 : this.roundMode());
        break;
      case 846: { // fcfid
        const h = this.fHiW(b) | 0, l = this.fLoW(b);
        f[d] = h * TWO32 + l;
        break;
      }
      case 40: this.setFW(d, (this.fHiW(b) ^ 0x80000000) >>> 0, this.fLoW(b)); break; // fneg
      case 72: this.setFW(d, this.fHiW(b), this.fLoW(b)); break; // fmr
      case 136: this.setFW(d, (this.fHiW(b) | 0x80000000) >>> 0, this.fLoW(b)); break; // fnabs
      case 264: this.setFW(d, (this.fHiW(b) & 0x7FFFFFFF) >>> 0, this.fLoW(b)); break; // fabs
      case 583: this.setFW(d, 0xFFF80000, this.fpscr); break; // mffs
      case 711: { // mtfsf
        const fm = (ins >>> 17) & 0xFF;
        let m = 0;
        for (let i = 0; i < 8; i++) if (fm & (0x80 >>> i)) m |= 0xF << (28 - 4 * i);
        this.fpscr = ((this.fLoW(b) & m) | (this.fpscr & ~m)) >>> 0;
        break;
      }
      case 134: { // mtfsfi
        const crf = d >>> 2, imm = (ins >>> 12) & 0xF;
        const sh = 28 - 4 * crf;
        this.fpscr = ((this.fpscr & ~(0xF << sh)) | (imm << sh)) >>> 0;
        break;
      }
      case 38: this.fpscr = (this.fpscr | (1 << (31 - d))) >>> 0; break; // mtfsb1
      case 70: this.fpscr = (this.fpscr & ~(1 << (31 - d))) >>> 0; break; // mtfsb0
      case 64: { // mcrfs
        const s = a >>> 2;
        this.setCRField(d >>> 2, (this.fpscr >>> (28 - 4 * s)) & 0xF);
        return;
      }
      default: this.bad(ins, pc);
    }
    if (ins & 1) this.cr1();
  }

  // ---- vetores (VMX / AltiVec) ------------------------------------------
  // Cada registrador vetorial tem 4 palavras de 32 bits; a palavra 0 é a
  // mais significativa (ordem big-endian, como no console).

  getVB(base, i) { return (this.v[base + (i >>> 2)] >>> (24 - 8 * (i & 3))) & 0xFF; }
  setVB(base, i, b) {
    const w = base + (i >>> 2), sh = 24 - 8 * (i & 3);
    this.v[w] = (this.v[w] & ~(0xFF << sh)) | ((b & 0xFF) << sh);
  }

  lvx(d, ea) {
    for (let i = 0; i < 4; i++) this.v[d * 4 + i] = this.mem.r32((ea + 4 * i) >>> 0);
  }

  stvx(s, ea) {
    for (let i = 0; i < 4; i++) this.mem.w32((ea + 4 * i) >>> 0, this.v[s * 4 + i]);
  }

  execVMX(ins, pc) {
    // Implementação mínima do VMX padrão (não do VMX128 estendido do Xenon).
    const d = (ins >>> 21) & 31, a = (ins >>> 16) & 31, b = (ins >>> 11) & 31, c = (ins >>> 6) & 31;
    const v = this.v;
    const D = d * 4, A = a * 4, B = b * 4, C = c * 4;
    const xo6 = ins & 0x3F;
    const vf = this.vf || (this.vf = new Float32Array(this.v.buffer));
    const vfOp = (fn) => { const r = [0, 1, 2, 3].map(i => fn(vf[A + i], vf[B + i], vf[C + i])); for (let i = 0; i < 4; i++) vf[D + i] = r[i]; };
    switch (xo6) {
      case 42: { // vsel
        for (let i = 0; i < 4; i++) v[D + i] = (v[A + i] & ~v[C + i]) | (v[B + i] & v[C + i]);
        return;
      }
      case 43: { // vperm
        const src = new Uint8Array(32);
        for (let i = 0; i < 16; i++) { src[i] = this.getVB(A, i); src[16 + i] = this.getVB(B, i); }
        const out = [];
        for (let i = 0; i < 16; i++) out.push(src[this.getVB(C, i) & 31]);
        for (let i = 0; i < 16; i++) this.setVB(D, i, out[i]);
        return;
      }
      case 44: { // vsldoi
        const sh = (ins >>> 6) & 15;
        const src = new Uint8Array(32);
        for (let i = 0; i < 16; i++) { src[i] = this.getVB(A, i); src[16 + i] = this.getVB(B, i); }
        for (let i = 0; i < 16; i++) this.setVB(D, i, src[sh + i]);
        return;
      }
      case 46: vfOp((x, y, z) => Math.fround(x * z + y)); return; // vmaddfp
      case 47: vfOp((x, y, z) => Math.fround(-(x * z - y))); return; // vnmsubfp
    }
    const xo = ins & 0x7FF;
    switch (xo) {
      case 10: vfOp((x, y) => x + y); return; // vaddfp
      case 74: vfOp((x, y) => x - y); return; // vsubfp
      case 1028: for (let i = 0; i < 4; i++) v[D + i] = v[A + i] & v[B + i]; return; // vand
      case 1092: for (let i = 0; i < 4; i++) v[D + i] = v[A + i] & ~v[B + i]; return; // vandc
      case 1156: for (let i = 0; i < 4; i++) v[D + i] = v[A + i] | v[B + i]; return; // vor
      case 1220: for (let i = 0; i < 4; i++) v[D + i] = v[A + i] ^ v[B + i]; return; // vxor
      case 1284: for (let i = 0; i < 4; i++) v[D + i] = ~(v[A + i] | v[B + i]); return; // vnor
      case 128: for (let i = 0; i < 4; i++) v[D + i] = v[A + i] + v[B + i]; return; // vadduwm
      case 1152: for (let i = 0; i < 4; i++) v[D + i] = v[A + i] - v[B + i]; return; // vsubuwm
      case 140: { const r = [v[A], v[B], v[A + 1], v[B + 1]]; v.set(r, D); return; } // vmrghw
      case 396: { const r = [v[A + 2], v[B + 2], v[A + 3], v[B + 3]]; v.set(r, D); return; } // vmrglw
      case 652: { const w = v[B + (a & 3)]; v.fill(w, D, D + 4); return; } // vspltw
      case 908: { const s = (a << 27) >> 27; v.fill(s >>> 0, D, D + 4); return; } // vspltisw
      case 1034: vfOp((x, y) => Math.max(x, y)); return; // vmaxfp
      case 1098: vfOp((x, y) => Math.min(x, y)); return; // vminfp
      case 266: vfOp((x, y) => 1 / y); return; // vrefp
      case 330: vfOp((x, y) => 1 / Math.sqrt(y)); return; // vrsqrtefp
      case 842: { // vcfsx
        const s = 2 ** -a;
        for (let i = 0; i < 4; i++) vf[D + i] = (v[B + i] | 0) * s;
        return;
      }
      case 970: { // vctsxs
        const s = 2 ** a;
        for (let i = 0; i < 4; i++) {
          let x = Math.trunc(vf[B + i] * s);
          if (x !== x) x = 0;
          v[D + i] = Math.max(-2147483648, Math.min(2147483647, x)) >>> 0;
        }
        return;
      }
    }
    this.bad(ins, pc);
  }
}

function roundEven(x) {
  const r = Math.round(x);
  // Math.round arredonda .5 para cima; corrige empates para o par
  if (Math.abs(x % 1) === 0.5 && r % 2 !== 0) return r - 1;
  return r;
}

function bswap32(v) {
  return (((v & 0xFF) << 24) | ((v & 0xFF00) << 8) | ((v >>> 8) & 0xFF00) | (v >>> 24)) >>> 0;
}

function popb(x) {
  let r = 0;
  for (let i = 0; i < 4; i++) {
    let b = (x >>> (8 * i)) & 0xFF, n = 0;
    while (b) { n += b & 1; b >>>= 1; }
    r |= n << (8 * i);
  }
  return r >>> 0;
}
