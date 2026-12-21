// Converte um ELF PowerPC (ligado em 0x82000000) num executável XEX2 sem
// criptografia, com compressão "básica" (blocos de dados + blocos de zeros).
//
// uso: node tools/mkxex.mjs entrada.elf saida.xex [titleId-hex] [nome.exe]

import { readFileSync, writeFileSync } from 'node:fs';
import { parseELF } from '../js/elf.js';

const [, , inp, out, tidArg = '42520001', peName = 'jogo.exe'] = process.argv;
const elfBytes = new Uint8Array(readFileSync(inp));
const elf = parseELF(elfBytes);

let lo = Infinity, hi = 0;
for (const s of elf.segs) { lo = Math.min(lo, s.vaddr); hi = Math.max(hi, s.vaddr + s.memsz); }
const base = Math.floor(lo / 65536) * 65536;
const size = Math.ceil((hi - base) / 4096) * 4096;
const image = new Uint8Array(size);
for (const s of elf.segs) image.set(elfBytes.subarray(s.off, s.off + s.filesz), s.vaddr - base);

// compressão básica: separa trechos longos de zeros
const blocks = [];
let i = 0;
while (i < size) {
  let j = i;
  for (;;) {
    while (j < size && image[j] !== 0) j++;
    let z = j;
    while (z < size && image[z] === 0) z++;
    if (z - j >= 1024 || z >= size) { blocks.push({ start: i, data: j - i, zero: z - j }); i = z; break; }
    j = z;
  }
}
const payload = Buffer.concat(blocks.map((b) => Buffer.from(image.subarray(b.start, b.start + b.data))));

// cabeçalhos opcionais
const KEYS = { FORMAT: 0x000003FF, ENTRY: 0x00010100, BASE: 0x00010201, PENAME: 0x000183FF, SYSFLAGS: 0x00030000, EXEC: 0x00040006, STACK: 0x00020200 };
const headerCount = 7;
let off = 24 + headerCount * 8;
const blob = [];
const place = (bytes) => { const o = off; blob.push({ o, bytes }); off += bytes.length; while (off % 8) off++; return o; };

const fmt = Buffer.alloc(8 + 8 * blocks.length);
fmt.writeUInt32BE(fmt.length, 0); fmt.writeUInt16BE(0, 4); fmt.writeUInt16BE(1, 6);
blocks.forEach((b, k) => { fmt.writeUInt32BE(b.data, 8 + 8 * k); fmt.writeUInt32BE(b.zero, 12 + 8 * k); });
const fmtOff = place(fmt);

const nameBytes = Buffer.from(peName + '\0');
const pe = Buffer.alloc(4 + Math.ceil(nameBytes.length / 4) * 4);
pe.writeUInt32BE(pe.length, 0); nameBytes.copy(pe, 4);
const peOff = place(pe);

const ex = Buffer.alloc(24);
ex.writeUInt32BE(0x0B5A51A5, 0); // media id
ex.writeUInt32BE(0x10000000, 4); // versão 1.0
ex.writeUInt32BE(0x10000000, 8);
ex.writeUInt32BE(parseInt(tidArg, 16) >>> 0, 12);
ex[16] = 0; ex[17] = 0; ex[18] = 1; ex[19] = 1; // disco 1 de 1
ex.writeUInt32BE(parseInt(tidArg, 16) >>> 0, 20);
const exOff = place(ex);

const secOff = off;
const sec = Buffer.alloc(0x184);
off += sec.length;
const headerSize = Math.ceil(off / 4096) * 4096;

sec.writeUInt32BE(0x184, 0);
sec.writeUInt32BE(size, 4);
sec.writeUInt32BE(0, 0x10C);           // flags da imagem
sec.writeUInt32BE(base, 0x110);        // endereço de carga
sec.writeUInt32BE(0xFFFFFFFF, 0x178);  // todas as regiões
sec.writeUInt32BE(0xFFFFFFFF, 0x17C);  // todas as mídias
sec.writeUInt32BE(0, 0x180);

const hdr = Buffer.alloc(headerSize);
hdr.write('XEX2', 0, 'latin1');
hdr.writeUInt32BE(1, 4); // módulo: título
hdr.writeUInt32BE(headerSize, 8);
hdr.writeUInt32BE(secOff, 16);
hdr.writeUInt32BE(headerCount, 20);
const entries = [
  [KEYS.FORMAT, fmtOff], [KEYS.ENTRY, elf.entry], [KEYS.BASE, base], [KEYS.PENAME, peOff],
  [KEYS.SYSFLAGS, 0], [KEYS.EXEC, exOff], [KEYS.STACK, 256 * 1024],
].sort((a, b) => a[0] - b[0]);
entries.forEach(([k, v], n) => { hdr.writeUInt32BE(k >>> 0, 24 + n * 8); hdr.writeUInt32BE(v >>> 0, 28 + n * 8); });
for (const b of blob) Buffer.from(b.bytes).copy(hdr, b.o);
sec.copy(hdr, secOff);

writeFileSync(out, Buffer.concat([hdr, payload]));
console.log(`${out}: base 0x${base.toString(16)}, entrada 0x${elf.entry.toString(16)}, imagem ${size} bytes, ${blocks.length} blocos, arquivo ${headerSize + payload.length} bytes`);
