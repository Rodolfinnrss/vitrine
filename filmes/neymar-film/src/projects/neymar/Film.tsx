import React from "react";
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { CAPTION_FONT, Captions, clamp01, eio, eout, Figure, FigureProps, Glint, INK, keys, lerp, LIB, mix, pop, ramp, rnd, ShotDef, Shots, Sfx, Soundtrack, VH, VW, blinkAt } from "./kit";
import { CHUNKS, VOICE_END, WORDS } from "./words";

// "Neymar" (16:9, pt-BR): a vida do Neymar Jr. contada em segunda pessoa, desenhada em código (skill stick-figure-shorts).
// Narração: ElevenLabs eleven_v4, voz Brian (premade, pt-BR verificado), take A com pausas abertas nas batidas dramáticas.
// Quadros-chave (composição, +15 de lead): "bola" 73 · "Neymar" 161 · "Santos" 218 · "abre" 232 · "estreia" 313 · "Pacaembu" 326 ·
// "levanta" 400 · "desde Pelé" 480–491 · "Barcelona" 534 · "faz" 593 · "gol" 620 · "Champions" 643 · "joelho" 751 · "costas" 777 ·
// "fraturada" 821 · "sete a um" 884–893 · "Maracanã" 963 · "pênalti" 1006 · "seu" 1023 · "Ouro" 1058 · "Paris" 1100 · "duzentos" 1115 ·
// "transferência" 1202 · "mais cara" 1223–1233 · "passa Pelé" 1328–1335 · "Seleção" 1381 · "joelho" 1448 · "rompe" 1457 · "casa" 1513 ·
// "Santos" 1541 · "quarta" 1632 · "pênalti" 1675 · "oitenta" 1706 · "eliminação" 1751 · "Tentei" 1804 · "acabou" 1841 ·
// "você" 1896 · "maior momento" 1937–1946 · "Neymar?" 1964 · voz termina em 1985.
// Fatos (fontes no BRIEF.md): nasceu em 1992 e cresceu em São Vicente; base do Santos aos 11 (2003); estreia em 7/3/2009, aos 17, no Pacaembu;
// Libertadores 2011, a primeira do Santos desde a era Pelé; Barcelona em 2013; gol final na decisão da Champions 2015 em Berlim (3 a 1);
// Copa 2014: joelhada nas costas contra a Colômbia, vértebra L3 fraturada, fora do 7 a 1; ouro na Rio 2016 com o pênalti decisivo no Maracanã;
// PSG pagou €222 milhões em 2017 (recorde mundial, mais que o dobro dos €105 mi anteriores); 79 gols em set/2023, passando os 77 de Pelé
// (contagem da FIFA, jogos oficiais); ligamento do joelho rompido em out/2023; volta ao Santos em jan/2025; quarta Copa em 2026,
// gol de pênalti contra a Noruega (o 80º) na eliminação nas oitavas; "Tentei, tentei. Agora, acabou."
// Texto em cena só como complemento em objetos: o placar da TV (1 × 7) e o telão do estádio (80). Sem cartelas, sem logos de clubes.

export const FILM_FRAMES = VOICE_END + 110; // 2095

const C = { A2: 130, A3: 210, A4: 266, A5: 356, A6: 440, A7: 514, A8: 562, A9: 686, A10: 804, A11: 852, A12: 921, A13: 1054, A14: 1097, A15: 1195, A16: 1272, A17: 1407, A18: 1491, A19: 1577, A20: 1666, A20b: 1745, A21: 1800, A22: 1885, A23: 1985 };

// ---------- palette ----------
const NIGHT = "#0d1120", HAIR = "#2a1d14", GOLD = "#e9b93a";
const GK = "#55706a", RIVAL14 = "#46557a", RIVAL26 = "#8a4046", GHOST = "#cdb68e";
const CROWD_SANTOS = ["#e9e9e4", "#2a2a30", "#9aa0aa", "#e9e9e4"];
const CROWD_BERLIN = ["#1d4aa0", "#a3123a", "#e9e9e4", "#2a2a30", "#e8c547"];
const CROWD_BRASIL = ["#f6c42d", "#169b52", "#f6c42d", "#2b5fb4", "#e9e9e4"];
const CROWD_URU = ["#7fb4e0", "#e9e9e4", "#2a2a30", "#7fb4e0"];
const CROWD_WC = ["#f6c42d", "#169b52", "#c8323c", "#e9e9e4", "#1f3d8a"];
const GROUND = 1290;

