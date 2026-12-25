// Junta tudo em um único HTML, que o app carrega sem internet: node construir.mjs [saída]
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
process.chdir(import.meta.dirname);
const saida = process.argv[2] || '../ios/Horda/Web/index.html';
const js = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'safari15', write: false, legalComments: 'none' });
const fonte = readFileSync('node_modules/@fontsource/titan-one/files/titan-one-latin-400-normal.woff2').toString('base64');
const css = readFileSync('src/estilo.css', 'utf8').replace('FONTE', `data:font/woff2;base64,${fonte}`);
const html = readFileSync('src/index.html', 'utf8').replace('/*ESTILO*/', () => css).replace('/*CODIGO*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'));
mkdirSync(dirname(saida), { recursive: true });
writeFileSync(saida, html);
console.log(`${saida}: ${(html.length / 1024).toFixed(0)} KB`);
