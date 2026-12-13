import React from "react";
import { CAPTION_FONT, clamp01, eio, INK, lerp, ramp, rnd, VH, VW } from "./kit";

// ---------- helpers ----------
export const rr = (k: number, s: string) => rnd(`${s}-${k}`);
export const Cone: React.FC<{ x: number; y: number; w0: number; w1: number; y1: number; id: string; op?: number; dx?: number }> = ({ x, y, w0, w1, y1, id, op = 1, dx = 0 }) => (
  <path d={`M ${x - w0 / 2},${y} L ${x + w0 / 2},${y} L ${x + dx + w1 / 2},${y1} L ${x + dx - w1 / 2},${y1} Z`} fill={`url(#${id})`} opacity={op} style={{ mixBlendMode: "screen" }} />
);
export const Glow: React.FC<{ x: number; y: number; r: number; id: string; op?: number }> = ({ x, y, r, id, op = 1 }) => (
  <circle cx={x} cy={y} r={r} fill={`url(#${id})`} opacity={op} style={{ mixBlendMode: "screen" }} />
);
export const Motes: React.FC<{ f: number; n: number; seed: string; x0: number; x1: number; y0: number; y1: number; color?: string; op?: number; r?: number; speed?: number }> = ({ f, n, seed, x0, x1, y0, y1, color = "#fff2cf", op = 0.45, r = 3.5, speed = 0.4 }) => (
  <g style={{ mixBlendMode: "screen" }}>
    {Array.from({ length: n }, (_, k) => {
      const h = y1 - y0;
      const y = y1 - ((rr(k, seed + "y") * h + f * speed * (0.5 + rr(k, seed + "s"))) % h);
      const x = x0 + rr(k, seed + "x") * (x1 - x0) + Math.sin(f * 0.03 + k) * 20;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(f * 0.09 + k * 1.7));
      return <circle key={k} cx={x} cy={y} r={r * (0.6 + rr(k, seed + "r"))} fill={color} opacity={op * tw} />;
    })}
  </g>
);
const Tiles: React.FC<{ x0: number; y0: number; x1: number; y1: number; size: number; fill: string; line: string }> = ({ x0, y0, x1, y1, size, fill, line }) => (
  <g>
    <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={fill} />
    {Array.from({ length: Math.ceil((x1 - x0) / size) }, (_, i) => <line key={`v${i}`} x1={x0 + i * size} y1={y0} x2={x0 + i * size} y2={y1} stroke={line} strokeWidth={3} />)}
    {Array.from({ length: Math.ceil((y1 - y0) / size) }, (_, i) => <line key={`h${i}`} x1={x0} y1={y0 + i * size} x2={x1} y2={y0 + i * size} stroke={line} strokeWidth={3} />)}
  </g>
);
// lâmpada nua pendurada (o único ponto de luz do banheiro)
export const flick = (f: number, amount: number) => (amount <= 0 ? 1 : 1 - amount * (rr(Math.floor(f / 2), "flk") > 0.78 ? 0.75 : rr(Math.floor(f / 2), "flk2") * 0.12));