// ---------- small helpers ----------
const rr = (k: number, s: string) => rnd(`${s}-${k}`);
const Cone: React.FC<{ x: number; y: number; w0: number; w1: number; y1: number; id?: string; op?: number; dx?: number }> = ({ x, y, w0, w1, y1, id = "coneWarm", op = 1, dx = 0 }) => (
  <path d={`M ${x - w0 / 2},${y} L ${x + w0 / 2},${y} L ${x + dx + w1 / 2},${y1} L ${x + dx - w1 / 2},${y1} Z`} fill={`url(#${id})`} opacity={op} style={{ mixBlendMode: "screen" }} />
);
const Pool: React.FC<{ x: number; y: number; rx: number; ry: number; id?: string; op?: number }> = ({ x, y, rx, ry, id = "poolWarm", op = 1 }) => (
  <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${id})`} opacity={op} style={{ mixBlendMode: "screen" }} />
);
const Motes: React.FC<{ f: number; n: number; seed: string; x0: number; x1: number; y0: number; y1: number; color?: string; op?: number; r?: number; speed?: number }> = ({ f, n, seed, x0, x1, y0, y1, color = "#ffe9c4", op = 0.5, r = 4, speed = 0.6 }) => (
  <g style={{ mixBlendMode: "screen" }}>
    {Array.from({ length: n }, (_, k) => {
      const h = y1 - y0;
      const y = y1 - ((rr(k, seed + "y") * h + f * speed * (0.5 + rr(k, seed + "s"))) % h);
      const x = x0 + rr(k, seed + "x") * (x1 - x0) + Math.sin(f * 0.03 + k) * 24;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(f * 0.09 + k * 1.7));
      return <circle key={k} cx={x} cy={y} r={r * (0.6 + rr(k, seed + "r"))} fill={color} opacity={op * tw} />;
    })}
  </g>
);
const ConfettiBurst: React.FC<{ t: number; x: number; y: number; cols: string[]; n?: number; seed?: string; spread?: number }> = ({ t, x, y, cols, n = 70, seed = "c", spread = 44 }) => {
  if (t <= 0) return null;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const vx = (rr(i, seed + "x") - 0.5) * spread, vy = -14 - rr(i, seed + "y") * 22;
        const px = x + vx * t, py = y + vy * t + 0.55 * t * t;
        const rot = rr(i, seed + "r") * 360 + t * (rr(i, seed + "s") - 0.5) * 30;
        const w = 16 + rr(i, seed + "w") * 12, h = 9 + rr(i, seed + "h") * 6, flip = Math.abs(Math.cos(t * 0.25 + i));
        return <rect key={i} x={-w / 2} y={(-h / 2) * flip} width={w} height={Math.max(2, h * flip)} rx={2} fill={cols[i % cols.length]} stroke={INK} strokeWidth={2} transform={`translate(${px} ${py}) rotate(${rot})`} />;
      })}
    </g>
  );
};
const ConfettiRain: React.FC<{ f: number; cols: string[]; n?: number; seed?: string }> = ({ f, cols, n = 40, seed = "cr" }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const x0 = rr(i, seed + "x") * VW, sp = 4 + rr(i, seed + "s") * 5;
      const py = ((rr(i, seed + "y") * 1700 + f * sp) % 1700) - 150, px = x0 + Math.sin(f * 0.05 + i) * 30, flip = Math.abs(Math.cos(f * 0.12 + i));
      return <rect key={i} x={-11} y={-6 * flip} width={22} height={Math.max(2, 12 * flip)} rx={2} fill={cols[i % cols.length]} stroke={INK} strokeWidth={2.5} transform={`translate(${px} ${py}) rotate(${rr(i, seed + "r") * 360 + f * 2})`} />;
    })}
  </g>
);
// a camera-flash sparkle somewhere in the crowd
const Flashes: React.FC<{ f: number; amount: number; y0?: number; y1?: number; seed?: string }> = ({ f, amount, y0 = 280, y1 = 820, seed = "fl" }) => amount <= 0.01 ? null : (
  <g style={{ mixBlendMode: "screen" }}>
    {Array.from({ length: 40 }, (_, k) => {
      if (rr(k, seed + "on") > amount) return null;
      const P = 26 + (k % 7) * 7, ph = Math.floor(rr(k, seed + "p") * P);
      const q = (f + ph) % P;
      if (q > 2) return null;
      const cyc = Math.floor((f + ph) / P);
      const x = rr(k * 31 + cyc, seed + "x") * VW, y = y0 + rr(k * 17 + cyc, seed + "y") * (y1 - y0);
      return <g key={k} opacity={1 - q / 3}><circle cx={x} cy={y} r={34} fill="url(#flashGlow)" /><circle cx={x} cy={y} r={7} fill="#ffffff" /></g>;
    })}
  </g>
);

// ---------- props ----------
const PENT = (R: number) => Array.from({ length: 5 }, (_, k) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5; return `${k ? "L" : "M"} ${(Math.cos(a) * R).toFixed(1)},${(Math.sin(a) * R).toFixed(1)}`; }).join(" ") + " Z";
const Ball: React.FC<{ x: number; y: number; r?: number; rot?: number; shadowY?: number; glow?: number }> = ({ x, y, r = 24, rot = 0, shadowY, glow = 0 }) => (
  <g>
    {shadowY !== undefined && <ellipse cx={x} cy={shadowY} rx={r * 1.1 * clamp01(1 - (shadowY - y) / 700)} ry={r * 0.28} fill="#000" opacity={0.28} />}
    {glow > 0.01 && <circle cx={x} cy={y} r={r * 3} fill="url(#goldGlow)" opacity={glow} style={{ mixBlendMode: "screen" }} />}
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <circle r={r} fill={glow > 0.5 ? "#ffe9a8" : "#fbfbf8"} stroke={INK} strokeWidth={Math.max(2.5, r * 0.2)} />
      <path d={PENT(r * 0.36)} fill={INK} />
      {[0, 1, 2, 3, 4].map((k) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5; return <path key={k} d={`M ${Math.cos(a) * r * 0.36},${Math.sin(a) * r * 0.36} L ${Math.cos(a) * r * 0.9},${Math.sin(a) * r * 0.9}`} stroke={INK} strokeWidth={Math.max(1.6, r * 0.09)} />; })}
    </g>
  </g>
);
// a football goal seen from the front-left: front frame, net receding to the back-right. bulge pushes the net in around (bx, by) (local).
const Goal: React.FC<{ x: number; y: number; s?: number; bulge?: number; bx?: number; by?: number; inside?: React.ReactNode }> = ({ x, y, s = 1, bulge = 0, bx = 380, by = -170, inside }) => {
  const w = 600, h = 250, dx = 80, dy = -46;
  const P = (i: number, j: number): [number, number] => {
    let px = dx + (i / 10) * w, py = lerp(dy * 0.35, -h + dy, j / 6);
    const d = bulge * 36 * Math.exp(-((px - bx) ** 2 + (py - by) ** 2) / (2 * 120 * 120));
    px += d * 0.8; py -= d * 0.45;
    return [px, py];
  };
  const rows = Array.from({ length: 7 }, (_, j) => Array.from({ length: 11 }, (_, i) => P(i, j)));
  const NET = "#dfe6ee";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g stroke={NET} strokeWidth={2.6} fill="none" opacity={0.75}>
        {rows.map((r, j) => <polyline key={`r${j}`} points={r.map(([a, b]) => `${a},${b}`).join(" ")} />)}
        {Array.from({ length: 11 }, (_, i) => <polyline key={`c${i}`} points={rows.map((r) => `${r[i][0]},${r[i][1]}`).join(" ")} />)}
        {Array.from({ length: 11 }, (_, i) => <line key={`t${i}`} x1={(i / 10) * w} y1={-h} x2={rows[6][i][0]} y2={rows[6][i][1]} />)}
        {Array.from({ length: 7 }, (_, j) => <line key={`s${j}`} x1={w} y1={lerp(0, -h, j / 6)} x2={rows[j][10][0]} y2={rows[j][10][1]} />)}
      </g>
      {inside}
      <path d={`M 0,0 L 0,${-h} L ${w},${-h} L ${w},0`} stroke={INK} strokeWidth={20} fill="none" strokeLinejoin="round" />
      <path d={`M 0,0 L 0,${-h} L ${w},${-h} L ${w},0`} stroke="#f7f7f3" strokeWidth={11} fill="none" strokeLinejoin="round" />
    </g>
  );
};
// a silver continental cup (no real trophy's design). Origin = bottom centre.
const Cup: React.FC<{ x: number; y: number; s?: number; col?: string }> = ({ x, y, s = 1, col = "#cfd4dc" }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -46,0 L 46,0 L 38,-22 L -38,-22 Z" fill="#7c5a3a" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    <path d="M -14,-22 L 14,-22 L 10,-60 L -10,-60 Z" fill={col} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    <path d="M -54,-128 Q -50,-62 0,-58 Q 50,-62 54,-128 Z" fill={col} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    <path d="M -52,-118 Q -86,-118 -80,-90 Q -74,-70 -42,-78 M 52,-118 Q 86,-118 80,-90 Q 74,-70 42,-78" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
    <path d="M -34,-116 Q -30,-80 -8,-70" stroke="#ffffff" strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.8} />
  </g>
);
// a T-shirt on a hanger (origin = hanger hook)
const Shirt: React.FC<{ x: number; y: number; s?: number; col?: string; trim?: string; empty?: boolean }> = ({ x, y, s = 1, col = "#f6c42d", trim = "#169b52", empty }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M 0,0 q 0,-18 14,-18 q 12,0 10,14 M -70,44 L 0,14 L 70,44" stroke="#8a8f99" strokeWidth={5} fill="none" strokeLinecap="round" />
    {!empty && (
      <g>
        <path d="M -40,20 L -96,52 L -72,104 L -52,92 L -52,232 L 52,232 L 52,92 L 72,104 L 96,52 L 40,20 Q 0,44 -40,20 Z" fill={col} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M -40,20 Q 0,44 40,20" stroke={trim} strokeWidth={9} fill="none" />
        <path d="M -96,52 L -72,104 M 96,52 L 72,104" stroke={trim} strokeWidth={6} />
      </g>
    )}
  </g>
);
// a bundle of euro notes (no real banknote design)
const Bundle: React.FC<{ x: number; y: number; s?: number; rot?: number; col?: string; dim?: number }> = ({ x, y, s = 1, rot = 0, col = "#86b494", dim = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-80} y={-17} width={160} height={34} rx={5} fill={mix(col, "#2a2f3a", dim)} stroke={INK} strokeWidth={4} />
    <path d="M -80,-8 L 80,-8 M -80,4 L 80,4" stroke={mix(mix(col, "#000000", 0.25), "#2a2f3a", dim)} strokeWidth={2} />
    <rect x={-14} y={-19} width={28} height={38} fill={mix("#efe6cf", "#3a3f4a", dim)} stroke={INK} strokeWidth={3.5} />
  </g>
);
const Plane: React.FC<{ x: number; y: number; s?: number; f: number }> = ({ x, y, s = 1, f }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -120,0 Q -110,-14 -60,-14 L 90,-14 Q 128,-12 136,0 Q 128,12 90,14 L -60,14 Q -110,14 -120,0 Z" fill="#2b3245" stroke={INK} strokeWidth={5} />
    <path d="M 0,-10 L -50,-70 L -26,-70 L 40,-12 Z M 0,10 L -40,56 L -18,56 L 40,12 Z M -96,-6 L -124,-44 L -108,-44 L -80,-8 Z" fill="#232a3b" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
    {[-40, -10, 20, 50, 80].map((wx) => <circle key={wx} cx={wx} cy={-3} r={3.5} fill="#ffe2a0" />)}
    {f % 30 < 4 && <circle cx={-50} cy={-70} r={10} fill="#ff5a5a" opacity={0.9} />}
  </g>
);

// ---------- the hero: white round head, a mohawk ridge, one kit colour per era ----------
type Kit = "kid" | "santos" | "barca" | "brasil" | "psg";
const KITS: Record<Kit, { coat: string; dark: string }> = {
  kid: { coat: "#f2c230", dark: "#b8891b" },
  santos: { coat: "#f2f1ec", dark: "#26262c" },
  barca: { coat: "url(#barca)", dark: "#e8c547" },
  brasil: { coat: "#f6c42d", dark: "#169b52" },
  psg: { coat: "#1f2d63", dark: "#d42a3c" },
};
const crest = (hy: number, k: number) => {
  const xs = [-24, -18, -9, -2, 7, 15, 22, 27], hs = [0, 38, 22, 50, 26, 44, 20, 6].map((h) => h * k);
  let d = `M ${xs[0]},${hy - 48}`;
  for (let i = 1; i < xs.length; i++) d += ` L ${xs[i]},${hy - 52 - hs[i]}`;
  return d + ` L 28,${hy - 46} Q 0,${hy - 62} -24,${hy - 48} Z`;
};
type NeyP = Omit<FigureProps, "coat" | "hair"> & { kit: Kit; kid?: boolean; tears?: number; medal?: number; brace?: boolean; f?: number };
const Ney: React.FC<NeyP> = (p) => {
  const k = KITS[p.kit];
  const s = p.s ?? 1, fc = p.facing ?? 1, w = p.walk ?? 0;
  const walking = p.walk !== undefined && p.walk !== 0;
  const bob = (p.bob ?? 0) + (walking ? Math.abs(Math.sin(w)) * 6 : 0);
  const shY = -282 - bob, headY = -352 - bob, hipY = -150 - bob;
  const lx = p.look?.[0] ?? 0, ly = p.look?.[1] ?? 0, f = p.f ?? 0, tears = p.tears ?? 0, medal = p.medal ?? 0;
  return (
    <g>
      <Figure {...p} coat={k.coat} coatDark={k.dark} hair="none" />
      <g transform={`translate(${p.x} ${p.y}) scale(${s * fc} ${s})`}>
        {p.brace && <rect x={-60} y={hipY - 74} width={120} height={50} rx={12} fill="#ecebe6" stroke={INK} strokeWidth={5} />}
        {medal > 0.01 && (
          <g transform={`translate(0 ${(1 - medal) * -240})`} opacity={clamp01(medal * 3)}>
            <path d={`M -32,${shY - 6} L -6,${shY + 66} M 32,${shY - 6} L 6,${shY + 66}`} stroke="#169b52" strokeWidth={13} strokeLinecap="round" />
            <path d={`M -32,${shY - 6} L -6,${shY + 66} M 32,${shY - 6} L 6,${shY + 66}`} stroke="#f6c42d" strokeWidth={4} strokeLinecap="round" />
            <g transform={`rotate(${Math.sin(f * 0.14) * 6 * (1 - ramp(f, 0, 50))} 0 ${shY + 60})`}>
              <circle cx={0} cy={shY + 88} r={28} fill={GOLD} stroke={INK} strokeWidth={5} />
              <circle cx={0} cy={shY + 88} r={17} fill="none" stroke="#b88a1e" strokeWidth={3} />
              <circle cx={-9} cy={shY + 79} r={7} fill="#fff3c4" />
            </g>
          </g>
        )}
        <g transform={`rotate(${p.headTilt ?? 0} 0 ${headY + 50})`}>
          <path d={crest(headY, p.kid ? 0.55 : 1)} fill={HAIR} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
          {tears > 0.01 && [-1, 1].map((side) => {
            const t = (f * 0.035 + (side > 0 ? 0.45 : 0)) % 1;
            return <path key={side} d={`M ${side * 21 + lx},${headY + 18 + ly + t * 46} q -8,13 0,17 q 8,-4 0,-17 z`} fill="#a8dcff" stroke={INK} strokeWidth={3} opacity={tears * (1 - t * 0.7)} />;
          })}
        </g>
      </g>
    </g>
  );
};
// poses that need the whole figure turned or lowered
const Turn: React.FC<{ x: number; y: number; a: number; children: React.ReactNode; dy?: number }> = ({ x, y, a, children, dy = 0 }) => <g transform={`translate(0 ${dy}) rotate(${a} ${x} ${y})`}>{children}</g>;
const Ghost: React.FC<FigureProps & { op: number; f: number }> = ({ op, f, ...p }) => op <= 0.01 ? null : (
  <g opacity={op} filter="url(#sepia)">
    <Figure {...p} />
    {/* old-film scratches over the memory */}
    {Array.from({ length: 4 }, (_, k) => (rr(k + Math.floor(f / 3) * 5, "scr") > 0.55 ? <line key={k} x1={p.x + (rr(k + Math.floor(f / 3), "sx") - 0.5) * 520 * (p.s ?? 1)} y1={p.y - 700 * (p.s ?? 1)} x2={p.x + (rr(k + Math.floor(f / 3), "sx") - 0.5) * 520 * (p.s ?? 1) + 6} y2={p.y} stroke="#f2e6c8" strokeWidth={3} opacity={0.5} /> : null))}
  </g>
);

// ---------- sets ----------
const HORIZON = 780;
const Beach: React.FC<{ f: number; blur?: number; sunY?: number }> = ({ f, blur = 0, sunY = 0 }) => {
  const sx = 1900, sy = HORIZON - 70 + sunY;
  return (
    <g filter={blur ? (blur > 10 ? "url(#dof2)" : "url(#dof)") : undefined}>
      <rect width={VW} height={HORIZON + 4} fill="url(#sunset)" />
      <circle cx={sx} cy={sy} r={520} fill="url(#sunGlow)" style={{ mixBlendMode: "screen" }} />
      <circle cx={sx} cy={sy} r={92} fill="#ffdca6" />
      {/* the far shore: hills and a low skyline */}
      <path d={`M 0,700 Q 170,600 340,646 Q 480,560 660,640 Q 760,668 820,${HORIZON} L 0,${HORIZON} Z`} fill="#2d2139" />
      {Array.from({ length: 18 }, (_, k) => {
        const bx = 760 + k * 44 + rr(k, "bx") * 10, bh = 40 + rr(k, "bh") * 150;
        return (
          <g key={k}>
            <rect x={bx} y={HORIZON - bh} width={38} height={bh} fill="#271d33" />
            {rr(k, "bw") > 0.4 && <rect x={bx + 10} y={HORIZON - bh + 18} width={7} height={9} fill="#ffcf8a" opacity={0.7} />}
            {rr(k, "bw2") > 0.6 && <rect x={bx + 22} y={HORIZON - bh + 44} width={7} height={9} fill="#ffcf8a" opacity={0.6} />}
          </g>
        );
      })}
      <rect y={HORIZON} width={VW} height={190} fill="url(#sea)" />
      {/* the sun's path on the water */}
      {Array.from({ length: 34 }, (_, k) => {
        const y = HORIZON + 8 + k * 5.2, wv = 30 + k * 9;
        const jx = Math.sin(f * 0.11 + k * 1.3) * 26;
        return <line key={k} x1={sx - wv / 2 + jx} y1={y} x2={sx + wv / 2 + jx} y2={y} stroke="#ffd9a0" strokeWidth={3} opacity={0.18 + 0.4 * Math.abs(Math.sin(f * 0.07 + k))} style={{ mixBlendMode: "screen" }} />;
      })}
      {/* foam */}
      <path d={Array.from({ length: 41 }, (_, k) => `${k ? "L" : "M"} ${k * 64},${968 + Math.sin(f * 0.06 + k * 0.7) * 6}`).join(" ")} stroke="#f2e4d6" strokeWidth={6} fill="none" opacity={0.55} />
      <rect y={972} width={VW} height={VH - 972} fill="url(#sand)" />
      {/* chinelos as goalposts */}
      {[2140, 2420].map((cx, k) => (
        <g key={cx} transform={`translate(${cx} 1196) rotate(${k ? 8 : -6})`}>
          <ellipse rx={46} ry={16} fill={k ? "#2f6bd6" : "#2f6bd6"} stroke={INK} strokeWidth={4} />
          <path d="M -8,-12 L 10,0 L -8,12" stroke="#f6c42d" strokeWidth={5} fill="none" strokeLinejoin="round" />
        </g>
      ))}
      {Array.from({ length: 9 }, (_, k) => <ellipse key={k} cx={300 + k * 120} cy={1210 + (k % 2) * 30} rx={14} ry={6} fill="#5e4636" opacity={0.6} />)}
      <Motes f={f} n={26} seed="beach" x0={0} x1={VW} y0={500} y1={1250} op={0.45} />
    </g>
  );
};

const GATE_X = 1280, GATE_W = 560, GATE_TOP = 500, GATE_BOT = 1180;
const Gate: React.FC<{ f: number; open: number }> = ({ f, open }) => {
  const x0 = GATE_X - GATE_W / 2, x1 = GATE_X + GATE_W / 2;
  const leaf = (side: -1 | 1) => {
    const hx = side < 0 ? x0 : x1, k = Math.cos(open * Math.PI * 0.46);
    const bars = Array.from({ length: 9 }, (_, i) => {
      const bw = (GATE_W / 2) / 9;
      const bx = side < 0 ? x0 + i * bw : x1 - (i + 1) * bw;
      return <rect key={i} x={bx} y={GATE_TOP} width={bw} height={GATE_BOT - GATE_TOP} fill={i % 2 ? "#1b1b20" : "#eeede8"} />;
    });
    return (
      <g transform={`translate(${hx} 0) scale(${k} 1) translate(${-hx} 0)`}>
        {bars}
        <rect x={side < 0 ? x0 : GATE_X} y={GATE_TOP} width={GATE_W / 2} height={GATE_BOT - GATE_TOP} fill="none" stroke={INK} strokeWidth={9} />
        <line x1={side < 0 ? x0 : GATE_X} y1={GATE_TOP + 240} x2={side < 0 ? GATE_X : x1} y2={GATE_TOP + 240} stroke={INK} strokeWidth={8} />
      </g>
    );
  };
  return (
    <g>
      <rect width={VW} height={VH} fill="url(#nightSky)" />
      <rect y={360} width={VW} height={GATE_BOT - 360} fill="#2c313e" />
      {Array.from({ length: 16 }, (_, r) => <line key={r} x1={0} y1={400 + r * 50} x2={VW} y2={400 + r * 50} stroke="#262a36" strokeWidth={4} />)}
      <rect y={340} width={VW} height={30} fill="#3a404e" stroke={INK} strokeWidth={5} />
      {/* inside the gate: the club's lights */}
      <rect x={x0} y={GATE_TOP} width={GATE_W} height={GATE_BOT - GATE_TOP} fill="url(#inside)" />
      <rect x={x0} y={GATE_BOT - 90} width={GATE_W} height={90} fill="#3f7a4c" opacity={0.8} />
      <rect x={x0} y={GATE_TOP} width={GATE_W} height={GATE_BOT - GATE_TOP} fill="#0c0f18" opacity={1 - open} />
      {leaf(-1)}{leaf(1)}
      <rect x={x0 - 26} y={GATE_TOP - 26} width={GATE_W + 52} height={GATE_BOT - GATE_TOP + 26} fill="none" stroke="#454c5c" strokeWidth={22} />
      {/* the wall lamp: the one light while the gate is shut */}
      <path d={`M ${GATE_X},${GATE_TOP - 50} l 0,-40 l 40,0`} stroke={INK} strokeWidth={8} fill="none" />
      <circle cx={GATE_X} cy={GATE_TOP - 46} r={15} fill="#ffe2a6" stroke={INK} strokeWidth={4} />
      <Cone x={GATE_X} y={GATE_TOP - 40} w0={40} w1={900} y1={VH} op={0.55 * (1 - open * 0.7)} />
      <rect y={GATE_BOT} width={VW} height={VH - GATE_BOT} fill="#1d2029" />
      <line x1={0} y1={GATE_BOT} x2={VW} y2={GATE_BOT} stroke={INK} strokeWidth={8} />
      <path d={`M ${x0},${GATE_BOT} L ${x1},${GATE_BOT} L ${x1 + 520},${VH} L ${x0 - 520},${VH} Z`} fill="url(#spill)" opacity={open} style={{ mixBlendMode: "screen" }} />
      <rect x={x0} y={GATE_TOP} width={GATE_W} height={GATE_BOT - GATE_TOP} fill="url(#insideGlow)" opacity={open * 0.8} style={{ mixBlendMode: "screen" }} />
      <Motes f={f} n={18} seed="gate" x0={x0 - 300} x1={x1 + 300} y0={600} y1={1300} op={0.35 * (0.3 + open)} color="#fff6e6" />
    </g>
  );
};

const PITCH_Y = 860;
type StadiumP = { f: number; crowd: string[]; tower?: number; light?: number; cheer?: number; flashes?: number; blur?: number; screen?: React.ReactNode; dim?: number; mist?: number };
const STRIPES = Array.from({ length: 9 }, (_, k) => PITCH_Y + (VH - PITCH_Y) * Math.pow(k / 8, 1.6));
const Stadium: React.FC<StadiumP> = ({ f, crowd, tower = 700, light = 1, cheer = 0, flashes = 0, blur = 0, screen, dim = 0, mist = 0 }) => {
  const rows = 10, n = 64;
  const dots: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    const y = 290 + r * 54;
    for (let i = 0; i < n; i++) {
      const k = r * n + i;
      const x = (i + (r % 2) * 0.5) * (VW / n) + 6;
      const c = crowd[Math.floor(rr(k, "cc") * crowd.length)];
      const jump = cheer * Math.max(0, Math.sin(f * 0.45 + rr(k, "cj") * 6.28)) * 13;
      dots.push(<circle key={k} cx={x} cy={y - jump} r={15} fill={mix(c, "#0b0e18", 0.42 + 0.22 * rr(k, "cd") + 0.24 * (1 - r / rows))} />);
    }
  }
  return (
    <g filter={blur ? (blur > 10 ? "url(#dof2)" : "url(#dof)") : undefined}>
      <rect width={VW} height={VH} fill="url(#nightSky)" />
      <rect y={240} width={VW} height={PITCH_Y - 240} fill="#141927" />
      {dots}
      {Array.from({ length: 5 }, (_, r) => <line key={r} x1={0} y1={262 + r * 108} x2={VW} y2={262 + r * 108} stroke="#0c0f18" strokeWidth={6} opacity={0.7} />)}
      <Flashes f={f} amount={flashes} />
      {screen}
      {/* the roof edge and a floodlight bank */}
      <path d={`M 0,0 L ${VW},0 L ${VW},200 Q ${VW / 2},250 0,200 Z`} fill="#090c14" stroke={INK} strokeWidth={6} />
      {Array.from({ length: 12 }, (_, k) => <line key={k} x1={k * 230 + 60} y1={0} x2={k * 230 + 100} y2={210 + 20 * Math.sin((k / 11) * Math.PI)} stroke="#151a28" strokeWidth={6} />)}
      <g>
        <rect x={tower - 160} y={96} width={320} height={96} rx={10} fill="#1b2130" stroke={INK} strokeWidth={6} />
        {Array.from({ length: 12 }, (_, k) => <circle key={k} cx={tower - 125 + (k % 6) * 50} cy={122 + Math.floor(k / 6) * 44} r={15} fill={mix("#4a5266", "#f4f8ff", light)} />)}
        <circle cx={tower} cy={146} r={260} fill="url(#floodGlow)" opacity={light} style={{ mixBlendMode: "screen" }} />
      </g>
      {/* advertising boards (blank) and the pitch */}
      <rect y={PITCH_Y - 34} width={VW} height={36} fill="#1c2436" stroke={INK} strokeWidth={4} />
      {STRIPES.slice(0, -1).map((y0, k) => <rect key={k} y={y0} width={VW} height={STRIPES[k + 1] - y0 + 1} fill={k % 2 ? "#235634" : "#1d4a2c"} />)}
      <line x1={0} y1={PITCH_Y + 22} x2={VW} y2={PITCH_Y + 22} stroke="#e8efe6" strokeWidth={5} opacity={0.55} />
      <Cone x={tower} y={190} w0={300} w1={1900} y1={VH} id="coneFlood" op={0.6 * light} dx={(VW / 2 - tower) * 0.5} />
      <Pool x={tower + (VW / 2 - tower) * 0.45} y={1180} rx={900} ry={150} id="poolFlood" op={0.7 * light} />
      {mist > 0 && <Motes f={f} n={34} seed="mist" x0={0} x1={VW} y0={300} y1={1300} color="#dfe8ff" op={0.3 * mist} r={5} speed={0.4} />}
      {dim > 0 && <rect width={VW} height={VH} fill="#04060c" opacity={dim} />}
    </g>
  );
};
// a stadium close-up background: scaled about a point, blurred
const StadiumBG: React.FC<StadiumP & { k: number; cx: number; cy: number }> = ({ k, cx, cy, ...p }) => (
  <g transform={`translate(${VW / 2} ${VH / 2}) scale(${k}) translate(${-cx} ${-cy})`}><Stadium {...p} blur={p.blur ?? 12} /></g>
);
const BeachBG: React.FC<{ f: number; k: number; cx: number; cy: number; sunY?: number }> = ({ f, k, cx, cy, sunY }) => (
  <g transform={`translate(${VW / 2} ${VH / 2}) scale(${k}) translate(${-cx} ${-cy})`}><Beach f={f} blur={12} sunY={sunY} /></g>
);

const Sky: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <rect width={VW} height={VH} fill="url(#nightSky)" />
    {Array.from({ length: 110 }, (_, k) => <circle key={k} cx={rr(k, "stx") * VW} cy={rr(k, "sty") * 900} r={1.5 + rr(k, "str") * 2.5} fill="#eef2ff" opacity={0.25 + 0.6 * Math.abs(Math.sin(f * 0.05 + k))} />)}
    <circle cx={520} cy={300} r={360} fill="url(#moonGlow)" style={{ mixBlendMode: "screen" }} />
    <circle cx={520} cy={300} r={66} fill="#f1eedf" stroke={INK} strokeWidth={5} />
    <circle cx={500} cy={284} r={12} fill="#dcd6c2" /><circle cx={548} cy={318} r={8} fill="#dcd6c2" />
    <rect y={980} width={VW} height={VH - 980} fill="url(#ocean)" />
    {Array.from({ length: 24 }, (_, k) => {
      const y = 990 + k * 18, wv = 40 + k * 16, jx = Math.sin(f * 0.1 + k) * 20;
      return <line key={k} x1={520 - wv / 2 + jx} y1={y} x2={520 + wv / 2 + jx} y2={y} stroke="#f1eedf" strokeWidth={3} opacity={0.3} style={{ mixBlendMode: "screen" }} />;
    })}
    {/* the far coast with city lights, on the right */}
    <path d={`M 1900,980 Q 2100,940 2300,950 Q 2450,930 ${VW},940 L ${VW},984 L 1900,984 Z`} fill="#121626" />
    {Array.from({ length: 40 }, (_, k) => <circle key={k} cx={1960 + rr(k, "cl") * 600} cy={952 + rr(k, "cly") * 26} r={3} fill="#ffcf8a" opacity={0.5 + 0.5 * Math.abs(Math.sin(f * 0.1 + k))} />)}
  </g>
);

const XrayRoom: React.FC<{ f: number; crack: number }> = ({ f, crack }) => {
  const bx0 = 1260, bx1 = 1960, by0 = 300, by1 = 1060, cx = (bx0 + bx1) / 2;
  const pulse = crack > 0 ? 0.6 + 0.4 * Math.sin(f * 0.4) : 0;
  return (
    <g>
      <rect width={VW} height={VH} fill="#10151e" />
      {Array.from({ length: 14 }, (_, k) => <line key={k} x1={k * 190} y1={0} x2={k * 190} y2={1180} stroke="#141a25" strokeWidth={6} />)}
      <circle cx={cx} cy={680} r={900} fill="url(#xrayGlow)" style={{ mixBlendMode: "screen" }} />
      <rect x={bx0 - 20} y={by0 - 20} width={bx1 - bx0 + 40} height={by1 - by0 + 40} rx={14} fill="#1c2330" stroke={INK} strokeWidth={7} />
      <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill="url(#xrayFilm)" />
      {/* the spine */}
      {Array.from({ length: 8 }, (_, i) => {
        const y = 360 + i * 86, w = 130 + i * 8;
        return (
          <g key={i} opacity={0.88}>
            <rect x={cx - w / 2} y={y} width={w} height={62} rx={18} fill="#dce9f5" stroke="#9fb6cc" strokeWidth={3} />
            <path d={`M ${cx - w / 2},${y + 30} l -46,-8 M ${cx + w / 2},${y + 30} l 46,-8`} stroke="#c9d9e8" strokeWidth={12} strokeLinecap="round" />
            <rect x={cx - 18} y={y + 62} width={36} height={24} rx={6} fill="#a9bdd0" opacity={0.6} />
          </g>
        );
      })}
      <path d={`M ${cx - 380},1010 Q ${cx},860 ${cx + 380},1010`} stroke="#c9d9e8" strokeWidth={18} fill="none" opacity={0.7} />
      {crack > 0.01 && (
        <g>
          <circle cx={cx + 6} cy={360 + 4 * 86 + 31} r={110} fill="url(#redGlow)" opacity={pulse} style={{ mixBlendMode: "screen" }} />
          <path d={`M ${cx - 76},${360 + 4 * 86 + 18} l 34,16 l 18,-12 l 30,22 l 20,-14 l 34,20 l 22,-10`} stroke="#ff4d4d" strokeWidth={7} fill="none" strokeLinejoin="round" strokeDasharray={260} strokeDashoffset={260 * (1 - crack)} />
        </g>
      )}
      <rect y={1180} width={VW} height={VH - 1180} fill="#161b26" />
      <line x1={0} y1={1180} x2={VW} y2={1180} stroke={INK} strokeWidth={8} />
    </g>
  );
};

const TvRoom: React.FC<{ f: number; score: number }> = ({ f, score }) => {
  const tx0 = 1720, tx1 = 2330, ty0 = 540, ty1 = 900;
  const flick = 0.85 + 0.15 * Math.sin(f * 0.9) * Math.sin(f * 0.37);
  return (
    <g>
      <rect width={VW} height={VH} fill="#0b0f18" />
      <rect x={260} y={180} width={520} height={420} fill="#141d33" stroke={INK} strokeWidth={8} />
      <path d="M 520,180 L 520,600 M 260,390 L 780,390" stroke={INK} strokeWidth={7} />
      {Array.from({ length: 12 }, (_, k) => <circle key={k} cx={290 + rr(k, "wx") * 460} cy={210 + rr(k, "wy") * 160} r={2.5} fill="#d6defa" opacity={0.6} />)}
      <rect y={1160} width={VW} height={VH - 1160} fill="#12161f" />
      {/* the TV: the only light in the room */}
      <path d={`M ${tx0},${ty0 + 20} L ${tx0},${ty1 - 20} L 260,1330 L 260,720 Z`} fill="url(#tvBeam)" opacity={0.55 * flick} style={{ mixBlendMode: "screen" }} />
      <rect x={tx0 - 18} y={ty0 - 18} width={tx1 - tx0 + 36} height={ty1 - ty0 + 36} rx={12} fill="#11131a" stroke={INK} strokeWidth={7} />
      <rect x={tx0} y={ty0} width={tx1 - tx0} height={ty1 - ty0} fill="#2c6b3c" opacity={flick} />
      {[0, 1, 2, 3].map((k) => <rect key={k} x={tx0} y={ty0 + 180 + k * 45} width={tx1 - tx0} height={22} fill="#347a46" opacity={flick} />)}
      <rect x={tx0} y={ty0} width={tx1 - tx0} height={120} fill="#1d2a44" opacity={flick} />
      {score > 0.01 && (
        <g transform={`translate(${(tx0 + tx1) / 2} ${ty0 + 64}) scale(${score})`}>
          <rect x={-150} y={-52} width={300} height={100} rx={12} fill="#10131c" stroke="#e9eef8" strokeWidth={4} />
          <text x={0} y={30} textAnchor="middle" style={{ fontFamily: CAPTION_FONT, fontWeight: 800 }} fontSize={78} fill="#ffffff">1 × 7</text>
        </g>
      )}
      <rect x={tx0} y={ty0} width={tx1 - tx0} height={ty1 - ty0} fill="#bcd8ff" opacity={0.12 * flick} />
      <rect x={1960} y={ty1 + 18} width={140} height={70} fill="#11131a" stroke={INK} strokeWidth={6} />
      <rect x={1640} y={ty1 + 88} width={780} height={40} rx={8} fill="#2a2420" stroke={INK} strokeWidth={6} />
      {/* the sofa */}
      <rect x={240} y={860} width={1180} height={150} rx={40} fill="#262c3a" stroke={INK} strokeWidth={7} />
      <rect x={200} y={980} width={1260} height={170} rx={34} fill="#2d3444" stroke={INK} strokeWidth={7} />
      <rect x={160} y={900} width={120} height={260} rx={40} fill="#2a3140" stroke={INK} strokeWidth={7} />
      <rect x={1380} y={900} width={120} height={260} rx={40} fill="#2a3140" stroke={INK} strokeWidth={7} />
      <rect x={300} y={950} width={220} height={60} rx={26} fill="#e9e5da" stroke={INK} strokeWidth={6} />
    </g>
  );
};

const Eiffel: React.FC<{ x: number; y: number; f: number }> = ({ x, y, f }) => {
  const H = 960;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M -300,0 Q -170,-330 -82,-560 L -46,-800 L -14,-${H} L 14,-${H} L 46,-800 L 82,-560 Q 170,-330 300,0 L 200,0 Q 0,-300 -200,0 Z`} fill="#141a2e" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <path d="M -210,-300 L 210,-300 M -96,-560 L 96,-560 M -52,-800 L 52,-800" stroke="#0a0d18" strokeWidth={14} />
      <g stroke="#e6b768" strokeWidth={2} opacity={0.22}>
        {Array.from({ length: 9 }, (_, k) => <path key={k} d={`M ${-260 + k * 18},${-k * 34} L ${-60 - k * 3},${-300 - k * 28} M ${260 - k * 18},${-k * 34} L ${60 + k * 3},${-300 - k * 28}`} />)}
      </g>
      {Array.from({ length: 40 }, (_, k) => {
        const t = rr(k, "ef"), side = k % 2 ? 1 : -1, yy = -t * H, half = lerp(280, 12, Math.pow(t, 0.7));
        return f % 2 === 0 || rr(k + f, "efo") > 0.5 ? <circle key={k} cx={side * half * rr(k, "efx")} cy={yy} r={3.5} fill="#ffe0a0" opacity={0.8} /> : null;
      })}
      <circle cx={0} cy={-H - 10} r={12} fill="#fff3d0" />
    </g>
  );
};
const Paris: React.FC<{ f: number }> = ({ f }) => {
  const a = f * 0.045, ex = 1820, ey = 1150, top = ey - 970;
  const L = 2600, sp = 0.05;
  const dx = Math.cos(a) * L, dy = Math.sin(a) * L * 0.12;
  return (
    <g>
      <rect width={VW} height={VH} fill="url(#nightSky)" />
      <path d={`M ${ex},${top} L ${ex + dx - Math.sin(a) * L * sp},${top + dy - 60} L ${ex + dx + Math.sin(a) * L * sp},${top + dy + 60} Z`} fill="url(#beam)" opacity={0.35 + 0.35 * Math.abs(Math.cos(a))} style={{ mixBlendMode: "screen" }} />
      {Array.from({ length: 30 }, (_, k) => {
        const bx = k * 90 - 20, bh = 120 + rr(k, "pb") * 200;
        return (
          <g key={k}>
            <rect x={bx} y={ey - bh} width={86} height={bh} fill="#171c2c" />
            <path d={`M ${bx},${ey - bh} l 43,-36 l 43,36`} fill="#151a28" />
            {Array.from({ length: 4 }, (_, j) => (rr(k * 7 + j, "pw") > 0.45 ? <rect key={j} x={bx + 14 + (j % 2) * 36} y={ey - bh + 30 + Math.floor(j / 2) * 54} width={16} height={22} fill="#ffcf8a" opacity={0.55} /> : null))}
          </g>
        );
      })}
      <Eiffel x={ex} y={ey} f={f} />
      <rect y={ey} width={VW} height={VH - ey} fill="#191d29" />
      <line x1={0} y1={ey} x2={VW} y2={ey} stroke={INK} strokeWidth={8} />
      {Array.from({ length: 6 }, (_, k) => <line key={k} x1={0} y1={ey + 40 + k * 46} x2={VW} y2={ey + 40 + k * 46} stroke="#1f2431" strokeWidth={4} />)}
      {/* the streetlamp: the light on the hero */}
      <path d="M 560,1290 L 560,520 Q 560,470 610,470 L 640,470" stroke={INK} strokeWidth={12} fill="none" />
      <path d="M 610,470 L 680,470 L 670,500 L 620,500 Z" fill="#2b2f3a" stroke={INK} strokeWidth={5} />
      <circle cx={645} cy={506} r={12} fill="#ffe2a6" />
      <Cone x={645} y={505} w0={50} w1={1000} y1={1320} op={0.6} />
      <Pool x={700} y={1290} rx={560} ry={70} op={0.8} />
    </g>
  );
};

