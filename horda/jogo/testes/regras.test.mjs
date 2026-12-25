// Regras do jogo, sem navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, COLS, X_PLACAS, X_TORRE, MAX_CANHOES } from '../src/sim.js';
import { fase } from '../src/niveis.js';

const roda = (s, seg, alvo) => { for (let i = 0; i < seg * 60; i++) { s.alvo = alvo; s.passo(1 / 60); } };
const azuis = (s) => s.bn.reduce((a, b) => a + b, 0) + s.fila.reduce((a, b) => a + b, 0);

test('cada soldado que cruza o portão x99 vira 99', () => {
  const s = new Sim(fase(1)); let n = 0;
  const nasce = s.nasce.bind(s); s.nasce = (q, x) => { n += q; nasce(q, x); };
  roda(s, 1.45, 0);
  assert.equal(n, 3 * 99);
  assert.ok(azuis(s) > 200);
});
test('placas dão um canhão cada, até o limite', () => {
  const s = new Sim(fase(1)); s.termina = () => {};
  roda(s, 2, X_PLACAS); assert.ok(s.canhoes >= 3, `${s.canhoes}`);
  roda(s, 14, X_PLACAS); assert.equal(s.canhoes, MAX_CANHOES);
});
test('soldados constroem a torre e o arqueiro derruba a horda', () => {
  const s = new Sim(fase(1)); s.termina = () => {};
  roda(s, 5.5, X_TORRE); assert.equal(s.torre.nivel, 1);
  s.mortos.length = 0; roda(s, 3, X_TORRE);
  let f = 0; for (let i = 2; i < s.mortos.length; i += 3) f += s.mortos[i] === 2;
  assert.ok(f > 80, `${f} por flecha`);
});
test('o contador de vivos bate com a horda, e as filas ficam em ordem', () => {
  const s = new Sim(fase(7), {}, 3);
  for (let k = 0; k < 25; k++) {
    roda(s, 1, [0, 0, X_TORRE, 0, X_PLACAS][k % 5]);
    assert.equal(s.vivos, s.contaVivos());
    for (let c = 0; c < COLS; c++) for (let i = s.rh[c] + 1; i < s.rn[c]; i++) assert.ok(s.rz[c][i] <= s.rz[c][i - 1] + 0.12, `coluna ${c} fora de ordem`);
  }
});
test('ficar só nas placas perde a partida', () => {
  const s = new Sim(fase(1));
  for (let i = 0; i < 60 * 60 && s.estado === 'jogando'; i++) { s.alvo = X_PLACAS; s.passo(1 / 60); }
  assert.equal(s.estado, 'derrota');
});
