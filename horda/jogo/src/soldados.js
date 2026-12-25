// Desenha multidões: uma malha de poucos triângulos repetida por instância, animada na placa de vídeo.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Cada peça recebe (índice da cor, membro). Membros: 1 e 2 pernas, 3 e 4 braços.
function peca(g, cor, membro = 0) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a[i * 2] = cor; a[i * 2 + 1] = membro; }
  g.setAttribute('peca', new THREE.BufferAttribute(a, 2));
  return g;
}
const caixa = (w, h, d, x, y, z, rx = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z);

// Olham para -z (azuis). Os vermelhos giram 180 graus.
export function geoAzul() {
  return mergeGeometries([
    peca(caixa(0.13, 0.34, 0.14, -0.09, 0.17, 0), 1, 1),
    peca(caixa(0.13, 0.34, 0.14, 0.09, 0.17, 0), 1, 2),
    peca(new THREE.CylinderGeometry(0.13, 0.23, 0.44, 7, 1, true).translate(0, 0.52, 0), 0),
    peca(new THREE.CylinderGeometry(0.215, 0.215, 0.05, 7, 1, true).translate(0, 0.42, 0), 1),
    peca(new THREE.SphereGeometry(0.17, 8, 6).scale(1, 1.12, 1.05).translate(0, 0.86, 0), 0),
    peca(new THREE.ConeGeometry(0.09, 0.16, 5).rotateX(0.9).translate(0, 0.96, 0.13), 0),
    peca(new THREE.SphereGeometry(0.115, 6, 4).translate(0, 0.84, -0.09), 3),
    peca(caixa(0.09, 0.3, 0.1, -0.21, 0.58, -0.02, 0.3, -0.25), 0, 3),
    peca(caixa(0.09, 0.3, 0.1, 0.21, 0.58, -0.04, 0.9, 0.2), 0, 4),
    peca(caixa(0.035, 0.07, 0.5, 0.25, 0.52, -0.36, 0.25), 2, 4),
    peca(caixa(0.13, 0.04, 0.04, 0.25, 0.47, -0.14), 1, 4),
  ]);
}
export function geoVermelho() {
  return mergeGeometries([
    peca(caixa(0.13, 0.32, 0.14, -0.1, 0.16, 0), 1, 1),
    peca(caixa(0.13, 0.32, 0.14, 0.1, 0.16, 0), 1, 2),
    peca(new THREE.CylinderGeometry(0.2, 0.19, 0.42, 7, 1, true).translate(0, 0.51, 0), 0),
    peca(new THREE.SphereGeometry(0.2, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1.15, 0.8, 1).translate(0, 0.66, 0), 0),
    peca(new THREE.SphereGeometry(0.165, 8, 6).scale(1, 1.05, 1.05).translate(0, 0.87, 0), 0),
    peca(caixa(0.2, 0.05, 0.05, 0, 0.86, -0.15), 1),
    peca(new THREE.ConeGeometry(0.045, 0.2, 4).rotateZ(0.7).translate(-0.17, 1.0, 0), 3),
    peca(new THREE.ConeGeometry(0.045, 0.2, 4).rotateZ(-0.7).translate(0.17, 1.0, 0), 3),
    peca(caixa(0.1, 0.3, 0.1, 0.24, 0.55, -0.04, 0.9, 0.2), 0, 4),
    peca(caixa(0.05, 0.05, 0.5, 0.26, 0.5, -0.3, 0.35), 1, 4),
    peca(caixa(0.05, 0.16, 0.16, 0.26, 0.6, -0.53, 0.35), 2, 4),
    peca(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 7).rotateX(Math.PI / 2).translate(-0.2, 0.52, -0.16), 1, 3),
    peca(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 5).rotateX(Math.PI / 2).translate(-0.2, 0.52, -0.185), 2, 3),
  ]);
}
// Versão simples para quem está longe.
export function geoLonge() {
  return mergeGeometries([
    peca(new THREE.CylinderGeometry(0.2, 0.15, 0.55, 5, 1, true).translate(0, 0.45, 0), 0),
    peca(new THREE.CylinderGeometry(0.02, 0.24, 0.16, 5, 1, true).translate(0, 0.74, 0), 0),
    peca(new THREE.IcosahedronGeometry(0.17, 0).translate(0, 0.88, 0), 0),
  ]);
}

