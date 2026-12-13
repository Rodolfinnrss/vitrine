import React from "react";
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Captions, clamp01, eio, eout, Figure, FigureProps, Glint, INK, keys, lerp, LIB, ramp, ShotDef, Shots, Sfx, Soundtrack, VH, VW, blinkAt } from "./kit";
import { Doc, Gf, Isa, Jaw, Prata, Shadow } from "./chars";
import { BathWide, Clinic, Glow, Hammer, Kitchen, MirrorBig, Motes, Party, Phone, PhoneBig, Room, ScaleTop, ShadowWall, SinkClose, Store, Street, Suitcase, rr } from "./sets";
import { CHUNKS, VOICE_END, WORDS } from "./words";

// "Prateado" (16:9, pt-BR, ~3 min): um cara obcecado por looksmaxxing que desconta a raiva nas mulheres, emagrece,
// começa a bater um martelo no próprio rosto (bone smashing) e é morto pela Isabelle. Ficção; personagens inventados.
// Narração: ElevenLabs eleven_v4, voz Brian (premade, pt-BR), take A com 52 pausas abertas (tools/add_pauses.py).
// Violência só implícita: as agressões aparecem como sombras na parede e cortes para o preto; a morte fica fora de quadro.
// O bone smashing aparece como o que é: não funciona e deforma (fontes no BRIEF.md). Sem instrução de técnica.
// Texto em cena só em objetos: o relógio (3:00), o visor da balança (112 · 90 · 74) e a legenda do app no celular.

export const FILM_FRAMES = VOICE_END + 120; // 5713

// ---------- palavras-chave (quadros da composição, +15 de lead) ----------
const W = {
  martelo: 41, pia: 89, espelho: 121, consertar: 209, marretada: 256, prateado: 344,
  celular: 440, tres: 473, video: 518, video2: 547, caras: 574, voce: 673, bonito: 690, looks: 754,
  olhava: 830, odiava: 874, gordo: 945, ninguem: 1017,
  raiva: 1101, descontava: 1173, perto: 1211, namorada: 1249, umaVez: 1290, outra: 1337, mala: 1411, voltou: 1453,
  decidiu: 1534, mudar: 1556, parou: 1591, corria: 1634, balanca: 1715, doze: 1772, noventa: 1819, setenta: 1859, magro: 1927, espelho2: 1976,
  outroVideo: 2135, bater: 2234, osso: 2249, cresce: 2288, bone: 2366, comprou: 2472, martelo2: 2482,
  toda: 2534, toc1: 2632, toc2: 2660, toc3: 2685, inchava: 2740, roxo: 2776, achava: 2819,
  nao: 2912, medicos: 2966, naoExiste: 2998, fratura: 3121, nervo: 3151, lesionado: 3163, deformado: 3209,
  festa: 3332, isabelle: 3373, ria: 3424, rido: 3508, semanas: 3577, mas: 3666, naoEra: 3673,
  pegou: 3754, viu: 3805, disse: 3860, ajuda: 3910, fez: 3964, bateu: 4035,
  gritou: 4124, olhando: 4216, embora: 4266, silencio: 4297,
  madrugada: 4371, marteloMao: 4476, porta: 4564, rangeu: 4579, reflexo: 4625, isabelle2: 4699, pegou2: 4753, pia2: 4780,
  nunca: 4889, manha: 4987, azul: 5052, sentada: 5135, maos: 5186, tremendo: 5205, vida: 5294, melhor: 5439, voce2: 5495, acha: 5527,
};
const BLACK: [number, number][] = [[1299, 1306], [4041, 4049], [4795, 4862]];

// ---------- poses e enquadramentos ----------
const REAL = { x: 1180, y: 1400, s: 2.0 };      // o Prateado de costas, na pia (banheiro aberto)
const REFL = { x: 1440, y: 1035, s: 1.35 };     // o reflexo dele no espelho pequeno
const MB = { x: 1340, y: 1766, s: 3.2 };        // o reflexo no espelho de perto
const RR = { x: 1530, y: 1250, s: 1.75 };       // o Prateado diante do espelho do quarto
const RF = { x: 1890, y: 1240, s: 1.55 };       // o reflexo no espelho do quarto
const BED = (s: number) => 980 + 150 * s;       // sentado na beira da cama
// o martelo junto do rosto (k=0) ou batendo na bochecha (k=1)
const hamPose = (k: number) => ({ armR: lerp(58, 80, k), elbowR: lerp(75, 40, k), holdR: <Hammer s={0.6} rot={lerp(-20, -64, k)} /> });
const tapK = (F: number) => {
  let k = 0;
  for (const t of [W.toc1, W.toc2, W.toc3]) {
    const a = t - 7, b = t - 1;
    const v = F < a ? 0 : F < b ? eio((F - a) / (b - a)) : F < b + 3 ? 1 : 1 - eio(clamp01((F - b - 3) / 9));
    k = Math.max(k, v);
  }
  return k;
};
// centra um ponto do mundo no quadro (para closes com zoom no centro)
const Center: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => <g transform={`translate(${1280 - x} ${720 - y})`}>{children}</g>;
const S = (from: number, to: number, z0: number, z1: number, render: (F: number, p: number) => React.ReactNode, fx = VW / 2, fy = VH / 2): ShotDef => ({ from, to, z0, z1, fx, fy, render: (f, p) => render(f + from, p) });
const Cup = () => <path d="M -22,-64 L 22,-64 L 16,0 L -16,0 Z" fill="#d8353f" stroke={INK} strokeWidth={5} strokeLinejoin="round" />;
const Ghost: React.FC<{ op: number; f: number; children: React.ReactNode }> = ({ op, f, children }) => (op <= 0.01 ? null : (
  <g opacity={op} filter="url(#sepia)">
    {children}
    {Array.from({ length: 3 }, (_, k) => (rr(k + Math.floor(f / 3) * 5, "scr") > 0.5 ? <line key={k} x1={1100 + rr(k + Math.floor(f / 3), "sx") * 500} y1={200} x2={1104 + rr(k + Math.floor(f / 3), "sx") * 500} y2={800} stroke="#f2e6c8" strokeWidth={3} opacity={0.5} /> : null))}
  </g>
));
// a luz da viatura (azul/vermelho) pulsando sobre um personagem
const policeTint = (F: number) => (Math.floor(F / 8) % 2 === 0 ? "#3d6bff" : "#ff3348");

