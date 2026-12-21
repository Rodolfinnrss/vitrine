// Executáveis do Xbox 360 (formato XEX2).
//
// Um XEX tem cabeçalhos (ID do título, ponto de entrada, bibliotecas do
// sistema que ele usa, etc.) e a imagem do programa, que nos jogos comerciais
// vem criptografada (AES) e comprimida (LZX). Este módulo lê os cabeçalhos de
// qualquer XEX e carrega na memória os que não são criptografados (homebrew e
// os discos de teste do Brasa).

export const XEX_MAGIC = 0x58455832; // "XEX2"

const KEYS = {
  RESOURCE_INFO: 0x000002FF,
  FILE_FORMAT_INFO: 0x000003FF,
  BASE_REFERENCE: 0x00000405,
  DELTA_PATCH: 0x000005FF,
  BOUNDING_PATH: 0x000080FF,
  ORIGINAL_BASE: 0x00010001,
  ENTRY_POINT: 0x00010100,
  IMAGE_BASE: 0x00010201,
  IMPORT_LIBRARIES: 0x000103FF,
  CHECKSUM_TIMESTAMP: 0x00018002,
  ORIGINAL_PE_NAME: 0x000183FF,
  STATIC_LIBRARIES: 0x000200FF,
  TLS_INFO: 0x00020104,
  STACK_SIZE: 0x00020200,
  CACHE_SIZE: 0x00020301,
  HEAP_SIZE: 0x00020401,
  SYSTEM_FLAGS: 0x00030000,
  EXECUTION_INFO: 0x00040006,
  TITLE_WORKSPACE: 0x00040201,
  GAME_RATINGS: 0x00040310,
  LAN_KEY: 0x00040404,
  LOGO: 0x000405FF,
  MULTIDISC_IDS: 0x000406FF,
  ALT_TITLE_IDS: 0x000407FF,
  ADDITIONAL_MEMORY: 0x00040801,
};

export const KEY_NAMES = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [v, k]));

const td = new TextDecoder('latin1');

export function isXEX(bytes) {
  return bytes.length >= 24 && bytes[0] === 0x58 && bytes[1] === 0x45 && bytes[2] === 0x58 && bytes[3] === 0x32;
}

function cstr(bytes, off, max) {
  let e = off;
  while (e < bytes.length && e < off + max && bytes[e] !== 0) e++;
  return td.decode(bytes.subarray(off, e));
}

// Lê só os cabeçalhos. `bytes` precisa conter pelo menos header_size bytes.
export function parseXEX(bytes) {
  if (!isXEX(bytes)) throw new Error('Não é um executável XEX2');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const x = {
    moduleFlags: dv.getUint32(4),
    headerSize: dv.getUint32(8),
    securityOffset: dv.getUint32(16),
    headerCount: dv.getUint32(20),
    headers: new Map(),
  };
  for (let i = 0; i < x.headerCount; i++) {
    const o = 24 + i * 8;
    if (o + 8 > bytes.length) break;
    x.headers.set(dv.getUint32(o), dv.getUint32(o + 4));
  }
  const inline = (k) => x.headers.get(k);
  const ptr = (k) => {
    const v = x.headers.get(k);
    return v === undefined || v >= bytes.length ? undefined : v;
  };

  x.entry = inline(KEYS.ENTRY_POINT);
  x.imageBase = inline(KEYS.IMAGE_BASE);
  x.stackSize = inline(KEYS.STACK_SIZE);
  x.systemFlags = inline(KEYS.SYSTEM_FLAGS);

  let o = ptr(KEYS.EXECUTION_INFO);
  if (o !== undefined) {
    x.exec = {
      mediaId: dv.getUint32(o),
      version: dv.getUint32(o + 4),
      baseVersion: dv.getUint32(o + 8),
      titleId: dv.getUint32(o + 12),
      platform: bytes[o + 16],
      execTable: bytes[o + 17],
      discNumber: bytes[o + 18],
      discCount: bytes[o + 19],
      savegameId: dv.getUint32(o + 20),
    };
  }

  o = ptr(KEYS.ORIGINAL_PE_NAME);
  if (o !== undefined) x.peName = cstr(bytes, o + 4, dv.getUint32(o) - 4);

  o = ptr(KEYS.FILE_FORMAT_INFO);
  if (o !== undefined) {
    const size = dv.getUint32(o);
    x.format = { encryption: dv.getUint16(o + 4), compression: dv.getUint16(o + 6), infoOffset: o, infoSize: size };
    if (x.format.compression === 1) {
      const blocks = [];
      for (let p = o + 8; p + 8 <= o + size; p += 8) blocks.push({ data: dv.getUint32(p), zero: dv.getUint32(p + 4) });
      x.format.blocks = blocks;
    } else if (x.format.compression === 2) {
      x.format.windowSize = dv.getUint32(o + 8);
    }
  }

  o = ptr(KEYS.IMPORT_LIBRARIES);
  if (o !== undefined) {
    const strSize = dv.getUint32(o + 4);
    const strCount = dv.getUint32(o + 8);
    const names = [];
    let p = o + 12;
    for (let i = 0; i < strCount && p < o + 12 + strSize; i++) {
      const s = cstr(bytes, p, 256);
      names.push(s);
      p += s.length + 1;
      while ((p - (o + 12)) % 4) p++;
    }
    const libs = [];
    p = o + 12 + strSize;
    const end = o + dv.getUint32(o);
    while (p + 0x28 <= end) {
      const size = dv.getUint32(p);
      const nameIndex = dv.getUint16(p + 0x24) & 0xFF;
      const count = dv.getUint16(p + 0x26);
      const records = [];
      for (let i = 0; i < count; i++) records.push(dv.getUint32(p + 0x28 + 4 * i));
      libs.push({
        name: names[nameIndex] ?? '?',
        id: dv.getUint32(p + 0x18),
        version: verStr(dv.getUint32(p + 0x1C)),
        minVersion: verStr(dv.getUint32(p + 0x20)),
        records,
      });
      if (!size) break;
      p += size;
    }
    x.imports = libs;
  }

  o = ptr(KEYS.TLS_INFO);
  if (o !== undefined) x.tls = { slots: dv.getUint32(o), rawAddress: dv.getUint32(o + 4), dataSize: dv.getUint32(o + 8), rawSize: dv.getUint32(o + 12) };

  o = ptr(KEYS.RESOURCE_INFO);
  if (o !== undefined) {
    const n = (dv.getUint32(o) - 4) / 16;
    x.resources = [];
    for (let i = 0; i < n && i < 64; i++) {
      const q = o + 4 + i * 16;
      x.resources.push({ name: cstr(bytes, q, 8), address: dv.getUint32(q + 8), size: dv.getUint32(q + 12) });
    }
  }

  const s = x.securityOffset;
  if (s + 0x184 <= bytes.length) {
    x.security = {
      imageSize: dv.getUint32(s + 4),
      imageFlags: dv.getUint32(s + 0x10C),
      loadAddress: dv.getUint32(s + 0x110),
      region: dv.getUint32(s + 0x178),
      allowedMedia: dv.getUint32(s + 0x17C),
      pageCount: dv.getUint32(s + 0x180),
    };
  }
  x.base = x.imageBase ?? x.security?.loadAddress ?? 0x82000000;
  return x;
}

