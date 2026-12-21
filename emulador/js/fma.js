// Multiplicação-soma fundida (a*b + c com um único arredondamento),
// como as instruções fmadd/fmsub do PowerPC.
//
// Caminho rápido: produto exato por divisão de Veltkamp/Dekker e soma exata
// (TwoSum). Quando o caminho rápido não é exato, calcula com BigInt.

const SPLIT = 134217729; // 2^27 + 1
const dv = new DataView(new ArrayBuffer(8));

export function fma(a, b, c) {
  const p = a * b;
  if (!isFinite(a) || !isFinite(b) || !isFinite(c)) return p + c;
  if (a === 0 || b === 0) return p + c;          // produto exato (zero)
  if (c === 0) return p;                         // um arredondamento só
  if (!isFinite(p) || p === 0) return fmaExact(a, b, c);
  const ap = Math.abs(p), aa = Math.abs(a), ab = Math.abs(b);
  if (ap > 1e300 || ap < 1e-290 || aa > 1e300 || ab > 1e300 || Math.abs(c) > 1e300 || aa < 1e-290 || ab < 1e-290) {
    return fmaExact(a, b, c);
  }
  // erro do produto
  let t = SPLIT * a;
  const ah = t - (t - a), al = a - ah;
  t = SPLIT * b;
  const bh = t - (t - b), bl = b - bh;
  const e = ((ah * bh - p) + ah * bl + al * bh) + al * bl;
  // p + c exato: s + err
  const s = p + c;
  const bb = s - p;
  const err = (p - (s - bb)) + (c - bb);
  // a*b + c = s + err + e exatamente
  const u = err + e;
  if (u - err !== e || u - e !== err) return fmaExact(a, b, c);
  if (u === 0) return s;
  return s + u;
}

// Versão de precisão simples (fmadds): resultado arredondado para float32.
export function fmas(a, b, c) {
  return Math.fround(fma(a, b, c));
}

function decompose(x) {
  dv.setFloat64(0, x);
  const h = dv.getUint32(0), l = dv.getUint32(4);
  const sign = h >>> 31;
  const exp = (h >>> 20) & 0x7FF;
  let m = (BigInt(h & 0xFFFFF) << 32n) | BigInt(l);
  let e;
  if (exp === 0) e = -1074;
  else { m |= 1n << 52n; e = exp - 1075; }
  return { m: sign ? -m : m, e };
}

// Converte m * 2^e (m BigInt) para double com arredondamento correto (par).
function toDouble(m, e) {
  if (m === 0n) return 0;
  const neg = m < 0n;
  if (neg) m = -m;
  // reduz m para no máximo 64 bits, guardando bit "sticky"
  const bits = m.toString(2).length;
  if (bits > 64) {
    const sh = BigInt(bits - 64);
    const rest = m & ((1n << sh) - 1n);
    m = (m >> sh) | (rest !== 0n ? 1n : 0n);
    e += bits - 64;
  }
  // garante arredondamento correto em subnormais: o expoente final do bit
  // menos significativo não pode ficar abaixo de -1074
  const top = e + Math.min(bits, 64) - 1; // expoente do bit mais alto
  if (top - 52 < -1074) {
    const want = -1074;
    const sh = want - e;
    if (sh > 0) {
      const s = BigInt(sh);
      if (sh >= 66) { m = m !== 0n ? 1n : 0n; }
      else {
        const rest = m & ((1n << s) - 1n);
        m = (m >> s);
        // arredonda manualmente para o par
        const half = 1n << (s - 1n);
        if (rest > half || (rest === half && (m & 1n))) m += 1n;
        e = want;
        const r = Number(m) * 2 ** e;
        return neg ? -r : r;
      }
      e = want;
    }
  }
  let r = Number(m); // arredonda para 53 bits (par)
  // multiplica por 2^e em passos para não estourar
  while (e > 0) { const k = Math.min(e, 1000); r *= 2 ** k; e -= k; }
  while (e < 0) { const k = Math.max(e, -1000); r *= 2 ** k; e -= k; }
  return neg ? -r : r;
}

export function fmaExact(a, b, c) {
  if (!isFinite(a) || !isFinite(b) || !isFinite(c)) return a * b + c;
  const A = decompose(a), B = decompose(b), C = decompose(c);
  let pm = A.m * B.m, pe = A.e + B.e;
  let cm = C.m, ce = C.e;
  if (pm === 0n) return a * b + c;
  if (cm === 0n) return toDouble(pm, pe);
  const E = Math.min(pe, ce);
  const S = (pm << BigInt(pe - E)) + (cm << BigInt(ce - E));
  if (S === 0n) return 0;
  return toDouble(S, E);
}
