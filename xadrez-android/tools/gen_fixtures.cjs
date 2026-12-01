// Gera "prints de celular" sintéticos de apps de xadrez para os testes de visão.
// Uso: node tools/gen_fixtures.cjs <pasta npm chessground/package> <pasta npm cm-chessboard/package> <saída>
// (npm pack chessground cm-chessboard && tar xzf ...). Requer Playwright + Chromium.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const [cgDir, cmDir, outDir] = process.argv.slice(2);
if (!outDir) {
  console.error('uso: node gen_fixtures.cjs <chessground> <cm-chessboard> <saida>');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

// --- peças cburnett (data URIs do CSS do chessground)
const cgCss = fs.readFileSync(path.join(cgDir, 'assets/chessground.cburnett.css'), 'utf8');
const cburnett = {};
for (const m of cgCss.matchAll(/piece\.(\w+)\.(white|black)\s*{\s*background-image:\s*url\('([^']+)'\)/g)) {
  const letter = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' }[m[1]];
  cburnett[(m[2] === 'white' ? 'w' : 'b') + letter] = m[3];
}
const sprite = (name) => fs.readFileSync(path.join(cmDir, 'assets/pieces', name), 'utf8').replace(/<\?xml[^>]*>/, '');

const themes = {
  green: { light: '#EEEED2', dark: '#769656', bg: '#312E2B', fg: '#FFFFFF', pieces: 'staunty', labels: true, margin: 0 },
  brown: { light: '#F0D9B5', dark: '#B58863', bg: '#161512', fg: '#BABABA', pieces: 'cburnett', labels: true, margin: 0 },
  blue: { light: '#DEE3E6', dark: '#8CA2AD', bg: '#FFFFFF', fg: '#222222', pieces: 'standard', labels: false, margin: 14 },
};

function expand(placement) {
  const rows = placement.split('/');
  const b = []; // b[rank][file], rank 0 = 1a fileira
  for (let i = 0; i < 8; i++) {
    const row = [];
    for (const ch of rows[i]) {
      if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) row.push('.');
      else row.push(ch);
    }
    b[7 - i] = row;
  }
  return b;
}

function pieceHtml(theme, p) {
  const key = (p === p.toUpperCase() ? 'w' : 'b') + p.toLowerCase();
  if (theme.pieces === 'cburnett') return `<img src="${cburnett[key]}" style="width:100%;height:100%;display:block">`;
  return `<svg viewBox="0 0 40 40" style="width:100%;height:100%;display:block"><use href="#${key}"/></svg>`;
}

function boardHtml(theme, fen, whiteBottom, opts) {
  const b = expand(fen);
  let cells = '';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const rank = whiteBottom ? 7 - r : r;
      const file = whiteBottom ? c : 7 - c;
      const light = (rank + file) % 2 === 1;
      const sq = 'abcdefgh'[file] + (rank + 1);
      let style = `background:${light ? theme.light : theme.dark};position:relative;`;
      let inner = '';
      if (opts.highlight && opts.highlight.includes(sq)) inner += `<div style="position:absolute;inset:0;background:rgba(255,255,51,0.45)"></div>`;
      if (opts.check === sq) inner += `<div style="position:absolute;inset:0;background:radial-gradient(ellipse at center, rgba(255,0,0,1) 0%, rgba(231,0,0,1) 25%, rgba(169,0,0,0) 89%, rgba(158,0,0,0) 100%)"></div>`;
      if (theme.labels) {
        const lc = light ? theme.dark : theme.light;
        if (c === 0) inner += `<span style="position:absolute;left:3%;top:1%;font:bold 11px sans-serif;color:${lc}">${rank + 1}</span>`;
        if (r === 7) inner += `<span style="position:absolute;right:4%;bottom:0;font:bold 11px sans-serif;color:${lc}">${'abcdefgh'[file]}</span>`;
      }
      const p = b[rank][file];
      if (p !== '.') inner += `<div style="position:absolute;inset:0">${pieceHtml(theme, p)}</div>`;
      cells += `<div style="${style}">${inner}</div>`;
    }
  }
  return `<div style="display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);width:100%;height:100%">${cells}</div>`;
}