const HALL_FLOOR = 1240;
const Hall: React.FC<{ f: number; spots: [number, number][] }> = ({ f, spots }) => (
  <g>
    <rect width={VW} height={VH} fill="#0e111b" />
    {Array.from({ length: 12 }, (_, k) => <rect key={k} x={k * 220 + 30} y={140} width={160} height={HALL_FLOOR - 220} rx={10} fill="none" stroke="#141826" strokeWidth={6} />)}
    <rect y={HALL_FLOOR} width={VW} height={VH - HALL_FLOOR} fill="#151926" />
    <line x1={0} y1={HALL_FLOOR} x2={VW} y2={HALL_FLOOR} stroke={INK} strokeWidth={8} />
    {spots.map(([x, k], i) => (
      <g key={i}>
        <Cone x={x} y={0} w0={140} w1={900} y1={HALL_FLOOR + 60} id="coneWarm" op={0.55 * k} />
        <Pool x={x} y={HALL_FLOOR + 10} rx={480} ry={60} op={0.8 * k} />
      </g>
    ))}
    <Motes f={f} n={24} seed="hall" x0={200} x1={VW - 200} y0={200} y1={1200} op={0.3} />
  </g>
);

const CUBBY_X = [620, 1020, 1420, 1820];
const Locker: React.FC<{ f: number; lamps: number[] }> = ({ f, lamps }) => (
  <g>
    <rect width={VW} height={VH} fill="#141823" />
    {Array.from({ length: 22 }, (_, k) => <line key={k} x1={k * 120} y1={0} x2={k * 120} y2={1180} stroke="#171c28" strokeWidth={3} />)}
    {Array.from({ length: 10 }, (_, k) => <line key={k} x1={0} y1={k * 120} x2={VW} y2={k * 120} stroke="#171c28" strokeWidth={3} />)}
    {CUBBY_X.map((cx, i) => (
      <g key={i}>
        <rect x={cx - 170} y={380} width={340} height={720} rx={10} fill={mix("#1f2430", "#3a3326", lamps[i] * 0.6)} stroke={INK} strokeWidth={7} />
        <rect x={cx - 150} y={980} width={300} height={100} fill={mix("#2a2620", "#4b3d2a", lamps[i] * 0.6)} stroke={INK} strokeWidth={5} />
        <line x1={cx - 150} y1={470} x2={cx + 150} y2={470} stroke="#6f7480" strokeWidth={7} />
        <Shirt x={cx} y={470} s={1.15} empty={i === 3} col={mix("#6e6230", "#f6c42d", lamps[i])} trim={mix("#2d4636", "#169b52", lamps[i])} />
        <path d={`M ${cx},0 L ${cx},300`} stroke={INK} strokeWidth={5} />
        <path d={`M ${cx - 40},300 L ${cx + 40},300 L ${cx + 26},330 L ${cx - 26},330 Z`} fill="#2b2f3a" stroke={INK} strokeWidth={5} />
        <circle cx={cx} cy={336} r={13} fill={mix("#4a4e5a", "#ffe2a6", lamps[i])} />
        <Cone x={cx} y={334} w0={60} w1={520} y1={1300} op={0.6 * lamps[i]} />
      </g>
    ))}
    <rect x={300} y={1140} width={1900} height={40} rx={10} fill="#5a4330" stroke={INK} strokeWidth={6} />
    <rect y={1200} width={VW} height={VH - 1200} fill="#191d28" />
    <line x1={0} y1={1200} x2={VW} y2={1200} stroke={INK} strokeWidth={8} />
  </g>
);

