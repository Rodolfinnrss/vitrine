// Memória do console emulado.
// O Xbox 360 tem 512 MB de RAM e endereços de 32 bits, em ordem big-endian.
// Aqui a memória é esparsa: páginas de 64 KB só existem quando algo é escrito
// nelas, então dá para rodar no iPhone sem reservar 512 MB de uma vez.

const PAGE_BITS = 16;
const PAGE_SIZE = 1 << PAGE_BITS;
const PAGE_MASK = PAGE_SIZE - 1;

export class Memory {
  constructor(limitMB = 640) {
    this.dv = new Array(1 << (32 - PAGE_BITS)).fill(null);
    this.u8 = new Array(1 << (32 - PAGE_BITS)).fill(null);
    this.pages = 0;
    this.maxPages = (limitMB * 1024 * 1024) / PAGE_SIZE;
    // Páginas de 4 KB que contêm código já recompilado. Escrever nelas
    // invalida os blocos (código que se modifica sozinho).
    this.code = new Uint8Array(1 << 20);
    this.onCodeWrite = null;
  }

  reset() {
    this.dv.fill(null);
    this.u8.fill(null);
    this.pages = 0;
    this.code.fill(0);
  }

  touched(a, len) {
    if (!this.onCodeWrite) return;
    for (let p = a >>> 12, e = (a + Math.max(len, 1) - 1) >>> 12; p <= e; p++) {
      if (this.code[p] !== 0) this.onCodeWrite(p * 4096);
    }
  }

  get usedBytes() {
    return this.pages * PAGE_SIZE;
  }

  page(i) {
    let d = this.dv[i];
    if (d === null) {
      if (this.pages >= this.maxPages) {
        throw new MemoryError('Memória esgotada: o programa passou do limite de ' + (this.maxPages * PAGE_SIZE / 1048576) + ' MB');
      }
      const buf = new ArrayBuffer(PAGE_SIZE);
      this.u8[i] = new Uint8Array(buf);
      d = this.dv[i] = new DataView(buf);
      this.pages++;
    }
    return d;
  }

  isMapped(a) {
    return this.dv[a >>> PAGE_BITS] !== null;
  }

  r8(a) {
    const d = this.dv[a >>> PAGE_BITS];
    return d === null ? 0 : d.getUint8(a & PAGE_MASK);
  }

  r16(a) {
    const o = a & PAGE_MASK;
    if (o <= PAGE_MASK - 1) {
      const d = this.dv[a >>> PAGE_BITS];
      return d === null ? 0 : d.getUint16(o);
    }
    return (this.r8(a) << 8) | this.r8((a + 1) >>> 0);
  }

  r32(a) {
    const o = a & PAGE_MASK;
    if (o <= PAGE_MASK - 3) {
      const d = this.dv[a >>> PAGE_BITS];
      return d === null ? 0 : d.getUint32(o);
    }
    return ((this.r16(a) << 16) | this.r16((a + 2) >>> 0)) >>> 0;
  }

  w8(a, v) {
    if (this.code[a >>> 12] !== 0) this.onCodeWrite(a);
    this.page(a >>> PAGE_BITS).setUint8(a & PAGE_MASK, v);
  }

  w16(a, v) {
    if (this.code[a >>> 12] !== 0) this.onCodeWrite(a);
    const o = a & PAGE_MASK;
    if (o <= PAGE_MASK - 1) this.page(a >>> PAGE_BITS).setUint16(o, v);
    else { this.w8(a, v >>> 8); this.w8((a + 1) >>> 0, v); }
  }

  w32(a, v) {
    if (this.code[a >>> 12] !== 0) this.onCodeWrite(a);
    const o = a & PAGE_MASK;
    if (o <= PAGE_MASK - 3) this.page(a >>> PAGE_BITS).setUint32(o, v);
    else { this.w16(a, v >>> 16); this.w16((a + 2) >>> 0, v); }
  }

  // Copia bytes para a memória emulada.
  write(a, bytes) {
    this.touched(a, bytes.length);
    let i = 0;
    while (i < bytes.length) {
      const addr = (a + i) >>> 0;
      const o = addr & PAGE_MASK;
      const n = Math.min(PAGE_SIZE - o, bytes.length - i);
      this.page(addr >>> PAGE_BITS);
      this.u8[addr >>> PAGE_BITS].set(bytes.subarray(i, i + n), o);
      i += n;
    }
  }

  fill(a, len, value = 0) {
    this.touched(a, len);
    let i = 0;
    while (i < len) {
      const addr = (a + i) >>> 0;
      const o = addr & PAGE_MASK;
      const n = Math.min(PAGE_SIZE - o, len - i);
      this.page(addr >>> PAGE_BITS);
      this.u8[addr >>> PAGE_BITS].fill(value, o, o + n);
      i += n;
    }
  }

  // Lê bytes da memória emulada (páginas ausentes viram zeros).
  read(a, len, out = new Uint8Array(len)) {
    let i = 0;
    while (i < len) {
      const addr = (a + i) >>> 0;
      const o = addr & PAGE_MASK;
      const n = Math.min(PAGE_SIZE - o, len - i);
      const p = this.u8[addr >>> PAGE_BITS];
      if (p) out.set(p.subarray(o, o + n), i);
      else out.fill(0, i, i + n);
      i += n;
    }
    return out;
  }

  readCString(a, max = 4096) {
    let s = '';
    for (let i = 0; i < max; i++) {
      const c = this.r8((a + i) >>> 0);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  }
}

export class MemoryError extends Error {}
