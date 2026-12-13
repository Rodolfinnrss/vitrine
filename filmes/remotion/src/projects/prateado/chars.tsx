import React from "react";
import { clamp01, Figure, FigureProps, INK, Mood } from "./kit";

// ---------- elenco (inventado): uma cor de figurino por personagem ----------
export const SILVER_D = "#4f5866", HAIR_P = "#221d1a";
export const RED = "#cf3f4c", RED_D = "#86222e", HAIR_I = "#3a2119";
export const TEAL = "#2f9e8f", HAIR_G = "#5a3b2a";
export const BRUISE = "#6a4590";

// O Prateado: jaqueta prateada, flat-top escuro, corrente no pescoço.
// fat 0..1 = barriga; bruise 0..1 = roxos; lump 0..1 = inchaço na bochecha; droop 0..1 = pálpebra caída (rosto deformado).
type PrataP = Omit<FigureProps, "coat" | "hair" | "belly"> & { fat?: number; bruise?: number; lump?: number; droop?: number; chain?: boolean };
export const Prata: React.FC<PrataP> = ({ fat = 0, bruise = 0, lump = 0, droop = 0, chain = true, ...p }) => {
  const lx = p.look?.[0] ?? 0, ly = p.look?.[1] ?? 0;
  const s = p.s ?? 1, fc = p.facing ?? 1;
  const shY = -282 - (p.bob ?? 0);
  const under = (hy: number) => (!p.back && lump > 0.01 ? <circle cx={46} cy={hy + 30} r={14 + 16 * lump} fill="#fbfbf8" stroke={INK} strokeWidth={7} /> : null);
  const over = (hy: number) => (
    <g>
      {!p.back && bruise > 0.01 && (
        <g style={{ mixBlendMode: "multiply" }}>
          <ellipse cx={34 + lx * 0.6} cy={hy + 30 + ly * 0.6} rx={24 + 8 * lump} ry={17 + 6 * lump} fill={BRUISE} opacity={0.62 * bruise} />
          <ellipse cx={40 + lx * 0.6} cy={hy + 32 + ly * 0.6} rx={11} ry={8} fill="#3d2556" opacity={0.5 * clamp01(bruise * 1.6 - 0.6)} />
          <ellipse cx={-34 + lx * 0.6} cy={hy + 30 + ly * 0.6} rx={17} ry={12} fill={BRUISE} opacity={0.4 * clamp01(bruise * 2 - 1)} />
          <ellipse cx={8 + lx * 0.4} cy={hy - 26 + ly * 0.4} rx={14} ry={9} fill="#8aa04a" opacity={0.28 * clamp01(bruise * 2 - 1)} />
        </g>
      )}
      {!p.back && droop > 0.01 && (
        <g>
          <rect x={21 + lx - 11} y={hy + 2 + ly - 15} width={22} height={11 + 4 * droop} fill="#fbfbf8" />
          <path d={`M ${21 + lx - 10},${hy + 2 + ly - 4 + 4 * droop} L ${21 + lx + 10},${hy + 2 + ly - 6 + 6 * droop}`} stroke={INK} strokeWidth={5} strokeLinecap="round" />
        </g>
      )}
      {p.back ? (
        <path d={`M -60,${hy - 8} Q -66,${hy - 58} -42,${hy - 72} L 42,${hy - 72} Q 66,${hy - 58} 60,${hy - 8} Q 30,${hy - 26} 0,${hy - 22} Q -30,${hy - 26} -60,${hy - 8} Z`} fill={HAIR_P} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      ) : (
        <path d={`M -58,${hy - 14} Q -64,${hy - 56} -42,${hy - 72} L 42,${hy - 72} Q 64,${hy - 56} 58,${hy - 14} Q 32,${hy - 40} 0,${hy - 42} Q -32,${hy - 40} -58,${hy - 14} Z`} fill={HAIR_P} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      )}
    </g>
  );
  return (
    <g>
      <Figure {...p} coat="url(#silver)" coatDark={SILVER_D} hair="none" belly={fat} headUnder={under} headOver={over} />
      {chain && !p.back && (
        <g transform={`translate(${p.x} ${p.y}) scale(${s * fc} ${s})`}>
          <path d={`M -26,${shY - 4} Q 0,${shY + 34} 26,${shY - 4}`} stroke="#eef2f6" strokeWidth={5} fill="none" strokeDasharray="7 4" />
          <rect x={-6} y={shY + 13} width={12} height={16} rx={3} fill="#eef2f6" stroke={INK} strokeWidth={3} />
        </g>
      )}
    </g>
  );
};

