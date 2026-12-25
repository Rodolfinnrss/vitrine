// Cenário: chão, muralhas, portões, placas, torre com arqueiro e canhões. Tudo modelado por código.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ESP_PLACA, X_PLACAS, X_TORRE, Z_TORRE, Z_CANHAO, Z_BASE, FORMACAO, MAX_CANHOES, VIDA_BASE } from './sim.js';

const FUNDO = -78; // até onde o corredor vai
let s0 = 5;
const R = (a = 0, b = 1) => { s0 = (s0 * 16807) % 2147483647; return a + (s0 / 2147483647) * (b - a); };

function pinta(g, cor, varia = 0) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(cor), k = 1 + R(-varia, varia);
  for (let i = 0; i < n; i++) a.set([c.r * k, c.g * k, c.b * k], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const cx = (w, h, d, x, y, z, cor, v = 0.05, rot) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  return pinta(g.translate(x, y, z), cor, v);
};
// Viga de um ponto a outro.
function viga(a, b, l, cor, v = 0.08) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), n = d.length();
  const g = new THREE.BoxGeometry(l, n, l * 0.8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return pinta(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), cor, v);
}
// Contorno de tinta: a mesma peça, virada do avesso e inflada.
function contorno(g, larg, cor = 0x140a06) {
  g = g.clone(); g.deleteAttribute('normal'); g.deleteAttribute('color'); if (g.attributes.uv) g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-3); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { c: { value: new THREE.Color(cor) }, l: { value: larg } },
    vertexShader: 'uniform float l; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * l, 1.0); }',
    fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }',
  });
  return new THREE.Mesh(g, m);
}

