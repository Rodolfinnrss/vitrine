import * as THREE from 'three';
import { Sim, COLS, CW, colX, espalha, X_MAX, X_PLACAS, X_TORRE, Z_CANHAO, Z_TORRE, Z_BASE, VIDA_BASE, MAX_CANHOES, FORMACAO } from './sim.js';
import { fase, MELHORIAS } from './niveis.js';
import { Tropa, geoAzul, geoVermelho, geoLonge, PALETA } from './soldados.js';
import { Efeitos } from './efeitos.js';
import { Mundo, texto } from './mundo.js';
import { som, liga, marcha, pausa as pausaSom, silencia } from './som.js';

const $ = (s) => document.querySelector(s);
const nativo = window.webkit?.messageHandlers?.jogo;
const vibra = (tipo) => nativo?.postMessage({ vibra: tipo });
const num = (n) => Math.max(0, Math.round(n)).toLocaleString('pt-BR');

// ---- Progresso: no app fica no UserDefaults (injetado em __salvo); no navegador, no localStorage.
const salvo = (() => {
  const zero = { fase: 1, moedas: 0, up: { soldados: 0, cadencia: 0, arqueiro: 0 }, mudo: false };
  let d = null;
  try { d = JSON.parse(window.__salvo || localStorage.getItem('horda99') || 'null'); } catch { /* começa do zero */ }
  return { ...zero, ...d, up: { ...zero.up, ...d?.up } };
})();
function guarda() {
  const s = JSON.stringify(salvo);
  if (nativo) nativo.postMessage({ salva: s }); else try { localStorage.setItem('horda99', s); } catch { /* sem armazenamento */ }
}

let sim, mira = null, estado = 'menu', t = 0, tiroT = 9, treme = 0, r, cam, cena, mundo, fx, azul, vermPerto, vermLonge, gigantes, azulLonge;
let dpr = Math.min(2, window.devicePixelRatio || 1), lento = 0, medidos = 0;

function monta() {
  r = new THREE.WebGLRenderer({ canvas: $('#tela'), antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(dpr); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  cena = new THREE.Scene(); cena.background = new THREE.Color(0x020204);
  cam = new THREE.PerspectiveCamera(50, 1, 5, 150);
  mundo = new Mundo(cena); fx = new Efeitos(cena, texto);
  azul = new Tropa(geoAzul(), PALETA.azul, 4600, { passo: 12 });
  azulLonge = new Tropa(geoLonge(), PALETA.azul, 4400, { passo: 12 });
  vermPerto = new Tropa(geoVermelho(), PALETA.vermelho, 3400, { passo: 9, flash: '#ffffff' });
  vermLonge = new Tropa(geoLonge(), PALETA.vermelho, 13500, { passo: 9, flash: '#ffffff' });
  gigantes = new Tropa(geoVermelho(), PALETA.vermelho.map((c, i) => (i === 0 ? new THREE.Color(0.62, 0.05, 0.16) : c)), 12, { passo: 4.5, flash: '#ffffff' });
  cena.add(azul.mesh, azulLonge.mesh, vermPerto.mesh, vermLonge.mesh, gigantes.mesh);
  addEventListener('resize', ajusta); ajusta();
}

function ajusta() {
  const w = innerWidth, h = innerHeight, a = w / h;
  r.setSize(w, h, false);
  cam.aspect = a;
  // Mantém o corredor e as laterais visíveis em telas estreitas; em telas largas mostra mais dos lados.
  cam.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.min(0.6, Math.max(0.4, 0.2155 / a))));
  cam.updateProjectionMatrix();
}

function novaPartida(n = salvo.fase) {
  sim = new Sim(fase(n), salvo.up, (Math.random() * 1e9) | 0);
  mundo.montaPortoes(sim.cfg.portoes); mundo.enche = 0; mundo.cInfo.forEach((c) => { c.nasceu = -9; c.x = c.z = 0; });
  fx.limpa(); tiroT = 9; treme = 0; camX = 0; fimMostrado = false; dicas = roteiro(n);
  $('#nivel').textContent = 'Fase ' + n; $('#base').classList.remove('on'); mostraDica('');
}