function page(theme, fen, whiteBottom, opts, landscape) {
  const t = themes[theme];
  const spriteHtml = t.pieces === 'cburnett' ? '' : `<div style="display:none">${sprite(t.pieces + '.svg')}</div>`;
  const bar = (name, clock) => `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;color:${t.fg};font:15px sans-serif">
      <div style="width:34px;height:34px;border-radius:6px;background:#888"></div><b>${name}</b><span style="opacity:.6">(1500)</span>
      <div style="margin-left:auto;background:${t.fg};color:${t.bg};padding:6px 12px;border-radius:4px;font:bold 20px monospace">${clock}</div></div>`;
  const moves = `<div style="color:${t.fg};font:14px sans-serif;padding:10px 12px;white-space:nowrap;overflow:hidden">1. e4 e5 2. Cf3 Cc6 3. Bb5 a6 4. Ba4 Cf6 5. O-O Be7</div>`;
  const nav = `<div style="position:absolute;bottom:0;left:0;right:0;height:64px;display:flex;justify-content:space-around;align-items:center;color:${t.fg};font:13px sans-serif;border-top:1px solid #555">
      <span>☰ Opções</span><span>◀</span><span>▶</span><span>⚑ Desistir</span></div>`;
  const header = `<div style="height:56px;display:flex;align-items:center;padding:0 16px;color:${t.fg};font:bold 20px sans-serif">♞ Partida ao vivo</div>`;
  if (landscape) {
    return `<html><body style="margin:0;background:${t.bg};width:100vw;height:100vh;overflow:hidden">${spriteHtml}
      <div style="display:flex;height:100%"><div style="height:calc(100% - 20px);aspect-ratio:1;margin:10px">${boardHtml(t, fen, whiteBottom, opts)}</div>
      <div style="flex:1">${header}${bar('Adversário', '4:51')}${moves}${bar('Você', '5:00')}</div></div></body></html>`;
  }
  return `<html><body style="margin:0;background:${t.bg};width:100vw;height:100vh;overflow:hidden;position:relative">${spriteHtml}
    ${header}${bar('Adversário', '4:51')}
    <div style="margin:0 ${t.margin}px;aspect-ratio:1">${boardHtml(t, fen, whiteBottom, opts)}</div>
    ${bar('Você', '5:00')}${moves}${nav}</body></html>`;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const cases = [
  { name: 'start_wb', fen: START, wb: true },
  { name: 'start_bb', fen: START, wb: false },
  { name: 'italiana_wb', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R', wb: true, highlight: ['b8', 'c6'] },
  { name: 'italiana_bb', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R', wb: false, highlight: ['f1', 'c4'] },
  { name: 'meio_bb', fen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R', wb: false, highlight: ['d8', 'e7'] },
  { name: 'final_wb', fen: '8/5pk1/6p1/3R4/8/6P1/r4PK1/8', wb: true, highlight: ['a3', 'a2'] },
  { name: 'xeque_wb', fen: 'rnb1kbnr/pppp1ppp/8/4p3/5PPq/8/PPPPP2P/RNBQKBNR', wb: true, highlight: ['d8', 'h4'], check: 'e1' },
  { name: 'promo_bb', fen: '4k3/1P6/8/8/8/8/6p1/4K3', wb: false },
];

(async () => {
  const browser = await chromium.launch();
  for (const theme of Object.keys(themes)) {
    for (const landscape of [false, true]) {
      if (landscape && theme !== 'brown') continue;
      const ctx = await browser.newContext({
        viewport: landscape ? { width: 860, height: 400 } : { width: 400, height: 880 },
        deviceScaleFactor: 2.5,
      });
      const pg = await ctx.newPage();
      for (const c of cases) {
        if (landscape && !['start_wb', 'italiana_wb', 'meio_bb'].includes(c.name)) continue;
        await pg.setContent(page(theme, c.fen, c.wb, c, landscape));
        await pg.waitForTimeout(50);
        const file = path.join(outDir, `${theme}${landscape ? '-land' : ''}__${c.name}__${c.wb ? 'w' : 'b'}__${c.fen.replace(/\//g, '_')}.png`);
        await pg.screenshot({ path: file });
      }
      await ctx.close();
    }
  }
  // Tela sem tabuleiro (deve ser rejeitada).
  const ctx = await browser.newContext({ viewport: { width: 400, height: 880 }, deviceScaleFactor: 2.5 });
  const pg = await ctx.newPage();
  await pg.setContent(`<html><body style="margin:0;font:16px sans-serif;padding:20px;background:#fafafa">
    <h2>Configurações</h2>${Array.from({ length: 14 }, (_, i) => `<div style="padding:14px;border-bottom:1px solid #ddd;background:${i % 2 ? '#fff' : '#eee'}">Item de menu ${i + 1}</div>`).join('')}</body></html>`);
  await pg.screenshot({ path: path.join(outDir, 'none__noboard__w__-.png') });
  await browser.close();
  console.log('ok');
})();