function tela(w, h, f) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function escreve(g, txt, x, y, tam, cor = '#fff', borda = '#14131c', l = 0.2) {
  g.font = `${tam}px "Titan One"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = tam * l; g.strokeStyle = borda; g.strokeText(txt, x, y + tam * 0.05); g.fillStyle = cor; g.fillText(txt, x, y);
}
const guardados = new Map();
export function texto(txt, cor) {
  const k = txt + cor;
  if (!guardados.has(k)) guardados.set(k, tela(64 + txt.length * 72, 140, (g, w, h) => escreve(g, txt, w / 2, h / 2, 100, cor)));
  return guardados.get(k);
}

export class Mundo {
  constructor(cena) {
    this.cena = cena;
    cena.add(new THREE.HemisphereLight(0xe4ecff, 0x6b5f7c, 1.75));
    const sol = (this.sol = new THREE.DirectionalLight(0xfff3e0, 2.5));
    sol.position.set(16, 25, 12); sol.target.position.set(0, 0, 0); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.04;
    Object.assign(sol.shadow.camera, { left: -17, right: 17, top: 20, bottom: -20, near: 1, far: 70 });
    cena.add(sol, sol.target);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.chao(); this.muralhas(); this.fazPlacas(); this.fazTorre(); this.fazCanhoes(); this.fazBase();
    this.portoes = [];
  }
  malha(g, m = this.mat, recebe = true) { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = recebe; this.cena.add(o); return o; }

  chao() {
    const t = tela(1024, 1024, (g, w, h) => {
      g.fillStyle = '#9c98a9'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 16; y++) for (let x = -1; x < 9; x++) { // lajotas quase da mesma cor
        const l = R(-3, 3); g.fillStyle = `rgb(${161 + l},${157 + l},${171 + l})`;
        g.fillRect(x * 128 + (y % 2) * 64 + 1.5, y * 64 + 1.5, 125, 61);
      }
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '70,60,90'},${R(0.008, 0.02)})`; g.beginPath(); g.ellipse(R(0, w), R(0, h), R(40, 160), R(20, 60), R(0, 3), 0, 7); g.fill(); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 9.5, 1 / 9.5);
    // Pátio inteiro perto da câmera; ao fundo, só o corredor e a faixa das placas (à direita é vazio).
    const f = new THREE.Shape([[-9.4, -24], [9.9, -24], [9.9, 5], [5.5, 5], [5.5, -FUNDO], [-9.4, -FUNDO]].map(([x, y]) => new THREE.Vector2(x, y)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(f).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t }));
    m.receiveShadow = true; this.cena.add(m);
  }

  muralhas() {
    const p = [];
    // Muro com ameias: blocos altos e baixos alternados, levemente irregulares.
    const muro = (x, z0, z1, alt, esp, passo = 1.7) => {
      let i = 0;
      for (let z = z0; z > z1; z -= passo, i++) {
        const alto = i % 2 === 0, h = alt + (alto ? 0.5 : 0) + R(-0.06, 0.06), longe = z < -30;
        p.push(cx(esp + R(-0.04, 0.04), h, passo * 0.99, x + R(-0.03, 0.03), h / 2, z - passo / 2, '#7b7f8c', 0.07));
        p.push(cx(esp + 0.14, 0.16, passo * (alto ? 0.96 : 1.0), x, h + 0.04, z - passo / 2, '#a9adb8', 0.05));
        if (!longe) for (let k = 0; k < 2; k++) { // pedras aparentes nos dois lados
          const y = R(0.3, alt - 0.3), l = x > 0 ? -1 : 1;
          p.push(cx(0.08, 0.3, R(0.5, 0.85), x + l * esp / 2, y, z - passo * R(0.25, 0.75), '#868a97', 0.09));
        }
      }
    };
    muro(-5.35, 2.4, FUNDO, 1.35, 0.5);
    muro(5.35, 2.4, FUNDO, 1.35, 0.5);
    muro(-9.1, 20, FUNDO, 1.6, 0.7);
    muro(9.6, 20, -5.2, 1.6, 0.7);
    // pontas dos muros internos
    for (const x of [-5.35, 5.35]) for (let k = 0; k < 4; k++) p.push(cx(0.62, 0.42, 0.5, x, 0.22 + k * 0.43, 2.55, k % 2 ? '#8b8f9c' : '#767a87', 0.06));
    // muro atrás da torre
    for (let i = 0; i < 3; i++) {
      const h = 2.3 + (i % 2) * 0.35;
      p.push(cx(1.4, h, 0.7, 6.2 + i * 1.4, h / 2, -5.2, '#6f7381', 0.06), cx(1.46, 0.16, 0.84, 6.2 + i * 1.4, h + 0.05, -5.2, '#a9adb8', 0.05));
      for (let k = 0; k < 4; k++) p.push(cx(1.36, 0.05, 0.05, 6.2 + i * 1.4, 0.5 * (k + 1), -4.84, '#565a68'));
    }
    this.malha(mergeGeometries(p));
  }

  // Portões: um painel por portão da fase.
  montaPortoes(lista) {
    for (const p of this.portoes) this.cena.remove(p.g);
    this.portoes = lista.map((c, i) => {
      const g = new THREE.Group(), H = 1.95, L = c.larg - 0.5, bom = c.mult >= 20;
      const cores = bom ? ['#8a12f0', '#a02cff', '#ff8df7'] : ['#d9630a', '#ff8a1f', '#ffd9a0'];
      const map = tela(1024, Math.round((1024 * H) / L), (k, w, h) => {
        k.fillStyle = cores[0]; k.fillRect(0, 0, w, h);
        const m = k.createLinearGradient(0, 0, 0, h); m.addColorStop(0, cores[1]); m.addColorStop(0.5, cores[0]); m.addColorStop(1, cores[1]); k.fillStyle = m; k.fillRect(0, 0, w, h);
        for (const [x0, x1] of [[0, w * 0.09], [w, w * 0.91]]) { const e = k.createLinearGradient(x0, 0, x1, 0); e.addColorStop(0, cores[2]); e.addColorStop(1, 'rgba(255,140,250,0)'); k.fillStyle = e; k.fillRect(0, 0, w, h); }
        k.fillStyle = cores[2]; k.globalAlpha = 0.7; k.fillRect(0, 0, w, h * 0.045); k.fillRect(0, h * 0.955, w, h * 0.045); k.globalAlpha = 1;
      });
      const inclina = new THREE.Group(); inclina.rotation.x = -0.3; inclina.position.z = 0.25;
      const painel = new THREE.Mesh(new THREE.PlaneGeometry(L, H), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.94, side: THREE.DoubleSide }));
      painel.position.y = H / 2 + 0.05;
      const tx = texto('x' + c.mult, '#ffffff'), letra = new THREE.Mesh(new THREE.PlaneGeometry((1.9 * tx.image.width) / tx.image.height, 1.9), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }));
      letra.position.set(0, H / 2 + 0.05, 0.04); letra.renderOrder = 6;
      const brilho = new THREE.Mesh(new THREE.PlaneGeometry(L, H), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      brilho.position.set(0, H / 2 + 0.05, 0.02); brilho.renderOrder = 5;
      const postes = new THREE.Mesh(mergeGeometries([-1, 1].flatMap((l) => [cx(0.26, H + 0.2, 0.26, l * (L / 2 + 0.12), H / 2, 0, '#8a4a22'), cx(0.36, 0.2, 0.36, l * (L / 2 + 0.12), H + 0.12, 0, '#c9c4cc'), cx(0.36, 0.2, 0.36, l * (L / 2 + 0.12), 0.08, 0, '#c9c4cc')])), this.mat);
      postes.castShadow = true;
      inclina.add(painel, brilho, letra, postes); g.add(inclina);
      g.position.z = -0.45 * i; // ao se cruzarem, o primeiro da lista fica na frente: é ele que vale this.cena.add(g);
      return { g, brilho, letra };
    });
  }

  fazPlacas() {
    const n = (this.nPlacas = 34), H = 1.7, L = 2.5;
    const map = tela(512, 348, (g, w, h) => {
      const m = g.createLinearGradient(0, 0, 0, h); m.addColorStop(0, '#2aa2ff'); m.addColorStop(1, '#0a78ea'); g.fillStyle = m; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#6fd0ff'; g.lineWidth = 14; g.strokeRect(5, 5, w - 10, h - 10);
      escreve(g, '+1', w / 2, h / 2, 220);
    });
    const painel = new THREE.PlaneGeometry(L, H).translate(0, H / 2 + 0.06, 0).rotateX(-0.3);
    this.pPainel = new THREE.InstancedMesh(painel, new THREE.MeshBasicMaterial({ map }), n);
    const postes = mergeGeometries([-1, 1].flatMap((l) => [cx(0.2, H + 0.15, 0.2, l * (L / 2 + 0.08), H / 2, 0, '#8a4a22'), cx(0.3, 0.16, 0.3, l * (L / 2 + 0.08), H + 0.1, 0, '#8d8994'), cx(0.3, 0.16, 0.3, l * (L / 2 + 0.08), 0.08, 0, '#8d8994')])).rotateX(-0.3);
    this.pPoste = new THREE.InstancedMesh(postes, this.mat, n); this.pPoste.castShadow = true;
    this.pPainel.frustumCulled = this.pPoste.frustumCulled = false;
    this.cena.add(this.pPainel, this.pPoste);
    this.fantasma = new THREE.Mesh(painel.clone(), new THREE.MeshBasicMaterial({ color: 0xbdf0ff, transparent: true, opacity: 0, depthWrite: false }));
    this.fantasma.renderOrder = 7; this.cena.add(this.fantasma); this.fantT = 1;
  }

  fazTorre() {
    const M = '#c65f22', M2 = '#e07a33', E = '#8f3f14', H = 4.4, b = 1.55, t = 1.2;
    const p = [];
    const canto = (sx, sz) => [[sx * b, 0, sz * b], [sx * t, H, sz * t]];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [a, c] = canto(sx, sz); p.push(viga(a, c, 0.42, M)); }
    const em = (sx, sz, k) => [sx * (b + (t - b) * k), H * k, sz * (b + (t - b) * k)];
    for (const [a, c] of [[[-1, 1], [1, 1]], [[-1, -1], [1, -1]], [[-1, -1], [-1, 1]], [[1, -1], [1, 1]]]) {
      p.push(viga(em(...a, 0.36), em(...c, 0.36), 0.3, M2), viga(em(...a, 0.42), em(...c, 0.9), 0.26, M), viga(em(...a, 0.9), em(...c, 0.42), 0.24, E));
    }
    for (let i = 0; i < 6; i++) p.push(cx(0.56, 0.2, 3.5 + R(-0.1, 0.1), -1.45 + i * 0.58, H + 0.1, 0, i % 2 ? M2 : M, 0.08));
    for (let i = 0; i < 6; i++) p.push(cx(0.54, 0.55 + R(-0.08, 0.08), 0.14, -1.45 + i * 0.58, H - 0.14, 1.72, i % 2 ? M : M2, 0.08));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(cx(0.3, 0.9, 0.3, sx * 1.55, H + 0.6, sz * 1.55, M));
    for (const s of [-1, 1]) p.push(cx(3.3, 0.18, 0.18, 0, H + 0.85, s * 1.55, M2), cx(0.18, 0.18, 3.3, s * 1.55, H + 0.85, 0, M2));
    const torre = mergeGeometries(p);

    // Arqueiro de capuz (virado para -z; o grupo gira para mirar)
    const A = '#2f8df0', A2 = '#7fd0ff', D = '#2a2440', C = '#7a3f22';
    const y = H + 0.2, g = (geo, cor) => pinta(geo, cor);
    const corpo = mergeGeometries([
      g(new THREE.CylinderGeometry(0.42, 0.85, 1.15, 9).translate(0, y + 0.58, 0), D),
      g(new THREE.BoxGeometry(0.55, 1.05, 0.12).rotateX(-0.36).translate(0, y + 0.56, 0.68), A),
      g(new THREE.CylinderGeometry(0.46, 0.46, 0.2, 9).translate(0, y + 1.12, 0), C),
      g(new THREE.CylinderGeometry(0.5, 0.42, 0.75, 9).translate(0, y + 1.5, 0), A),
      g(new THREE.BoxGeometry(0.4, 0.75, 0.25).rotateZ(0.3).translate(0.1, y + 1.5, 0.48), C),
      g(new THREE.SphereGeometry(0.3, 12, 9).scale(1, 0.75, 1).translate(-0.55, y + 1.78, 0), A2),
      g(new THREE.SphereGeometry(0.3, 12, 9).scale(1, 0.75, 1).translate(0.55, y + 1.78, 0), A2),
      g(new THREE.SphereGeometry(0.44, 16, 12).scale(1, 1.08, 1.05).translate(0, y + 2.26, 0), A),
      g(new THREE.SphereGeometry(0.47, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 1.08, 1.05).translate(0, y + 2.27, 0), A2),
      g(new THREE.TorusGeometry(0.455, 0.045, 5, 18).rotateX(Math.PI / 2).translate(0, y + 2.38, 0), '#e6eefc'),
      g(new THREE.ConeGeometry(0.22, 0.6, 8).rotateX(1.3).translate(0, y + 2.3, 0.5), A),
      g(new THREE.SphereGeometry(0.33, 9, 6).translate(0, y + 2.22, -0.2), '#1a1430'),
      g(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 6).rotateX(Math.PI / 2).translate(-0.5, y + 1.72, -0.55), A),
      g(new THREE.SphereGeometry(0.17, 7, 5).translate(-0.5, y + 1.72, -1.05), C),
      g(new THREE.CylinderGeometry(0.13, 0.15, 0.7, 6).rotateZ(1.2).translate(0.62, y + 1.72, -0.12), A),
    ]);
    const arco = mergeGeometries([
      g(new THREE.TorusGeometry(0.95, 0.065, 5, 18, 2.4).rotateZ(-1.2).rotateY(Math.PI / 2).translate(-0.5, y + 1.72, -0.25), '#e9e4da'),
      g(new THREE.CylinderGeometry(0.02, 0.02, 1.75, 4).translate(-0.5, y + 1.72, -0.55), '#ffffff'),
      g(new THREE.CylinderGeometry(0.045, 0.045, 1.6, 5).rotateX(Math.PI / 2).translate(-0.5, y + 1.74, -1.0), '#c98a55'),
      g(new THREE.ConeGeometry(0.17, 0.42, 4).rotateX(-Math.PI / 2).translate(-0.5, y + 1.74, -1.9), '#f4f7ff'),
    ]);

    this.uT = { uEnche: { value: -1 }, uLuz: { value: 0 } };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), liso = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x5f7fa8 });
    // Abaixo de uEnche a torre está pronta; acima ainda é um esboço branco.
    mat.onBeforeCompile = liso.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uT);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlt = (modelMatrix * vec4(position, 1.0)).y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt; uniform float uEnche, uLuz;')
        .replace('#include <opaque_fragment>', `float lum = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.33)) / max(0.05, dot(diffuseColor.rgb, vec3(0.33)));
          outgoingLight = mix(outgoingLight, vec3(0.86, 0.87, 0.9) * (0.45 + 0.4 * lum), smoothstep(uEnche - 0.03, uEnche + 0.03, vAlt));
          outgoingLight += vec3(0.25, 0.85, 1.4) * uLuz * exp(-abs(vAlt - uEnche) * 3.0);
          #include <opaque_fragment>`);
    };
    const grupo = (this.torre = new THREE.Group()); grupo.position.set(X_TORRE, 0, Z_TORRE);
    const m1 = new THREE.Mesh(torre, mat); m1.castShadow = m1.receiveShadow = true;
    grupo.add(m1, contorno(torre, 0.045));
    this.arq = new THREE.Group();
    const m2 = new THREE.Mesh(corpo, liso); m2.castShadow = true;
    this.arco = new THREE.Group(); this.arco.add(new THREE.Mesh(arco, mat), contorno(arco, 0.03));
    this.arq.add(m2, contorno(corpo, 0.035), this.arco); this.arq.rotation.y = 0.75; this.arq.scale.setScalar(1.08); this.arq.position.y = -0.35;
    grupo.add(this.arq); this.cena.add(grupo);
    this.alturaTorre = H + 3.6; this.luzTorre = 0; this.enche = 0;

    // Flecha em voo
    const f = mergeGeometries([
      g(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5).rotateX(-Math.PI / 2), '#fff3c4'),
      g(new THREE.ConeGeometry(0.2, 0.5, 4).rotateX(Math.PI / 2).translate(0, 0, 0.85), '#ffffff'),
      g(new THREE.BoxGeometry(0.34, 0.03, 0.3).translate(0, 0, -0.6), '#ffffff'),
    ]);
    this.flechas = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(f, new THREE.MeshBasicMaterial({ vertexColors: true })); m.visible = false; this.cena.add(m); return m; });
  }

  fazCanhoes() {
    const A = '#1f7bff', A2 = '#5fb2ff', D = '#0e3a9c', P = '#14151d', OURO = '#f2b32c';
    const p = [];
    // Cano: perfil girado, inclinado para a frente
    const perfil = [[0, 0], [0.28, 0.03], [0.46, 0.16], [0.52, 0.38], [0.49, 0.62], [0.41, 0.84], [0.37, 1.1], [0.36, 1.35], [0.45, 1.41], [0.47, 1.54], [0.43, 1.67], [0.31, 1.69], [0.27, 1.62]].map(([x, y]) => new THREE.Vector2(x, y));
    const inclina = (g) => g.rotateX(-0.62).translate(0, 0.42, 0.22);
    p.push(pinta(inclina(new THREE.LatheGeometry(perfil, 18)), A));
    p.push(pinta(inclina(new THREE.CylinderGeometry(0.29, 0.29, 0.02, 14).translate(0, 1.6, 0)), '#071640'));
    p.push(pinta(inclina(new THREE.TorusGeometry(0.49, 0.045, 6, 18).rotateX(Math.PI / 2).translate(0, 0.62, 0)), D));
    p.push(pinta(inclina(new THREE.TorusGeometry(0.385, 0.035, 6, 18).rotateX(Math.PI / 2).translate(0, 1.08, 0)), D));
    p.push(pinta(inclina(new THREE.TorusGeometry(0.17, 0.045, 6, 16).translate(0, 0.34, 0.52)), OURO));
    p.push(pinta(inclina(new THREE.SphereGeometry(0.08, 8, 6).translate(0, 0.34, 0.53)), OURO));
    // Carroceria
    p.push(cx(1.02, 0.3, 0.8, 0, 0.4, 0, D), cx(0.9, 0.14, 0.7, 0, 0.6, 0, A2));
    for (const s of [-1, 1]) p.push(cx(0.12, 0.5, 0.6, s * 0.46, 0.72, 0.02, A), cx(0.16, 0.16, 0.16, s * 0.47, 0.88, 0, OURO));
    // Rodas: três na frente, três atrás, rolando de lado
    for (const z of [-0.46, 0.46]) for (const x of [-0.37, 0, 0.37]) {
      p.push(pinta(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 14).rotateX(Math.PI / 2).translate(x, 0.2, z), P));
      p.push(pinta(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 10).rotateX(Math.PI / 2).translate(x, 0.2, z), '#8f97ab'));
    }
    const g = mergeGeometries(p);
    this.cBrilho = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CANHOES), 1);
    g.setAttribute('brilho', this.cBrilho);
    const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x7f9fd0 });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float brilho; varying float vBr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBr = brilho;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBr;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0, 0.97, 0.9), vBr);\n#include <opaque_fragment>');
    };
    this.canhoes = new THREE.InstancedMesh(g, mat, MAX_CANHOES);
    this.canhoes.castShadow = true; this.canhoes.receiveShadow = true; this.canhoes.frustumCulled = false; this.cena.add(this.canhoes);
    this.cInfo = Array.from({ length: MAX_CANHOES }, () => ({ nasceu: -9, x: 0, z: 0 }));
  }

  fazBase() { // paliçada baixa com bandeirolas azuis
    const p = [];
    for (let i = 0; i < 44; i++) {
      const x = -8.6 + i * 0.41, h = 0.62 + R(-0.08, 0.1);
      p.push(pinta(new THREE.CylinderGeometry(0.13, 0.15, h, 6).translate(x, h / 2, R(-0.03, 0.03)), '#8a5630', 0.12), pinta(new THREE.ConeGeometry(0.13, 0.24, 6).translate(x, h + 0.12, 0), '#c08a55', 0.08));
    }
    p.push(cx(18.2, 0.12, 0.1, 0.25, 0.36, 0.17, '#5e3718'));
    for (let i = 0; i < 6; i++) p.push(cx(0.6, 0.42, 0.05, -7.4 + i * 3, 0.36, 0.26, '#1c78f0'));
    this.barreira = this.malha(mergeGeometries(p)); this.barreira.position.z = Z_BASE + 0.6;
    this.tremeBase = 0;
  }

  // Atualiza tudo que se mexe a partir do estado da simulação.
  quadro(s, t, dt, tiroT) {
    const o = this.o || (this.o = new THREE.Object3D());
    s.portoes.forEach((p, i) => {
      const v = this.portoes[i]; if (!v) return;
      v.g.position.x = p.x; v.brilho.material.opacity = p.brilho * 0.62;
      const k = 1 + p.brilho * 0.1; v.letra.scale.set(k, k, 1);
    });

    let n = 0;
    for (const p of s.placas) {
      if (n >= this.nPlacas || p.z < FUNDO) break;
      o.position.set(X_PLACAS, 0, p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix();
      this.pPainel.setMatrixAt(n, o.matrix); this.pPoste.setMatrixAt(n, o.matrix); n++;
    }
    this.pPainel.count = this.pPoste.count = n;
    this.pPainel.instanceMatrix.needsUpdate = this.pPoste.instanceMatrix.needsUpdate = true;
    this.fantT += dt * 3.2;
    const f = Math.min(1, this.fantT); this.fantasma.visible = f < 1;
    this.fantasma.material.opacity = 0.9 * (1 - f); this.fantasma.scale.set(1 + f * 0.35, 1 + f * 0.5, 1);

    // canhões
    for (let i = 0; i < s.canhoes; i++) {
      const c = this.cInfo[i], q = FORMACAO[i], idade = t - c.nasceu, k = Math.min(1, dt * 12);
      c.x += (q.x - c.x) * k; c.z += (q.z - c.z) * k;
      const pop = idade < 0.35 ? 1 + Math.sin((idade / 0.35) * Math.PI) * 0.35 : 1, rec = Math.max(0, 1 - tiroT * 7), y = pop * (1 - rec * 0.16);
      o.position.set(s.x + c.x, 0, Z_CANHAO + c.z + rec * 0.14); o.rotation.set(0, Math.max(-0.16, Math.min(0.16, -s.vx * 0.012)), 0); o.scale.set(pop * (1 + rec * 0.1), y, pop * (1 + rec * 0.1)).multiplyScalar(1.08); o.updateMatrix();
      this.canhoes.setMatrixAt(i, o.matrix); this.cBrilho.setX(i, Math.max(0, Math.min(1, 1.25 - idade * 2.6)));
    }
    this.canhoes.count = s.canhoes; this.canhoes.instanceMatrix.needsUpdate = true; this.cBrilho.needsUpdate = true;

    // torre: enche de baixo para cima na primeira construção; depois só a base brilha
    const tr = s.torre, alvo = tr.nivel ? 99 : (tr.pago / s.custoTorre) * this.alturaTorre - 0.05;
    this.enche += (Math.min(alvo, this.alturaTorre + 1) - this.enche) * Math.min(1, dt * 8);
    this.luzTorre = Math.max(0, this.luzTorre - dt * 2.2);
    this.uT.uEnche.value = tr.nivel ? Math.max(this.enche, 0) : tr.pago ? this.enche : -1;
    this.uT.uLuz.value = this.luzTorre;
    if (tr.nivel) {
      const alvoG = 0.75 + Math.sin(t * 0.7) * 0.08; this.arq.rotation.y += (alvoG - this.arq.rotation.y) * dt * 3;
      this.arco.position.z = Math.max(0, 0.25 - tr.recarga * 0.3);
    } else this.arq.rotation.y = 0.75;

    this.flechas.forEach((m, i) => {
      const a = s.flechas[i]; m.visible = !!a && a.t > 0.01 && a.t < 1.0 && a.rastro.length > 1;
      if (!m.visible) return;
      const q = a.rastro[a.rastro.length - 2]; m.position.set(...a.pos);
      m.lookAt(2 * a.pos[0] - q[0], 2 * a.pos[1] - q[1], 2 * a.pos[2] - q[2]);
    });

    this.tremeBase = Math.max(0, this.tremeBase - dt * 5);
    this.barreira.position.y = -(1 - Math.max(0, s.base) / VIDA_BASE) * 0.55; this.barreira.rotation.x = Math.sin(t * 60) * 0.08 * this.tremeBase;
  }
}