// ---- Dicas
let dicas = [], dicaT = 0;
const roteiro = (n) => n === 1 ? [
  { se: () => sim.t > 0.6, txt: 'Atire no portão: cada soldado vira 99!' },
  { se: () => sim.t > 7 && sim.canhoes < 2, txt: 'Vá até as placas +1 para ganhar canhões' },
  { se: () => sim.t > 13 && !sim.torre.nivel && sim.canhoes > 1, txt: 'Mande soldados à torre para erguer o arqueiro' },
] : n === 2 ? [{ se: () => sim.t > 0.6, txt: 'x60: agora você precisa de mais canhões' }]
  : n === 3 ? [{ se: () => sim.t > 0.6, txt: 'Acompanhe o portão: ele anda!' }]
  : n === 4 ? [{ se: () => sim.t > 0.6, txt: 'Um gigante vem aí. Flechas machucam muito!' }]
  : n === 5 ? [{ se: () => sim.t > 0.6, txt: 'Só um dos portões vale a pena' }] : [];
function mostraDica(txt) { const d = $('#dica'); if (txt) d.textContent = txt; d.classList.toggle('on', !!txt); dicaT = txt ? 3.6 : 0; }

// ---- Acontecimentos da simulação viram som, efeito e vibração
function acontece(e) {
  switch (e[0]) {
    case 'tiro':
      tiroT = 0; som.tiro();
      for (let i = 0; i < Math.min(sim.canhoes, 7); i++) fx.tiro(sim.x + FORMACAO[i].x, 1.75, Z_CANHAO + FORMACAO[i].z - 0.75);
      break;
    case 'portao': som.portao(); fx.aneis(e[1], 0.75, 0.5); break;
    case 'placa': {
      const i = e[2] - 1; som.placa(e[2]); vibra('media');
      mundo.cInfo[i].nasceu = t; mundo.cInfo[i].x = FORMACAO[i].x * 0.4; mundo.cInfo[i].z = FORMACAO[i].z - 1.2;
      mundo.fantT = 0; mundo.fantasma.position.set(X_PLACAS, 0, e[1]);
      fx.anelOuro(sim.x, Z_CANHAO); fx.sobe(e[2] >= MAX_CANHOES ? 'MÁX' : '+1', sim.x + (Math.random() - 0.5) * 2, 3, Z_CANHAO - 1.5);
      break;
    }
    case 'torre': som.torre(e[1]); mundo.luzTorre = 1; fx.faiscaTorre(X_TORRE, sim.torre.nivel ? 0.2 : Math.max(0.2, mundo.enche), Z_TORRE); break;
    case 'nivelTorre':
      som.nivelTorre(); vibra('forte'); fx.explode(X_TORRE, 5, Z_TORRE, 0.35, 0.8, 1, 18);
      fx.sobe(e[1] === 1 ? 'PRONTA!' : 'NÍVEL ' + e[1], X_TORRE - 0.6, 9.4, Z_TORRE, '#8fe6ff', 1.05); break;
    case 'flecha': som.flecha(); treme = Math.max(treme, 0.25); break;
    case 'gigante': som.gigante(); vibra('forte'); treme = 1; fx.explode(e[1], 2, e[2], 1, 0.35, 0.3, 40); break;
    case 'pisao': som.pisao(); vibra('media'); treme = Math.max(treme, 0.6); fx.explode(e[1], 0.4, e[2], 0.8, 0.72, 0.68, 14); break;
    case 'base': som.base(); mundo.tremeBase = 1; treme = Math.max(treme, 0.3); $('#base').classList.add('on'); if (Math.random() < 0.3) vibra('media'); break;
    case 'vitoria': som.vitoria(); vibra('sucesso'); break;
    case 'derrota': som.derrota(); vibra('erro'); treme = 1.4; for (let i = 0; i < sim.canhoes; i++) fx.explode(sim.x + FORMACAO[i].x, 1, Z_CANHAO + FORMACAO[i].z, 1, 0.6, 0.2, 10); break;
  }
}