// ---------- props ----------
export const Hammer: React.FC<{ x?: number; y?: number; s?: number; rot?: number }> = ({ x = 0, y = 0, s = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-9} y={-150} width={18} height={180} rx={8} fill="#a8743f" stroke={INK} strokeWidth={5} />
    <rect x={-10} y={-6} width={20} height={40} rx={8} fill="#3a2a22" stroke={INK} strokeWidth={5} />
    <path d="M 34,-174 Q 74,-178 92,-200 Q 80,-160 34,-140 Z" fill="#8f99a4" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    <rect x={-50} y={-178} width={86} height={44} rx={6} fill="#a3acb6" stroke={INK} strokeWidth={5} />
    <rect x={-62} y={-174} width={16} height={36} rx={4} fill="#c7ced6" stroke={INK} strokeWidth={5} />
  </g>
);
export const Phone: React.FC<{ glow?: number }> = ({ glow = 1 }) => (
  <g transform="translate(-6 -70)">
    <rect x={-26} y={-46} width={52} height={92} rx={9} fill="#111317" stroke={INK} strokeWidth={5} />
    <rect x={-20} y={-38} width={40} height={74} rx={4} fill="#9fd2ff" opacity={0.35 + 0.65 * glow} />
  </g>
);
export const Mug: React.FC<{ x: number; y: number; s?: number; rot?: number }> = ({ x, y, s = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <path d="M 26,-44 q 26,0 26,20 q 0,20 -26,20" fill="none" stroke={INK} strokeWidth={7} />
    <path d="M -30,-58 L 30,-58 L 26,0 Q 0,8 -26,0 Z" fill="#e8dcc8" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
  </g>
);
export const Suitcase: React.FC<{ x?: number; y?: number; s?: number }> = ({ x = 0, y = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -22,-150 L -22,-176 L 22,-176 L 22,-150" fill="none" stroke={INK} strokeWidth={7} />
    <rect x={-70} y={-150} width={140} height={150} rx={14} fill="#5b4a6e" stroke={INK} strokeWidth={6} />
    <path d="M -40,-150 L -40,0 M 40,-150 L 40,0" stroke="#3f3250" strokeWidth={6} />
  </g>
);

// ---------- BANHEIRO (plano aberto): a parede de azulejos, a pia, o espelho e a lâmpada ----------
// O espelho mostra a parede de trás, com a porta. refl = o reflexo, desenhado em coordenadas do mundo dentro do recorte do espelho.
export const MIR = { x0: 1016, y0: 216, x1: 1624, y1: 784 };
export const BathWide: React.FC<{
  f: number; bulb?: number; flicker?: number; swing?: number; crack?: number; hammer?: "sink" | "floor" | "none";
  refl?: React.ReactNode; real?: React.ReactNode; door?: number;
}> = ({ f, bulb = 1, flicker = 0, swing = 0, crack = 0, hammer = "sink", refl, real, door = 0 }) => {
  const L = bulb * flick(f, flicker);
  const bx = 1320 + Math.sin((swing * Math.PI) / 180) * 150, by = 150 - (1 - Math.cos((swing * Math.PI) / 180)) * 150;
  return (
    <g>
      <rect width={VW} height={VH} fill="#06080a" />
      <g opacity={0.25 + 0.75 * L}>
        <Tiles x0={0} y0={0} x1={VW} y1={1170} size={92} fill="#20302e" line="#162220" />
        <rect y={1170} width={VW} height={VH - 1170} fill="#171b1d" />
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1={i * 320 - 200} y1={1440} x2={1320 + (i * 320 - 1480) * 0.45} y2={1170} stroke="#101315" strokeWidth={4} />)}
      </g>
      {/* espelho */}
      <rect x={MIR.x0 - 18} y={MIR.y0 - 18} width={MIR.x1 - MIR.x0 + 36} height={MIR.y1 - MIR.y0 + 36} rx={10} fill="#383d43" stroke={INK} strokeWidth={7} />
      <clipPath id="mclipW"><rect x={MIR.x0} y={MIR.y0} width={MIR.x1 - MIR.x0} height={MIR.y1 - MIR.y0} /></clipPath>
      <g clipPath="url(#mclipW)">
        <g opacity={0.2 + 0.8 * L}>
          <Tiles x0={MIR.x0} y0={MIR.y0} x1={MIR.x1} y1={MIR.y1} size={60} fill="#1a2725" line="#121b1a" />
          {/* a porta, atrás de quem olha */}
          <rect x={1050} y={330} width={170} height={460} fill="#2c2520" stroke={INK} strokeWidth={5} />
          <rect x={1050} y={330} width={170 * (1 - 0.7 * door)} height={460} fill="#4a3d33" stroke={INK} strokeWidth={4} />
          {door > 0 && <rect x={1050 + 170 * (1 - 0.7 * door)} y={330} width={170 * 0.7 * door} height={460} fill="#05060a" />}
          {refl}
        </g>
        <rect x={MIR.x0} y={MIR.y0} width={MIR.x1 - MIR.x0} height={MIR.y1 - MIR.y0} fill="url(#glass)" />
        {crack > 0 && <Cracks cx={1380} cy={470} k={crack} s={1} />}
      </g>
      {/* luz da lâmpada */}
      <Glow x={bx} y={by + 30} r={900} id="bulbGlow" op={0.85 * L} />
      <Cone x={bx} y={by + 40} w0={60} w1={1500} y1={1300} id="coneBulb" op={0.7 * L} dx={(bx - 1320) * 1.5} />
      {/* bancada e pia */}
      <rect x={960} y={920} width={720} height={250} fill="#2b2f33" stroke={INK} strokeWidth={6} />
      <path d="M 1320,930 L 1320,1160 M 990,1000 l 0,60 M 1650,1000 l 0,60" stroke="#1d2023" strokeWidth={5} />
      <rect x={930} y={880} width={780} height={44} rx={8} fill="#e4e2da" stroke={INK} strokeWidth={6} />
      <ellipse cx={1320} cy={892} rx={160} ry={16} fill="#b9bdbd" stroke={INK} strokeWidth={4} />
      <path d="M 1300,880 L 1300,840 Q 1300,820 1330,820 L 1360,820 L 1360,836 L 1330,836 Q 1318,836 1318,850 L 1318,880 Z" fill="#c9ced3" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      {hammer === "sink" && <Hammer x={1560} y={862} s={0.75} rot={-90} />}
      {hammer === "floor" && <Hammer x={1830} y={1228} s={0.9} rot={-100} />}
      {real}
      {/* a lâmpada por cima de tudo */}
      <g>
        <line x1={1320} y1={0} x2={bx} y2={by} stroke={INK} strokeWidth={6} />
        <rect x={bx - 16} y={by - 6} width={32} height={30} rx={4} fill="#3a3a3a" stroke={INK} strokeWidth={5} />
        <circle cx={bx} cy={by + 46} r={28} fill={L > 0.3 ? "#fff6cf" : "#4a4a44"} stroke={INK} strokeWidth={5} />
        <Glow x={bx} y={by + 46} r={130} id="hotGlow" op={L} />
      </g>
    </g>
  );
};
// rachaduras radiais no vidro
export const Cracks: React.FC<{ cx: number; cy: number; k: number; s?: number }> = ({ cx, cy, k, s = 1 }) => (
  <g stroke="#e3edf2" strokeWidth={3 / Math.max(0.5, s * 0.8)} fill="none" opacity={0.85} strokeLinejoin="round">
    {Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2 + rr(i, "ca") * 0.4;
      const len = (160 + rr(i, "cl") * 260) * s * clamp01(k * 1.4 - rr(i, "cd") * 0.4);
      let d = `M ${cx},${cy}`;
      for (let j = 1; j <= 4; j++) {
        const t = (j / 4) * len, w = (rr(i * 7 + j, "cw") - 0.5) * 34 * s;
        d += ` L ${cx + Math.cos(a) * t - Math.sin(a) * w},${cy + Math.sin(a) * t + Math.cos(a) * w}`;
      }
      return <path key={i} d={d} />;
    })}
    {[60, 130].map((r0, j) => <circle key={j} cx={cx} cy={cy} r={r0 * s * clamp01(k * 1.2)} strokeDasharray={`${18 * s} ${26 * s}`} />)}
  </g>
);