// ---------- shared shot pieces ----------
// a penalty: you at the spot on the left, the goal on the right. kickAt = frame of the strike; scoreAt = ball in the net.
const Penalty: React.FC<{ F: number; kickAt: number; scoreAt: number; kit: Kit; crowd: string[]; screen?: React.ReactNode; f0: number; celebrate?: boolean }> = ({ F, kickAt, scoreAt, kit, crowd, screen, f0, celebrate = true }) => {
  const hx = lerp(560, 760, eio(ramp(F, kickAt - 14, kickAt))), spot: [number, number] = [930, 1262];
  const flight = ramp(F, kickAt, scoreAt), inNet = F >= scoreAt;
  const gx = 1700, gy = 1090, target: [number, number] = [gx + 470, gy - 190];
  const bx = lerp(spot[0], target[0], eout(flight)), by = lerp(spot[1], target[1], eout(flight)) - Math.sin(flight * Math.PI) * 90;
  const br = lerp(24, 15, flight);
  const bulge = inNet ? Math.exp(-(F - scoreAt) / 9) * Math.abs(Math.cos((F - scoreAt) * 0.5)) : 0;
  const dive = eio(ramp(F, kickAt + 1, kickAt + 12));
  const kick = F >= kickAt - 6 && F < kickAt + 10 ? keys(F, [[kickAt - 6, -35], [kickAt, 70], [kickAt + 10, 20]]) : undefined;
  const up = celebrate && F > scoreAt + 4;
  const cheer = ramp(F, scoreAt, scoreAt + 6);
  return (
    <g>
      <Stadium f={F} crowd={crowd} tower={1500} cheer={cheer} flashes={0.08 + 0.7 * cheer} screen={screen} />
      <ellipse cx={spot[0]} cy={spot[1] + 6} rx={16} ry={6} fill="#f2f6ee" opacity={0.8} />
      <Goal x={gx} y={gy} s={1} bulge={bulge} bx={target[0] - gx} by={target[1] - gy}
        inside={inNet ? <Ball x={target[0] - gx + 10} y={target[1] - gy + Math.min(160, (F - scoreAt) * 9)} r={15} rot={F * 5} /> : null} />
      <Turn x={gx + 300} y={gy} a={-72 * dive}>
        <Figure x={gx + 300 - 160 * dive} y={gy} s={0.9} coat={GK} mood={dive > 0.5 ? "surprised" : "neutral"} look={[-10, 0]} blink={blinkAt(F, 30)} facing={-1} armL={lerp(-40, -150, dive)} armR={lerp(40, 160, dive)} />
      </Turn>
      {!inNet && <Ball x={F < kickAt ? spot[0] : bx} y={F < kickAt ? spot[1] - 22 : by} r={br} rot={F * 16} shadowY={F < kickAt ? spot[1] : undefined} />}
      <Ney x={hx} y={GROUND} s={1.25} kit={kit} f={F - f0} mood={up ? "happy" : "neutral"} look={up ? [10, -12] : [12, -2]} blink={blinkAt(F, 31)}
        walk={F > kickAt - 14 && F < kickAt - 4 ? F * 0.5 : undefined} legR={kick} legL={kick !== undefined ? -10 : undefined}
        armL={up ? -160 : kick !== undefined ? 40 : -12} elbowL={up ? 20 : 0} armR={up ? 165 : kick !== undefined ? -40 : 12} elbowR={up ? -20 : 0}
        bob={up ? 8 * Math.abs(Math.sin((F - scoreAt) * 0.35)) : 0} />
    </g>
  );
};

