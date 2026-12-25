// Sons gerados na hora com WebAudio: nenhum arquivo de áudio no app.
let ctx, mestre, ruido, mudo = false, tambor = 0, tocando = false, comp;
const ultimo = {};

export function liga() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ctx = new A(); mestre = ctx.createGain(); comp = ctx.createDynamicsCompressor(); mestre.gain.value = mudo ? 0 : 0.8;
    mestre.connect(comp); comp.connect(ctx.destination);
    ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume();
}
export function pausa(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); }
export function silencia(m) { mudo = m; if (mestre) mestre.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.02); }

function nota(tipo, f0, f1, dur, vol, quando = 0) {
  const t = ctx.currentTime + quando, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(mestre); o.start(t); o.stop(t + dur + 0.02);
}
function chiado(f0, f1, q, dur, vol, quando = 0, tipo = 'bandpass') {
  const t = ctx.currentTime + quando, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = ruido; s.loop = true; f.type = tipo; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(mestre); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
// Evita que o mesmo som se empilhe.
const pode = (k, ms) => { if (!ctx || mudo || ctx.state !== 'running') return false; const n = performance.now(); if (n - (ultimo[k] || 0) < ms) return false; ultimo[k] = n; return true; };

export const som = {
  tiro: () => { if (!pode('tiro', 60)) return; nota('sine', 260, 70, 0.13, 0.32); chiado(1800, 500, 0.8, 0.09, 0.14); },
  portao: () => { if (!pode('portao', 90)) return; const k = 1 + Math.random() * 0.04; nota('triangle', 520 * k, 1040 * k, 0.16, 0.13); nota('sine', 780 * k, 1560 * k, 0.2, 0.08, 0.03); chiado(900, 3800, 1.5, 0.2, 0.06); },
  luta: (v) => { if (!pode('luta', 55)) return; chiado(1600 + Math.random() * 2600, 700, 3.5, 0.05 + Math.random() * 0.04, Math.min(0.11, 0.02 + v * 0.006)); },
  placa: (n) => { if (!pode('placa', 40)) return; const f = 440 * 2 ** (Math.min(n, 19) / 12); nota('square', f, f, 0.07, 0.06); nota('triangle', f * 1.5, f * 1.5, 0.18, 0.2, 0.06); },
  torre: (p) => { if (!pode('torre', 45)) return; nota('triangle', 300 + p * 520, 340 + p * 560, 0.08, 0.13); chiado(2400, 1200, 5, 0.04, 0.09); },
  nivelTorre: () => { if (!pode('nt', 200)) return; [523, 659, 784, 1047].forEach((f, i) => nota('triangle', f, f, 0.24, 0.18, i * 0.07)); },
  flecha: () => { if (!pode('flecha', 120)) return; nota('sawtooth', 190, 90, 0.09, 0.08); chiado(700, 5200, 2, 0.4, 0.13, 0.03); chiado(260, 60, 0.7, 0.5, 0.55, 0.45, 'lowpass'); chiado(3000, 900, 1, 0.35, 0.1, 0.45); },
  gigante: () => { if (!pode('gig', 200)) return; nota('sawtooth', 130, 36, 0.8, 0.3); chiado(500, 60, 0.7, 0.8, 0.6, 0, 'lowpass'); },
  pisao: () => { if (!pode('pisao', 200)) return; nota('sine', 95, 34, 0.32, 0.6); chiado(300, 70, 0.7, 0.3, 0.4, 0, 'lowpass'); },
  base: () => { if (!pode('base', 90)) return; nota('square', 170, 80, 0.12, 0.1); chiado(500, 120, 0.8, 0.12, 0.25, 0, 'lowpass'); },
  toque: () => { if (!pode('toque', 40)) return; nota('triangle', 640, 880, 0.08, 0.14); },
  compra: () => { if (!pode('compra', 80)) return; [784, 1175].forEach((f, i) => nota('square', f, f, 0.09, 0.07, i * 0.07)); },
  vitoria: () => { if (!pode('fim', 500)) return; [523, 523, 523, 698, 880, 784, 1047].forEach((f, i) => { const t = [0, 0.12, 0.24, 0.36, 0.52, 0.68, 0.84][i]; nota('triangle', f, f, 0.32, 0.22, t); nota('square', f / 2, f / 2, 0.22, 0.05, t); }); },
  derrota: () => { if (!pode('fim', 500)) return; [440, 392, 349, 262].forEach((f, i) => { nota('triangle', f, f * 0.97, 0.42, 0.22, i * 0.24); }); },
};
// Marcha de tambor bem discreta durante a partida.
export function marcha(ativa) {
  tocando = ativa; if (!ctx || !ativa || mudo || ctx.state !== 'running') return;
  const agora = ctx.currentTime; if (tambor < agora) tambor = agora + 0.05;
  while (tambor < agora + 0.25) {
    const b = marcha.b = ((marcha.b ?? -1) + 1) % 8, q = tambor - agora;
    if (b % 4 === 0) nota('sine', 105, 48, 0.2, 0.26, q); else if (b === 3 || b === 6 || b === 7) chiado(1500, 900, 1.2, 0.06, 0.05, q);
    tambor += 0.235;
  }
}