// ---------- O ESPELHO DE PERTO: o mundo do reflexo enche o quadro ----------
export const MirrorBig: React.FC<{ f: number; bulb?: number; flicker?: number; door?: number; crack?: number; children?: React.ReactNode; behind?: React.ReactNode }> = ({ f, bulb = 1, flicker = 0, door = 0, crack = 0, children, behind }) => {
  const L = bulb * flick(f, flicker);
  const dw = 420 * (1 - 0.72 * door);
  return (
    <g>
      <rect width={VW} height={VH} fill="#06080a" />
      <g opacity={0.22 + 0.78 * L}>
        <Tiles x0={0} y0={0} x1={VW} y1={VH} size={150} fill="#1b2826" line="#121b1a" />
        {/* a porta lá atrás */}
        <rect x={200} y={250} width={460} height={1190} fill="#241e1a" stroke={INK} strokeWidth={8} />
        {door > 0 && <rect x={220 + dw} y={270} width={420 - dw} height={1170} fill="#030406" />}
        {behind}
        <rect x={220} y={270} width={dw} height={1170} fill="#4a3d33" stroke={INK} strokeWidth={6} />
        <circle cx={220 + dw - 40} cy={860} r={16} fill="#8a7b5a" stroke={INK} strokeWidth={5} />
        {children}
      </g>
      <Glow x={1300} y={-80} r={1300} id="bulbGlow" op={0.7 * L} />
      <rect width={VW} height={VH} fill="url(#glassBig)" />
      {crack > 0 && <Cracks cx={1420} cy={560} k={crack} s={2.4} />}
      {/* moldura nas bordas */}
      <rect x={-20} y={-20} width={90} height={VH + 40} fill="#383d43" stroke={INK} strokeWidth={8} />
      <rect x={VW - 70} y={-20} width={90} height={VH + 40} fill="#383d43" stroke={INK} strokeWidth={8} />
    </g>
  );
};

// ---------- QUARTO à noite: cama, janela com a cidade, criado-mudo com relógio, espelho de corpo inteiro, porta ----------
export const RMIR = { x0: 1736, y0: 346, x1: 2044, y1: 1164 };
export const Room: React.FC<{ f: number; clock?: string; phoneGlow?: { x: number; y: number; k: number }; refl?: React.ReactNode; door?: number; moon?: number }> = ({ f, clock, phoneGlow, refl, door = 0, moon = 1 }) => (
  <g>
    <rect width={VW} height={1180} fill="url(#roomWall)" />
    <rect y={1180} width={VW} height={VH - 1180} fill="#11141e" />
    <line x1={0} y1={1180} x2={VW} y2={1180} stroke={INK} strokeWidth={6} />
    {/* janela */}
    <rect x={880} y={230} width={500} height={510} fill="url(#nightSky)" stroke={INK} strokeWidth={8} />
    <circle cx={1270} cy={330} r={34} fill="#e9e6d8" />
    <Glow x={1270} y={330} r={140} id="moonGlow" op={moon} />
    {[[900, 600, 70], [970, 560, 50], [1020, 620, 90], [1110, 580, 60], [1170, 640, 80], [1250, 600, 70], [1320, 650, 60]].map(([x, y, w], i) => (
      <g key={i}>
        <rect x={x} y={y} width={w} height={740 - y} fill="#0b0e18" />
        {Array.from({ length: 4 }, (_, j) => (rr(i * 9 + j, "win") > 0.6 ? <rect key={j} x={x + 10 + (j % 2) * 26} y={y + 16 + Math.floor(j / 2) * 30} width={10} height={12} fill="#f3d58a" opacity={0.7} /> : null))}
      </g>
    ))}
    <path d="M 1130,230 L 1130,740 M 880,485 L 1380,485" stroke={INK} strokeWidth={8} />
    <Cone x={1130} y={740} w0={500} w1={900} y1={1440} id="coneMoon" op={0.5 * moon} dx={-260} />
    {/* cama */}
    <rect x={140} y={760} width={70} height={420} rx={10} fill="#2a2f45" stroke={INK} strokeWidth={6} />
    <rect x={150} y={1060} width={860} height={80} fill="#252a3d" stroke={INK} strokeWidth={6} />
    <rect x={150} y={980} width={860} height={86} rx={16} fill="#c9cddb" stroke={INK} strokeWidth={6} />
    <path d="M 430,990 L 1010,990 L 1010,1130 Q 720,1150 430,1120 Z" fill="#37446a" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    <rect x={220} y={930} width={190} height={60} rx={26} fill="#e2e4ec" stroke={INK} strokeWidth={6} />
    <path d="M 170,1140 l 0,40 M 990,1140 l 0,40" stroke={INK} strokeWidth={10} />
    {/* criado-mudo e relógio */}
    <rect x={1060} y={1000} width={180} height={180} fill="#2c2a33" stroke={INK} strokeWidth={6} />
    <line x1={1070} y1={1080} x2={1230} y2={1080} stroke="#1b1a20" strokeWidth={5} />
    {clock && (
      <g>
        <rect x={1080} y={920} width={140} height={80} rx={14} fill="#16171c" stroke={INK} strokeWidth={6} />
        <text x={1150} y={978} textAnchor="middle" fontFamily={CAPTION_FONT} fontWeight={800} fontSize={46} fill="#ff4d4d">{clock}</text>
        <Glow x={1150} y={960} r={110} id="redGlow" op={0.45} />
      </g>
    )}
    {/* espelho de corpo inteiro */}
    <rect x={RMIR.x0 - 16} y={RMIR.y0 - 16} width={RMIR.x1 - RMIR.x0 + 32} height={RMIR.y1 - RMIR.y0 + 16} rx={8} fill="#3b3326" stroke={INK} strokeWidth={7} />
    <clipPath id="rclip"><rect x={RMIR.x0} y={RMIR.y0} width={RMIR.x1 - RMIR.x0} height={RMIR.y1 - RMIR.y0} /></clipPath>
    <g clipPath="url(#rclip)">
      <rect x={RMIR.x0} y={RMIR.y0} width={RMIR.x1 - RMIR.x0} height={RMIR.y1 - RMIR.y0} fill="#141a2b" />
      <rect x={RMIR.x0} y={1000} width={RMIR.x1 - RMIR.x0} height={200} fill="#0e111b" />
      {refl}
      <rect x={RMIR.x0} y={RMIR.y0} width={RMIR.x1 - RMIR.x0} height={RMIR.y1 - RMIR.y0} fill="#9fc4ff" opacity={0.1} />
      <rect x={RMIR.x0} y={RMIR.y0} width={RMIR.x1 - RMIR.x0} height={RMIR.y1 - RMIR.y0} fill="url(#glass)" />
    </g>
    {/* porta do quarto */}
    <rect x={2200} y={360} width={300} height={820} fill="#0c0d12" stroke={INK} strokeWidth={7} />
    <rect x={2200} y={360} width={300 * (1 - 0.8 * door)} height={820} fill="#2f2a33" stroke={INK} strokeWidth={6} />
    {door > 0 && <rect x={2200 + 300 * (1 - 0.8 * door)} y={360} width={300 * 0.8 * door} height={820} fill="url(#hall)" opacity={0.8} />}
    {phoneGlow && <Glow x={phoneGlow.x} y={phoneGlow.y} r={520} id="phoneGlow" op={phoneGlow.k} />}
    <Motes f={f} n={18} seed="room" x0={700} x1={1500} y0={300} y1={1200} color="#cfe0ff" op={0.3} />
  </g>
);

