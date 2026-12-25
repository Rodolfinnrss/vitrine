// Partículas, rastros de flecha, sombras redondas, textos que sobem e soldados caindo.
import * as THREE from 'three';
import { Tropa, geoLonge, geoAzul, PALETA } from './soldados.js';

const VS = /* glsl */ `
attribute vec4 iP; attribute vec4 iC; attribute vec4 iR; // iR: forma, giro, esticado, aditivo
varying vec2 vU; varying vec4 vC; varying vec2 vF;
uniform float uChao;
void main() {
  vU = position.xy; vC = iC; vF = vec2(iR.x, iR.w);
  float c = cos(iR.y), s = sin(iR.y);
  vec2 q = vec2(position.x * iR.z, position.y); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iP.w;
  if (uChao > 0.5) gl_Position = projectionMatrix * viewMatrix * vec4(iP.x + q.x, iP.y, iP.z + q.y, 1.0);
  else { vec4 m = viewMatrix * vec4(iP.xyz, 1.0); m.xy += q; gl_Position = projectionMatrix * m; }
}`;
const FS = /* glsl */ `
varying vec2 vU; varying vec4 vC; varying vec2 vF;
void main() {
  float r = length(vU) * 2.0, a;
  if (vF.x < 0.5) a = smoothstep(1.0, 0.0, r);                                   // brilho suave
  else if (vF.x < 1.5) a = smoothstep(1.0, 0.9, r) * smoothstep(0.7, 0.86, r);   // anel
  else if (vF.x < 2.5) a = smoothstep(1.0, 0.75, abs(vU.x) * 2.0) * smoothstep(1.0, 0.4, abs(vU.y) * 2.0); // risco
  else if (vF.x < 3.5) a = smoothstep(1.0, 0.82, r);                             // bola
  else a = 1.0;                                                                  // papel picado
  a *= vC.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vF.y));
}`;
export const FORMA = { brilho: 0, anel: 1, risco: 2, bola: 3, papel: 4 };

export class Quadros {
  constructor(max, chao = false) {
    this.max = max; this.n = 0; this.d = new Float32Array(max * 12);
    const g = (this.geo = new THREE.InstancedBufferGeometry()), p = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('position', p.attributes.position); g.setIndex(p.index);
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, 12, 1).setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iC', 'iR'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, uniforms: { uChao: { value: chao ? 1 : 0 } }, side: THREE.DoubleSide,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = chao ? 1 : 20;
  }
  poe(x, y, z, tam, r, g, b, a, forma = 0, giro = 0, estica = 1, adit = 0) {
    if (this.n >= this.max) return;
    this.d.set([x, y, z, tam, r, g, b, a, forma, giro, estica, adit], this.n++ * 12);
  }
  envia() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 12); this.buf.needsUpdate = true;
    this.n = 0;
  }
}

const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const TRILHA = 44;

