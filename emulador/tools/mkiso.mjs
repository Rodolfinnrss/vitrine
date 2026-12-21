// Monta uma imagem de disco no formato do Xbox 360 (XDVDFS), com os
// arquivos e pastas indicados.
//
// uso: node tools/mkiso.mjs saida.iso caminho/no/disco=arquivo.local ...

import { readFileSync, writeFileSync } from 'node:fs';

const SECTOR = 2048;
const [, , out, ...specs] = process.argv;

// árvore de diretórios
const root = { dir: true, children: new Map() };
for (const s of specs) {
  const [path, local] = s.split('=');
  const parts = path.split('/').filter(Boolean);
  let node = root;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!node.children.has(parts[i])) node.children.set(parts[i], { dir: true, children: new Map() });
    node = node.children.get(parts[i]);
  }
  node.children.set(parts[parts.length - 1], { dir: false, data: new Uint8Array(readFileSync(local)) });
}

const entrySize = (name) => Math.ceil((14 + name.length) / 4) * 4;

// monta a tabela de um diretório como árvore binária balanceada
function buildTable(node) {
  const names = [...node.children.keys()].sort((a, b) => a.toUpperCase() < b.toUpperCase() ? -1 : a.toUpperCase() > b.toUpperCase() ? 1 : 0);
  const order = []; // pré-ordem
  const tree = (lo, hi) => {
    if (lo > hi) return null;
    const mid = (lo + hi) >> 1;
    const n = { name: names[mid] };
    order.push(n);
    n.left = tree(lo, mid - 1);
    n.right = tree(mid + 1, hi);
    return n;
  };
  tree(0, names.length - 1);
  let pos = 0;
  for (const n of order) {
    const sz = entrySize(n.name);
    if (Math.floor(pos / SECTOR) !== Math.floor((pos + sz - 1) / SECTOR)) pos = Math.ceil(pos / SECTOR) * SECTOR;
    n.pos = pos;
    pos += sz;
  }
  return { order, size: pos };
}

// aloca setores: 0..31 reservados, 32 descritor, depois diretórios e arquivos
let next = 33;
const dirs = [];
function allocDirs(node) {
  node.table = buildTable(node);
  node.sector = next;
  next += Math.ceil(node.table.size / SECTOR);
  dirs.push(node);
  for (const c of node.children.values()) if (c.dir) allocDirs(c);
}
allocDirs(root);
function allocFiles(node) {
  for (const c of node.children.values()) {
    if (c.dir) allocFiles(c);
    else { c.sector = next; next += Math.max(1, Math.ceil(c.data.length / SECTOR)); }
  }
}
allocFiles(root);

const img = new Uint8Array(next * SECTOR);
const dv = new DataView(img.buffer);
const magic = new TextEncoder().encode('MICROSOFT*XBOX*MEDIA');
img.set(magic, 32 * SECTOR);
dv.setUint32(32 * SECTOR + 20, root.sector, true);
dv.setUint32(32 * SECTOR + 24, root.table.size, true);
img.set(magic, 32 * SECTOR + 0x7EC);

for (const d of dirs) {
  const base = d.sector * SECTOR;
  img.fill(0xFF, base, base + Math.ceil(d.table.size / SECTOR) * SECTOR);
  for (const n of d.table.order) {
    const c = d.children.get(n.name);
    const o = base + n.pos;
    dv.setUint16(o, n.left ? n.left.pos / 4 : 0, true);
    dv.setUint16(o + 2, n.right ? n.right.pos / 4 : 0, true);
    dv.setUint32(o + 4, c.sector, true);
    dv.setUint32(o + 8, c.dir ? c.table.size : c.data.length, true);
    img[o + 12] = c.dir ? 0x10 : 0x80;
    img[o + 13] = n.name.length;
    for (let i = 0; i < n.name.length; i++) img[o + 14 + i] = n.name.charCodeAt(i);
    for (let i = 14 + n.name.length; i < entrySize(n.name); i++) img[o + i] = 0;
  }
}
function writeFiles(node) {
  for (const c of node.children.values()) {
    if (c.dir) writeFiles(c);
    else img.set(c.data, c.sector * SECTOR);
  }
}
writeFiles(root);
writeFileSync(out, img);
console.log(`${out}: ${img.length} bytes, ${next} setores`);