// ---------- COZINHA: luminária pendente sobre a mesa, porta à direita, janela à esquerda ----------
export const Kitchen: React.FC<{ f: number; sway?: number; door?: number; mug?: boolean; plate?: number; children?: React.ReactNode; dim?: number }> = ({ f, sway = 0, door = 0, mug = true, plate, children, dim = 0 }) => {
  const a = Math.sin(f * 0.05) * sway;
  const lx = 1150 + Math.sin((a * Math.PI) / 180) * 420;
  return (
    <g>
      <rect width={VW} height={1180} fill="url(#kitWall)" />
      <rect y={1180} width={VW} height={VH - 1180} fill="#1a1411" />
      {Array.from({ length: 12 }, (_, i) => <line key={i} x1={i * 240 - 300} y1={1440} x2={1150 + (i * 240 - 1450) * 0.6} y2={1180} stroke="#120e0c" strokeWidth={4} />)}
      <line x1={0} y1={1180} x2={VW} y2={1180} stroke={INK} strokeWidth={6} />
      <rect x={160} y={300} width={330} height={400} fill="url(#nightSky)" stroke={INK} strokeWidth={8} />
      <path d="M 325,300 L 325,700 M 160,500 L 490,500" stroke={INK} strokeWidth={7} />
      {/* porta */}
      <rect x={1900} y={420} width={300} height={760} fill="url(#hall)" stroke={INK} strokeWidth={7} />
      <rect x={1900 + 300 * door * 0.82} y={420} width={300 * (1 - 0.82 * door)} height={760} fill="#3a2c25" stroke={INK} strokeWidth={6} />
      {door < 0.5 && <circle cx={1900 + 300 * (1 - 0.82 * door) - 36 + 300 * door * 0.82} cy={820} r={14} fill="#a88b56" stroke={INK} strokeWidth={4} />}
      {door > 0 && <Cone x={2050} y={1180} w0={300 * door} w1={900 * door} y1={1440} id="hallCone" op={0.7} />}
      {/* mesa */}
      <rect x={820} y={940} width={660} height={30} rx={6} fill="#6b4a33" stroke={INK} strokeWidth={6} />
      <path d="M 860,970 L 860,1180 M 1440,970 L 1440,1180" stroke={INK} strokeWidth={12} />
      {mug && <Mug x={1010} y={942} />}
      {plate !== undefined && (
        <g transform={`translate(${1150 + plate * 220} 940)`}>
          <ellipse cx={0} cy={-6} rx={90} ry={16} fill="#e9e5dc" stroke={INK} strokeWidth={5} />
          <ellipse cx={-10} cy={-16} rx={44} ry={12} fill="#c98a4a" stroke={INK} strokeWidth={4} />
        </g>
      )}
      {/* cadeira da esquerda */}
      <path d="M 610,700 L 610,1180 M 610,1040 L 780,1040 L 780,1180" stroke="#3b2a20" strokeWidth={16} fill="none" />
      {children}
      {/* luminária */}
      <line x1={1150} y1={0} x2={lx} y2={420} stroke={INK} strokeWidth={6} />
      <path d={`M ${lx - 90},${500} L ${lx - 40},${420} L ${lx + 40},${420} L ${lx + 90},${500} Z`} fill="#33473d" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <Glow x={lx} y={520} r={900} id="warmGlow" op={0.85 * (1 - dim)} />
      <Cone x={lx} y={500} w0={180} w1={1300} y1={1200} id="coneWarm" op={0.7 * (1 - dim)} dx={(lx - 1150) * 1.6} />
      <ellipse cx={lx} cy={502} rx={86} ry={10} fill="#fff1c8" />
    </g>
  );
};

