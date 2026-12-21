// Desmontador PowerPC (para o painel de depuração): instrução -> texto.

const r = (n) => 'r' + n;
const f = (n) => 'f' + n;
const hx = (v) => (v < 0 ? '-0x' + (-v).toString(16) : '0x' + v.toString(16));
const ux = (v) => '0x' + (v >>> 0).toString(16);

const OP31 = {
  266: 'add', 10: 'addc', 138: 'adde', 202: 'addze', 234: 'addme', 40: 'subf', 8: 'subfc', 136: 'subfe',
  200: 'subfze', 232: 'subfme', 104: 'neg', 235: 'mullw', 75: 'mulhw', 11: 'mulhwu', 233: 'mulld', 73: 'mulhd',
  9: 'mulhdu', 491: 'divw', 459: 'divwu', 489: 'divd', 457: 'divdu',
};
const LOGIC31 = { 28: 'and', 60: 'andc', 124: 'nor', 284: 'eqv', 316: 'xor', 412: 'orc', 444: 'or', 476: 'nand', 24: 'slw', 536: 'srw', 792: 'sraw', 27: 'sld', 539: 'srd', 794: 'srad' };
const UNARY31 = { 26: 'cntlzw', 58: 'cntlzd', 922: 'extsh', 954: 'extsb', 986: 'extsw' };
const MEMX31 = {
  23: 'lwzx', 55: 'lwzux', 87: 'lbzx', 119: 'lbzux', 279: 'lhzx', 311: 'lhzux', 343: 'lhax', 375: 'lhaux', 341: 'lwax', 373: 'lwaux',
  21: 'ldx', 53: 'ldux', 151: 'stwx', 183: 'stwux', 215: 'stbx', 247: 'stbux', 407: 'sthx', 439: 'sthux', 149: 'stdx', 181: 'stdux',
  534: 'lwbrx', 790: 'lhbrx', 662: 'stwbrx', 918: 'sthbrx', 20: 'lwarx', 84: 'ldarx', 150: 'stwcx.', 214: 'stdcx.',
  1014: 'dcbz', 54: 'dcbst', 86: 'dcbf', 246: 'dcbtst', 278: 'dcbt', 470: 'dcbi', 982: 'icbi', 103: 'lvx', 231: 'stvx',
};
const FMEMX31 = { 535: 'lfsx', 567: 'lfsux', 599: 'lfdx', 631: 'lfdux', 663: 'stfsx', 695: 'stfsux', 727: 'stfdx', 759: 'stfdux', 983: 'stfiwx' };
const MEMD = { 32: 'lwz', 33: 'lwzu', 34: 'lbz', 35: 'lbzu', 36: 'stw', 37: 'stwu', 38: 'stb', 39: 'stbu', 40: 'lhz', 41: 'lhzu', 42: 'lha', 43: 'lhau', 44: 'sth', 45: 'sthu', 46: 'lmw', 47: 'stmw' };
const FMEMD = { 48: 'lfs', 49: 'lfsu', 50: 'lfd', 51: 'lfdu', 52: 'stfs', 53: 'stfsu', 54: 'stfd', 55: 'stfdu' };
const FA = { 18: 'fdiv', 20: 'fsub', 21: 'fadd', 22: 'fsqrt', 23: 'fsel', 24: 'fre', 25: 'fmul', 26: 'frsqrte', 28: 'fmsub', 29: 'fmadd', 30: 'fnmsub', 31: 'fnmadd' };
const FX = { 0: 'fcmpu', 32: 'fcmpo', 12: 'frsp', 14: 'fctiw', 15: 'fctiwz', 814: 'fctid', 815: 'fctidz', 846: 'fcfid', 40: 'fneg', 72: 'fmr', 136: 'fnabs', 264: 'fabs', 583: 'mffs', 711: 'mtfsf' };
const CROPS = { 33: 'crnor', 129: 'crandc', 193: 'crxor', 225: 'crnand', 257: 'crand', 289: 'creqv', 417: 'crorc', 449: 'cror' };
const SPR = { 1: 'xer', 8: 'lr', 9: 'ctr', 256: 'vrsave', 268: 'tbl', 269: 'tbu', 287: 'pvr' };
const COND = ['lt', 'gt', 'eq', 'so'];

function branchCond(BO, BI) {
  const crf = BI >>> 2, bit = BI & 3;
  const crs = crf ? `cr${crf}, ` : '';
  if ((BO & 0x14) === 0x14) return { m: '', ops: '' };
  if ((BO & 0x1C) === 0x0C) return { m: COND[bit], ops: crs };
  if ((BO & 0x1C) === 0x04) return { m: ['ge', 'le', 'ne', 'ns'][bit], ops: crs };
  if ((BO & 0x16) === 0x10) return { m: 'dnz', ops: '' };
  if ((BO & 0x16) === 0x12) return { m: 'dz', ops: '' };
  return { m: 'c', ops: `${BO}, ${BI}, ` };
}