// ---------- cenas reaproveitadas por mais de um plano ----------
const bathHook = (F: number) => {
  const on = F < W.espelho - 3 ? 0.35 : 1;
  return <BathWide f={F} bulb={on} flicker={F < W.espelho ? 0.6 : 0.08} hammer="sink" />;
};
const kitchenRage = (F: number) => {
  const slam = keys(F, [[1080, 0], [W.raiva - 6, 0], [W.raiva - 2, 1], [W.raiva + 3, 0.1], [1240, 0.1]]);
  const door = keys(F, [[1080, 0], [1168, 0], [1192, 1]]);
  const gfIn = ramp(F, 1180, 1205);
  return (
    <Kitchen f={F} sway={2} door={door} mug>
      <Prata x={720} y={1280} s={1.6} fat={1} chain={false} legL={50} legR={58} armR={lerp(62, 95, slam)} elbowR={lerp(40, -10, slam)} armL={-5}
        mood={F > W.raiva - 8 ? "angry" : "sad"} look={F > 1195 ? [10, 0] : [6, 6]} blink={blinkAt(F, 3)} />
      {gfIn > 0 && <Gf x={lerp(2150, 2000, eout(gfIn))} y={1180} s={1.5} facing={-1} walk={gfIn < 1 ? F * 0.3 : 0} mood={F > W.perto ? "worried" : "neutral"} look={[6, 0]} blink={blinkAt(F, 8)} />}
    </Kitchen>
  );
};
const RoomWith: React.FC<{ F: number; clock?: string; phoneGlow?: { x: number; y: number; k: number }; door?: number; refl?: React.ReactNode; children?: React.ReactNode }> = ({ F, clock, phoneGlow, door, refl, children }) => (
  <g>
    <Room f={F} clock={clock} phoneGlow={phoneGlow} door={door} refl={refl} />
    {children}
  </g>
);
const mirrorScene = (F: number, fatReal: number, fatRefl: number, mood: FigureProps["mood"], extra: Partial<FigureProps> = {}, moodRefl?: FigureProps["mood"]) => (
  <RoomWith F={F} refl={<Prata x={RF.x} y={RF.y} s={RF.s} facing={-1} fat={fatRefl} mood={moodRefl ?? mood} look={[6, 0]} blink={blinkAt(F, 4)} {...extra} />}>
    <Prata x={RR.x} y={RR.y} s={RR.s} fat={fatReal} mood={mood} look={[10, 0]} blink={blinkAt(F, 4)} {...extra} />
  </RoomWith>
);