// ---------- RUA: casas, calçada, poste; noite, entardecer ou amanhecer (com viatura) ----------
export const Street: React.FC<{ f: number; mode?: "night" | "dusk" | "dawn"; scroll?: number; police?: number; bench?: boolean; lamp?: boolean }> = ({ f, mode = "night", scroll = 0, police = 0, bench = false, lamp = true }) => {
  const sky = mode === "night" ? "nightSky" : mode === "dusk" ? "duskSky" : "dawnSky";
  const lit = mode === "night" ? 1 : mode === "dusk" ? 0.75 : 0.25;
  const blue = police > 0 ? (Math.floor(f / 8) % 2 === 0 ? 1 : 0) : 0;
  const red = police > 0 ? 1 - blue : 0;
  const sc = ((scroll % 520) + 520) % 520;
  return (
    <g>
      <rect width={VW} height={1100} fill={`url(#${sky})`} />
      {mode === "dusk" && <Glow x={1800} y={900} r={900} id="sunGlow" op={0.8} />}
      <g transform={`translate(${-sc} 0)`}>
        {Array.from({ length: 7 }, (_, i) => {
          const x = i * 520 - 60, h = 380 + rr(i, "hh") * 220;
          return (
            <g key={i}>
              <rect x={x} y={1100 - h} width={460} height={h} fill={mode === "dawn" ? "#3a3f52" : "#141826"} stroke={INK} strokeWidth={6} />
              <path d={`M ${x - 20},${1100 - h} L ${x + 230},${1100 - h - 120} L ${x + 480},${1100 - h} Z`} fill={mode === "dawn" ? "#2e3244" : "#10131e"} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
              {[0, 1, 2, 3].map((j) => (
                <rect key={j} x={x + 60 + (j % 2) * 220} y={1100 - h + 70 + Math.floor(j / 2) * 150} width={110} height={90} fill={rr(i * 4 + j, "lw") > 0.55 ? "#f2cf86" : "#0b0d14"} opacity={rr(i * 4 + j, "lw") > 0.55 ? lit : 1} stroke={INK} strokeWidth={5} />
              ))}
            </g>
          );
        })}
      </g>
      <rect y={1100} width={VW} height={120} fill={mode === "dawn" ? "#4b4f5c" : "#262a33"} />
      <rect y={1210} width={VW} height={22} fill={mode === "dawn" ? "#6a6e7a" : "#3a3e48"} stroke={INK} strokeWidth={5} />
      <rect y={1232} width={VW} height={VH - 1232} fill={mode === "dawn" ? "#2b2e38" : "#14161c"} />
      <g transform={`translate(${-((scroll * 1.0) % 360)} 0)`}>
        {Array.from({ length: 9 }, (_, i) => <rect key={i} x={i * 360 + 60} y={1330} width={160} height={14} fill="#c8b45a" opacity={0.5} />)}
      </g>
      {bench && (
        <g>
          <rect x={1060} y={1060} width={460} height={20} rx={6} fill="#5a4030" stroke={INK} strokeWidth={6} />
          <rect x={1060} y={960} width={460} height={18} rx={6} fill="#5a4030" stroke={INK} strokeWidth={6} />
          <path d="M 1090,1080 L 1090,1170 M 1490,1080 L 1490,1170" stroke={INK} strokeWidth={10} />
        </g>
      )}
      {lamp && (
        <g transform={`translate(${-(scroll % 1600)} 0)`}>
          {[1280, 2880].map((x) => (
            <g key={x}>
              <path d={`M ${x},1215 L ${x},360 Q ${x},320 ${x + 60},320 L ${x + 90},320`} stroke="#2b2f38" strokeWidth={16} fill="none" />
              <path d={`M ${x + 50},${320} L ${x + 140},${320} L ${x + 120},${350} L ${x + 70},${350} Z`} fill="#2b2f38" stroke={INK} strokeWidth={5} />
              <Cone x={x + 95} y={350} w0={60} w1={760} y1={1260} id="coneLamp" op={0.75 * lit} />
              <Glow x={x + 95} y={350} r={260} id="lampGlow" op={lit} />
            </g>
          ))}
        </g>
      )}
      {police > 0 && (
        <g>
          <rect width={VW} height={VH} fill={blue ? "#2a55ff" : "#ff2a3c"} opacity={0.12 * police} style={{ mixBlendMode: "screen" }} />
          <g transform="translate(2150 1300)">
            <path d="M -330,0 L -320,-90 Q -300,-120 -240,-124 L -150,-190 Q -120,-206 60,-206 Q 120,-204 150,-170 L 220,-120 Q 300,-110 320,-80 L 330,0 Z" fill="#1d2130" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
            <path d="M -130,-180 L -50,-180 L -50,-128 L -190,-128 Z M -30,-180 L 60,-180 Q 100,-176 124,-128 L -30,-128 Z" fill="#3a4258" stroke={INK} strokeWidth={5} />
            <rect x={-80} y={-226} width={160} height={22} rx={6} fill="#22252e" stroke={INK} strokeWidth={5} />
            <rect x={-74} y={-222} width={72} height={14} rx={4} fill={blue ? "#4f7bff" : "#2a2f4a"} />
            <rect x={2} y={-222} width={72} height={14} rx={4} fill={red ? "#ff3b4e" : "#4a2a2f"} />
            {[-210, 210].map((x) => <circle key={x} cx={x} cy={0} r={58} fill="#0c0d12" stroke={INK} strokeWidth={7} />)}
          </g>
          <Glow x={2110} y={1080} r={900} id={blue ? "blueGlow" : "redGlow"} op={0.9 * police} />
        </g>
      )}
    </g>
  );
};