// A Isabelle: vermelho, rabo de cavalo escuro.
type IsaP = Omit<FigureProps, "coat" | "hair"> & { sway?: number };
export const Isa: React.FC<IsaP> = ({ sway = 0, ...p }) => (
  <Figure
    {...p}
    coat={RED}
    coatDark={RED_D}
    hair="none"
    headUnder={(hy) => (
      <g transform={`rotate(${sway} -44 ${hy - 34})`}>
        <path d={`M -30,${hy - 52} Q -108,${hy - 44} -100,${hy + 56} Q -84,${hy + 10} -48,${hy - 8} Z`} fill={HAIR_I} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <circle cx={-60} cy={hy - 40} r={9} fill={RED} stroke={INK} strokeWidth={4} />
      </g>
    )}
    headOver={(hy) =>
      p.back ? (
        <path d={`M -61,${hy + 4} Q -64,${hy - 66} 0,${hy - 65} Q 64,${hy - 66} 61,${hy + 4} Q 0,${hy - 14} -61,${hy + 4} Z`} fill={HAIR_I} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      ) : (
        <path d={`M -60,${hy - 10} Q -58,${hy - 66} 0,${hy - 65} Q 58,${hy - 66} 60,${hy - 10} Q 40,${hy - 46} 8,${hy - 36} Q -26,${hy - 44} -60,${hy - 10} Z`} fill={HAIR_I} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      )
    }
  />
);

// A namorada (sem nome): verde-água, coque.
export const Gf: React.FC<Omit<FigureProps, "coat" | "hair">> = (p) => <Figure {...p} coat={TEAL} hair="bun" hairColor={HAIR_G} />;

// O médico: jaleco e óculos.
export const Doc: React.FC<Omit<FigureProps, "coat">> = (p) => <Figure {...p} coat="#f4f4f2" labCoat glasses hair="tuft" />;

// A sombra de qualquer elenco projetada numa parede (filtro #toShadow nas defs).
export const Shadow: React.FC<{ op?: number; children: React.ReactNode }> = ({ op = 0.55, children }) => (
  <g filter="url(#toShadow)" opacity={op}>{children}</g>
);

// O "cara de queixo quadrado" dos vídeos: cabeça quadrada de verdade, regata escura, pose de academia.
export const Jaw: React.FC<{ x: number; y: number; s?: number; f: number; wink?: number; flex?: number; point?: number; mood?: Mood; hammer?: number }> = ({ x, y, s = 1, f, wink = 0, flex = 0, point = 0, hammer = 0 }) => {
  const talk = Math.abs(Math.sin(f * 0.55)) * 8;
  const armL = flex > 0 ? `M -70,-250 L -150,-${250 + 40 * flex} L -120,-${330 + 60 * flex}` : "M -70,-250 L -110,-150 L -110,-60";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {/* torso em V */}
      <path d="M -96,-262 Q 0,-286 96,-262 L 56,-40 Q 0,-28 -56,-40 Z" fill="#2b2f3a" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
      <path d={armL} stroke={INK} strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {flex > 0 && <circle cx={-128} cy={-305 - 50 * flex} r={18 + 14 * flex} fill="#fbfbf8" stroke={INK} strokeWidth={6} />}
      {/* braço da frente: aponta pra câmera ou segura o martelo */}
      <path d={point > 0 ? `M 70,-250 L 130,-210 L ${150 + 40 * point},-260` : hammer > 0 ? "M 70,-250 L 150,-260 L 150,-330" : "M 70,-250 L 110,-150 L 110,-60"} stroke={INK} strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {hammer > 0 && (
        <g transform="translate(150 -330) rotate(-28)">
          <rect x={-8} y={-130} width={16} height={150} rx={7} fill="#a8743f" stroke={INK} strokeWidth={5} />
          <path d="M -46,-160 L 30,-160 L 30,-120 L -46,-120 Z" fill="#9aa3ad" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
        </g>
      )}
      <circle cx={point > 0 ? 150 + 40 * point : hammer > 0 ? 150 : 110} cy={point > 0 ? -260 : hammer > 0 ? -330 : -60} r={17} fill="#fbfbf8" stroke={INK} strokeWidth={6} />
      {/* cabeça quadrada com queixo enorme */}
      <g transform="translate(0 -380)">
        <path d="M -62,-64 Q -64,-104 -30,-108 L 30,-108 Q 64,-104 62,-64 L 70,10 Q 66,46 34,52 L -34,52 Q -66,46 -70,10 Z" fill="#fbfbf8" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
        <path d="M -62,-62 Q -60,-118 0,-120 Q 60,-118 62,-62 Q 30,-84 0,-84 Q -30,-84 -62,-62 Z" fill="#2a2420" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M -40,-38 l 26,6 M 40,-38 l -26,6" stroke={INK} strokeWidth={7} strokeLinecap="round" />
        <ellipse cx={-24} cy={-18} rx={7} ry={9} fill={INK} />
        {wink > 0.5 ? <path d="M 14,-18 q 10,-6 20,0" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" /> : <ellipse cx={24} cy={-18} rx={7} ry={9} fill={INK} />}
        <path d={`M -20,${22} Q 4,${30 + talk} 26,${16}`} stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
};
