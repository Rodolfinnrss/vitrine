// Regras do jogo, sem nada de gráfico: roda igual no navegador e no Node (testes).
//
// Eixos: x para a direita, z para perto da câmera. O portão fica em z = 0, a horda vem de z negativo.
// O corredor é dividido em COLS colunas; em cada uma, vermelhos e azuis são filas ordenadas por z.

export const COLS = 45;
export const LARG = 10;             // largura do corredor
export const CW = LARG / COLS;      // largura de uma coluna
export const ESP = 0.23;            // distância entre fileiras
export const Z_CANHAO = 7;
export const Z_BASE = 12.5;
export const X_MAX = 7.5;
export const X_PLACAS = -7.1;
export const X_TORRE = 7.2;
export const Z_TORRE = -1.2;
export const ESP_PLACA = 2.5;
export const Z_PLACA = Z_CANHAO - 1.4;
export const MAX_CANHOES = 19;
export const RAIO_GIGANTE = 0.95;
export const VIDA_BASE = 150;
export const CUSTO_TORRE = [18, 45, 80, 120, 170];
const COLS_GIGANTE = 3;             // colunas ocupadas para cada lado
const MAX_AZUL = 96;                // azuis por coluna
const MAX_FILA = 60;                // azuis esperando espaço, por coluna
const V_ALCANCA = 2.6;              // vermelhos fechando um buraco

export const colX = (c) => (c + 0.5) * CW - LARG / 2;
const xCol = (x) => Math.max(0, Math.min(COLS - 1, Math.floor((x + LARG / 2) / CW)));
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

// Fora do corredor o pátio é mais largo, então a horda se espalha um pouco.
export const espalha = (z) => (z > 0 ? 1 + Math.min(z, 12) * 0.045 : 1);

// Posições dos canhões em anéis hexagonais: 1, 7, 19.
export const FORMACAO = (() => {
  const p = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
    if (Math.abs(q + r) <= 2) p.push({ x: (q + r / 2) * 1.12, z: r * 0.98 });
  }
  return p.sort((a, b) => (a.x ** 2 + a.z ** 2) - (b.x ** 2 + b.z ** 2) || a.z - b.z || a.x - b.x);
})();