// ---- Desenho das tropas
const RUIDO = new Float32Array(4096).map(() => Math.random());
const PI = Math.PI, Z_PERTO = -9, Z_FIM = -74;
function desenhaTropas(dt) {
  azul.zera(); azulLonge.zera(); vermPerto.zera(); vermLonge.zera(); gigantes.zera();
  const comemora = sim.estado === 'vitoria';
  for (let c = 0; c < COLS; c++) {
    const x = colX(c), z = sim.rz[c], tp = sim.rt[c], n = sim.rn[c];
    for (let i = sim.rh[c]; i < n; i++) {
      const zz = z[i]; if (zz < Z_FIM) break;
      if (tp[i]) continue;
      const k = (c * 131 + i * 17) & 4095, j = RUIDO[k];
      const px = x * espalha(zz) + (j - 0.5) * 0.09;
      if (zz > Z_PERTO) vermPerto.poe(px, 0, zz + (RUIDO[(k + 7) & 4095] - 0.5) * 0.08, PI + (j - 0.5) * 0.5, j * 6.28 + i * 0.4, 0, 0.98 + j * 0.12, 0);
      else vermLonge.poe(px, 0, zz, PI, j * 2.4 + i * 0.5, 0, 0.98 + j * 0.12, 0);
    }
    const b = sim.bz[c], bx = sim.bx[c], bi = sim.bi[c], m = sim.bn[c];
    for (let i = 0; i < m; i++) {
      const id = bi[i], j = RUIDO[(c * 67 + i * 29) & 4095], br = id < 0.12 ? 1 : Math.max(0, 1 - (id - 0.12) * 4);
      const pulo = comemora ? Math.abs(Math.sin(t * 7 + j * 6)) * 0.5 : 0;
      (b[i] < Z_PERTO ? azulLonge : azul).poe(x + bx[i] + (j - 0.5) * 0.08, pulo, b[i], (j - 0.5) * 0.4, j * 6.28, br * 0.92, (id < 0.18 ? 0.7 + id * 2.4 : 1.12) * (0.95 + j * 0.1), 0);
      if (i > m - 4) fx.chao.poe(x + bx[i] - 0.12, 0.02, b[i] + 0.05, 0.75, 0.05, 0.03, 0.12, 0.4);
    }
  }
  for (const s of sim.sold) {
    const br = Math.max(0, Math.min(1, 1.35 - s.idade * 2.6)), e = 1.4 * Math.min(1, 0.45 + s.idade * 5), y = s.idade < 0.3 ? Math.sin((s.idade / 0.3) * PI) * 0.55 + (1 - s.idade / 0.3) * 0.5 : 0;
    azul.poe(s.x, y, s.z, s.torre ? 0.1 : 0, s.f, br, e, 0);
    fx.chao.poe(s.x - 0.22, 0.03, s.z + 0.06, 1.0, 0.05, 0.03, 0.12, 0.5);
  }
  for (const g of sim.gig) {
    if (!g.vivo || g.z < Z_FIM) continue;
    const x = colX(g.col) * espalha(g.z);
    gigantes.poe(x, 0, g.z, PI, g.id * 2, g.golpe * 0.12, 4.1, g.naFrente ? Math.max(0, 0.3 - g.pisa) * 0.8 : 0);
    fx.chao.poe(x - 0.4, 0.03, g.z, 4, 0.08, 0.02, 0.05, 0.6);
    if (g.vida < g.max) { // barra de vida
      const f = g.vida / g.max;
      fx.q.poe(x, 5.4, g.z, 0.42, 0.08, 0.07, 0.11, 1, 4, 0, 6.6); fx.q.poe(x - (1 - f) * 1.27, 5.4, g.z + 0.01, 0.26, 1, 0.25, 0.25, 1, 4, 0, 10 * f);
    }
  }
  azul.envia(t); azulLonge.envia(t); vermPerto.envia(t); vermLonge.envia(t); gigantes.envia(t);
}

