// Leitor de imagens de disco do Xbox 360 (.iso).
//
// Os discos usam o sistema de arquivos XDVDFS ("GDFX"). A partição do jogo
// começa num deslocamento que depende do formato do disco (XGD1, XGD2, XGD3);
// o setor 32 dessa partição tem a assinatura "MICROSOFT*XBOX*MEDIA".
// Os diretórios são árvores binárias de entradas.
//
// A leitura é sob demanda (pedaços do arquivo), então uma ISO de 8 GB pode
// ser aberta no iPhone sem carregar tudo na memória.

const SECTOR = 2048;
const MAGIC = 'MICROSOFT*XBOX*MEDIA';

const LAYOUTS = [
  { offset: 0x00000000, name: 'XDVDFS simples (ISO extraída)' },
  { offset: 0x0000FB20, name: 'XDVDFS (variação)' },
  { offset: 0x00020600, name: 'XDVDFS (variação)' },
  { offset: 0x02080000, name: 'XGD3 (discos mais recentes)' },
  { offset: 0x0FD90000, name: 'XGD2 (maioria dos jogos)' },
  { offset: 0x18300000, name: 'XGD1 (Xbox original)' },
];

// Fonte de bytes: File/Blob do navegador ou Uint8Array.
export function byteSource(x) {
  if (x instanceof Uint8Array) {
    return { size: x.length, name: 'memória', read: async (o, n) => x.slice(o, o + n) };
  }
  return {
    size: x.size,
    name: x.name || 'arquivo',
    read: async (o, n) => new Uint8Array(await x.slice(o, o + n).arrayBuffer()),
  };
}

const td = new TextDecoder('latin1');

export class Disc {
  constructor(src, base, layout, rootSector, rootSize) {
    this.src = src;
    this.base = base;
    this.layout = layout;
    this.rootSector = rootSector;
    this.rootSize = rootSize;
  }

  static async open(src) {
    for (const L of LAYOUTS) {
      const o = L.offset + 32 * SECTOR;
      if (o + SECTOR > src.size) continue;
      const s = await src.read(o, SECTOR);
      if (td.decode(s.subarray(0, 20)) !== MAGIC) continue;
      const dv = new DataView(s.buffer, s.byteOffset, s.byteLength);
      // os campos do volume são little-endian (herança do Xbox original)
      const rootSector = dv.getUint32(20, true);
      const rootSize = dv.getUint32(24, true);
      if (rootSize < 14 || rootSize > 32 * 1024 * 1024) throw new Error('Diretório raiz danificado');
      return new Disc(src, L.offset, L.name, rootSector, rootSize);
    }
    throw new Error('Não encontrei o sistema de arquivos do Xbox 360 nesta imagem. Ela pode estar em outro formato (GOD, pasta extraída ou disco de outro console).');
  }

  async readDir(sector, size) {
    const buf = await this.src.read(this.base + sector * SECTOR, size);
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const out = [];
    const seen = new Set();
    const walk = (off) => {
      if (off + 14 > buf.length || seen.has(off) || seen.size > 100000) return;
      seen.add(off);
      const left = dv.getUint16(off, true);
      const right = dv.getUint16(off + 2, true);
      if (left === 0xFFFF && right === 0xFFFF) return; // preenchimento
      const start = dv.getUint32(off + 4, true);
      const length = dv.getUint32(off + 8, true);
      const attr = buf[off + 12];
      const nlen = buf[off + 13];
      const name = td.decode(buf.subarray(off + 14, off + 14 + nlen));
      if (left) walk(left * 4);
      out.push({ name, sector: start, size: length, dir: (attr & 0x10) !== 0, attr });
      if (right) walk(right * 4);
    };
    walk(0);
    return out;
  }

  async root() {
    return this.readDir(this.rootSector, this.rootSize);
  }

  // Procura um caminho como "default.xex" ou "media/video.wmv" (sem
  // diferenciar maiúsculas).
  async find(path) {
    const parts = path.split(/[\\/]/).filter(Boolean);
    let entries = await this.root();
    for (let i = 0; i < parts.length; i++) {
      const e = entries.find((x) => x.name.toLowerCase() === parts[i].toLowerCase());
      if (!e) return null;
      if (i === parts.length - 1) return e;
      if (!e.dir) return null;
      entries = await this.readDir(e.sector, e.size);
    }
    return null;
  }

  async list(entry) {
    if (!entry) return this.root();
    return this.readDir(entry.sector, entry.size);
  }

  async readFile(entry, max = Infinity) {
    return this.src.read(this.base + entry.sector * SECTOR, Math.min(entry.size, max));
  }
}