function catmull(p, t) {
  const n = p.length - 1, f = lim(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
}

export class Sim {
  constructor(cfg, up = {}, semente = 1) {
    this.cfg = cfg;
    this.up = { soldados: 0, cadencia: 0, arqueiro: 0, ...up };
    this.s = semente >>> 0 || 1;
    this.t = 0;
    this.estado = 'jogando';
    this.fimT = 0;
    this.ev = [];                   // acontecimentos para o gráfico e o som
    this.mortos = [];               // x, z, tipo (0 vermelho, 1 azul, 2 vermelho por flecha)

    // Horda
    const cap = cfg.linhas + 8;
    this.rz = []; this.rt = [];
    this.rh = new Int32Array(COLS); this.rn = new Int32Array(COLS);
    this.dano = new Float32Array(COLS).fill(cfg.vida * 0.75);
    this.gig = cfg.gigantes.map((g, id) => ({ id, col: g.col, z: 0, vida: g.vida, max: g.vida, vivo: true, golpe: 0, pisa: 2, naFrente: false }));
    for (let c = 0; c < COLS; c++) {
      const z = new Float32Array(cap), t = new Uint8Array(cap);
      let y = -2.6 - this.r() * 0.12, n = 0;
      for (let l = 0; l < cfg.linhas; l++) {
        const g = cfg.gigantes.findIndex((h) => h.linha === l && Math.abs(h.col - c) <= COLS_GIGANTE);
        if (g >= 0) { y -= RAIO_GIGANTE; z[n] = y; t[n++] = g + 1; y -= RAIO_GIGANTE; continue; }
        y -= ESP; z[n] = y; n++;
      }
      this.rz.push(z); this.rt.push(t); this.rn[c] = n;
    }
    this.vivos = this.contaVivos();
    this.total = this.vivos;

    // Azuis no corredor
    this.bz = []; this.bx = []; this.bi = [];
    for (let c = 0; c < COLS; c++) { this.bz.push(new Float32Array(MAX_AZUL)); this.bx.push(new Float32Array(MAX_AZUL)); this.bi.push(new Float32Array(MAX_AZUL)); }
    this.bn = new Int32Array(COLS);
    this.fila = new Int32Array(COLS);
    this.luta = new Float32Array(COLS);
    this.briga = new Float32Array(COLS).fill(99); // tempo desde o último choque
    this.prox = 0;

    // Jogador
    this.x = 0; this.alvo = 0; this.vx = 0;
    this.canhoes = 1;
    this.recarga = 0.1;
    this.tiros = 0;
    this.sold = [];
    this.base = VIDA_BASE;

    this.portoes = cfg.portoes.map((p) => ({ ...p, x0: p.x, brilho: 0 }));
    this.placas = Array.from({ length: cfg.placas }, (_, i) => ({ id: i, z: 2.6 - i * ESP_PLACA }));
    this.torre = { nivel: 0, pago: 0, recarga: 0, mira: 0 };
    this.flechas = [];
  }

  r() { // mulberry32
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  contaVivos() {
    let n = this.gig ? this.gig.filter((g) => g.vivo).length : 0;
    for (let c = 0; c < COLS; c++) for (let i = this.rh[c]; i < this.rn[c]; i++) if (!this.rt[c][i]) n++;
    return n;
  }

  frente(c) { return this.rh[c] < this.rn[c] ? this.rz[c][this.rh[c]] : -Infinity; }
  frenteMedia() {
    let s = 0, n = 0;
    for (let c = 0; c < COLS; c++) { const f = this.frente(c); if (f > -Infinity) { s += f; n++; } }
    return n ? s / n : -20;
  }
  // A horda fica mais feroz com o tempo: empurra mais e aguenta mais.
  get furia() { return 0.5 + this.t * this.cfg.furia; }
  get vidaVermelho() { return this.cfg.vida * (0.55 + 0.45 * this.furia); }
  forca(c) { return lim((this.bn[c] + this.fila[c] - 5) / 18, 0, 3.5); }
  get porTiro() { return 2 + this.canhoes + this.up.soldados; }
  get intervalo() { return 0.55 * 0.94 ** this.up.cadencia; }
  get custoTorre() { const c = CUSTO_TORRE[this.torre.nivel]; return c ? Math.ceil(c * 0.94 ** this.up.arqueiro) : 0; }
  get nasPlacas() { return this.x < -5.1; }

  passo(dt) {
    this.t += dt;
    if (this.estado !== 'jogando') { this.fimT += dt; }
    this.jogador(dt);
    this.soldados(dt);
    this.vermelhos(dt);
    this.azuis(dt);
    this.arqueiro(dt);
    for (const p of this.portoes) {
      p.brilho = Math.max(0, p.brilho - dt * 3.2);
      // Portão do meio vai e vem; portões laterais ficam parados e trocam de lado depressa.
      if (p.amp) p.x = p.x0 ? p.x0 * lim(Math.cos(this.t * p.ritmo * 2) * 4, -1, 1) : p.amp * Math.sin(this.t * p.ritmo * 2);
    }
    if (this.estado === 'jogando') {
      if (this.vivos <= 0) this.termina('vitoria');
      else if (this.base <= 0) this.termina('derrota');
    }
  }

  termina(e) { this.estado = e; this.fimT = 0; this.ev.push([e]); }

  jogador(dt) {
    const ant = this.x;
    this.x += (lim(this.alvo, -X_MAX, X_MAX) - this.x) * Math.min(1, dt * 16);
    this.vx = (this.x - ant) / Math.max(dt, 1e-4);

    // Placas +1: descem devagar e correm quando o canhão está embaixo delas.
    const cheio = this.canhoes >= MAX_CANHOES;
    const corre = this.nasPlacas && !cheio && this.estado === 'jogando';
    if (this.placas.length) {
      const passo = Math.min((corre ? 5.6 : 0.4) * dt, Math.max(0, Z_PLACA - this.placas[0].z));
      for (const p of this.placas) p.z += passo;
      if (corre && this.x < -5.6 && this.placas[0].z >= Z_PLACA - 0.05) {
        const p = this.placas.shift();
        this.canhoes++;
        this.ev.push(['placa', p.z, this.canhoes]);
      }
    }

    if (this.estado !== 'jogando') return;
    this.recarga -= dt;
    if (this.recarga <= 0) {
      if (this.nasPlacas) { this.recarga = 0.12; return; }
      this.recarga += this.intervalo;
      if (this.recarga < 0) this.recarga = 0;
      const n = this.porTiro, larg = Math.min(0.42, 4.4 / n);
      for (let i = 0; i < n; i++) {
        const o = i - (n - 1) / 2;
        this.sold.push({ x: this.x + o * larg, z: Z_CANHAO - 1.5 + Math.abs(o) * 0.13 + (i % 2) * 0.1, idade: 0, vida: 3, f: this.r() * 6.28, torre: false, y: 0 });
      }
      this.tiros++;
      this.ev.push(['tiro', this.x, n]);
    }
  }

  soldados(dt) {
    const V = 5.6;
    for (const s of this.sold) {
      s.idade += dt;
      s.z -= V * dt * (s.idade < 0.12 ? 1.6 : 1);
      if (!s.torre && s.z < 5 && s.x > 5.15) s.torre = true;
      if (s.torre) {
        const dx = X_TORRE + (((s.f * 7) % 1) - 0.5) * 1.3 - s.x;
        s.x += lim(dx, -3 * dt, 3 * dt);
        if (s.z <= Z_TORRE + 1.1) { s.vida = 0; this.alimenta(); }
        continue;
      }
      if (s.x < -4.7) s.x = Math.min(-4.7, s.x + 6 * dt);
      else if (s.x > 4.75) s.x = Math.max(4.75, s.x - 4 * dt);
      // Vermelhos no pátio: a coluna sai da mesma conta usada para desenhar.
      const c = xCol(s.x / espalha(s.z));
      const f = this.frente(c);
      if (f > -0.2 && s.z - f < ESP) {
        const antes = s.vida;
        while (s.vida > 0 && s.z - this.frente(c) < ESP) { s.vida--; this.fere(c, this.vidaVermelho, 0); }
        if (s.vida <= 0) this.mortos.push(s.x, s.z, 1);
        if (antes > 0 && s.vida <= 0) continue;
      }
      if (s.z <= 0) {
        s.vida = 0;
        const p = this.portoes.find((q) => Math.abs(s.x - q.x) <= q.larg / 2 + 0.1);
        if (p) { p.brilho = 1; this.ev.push(['portao', s.x, p.mult, this.portoes.indexOf(p)]); this.nasce(p.mult, s.x); }
        else this.poe(xCol(s.x), 0);
      }
    }
    this.sold = this.sold.filter((s) => s.vida > 0);
  }

  nasce(n, x) {
    if (n < COLS / 2) { // poucos: nascem perto de quem passou
      const c0 = xCol(x) - (n >> 1);
      for (let i = 0; i < n; i++) this.poe(lim(c0 + i, 0, COLS - 1), 0);
      return;
    }
    for (let i = 0; i < n; i++) { this.poe(this.prox, -((i / COLS) | 0) * ESP); this.prox = (this.prox + 1) % COLS; }
  }

  poe(c, dz) {
    if (this.frente(c) > -0.45) { // a horda já está em cima do portão: choque na hora
      this.mortos.push(colX(c), 0, 1); this.fere(c, 1.4, 0); this.recua(c, 0.05 * lim(1.7 - this.furia, 0, 1));
      return;
    }
    if (!this.entra(c, dz)) this.fila[c] = Math.min(MAX_FILA, this.fila[c] + 1);
  }

  // Empurra a coluna inteira para trás.
  recua(c, d) { const z = this.rz[c]; for (let i = this.rh[c]; i < this.rn[c]; i++) z[i] -= d; }

  entra(c, dz) {
    const n = this.bn[c], z = this.bz[c];
    if (n >= MAX_AZUL) return false;
    // Cabe atrás do último? Se o último já está encostado no portão, espera na fila.
    let novo = -1.35 + dz;
    if (n && novo < z[n - 1] + ESP) novo = z[n - 1] + ESP;
    novo = Math.max(novo, this.frente(c) + ESP);
    if (novo > -0.12) return false;
    z[n] = novo; this.bx[c][n] = 0; this.bi[c][n] = 0; this.bn[c]++;
    return true;
  }

  // Tira vida do primeiro vermelho da coluna. Devolve quantos morreram.
  fere(c, d, tipo) {
    const h = this.rh[c];
    if (h >= this.rn[c]) return;
    const t = this.rt[c][h];
    if (t) { this.fereGigante(this.gig[t - 1], d); return; }
    this.dano[c] -= d;
    if (this.dano[c] > 0) return;
    this.dano[c] += this.vidaVermelho;
    const z = this.rz[c][h];
    this.mortos.push(colX(c) * espalha(z), z, tipo);
    this.rh[c]++; this.vivos--;
  }

  fereGigante(g, d) {
    if (!g.vivo) return;
    g.vida -= d; g.golpe = 1;
    if (g.vida > 0) return;
    g.vivo = false; this.vivos--;
    for (let c = Math.max(0, g.col - COLS_GIGANTE); c <= Math.min(COLS - 1, g.col + COLS_GIGANTE); c++) this.tira(c, (z, t) => t === g.id + 1);
    this.ev.push(['gigante', colX(g.col), g.z]);
  }

  // Remove da coluna quem satisfaz a condição, em qualquer posição.
  tira(c, cond) {
    const z = this.rz[c], t = this.rt[c];
    let k = this.rh[c], tirou = 0;
    for (let i = this.rh[c]; i < this.rn[c]; i++) {
      if (cond(z[i], t[i])) { tirou++; continue; }
      z[k] = z[i]; t[k] = t[i]; k++;
    }
    this.rn[c] = k;
    return tirou;
  }

  vermelhos(dt) {
    const anda = this.estado === 'derrota' ? 0 : 1;
    for (const g of this.gig) { g.novo = Infinity; g.naFrente = false; g.golpe = Math.max(0, g.golpe - dt * 6); }
    for (let c = 0; c < COLS; c++) {
      const z = this.rz[c], t = this.rt[c], h = this.rh[c], n = this.rn[c];
      if (h >= n) continue;
      this.briga[c] += dt;
      // Tropa esperando para entrar abre espaço logo depois do portão.
      if (this.fila[c] && z[h] > -4 && z[h] < 0.4) this.recua(c, 2.6 * lim(1.7 - this.furia, 0, 1) * dt);
      const azul = this.bn[c] ? this.bz[c][0] - ESP / 2 : Infinity;
      // Encostada nos azuis, a horda ainda empurra se houver pouca gente segurando.
      const empurra = azul < Infinity ? this.cfg.vel * this.furia * Math.max(0, 1 - this.forca(c) / 0.9) * anda * dt : 0;
      let teto = azul + empurra, meio;
      for (let i = h; i < n; i++) {
        meio = t[i] ? RAIO_GIGANTE : ESP / 2;
        const v = (i > h || (this.briga[c] < 0.35 && z[i] < -0.6) ? V_ALCANCA : (z[i] > 0 ? 1.25 : this.cfg.vel) * lim(this.furia, 0.75, 1.6)) * anda * dt;
        const max = teto - meio;
        if (z[i] < max) z[i] = Math.min(z[i] + v, max);
        if (t[i]) { const g = this.gig[t[i] - 1]; if (z[i] < g.novo) g.novo = z[i]; if (i === h) g.naFrente = true; }
        teto = z[i] - meio;
      }
      // Chegou na linha de defesa
      while (this.rh[c] < this.rn[c] && z[this.rh[c]] >= Z_BASE) {
        const i = this.rh[c], x = colX(c) * espalha(Z_BASE);
        if (t[i]) { const g = this.gig[t[i] - 1]; this.base = 0; this.fereGigante(g, 1e9); break; }
        this.rh[c]++; this.vivos--; this.base--;
        this.mortos.push(x, Z_BASE, 0);
        this.ev.push(['base', x]);
      }
    }
    for (const g of this.gig) {
      if (!g.vivo) continue;
      g.z = g.novo;
      for (let c = Math.max(0, g.col - COLS_GIGANTE); c <= Math.min(COLS - 1, g.col + COLS_GIGANTE); c++) {
        for (let i = this.rh[c]; i < this.rn[c]; i++) if (this.rt[c][i] === g.id + 1) { this.rz[c][i] = g.z; break; }
      }
      g.pisa -= g.naFrente ? dt : 0;
      if (g.pisa <= 0) { // pisão: esmaga os azuis logo à frente
        g.pisa = 1.8;
        let n = 0;
        for (let c = Math.max(0, g.col - 5); c <= Math.min(COLS - 1, g.col + 5); c++) {
          while (this.bn[c] && this.bz[c][0] < g.z + 2.4) { this.mortos.push(colX(c), this.bz[c][0], 1); this.tiraAzul(c); n++; }
        }
        if (n) this.ev.push(['pisao', colX(g.col), g.z + 1.2]);
      }
    }
  }

  tiraAzul(c) {
    const n = --this.bn[c];
    this.bz[c].copyWithin(0, 1, n + 1); this.bx[c].copyWithin(0, 1, n + 1); this.bi[c].copyWithin(0, 1, n + 1);
  }

  azuis(dt) {
    // Quem sobra ajuda a coluna vizinha.
    for (let k = 0; k < 10; k++) {
      const c = (this.r() * COLS) | 0, d = c + (this.r() < 0.5 ? -1 : 1);
      if (d < 0 || d >= COLS) continue;
      const a = this.bn[c] + this.fila[c], b = this.bn[d] + this.fila[d];
      if (a <= b + 2) continue;
      if (this.fila[c]) { this.fila[c]--; this.fila[d]++; continue; }
      const n = this.bn[c] - 1, z = this.bz[c][n], m = this.bn[d];
      if (m >= MAX_AZUL || (m && this.bz[d][m - 1] + ESP > -0.12) || z < this.frente(d) + ESP) continue;
      this.bn[c]--;
      this.bz[d][m] = m ? Math.max(z, this.bz[d][m - 1] + ESP) : z;
      this.bx[d][m] = this.bx[c][n] + (c - d) * CW; this.bi[d][m] = this.bi[c][n];
      this.bn[d]++;
    }
    for (let c = 0; c < COLS; c++) {
      while (this.fila[c] && this.frente(c) <= -0.45 && this.entra(c, 0)) this.fila[c]--;
      const z = this.bz[c], xo = this.bx[c], idade = this.bi[c];
      const n = this.bn[c];
      if (!n) continue;
      const h = this.rh[c], tem = h < this.rn[c];
      const meio = tem && this.rt[c][h] ? RAIO_GIGANTE : ESP / 2;
      const f = tem ? this.rz[c][h] + meio : -90;
      const forca = this.forca(c); // quanto mais gente atrás, mais rápido empurra
      const v = this.estado === 'jogando' ? (3.6 + 5 * forca) * dt : 0;
      let piso = f + ESP / 2;
      for (let i = 0; i < n; i++) {
        z[i] = Math.max(z[i] - v, piso);
        piso = z[i] + ESP;
        idade[i] += dt;
        xo[i] *= Math.max(0, 1 - dt * 5);
      }
      // Empurrados de volta para o portão: quem não cabe mais espera na fila.
      while (this.bn[c] > 1 && z[this.bn[c] - 1] > -0.1) { this.bn[c]--; if (this.fila[c] < MAX_FILA) this.fila[c]++; }
      if (!tem) continue;
      this.luta[c] -= dt;
      if (z[0] - f - ESP / 2 < 0.05) {
        this.briga[c] = 0;
        if (this.luta[c] <= 0) {
          this.luta[c] = (0.18 / (1 + forca)) * (0.6 + this.r() * 0.8);
          if (this.r() < 0.5) this.mortos.push(colX(c), z[0], 1);
          this.tiraAzul(c);
          this.fere(c, 1, 0);
        }
      }
    }
  }

  alimenta() {
    const t = this.torre, custo = this.custoTorre;
    if (!custo) { t.recarga -= 0.12; this.ev.push(['torre', 1, t.nivel]); return; }
    t.pago++;
    this.ev.push(['torre', t.pago / custo, t.nivel]);
    if (t.pago >= custo) { t.nivel++; t.pago = 0; t.recarga = Math.min(t.recarga, 0.8); this.ev.push(['nivelTorre', t.nivel]); }
  }

  arqueiro(dt) {
    const t = this.torre;
    if (t.nivel && this.estado === 'jogando') {
      t.recarga -= dt;
      if (t.recarga <= 0) {
        t.recarga = [2.7, 2.35, 2.05, 1.75, 1.45][t.nivel - 1];
        const n = t.nivel >= 5 ? 3 : t.nivel >= 3 ? 2 : 1;
        for (let i = 0; i < n; i++) this.dispara(i, n);
        this.ev.push(['flecha']);
      }
    }
    for (const f of this.flechas) {
      const antes = f.t;
      f.t += dt / f.dur;
      const passos = Math.max(1, Math.ceil((f.t - antes) * 60));
      for (let k = 1; k <= passos; k++) {
        const p = catmull(f.p, antes + ((f.t - antes) * k) / passos);
        f.pos = p; f.rastro.push(p);
        if (p[1] < 1.1) this.corta(p[0], p[2], f.raio, f);
      }
      if (f.rastro.length > 44) f.rastro.splice(0, f.rastro.length - 44);
    }
    this.flechas = this.flechas.filter((f) => f.t < 1.25);
  }

  dispara(i, n) {
    const lado = i % 2 ? -1 : 1, f = Math.min(this.frenteMedia(), 3), cx = (this.r() - 0.5) * 2.4 + (n > 1 ? lado * 1.2 : 0);
    const e = 0.85 + this.r() * 0.35, z = (d) => f - d * e - i * 1.2, x = (d) => lim(cx + d * lado, -4.8, 4.8);
    const o = [X_TORRE - 0.4, 6.4, Z_TORRE - 0.2];
    this.flechas.push({
      t: -i * 0.12, dur: 1.15, raio: 0.52 + 0.06 * this.torre.nivel + 0.04 * this.up.arqueiro, rastro: [], pos: o, mortos: 0,
      p: [o, [o[0] * 0.55 + x(1) * 0.45, 7.2, f * 0.5 - 2], [x(2), 2.6, z(0.4)], [x(-0.2), 0.7, z(1.0)], [x(-2.6), 0.6, z(2.6)], [x(-1.2), 0.6, z(4.8)], [x(1.6), 0.6, z(5.0)], [x(3.6), 0.6, z(3.4)], [x(4.4), 0.7, z(1.2)]],
    });
  }

  corta(x, z, raio, f) {
    const e = espalha(z), c0 = xCol((x - raio) / e), c1 = xCol((x + raio) / e);
    const atingidos = new Set();
    for (let c = c0; c <= c1; c++) {
      const cx = colX(c) * e, dx = cx - x, m2 = raio * raio - dx * dx;
      if (m2 <= 0) continue;
      const m = Math.sqrt(m2);
      const n = this.tira(c, (zz, t) => {
        if (Math.abs(zz - z) > m + (t ? RAIO_GIGANTE : 0)) return false;
        if (t) { atingidos.add(t - 1); return false; }
        this.mortos.push(cx, zz, 2);
        return true;
      });
      this.vivos -= n; f.mortos += n;
    }
    f.gig = f.gig || new Set();
    for (const g of atingidos) if (!f.gig.has(g)) { f.gig.add(g); this.fereGigante(this.gig[g], 220 + 40 * this.torre.nivel); }
  }

  // Moedas ganhas na partida.
  premio() {
    const mortos = this.total - Math.max(0, this.vivos);
    return Math.round(mortos / 130) + (this.estado === 'vitoria' ? 50 + this.cfg.n * 10 : 0);
  }
}