export function disasm(ins, pc) {
  ins >>>= 0;
  const op = ins >>> 26;
  const d = (ins >>> 21) & 31, a = (ins >>> 16) & 31, b = (ins >>> 11) & 31, c = (ins >>> 6) & 31;
  const simm = (ins << 16) >> 16, uimm = ins & 0xFFFF;
  const dot = ins & 1 ? '.' : '';
  switch (op) {
    case 14: return a === 0 ? `li ${r(d)}, ${simm}` : simm < 0 ? `subi ${r(d)}, ${r(a)}, ${-simm}` : `addi ${r(d)}, ${r(a)}, ${simm}`;
    case 15: return a === 0 ? `lis ${r(d)}, ${hx(simm)}` : `addis ${r(d)}, ${r(a)}, ${hx(simm)}`;
    case 12: return `addic ${r(d)}, ${r(a)}, ${simm}`;
    case 13: return `addic. ${r(d)}, ${r(a)}, ${simm}`;
    case 8: return `subfic ${r(d)}, ${r(a)}, ${simm}`;
    case 7: return `mulli ${r(d)}, ${r(a)}, ${simm}`;
    case 10: return `cmpl${d & 1 ? 'd' : 'w'}i ${d >>> 2 ? 'cr' + (d >>> 2) + ', ' : ''}${r(a)}, ${uimm}`;
    case 11: return `cmp${d & 1 ? 'd' : 'w'}i ${d >>> 2 ? 'cr' + (d >>> 2) + ', ' : ''}${r(a)}, ${simm}`;
    case 24: return ins === 0x60000000 ? 'nop' : `ori ${r(a)}, ${r(d)}, ${ux(uimm)}`;
    case 25: return `oris ${r(a)}, ${r(d)}, ${ux(uimm)}`;
    case 26: return `xori ${r(a)}, ${r(d)}, ${ux(uimm)}`;
    case 27: return `xoris ${r(a)}, ${r(d)}, ${ux(uimm)}`;
    case 28: return `andi. ${r(a)}, ${r(d)}, ${ux(uimm)}`;
    case 29: return `andis. ${r(a)}, ${r(d)}, ${ux(uimm)}`;
    case 20: return `rlwimi${dot} ${r(a)}, ${r(d)}, ${b}, ${c}, ${(ins >>> 1) & 31}`;
    case 21: {
      const mb = c, me = (ins >>> 1) & 31;
      if (mb === 0 && me === 31 - b) return `slwi${dot} ${r(a)}, ${r(d)}, ${b}`;
      if (me === 31 && b === 32 - mb && b) return `srwi${dot} ${r(a)}, ${r(d)}, ${mb}`;
      if (b === 0 && me === 31) return `clrlwi${dot} ${r(a)}, ${r(d)}, ${mb}`;
      return `rlwinm${dot} ${r(a)}, ${r(d)}, ${b}, ${mb}, ${me}`;
    }
    case 23: return `rlwnm${dot} ${r(a)}, ${r(d)}, ${r(b)}, ${c}, ${(ins >>> 1) & 31}`;
    case 30: {
      const mb = ((ins >>> 6) & 0x1F) | (ins & 0x20), sh = b | ((ins & 2) << 4);
      const names = ['rldicl', 'rldicr', 'rldic', 'rldimi'];
      const x = (ins >>> 2) & 7;
      if (x === 0 && sh === 0) return `clrldi${dot} ${r(a)}, ${r(d)}, ${mb}`;
      if (x === 0 && mb === 64 - sh) return `srdi${dot} ${r(a)}, ${r(d)}, ${mb}`;
      if (x === 1 && mb === 63 - sh) return `sldi${dot} ${r(a)}, ${r(d)}, ${sh}`;
      if (x < 4) return `${names[x]}${dot} ${r(a)}, ${r(d)}, ${sh}, ${mb}`;
      return `${((ins >>> 1) & 15) === 8 ? 'rldcl' : 'rldcr'}${dot} ${r(a)}, ${r(d)}, ${r(b)}, ${mb}`;
    }
    case 18: {
      const li = ((ins << 6) >> 6) & ~3;
      const t = ins & 2 ? li >>> 0 : (pc + li) >>> 0;
      return `b${ins & 1 ? 'l' : ''}${ins & 2 ? 'a' : ''} ${ux(t)}`;
    }
    case 16: {
      const bd = ((ins << 16) >> 16) & ~3;
      const t = ins & 2 ? bd >>> 0 : (pc + bd) >>> 0;
      const { m, ops } = branchCond(d, a);
      return `b${m}${ins & 1 ? 'l' : ''} ${ops}${ux(t)}`;
    }
    case 17: return 'sc';
    case 19: {
      const xo = (ins >>> 1) & 0x3FF;
      if (xo === 16 || xo === 528) {
        const { m, ops } = branchCond(d, a);
        const base = xo === 16 ? 'lr' : 'ctr';
        return `b${m}${base}${ins & 1 ? 'l' : ''}${ops ? ' ' + ops.replace(/, $/, '') : ''}`;
      }
      if (xo === 0) return `mcrf cr${d >>> 2}, cr${a >>> 2}`;
      if (xo === 150) return 'isync';
      if (CROPS[xo]) return `${CROPS[xo]} ${d}, ${a}, ${b}`;
      break;
    }
    case 31: {
      const xo = (ins >>> 1) & 0x3FF;
      if (xo === 0 || xo === 32) return `cmp${xo ? 'l' : ''}${d & 1 ? 'd' : 'w'} ${d >>> 2 ? 'cr' + (d >>> 2) + ', ' : ''}${r(a)}, ${r(b)}`;
      if (xo === 444 && d === b) return `mr${dot} ${r(a)}, ${r(d)}`;
      if (LOGIC31[xo]) return `${LOGIC31[xo]}${dot} ${r(a)}, ${r(d)}, ${r(b)}`;
      if (UNARY31[xo]) return `${UNARY31[xo]}${dot} ${r(a)}, ${r(d)}`;
      if (xo === 824) return `srawi${dot} ${r(a)}, ${r(d)}, ${b}`;
      if (xo === 826 || xo === 827) return `sradi${dot} ${r(a)}, ${r(d)}, ${b | ((ins & 2) << 4)}`;
      if (MEMX31[xo]) return `${MEMX31[xo]} ${/dcb|icbi/.test(MEMX31[xo]) ? '' : (xo === 103 || xo === 231 ? 'v' + d : r(d)) + ', '}${r(a)}, ${r(b)}`;
      if (FMEMX31[xo]) return `${FMEMX31[xo]} ${f(d)}, ${r(a)}, ${r(b)}`;
      if (xo === 339 || xo === 467) {
        const spr = a | (b << 5);
        const n = SPR[spr] || String(spr);
        return xo === 339 ? `mf${SPR[spr] || 'spr'} ${r(d)}${SPR[spr] ? '' : ', ' + spr}` : `mt${SPR[spr] || 'spr'} ${SPR[spr] ? '' : spr + ', '}${r(d)}`;
      }
      if (xo === 19) return `mfcr ${r(d)}`;
      if (xo === 144) return `mtcrf ${ux((ins >>> 12) & 0xFF)}, ${r(d)}`;
      if (xo === 371) return `mftb ${r(d)}`;
      if (xo === 83) return `mfmsr ${r(d)}`;
      if (xo === 146 || xo === 178) return `mtmsr${xo === 178 ? 'd' : ''} ${r(d)}`;
      if (xo === 598) return 'sync';
      if (xo === 854) return 'eieio';
      if (xo === 4) return ins === 0x7FE00008 ? 'trap' : `tw ${d}, ${r(a)}, ${r(b)}`;
      if (xo === 68) return `td ${d}, ${r(a)}, ${r(b)}`;
      const x9 = xo & 0x1FF;
      if (OP31[x9]) {
        const o = (ins >>> 10) & 1 ? 'o' : '';
        const one = [104, 200, 202, 232, 234].includes(x9);
        return `${OP31[x9]}${o}${dot} ${r(d)}, ${r(a)}${one ? '' : ', ' + r(b)}`;
      }
      break;
    }
    case 58: {
      const ds = simm & ~3;
      return `${['ld', 'ldu', 'lwa'][ins & 3] || '?'} ${r(d)}, ${ds}(${r(a)})`;
    }
    case 62: return `${['std', 'stdu'][ins & 3] || '?'} ${r(d)}, ${simm & ~3}(${r(a)})`;
    case 59: case 63: {
      const xo5 = (ins >>> 1) & 31;
      const s = op === 59 ? 's' : '';
      if (xo5 >= 18 && FA[xo5]) {
        const n = FA[xo5] + s + dot;
        if (xo5 === 25) return `${n} ${f(d)}, ${f(a)}, ${f(c)}`;
        if (xo5 === 22 || xo5 === 24 || xo5 === 26) return `${n} ${f(d)}, ${f(b)}`;
        if (xo5 >= 28 || xo5 === 23) return `${n} ${f(d)}, ${f(a)}, ${f(c)}, ${f(b)}`;
        return `${n} ${f(d)}, ${f(a)}, ${f(b)}`;
      }
      if (op === 63) {
        const xo = (ins >>> 1) & 0x3FF;
        if (xo === 0 || xo === 32) return `${FX[xo]} cr${d >>> 2}, ${f(a)}, ${f(b)}`;
        if (xo === 583) return `mffs ${f(d)}`;
        if (FX[xo]) return `${FX[xo]}${dot} ${f(d)}, ${f(b)}`;
      }
      break;
    }
    case 2: return `tdi ${d}, ${r(a)}, ${simm}`;
    case 3: return `twi ${d}, ${r(a)}, ${simm}`;
    case 4: return `(vmx) ${ux(ins)}`;
  }
  if (MEMD[op]) return `${MEMD[op]} ${r(d)}, ${simm}(${r(a)})`;
  if (FMEMD[op]) return `${FMEMD[op]} ${f(d)}, ${simm}(${r(a)})`;
  return `.long ${ux(ins)}`;
}
