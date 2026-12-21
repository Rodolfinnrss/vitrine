// Teste do caminho completo de boot: ISO -> XDVDFS -> default.xex -> XEX2 ->
// memória -> CPU. Compara a imagem gerada com a do mesmo jogo carregado como ELF.

import { readFileSync } from 'node:fs';
import { Machine } from '../js/machine.js';
import { byteSource } from '../js/disc.js';
import { titleIdText } from '../js/xex.js';

let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok     ' : 'FALHOU ') + msg); if (!ok) fails++; };

async function run(bootFn, frames) {
  let last = null;
  const m = new Machine({
    onPresent: (mem, addr, w, h) => { last = mem.read(addr, w * h * 4); },
    onLog: () => {},
    onConsole: () => {},
  });
  m.buttons = 16; // botão A: pula a tela de título
  await bootFn(m);
  let guard = 0;
  while (m.frames < frames && !m.cpu.halted && guard++ < 100000) {
    m.runFor(1000);
    if (m.frames === 3) m.buttons = 1; // depois acelera
  }
  return { m, last };
}

const iso = new Uint8Array(readFileSync(new URL('../demos/bin/disco-teste.iso', import.meta.url)));
const elf = new Uint8Array(readFileSync(new URL('../demos/bin/entrega.elf', import.meta.url)));

const a = await run(async (m) => {
  const { disc, xexEntry } = await m.openDisc(byteSource(iso));
  const root = await disc.root();
  check(root.map((e) => e.name).join(',') === 'default.xex,media', 'raiz do disco: ' + root.map((e) => e.name + (e.dir ? '/' : '')).join(' '));
  const media = await disc.list(root.find((e) => e.name === 'media'));
  check(media.length === 2, 'pasta media: ' + media.map((e) => e.name + (e.dir ? '/' : '')).join(' '));
  const nested = await disc.find('media/mapa/cidade.txt');
  check(nested && nested.size > 1000, 'arquivo em subpasta encontrado (' + (nested?.size ?? 0) + ' bytes)');
  const txt = new TextDecoder().decode(await disc.readFile(await disc.find('MEDIA/LEIA-ME.TXT')));
  check(txt.startsWith('Disco de teste'), 'leitura de arquivo (sem diferenciar maiúsculas)');
  const bytes = await disc.readFile(xexEntry);
  const x = m.inspectXEX(bytes);
  check(x.exec.titleId === 0x42520001, 'Title ID ' + titleIdText(x.exec.titleId));
  check(x.exec.discNumber === 1 && x.exec.discCount === 1, 'disco 1 de 1');
  check(x.peName === 'entrega.exe', 'nome original: ' + x.peName);
  check(x.format.compression === 1 && x.format.encryption === 0, 'compressão básica, sem criptografia');
  m.bootXEX(bytes, 'default.xex', true);
  check(m.stages.load.state === 'ok', 'etapa de carga: ' + m.stages.load.detail);
}, 40);

const b = await run(async (m) => { m.bootELF(elf, 'entrega.elf'); }, 40);

check(a.m.frames >= 40 && b.m.frames >= 40, `quadros apresentados: XEX ${a.m.frames}, ELF ${b.m.frames}`);
check(a.last && b.last && Buffer.compare(Buffer.from(a.last), Buffer.from(b.last)) === 0, 'imagem do quadro 40 igual no boot por disco e por ELF');
check(a.m.useJit, 'recompilador ativo');
process.exit(fails ? 1 : 0);