export class Efeitos {
  constructor(cena, texto) {
    this.cena = cena; this.texto = texto;
    this.q = new Quadros(1400); this.chao = new Quadros(2600, true);
    this.ps = []; this.caidos = []; this.textos = [];
    this.cAzul = new Tropa(geoAzul(), PALETA.azul, 500, { passo: 0, flash: '#dff6ff' });
    this.cVerm = new Tropa(geoLonge(), PALETA.vermelho, 1500, { passo: 0, flash: '#f3ede4' });
    cena.add(this.q.mesh, this.chao.mesh, this.cAzul.mesh, this.cVerm.mesh);
    this.trilhas = Array.from({ length: 8 }, () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRILHA * 6), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(TRILHA * 2), 1).setUsage(THREE.DynamicDrawUsage));
      const ix = []; for (let i = 0; i < TRILHA - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(ix);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'attribute float a; varying float vA; void main(){ vA=a; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(mix(vec3(1.,.72,.05),vec3(1.,1.,.75),vA*vA), min(1.,vA*1.5)); }',
      }));
      m.frustumCulled = false; m.renderOrder = 19; m.visible = false; cena.add(m);
      return m;
    });
  }
  limpa() { this.ps.length = this.caidos.length = 0; for (const t of this.textos) this.cena.remove(t.s); this.textos.length = 0; }

  p(o) { if (this.ps.length < 1300) this.ps.push({ vx: 0, vy: 0, vz: 0, g: 0, tam: 0.3, cresce: 0, r: 1, gg: 1, b: 1, a: 1, forma: 0, giro: 0, vg: 0, estica: 1, adit: 0, t: 0, vida: 0.5, ...o }); }

  tiro(x, y, z) {
    this.p({ x, y, z, tam: 1.5, cresce: 2.5, r: 0.55, gg: 0.88, b: 1, a: 0.85, vida: 0.16, adit: 1 });
    for (let i = 0; i < 7; i++) {
      const a = rnd(6.28), v = rnd(2, 5);
      this.p({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 + 1.6, vz: -rnd(1, 3), g: 9, tam: 0.09, estica: rnd(2.5, 4.5), giro: a, r: 0.85, gg: 0.96, b: 1, a: 1, forma: 2, vida: rnd(0.2, 0.38), adit: 0.4 });
    }
  }
  aneis(x, y, z) { for (let i = 0; i < 2; i++) this.p({ x: x + i * 0.1, y, z, tam: 0.25, cresce: 2.6, r: 1, gg: 0.92, b: 1, a: 0.9, forma: 1, vida: 0.4 + i * 0.08 }); }
  anelOuro(x, z) {
    this.p({ x, y: 0.1, z, tam: 1.2, cresce: 5, r: 1, gg: 0.85, b: 0.2, a: 1, forma: 1, vida: 0.45, chao: 1 });
    for (let i = 0; i < 14; i++) { const a = rnd(6.28); this.p({ x: x + Math.cos(a) * 0.9, y: 0.2, z: z + Math.sin(a) * 0.9, vx: -Math.sin(a) * 3, vy: rnd(1, 4), vz: Math.cos(a) * 3, tam: rnd(0.08, 0.17), r: 1, gg: 0.85, b: 0.25, forma: 0, adit: 0.7, vida: rnd(0.35, 0.6) }); }
  }
  faiscaTorre(x, y, z) { for (let i = 0; i < 5; i++) this.p({ x: x + rnd(-1.6, 1.6), y: y + rnd(-0.1, 0.3), z: z + rnd(-1.4, 1.4), vy: rnd(1, 3), tam: rnd(0.3, 0.8), cresce: -1, r: 0.35, gg: 0.85, b: 1, a: 0.9, adit: 1, vida: rnd(0.2, 0.4) }); }
  poeira(x, z, n = 1, c = 0.75) { for (let i = 0; i < n; i++) this.p({ x: x + rnd(-0.3, 0.3), y: rnd(0.2, 0.8), z: z + rnd(-0.3, 0.3), vx: rnd(-0.6, 0.6), vy: rnd(0.4, 1.4), tam: rnd(0.3, 0.6), cresce: 0.9, r: c, gg: c * 0.96, b: c * 0.95, a: 0.4, vida: rnd(0.3, 0.6) }); }
  explode(x, y, z, r, g, b, n = 26) {
    this.p({ x, y, z, tam: 4, cresce: 9, r, gg: g, b, a: 1, adit: 1, vida: 0.28 });
    this.p({ x, y: 0.12, z, tam: 2, cresce: 14, r: 1, gg: 0.95, b: 0.85, a: 0.8, forma: 1, vida: 0.45, chao: 1 });
    for (let i = 0; i < n; i++) { const a = rnd(6.28), v = rnd(2, 8); this.p({ x, y, z, vx: Math.cos(a) * v, vy: rnd(2, 9), vz: Math.sin(a) * v, g: 14, tam: rnd(0.12, 0.34), r, gg: g, b, forma: 3, vida: rnd(0.5, 0.9) }); }
  }
  festa(x) {
    const c = [[1, 0.83, 0.2], [0.2, 0.6, 1], [1, 0.35, 0.5], [0.4, 0.95, 0.5], [0.75, 0.4, 1]][(rnd(5)) | 0];
    this.p({ x, y: 0.5, z: rnd(3, 9), vx: rnd(-3, 3), vy: rnd(10, 17), vz: rnd(-4, 1), g: 11, tam: rnd(0.16, 0.3), estica: rnd(0.6, 1.8), giro: rnd(6), vg: rnd(-9, 9), r: c[0], gg: c[1], b: c[2], forma: 4, vida: rnd(1.6, 2.6) });
  }
  sobe(txt, x, y, z, cor = '#ffe21a', esc = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texto(txt, cor), depthTest: false, transparent: true, toneMapped: false }));
    const im = s.material.map.image; s.position.set(x, y, z); s.renderOrder = 30;
    s.userData.e = [1.15 * esc * im.width / im.height, 1.15 * esc]; this.cena.add(s); this.textos.push({ s, t: 0 });
  }
  cai(x, z, tipo) {
    const l = this.caidos;
    if (l.length > 1700) return;
    const f = tipo === 2;
    l.push({ x, y: 0, z, tipo, t: f ? -rnd(0.05) : 0, vida: f ? rnd(0.7, 1.15) : rnd(0.35, 0.6), vx: rnd(-1, 1) * (f ? 2 : 0.8), vy: f ? rnd(2.5, 7) : rnd(1.4, 3.4), vz: f ? rnd(-3, 2) : tipo ? rnd(0.4, 1.6) : -rnd(0.4, 1.6), tombo: 0, vt: rnd(-7, 7), giro: rnd(6.28), e: rnd(0.95, 1.2) });
  }

  passo(dt, flechas, cam) {
    // soldados caindo
    this.cAzul.zera(); this.cVerm.zera();
    let k = 0;
    for (const c of this.caidos) {
      c.t += dt; if (c.t > c.vida) continue;
      this.caidos[k++] = c;
      c.vy -= 13 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.tombo += c.vt * dt;
      if (c.y < 0) { c.y = 0; c.vy *= -0.2; c.vx *= 0.6; c.vz *= 0.6; c.vt *= 0.5; }
      const u = Math.max(0, c.t) / c.vida, enc = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
      const br = c.tipo === 2 ? (u < 0.3 ? 1 : u < 0.5 ? 1 - (u - 0.3) * 9 : -0.8) : c.tipo === 1 ? 0.75 : u < 0.75 ? 0.85 : 0.55;
      (c.tipo === 1 ? this.cAzul : this.cVerm).poe(c.x, c.y, c.z, c.giro, 0, Math.max(-0.85, br), c.e * enc * (c.tipo ? 1 : 1.25), c.tombo);
    }
    this.caidos.length = k;
    this.cAzul.envia(0); this.cVerm.envia(0);

    k = 0;
    for (const p of this.ps) {
      p.t += dt; if (p.t > p.vida) continue;
      this.ps[k++] = p;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.giro += p.vg * dt; p.tam = Math.max(0, p.tam + p.cresce * dt);
      const f = 1 - p.t / p.vida, a = p.a * Math.min(1, f * 1.8);
      (p.chao ? this.chao : this.q).poe(p.x, p.y, p.z, p.tam, p.r, p.gg, p.b, a, p.forma, p.giro, p.estica, p.adit);
    }
    this.ps.length = k;
    this.q.envia();

    k = 0;
    for (const t of this.textos) {
      t.t += dt; if (t.t > 0.9) { this.cena.remove(t.s); t.s.material.dispose(); continue; }
      this.textos[k++] = t;
      const s = Math.min(1, t.t * 9) * (1 + 0.35 * Math.max(0, 1 - t.t * 6));
      t.s.scale.set(t.s.userData.e[0] * s, t.s.userData.e[1] * s, 1);
      t.s.position.y += dt * 2; t.s.material.opacity = Math.min(1, (0.9 - t.t) * 4);
    }
    this.textos.length = k;

    // rastros
    this.trilhas.forEach((m, i) => {
      const f = flechas[i], r = f && f.rastro;
      m.visible = !!r && r.length > 2;
      if (!m.visible) return;
      const P = m.geometry.attributes.position, A = m.geometry.attributes.a, morre = Math.max(0, 1 - Math.max(0, f.t - 1) * 4);
      const u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
      for (let j = 0; j < TRILHA; j++) {
        const q = Math.min(j, r.length - 1), a = r[q], b = r[Math.min(q + 1, r.length - 1)], z = r[Math.max(0, q - 1)];
        u.set(b[0] - z[0], b[1] - z[1], b[2] - z[2]); v.set(cam.x - a[0], cam.y - a[1], cam.z - a[2]);
        w.crossVectors(u, v).normalize().multiplyScalar(0.13 * (q / r.length));
        P.setXYZ(j * 2, a[0] + w.x, a[1] + w.y, a[2] + w.z); P.setXYZ(j * 2 + 1, a[0] - w.x, a[1] - w.y, a[2] - w.z);
        A.setX(j * 2, (q / r.length) * morre); A.setX(j * 2 + 1, (q / r.length) * morre);
      }
      P.needsUpdate = A.needsUpdate = true;
    });
  }
}