// ---- Laço principal
let camX = 0, ant = 0, hudT = 0, fimMostrado = false, festaT = 0;
function atualiza(dt) {
  t += dt; tiroT += dt;
  if (estado === 'jogo') {
    const passos = Math.max(1, Math.ceil(dt / 0.018));
    for (let i = 0; i < passos; i++) sim.passo(dt / passos);
    for (const e of sim.ev) acontece(e); sim.ev.length = 0;
    const m = sim.mortos, q = m.length / 3; if (q) som.luta(q / 3);
    const pula = Math.max(1, Math.ceil(q / 90));
    for (let i = 0; i < m.length; i += 3) if (m[i + 2] === 2 || (i / 3) % pula === 0) { fx.cai(m[i], m[i + 1], m[i + 2]); if (Math.random() < 0.05) fx.poeira(m[i], m[i + 1]); }
    m.length = 0;
    marcha(sim.estado === 'jogando');
    if (dicas.length && dicaT <= 0 && dicas[0].se()) mostraDica(dicas.shift().txt);
    if (dicaT > 0 && (dicaT -= dt) <= 0) $('#dica').classList.remove('on');
    if (sim.estado === 'vitoria' && sim.fimT < 2.4 && (festaT -= dt) < 0) { festaT = 0.02; for (let i = 0; i < 3; i++) fx.festa((Math.random() - 0.5) * 16); }
    if (sim.estado !== 'jogando' && sim.fimT > 1.5 && !fimMostrado) mostraFim();
  }
  if ((hudT -= dt) < 0) { hudT = 0.08; hud(); }
}
function hud() {
  $('#horda i').style.transform = `scaleX(${Math.max(0, sim.vivos / sim.total)})`; $('#horda b').textContent = num(sim.vivos);
  $('#base i').style.transform = `scaleX(${Math.max(0, sim.base / VIDA_BASE)})`;
  let f = -99; for (let c = 0; c < COLS; c++) f = Math.max(f, sim.frente(c));
  $('#alerta').style.opacity = estado === 'jogo' && sim.estado === 'jogando' && f > 1 ? Math.min(1, f / 8) * (0.65 + 0.35 * Math.sin(t * 9)) : 0;
}
function desenha(dt) {
  camX += (sim.x * 0.23 - camX) * Math.min(1, dt * 7);
  treme = Math.max(0, treme - dt * 2.6);
  const k = treme * treme * 0.22, dx = Math.sin(t * 71) * k, dy = Math.cos(t * 57) * k;
  cam.position.set(camX + dx, 32.4 + dy, 35); cam.lookAt(camX + dx, dy, 0.6);
  if (mira) { cam.position.set(...mira.de); cam.lookAt(...mira.para); cam.fov = mira.fov; cam.updateProjectionMatrix(); }
  mundo.quadro(sim, t, dt, tiroT);
  desenhaTropas(dt);
  fx.passo(dt, sim.flechas, cam.position); fx.chao.envia();
  r.render(cena, cam);
}
function quadro(agora) {
  requestAnimationFrame(quadro);
  const bruto = (agora - ant) / 1000; ant = agora;
  if (document.hidden) return;
  const dt = Math.min(0.05, Math.max(0.001, bruto));
  if (estado !== 'pausa') atualiza(dt);
  desenha(estado === 'pausa' ? 0 : dt);
  // Se o aparelho não acompanha, baixa a resolução uma vez ou duas.
  if (estado === 'jogo' && bruto < 0.2) { medidos++; if (bruto > 0.024) lento++; if (medidos >= 150) { if (lento > 90 && dpr > 1.1) { dpr = Math.max(1, dpr - 0.5); r.setPixelRatio(dpr); ajusta(); if (dpr <= 1) mundo.sol.castShadow = false; } medidos = lento = 0; } }
}

// ---- Telas
const ICONES = {
  soldados: '<svg viewBox="0 0 40 40"><path d="M20 4a7 7 0 0 1 7 8v3a7 7 0 0 1-14 0v-3a7 7 0 0 1 7-8zM9 36c0-9 4-14 11-14s11 5 11 14z"/><path d="M34 8v18M31 23h6" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
  cadencia: '<svg viewBox="0 0 40 40"><path d="M22 3 8 23h9l-3 14 17-22h-10z"/></svg>',
  arqueiro: '<svg viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4c15 5 15 27 0 32" fill="none" stroke-width="4"/><path d="M15 4v32" stroke-width="1.8"/><path d="M4 20h32m-7-5 7 5-7 5M4 20l-2-3m2 3-2 3" fill="none" stroke-width="3"/></svg>',
};
function menu() {
  estado = 'menu'; document.body.className = 'menu'; novaPartida();
  $('#inicio').hidden = false; $('#fim').hidden = $('#pausado').hidden = true;
  $('#faseInicio').textContent = `Fase ${salvo.fase} · ${num(sim.total)} inimigos`;
  loja();
}
function loja() {
  $('.moedas b').textContent = num(salvo.moedas); $('#mudo').classList.toggle('mudo', salvo.mudo); $('#mudo2').textContent = salvo.mudo ? 'Ligar o som' : 'Desligar o som';
  $('#loja').replaceChildren(...Object.entries(MELHORIAS).map(([k, m]) => {
    const n = salvo.up[k], cheio = n >= m.max, custo = m.custo(n), b = document.createElement('button');
    b.id = 'up-' + k; b.className = cheio || salvo.moedas < custo ? 'sem' : '';
    b.innerHTML = `${ICONES[k]}<span class="nome">${m.nome}</span><span class="nv">Nível ${n + 1}</span><span class="preco">${cheio ? 'Máximo' : '<i></i>' + custo}</span>`;
    b.onclick = () => { liga(); if (cheio || salvo.moedas < custo) { som.toque(); return; } salvo.moedas -= custo; salvo.up[k]++; som.compra(); vibra('media'); guarda(); loja(); novaPartida(); };
    return b;
  }));
}
function comeca() { estado = 'jogo'; document.body.className = ''; $('#inicio').hidden = true; liga(); }
function mostraFim() {
  fimMostrado = true;
  const venceu = sim.estado === 'vitoria', g = sim.premio(), c = $('#fim .cartao');
  c.className = 'cartao ' + sim.estado;
  c.querySelector('h2').textContent = venceu ? 'Vitória!' : 'Derrota';
  c.querySelector('p').textContent = venceu ? `${num(sim.total)} inimigos em ${Math.round(sim.t - sim.fimT)} segundos` : `Você derrubou ${Math.round(100 * (1 - sim.vivos / sim.total))}% da horda. Melhore a tropa e volte!`;
  c.querySelector('.ganho b').textContent = '+' + num(g); $('#segue').textContent = venceu ? 'Próxima fase' : 'Tentar de novo';
  salvo.moedas += g; if (venceu) salvo.fase = sim.cfg.n + 1; guarda();
  $('#fim').hidden = false;
}
function pausar(p) {
  if (p && (estado !== 'jogo' || fimMostrado)) return;
  estado = p ? 'pausa' : 'jogo'; $('#pausado').hidden = !p; pausaSom(p);
}
const trocaSom = () => { salvo.mudo = !salvo.mudo; silencia(salvo.mudo); liga(); som.toque(); guarda(); loja(); };