// ---------- the shots ----------
const SHOTS: ShotDef[] = [
  // A1 · você tem onze anos e uma bola na areia de São Vicente
  { from: 0, to: C.A2, z0: 1.0, z1: 1.07, fx: 1250, fy: 1000, render: (f) => {
    const P = 20, ph = (f % P) / P, d = Math.min(ph, 1 - ph);
    const by = 1160 - Math.sin(ph * Math.PI) * 250;
    return (
      <g>
        <Beach f={f} />
        <Ney x={1100} y={1250} s={1.0} kit="kid" kid f={f} mood="happy" look={[10, by < 1000 ? -14 : -4]} blink={blinkAt(f, 1)} legR={10 + 44 * clamp01(1 - d * 7)} armL={-34} armR={30} />
        <Ball x={1214} y={by} r={22} rot={f * 14} shadowY={1252} />
      </g>
    );
  } },
  // A2 · seu nome? Neymar Júnior. (close-up: the kid catches the ball and smiles at you)
  { from: C.A2, to: C.A3, z0: 1.0, z1: 1.06, fx: 1650, fy: 820, render: (f) => {
    const F = f + C.A2;
    const caught = F >= 158;
    const ph = ((F - C.A2) % 26) / 26, by = 1300 - Math.sin(ph * Math.PI) * 560;
    return (
      <g>
        <BeachBG f={F} k={1.6} cx={1250} cy={900} />
        <Ney x={1650} y={1990} s={2.9} kit="kid" kid f={F} mood={caught ? "happy" : "neutral"} look={caught ? [0, 0] : [8, by < 900 ? -16 : -2]} blink={blinkAt(F, 2)}
          armR={caught ? 62 : 20} elbowR={caught ? 50 : 0} holdR={caught ? <g transform="translate(0 -30)"><Ball x={0} y={0} r={26} /></g> : undefined} />
        {!caught && <Ball x={1830} y={by} r={60} rot={F * 9} />}
      </g>
    );
  } },
  // A3 · o Santos abre a porta (a black-and-white gate swings open onto the club's lights)
  { from: C.A3, to: C.A4, z0: 1.0, z1: 1.1, fx: GATE_X, fy: 900, render: (f) => {
    const F = f + C.A3;
    const open = eio(ramp(F, 230, 252));
    const wk = ramp(F, 212, 262);
    return (
      <g>
        <Gate f={F} open={open} />
        <Ney x={lerp(620, 1120, eio(wk))} y={GROUND} s={1.0} kit="kid" kid f={F} walk={wk > 0 && wk < 1 ? F * 0.32 : undefined} mood={open > 0.3 ? "surprised" : "neutral"} look={[10, -6]} blink={blinkAt(F, 3)} />
      </g>
    );
  } },
  // A4 · aos dezessete, você estreia no Pacaembu
  { from: C.A4, to: C.A5, z0: 1.0, z1: 1.06, fx: 1100, fy: 900, render: (f) => {
    const F = f + C.A4;
    const run = ramp(F, 282, 326);
    return (
      <g>
        <Stadium f={F} crowd={CROWD_SANTOS} tower={1100} cheer={ramp(F, 310, 320) * 0.8} flashes={0.15 + 0.75 * ramp(F, 310, 318)} />
        <Ney x={lerp(-120, 1060, eout(run))} y={GROUND} s={1.25} kit="santos" f={F} walk={run > 0 && run < 0.97 ? F * 0.46 : undefined} mood={F > 326 ? "happy" : "neutral"} look={F > 326 ? [6, -16] : [10, -2]} blink={blinkAt(F, 4)}
          armL={F > 330 ? -150 : undefined} armR={F > 330 ? 150 : undefined} elbowL={F > 330 ? 20 : 0} elbowR={F > 330 ? -20 : 0} />
      </g>
    );
  } },
  // A5 · dois anos depois, levanta a Libertadores
  { from: C.A5, to: C.A6, z0: 1.0, z1: 1.07, fx: 1280, fy: 820, render: (f) => {
    const F = f + C.A5;
    const lift = eio(ramp(F, 392, 404));
    const hx = 1280, s = 1.5, shY = -282;
    const cupY = GROUND + lerp(shY + 120, shY - 122, lift) * s;
    return (
      <g>
        <Stadium f={F} crowd={CROWD_SANTOS} tower={1280} cheer={0.3 + 0.7 * ramp(F, 400, 408)} flashes={0.2 + 0.7 * ramp(F, 400, 406)} />
        <Ney x={hx} y={GROUND} s={s} kit="santos" f={F} mood={lift > 0.5 ? "happy" : "neutral"} look={lift > 0.5 ? [0, -14] : [6, -4]} blink={blinkAt(F, 5)}
          armL={lerp(40, -172, lift)} elbowL={lerp(70, 8, lift)} armR={lerp(40, 172, lift)} elbowR={lerp(70, -8, lift)} />
        <Cup x={hx + lerp(70, 0, lift)} y={cupY} s={1.25} />
        <Glint x={hx - 30} y={cupY - 120} t={ramp(F, 404, 422)} r={60} />
        <ConfettiBurst t={F - 402} x={hx} y={500} cols={["#f2f1ec", "#1b1b20", "#cfd4dc"]} n={90} />
      </g>
    );
  } },
  // A6 · a primeira do clube desde Pelé (behind you, a sepia memory of an old champion lifting the same cup)
  { from: C.A6, to: C.A7, z0: 1.0, z1: 1.06, fx: 1500, fy: 700, render: (f) => {
    const F = f + C.A6;
    const g = eio(ramp(F, 474, 494));
    const s = 2.6, hx = 1820, hy = 1820;
    return (
      <g>
        <StadiumBG f={F} crowd={CROWD_SANTOS} k={1.6} cx={1280} cy={760} tower={1280} cheer={0.4} flashes={0.3} />
        <ConfettiRain f={F} cols={["#f2f1ec", "#1b1b20", "#cfd4dc"]} n={30} />
        <Ghost op={0.42 * g} f={F} x={860} y={2050} s={3.4} coat={GHOST} hair="none" mood="happy" look={[0, -12]} armL={-172} elbowL={8} armR={172} elbowR={-8} />
        {g > 0.01 && <g opacity={0.42 * g} filter="url(#sepia)"><Cup x={860} y={2050 + (-282 - 122) * 3.4} s={2.8} col="#d8c9a6" /></g>}
        <Ney x={hx} y={hy} s={s} kit="santos" f={F} mood="happy" look={F > 480 ? [-14, -6] : [0, -12]} blink={blinkAt(F, 6)} armL={-172} elbowL={8} armR={172} elbowR={-8} />
        <Cup x={hx} y={hy + (-282 - 122) * s} s={2.1} />
      </g>
    );
  } },
  // A7 · aí vem o Barcelona (a night flight across the ocean)
  { from: C.A7, to: C.A8, z0: 1.0, z1: 1.05, fx: 1800, fy: 700, render: (f) => {
    const F = f + C.A7, t = ramp(F, C.A7, C.A8);
    const px = lerp(300, 2050, t), py = lerp(640, 520, t);
    return (
      <g>
        <Sky f={F} />
        <path d={`M ${px - 120},${py + 2} L ${Math.max(-100, px - 1400)},${py + 90}`} stroke="#e9eefb" strokeWidth={8} opacity={0.22} strokeLinecap="round" />
        <Plane x={px} y={py} s={1.9} f={F} />
      </g>
    );
  } },
  // A8 · em Berlim, você faz o último gol da final da Champions
  { from: C.A8, to: C.A9, z0: 1.0, z1: 1.07, fx: 1700, fy: 950, render: (f) => {
    const F = f + C.A8;
    const run = ramp(F, 562, 590), hx = lerp(420, 980, eout(run));
    const gx = 1700, gy = 1090, target: [number, number] = [gx + 200, gy - 160];
    const kickAt = 593, scoreAt = 612;
    const flight = ramp(F, kickAt, scoreAt), inNet = F >= scoreAt;
    const foot: [number, number] = [hx + 150, 1262];
    const dribX = hx + 120 + Math.sin(F * 0.5) * 16;
    const bx = F < kickAt ? dribX : lerp(foot[0], target[0], eout(flight)), by = F < kickAt ? 1262 - 22 - Math.abs(Math.sin(F * 0.5)) * 18 : lerp(foot[1] - 22, target[1], eout(flight)) - Math.sin(flight * Math.PI) * 80;
    const bulge = inNet ? Math.exp(-(F - scoreAt) / 9) * Math.abs(Math.cos((F - scoreAt) * 0.5)) : 0;
    const dive = eio(ramp(F, kickAt + 2, kickAt + 14));
    const kick = F >= kickAt - 6 && F < kickAt + 10 ? keys(F, [[kickAt - 6, -35], [kickAt, 70], [kickAt + 10, 20]]) : undefined;
    const up = F > 626;
    const cheer = ramp(F, scoreAt, scoreAt + 8);
    return (
      <g>
        <Stadium f={F} crowd={CROWD_BERLIN} tower={1500} cheer={cheer} flashes={0.1 + 0.8 * cheer} />
        <Goal x={gx} y={gy} bulge={bulge} bx={target[0] - gx} by={target[1] - gy} inside={inNet ? <Ball x={target[0] - gx + 10} y={target[1] - gy + Math.min(150, (F - scoreAt) * 9)} r={15} rot={F * 5} /> : null} />
        <Turn x={gx + 300} y={gy} a={72 * dive}>
          <Figure x={gx + 300 + 150 * dive} y={gy} s={0.9} coat={GK} mood={dive > 0.5 ? "surprised" : "worried"} look={[-10, 0]} blink={blinkAt(F, 32)} facing={-1} armL={lerp(-40, -150, dive)} armR={lerp(40, 160, dive)} />
        </Turn>
        {!inNet && <Ball x={bx} y={by} r={lerp(24, 15, flight)} rot={F * 16} shadowY={F < kickAt ? 1264 : undefined} />}
        <Ney x={hx} y={GROUND} s={1.2} kit="barca" f={F} walk={run > 0 && run < 1 ? F * 0.5 : undefined} legR={kick} legL={kick !== undefined ? -10 : undefined}
          mood={up ? "happy" : "neutral"} look={up ? [8, -14] : [12, -2]} blink={blinkAt(F, 7)}
          armL={up ? -160 : kick !== undefined ? 40 : undefined} elbowL={up ? 20 : 0} armR={up ? 165 : kick !== undefined ? -40 : undefined} elbowR={up ? -20 : 0} bob={up ? 8 * Math.abs(Math.sin((F - 626) * 0.35)) : 0} />
        <ConfettiBurst t={F - 641} x={1280} y={420} cols={["#1d4aa0", "#a3123a", "#e8c547", "#f2f1ec"]} n={100} spread={60} />
      </g>
    );
  } },
  // A9 · mas na Copa em casa... um joelho nas suas costas
  { from: C.A9, to: C.A10, z0: 1.0, z1: 1.08, fx: 1350, fy: 900, render: (f) => {
    const F = f + C.A9, G = 1190;
    const jump = Math.sin(clamp01(ramp(F, 732, 760)) * Math.PI) * 130;
    const fall = eio(ramp(F, 758, 780));
    const hit = F >= 751;
    const ox = lerp(520, 1150, eio(ramp(F, 700, 751))), oj = Math.sin(clamp01(ramp(F, 736, 764)) * Math.PI) * 120;
    const ballY = keys(F, [[686, 300], [751, 900], [790, 1150]]), ballX = keys(F, [[686, 2000], [751, 1480], [790, 1700]]);
    return (
      <g>
        <Stadium f={F} crowd={CROWD_BRASIL} tower={1350} cheer={F < 751 ? 0.5 : 0} flashes={F < 751 ? 0.3 : 0.05} />
        <Ball x={ballX} y={ballY} r={24} rot={F * 10} shadowY={1172} />
        <Turn x={1350} y={G} a={88 * fall}>
          <Ney x={1350} y={G - jump * (1 - fall)} s={1.25} kit="brasil" f={F} mood={hit ? "surprised" : "neutral"} look={hit ? [-6, -8] : [10, -16]} blink={hit ? 1 : blinkAt(F, 8)}
            headTilt={hit ? -16 * (1 - fall) : 0} legL={jump > 20 ? -30 : undefined} legR={jump > 20 ? 34 : undefined}
            armL={hit ? -150 : jump > 20 ? -60 : -12} armR={hit ? 150 : jump > 20 ? 60 : 12} />
        </Turn>
        <Figure x={ox} y={G - oj} s={1.25} coat={RIVAL14} mood="neutral" look={[12, -8]} blink={blinkAt(F, 33)} legR={oj > 30 ? 96 : undefined} legL={oj > 30 ? -20 : undefined} walk={F < 736 ? F * 0.5 : undefined} armL={-40} armR={40} />
      </g>
    );
  } },
  // A10 · vértebra fraturada (the X-ray: one vertebra cracks)
  { from: C.A10, to: C.A11, z0: 1.0, z1: 1.08, fx: 1610, fy: 700, render: (f) => {
    const F = f + C.A10;
    return (
      <g>
        <XrayRoom f={F} crack={eio(ramp(F, 818, 832))} />
        <Figure x={2250} y={GROUND} s={1.3} facing={-1} coat="#ffffff" labCoat glasses hair="tuft" mood="worried" look={[-12, -6]} blink={blinkAt(F, 34)} armR={keys(F, [[804, 20], [816, 120]])} elbowR={-10} />
        <Ney x={640} y={GROUND} s={1.3} kit="brasil" f={F} mood="worried" look={[14, -10]} sweat={eio(ramp(F, 826, 840))} blink={blinkAt(F, 9)} />
      </g>
    );
  } },
  // A11 · você fica fora do sete a um (on the sofa in a back brace, the TV the only light)
  { from: C.A11, to: C.A12, z0: 1.0, z1: 1.06, fx: 1500, fy: 800, render: (f) => {
    const F = f + C.A11;
    return (
      <g>
        <TvRoom f={F} score={pop(F, 882, 10)} />
        <Turn x={1300} y={985} a={-90}>
          <Ney x={1300} y={985} s={1.15} kit="brasil" brace f={F} mood="sad" look={[-8, 10]} blink={blinkAt(F, 10)} armL={-6} armR={6} />
        </Turn>
      </g>
    );
  } },
  // A12 · dois anos depois, no Maracanã, o último pênalti é seu...
  { from: C.A12, to: C.A13, z0: 1.0, z1: 1.12, fx: 1300, fy: 1000, render: (f) => <Penalty F={f + C.A12} f0={C.A12} kickAt={1027} scoreAt={1040} kit="brasil" crowd={CROWD_BRASIL} /> },
  // A13 · Ouro.
  { from: C.A13, to: C.A14, z0: 1.0, z1: 1.06, fx: 1760, fy: 760, render: (f) => {
    const F = f + C.A13;
    return (
      <g>
        <StadiumBG f={F} crowd={CROWD_BRASIL} k={1.7} cx={1280} cy={760} tower={1280} cheer={1} flashes={0.6} />
        <ConfettiRain f={F} cols={[GOLD, "#f6c42d", "#169b52", "#fbfbf8"]} n={46} />
        <Ney x={1760} y={1900} s={3.4} kit="brasil" f={F - C.A13} medal={eout(ramp(F, 1056, 1066))} tears={0.5} mood="happy" look={[-4, -6]} blink={blinkAt(F, 11)} />
        <Glint x={1730} y={1900 + (-282 + 80) * 3.4} t={ramp(F, 1066, 1084)} r={70} />
      </g>
    );
  } },
  // A14 · Paris paga duzentos e vinte e dois milhões de euros (bundles rain into a pile beside you)
  { from: C.A14, to: C.A15, z0: 1.0, z1: 1.07, fx: 1200, fy: 900, render: (f) => {
    const F = f + C.A14;
    const pile: React.ReactNode[] = [];
    const ROWS = [6, 5, 5, 4, 3, 2];
    let k = 0;
    ROWS.forEach((nr, r) => {
      for (let c = 0; c < nr; c++, k++) {
        const t0 = 1108 + k * 2.6, land = eout(ramp(F, t0, t0 + 9));
        if (F < t0) continue;
        const x = 1520 + (c - (nr - 1) / 2) * 150 + (r % 2) * 30, y = 1228 - r * 34;
        pile.push(<Bundle key={k} x={x} y={lerp(-120, y, land)} rot={lerp(rr(k, "brot") * 80 - 40, rr(k, "br") * 8 - 4, land)} />);
      }
    });
    return (
      <g>
        <Paris f={F} />
        {pile}
        <Ney x={820} y={GROUND} s={1.3} kit="psg" f={F} mood={F < 1112 ? "neutral" : F < 1150 ? "surprised" : "happy"} look={[12, F < 1150 ? -14 : -4]} blink={blinkAt(F, 12)} />
      </g>
    );
  } },
  // A15 · a transferência mais cara da história (your stack towers over the old record: 222 vs 105, to scale)
  { from: C.A15, to: C.A16, z0: 1.0, z1: 1.06, fx: 1400, fy: 760, render: (f) => {
    const F = f + C.A15;
    const grow = Math.floor(lerp(10, 21.99, eio(ramp(F, 1200, 1244))));
    const old = Array.from({ length: 10 }, (_, i) => <Bundle key={i} x={840 + (i % 2) * 6} y={HALL_FLOOR - 17 - i * 34} s={1.2} dim={0.65} />);
    const mine = Array.from({ length: grow }, (_, i) => <Bundle key={i} x={1500 + (i % 2) * 6 - (i % 3) * 3} y={HALL_FLOOR - 17 - i * 34} s={1.2} />);
    return (
      <g>
        <Hall f={F} spots={[[840, 0.25], [1600, 1]]} />
        <g opacity={0.45}><Figure x={560} y={HALL_FLOOR} s={1.2} coat="#6c7384" hair="none" mood="neutral" look={[10, -6]} blink={blinkAt(F, 35)} /></g>
        {old}{mine}
        <Motes f={F} n={16} seed="dust" x0={1350} x1={1650} y0={400} y1={1240} op={0.5} />
        <Ney x={1880} y={HALL_FLOOR} s={1.3} kit="psg" facing={-1} f={F} mood={F > 1236 ? "happy" : "surprised"} look={[-8, -16]} blink={blinkAt(F, 13)} />
      </g>
    );
  } },
  // A16 · em 2023, você passa Pelé em gols oficiais pela Seleção (two tubes of balls: 77 and yours, filling to 79)
  { from: C.A16, to: C.A17, z0: 1.0, z1: 1.06, fx: 1280, fy: 760, render: (f) => {
    const F = f + C.A16;
    const R = 10, ST = 22, TUBE_W = 2 * ST + 20;
    const pos = (n: number, tx: number): [number, number] => [tx + ((n % 2) - 0.5) * ST, HALL_FLOOR - 18 - R - Math.floor(n / 2) * ST];
    const drops = [1284, 1292, 1299, 1305, 1311, 1316, 1321, 1326, 1331];
    const base = 70;
    const tube = (tx: number, n: number, glowLast = false, gold = 0) => (
      <g>
        <rect x={tx - TUBE_W / 2} y={300} width={TUBE_W} height={HALL_FLOOR - 300} rx={18} fill="#1a2233" opacity={0.55} stroke="#9fb3cc" strokeWidth={5} />
        {Array.from({ length: n }, (_, i) => { const [x, y] = pos(i, tx); return <Ball key={i} x={x} y={y} r={R} rot={i * 37} glow={glowLast && i === n - 1 ? gold : 0} />; })}
        <rect x={tx - TUBE_W / 2 + 8} y={312} width={10} height={HALL_FLOOR - 340} rx={5} fill="#ffffff" opacity={0.12} />
      </g>
    );
    const landed = drops.filter((d) => F >= d + 6).length, falling = drops.findIndex((d) => F >= d && F < d + 6);
    const myN = base + landed;
    const [lx, ly] = pos(76, 960);
    const passed = F >= 1331 + 6;
    const fallBall = falling >= 0 ? (() => { const [x, y] = pos(base + falling, 1540); return <Ball x={x} y={lerp(260, y, eio(ramp(F, drops[falling], drops[falling] + 6)))} r={R} rot={F * 20} />; })() : null;
    return (
      <g>
        <Hall f={F} spots={[[960, passed ? 0.35 : 0.8], [1540, passed ? 1 : 0.55]]} />
        <Ghost op={0.4} f={F} x={700} y={HALL_FLOOR} s={1.25} coat={GHOST} hair="none" mood="neutral" look={[10, -10]} blink={blinkAt(F, 36)} />
        {tube(960, 77)}
        {tube(1540, myN, true, passed ? 1 : 0)}
        {fallBall}
        <line x1={960 - 60} y1={ly - R - 2} x2={1540 + 60} y2={ly - R - 2} stroke="#ffe2a6" strokeWidth={4} strokeDasharray="14 10" opacity={0.7} />
        <Glint x={1540} y={pos(78, 1540)[1]} t={ramp(F, 1336, 1356)} r={60} />
        <Ney x={1830} y={HALL_FLOOR} s={1.3} kit="brasil" facing={-1} f={F} mood={passed ? "happy" : "neutral"} look={[-10, passed ? -14 : -8]} blink={blinkAt(F, 14)}
          armL={passed && F > 1380 ? -150 : undefined} armR={passed && F > 1380 ? 155 : undefined} elbowL={passed && F > 1380 ? 20 : 0} elbowR={passed && F > 1380 ? -20 : 0} />
        {passed && <circle cx={1540} cy={ly} r={260} fill="url(#goldGlow)" opacity={0.25 + 0.2 * ramp(F, 1378, 1390)} style={{ mixBlendMode: "screen" }} />}
      </g>
    );
  } },
  // A17 · semanas depois, o joelho rompe
  { from: C.A17, to: C.A18, z0: 1.0, z1: 1.07, fx: 1300, fy: 950, render: (f) => {
    const F = f + C.A17, G = 1190;
    const run = ramp(F, 1407, 1450), hx = lerp(2100, 1360, run);
    const fall = eio(ramp(F, 1449, 1462));
    const down = F >= 1452;
    return (
      <g>
        <Stadium f={F} crowd={CROWD_URU} tower={1500} light={0.75} cheer={0.2} flashes={0.05} mist={1} />
        <Ball x={keys(F, [[1407, hx - 120], [1449, 1240], [1491, 760]])} y={1150} r={24} rot={-F * 12} shadowY={1172} />
        <Turn x={hx} y={G} a={-84 * fall}>
          <Ney x={hx} y={G} s={1.25} kit="brasil" facing={-1} f={F} walk={F < 1449 ? F * 0.5 : undefined} mood={down ? "sad" : "neutral"} look={down ? [4, 10] : [12, -2]} blink={down ? 0.4 : blinkAt(F, 15)}
            armL={down ? 120 : undefined} elbowL={down ? 40 : 0} armR={down ? 130 : undefined} elbowR={down ? 30 : 0} legR={down ? 40 : undefined} />
        </Turn>
      </g>
    );
  } },
  // A18 · você volta pra casa. Pro Santos. (the same gate, opening again)
  { from: C.A18, to: C.A19, z0: 1.0, z1: 1.09, fx: GATE_X, fy: 900, render: (f) => {
    const F = f + C.A18;
    const open = eio(ramp(F, 1510, 1538));
    const wk = ramp(F, 1491, 1556);
    return (
      <g>
        <Gate f={F} open={open} />
        <Ney x={lerp(300, 1120, eio(wk))} y={GROUND} s={1.25} kit="santos" f={F} walk={wk > 0 && wk < 1 ? F * 0.3 : undefined} mood={open > 0.4 ? "happy" : "neutral"} look={[10, -6]} blink={blinkAt(F, 16)} />
      </g>
    );
  } },
  // A19 · em 2026, sua quarta Copa (four cubbies light up; you step under the fourth)
  { from: C.A19, to: C.A20, z0: 1.0, z1: 1.06, fx: 1300, fy: 800, render: (f) => {
    const F = f + C.A19;
    const lamps = [eio(ramp(F, 1582, 1588)), eio(ramp(F, 1593, 1599)), eio(ramp(F, 1604, 1610)), eio(ramp(F, 1630, 1636))];
    const wk = ramp(F, 1598, 1630);
    return (
      <g>
        <Locker f={F} lamps={lamps} />
        <Ney x={lerp(2450, 1820, eio(wk))} y={GROUND} s={1.3} kit="brasil" facing={-1} f={F} walk={wk > 0 && wk < 1 ? F * 0.3 : undefined} mood={F > 1640 ? "neutral" : "neutral"} look={F > 1636 ? [0, -2] : [-10, -6]} blink={blinkAt(F, 17)} />
      </g>
    );
  } },
  // A20a · um pênalti, o gol oitenta... (the stadium screen shows 80)
  { from: C.A20, to: C.A20b, z0: 1.0, z1: 1.07, fx: 1300, fy: 900, render: (f) => {
    const F = f + C.A20;
    const k80 = pop(F, 1704, 12);
    const screen = (
      <g>
        <rect x={1980} y={300} width={420} height={250} rx={14} fill="#0d111c" stroke={INK} strokeWidth={8} />
        {k80 > 0.01 && <text x={2190} y={500} textAnchor="middle" style={{ fontFamily: CAPTION_FONT, fontWeight: 800 }} fontSize={190 * k80} fill="#f6c42d">80</text>}
        <rect x={1980} y={300} width={420} height={250} rx={14} fill="#f6c42d" opacity={0.08 * k80} />
      </g>
    );
    return <Penalty F={F} f0={C.A20} kickAt={1674} scoreAt={1688} kit="brasil" crowd={CROWD_WC} screen={screen} />;
  } },
  // A20b · ...e a eliminação (they celebrate; you sink to your knees)
  { from: C.A20b, to: C.A21, z0: 1.0, z1: 1.06, fx: 1200, fy: 950, render: (f) => {
    const F = f + C.A20b;
    const kneel = eio(ramp(F, 1752, 1764));
    const jumpA = Math.abs(Math.sin((F - 1750) * 0.22)) * 60 * ramp(F, 1750, 1756), jumpB = Math.abs(Math.sin((F - 1750) * 0.22 + 1.4)) * 60 * ramp(F, 1750, 1756);
    return (
      <g>
        <Stadium f={F} crowd={CROWD_WC} tower={1300} light={lerp(1, 0.55, ramp(F, 1750, 1770))} cheer={0.5 * ramp(F, 1750, 1756)} flashes={0.15} />
        <Figure x={1820} y={GROUND - jumpA} s={1.2} coat={RIVAL26} facing={-1} mood="happy" look={[-6, -12]} blink={blinkAt(F, 37)} armL={-160} elbowL={20} armR={160} elbowR={-20} />
        <Figure x={2150} y={GROUND - jumpB} s={1.2} coat={RIVAL26} mood="happy" look={[6, -12]} blink={blinkAt(F, 38)} armL={-150} elbowL={20} armR={165} elbowR={-20} />
        <Ney x={1000} y={GROUND + 138 * kneel} s={1.25} kit="brasil" f={F} mood={F > 1752 ? "sad" : "surprised"} look={F > 1752 ? [0, 12] : [14, -6]} blink={blinkAt(F, 18)}
          legL={kneel > 0.05 ? lerp(0, -92, kneel) : undefined} legR={kneel > 0.05 ? lerp(0, -88, kneel) : undefined} headTilt={6 * kneel} armL={-14} armR={14} />
      </g>
    );
  } },
  // A21 · Tentei... agora acabou.
  { from: C.A21, to: C.A22, z0: 1.0, z1: 1.07, fx: 1760, fy: 760, render: (f) => {
    const F = f + C.A21;
    return (
      <g>
        <StadiumBG f={F} crowd={CROWD_WC} k={1.7} cx={1280} cy={760} tower={1280} light={0.55} flashes={0.08} dim={0.25} />
        <Ney x={1760} y={1900} s={3.4} kit="brasil" f={F} tears={1} mood="sad" look={F > 1838 ? [0, 12] : [-6, 0]} headTilt={F > 1838 ? 5 : 0} blink={blinkAt(F, 19)} />
      </g>
    );
  } },
  // A22a · e pra você... qual foi o maior momento do Neymar? (back on the beach: you watch the kid you were)
  { from: C.A22, to: C.A23, z0: 1.0, z1: 1.06, fx: 1100, fy: 1000, render: (f) => {
    const F = f + C.A22;
    const passAt = 1924, arrive = 1952;
    const P = 20, ph = (F % P) / P, d = Math.min(ph, 1 - ph);
    const juggling = F < passAt - 4;
    const roll = ramp(F, passAt, arrive);
    const bx = juggling ? 1614 : lerp(1630, 900, eout(roll)), by = juggling ? 1160 - Math.sin(ph * Math.PI) * 250 : 1228;
    return (
      <g>
        <Beach f={F} sunY={40} />
        <Ney x={700} y={GROUND - 10 + 140} s={1.2} kit="brasil" f={F} legL={86} legR={84} armL={-30} elbowL={-20} armR={40} mood={F > arrive ? "happy" : "neutral"} look={F > 1962 ? [0, 0] : [12, -4]} blink={blinkAt(F, 20)} />
        <Ney x={1500} y={1250} s={1.0} kit="kid" kid f={F} mood="happy" look={juggling ? [10, by < 1000 ? -14 : -4] : [-12, -2]} blink={blinkAt(F, 21)}
          legR={juggling ? 10 + 44 * clamp01(1 - d * 7) : F < passAt + 8 ? 60 : undefined} armL={-34} armR={30} facing={juggling ? 1 : -1} />
        <Ball x={bx} y={by} r={22} rot={juggling ? F * 14 : -roll * 900} shadowY={1252} />
      </g>
    );
  } },
  // A22b · hold on you, smiling, the ball in your hand
  { from: C.A23, to: FILM_FRAMES, z0: 1.0, z1: 1.07, fx: 1720, fy: 760, render: (f) => {
    const F = f + C.A23;
    return (
      <g>
        <BeachBG f={F} k={1.6} cx={1250} cy={900} sunY={40} />
        <Ney x={1720} y={1880} s={3.2} kit="brasil" f={F} mood="happy" look={[0, 0]} blink={blinkAt(F, 22)} armR={58} elbowR={52} holdR={<g transform="translate(0 -30)"><Ball x={0} y={0} r={26} /></g>} />
      </g>
    );
  } },
];

