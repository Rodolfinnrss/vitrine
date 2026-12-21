// Gera js/assets.js com os binários das demonstrações em base64.
import { readFileSync, writeFileSync } from 'node:fs';
const b64 = (p) => readFileSync(new URL('../' + p, import.meta.url)).toString('base64');
const esperado = JSON.parse(readFileSync(new URL('../demos/bin/autoteste/esperado.json', import.meta.url), 'utf8'));
const out = `// Gerado por tools/embed.mjs — não editar à mão.
// Binários PowerPC das demonstrações (fontes em demos/src e tests/progs).
export const DISCO_TESTE = '${b64('demos/bin/disco-teste.iso')}';
export const ENTREGA_ELF = '${b64('demos/bin/entrega.elf')}';
export const AUTOTESTE = {
  ints: '${b64('demos/bin/autoteste/ints.elf')}',
  algo: '${b64('demos/bin/autoteste/algo.elf')}',
  float: '${b64('demos/bin/autoteste/float.elf')}',
};
export const ESPERADO = ${JSON.stringify(esperado)};
export function bytes(b64) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
`;
writeFileSync(new URL('../js/assets.js', import.meta.url), out);
console.log('js/assets.js:', out.length, 'bytes');
