/* Medida Certa: desenhos técnicos representativos (SVG), com cotas que mostram as medidas digitadas. */
(() => {
'use strict';
let uid = 0, HI = null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n1 = v => +v.toFixed(1);
const P = (x, y) => `${n1(x)},${n1(y)}`;
const head = (x, y, a) => { const l = 8, w = 3.2, c = Math.cos(a), s = Math.sin(a); return `<path class="ah" d="M${P(x, y)}L${P(x - l * c + w * s, y - l * s - w * c)}L${P(x - l * c - w * s, y - l * s + w * c)}Z"/>`; };
const grp = (k, s) => `<g class="dim${HI ? (HI === k ? ' on' : ' off') : ''}">${s}</g>`;
const two = e => (Array.isArray(e) ? e : [e, e]);
const dimH = (k, x1, x2, y, t, ey, tx) => {
  let s = '';
  if (ey != null) { const [a, b] = two(ey); s += `<path class="ext" d="M${x1},${a}V${y + (y > a ? 5 : -5)}M${x2},${b}V${y + (y > b ? 5 : -5)}"/>`; }
  s += `<path class="ln" d="M${x1},${y}H${x2}"/>${head(x1, y, Math.PI)}${head(x2, y, 0)}`;
  s += `<text x="${tx ?? (x1 + x2) / 2}" y="${y - 7}" text-anchor="middle">${esc(t)}</text>`;
  return grp(k, s);
};
const dimV = (k, x, y1, y2, t, ex, side = 'l') => {
  let s = '';
  if (ex != null) { const [a, b] = two(ex); s += `<path class="ext" d="M${a},${y1}H${x + (x > a ? 5 : -5)}M${b},${y2}H${x + (x > b ? 5 : -5)}"/>`; }
  s += `<path class="ln" d="M${x},${y1}V${y2}"/>${head(x, y1, -Math.PI / 2)}${head(x, y2, Math.PI / 2)}`;
  const tx = side === 'l' ? x - 7 : x + 17, ty = (y1 + y2) / 2;
  s += `<text x="${tx}" y="${ty}" text-anchor="middle" transform="rotate(-90 ${tx} ${ty})">${esc(t)}</text>`;
  return grp(k, s);
};
const circle = (cx, cy, r) => `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
const ring = (cx, cy, R, r, f) => `<path class="pt" fill-rule="evenodd" fill="${f}" d="${circle(cx, cy, R)}${r ? circle(cx, cy, r) : ''}"/>`;
const hole = (cx, cy, r) => `<circle class="pt hole" cx="${cx}" cy="${cy}" r="${r}"/>`;
const hl = (cx, cy, r) => `<path class="hl" d="M${P(cx + r * Math.cos(3.6), cy + r * Math.sin(3.6))}A${r},${r} 0 0,1 ${P(cx + r * Math.cos(4.9), cy + r * Math.sin(4.9))}"/>`;
const cl = d => `<path class="cl" d="${d}"/>`;
const mirror = (g, cy, s) => `${s}<g transform="matrix(1,0,0,-1,0,${2 * cy})">${s}</g>`;
const hex = (cx, cy, r) => `<path class="pt" fill="var(--m2)" d="M${[0, 1, 2, 3, 4, 5].map(i => P(cx + r * Math.cos(i * Math.PI / 3), cy + r * Math.sin(i * Math.PI / 3))).join('L')}Z"/>`;

/* ---------- rolamentos ---------- */
const RAD = { needle: [80, 70, 56, 30], thrust: [80, 62, 44, 30], insert: [80, 64, 46, 24] };
const bearing = t => (L, g) => {
  const cx = 92, cy = 108, [Ro, Ri, ro, rb] = RAD[t] || [80, 62, 44, 30];
  const balls = t === 'ball' || t === 'ball2' || t === 'insert';
  let s = `<circle class="sh" cx="${cx + 6}" cy="${cy + 8}" r="${Ro}"/>`;
  if (t === 'thrust') s += ring(cx, cy, Ro, rb, g.m) + `<circle class="ol" cx="${cx}" cy="${cy}" r="${(Ro + rb) / 2}"/><circle class="ol" cx="${cx}" cy="${cy}" r="${ro}"/>`;
  else {
    s += ring(cx, cy, Ro, Ri, g.m) + ring(cx, cy, ro, rb, g.m);
    const rm = (Ri + ro) / 2, n = t === 'needle' ? 28 : balls ? 10 : 15, re = t === 'needle' ? 4.6 : (Ri - ro) / 2 - 1.2;
    s += `<circle class="cage" cx="${cx}" cy="${cy}" r="${rm}"/>`;
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; s += `<circle class="pt" cx="${n1(cx + rm * Math.cos(a))}" cy="${n1(cy + rm * Math.sin(a))}" r="${re}" fill="${balls ? g.l : g.d}"/>`; }
  }
  s += hl(cx, cy, Ro - 3) + hl(cx, cy, ro - 3) + hole(cx, cy, rb);
  s += cl(`M${cx - Ro - 8},${cy}H${cx + Ro + 8}M${cx},${cy - Ro - 8}V${cy + Ro + 8}M196,${cy}H300`);
  const yo = cy - Ro, yi = cy - Ri, yI = cy - ro, yb = cy - rb;
  let x0 = 214, x1 = 274, xD = 274, h = '';
  const groove = `H250.3A11,11 0 0,0 237.7,${yi}`;
  if (t === 'ball' || t === 'insert') {
    if (t === 'insert') { x0 = 200; x1 = 288; xD = 264; }
    const a = t === 'insert' ? 224 : 214, b = t === 'insert' ? 264 : 274;
    h += `<circle class="pt" cx="244" cy="${(yi + yI) / 2}" r="${(yI - yi) / 2 + 1}" fill="${g.l}"/>`;
    h += `<path class="pt" fill="${g.m}" d="M${a},${yo}${t === 'insert' ? `Q244,${yo - 7} ${b},${yo}` : `H${b}`}V${yi}${groove}H${a}Z"/>`;
    h += `<path class="pt" fill="${g.m}" d="M${x0},${yb}H${x1}V${yI}H250.3A11,11 0 0,1 237.7,${yI}H${x0}Z"/>`;
    if (t === 'insert') h += `<rect class="pt" fill="${g.d}" x="275" y="${yI}" width="8" height="${yb - yI}"/>`;
  } else if (t === 'ball2' || t === 'sphere') {
    h += t === 'ball2'
      ? `<circle class="pt" cx="232" cy="${yi + 9}" r="8.5" fill="${g.l}"/><circle class="pt" cx="256" cy="${yi + 9}" r="8.5" fill="${g.l}"/>`
      : `<ellipse class="pt" cx="231" cy="${yi + 9}" rx="10" ry="8" transform="rotate(-14 231 ${yi + 9})" fill="${g.d}"/><ellipse class="pt" cx="257" cy="${yi + 9}" rx="10" ry="8" transform="rotate(14 257 ${yi + 9})" fill="${g.d}"/>`;
    h += `<path class="pt" fill="${g.m}" d="M214,${yo}H274V${yi + 2}Q244,${yi - 10} 214,${yi + 2}Z"/>`;
    h += `<path class="pt" fill="${g.m}" d="M214,${yb}H274V${yI}H${t === 'sphere' ? '248V' + (yI - 5) + 'H240V' + yI : '246V' + (yI - 3) + 'H242V' + yI}H214Z"/>`;
  } else if (t === 'roller') {
    h += `<rect class="pt" fill="${g.d}" x="226" y="${yi}" width="36" height="${yI - yi}" rx="2"/>`;
    h += `<path class="pt" fill="${g.m}" d="M214,${yo}H274V${yi + 6}H264V${yi}H224V${yi + 6}H214Z"/>`;
    h += `<rect class="pt" fill="${g.m}" x="214" y="${yI}" width="60" height="${yb - yI}"/>`;
  } else if (t === 'taper') {
    h += `<path class="pt" fill="${g.d}" d="M224,${yi + 5.5}L262,${yi + 0.4}L262,${yI - 5}L224,${yI + 4}Z"/>`;
    h += `<path class="pt" fill="${g.m}" d="M214,${yo}H274V${yi - 1.5}L214,${yi + 6.5}Z"/>`;
    h += `<path class="pt" fill="${g.m}" d="M214,${yb}H274V${yI - 6}L262,${yI - 5}L224,${yI + 4}L219,${yI + 4}V${yI - 2}H214Z"/>`;
  } else if (t === 'needle') {
    h += `<rect class="pt" fill="${g.d}" x="222" y="${yi}" width="44" height="${yI - yi}" rx="2"/>`;
    h += `<path class="pt" fill="${g.m}" d="M214,${yo}H274V${yi + 6}H268V${yi}H220V${yi + 6}H214Z"/>`;
    h += `<rect class="pt" fill="${g.m}" x="214" y="${yI}" width="60" height="${yb - yI}"/>`;
  } else if (t === 'thrust') {
    x0 = 218; x1 = 270; xD = 270;
    h += `<circle class="pt" cx="244" cy="${cy - 53}" r="11" fill="${g.l}"/>`;
    h += `<rect class="pt" fill="${g.m}" x="218" y="${yo + 4}" width="13" height="${yb - yo - 4}"/><rect class="pt" fill="${g.m}" x="257" y="${yo}" width="13" height="${yb - yo - 5}"/>`;
  }
  s += mirror(g, cy, h);
  s += dimH('d', cx - rb, cx + rb, cy, L.d);
  s += dimV('D', 314, yo, cy + Ro, L.D, xD, 'r');
  s += dimH('B', x0, x1, 206, L.B, cy + Ro);
  return s;
};

/* ---------- retentor ---------- */
const seal = (L, g) => {
  const cx = 92, cy = 108;
  let s = `<circle class="sh" cx="${cx + 6}" cy="${cy + 8}" r="80"/>`;
  s += ring(cx, cy, 80, 73, g.m) + ring(cx, cy, 73, 46, g.d) + `<circle class="spring" cx="${cx}" cy="${cy}" r="55"/>` + hl(cx, cy, 77) + hole(cx, cy, 46);
  s += cl(`M${cx - 88},${cy}H${cx + 88}M${cx},${cy - 88}V${cy + 88}M200,${cy}H296`);
  const h = `<path class="pt" fill="${g.d}" d="M229,35H272V44L262,52L256,62L246,62L236,55L229,57Z"/><path class="pt" fill="${g.m}" d="M222,28H272V35H229V60H222Z"/><circle class="spring" cx="257" cy="49" r="4.5"/>`;
  s += mirror(g, cy, h);
  s += dimH('d', cx - 46, cx + 46, cy, L.d);
  s += dimV('D', 300, 28, 188, L.D, 272, 'r');
  s += dimH('b', 222, 272, 206, L.b, 188);
  return s;
};

/* ---------- cruzeta ---------- */
const cross = (L, g) => {
  const cx = 172, cy = 104;
  let s = `<ellipse class="sh" cx="${cx + 8}" cy="206" rx="96" ry="7"/>`;
  s += `<rect class="pt" fill="${g.m}" x="${cx - 80}" y="${cy - 11}" width="160" height="22"/><rect class="pt" fill="${g.m}" x="${cx - 11}" y="${cy - 80}" width="22" height="160"/>`;
  s += `<rect class="pt" fill="${g.m}" x="${cx - 24}" y="${cy - 24}" width="48" height="48" rx="11"/>`;
  for (const [x, y, w, h, l] of [[cx - 90, cy - 24, 30, 48, `M${cx - 64},${cy - 22}V${cy + 22}`], [cx + 60, cy - 24, 30, 48, `M${cx + 64},${cy - 22}V${cy + 22}`], [cx - 24, cy - 90, 48, 30, `M${cx - 22},${cy - 64}H${cx + 22}`], [cx - 24, cy + 60, 48, 30, `M${cx - 22},${cy + 64}H${cx + 22}`]])
    s += `<rect class="pt" fill="${g.c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><path class="ol" d="${l}"/>`;
  s += hex(cx, cy, 8) + `<circle class="pt" fill="${g.m}" cx="${cx}" cy="${cy}" r="3.5"/>`;
  s += dimH('L', cx - 90, cx + 90, 62, L.L, cy - 24, 115);
  s += dimV('D', 290, cy - 24, cy + 24, L.D, cx + 90, 'r');
  return s;
};

/* ---------- trizeta ---------- */
const tripod = (L, g, v) => {
  const cx = 120, cy = 118, n = Math.min(40, Math.max(12, Math.round(v.n) || 22));
  let s = `<circle class="sh" cx="${cx + 6}" cy="${cy + 8}" r="46"/>`;
  for (const a of [-90, 30, 150])
    s += `<g transform="rotate(${a} ${cx} ${cy})"><rect class="pt" fill="${g.m}" x="${cx + 34}" y="${cy - 9}" width="38" height="18"/><rect class="pt" fill="${g.c}" x="${cx + 62}" y="${cy - 30}" width="24" height="60" rx="5"/><path class="ol" d="M${cx + 68},${cy - 28}V${cy + 28}M${cx + 80},${cy - 28}V${cy + 28}"/></g>`;
  s += ring(cx, cy, 40, 0, g.m) + hl(cx, cy, 37);
  let st = '';
  for (let i = 0; i < 2 * n; i++) { const r = i % 2 ? 15.5 : 19, a = i * Math.PI / n; st += (i ? 'L' : 'M') + P(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  s += `<path class="pt hole" d="${st}Z"/>`;
  s += `<rect class="pt" fill="${g.c}" x="262" y="68" width="30" height="100" rx="5"/><rect class="pt hole" x="262" y="96" width="30" height="44"/><rect class="pt" fill="${g.d}" x="265" y="89" width="24" height="7"/><rect class="pt" fill="${g.d}" x="265" y="140" width="24" height="7"/>`;
  s += cl(`M250,118H304`);
  s += dimH('E', cx - 19, cx + 19, cy, L.E);
  s += dimV('R', 314, 68, 168, L.R, 292, 'r');
  s += dimH('W', 262, 292, 194, L.W, 168);
  s += grp('n', `<path class="ext" d="M62,32L104,108"/><text x="14" y="26">${esc(L.n)}</text>`);
  return s;
};

/* ---------- mancais ---------- */
const insertC = (g, cx, cy, ro, ri, rb) => ring(cx, cy, ro, ri, g.m) + ring(cx, cy, ri, rb, g.c) + hl(cx, cy, ro - 3) + hole(cx, cy, rb) + cl(`M${cx - ro - 10},${cy}H${cx + ro + 10}M${cx},${cy - ro - 10}V${cy + ro + 10}`);
const pillow = sn => (L, g) => {
  const cy = 104;
  let s = `<ellipse class="sh" cx="186" cy="198" rx="150" ry="6"/>`;
  s += `<rect class="pt" fill="${g.m}" x="34" y="172" width="292" height="20" rx="3"/>`;
  s += sn ? `<path class="pt" fill="${g.m}" d="M86,172L100,${cy}H260L274,172Z"/><path class="pt" fill="${g.c}" d="M100,${cy}V78Q100,34 180,34Q260,34 260,78V${cy}Z"/><rect class="pt" fill="${g.d}" x="104" y="54" width="18" height="10"/><rect class="pt" fill="${g.d}" x="238" y="54" width="18" height="10"/>`
    : `<path class="pt" fill="${g.c}" d="M104,172L118,128A66,66 0 1,1 242,128L256,172Z"/>${hex(180, 34, 7)}`;
  s += `<rect class="pt" fill="${g.d}" x="58" y="160" width="24" height="12" rx="2"/><rect class="pt" fill="${g.d}" x="278" y="160" width="24" height="12" rx="2"/>`;
  s += insertC(g, 180, cy, 46, 30, 20);
  s += dimH('d', 160, 200, cy, L.d);
  s += dimV('H', 344, cy, 192, L.H, [226, 326], 'l');
  s += dimH('J', 70, 290, 210, L.J, 192);
  return s;
};
const ucf = (L, g) => {
  let s = `<rect class="sh" x="110" y="40" width="152" height="152" rx="14"/><rect class="pt" fill="${g.m}" x="104" y="32" width="152" height="152" rx="14"/>`;
  for (const [x, y] of [[130, 58], [230, 58], [130, 158], [230, 158]]) s += hole(x, y, 7);
  s += ring(180, 108, 50, 0, g.c) + insertC(g, 180, 108, 38, 26, 17);
  s += dimH('L', 104, 256, 20, L.L, 32);
  s += dimV('J', 284, 58, 158, L.J, 237, 'r');
  s += dimH('d', 163, 197, 108, L.d);
  return s;
};
const ucfl = (L, g) => {
  const d = 'M88,84L170,46.8A62,62 0 0,1 190,46.8L272,84A24,24 0 0,1 272,132L190,169.2A62,62 0 0,1 170,169.2L88,132A24,24 0 0,1 88,84Z';
  let s = `<path class="sh" transform="translate(6 8)" d="${d}"/><path class="pt" fill="${g.m}" d="${d}"/>${hole(88, 108, 8)}${hole(272, 108, 8)}`;
  s += ring(180, 108, 48, 0, g.c) + insertC(g, 180, 108, 38, 26, 17);
  s += dimH('L', 64, 296, 22, L.L, 108);
  s += dimH('J', 88, 272, 206, L.J, 116);
  s += dimH('d', 163, 197, 108, L.d);
  return s;
};

/* ---------- selo mecânico ---------- */
const mseal = (L, g) => {
  const cy = 118;
  let s = `<rect class="shaft" x="12" y="92" width="336" height="52"/>`;
  let zz = 'M86,82';
  for (let i = 1; i <= 10; i++) zz += `L${86 + i * 7.4},${i % 2 ? 74 : 90}`;
  const h = `<rect class="pt" fill="${g.m}" x="64" y="72" width="22" height="20"/><rect class="pt" fill="${g.d}" x="71" y="66" width="8" height="6"/><path class="coil" d="${zz}"/><rect class="pt" fill="${g.d}" x="160" y="74" width="18" height="18"/><rect class="pt" fill="${g.d}" x="178" y="77" width="14" height="15"/><rect class="pt" fill="${g.c}" x="192" y="60" width="26" height="30"/><circle class="pt" fill="${g.d}" cx="205" cy="62" r="5"/>`;
  s += mirror(g, cy, h);
  s += cl(`M6,${cy}H354`);
  s += dimV('d1', 38, 92, 144, L.d1, null, 'l');
  s += dimV('D', 244, 60, 176, L.D, 218, 'r');
  s += dimH('L', 64, 218, 204, L.L, [164, 176]);
  return s;
};

/* ---------- correias ---------- */
const loop = (L, g) => `<path class="pt" fill-rule="evenodd" fill="${g.d}" d="M246,70H294A50,50 0 0,1 294,170H246A50,50 0 0,1 246,70ZM246,82H294A38,38 0 0,1 294,158H246A38,38 0 0,1 246,82Z"/>`
  + grp('P', `<path class="ln tape" d="M246,61H294A59,59 0 0,1 294,179H246A59,59 0 0,1 246,61"/>${head(246, 61, 0)}<text x="270" y="52" text-anchor="middle">${esc(L.P)}</text>`);
const vbelt = (L, g) => {
  let s = `<path class="pt" fill="${g.d}" d="M38,60H148L120,128H66Z"/><path class="ol" d="M42,66H144"/>`;
  for (let i = 0; i < 9; i++) s += `<circle class="pt" fill="${g.l}" cx="${50 + i * 10.7}" cy="76" r="4"/>`;
  s += dimH('W', 38, 148, 40, L.W, 60) + dimV('H', 20, 60, 128, L.H, [38, 66], 'l');
  return s + loop(L, g);
};
const polyv = (L, g, v) => {
  const N = Math.min(12, Math.max(3, Math.round(v.N) || 6)), w = 110 / N;
  let s = `<rect class="pt" fill="${g.d}" x="38" y="60" width="110" height="20"/>`;
  for (let i = 0; i < N; i++) { const x = 38 + i * w; s += `<path class="pt" fill="${g.d}" d="M${n1(x)},80L${n1(x + w * 0.38)},104H${n1(x + w * 0.62)}L${n1(x + w)},80Z"/>`; }
  s += dimH('W', 38, 148, 40, L.W, 60) + grp('N', `<text x="93" y="128" text-anchor="middle">${esc(L.N)}</text>`);
  return s + loop(L, g);
};
const timing = (L, g) => {
  let s = `<rect class="pt" fill="${g.d}" x="18" y="52" width="324" height="14"/>`;
  for (let x = 30; x + 22 <= 342; x += 36) s += `<path class="pt" fill="${g.d}" d="M${x},66L${x + 4},82H${x + 18}L${x + 22},66Z"/>`;
  s += dimH('p', 77, 113, 104, L.p, 82) + grp('Z', `<text x="236" y="112" text-anchor="middle">${esc(L.Z)}</text>`);
  s += `<rect class="pt" fill="${g.d}" x="40" y="150" width="260" height="40"/>`;
  for (let x = 58; x < 300; x += 18) s += `<path class="ol soft" d="M${x},150V190"/>`;
  s += dimV('W', 322, 150, 190, L.W, 300, 'r');
  return s;
};

/* ---------- buchas ---------- */
const hsleeve = (L, g) => {
  const cy = 118;
  let ticks = '';
  for (let x = 216; x < 250; x += 5) ticks += `M${x},72V77`;
  const h = `<path class="pt" fill="${g.m}" d="M60,86V82L210,72H250V86Z"/><path class="ol soft" d="${ticks}"/><rect class="pt" fill="${g.c}" x="208" y="52" width="6" height="20"/><rect class="pt" fill="${g.m}" x="214" y="46" width="36" height="26"/><rect class="pt" fill="${g.d}" x="226" y="46" width="12" height="6"/><path class="hid" d="M110,78V30H176V74"/>`;
  let s = mirror(g, cy, h) + cl(`M20,${cy}H340`) + `<path class="hid" d="M20,86H340M20,150H340"/>`;
  s += dimV('d1', 36, 86, 150, L.d1, 60, 'l');
  s += dimH('B1', 60, 250, 18, L.B1, [82, 72]);
  return s;
};
const taperlock = (L, g) => {
  const cx = 100, cy = 112;
  let s = `<circle class="sh" cx="${cx + 6}" cy="${cy + 8}" r="72"/>` + ring(cx, cy, 72, 0, g.m) + hl(cx, cy, 69);
  for (const a of [90, 210, 330]) { const r = a * Math.PI / 180; s += `<circle class="pt" fill="${g.d}" cx="${n1(cx + 48 * Math.cos(r))}" cy="${n1(cy + 48 * Math.sin(r))}" r="7"/>`; }
  s += `<path class="ol" d="M${P(cx + 26 * Math.cos(-1.05), cy + 26 * Math.sin(-1.05))}L${P(cx + 72 * Math.cos(-1.05), cy + 72 * Math.sin(-1.05))}"/>`;
  s += hole(cx, cy, 26) + `<rect class="pt hole" x="${cx - 6}" y="${cy - 34}" width="12" height="10"/>`;
  s += `<path class="pt" fill="${g.m}" d="M220,40L290,48V176L220,184Z"/><path class="hid" d="M220,86H290M220,138H290"/>` + cl(`M210,${cy}H300`);
  s += dimH('d', cx - 26, cx + 26, cy, L.d);
  s += dimH('L', 220, 290, 206, L.L, [184, 176]);
  return s;
};
const du = (L, g) => {
  const d = 'M90,64H270A14,54 0 0,1 270,172H90A14,54 0 0,1 90,64Z';
  let s = `<path class="sh" transform="translate(6 8)" d="${d}"/><path class="pt" fill="${g.m}" d="${d}"/>`;
  s += `<ellipse class="pt" fill="${g.c}" cx="270" cy="118" rx="14" ry="54"/><ellipse class="brz" cx="270" cy="118" rx="12" ry="45"/><ellipse class="pt hole" cx="270" cy="118" rx="11" ry="42"/>`;
  s += `<path class="hid" d="M90,76H270M90,160H270"/>` + cl(`M40,118H330`);
  s += dimV('d', 60, 76, 160, L.d, 90, 'l');
  s += dimV('D', 306, 64, 172, L.D, 270, 'r');
  s += dimH('L', 90, 270, 202, L.L, 172);
  return s;
};

/* ---------- paquímetro (ilustração do tutorial) ---------- */
const caliper = (L, g) => {
  let s = `<rect class="pt" fill="${g.m}" x="16" y="56" width="330" height="24" rx="2"/>`;
  let t = '';
  for (let x = 104, i = 0; x < 196; x += 4.6, i++) t += `M${n1(x)},56V${i % 5 ? 61 : 65}`;
  s += `<path class="ol soft" d="${t}"/>`;
  s += `<path class="pt" fill="${g.m}" d="M58,80H96V194L88,204H82Q60,150 58,80Z"/><path class="pt" fill="${g.m}" d="M80,56V30L88,22L96,30V56Z"/>`;
  s += `<path class="pt" fill="${g.m}" d="M198,92V194L206,204H212Q236,150 236,92Z"/><path class="pt" fill="${g.m}" d="M198,46V30L206,22L212,30V46Z"/>`;
  s += `<rect class="pt" fill="var(--yel)" x="194" y="44" width="110" height="50" rx="9"/><rect class="pt" fill="var(--lcd)" x="220" y="53" width="74" height="28" rx="3"/>`;
  s += `<text class="lcd" x="268" y="74" text-anchor="end">52,00</text><text class="lcdu" x="290" y="74" text-anchor="end">mm</text><circle class="pt" fill="${g.d}" cx="207" cy="86" r="4"/><rect class="pt" fill="${g.m}" x="304" y="65" width="48" height="5"/>`;
  s += ring(147, 141, 51, 41, g.m) + ring(147, 141, 29, 21, g.m) + hole(147, 141, 21);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * Math.PI; s += `<circle class="pt" cx="${n1(147 + 35 * Math.cos(a))}" cy="${n1(141 + 35 * Math.sin(a))}" r="5.2" fill="${g.l}"/>`; }
  return s;
};

const FIGS = { ball: bearing('ball'), ball2: bearing('ball2'), roller: bearing('roller'), taper: bearing('taper'), sphere: bearing('sphere'), thrust: bearing('thrust'), needle: bearing('needle'), insert: bearing('insert'), seal, cross, tripod, ucp: pillow(false), sn: pillow(true), ucf, ucfl, mseal, vbelt, polyv, timing, hsleeve, 'taper-lock': taperlock, du, caliper };

/* draw(nome, rótulos {d:'d = 25'}, valores numéricos, cota em destaque) */
const draw = (fig, L = {}, v = {}, hi = null, aria = '') => {
  HI = hi; const id = 'mc' + (++uid);
  const g = { id, m: `url(#${id}m)`, d: `url(#${id}d)`, l: `url(#${id}l)`, c: `url(#${id}c)` };
  const body = (FIGS[fig] || FIGS.ball)(L, g, v);
  HI = null;
  return `<svg viewBox="0 0 360 220" role="img" aria-label="${esc(aria)}"><defs>`
    + `<linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s1"/><stop offset="1" class="s2"/></linearGradient>`
    + `<linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="s1"/><stop offset="1" class="s5"/></linearGradient>`
    + `<linearGradient id="${id}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s3"/><stop offset="1" class="s4"/></linearGradient>`
    + `<radialGradient id="${id}l" cx=".35" cy=".3" r=".8"><stop offset="0" class="s6"/><stop offset="1" class="s2"/></radialGradient>`
    + `</defs>${body}</svg>`;
};
window.MC_FIG = { draw, names: Object.keys(FIGS) };
})();