// ---------- FESTA: luz colorida, silhuetas dançando ao fundo, varal de lâmpadas ----------
export const Party: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <rect width={VW} height={VH} fill="#120c1c" />
    <rect y={1180} width={VW} height={VH - 1180} fill="#0c0812" />
    {Array.from({ length: 4 }, (_, i) => {
      const a = Math.sin(f * 0.03 + i * 1.7) * 26;
      return <g key={i} transform={`rotate(${a} ${400 + i * 600} 0)`}><Cone x={400 + i * 600} y={0} w0={40} w1={520} y1={1300} id={i % 2 ? "conePink" : "coneCyan"} op={0.5} /></g>;
    })}
    {/* silhuetas dançando */}
    {Array.from({ length: 13 }, (_, i) => {
      const x = 120 + i * 190 + rr(i, "px") * 60, b = Math.abs(Math.sin(f * 0.16 + i)) * 18, s = 0.95 + rr(i, "ps") * 0.25;
      return (
        <g key={i} transform={`translate(${x} ${1180 - b}) scale(${s})`} opacity={0.85}>
          <circle cx={0} cy={-330} r={56} fill="#2a1d3a" />
          <path d="M -44,-262 L 44,-262 L 52,-120 L -52,-120 Z" fill="#2a1d3a" />
          <path d={`M -40,-250 L ${-90},${-330 - b * 2} M 40,-250 L 96,${-320 + b}`} stroke="#2a1d3a" strokeWidth={16} strokeLinecap="round" />
          <path d="M -20,-120 L -30,0 M 20,-120 L 30,0" stroke="#2a1d3a" strokeWidth={16} strokeLinecap="round" />
        </g>
      );
    })}
    {/* varal de lâmpadas */}
    <path d="M -20,140 Q 640,320 1280,160 Q 1920,320 2580,140" stroke={INK} strokeWidth={4} fill="none" />
    {Array.from({ length: 24 }, (_, i) => {
      const t = i / 23, x = -20 + t * 2600, half = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      const y = 140 + Math.sin(half * Math.PI) * 170 + 12;
      const col = ["#ff5fa2", "#5ff2ff", "#ffd35f", "#a46bff"][i % 4];
      const on = 0.55 + 0.45 * Math.abs(Math.sin(f * 0.12 + i));
      return <g key={i}><circle cx={x} cy={y} r={11} fill={col} opacity={on} /><Glow x={x} y={y} r={46} id="hotGlow" op={on * 0.5} /></g>;
    })}
    <rect x={2260} y={760} width={220} height={420} rx={14} fill="#1a1622" stroke={INK} strokeWidth={6} />
    {[880, 1060].map((y, i) => <circle key={y} cx={2370} cy={y} r={70 - i * 10 + Math.abs(Math.sin(f * 0.5)) * 6} fill="#0d0a12" stroke="#3a3048" strokeWidth={8} />)}
  </g>
);

// ---------- LOJA DE FERRAMENTAS: painel perfurado, martelos nos ganchos, tubo fluorescente ----------
export const Store: React.FC<{ f: number; taken?: number }> = ({ f, taken = 0 }) => (
  <g>
    <rect width={VW} height={1180} fill="#1f2422" />
    <rect y={1180} width={VW} height={VH - 1180} fill="#161917" />
    <rect x={260} y={200} width={1700} height={760} fill="#8a7152" stroke={INK} strokeWidth={7} />
    {Array.from({ length: 16 * 7 }, (_, i) => <circle key={i} cx={300 + (i % 16) * 106} cy={240 + Math.floor(i / 16) * 104} r={6} fill="#5e4c37" />)}
    {/* ferramentas penduradas: chave, alicate, serrote, chave de fenda */}
    <g fill="#6f7782" stroke={INK} strokeWidth={5} strokeLinejoin="round">
      <path d="M 400,300 l 20,0 l 0,300 l -20,0 Z M 380,270 q 30,-40 60,0 l -12,20 l -36,0 Z" />
      <path d="M 560,300 l 50,0 l 40,180 l -30,0 Z M 600,300 l 50,0 l -10,180 l -30,0 Z" />
      <path d="M 760,290 L 1060,290 L 1060,380 Q 900,420 760,360 Z" />
      <path d="M 1150,280 l 22,0 l 0,200 l -22,0 Z M 1140,480 l 42,0 l -6,120 l -30,0 Z" fill="#c94c3c" />
    </g>
    {/* os martelos */}
    {[0, 1, 2, 3].map((i) => (
      <g key={i} transform={i === 1 ? `translate(${taken * -600} ${taken * 200})` : undefined} opacity={i === 1 ? 1 - clamp01((taken - 0.6) * 3) : 1}>
        <Hammer x={1380 + i * 150} y={700} s={1.05} rot={0} />
      </g>
    ))}
    <rect x={1900} y={880} width={700} height={300} fill="#3a2f28" stroke={INK} strokeWidth={7} />
    <rect x={1880} y={860} width={720} height={36} rx={6} fill="#5a4637" stroke={INK} strokeWidth={6} />
    <rect x={2200} y={740} width={220} height={124} rx={10} fill="#2a2d33" stroke={INK} strokeWidth={6} />
    <rect x={2226} y={760} width={168} height={46} rx={6} fill="#7fe0a0" opacity={0.7} />
    {/* tubo fluorescente */}
    <rect x={760} y={70} width={1040} height={30} rx={15} fill="#eef6ff" stroke={INK} strokeWidth={5} />
    <Glow x={1280} y={90} r={1000} id="coolGlow" op={0.75 * flick(f, 0.15)} />
    <Cone x={1280} y={100} w0={1000} w1={2400} y1={1440} id="coneCool" op={0.45} />
  </g>
);