// ---- Controles: arrastar em qualquer lugar move o canhão junto com o dedo
let dedo = null;
function porPixel() { // unidades do mundo por pixel na altura do canhão
  const a = new THREE.Vector3(0, 0, Z_CANHAO).project(cam), b = new THREE.Vector3(1, 0, Z_CANHAO).project(cam);
  return 1 / (((b.x - a.x) * innerWidth) / 2);
}
addEventListener('pointerdown', (e) => {
  if (e.target.closest('button') || !$('#fim').hidden || !$('#pausado').hidden || dedo) return;
  if (estado === 'menu') comeca(); else liga();
  dedo = { id: e.pointerId, x: e.clientX, a: sim.alvo, k: porPixel() * 1.22 };
});
addEventListener('pointermove', (e) => {
  if (!dedo || e.pointerId !== dedo.id) return;
  sim.alvo = dedo.a + (e.clientX - dedo.x) * dedo.k;
  // Bateu na borda: recomeça a contar dali, para a volta responder na hora.
  if (Math.abs(sim.alvo) > X_MAX) { sim.alvo = Math.sign(sim.alvo) * X_MAX; dedo.a = sim.alvo; dedo.x = e.clientX; }
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { 
  if (dedo && e.pointerId === dedo.id) dedo = null;
  if (estado === 'jogo') liga(); // o iOS pode só liberar o áudio quando o dedo levanta
});
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (estado === 'jogo' && /Arrow(Left|Right)/.test(e.key)) sim.alvo = Math.max(-X_MAX, Math.min(X_MAX, sim.alvo + (e.key === 'ArrowLeft' ? -0.9 : 0.9))); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { dedo = null; pausar(true); pausaSom(true); } else if (estado !== 'pausa') pausaSom(false); });
$('#pausa').onclick = () => { som.toque(); pausar(true); };
$('#volta').onclick = () => pausar(false);
$('#recomeca').onclick = () => { pausaSom(false); menu(); };
$('#segue').onclick = () => { som.toque(); menu(); };
$('#mudo').onclick = $('#mudo2').onclick = trocaSom;

// ---- Partida
document.fonts.load('40px "Titan One"').catch(() => {}).then(() => {
  monta(); silencia(salvo.mudo); menu(); r.compile(cena, cam);
  // Só para testes automáticos: avança o jogo sem depender da velocidade da máquina.
  window.__jogo = { get sim() { return sim; }, salvo, avanca(s, alvo, passo = 1 / 30) { if (estado === 'menu') comeca(); if (estado === 'pausa') estado = 'jogo'; for (let i = 0; i < s / passo; i++) { if (alvo) sim.alvo = typeof alvo === 'function' ? alvo(sim) : alvo; atualiza(passo); mundo.quadro(sim, t, passo, tiroT); fx.passo(passo, sim.flechas, cam.position); } }, congela() { estado = 'pausa'; }, camera(m) { mira = m; }, medida: () => ({ ...r.info.render }), tropas: () => desenhaTropas(0), vai(n) { salvo.fase = n; menu(); } };
  document.documentElement.dataset.pronto = '1'; nativo?.postMessage({ pronto: true });
  requestAnimationFrame((a) => { ant = a; quadro(a); });
});
