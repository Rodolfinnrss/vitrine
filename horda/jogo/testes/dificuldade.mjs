// Toda fase precisa ser vencível jogando, e ficar parado não pode compensar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { joga } from './bots.mjs';

export function confere(fases) {
  for (const n of fases) test(`fase ${n}`, () => {
    const u = Math.floor((n - 1) * 0.4), up = { soldados: u, cadencia: u, arqueiro: u };
    const ativo = joga(n, 'ativo', up), parado = joga(n, 'parado', up);
    assert.equal(ativo.fim, 'vitoria');
    assert.ok(ativo.t < 90, `${ativo.t}s`);
    if (n === 1) assert.ok(parado.t > ativo.t * 1.4); else assert.equal(parado.fim, 'derrota');
  });
}