const VS = /* glsl */ `
attribute vec4 iA; // x, y, z, giro
attribute vec4 iB; // fase, brilho, escala, tombo
attribute vec2 peca;
uniform float uT; uniform float uPasso; uniform vec3 uPal[4]; uniform vec3 uFlash;
varying vec3 vCor;
void main() {
  vec3 p = position, n = normal;
  float ph = uT * uPasso + iB.x, s = sin(ph) * min(1.0, uPasso);
  if (peca.y > 0.5) {
    float lado = (peca.y < 1.5 || peca.y > 3.5) ? 1.0 : -1.0;
    float eixo = peca.y < 2.5 ? 0.36 : 0.68;
    float a = s * lado * (peca.y < 2.5 ? 0.85 : 0.55), c = cos(a), k = sin(a);
    p.y -= eixo;
    p.yz = vec2(p.y * c - p.z * k, p.y * k + p.z * c);
    n.yz = vec2(n.y * c - n.z * k, n.y * k + n.z * c);
    p.y += eixo;
  }
  p.y += abs(cos(ph)) * 0.055 * min(1.0, uPasso);
  float ct = cos(iB.w), st = sin(iB.w);
  p.y -= 0.5; p.yz = vec2(p.y * ct - p.z * st, p.y * st + p.z * ct); p.y += 0.5;
  n.yz = vec2(n.y * ct - n.z * st, n.y * st + n.z * ct);
  float cy = cos(iA.w), sy = sin(iA.w);
  p.xz = vec2(p.x * cy + p.z * sy, -p.x * sy + p.z * cy);
  n.xz = vec2(n.x * cy + n.z * sy, -n.x * sy + n.z * cy);
  float alt = position.y;
  p = p * iB.z + iA.xyz;
  vec3 L = normalize(vec3(0.55, 0.85, 0.42)), V = normalize(cameraPosition - p);
  float d = dot(n, L), e = pow(max(dot(n, normalize(L + V)), 0.0), 22.0);
  vec3 base = uPal[int(peca.x + 0.5)];
  vec3 cor = base * (0.42 + 0.72 * max(d, 0.0) + 0.16 * n.y) * mix(0.45, 1.06, smoothstep(0.05, 0.8, alt));
  cor += e * (peca.x > 0.5 && peca.x < 1.5 ? 0.1 : 0.26);
  cor *= 0.93 + 0.14 * fract(iB.x * 3.7);
  cor = iB.y >= 0.0 ? mix(cor, uFlash * (0.8 + 0.3 * max(d, 0.0)), iB.y) : mix(cor, vec3(0.10, 0.09, 0.10) * (0.7 + 0.7 * max(d, 0.0)), -iB.y);
  vCor = cor;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FS = /* glsl */ `varying vec3 vCor; void main() { gl_FragColor = vec4(vCor, 1.0); }`;

const cor = (h) => { const c = new THREE.Color(); c.setStyle(h, THREE.LinearSRGBColorSpace); return c; };
export const PALETA = {
  azul: ['#1767ea', '#10204f', '#e8f1ff', '#0d1c4a'].map(cor),
  vermelho: ['#dc1a24', '#3f060c', '#9c5a5c', '#8e1018'].map(cor),
};

export class Tropa {
  constructor(geo, paleta, max, { passo = 11, flash = '#c9f2ff' } = {}) {
    this.max = max; this.n = 0;
    this.d = new Float32Array(max * 8);
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    geo = mergeVertices(geo); g.setIndex(geo.index); // com índice, o iPhone calcula cada vértice uma vez só
    for (const k of ['position', 'normal', 'peca']) g.setAttribute(k, geo.attributes[k]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, 8, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    this.u = { uT: { value: 0 }, uPasso: { value: passo }, uPal: { value: paleta }, uFlash: { value: cor(flash) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u }));
    this.mesh.frustumCulled = false;
  }
  zera() { this.n = 0; }
  poe(x, y, z, giro, fase, brilho, escala, tombo) {
    if (this.n >= this.max) return;
    const d = this.d; let i = this.n++ * 8;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = giro; d[i++] = fase; d[i++] = brilho; d[i++] = escala; d[i] = tombo;
  }
  envia(t) {
    this.u.uT.value = t;
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 8); this.buf.needsUpdate = true;
  }
}