// ---------- camera: handheld drift + damped impact shakes ----------
const KICKS: [number, number][] = [[593, 5], [612, 4], [751, 26], [1027, 4], [1040, 5], [1457, 20], [1674, 4], [1688, 5], [1751, 12]];
const camera = (f: number) => {
  const A = 6;
  let dx = A * (Math.sin(f * 0.071) + 0.6 * Math.sin(f * 0.153 + 1.3) + 0.3 * Math.sin(f * 0.31 + 2));
  let dy = A * 0.8 * (Math.sin(f * 0.063 + 0.7) + 0.6 * Math.sin(f * 0.141 + 2.1) + 0.3 * Math.sin(f * 0.27));
  const rot = 0.2 * Math.sin(f * 0.05 + 0.4);
  for (const [at, amp] of KICKS) {
    const t = f - at;
    if (t >= 0 && t < 30) { const e = amp * Math.exp(-t / 6); dx += e * Math.cos((2 * Math.PI * t) / 5); dy += e * 0.7 * Math.sin((2 * Math.PI * t) / 5 + 0.6); }
  }
  return { dx, dy, rot };
};

// ---------- sound: ambience beds per scene + effects on their picture beats ----------
const BEDS: [number, number, string, number][] = [
  [0, 270, "amb_waves", 0.55], [262, 690, "amb_crowd", 0.5], [514, 562, "amb_city_night", 0.4], [682, 806, "amb_crowd", 0.45],
  [800, 925, "amb_room_tone", 0.7], [917, 1100, "amb_crowd", 0.55], [1093, 1200, "amb_city_night", 0.5], [1191, 1411, "amb_room_tone", 0.6],
  [1403, 1495, "amb_crowd", 0.35], [1487, 1580, "amb_city_night", 0.45], [1573, 1670, "amb_room_tone", 0.6], [1662, 1889, "amb_crowd", 0.5],
  [1881, FILM_FRAMES, "amb_waves", 0.55],
];
const Beds: React.FC = () => (
  <>
    {BEDS.map(([a, b, name, v], k) => (
      <Sequence key={k} from={a} durationInFrames={b - a}>
        <Audio src={LIB(name)} loop volume={(t) => v * interpolate(t, [0, 10, b - a - 10, b - a], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
      </Sequence>
    ))}
  </>
);
const CUTS = [C.A2, C.A3, C.A4, C.A5, C.A6, C.A7, C.A8, C.A9, C.A10, C.A11, C.A12, C.A13, C.A14, C.A15, C.A16, C.A17, C.A18, C.A19, C.A20, C.A20b, C.A21, C.A22, C.A23];
const SFX: Sfx[] = [
  ...CUTS.filter((c) => ![C.A10, C.A21, C.A20b].includes(c)).map((c): Sfx => [c - 3, "sfx_whoosh", 0.16]),
  [40, "sfx_bounce", 0.3], [100, "sfx_bounce", 0.25], [150, "sfx_bounce", 0.3],
  [228, "sfx_gate", 0.4],
  [310, "sfx_crowd_roar", 0.32], [312, "sfx_flash", 0.3],
  [398, "sfx_crowd_roar", 0.42], [401, "sfx_flash", 0.32],
  [476, "sfx_chime", 0.22],
  [515, "sfx_plane", 0.45],
  [592, "sfx_kick", 0.55], [611, "sfx_net", 0.5], [614, "sfx_crowd_roar", 0.5], [642, "sfx_flash", 0.3],
  [749, "sfx_impact", 0.65], [751, "sfx_braam", 0.42], [762, "sfx_crowd_groan", 0.35],
  [818, "sfx_heartbeat", 0.38],
  [855, "sfx_tv", 0.45],
  [975, "sfx_heartbeat", 0.4], [1026, "sfx_kick", 0.55], [1039, "sfx_net", 0.5], [1041, "sfx_crowd_roar", 0.55], [1044, "sfx_flash", 0.3],
  [1056, "sfx_chime", 0.45],
  [1110, "sfx_cash", 0.4], [1128, "sfx_cash", 0.35], [1146, "sfx_cash", 0.35], [1164, "sfx_cash", 0.3],
  [1203, "sfx_cash", 0.3], [1222, "sfx_cash", 0.3],
  [1290, "sfx_ball_drop", 0.25], [1305, "sfx_ball_drop", 0.25], [1316, "sfx_ball_drop", 0.25], [1326, "sfx_ball_drop", 0.28], [1336, "sfx_ball_drop", 0.3], [1337, "sfx_chime", 0.38],
  [1450, "sfx_impact", 0.5], [1456, "sfx_braam", 0.38], [1462, "sfx_crowd_groan", 0.32],
  [1508, "sfx_gate", 0.4],
  [1581, "sfx_locker", 0.25], [1592, "sfx_locker", 0.25], [1603, "sfx_locker", 0.25], [1629, "sfx_locker", 0.3],
  [1673, "sfx_kick", 0.55], [1687, "sfx_net", 0.5], [1689, "sfx_crowd_roar", 0.5], [1704, "sfx_flash", 0.3],
  [1747, "sfx_whistle", 0.4], [1752, "sfx_braam", 0.35], [1756, "sfx_crowd_groan", 0.42],
  [1923, "sfx_kick", 0.22], [1950, "sfx_bounce", 0.22],
];

export const NeymarFilm: React.FC = () => {
  const f = useCurrentFrame();
  const cam = camera(f);
  const fade = Math.max(1 - ramp(f, 0, 10), ramp(f, FILM_FRAMES - 18, FILM_FRAMES - 1));
  const dip = f >= 749 && f < 751 ? 1 : f >= 751 && f < 754 ? 1 - (f - 751) / 3 : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: NIGHT }}>
      <Soundtrack total={FILM_FRAMES} voice={staticFile("projects/neymar/narration.wav")} voiceEnd={VOICE_END} music="music_neymar" musicLen={FILM_FRAMES} sfx={SFX} />
      <Beds />
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <filter id="dof"><feGaussianBlur stdDeviation="7" /></filter>
          <filter id="dof2"><feGaussianBlur stdDeviation="12" /></filter>
          <filter id="sepia"><feColorMatrix type="matrix" values="0.39 0.77 0.19 0 0  0.35 0.69 0.17 0 0  0.27 0.53 0.13 0 0  0 0 0 1 0" /></filter>
          <pattern id="barca" patternUnits="userSpaceOnUse" width="44" height="44"><rect width="22" height="44" fill="#1d4aa0" /><rect x="22" width="22" height="44" fill="#a3123a" /></pattern>
          <linearGradient id="sunset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c1a33" /><stop offset="0.55" stopColor="#5b3552" /><stop offset="1" stopColor="#d9805a" /></linearGradient>
          <radialGradient id="sunGlow"><stop offset="0" stopColor="#ffd59a" stopOpacity="0.75" /><stop offset="1" stopColor="#ffb070" stopOpacity="0" /></radialGradient>
          <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4c3b58" /><stop offset="1" stopColor="#2c2b45" /></linearGradient>
          <linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8c6a55" /><stop offset="1" stopColor="#3e2f2c" /></linearGradient>
          <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#070a14" /><stop offset="1" stopColor="#1a2340" /></linearGradient>
          <linearGradient id="ocean" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1a2440" /><stop offset="1" stopColor="#0a0e1a" /></linearGradient>
          <radialGradient id="moonGlow"><stop offset="0" stopColor="#f1eedf" stopOpacity="0.4" /><stop offset="1" stopColor="#f1eedf" stopOpacity="0" /></radialGradient>
          <linearGradient id="coneWarm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe2a6" stopOpacity="0.55" /><stop offset="1" stopColor="#ffe2a6" stopOpacity="0.05" /></linearGradient>
          <radialGradient id="poolWarm"><stop offset="0" stopColor="#ffe2a6" stopOpacity="0.45" /><stop offset="1" stopColor="#ffe2a6" stopOpacity="0" /></radialGradient>
          <linearGradient id="coneFlood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#eef4ff" stopOpacity="0.42" /><stop offset="1" stopColor="#eef4ff" stopOpacity="0.04" /></linearGradient>
          <radialGradient id="poolFlood"><stop offset="0" stopColor="#eef4ff" stopOpacity="0.32" /><stop offset="1" stopColor="#eef4ff" stopOpacity="0" /></radialGradient>
          <radialGradient id="floodGlow"><stop offset="0" stopColor="#f4f8ff" stopOpacity="0.55" /><stop offset="1" stopColor="#f4f8ff" stopOpacity="0" /></radialGradient>
          <radialGradient id="flashGlow"><stop offset="0" stopColor="#ffffff" stopOpacity="0.9" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
          <radialGradient id="goldGlow"><stop offset="0" stopColor="#ffd56b" stopOpacity="0.8" /><stop offset="1" stopColor="#ffd56b" stopOpacity="0" /></radialGradient>
          <radialGradient id="redGlow"><stop offset="0" stopColor="#ff4d4d" stopOpacity="0.7" /><stop offset="1" stopColor="#ff4d4d" stopOpacity="0" /></radialGradient>
          <radialGradient id="xrayGlow"><stop offset="0" stopColor="#cfe6ff" stopOpacity="0.3" /><stop offset="1" stopColor="#cfe6ff" stopOpacity="0" /></radialGradient>
          <linearGradient id="xrayFilm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1e3550" /><stop offset="1" stopColor="#0f1d30" /></linearGradient>
          <linearGradient id="inside" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff8e8" /><stop offset="1" stopColor="#ffe2a6" /></linearGradient>
          <radialGradient id="insideGlow"><stop offset="0" stopColor="#ffffff" stopOpacity="0.7" /><stop offset="1" stopColor="#fff2d0" stopOpacity="0" /></radialGradient>
          <linearGradient id="spill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff2d0" stopOpacity="0.6" /><stop offset="1" stopColor="#fff2d0" stopOpacity="0" /></linearGradient>
          <linearGradient id="tvBeam" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor="#bcd8ff" stopOpacity="0.55" /><stop offset="1" stopColor="#bcd8ff" stopOpacity="0" /></linearGradient>
          <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff2cc" stopOpacity="0.6" /><stop offset="1" stopColor="#fff2cc" stopOpacity="0" /></linearGradient>
          <radialGradient id="vig" cx="0.5" cy="0.5" r="0.75"><stop offset="0.5" stopColor="#03050a" stopOpacity="0" /><stop offset="1" stopColor="#03050a" stopOpacity="0.62" /></radialGradient>
        </defs>
      </svg>
      <AbsoluteFill style={{ transform: `translate(${cam.dx}px, ${cam.dy}px) rotate(${cam.rot}deg) scale(1.035)` }}>
        <Shots f={f} shots={SHOTS} />
        <svg width={VW} height={VH} style={{ position: "absolute", inset: 0 }}><rect width={VW} height={VH} fill="url(#vig)" /></svg>
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: dip }} />
      <Captions f={f} words={WORDS} chunks={CHUNKS} />
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: fade }} />
    </AbsoluteFill>
  );
};