function verStr(v) {
  return `${v >>> 28}.${(v >>> 24) & 15}.${(v >>> 8) & 0xFFFF}.${v & 0xFF}`;
}

export function titleIdText(id) {
  if (id === undefined) return '—';
  const a = String.fromCharCode((id >>> 24) & 0xFF), b = String.fromCharCode((id >>> 16) & 0xFF);
  const printable = /^[A-Z0-9]{2}$/.test(a + b);
  return (id >>> 0).toString(16).toUpperCase().padStart(8, '0') + (printable ? ` (${a + b}-${id & 0xFFFF})` : '');
}

export function regionText(r) {
  if (r === undefined) return '—';
  if (r === 0xFFFFFFFF) return 'todas as regiões';
  const out = [];
  if (r & 0xFF) out.push('América do Norte');
  if (r & 0xFF00) out.push('Japão/Ásia');
  if (r & 0xFF0000) out.push('Europa/Austrália');
  if (r & 0xFF000000) out.push('outras');
  return out.join(', ') || 'nenhuma';
}

export class XexLoadError extends Error {
  constructor(stage, msg) {
    super(msg);
    this.stage = stage;
  }
}

// Monta a imagem do programa a partir do arquivo inteiro.
export function buildImage(bytes, x) {
  const fmt = x.format || { encryption: 0, compression: 0 };
  if (fmt.encryption !== 0) {
    throw new XexLoadError('decrypt', 'O código deste executável está criptografado com a chave do console. O Brasa não inclui chaves do Xbox 360, então não pode decifrar jogos comerciais.');
  }
  const data = bytes.subarray(x.headerSize);
  const size = x.security?.imageSize ?? data.length;
  if (fmt.compression === 0) {
    const img = new Uint8Array(size);
    img.set(data.subarray(0, Math.min(size, data.length)));
    return img;
  }
  if (fmt.compression === 1) {
    const img = new Uint8Array(size);
    let src = 0, dst = 0;
    for (const b of fmt.blocks) {
      if (dst + b.data + b.zero > size || src + b.data > data.length) throw new XexLoadError('decompress', 'Bloco de compressão inválido');
      img.set(data.subarray(src, src + b.data), dst);
      src += b.data;
      dst += b.data + b.zero;
    }
    return img;
  }
  if (fmt.compression === 2) {
    throw new XexLoadError('decompress', 'Compressão LZX: ainda não implementada no Brasa.');
  }
  throw new XexLoadError('decompress', 'Compressão delta (patch): não suportada.');
}

// Liga as importações de bibliotecas do sistema. Funções viram "thunks"
// (sc + blr) tratados pelo kernel emulado; variáveis apontam para uma área
// reservada. Retorna a lista de funções ligadas.
export function linkImports(x, mem, kernel) {
  const linked = [];
  for (const lib of x.imports || []) {
    for (const rec of lib.records) {
      const v = mem.r32(rec);
      const type = v >>> 24;
      const ordinal = v & 0xFFFF;
      if (type === 0) {
        mem.w32(rec, kernel.variable(lib.name, ordinal));
      } else if (type === 1) {
        mem.w32(rec, 0x44000002); // sc
        mem.w32(rec + 4, 0x4E800020); // blr
        kernel.thunk(rec, lib.name, ordinal);
        linked.push({ lib: lib.name, ordinal, address: rec });
      }
    }
  }
  return linked;
}
