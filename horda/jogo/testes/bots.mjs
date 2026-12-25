// Jogadores automáticos para medir a dificuldade: node testes/bots.mjs [de] [até]
import { Sim, X_TORRE, X_PLACAS, MAX_CANHOES } from '../src/sim.js';
import { fase } from '../src/niveis.js';

const miraPortao = (s) => {
  const p = [...s.portoes].sort((a, b) => b.mult - a.mult)[0];
  const futuro = { ...p };
  return Math.max(-4.2, Math.min(4.2, futuro.x));
};
export const BOTS = {
  parado: () => 0,
  soPortao: (s) => miraPortao(s),
  soPlacas: (s) => (s.canhoes < MAX_CANHOES ? X_PLACAS : miraPortao(s)),
  // Reveza entre portão, placas e torre, como uma pessoa jogando sem muita estratégia.
  ativo: (s) => {
    const m = (s.memo ||= { x: 0, ate: 3 });
    if (s.t > m.ate) { const k = Math.floor(s.t / 4) % 4; m.x = k === 1 ? X_PLACAS : k === 3 ? X_TORRE : 0; m.ate = s.t + (m.x ? 3.2 : 4); }
    return m.x || miraPortao(s);
  },
};
export function joga(n, bot, up, semente = 7, max = 240) {
  const s = new Sim(fase(n), up, semente);
  let pico = -99, azMax = 0;
  while (s.estado === 'jogando' && s.t < max) {
    s.alvo = BOTS[bot](s); s.passo(1 / 60); s.ev.length = 0; s.mortos.length = 0;
    for (let c = 0; c < 45; c++) pico = Math.max(pico, s.frente(c));
    let a = 0; for (let c = 0; c < 45; c++) a += s.bn[c]; azMax = Math.max(azMax, a);
  }
  return { fase: n, bot, fim: s.estado, t: +s.t.toFixed(1), total: s.total, vivos: s.vivos, base: s.base, canhoes: s.canhoes, torre: s.torre.nivel, frente: +s.frenteMedia().toFixed(1), pico: +pico.toFixed(1), azMax, moedas: s.premio() };
}
if (process.argv[1].endsWith('bots.mjs')) {
  console.log(['fase','bot','fim','t','total','vivos','base','canhoes','torre','frente','pico','azMax','moedas'].map((v) => v.padEnd(9)).join(' '));
  const de = +process.argv[2] || 1, ate = +process.argv[3] || 7, linhas = [];
  for (let n = de; n <= ate; n++) for (const b of Object.keys(BOTS)) {
    const u = Math.min(8, Math.floor((n - 1) * 0.4));
    linhas.push(joga(n, b, { soldados: u, cadencia: u, arqueiro: u }));
  }
  for (const l of linhas) console.log(Object.values(l).map((v) => String(v).padEnd(9)).join(' '));
}