// ---------- os planos ----------
const SHOTS: ShotDef[] = [
  // ===== gancho: martelo, pia, espelho =====
  S(0, 78, 2.5, 2.65, (F) => <Center x={1500} y={850}>{bathHook(F)}</Center>),
  S(78, 114, 1.55, 1.65, (F) => <Center x={1320} y={830}>{bathHook(F)}</Center>),
  S(114, 163, 1.45, 1.55, (F) => <Center x={1320} y={470}>{bathHook(F)}</Center>),
  // "E um cara que achava que ia consertar o próprio rosto na marretada."
  S(163, 296, 1.0, 1.07, (F) => {
    const reach = keys(F, [[163, 0], [196, 0], [222, 1], [232, 1], [262, 2]]);
    const has = F >= 228;
    const arm = reach <= 1 ? { armR: lerp(12, 88, reach), elbowR: lerp(0, 10, reach) } : hamPose(0);
    const pose = { ...arm, holdR: has ? <Hammer s={0.6} rot={reach > 1 ? lerp(-90, -20, reach - 1) : -90} /> : undefined };
    return (
      <BathWide f={F} hammer={has ? "none" : "sink"} flicker={0.08}
        refl={<Prata x={REFL.x} y={REFL.y} s={REFL.s} bruise={0.8} lump={0.8} droop={0.7} mood="neutral" look={[0, 2]} blink={blinkAt(F, 1)} {...pose} armR={reach <= 1 ? lerp(12, 60, reach) : pose.armR} />}
        real={<Prata x={REAL.x} y={REAL.y} s={REAL.s} back {...pose} />} />
    );
  }, 1320, 640),
  // "Todo mundo chamava ele de Prateado."
  S(296, 400, 1.0, 1.08, (F) => (
    <MirrorBig f={F} flicker={0.06}>
      <Prata x={MB.x} y={MB.y} s={MB.s} bruise={0.8} lump={0.8} droop={0.7} mood="neutral" look={[-2, 2]} blink={blinkAt(F, 2)} {...hamPose(0)} />
      <Glint x={MB.x - 30} y={MB.y - 262 * MB.s + 40} t={ramp(F, W.prateado - 2, W.prateado + 14)} r={60} />
      <Glint x={MB.x + 60} y={MB.y - 200 * MB.s} t={ramp(F, W.prateado + 6, W.prateado + 22)} r={40} />
    </MirrorBig>
  ), 1340, 700),

  // ===== o celular às três da manhã =====
  S(400, 512, 1.0, 1.1, (F) => (
    <RoomWith F={F} clock={F < W.tres ? "2:59" : "3:00"} phoneGlow={{ x: 760, y: 700, k: 0.85 }}>
      <Prata x={620} y={BED(1.5)} s={1.5} fat={1} chain={false} legL={28} legR={36} armR={45} elbowR={95} holdR={<Phone />} mood="sad" look={[8, 8]} blink={blinkAt(F, 5)} />
    </RoomWith>
  ), 900, 800),
  S(512, 600, 1.0, 1.04, (F) => {
    const idx = keys(F, [[512, 0], [W.video - 4, 0], [W.video + 6, 1], [W.video2 - 4, 1], [W.video2 + 6, 2], [W.caras - 6, 2], [W.caras + 4, 3]]);
    const thumb = [W.video, W.video2, W.caras].reduce((m, t) => Math.max(m, 1 - Math.abs(F - t) / 7), 0);
    const bgs = ["#3a2346", "#1e3548", "#43302a", "#22283a"];
    return (
      <PhoneBig f={F} thumb={clamp01(thumb)}>
        <g transform={`translate(0 ${-idx * 1140})`}>
          {bgs.map((c, i) => (
            <g key={i} transform={`translate(0 ${i * 1140})`}>
              <rect x={1010} y={90} width={540} height={1140} fill={c} />
              <Glow x={1280} y={420} r={500} id="hotGlow" op={0.25} />
              <Jaw x={1280} y={1320} s={1.6} f={F + i * 13} flex={i % 2 ? 1 : 0} point={i === 3 ? 1 : 0} />
            </g>
          ))}
        </g>
      </PhoneBig>
    );
  }),
  S(600, 712, 1.05, 1.16, (F) => (
    <PhoneBig f={F}>
      <rect x={1010} y={90} width={540} height={1140} fill="#22283a" />
      <Glow x={1280} y={420} r={500} id="hotGlow" op={0.25} />
      <Jaw x={1280} y={1320} s={1.6} f={F} point={eout(ramp(F, W.voce - 10, W.voce))} wink={F > W.bonito && F < W.bonito + 14 ? 1 : 0} />
      <Glint x={1330} y={650} t={ramp(F, W.bonito - 2, W.bonito + 16)} r={46} />
    </PhoneBig>
  ), 1280, 600),
  S(712, 800, 1.1, 1.2, (F) => (
    <PhoneBig f={F} tag="#looksmaxxing" tagK={ramp(F, W.looks - 6, W.looks + 6)}>
      <rect x={1010} y={90} width={540} height={1140} fill="#3a2346" />
      <Glow x={1280} y={420} r={500} id="hotGlow" op={0.25} />
      <Jaw x={1280} y={1320} s={1.6} f={F} flex={eout(ramp(F, 712, 730))} />
    </PhoneBig>
  ), 1280, 760),

  // ===== o espelho do quarto: o ódio =====
  S(800, 925, 1.0, 1.08, (F) => mirrorScene(F, 1, 1, F > W.odiava - 4 ? "angry" : "sad", { armR: F > W.odiava ? 20 : 8, elbowR: F > W.odiava ? 40 : 0 }), 1700, 760),
  // "Ele era gordo. E achava que era por isso que ninguém olhava pra ele."
  S(925, 1080, 1.0, 1.06, (F) => {
    const p1 = ramp(F, 940, 1050), p2 = ramp(F, 995, 1080);
    return (
      <g>
        <Street f={F} mode="night" />
        <Figure x={lerp(2700, -200, p1)} y={1190} s={1.3} facing={-1} coat="#55606f" walk={F * 0.3} hair="tuft" mood="neutral" look={[4, 0]} />
        <Prata x={1150} y={1235} s={1.6} fat={1} chain={false} mood="sad" look={[lerp(10, -10, ramp(F, 990, 1040)), 0]} blink={blinkAt(F, 6)} />
        <Figure x={lerp(-200, 2700, p2)} y={1330} s={1.75} facing={1} coat="#6b5f6b" walk={F * 0.3} hair="bun" hairColor="#3d3029" mood="neutral" look={[4, 0]} />
      </g>
    );
  }, 1150, 800),

  // ===== a raiva descontada na namorada =====
  S(1080, 1240, 1.0, 1.07, kitchenRage, 1300, 800),
  S(1240, 1285, 2.0, 2.1, (F) => <Center x={2010} y={700}>{kitchenRage(F)}</Center>, 1280, 720),
  // "Uma vez." — só a sombra do braço subindo; o golpe cai no preto
  S(1285, 1322, 1.0, 1.05, (F) => {
    const up = keys(F, [[1285, 0], [1290, 0], [1297, 1]]);
    const after = F >= 1306;
    return (
      <ShadowWall f={F}>
        <Shadow op={0.6}>
          <Figure x={900} y={1560} s={2.7} coat="#000" mood="angry" armR={after ? 15 : lerp(10, 165, up)} elbowR={after ? 0 : lerp(0, 20, up)} belly={1} />
          <Figure x={1650} y={1560} s={2.3} facing={-1} coat="#000" hair="bun" headTilt={after ? -14 : 0} armR={after ? 150 : 15} elbowR={after ? 150 : 0} />
        </Shadow>
      </ShadowWall>
    );
  }),
  // "Depois outra." — a caneca cai e quebra
  S(1322, 1368, 1.75, 1.85, (F) => {
    const slide = eio(ramp(F, 1324, 1331)), fall = ramp(F, 1331, 1337);
    const broken = F >= W.outra;
    return (
      <Center x={1450} y={1060}>
        <Kitchen f={F} sway={6} mug={false} door={0}>
          {!broken && <g transform={`translate(${lerp(1300, 1470, slide) + fall * 40} ${940 + fall * fall * 300}) rotate(${fall * 120})`}><g transform="translate(0 0)"><path d="M 26,-44 q 26,0 26,20 q 0,20 -26,20" fill="none" stroke={INK} strokeWidth={7} /><path d="M -30,-58 L 30,-58 L 26,0 Q 0,8 -26,0 Z" fill="#e8dcc8" stroke={INK} strokeWidth={6} strokeLinejoin="round" /></g></g>}
          {broken && Array.from({ length: 7 }, (_, i) => {
            const t = eout(ramp(F, W.outra, W.outra + 10));
            const dx = (rr(i, "sh") - 0.5) * 320 * t, dy = -Math.sin(t * Math.PI) * 50 * rr(i, "sy");
            return <path key={i} d="M -18,-10 L 14,-16 L 20,8 L -10,14 Z" transform={`translate(${1520 + dx} ${1250 + dy}) rotate(${rr(i, "sr") * 360}) scale(1.6)`} fill="#e8dcc8" stroke={INK} strokeWidth={5} />;
          })}
        </Kitchen>
      </Center>
    );
  }, 1280, 720),
  // "Até que um dia ela fez a mala... e nunca mais voltou."
  S(1368, 1505, 1.0, 1.06, (F) => {
    const w = ramp(F, 1380, 1432);
    const door = keys(F, [[1368, 0], [1395, 0], [1412, 1], [1438, 1], [W.voltou, 0]]);
    const gx = lerp(1550, 2060, w), op = 1 - ramp(F, 1426, 1438);
    return (
      <Kitchen f={F} sway={1.5} door={door} mug>
        <Prata x={720} y={1280} s={1.6} fat={1} chain={false} legL={50} legR={58} armR={62} elbowR={40} mood="sad" look={[8, 10]} headTilt={6} blink={blinkAt(F, 3)} />
        {op > 0 && (
          <g opacity={op}>
            <Suitcase x={gx + 120} y={1182} s={1.1} />
            <Gf x={gx} y={1180} s={1.5} facing={1} walk={w > 0 && w < 1 ? F * 0.3 : 0} armR={18} mood="sad" look={[8, 0]} blink={blinkAt(F, 8)} />
          </g>
        )}
      </Kitchen>
    );
  }, 1300, 800),

  // ===== a decisão, a fome, a corrida, a balança =====
  S(1505, 1588, 1.0, 1.08, (F) => {
    const nod = keys(F, [[1505, 0], [W.mudar - 4, 0], [W.mudar + 2, 8], [W.mudar + 10, 0]]);
    return mirrorScene(F, 1, 1, F > W.decidiu ? "sly" : "angry", { armR: 32, elbowR: 110, headTilt: nod });
  }, 1700, 760),
  S(1588, 1630, 1.8, 1.9, (F) => {
    const push = eio(ramp(F, 1594, 1612));
    return (
      <Center x={1080} y={820}>
        <Kitchen f={F} sway={1} mug={false} plate={push}>
          <Prata x={720} y={1280} s={1.6} fat={0.8} chain={false} legL={50} legR={58} armR={lerp(70, 92, push)} elbowR={lerp(30, -4, push)} mood="neutral" look={[-10, 0]} headTilt={-8} blink={blinkAt(F, 3)} />
        </Kitchen>
      </Center>
    );
  }, 1280, 720),
  S(1630, 1708, 1.0, 1.05, (F) => (
    <g>
      <Street f={F} mode="night" scroll={(F - 1630) * 22} />
      <Prata x={1100} y={1235} s={1.5} fat={0.55} chain={false} walk={F * 0.55} armL={-30} armR={30} elbowR={60} elbowL={60} mood="worried" look={[10, 0]} sweat={0.7} blink={blinkAt(F, 7)} />
      {Array.from({ length: 3 }, (_, i) => {
        const t = ((F - 1630 + i * 11) % 33) / 33;
        return <circle key={i} cx={1180 - t * 160} cy={750 - t * 30} r={14 + t * 26} fill="#dfe8f5" opacity={0.35 * (1 - t)} />;
      })}
    </g>
  ), 1100, 800),
  S(1708, 1800, 1.0, 1.06, (F) => {
    const v = F < W.doze ? String(100 + Math.floor(rr(Math.floor(F / 3), "bal") * 40)) : "112";
    return <ScaleTop f={F} value={F < W.balanca ? "- - -" : v} sweep={0} />;
  }, 1280, 600),
  S(1800, 1908, 1.45, 1.6, (F) => {
    const roll = (a: number, b: number) => F >= a && F < b;
    const v = F < W.noventa - 4 ? "112" : roll(W.noventa - 4, W.noventa) ? String(90 + Math.floor(rr(F, "r1") * 20)) : F < W.setenta - 4 ? "90" : roll(W.setenta - 4, W.setenta) ? String(74 + Math.floor(rr(F, "r2") * 14)) : "74";
    return <ScaleTop f={F} value={v} sweep={keys(F, [[1800, 0], [W.noventa, 0.35], [W.setenta, 0.7], [1908, 1]])} />;
  }, 1280, 360),
  // "Ele ficou magro." / "Mas o espelho continuava mostrando a mesma coisa pra ele."
  S(1908, 1962, 1.0, 1.06, (F) => mirrorScene(F, 0, 0, "neutral"), 1700, 760),
  S(1962, 2095, 1.65, 1.8, (F) => {
    const fatRefl = eio(ramp(F, W.espelho2, W.espelho2 + 24));
    return <Center x={1800} y={760}>{mirrorScene(F, 0, fatRefl, F > W.espelho2 + 10 ? "sad" : "neutral", {}, F > W.espelho2 + 6 ? "sad" : "neutral")}</Center>;
  }, 1280, 720),

  // ===== o outro tipo de vídeo =====
  S(2095, 2172, 1.0, 1.1, (F) => (
    <RoomWith F={F} clock="2:47" phoneGlow={{ x: 760, y: 700, k: 0.9 }}>
      <Prata x={620} y={BED(1.5)} s={1.5} chain={false} legL={28} legR={36} armR={45} elbowR={95} holdR={<Phone />} mood={F > W.outroVideo ? "surprised" : "neutral"} look={[8, 8]} blink={blinkAt(F, 5)} />
    </RoomWith>
  ), 820, 700),
  S(2172, 2335, 1.05, 1.15, (F) => {
    const grow = eio(ramp(F, W.cresce - 4, W.cresce + 20));
    const show = ramp(F, W.osso - 6, W.osso + 4);
    return (
      <PhoneBig f={F}>
        <rect x={1010} y={90} width={540} height={1140} fill="#2a2030" />
        <Glow x={1280} y={420} r={500} id="hotGlow" op={0.25} />
        <Jaw x={1280} y={1320} s={1.6} f={F} hammer={1} />
        {show > 0 && (
          <g opacity={show} transform={`translate(1280 ${1320 - 380 * 1.6}) scale(${1.6 + grow * 0.35})`}>
            <path d="M -66,-20 L -62,24 Q -56,56 -24,60 L 24,60 Q 56,56 62,24 L 66,-20" stroke="#9fd2ff" strokeWidth={10 + grow * 12} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
            <path d="M -66,-20 L -62,24 Q -56,56 -24,60 L 24,60 Q 56,56 62,24 L 66,-20" stroke="#ffffff" strokeWidth={3 + grow * 4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {grow > 0.1 && [-1, 1].map((sd) => <path key={sd} d={`M ${sd * 90},${10} l ${sd * 26},0 m ${-sd * 10},-10 l ${sd * 10},10 l ${-sd * 10},10`} stroke="#9fd2ff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={grow} />)}
          </g>
        )}
      </PhoneBig>
    );
  }, 1280, 700),
  S(2335, 2412, 1.15, 1.25, (F) => (
    <PhoneBig f={F} tag="#bonesmashing" tagK={ramp(F, W.bone - 6, W.bone + 6)}>
      <rect x={1010} y={90} width={540} height={1140} fill="#2a2030" />
      <Glow x={1280} y={420} r={500} id="hotGlow" op={0.25} />
      <Jaw x={1280} y={1320} s={1.6} f={F} hammer={1} wink={F > W.bone + 20 && F < W.bone + 32 ? 1 : 0} />
    </PhoneBig>
  ), 1280, 800),
  // "No dia seguinte, o Prateado comprou um martelo."
  S(2412, 2528, 1.0, 1.07, (F) => {
    const walk = ramp(F, 2412, 2445);
    const reach = keys(F, [[2412, 0], [2450, 0], [W.comprou - 2, 1], [W.martelo2 + 4, 1], [W.martelo2 + 20, 0.2]]);
    const has = F >= W.martelo2;
    return (
      <g>
        <Store f={F} taken={has ? 1 : 0} />
        <Prata x={lerp(500, 1340, eout(walk))} y={1240} s={1.6} walk={walk < 1 ? F * 0.3 : 0} armR={lerp(10, 158, reach)} elbowR={lerp(0, 8, reach)}
          holdR={has ? <Hammer s={0.65} rot={lerp(0, 30, ramp(F, W.martelo2 + 4, W.martelo2 + 20))} /> : undefined}
          mood={has ? "sly" : "neutral"} look={has ? [10, -6] : [10, -8]} blink={blinkAt(F, 9)} />
      </g>
    );
  }, 1400, 700),

  // ===== toda noite, no banheiro =====
  S(2528, 2622, 1.0, 1.06, (F) => {
    const on = F < W.toda ? 0.05 : 1;
    const lift = ramp(F, 2588, 2606);
    const has = F >= 2600;
    const pose = has ? hamPose(0) : { armR: lerp(12, 88, lift), elbowR: 10 };
    return (
      <BathWide f={F} bulb={on} flicker={F < W.toda + 12 ? 0.6 : 0.05} hammer={has ? "none" : "sink"}
        refl={<Prata x={REFL.x} y={REFL.y} s={REFL.s} bruise={0.15} mood="neutral" look={[0, 2]} blink={blinkAt(F, 1)} {...pose} holdR={has ? hamPose(0).holdR : undefined} />}
        real={<Prata x={REAL.x} y={REAL.y} s={REAL.s} back {...pose} holdR={has ? hamPose(0).holdR : undefined} />} />
    );
  }, 1320, 640),
  // "Toc. Toc. Toc."
  S(2622, 2718, 1.0, 1.06, (F) => {
    const k = tapK(F);
    const bruise = keys(F, [[2622, 0.2], [W.toc1, 0.28], [W.toc2, 0.36], [W.toc3, 0.45]]);
    return (
      <MirrorBig f={F} flicker={0.05}>
        <Prata x={MB.x} y={MB.y} s={MB.s} bruise={bruise} mood={k > 0.8 ? "worried" : "neutral"} look={[-2, 2]} blink={k > 0.85 ? 0.15 : blinkAt(F, 2)} {...hamPose(k)} />
      </MirrorBig>
    );
  }, 1340, 680),
  // "O rosto inchava. Ficava roxo."
  S(2718, 2805, 1.3, 1.42, (F) => (
    <MirrorBig f={F} flicker={0.05}>
      <Prata x={MB.x} y={MB.y} s={MB.s} bruise={keys(F, [[2718, 0.45], [W.roxo - 4, 0.55], [W.roxo + 10, 1]])} lump={eio(ramp(F, W.inchava - 4, W.inchava + 14)) * 0.6} mood="neutral" look={[-2, 2]} blink={blinkAt(F, 2)} {...hamPose(0)} />
    </MirrorBig>
  ), 1400, 660),
  // "E ele achava que aquilo era o osso ficando forte."
  S(2805, 2905, 1.25, 1.33, (F) => {
    const flex = eout(ramp(F, W.achava + 20, W.achava + 40));
    const pose = { armL: lerp(-10, 160, flex), elbowL: lerp(0, -100, flex), ...hamPose(0) };
    return (
      <BathWide f={F} hammer="none" flicker={0.05}
        refl={<Prata x={REFL.x} y={REFL.y} s={REFL.s} bruise={1} lump={0.6} mood={F > W.achava + 10 ? "happy" : "neutral"} look={[0, 2]} blink={blinkAt(F, 1)} {...pose} />}
        real={<Prata x={REAL.x} y={REAL.y} s={REAL.s} back {...pose} />} />
    );
  }, 1320, 560),

  // ===== não era: os médicos, a fratura, o nervo =====
  S(2905, 2955, 1.0, 1.05, (F) => <Clinic f={F} on={F < W.nao ? 0 : F < W.nao + 4 ? (F % 2 ? 1 : 0.2) : 1} />, 1160, 560),
  S(2955, 3085, 1.0, 1.05, (F) => {
    const shake = F > W.naoExiste - 4 && F < W.naoExiste + 36 ? Math.sin((F - W.naoExiste) * 0.5) * 9 * (1 - ramp(F, W.naoExiste + 20, W.naoExiste + 36)) : 0;
    const point = eout(ramp(F, 3040, 3056));
    return (
      <Clinic f={F}>
        <Doc x={1900} y={1240} s={1.65} facing={-1} mood="sad" headTilt={shake} look={[6, 0]} armR={lerp(10, 95, point)} elbowR={lerp(0, 10, point)} blink={blinkAt(F, 11)} />
      </Clinic>
    );
  }, 1400, 640),
  S(3085, 3188, 1.9, 2.05, (F) => (
    <Center x={1240} y={640}>
      <Clinic f={F} crack={ramp(F, W.fratura - 4, W.fratura + 10)} nerve={ramp(F, W.nervo - 4, W.nervo + 2)} dead={F > W.lesionado + 4 ? 1 : 0} />
    </Center>
  ), 1280, 720),
  // "Rosto deformado pra sempre."
  S(3188, 3285, 1.0, 1.1, (F) => (
    <MirrorBig f={F} flicker={0.12}>
      <Prata x={MB.x} y={MB.y} s={MB.s} bruise={0.75} lump={1} droop={eio(ramp(F, W.deformado - 6, W.deformado + 12))} mood="sad" look={[-2, 2]} blink={blinkAt(F, 2)} />
    </MirrorBig>
  ), 1340, 640),

  // ===== a festa: a Isabelle =====
  S(3285, 3408, 1.0, 1.06, (F) => {
    const turned = F >= W.isabelle - 6;
    return (
      <g>
        <Party f={F} />
        <Prata x={900} y={1270} s={1.7} bruise={0.25} lump={0.7} droop={0.6} armR={50} elbowR={80} holdR={<Cup />} mood="neutral" look={[10, 0]} blink={blinkAt(F, 4)} bob={Math.abs(Math.sin(F * 0.16)) * 6} />
        <Isa x={1650} y={1270} s={1.65} facing={-1} back={!turned} sway={Math.sin(F * 0.16) * 6} mood={F > W.isabelle + 6 ? "happy" : "neutral"} look={[6, 0]} blink={blinkAt(F, 7)} bob={Math.abs(Math.sin(F * 0.16 + 1)) * 8} />
      </g>
    );
  }, 1270, 760),
  S(3408, 3462, 1.35, 1.42, (F) => (
    <g>
      <Party f={F} />
      <Prata x={900} y={1270} s={1.7} bruise={0.25} lump={0.7} droop={0.6} armR={lerp(60, 120, Math.abs(Math.sin(F * 0.18)))} elbowR={60} armL={lerp(-10, 40, Math.abs(Math.sin(F * 0.18 + 1)))} mood="happy" look={[10, 0]} blink={blinkAt(F, 4)} />
      <Isa x={1600} y={1270} s={1.65} facing={-1} sway={Math.sin(F * 0.3) * 10} mood="happy" headTilt={-10 + Math.sin(F * 0.5) * 5} look={[6, -4]} blink={blinkAt(F, 7)} bob={Math.abs(Math.sin(F * 0.5)) * 10} />
    </g>
  ), 1250, 760),
  S(3462, 3560, 2.1, 2.22, (F) => (
    <Center x={900} y={720}>
      <Party f={F} />
      <Prata x={900} y={1270} s={1.7} bruise={0.25} lump={0.7} droop={0.6} armR={50} elbowR={80} holdR={<Cup />} mood={F < W.rido - 10 ? "surprised" : "happy"} look={[10, 0]} blink={blinkAt(F, 4)} />
    </Center>
  ), 1280, 720),

  // ===== umas semanas: o banco; "Mas não era." =====
  S(3560, 3660, 1.0, 1.06, (F) => (
    <g>
      <Street f={F} mode="dusk" bench />
      <Prata x={1200} y={1285} s={1.5} lump={0.7} droop={0.6} bruise={0.1} legL={30} legR={38} armR={20} mood="happy" look={[8, 0]} blink={blinkAt(F, 4)} />
      <Isa x={1400} y={1285} s={1.45} facing={-1} legL={30} legR={38} headTilt={-12} mood="happy" look={[6, 2]} blink={blinkAt(F, 7)} />
      <Motes f={F} n={14} seed="leaf" x0={600} x1={2000} y0={100} y1={1250} color="#e8995a" op={0.7} r={7} speed={-0.9} />
    </g>
  ), 1300, 900),
  S(3660, 3718, 2.3, 2.4, (F) => (
    <Center x={1220} y={820}>
      <Street f={F} mode="dusk" bench />
      <Prata x={1200} y={1285} s={1.5} lump={0.7} droop={0.6} bruise={0.1} legL={30} legR={38} armR={20} mood={F < W.mas ? "happy" : F < W.naoEra + 4 ? "neutral" : "sly"} look={F < W.naoEra ? [8, 0] : [-6, 2]} blink={blinkAt(F, 4)} />
      <Isa x={1400} y={1285} s={1.45} facing={-1} legL={30} legR={38} headTilt={-12} mood="happy" look={[6, 2]} blink={blinkAt(F, 7)} />
    </Center>
  ), 1280, 720),

  // ===== o celular dele; "você precisa de ajuda"; o tapa =====
  S(3718, 3845, 1.0, 1.1, (F) => (
    <RoomWith F={F} phoneGlow={{ x: 760, y: 700, k: 0.9 }}>
      <Isa x={620} y={BED(1.5)} s={1.5} legL={28} legR={36} armR={45} elbowR={95} holdR={F > W.pegou - 6 ? <Phone /> : undefined} mood={F > W.viu ? "surprised" : "neutral"} look={[8, 8]} blink={blinkAt(F, 7)} />
    </RoomWith>
  ), 820, 700),
  S(3845, 3945, 1.0, 1.05, (F) => {
    const enter = eout(ramp(F, 3845, 3878));
    const hold = eout(ramp(F, W.disse - 4, W.disse + 12));
    return (
      <RoomWith F={F} door={keys(F, [[3845, 1], [3880, 1], [3905, 0.2]])}>
        <Isa x={1250} y={1240} s={1.6} facing={1} armR={lerp(30, 100, hold)} elbowR={lerp(20, 10, hold)} holdR={<Phone />} mood="worried" look={[10, 0]} blink={blinkAt(F, 7)} />
        <Prata x={lerp(2380, 1900, enter)} y={1240} s={1.65} facing={-1} walk={enter < 1 ? F * 0.3 : 0} lump={0.7} droop={0.6} bruise={0.4} mood={F > W.ajuda ? "sly" : "neutral"} look={[8, 0]} blink={blinkAt(F, 4)} />
      </RoomWith>
    );
  }, 1550, 760),
  S(3945, 4025, 2.2, 2.32, (F) => (
    <Center x={1900} y={720}>
      <RoomWith F={F}>
        <Prata x={1900} y={1240} s={1.65} facing={-1} lump={0.7} droop={0.6} bruise={0.4} mood={F > W.fez - 6 ? "angry" : "sly"} look={[8, 2]} armR={F > W.fez ? 30 : 10} elbowR={F > W.fez ? 100 : 0} blink={blinkAt(F, 4)} />
      </RoomWith>
    </Center>
  ), 1280, 720),
  S(4025, 4050, 1.0, 1.03, (F) => {
    const up = keys(F, [[4025, 0], [4028, 0], [4038, 1]]);
    return (
      <ShadowWall f={F} tone="cool">
        <Shadow op={0.6}>
          <Figure x={1650} y={1560} s={2.6} facing={-1} coat="#000" armR={lerp(10, 165, up)} elbowR={lerp(0, 20, up)} />
          <Figure x={900} y={1560} s={2.3} facing={1} coat="#000" hair="bun" armR={60} elbowR={30} />
        </Shadow>
      </ShadowWall>
    );
  }),
  S(4050, 4095, 1.0, 1.05, (F) => (
    <g>
      <rect width={VW} height={VH} fill="#151925" />
      <ellipse cx={1280} cy={760} rx={1100} ry={420} fill="#262c3f" />
      <PhoneBig f={F} s={0.5} rot={24} cx={1280} cy={720}>
        <rect x={1010} y={90} width={540} height={1140} fill="#2a2030" />
        <Jaw x={1280} y={1320} s={1.6} f={F} hammer={1} />
      </PhoneBig>
    </g>
  ), 1280, 720),
  // "A Isabelle não gritou. Não chorou."
  S(4095, 4185, 2.0, 2.1, (F) => (
    <Center x={990} y={980}>
      <RoomWith F={F}>
        <Isa x={900} y={1490} s={1.6} legL={80} legR={86} armR={150} elbowR={150} armL={20} elbowL={40} mood="neutral" look={[10, -2]} blink={F > 4150 && F < 4154 ? 0.2 : 1} />
      </RoomWith>
    </Center>
  ), 1280, 720),
  S(4185, 4255, 2.2, 2.32, (F) => (
    <Center x={1600} y={720}>
      <RoomWith F={F}>
        <Prata x={1600} y={1240} s={1.65} facing={-1} lump={0.7} droop={0.6} bruise={0.4} mood="worried" sweat={ramp(F, 4200, 4230)} look={[-4, 8]} blink={blinkAt(F, 4)} />
      </RoomWith>
    </Center>
  ), 1280, 720),
  // "E foi embora, em silêncio."
  S(4255, 4358, 1.0, 1.05, (F) => {
    const up = ramp(F, 4255, 4270), w = ramp(F, 4268, 4318);
    const door = keys(F, [[4255, 0], [4285, 0], [4300, 1], [4322, 1], [4340, 0]]);
    const ix = lerp(900, 2330, eio(w));
    return (
      <RoomWith F={F} door={door}>
        <Prata x={1600} y={1240} s={1.65} facing={-1} lump={0.7} droop={0.6} bruise={0.4} mood="worried" look={[lerp(-8, 8, w), 4]} blink={blinkAt(F, 4)} />
        {F < 4322 && (
          <g opacity={1 - ramp(F, 4312, 4322)}>
            {up < 1 ? (
              <Isa x={900} y={lerp(1490, 1240, eio(up))} s={1.6} legL={lerp(80, 0, up)} legR={lerp(86, 0, up)} mood="neutral" look={[10, 0]} />
            ) : (
              <Isa x={ix} y={1240 + (ix > 1500 && ix < 1700 ? 40 : 0)} s={1.6} facing={1} walk={F * 0.3} mood="neutral" look={[8, 0]} blink={blinkAt(F, 7)} />
            )}
          </g>
        )}
      </RoomWith>
    );
  }, 1600, 760),

  // ===== a madrugada: o banheiro, a porta, a Isabelle =====
  S(4358, 4470, 1.0, 1.06, (F) => (
    <BathWide f={F} hammer="none" flicker={0.3}
      refl={<Prata x={REFL.x} y={REFL.y} s={REFL.s} bruise={0.6} lump={1} droop={1} mood="neutral" look={[0, 2]} blink={blinkAt(F, 1)} {...hamPose(0)} />}
      real={<Prata x={REAL.x} y={REAL.y} s={REAL.s} back {...hamPose(0)} />} />
  ), 1320, 640),
  S(4470, 4555, 1.0, 1.07, (F) => (
    <MirrorBig f={F} flicker={0.25}>
      <Prata x={MB.x} y={MB.y} s={MB.s} bruise={0.6} lump={1} droop={1} mood="neutral" look={[-2, 0]} blink={blinkAt(F, 2)} {...hamPose(0)} />
    </MirrorBig>
  ), 1340, 640),
  S(4555, 4615, 1.7, 1.8, (F) => (
    <Center x={640} y={760}>
      <MirrorBig f={F} flicker={0.25} door={keys(F, [[4555, 0], [W.porta, 0], [W.rangeu + 12, 0.3]])}>
        <Prata x={MB.x} y={MB.y} s={MB.s} bruise={0.6} lump={1} droop={1} mood="neutral" look={[-6, 0]} blink={blinkAt(F, 2)} {...hamPose(0)} />
      </MirrorBig>
    </Center>
  ), 1280, 720),
  S(4615, 4740, 1.0, 1.08, (F) => {
    const seen = F >= W.isabelle2 - 4;
    const lower = eio(ramp(F, 4712, 4730));
    const pose = lower > 0 ? { armR: lerp(58, 10, lower), elbowR: lerp(75, 0, lower), holdR: lower < 0.6 ? hamPose(0).holdR : undefined } : hamPose(0);
    return (
      <MirrorBig f={F} flicker={F < W.isabelle2 ? 0.45 : 0.1} door={0.8}
        behind={<g opacity={seen ? 1 : 0.06}><Isa x={545} y={1470} s={1.75} mood="neutral" look={[6, 0]} blink={1} /></g>}>
        <Prata x={MB.x} y={MB.y} s={MB.s} bruise={0.6} lump={1} droop={1} mood={seen ? "surprised" : "neutral"} look={seen ? [-10, 0] : [-2, 0]} blink={blinkAt(F, 2)} {...pose} />
      </MirrorBig>
    );
  }, 900, 720),
  S(4740, 4795, 1.0, 1.05, (F) => <SinkClose f={F} grab={ramp(F, 4746, W.pegou2 + 12)} lift={eio(ramp(F, W.pia2 - 4, W.pia2 + 10))} />),
  S(4795, 4862, 1.0, 1.0, () => <rect width={VW} height={VH} fill="#000" />),
  // "O Prateado nunca mais se olhou no espelho."
  S(4862, 4975, 1.0, 1.08, (F) => {
    const t = F - 4862;
    const swing = 16 * Math.sin(t * 0.09) * Math.exp(-t / 120);
    return <BathWide f={F} crack={1} hammer="floor" swing={swing} door={1} flicker={0.06} />;
  }, 1320, 560),

  // ===== a manhã: luz azul e vermelha; a calçada =====
  S(4975, 5098, 1.0, 1.06, (F) => <Street f={F} mode="dawn" police={1} lamp={false} />, 1700, 900),
  S(5098, 5178, 1.0, 1.06, (F) => (
    <g>
      <Street f={F} mode="dawn" police={1} lamp={false} />
      <Isa x={1200} y={1450} s={1.6} legL={66} legR={72} armR={20} elbowR={60} armL={25} elbowL={55} mood="sad" look={[0, 8]} headTilt={6} blink={blinkAt(F, 7)} />
      <rect width={VW} height={VH} fill={policeTint(F)} opacity={0.07} style={{ mixBlendMode: "screen" }} />
    </g>
  ), 1250, 900),
  S(5178, 5250, 2.4, 2.5, (F) => {
    const tr = Math.sin(F * 2.3) * 2.2;
    return (
      <Center x={1290} y={1240}>
        <Street f={F} mode="dawn" police={1} lamp={false} />
        <Isa x={1200} y={1450} s={1.6} legL={66} legR={72} armR={20 + tr} elbowR={60 - tr} armL={25 - tr} elbowL={55 + tr} mood="sad" look={[0, 10]} headTilt={6} blink={blinkAt(F, 7)} />
      </Center>
    );
  }, 1280, 720),

  // ===== o fim: o espelho rachado, o fantasma, a pergunta =====
  S(5250, 5388, 1.75, 1.85, (F) => {
    const g = ramp(F, 5262, 5300);
    const k = Math.max(0, Math.sin((F - 5262) * 0.16)) ** 6;
    return (
      <Center x={1320} y={500}>
        <BathWide f={F} crack={1} hammer="floor" door={1} flicker={0.06}
          refl={<Ghost op={0.75 * g} f={F}><Prata x={REFL.x} y={REFL.y} s={REFL.s} bruise={0.4} lump={0.6} mood="neutral" look={[0, 2]} blink={blinkAt(F, 1)} {...hamPose(k)} /></Ghost>} />
      </Center>
    );
  }, 1280, 720),
  S(5388, 5485, 1.85, 1.95, (F) => {
    const g = 1 - ramp(F, 5400, 5440);
    return (
      <Center x={1320} y={500}>
        <BathWide f={F} crack={1} hammer="floor" door={1} bulb={F < 5442 ? 1 : 0.04} flicker={0.06}
          refl={<Ghost op={0.75 * g} f={F}><Prata x={REFL.x} y={REFL.y} s={REFL.s} bruise={0.4} lump={0.6} mood="neutral" look={[0, 2]} blink={blinkAt(F, 1)} {...hamPose(0)} /></Ghost>} />
      </Center>
    );
  }, 1280, 720),
  S(5485, FILM_FRAMES, 2.0, 2.2, (F) => {
    const up = eio(ramp(F, W.acha - 8, W.acha + 10));
    return (
      <Center x={1210} y={900}>
        <Street f={F} mode="dawn" police={1} lamp={false} />
        <Isa x={1200} y={1450} s={1.6} legL={66} legR={72} armR={20} elbowR={60} armL={25} elbowL={55} mood="sad" look={[lerp(0, -2, up), lerp(10, -3, up)]} headTilt={lerp(6, 0, up)} blink={blinkAt(F, 7)} />
        <rect x={-400} y={-400} width={VW + 800} height={VH + 800} fill={policeTint(F)} opacity={0.08} style={{ mixBlendMode: "screen" }} />
      </Center>
    );
  }, 1280, 720),
];

// ---------- câmera: tremor de mão + solavancos nos impactos ----------
const KICKS: [number, number][] = [[W.raiva, 6], [W.outra, 4], [W.voltou, 3], [W.toc1, 5], [W.toc2, 5], [W.toc3, 6], [W.nao, 3], [W.fratura, 4], [W.isabelle2, 7], [4862, 3]];
const camera = (f: number) => {
  const A = 5;
  let dx = A * (Math.sin(f * 0.071) + 0.6 * Math.sin(f * 0.153 + 1.3) + 0.3 * Math.sin(f * 0.31 + 2));
  let dy = A * 0.8 * (Math.sin(f * 0.063 + 0.7) + 0.6 * Math.sin(f * 0.141 + 2.1) + 0.3 * Math.sin(f * 0.27));
  const rot = 0.2 * Math.sin(f * 0.05 + 0.4);
  for (const [at, amp] of KICKS) {
    const t = f - at;
    if (t >= 0 && t < 30) { const e = amp * Math.exp(-t / 6); dx += e * Math.cos((2 * Math.PI * t) / 5); dy += e * 0.7 * Math.sin((2 * Math.PI * t) / 5 + 0.6); }
  }
  return { dx, dy, rot };
};

// ---------- som: ambiências por cena + efeitos nas batidas da imagem ----------
const BEDS: [number, number, string, number][] = [
  [0, 400, "amb_bulb", 0.5], [392, 925, "amb_room_tone", 0.6], [917, 1084, "amb_city_night", 0.45], [1076, 1630, "amb_room_tone", 0.6],
  [1622, 1712, "amb_city_night", 0.45], [1704, 2532, "amb_room_tone", 0.55], [2524, 2909, "amb_bulb", 0.55], [2901, 3192, "amb_room_tone", 0.5],
  [3184, 3289, "amb_bulb", 0.5], [3281, 3564, "amb_party", 0.5], [3556, 3722, "amb_city_night", 0.4], [3714, 4362, "amb_room_tone", 0.55],
  [4354, 4795, "amb_bulb", 0.65], [4862, 4979, "amb_bulb", 0.4], [4971, 5254, "amb_city_night", 0.45], [5246, 5489, "amb_bulb", 0.35],
  [5481, FILM_FRAMES, "amb_city_night", 0.4],
];
const Beds: React.FC = () => (
  <>
    {BEDS.map(([a, b, name, v], k) => (
      <Sequence key={k} from={a} durationInFrames={b - a}>
        <Audio src={LIB(name)} loop volume={(t) => v * interpolate(t, [0, 8, b - a - 8, b - a], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
      </Sequence>
    ))}
  </>
);
const SFX: Sfx[] = [
  [W.espelho - 4, "sfx_click", 0.4], [W.marretada - 30, "sfx_whoosh", 0.15], [W.prateado - 2, "sfx_chime", 0.14],
  [W.celular - 2, "sfx_swipe", 0.3], [W.video - 3, "sfx_swipe", 0.35], [W.video2 - 3, "sfx_swipe", 0.35], [W.caras - 5, "sfx_swipe", 0.35],
  [W.odiava, "sfx_heartbeat", 0.28],
  [W.raiva - 2, "sfx_table", 0.5], [1176, "sfx_door_creak", 0.18],
  [1300, "sfx_thud", 0.5], [W.outra, "sfx_mug_break", 0.42], [1400, "sfx_zip", 0.3], [W.voltou - 2, "sfx_door_close", 0.45],
  [1594, "sfx_swipe", 0.18], [1636, "sfx_run", 0.45],
  [W.doze - 2, "sfx_scale", 0.32], [W.noventa - 2, "sfx_scale", 0.32], [W.setenta - 2, "sfx_scale", 0.32],
  [W.espelho2, "sfx_braam", 0.35],
  [W.outroVideo - 4, "sfx_swipe", 0.3], [2340, "sfx_swipe", 0.25],
  [W.martelo2 - 3, "sfx_whoosh", 0.2],
  [W.toda - 2, "sfx_click", 0.45], [2600, "sfx_whoosh", 0.12],
  [W.toc1 - 2, "sfx_tok", 0.6], [W.toc2 - 2, "sfx_tok", 0.6], [W.toc3 - 2, "sfx_tok", 0.65],
  [W.inchava, "sfx_heartbeat", 0.22],
  [W.nao - 2, "sfx_lightbox", 0.45], [W.fratura - 2, "sfx_crack", 0.4], [W.deformado - 6, "sfx_braam", 0.25],
  [W.pegou - 2, "sfx_swipe", 0.25], [W.viu - 4, "sfx_heartbeat", 0.3], [3880, "sfx_door_creak", 0.15],
  [4042, "sfx_thud", 0.55], [4052, "sfx_table", 0.12],
  [4300, "sfx_door_creak", 0.12], [4336, "sfx_door_close", 0.4],
  [W.madrugada - 6, "sfx_lightbox", 0.15],
  [W.porta - 2, "sfx_door_creak", 0.55], [4640, "sfx_heartbeat", 0.3], [W.isabelle2 - 4, "sfx_braam", 0.42],
  [4720, "sfx_hammer_drop", 0.12], [W.pegou2 + 8, "sfx_whoosh", 0.22],
  [4812, "sfx_thud", 0.6], [4845, "sfx_hammer_drop", 0.45],
  [4990, "sfx_siren", 0.3], [5140, "sfx_siren", 0.22], [5500, "sfx_siren", 0.12],
  [5440, "sfx_click", 0.35],
];

export const PrateadoFilm: React.FC = () => {
  const f = useCurrentFrame();
  const cam = camera(f);
  const fade = Math.max(1 - ramp(f, 0, 10), ramp(f, FILM_FRAMES - 24, FILM_FRAMES - 1));
  const dip = BLACK.some(([a, b]) => f >= a && f < b) ? 1 : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: "#05060a" }}>
      <Soundtrack total={FILM_FRAMES} voice={staticFile("projects/prateado/narration.wav")} voiceEnd={VOICE_END} music="music_prateado" musicLen={FILM_FRAMES} sfx={SFX} />
      <Beds />
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <filter id="toShadow" x="-20%" y="-20%" width="140%" height="140%"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" /><feGaussianBlur stdDeviation="7" /></filter>
          <filter id="sepia"><feColorMatrix type="matrix" values="0.39 0.77 0.19 0 0  0.35 0.69 0.17 0 0  0.27 0.53 0.13 0 0  0 0 0 1 0" /></filter>
          <linearGradient id="silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#eef2f6" /><stop offset="0.42" stopColor="#a2acb8" /><stop offset="0.58" stopColor="#d6dce3" /><stop offset="1" stopColor="#7c8693" /></linearGradient>
          <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity="0.1" /><stop offset="0.3" stopColor="#ffffff" stopOpacity="0.02" /><stop offset="0.36" stopColor="#ffffff" stopOpacity="0.09" /><stop offset="0.42" stopColor="#ffffff" stopOpacity="0.01" /><stop offset="1" stopColor="#bfe0ff" stopOpacity="0.06" /></linearGradient>
          <linearGradient id="glassBig" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity="0.07" /><stop offset="0.25" stopColor="#ffffff" stopOpacity="0.01" /><stop offset="0.3" stopColor="#ffffff" stopOpacity="0.06" /><stop offset="0.36" stopColor="#ffffff" stopOpacity="0" /><stop offset="1" stopColor="#bfe0ff" stopOpacity="0.05" /></linearGradient>
          <radialGradient id="bulbGlow"><stop offset="0" stopColor="#f6f0c4" stopOpacity="0.5" /><stop offset="1" stopColor="#f6f0c4" stopOpacity="0" /></radialGradient>
          <radialGradient id="hotGlow"><stop offset="0" stopColor="#fffbe8" stopOpacity="0.85" /><stop offset="1" stopColor="#fffbe8" stopOpacity="0" /></radialGradient>
          <linearGradient id="coneBulb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6f0c4" stopOpacity="0.42" /><stop offset="1" stopColor="#f6f0c4" stopOpacity="0.03" /></linearGradient>
          <linearGradient id="roomWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#141a2c" /><stop offset="1" stopColor="#1f2740" /></linearGradient>
          <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#070a14" /><stop offset="1" stopColor="#1a2340" /></linearGradient>
          <linearGradient id="duskSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a2346" /><stop offset="0.6" stopColor="#7a4a5e" /><stop offset="1" stopColor="#e08a5a" /></linearGradient>
          <linearGradient id="dawnSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5d6b86" /><stop offset="1" stopColor="#a9b0bd" /></linearGradient>
          <radialGradient id="moonGlow"><stop offset="0" stopColor="#e9e6d8" stopOpacity="0.45" /><stop offset="1" stopColor="#e9e6d8" stopOpacity="0" /></radialGradient>
          <linearGradient id="coneMoon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bcd0ff" stopOpacity="0.32" /><stop offset="1" stopColor="#bcd0ff" stopOpacity="0.02" /></linearGradient>
          <linearGradient id="hall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6e2b8" /><stop offset="1" stopColor="#c9a36a" /></linearGradient>
          <linearGradient id="hallCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6e2b8" stopOpacity="0.5" /><stop offset="1" stopColor="#f6e2b8" stopOpacity="0" /></linearGradient>
          <radialGradient id="phoneGlow"><stop offset="0" stopColor="#9fd2ff" stopOpacity="0.55" /><stop offset="1" stopColor="#9fd2ff" stopOpacity="0" /></radialGradient>
          <radialGradient id="redGlow"><stop offset="0" stopColor="#ff3b4e" stopOpacity="0.55" /><stop offset="1" stopColor="#ff3b4e" stopOpacity="0" /></radialGradient>
          <radialGradient id="blueGlow"><stop offset="0" stopColor="#4f7bff" stopOpacity="0.6" /><stop offset="1" stopColor="#4f7bff" stopOpacity="0" /></radialGradient>
          <linearGradient id="kitWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#221b17" /><stop offset="1" stopColor="#33281f" /></linearGradient>
          <radialGradient id="warmGlow"><stop offset="0" stopColor="#ffd99a" stopOpacity="0.5" /><stop offset="1" stopColor="#ffd99a" stopOpacity="0" /></radialGradient>
          <linearGradient id="coneWarm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe2a6" stopOpacity="0.5" /><stop offset="1" stopColor="#ffe2a6" stopOpacity="0.04" /></linearGradient>
          <radialGradient id="sunGlow"><stop offset="0" stopColor="#ffb070" stopOpacity="0.55" /><stop offset="1" stopColor="#ffb070" stopOpacity="0" /></radialGradient>
          <linearGradient id="coneLamp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd98a" stopOpacity="0.42" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0.03" /></linearGradient>
          <radialGradient id="lampGlow"><stop offset="0" stopColor="#ffd98a" stopOpacity="0.7" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" /></radialGradient>
          <linearGradient id="conePink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff5fa2" stopOpacity="0.45" /><stop offset="1" stopColor="#ff5fa2" stopOpacity="0.02" /></linearGradient>
          <linearGradient id="coneCyan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5ff2ff" stopOpacity="0.35" /><stop offset="1" stopColor="#5ff2ff" stopOpacity="0.02" /></linearGradient>
          <radialGradient id="coolGlow"><stop offset="0" stopColor="#dcecff" stopOpacity="0.5" /><stop offset="1" stopColor="#dcecff" stopOpacity="0" /></radialGradient>
          <linearGradient id="coneCool" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e8f4ff" stopOpacity="0.3" /><stop offset="1" stopColor="#e8f4ff" stopOpacity="0.02" /></linearGradient>
          <linearGradient id="xrayFilm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1e3550" /><stop offset="1" stopColor="#0f1d30" /></linearGradient>
          <radialGradient id="xrayGlow"><stop offset="0" stopColor="#cfe6ff" stopOpacity="0.28" /><stop offset="1" stopColor="#cfe6ff" stopOpacity="0" /></radialGradient>
          <linearGradient id="screenBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c1f2c" /><stop offset="1" stopColor="#0d0f16" /></linearGradient>
          <radialGradient id="lcdGlow"><stop offset="0" stopColor="#8ff5a8" stopOpacity="0.4" /><stop offset="1" stopColor="#8ff5a8" stopOpacity="0" /></radialGradient>
          <radialGradient id="vig" cx="0.5" cy="0.5" r="0.75"><stop offset="0.5" stopColor="#03050a" stopOpacity="0" /><stop offset="1" stopColor="#03050a" stopOpacity="0.66" /></radialGradient>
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