// ---------- CONSULTÓRIO: o negatoscópio com o raio-X de um crânio ----------
export const Skull: React.FC<{ x: number; y: number; s?: number; crack?: number; nerve?: number; dead?: number; f: number }> = ({ x, y, s = 1, crack = 0, nerve = 0, dead = 0, f }) => {
  const crackPts = [[70, 40], [96, 58], [88, 84], [118, 104], [112, 136], [140, 160]];
  const n = crackPts.length, upto = crack * (n - 1);
  let d = `M ${crackPts[0][0]},${crackPts[0][1]}`;
  for (let i = 1; i < n; i++) {
    const t = clamp01(upto - (i - 1));
    if (t <= 0) break;
    d += ` L ${lerp(crackPts[i - 1][0], crackPts[i][0], t)},${lerp(crackPts[i - 1][1], crackPts[i][1], t)}`;
  }
  const pulse = 0.6 + 0.4 * Math.abs(Math.sin(f * 0.4));
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke="#dff0ff" strokeLinecap="round" strokeLinejoin="round">
      <path d="M -150,40 Q -170,-170 0,-190 Q 170,-170 150,40 Q 140,90 110,110 L 100,170 Q 0,230 -100,170 L -110,110 Q -140,90 -150,40 Z" strokeWidth={9} opacity={0.9} />
      <ellipse cx={-62} cy={0} rx={42} ry={36} fill="#0b1626" strokeWidth={7} />
      <ellipse cx={62} cy={0} rx={42} ry={36} fill="#0b1626" strokeWidth={7} />
      <path d="M 0,40 L -20,92 L 20,92 Z" fill="#0b1626" strokeWidth={6} />
      <path d="M -130,60 Q -100,40 -60,58 M 130,60 Q 100,40 60,58" strokeWidth={8} />
      <path d="M -70,140 L 70,140" strokeWidth={5} />
      {Array.from({ length: 7 }, (_, i) => <path key={i} d={`M ${-60 + i * 20},128 l 0,24`} strokeWidth={4} />)}
      {nerve > 0 && <path d="M 50,40 Q 80,70 70,100 Q 60,130 92,160" stroke={dead > 0.5 ? "#5b6470" : "#ff7a5c"} strokeWidth={6} opacity={nerve * (dead > 0.5 ? 0.7 : pulse)} strokeDasharray={dead > 0.5 ? "10 12" : undefined} />}
      {crack > 0 && <path d={d} stroke="#ff5a5a" strokeWidth={7} />}
    </g>
  );
};
export const Clinic: React.FC<{ f: number; on?: number; children?: React.ReactNode; crack?: number; nerve?: number; dead?: number }> = ({ f, on = 1, children, crack = 0, nerve = 0, dead = 0 }) => (
  <g>
    <rect width={VW} height={VH} fill="#0a0d13" />
    <rect y={1180} width={VW} height={VH - 1180} fill="#080a0f" />
    <rect x={740} y={200} width={840} height={720} rx={12} fill="#1b2027" stroke={INK} strokeWidth={8} />
    <rect x={770} y={230} width={780} height={660} fill={on > 0.5 ? "#e8f2ff" : "#2a3038"} opacity={0.35 + 0.65 * on} />
    <rect x={850} y={270} width={620} height={580} fill="url(#xrayFilm)" opacity={on} />
    {on > 0.2 && <Skull x={1160} y={570} s={1.15} f={f} crack={crack} nerve={nerve} dead={dead} />}
    <Glow x={1160} y={560} r={1100} id="xrayGlow" op={on} />
    {children}
  </g>
);

// ---------- O CELULAR DE PERTO: vídeos verticais, a legenda do app e o polegar ----------
export const PHONE = { x0: 1010, y0: 90, x1: 1550, y1: 1230 };
export const PhoneBig: React.FC<{ f: number; tag?: string; tagK?: number; thumb?: number; children?: React.ReactNode; rot?: number; s?: number; cx?: number; cy?: number }> = ({ f, tag, tagK = 0, thumb = 0, children, rot = 0, s = 1, cx = 1280, cy = 660 }) => (
  <g transform={`translate(${cx - 1280 * s} ${cy - 660 * s}) scale(${s}) rotate(${rot} 1280 660)`}>
    <Glow x={1280} y={660} r={1000} id="phoneGlow" op={0.9} />
    <rect x={PHONE.x0 - 26} y={PHONE.y0 - 26} width={PHONE.x1 - PHONE.x0 + 52} height={PHONE.y1 - PHONE.y0 + 52} rx={70} fill="#0d0e12" stroke={INK} strokeWidth={9} />
    <clipPath id="pclip"><rect x={PHONE.x0} y={PHONE.y0} width={PHONE.x1 - PHONE.x0} height={PHONE.y1 - PHONE.y0} rx={44} /></clipPath>
    <g clipPath="url(#pclip)">
      <rect x={PHONE.x0} y={PHONE.y0} width={PHONE.x1 - PHONE.x0} height={PHONE.y1 - PHONE.y0} fill="url(#screenBg)" />
      {children}
      {/* ícones genéricos do app */}
      {[["M 0,-14 C -26,-40 -50,-6 0,26 C 50,-6 26,-40 0,-14 Z", 760], ["M -22,-18 L 22,-18 Q 30,-18 30,-8 L 30,12 Q 30,20 22,20 L -6,20 L -18,32 L -16,20 L -22,20 Q -30,20 -30,12 L -30,-8 Q -30,-18 -22,-18 Z", 880], ["M -24,10 L 0,-20 L 24,10 M 0,-20 L 0,26", 1000]].map(([d, y], i) => (
        <path key={i} d={d as string} transform={`translate(1490 ${y})`} fill={i === 0 ? "#ff4d6d" : "none"} stroke="#ffffff" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
      ))}
      {tag && tagK > 0 && (
        <g opacity={clamp01(tagK * 2)} transform={`translate(0 ${(1 - eio(clamp01(tagK))) * 20})`}>
          <rect x={1040} y={170} width={480} height={84} rx={20} fill="#000" opacity={0.35} /><text x={1280} y={230} textAnchor="middle" fontFamily={CAPTION_FONT} fontWeight={800} fontSize={52} fill="#ffffff">{tag}</text>
        </g>
      )}
    </g>
    <rect x={1210} y={110} width={140} height={30} rx={15} fill="#050506" />
    {/* polegar */}
    <g transform={`translate(${1580} ${1180 - thumb * 260})`}>
      <path d="M 0,0 L 160,200" stroke={INK} strokeWidth={14} strokeLinecap="round" />
      <ellipse cx={-6} cy={-6} rx={34} ry={42} fill="#fbfbf8" stroke={INK} strokeWidth={7} transform="rotate(-30)" />
    </g>
  </g>
);

// ---------- A BALANÇA vista de cima ----------
export const ScaleTop: React.FC<{ f: number; value: string; sweep?: number; blinkDigits?: boolean }> = ({ f, value, sweep = 0, blinkDigits }) => (
  <g>
    <rect width={VW} height={VH} fill="#4d5456" />
    {Array.from({ length: 22 * 13 }, (_, i) => {
      const x = (i % 22) * 120, y = Math.floor(i / 22) * 120;
      return (i % 22 + Math.floor(i / 22)) % 2 ? <rect key={i} x={x} y={y} width={120} height={120} fill="#3d4345" /> : null;
    })}
    {/* luz da janela varrendo o chão: os dias passando */}
    <path d={`M ${-900 + sweep * 3800},0 L ${-300 + sweep * 3800},0 L ${-900 + sweep * 3800},${VH} L ${-1500 + sweep * 3800},${VH} Z`} fill="#fff3d0" opacity={0.35} style={{ mixBlendMode: "screen" }} />
    <rect width={VW} height={VH} fill="#000" opacity={0.25} />
    <rect x={960} y={200} width={640} height={980} rx={90} fill="#1d2226" stroke={INK} strokeWidth={9} /><rect x={985} y={225} width={590} height={930} rx={72} fill="none" stroke="#3a4249" strokeWidth={6} />
    <rect x={1100} y={280} width={360} height={150} rx={18} fill="#16231c" stroke={INK} strokeWidth={7} />
    <text x={1280} y={392} textAnchor="middle" fontFamily={CAPTION_FONT} fontWeight={800} fontSize={104} fill="#8ff5a8" opacity={blinkDigits && Math.floor(f / 4) % 2 ? 0.35 : 1}>{value}</text>
    <Glow x={1280} y={355} r={260} id="lcdGlow" op={0.6} />
    {[1160, 1400].map((x, i) => (
      <g key={x} transform={`translate(${x} ${740 + i * 30})`}>
        <ellipse cx={0} cy={0} rx={82} ry={170} fill="#fbfbf8" stroke={INK} strokeWidth={8} />
        <path d="M -34,-80 L 34,-80 M -34,-50 L 34,-50 M -34,-20 L 34,-20" stroke={INK} strokeWidth={6} strokeLinecap="round" />
        <ellipse cx={0} cy={110} rx={52} ry={40} fill="#e3e3dd" stroke={INK} strokeWidth={5} />
      </g>
    ))}
  </g>
);

// ---------- A PIA DE PERTO: o martelo deitado; a mão da Isabelle entra e o pega ----------
export const SinkClose: React.FC<{ f: number; grab?: number; lift?: number }> = ({ f, grab = 0, lift = 0 }) => {
  const hx = lerp(-200, 1380, eio(clamp01(grab))), hy = lerp(700, 812, eio(clamp01(grab))) - lift * 900;
  return (
    <g>
      <Tiles x0={0} y0={0} x1={VW} y1={VH} size={180} fill="#20302e" line="#162220" />
      <Glow x={1280} y={-100} r={1500} id="bulbGlow" op={0.9 * flick(f, 0.2)} />
      <rect x={0} y={820} width={VW} height={110} fill="#e4e2da" stroke={INK} strokeWidth={8} />
      <rect x={0} y={930} width={VW} height={VH - 930} fill="#2b2f33" />
      <ellipse cx={900} cy={850} rx={460} ry={40} fill="#b9bdbd" stroke={INK} strokeWidth={6} />
      <path d="M 860,820 L 860,700 Q 860,640 940,640 L 1030,640 L 1030,690 L 950,690 Q 910,690 910,730 L 910,820 Z" fill="#c9ced3" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
      <g transform={`translate(0 ${-lift * 900})`}>
        <Hammer x={1700} y={790} s={2.1} rot={-90} />
      </g>
      {grab > 0 && (
        <g>
          <path d={`M -300,${hy - 420} L ${hx},${hy}`} stroke={INK} strokeWidth={20} strokeLinecap="round" />
          <path d={`M -300,${hy - 420} L ${lerp(-300, hx, 0.3)},${lerp(hy - 420, hy, 0.3)}`} stroke={INK} strokeWidth={96} strokeLinecap="round" />
          <path d={`M -300,${hy - 420} L ${lerp(-300, hx, 0.3)},${lerp(hy - 420, hy, 0.3)}`} stroke={RED_SLEEVE} strokeWidth={80} strokeLinecap="round" />
          
          <circle cx={hx} cy={hy} r={44} fill="#fbfbf8" stroke={INK} strokeWidth={9} />
        </g>
      )}
    </g>
  );
};
const RED_SLEEVE = "#cf3f4c";

// ---------- PAREDE DE SOMBRAS (as agressões ficam só na sombra, sem impacto em cena) ----------
export const ShadowWall: React.FC<{ f: number; tone?: "warm" | "cool"; children?: React.ReactNode }> = ({ f, tone = "warm", children }) => (
  <g>
    <rect width={VW} height={VH} fill={tone === "warm" ? "#5a4636" : "#2c3550"} />
    <Glow x={700} y={500} r={1700} id={tone === "warm" ? "warmGlow" : "coolGlow"} op={0.9} />
    <rect y={1240} width={VW} height={200} fill={tone === "warm" ? "#2a1f18" : "#161b2b"} />
    {children}
    <Motes f={f} n={20} seed="sw" x0={0} x1={VW} y0={100} y1={1240} color="#fff0d0" op={0.25} />
  </g>
);
