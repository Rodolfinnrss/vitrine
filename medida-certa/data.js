/* Medida Certa: base de dados. Todas as medidas em milímetros.
   Fontes: séries normalizadas ISO 15 / ISO 355 / ISO 104 (rolamentos), DIN 3760 (retentores),
   ISO 3547 (buchas autolubrificantes), ISO 4184 / RMA (correias), tabelas usuais de fabricantes
   (mancais UC, buchas de fixação H, Taper-Lock, conjuntos cônicos em polegada, cruzetas Spicer). */
(() => {
'use strict';
const TAU = 2 * Math.PI;
const bore = c => ({ '00': 10, '01': 12, '02': 15, '03': 17 })[c] ?? Number(c) * 5;
const rows = s => s.trim().split(/\s*,\s*/).filter(Boolean).map(r => r.trim().split(/\s+/));
const r1 = v => Math.round(v * 10) / 10;
const ITEMS = [];
const add = (cat, kind, code, dims, x = {}) => ITEMS.push({ id: `${cat}/${kind}/${code}`, cat, kind, code, dims, ...x });

/* ---------- Rolamentos ---------- */
const T = {
  '60': `00 26 8,01 28 8,02 32 9,03 35 10,04 42 12,05 47 12,06 55 13,07 62 14,08 68 15,09 75 16,10 80 16,11 90 18,12 95 18,13 100 18,14 110 20,15 115 20,16 125 22,17 130 22,18 140 24,19 145 24,20 150 24,21 160 26,22 170 28,24 180 28,26 200 33,28 210 33,30 225 35,32 240 38,34 260 42,36 280 46,38 290 46,40 310 51`,
  '62': `00 30 9,01 32 10,02 35 11,03 40 12,04 47 14,05 52 15,06 62 16,07 72 17,08 80 18,09 85 19,10 90 20,11 100 21,12 110 22,13 120 23,14 125 24,15 130 25,16 140 26,17 150 28,18 160 30,19 170 32,20 180 34,21 190 36,22 200 38,24 215 40,26 230 40,28 250 42,30 270 45,32 290 48,34 310 52,36 320 52,38 340 55,40 360 58`,
  '63': `00 35 11,01 37 12,02 42 13,03 47 14,04 52 15,05 62 17,06 72 19,07 80 21,08 90 23,09 100 25,10 110 27,11 120 29,12 130 31,13 140 33,14 150 35,15 160 37,16 170 39,17 180 41,18 190 43,19 200 45,20 215 47,21 225 49,22 240 50,24 260 55,26 280 58,28 300 62,30 320 65`,
  '64': `03 62 17,04 72 19,05 80 21,06 90 23,07 100 25,08 110 27,09 120 29,10 130 31,11 140 33,12 150 35,13 160 37,14 180 42,15 190 45,16 200 48,17 210 52,18 225 54`,
  '68': `00 19 5,01 21 5,02 24 5,03 26 5,04 32 7,05 37 7,06 42 7,07 47 7,08 52 7,09 58 7,10 65 7,11 72 9,12 78 10,13 85 10,14 90 10,15 95 10,16 100 10,17 110 13,18 115 13,19 120 13,20 125 13`,
  '69': `00 22 6,01 24 6,02 28 7,03 30 7,04 37 9,05 42 9,06 47 9,07 55 10,08 62 12,09 68 12,10 72 12,11 80 13,12 85 13,13 90 13,14 100 16,15 105 16,16 110 16,17 120 18,18 125 18,19 130 18,20 140 20`,
  '160': `01 28 7,02 32 8,03 35 8,04 42 8,05 47 8,06 55 9,07 62 9,08 68 9,09 75 10,10 80 10,11 90 11,12 95 11,13 100 11,14 110 13,15 115 13,16 125 14`,
  '22': `00 30 14,01 32 14,02 35 14,03 40 16,04 47 18,05 52 18,06 62 20,07 72 23,08 80 23,09 85 23,10 90 23,11 100 25,12 110 28,13 120 31,14 125 31,15 130 31,16 140 33,17 150 36,18 160 40,19 170 43,20 180 46,22 200 53,24 215 58,26 230 64,28 250 68,30 270 73,32 290 80,34 310 86,36 320 86,38 340 92,40 360 98`,
  '23': `02 42 17,03 47 19,04 52 21,05 62 24,06 72 27,07 80 31,08 90 33,09 100 36,10 110 40,11 120 43,12 130 46,13 140 48,14 150 51,15 160 55,16 170 58,17 180 60,18 190 64,19 200 67,20 215 73,22 240 80,24 260 86,26 280 93,28 300 102,30 320 108`
};
const ser = (kind, table, code, from, to, x) => {
  for (const [c, D, B] of rows(table)) {
    const n = Number(c);
    if (n < from || n > to) continue;
    const k = code(c);
    add('rol', kind, k, { d: bore(c), D: +D, B: +B }, x ? x(k) : {});
  }
};
const VB = k => ({ v: `${k} aberto · ${k}-ZZ (2Z, blindado metal) · ${k}-2RS (2RSH, DDU, LLU: vedado borracha) · ${k}-NR (canal + anel elástico)` });
for (const s of ['60', '62', '63', '64', '68', '69', '160']) ser('esferas', T[s], c => s + c, 0, 99, VB);
const list = (kind, s, x) => { for (const [k, d, D, B] of rows(s)) add('rol', kind, k, { d: +d, D: +D, B: +B }, x ? x(k) : {}); };
list('esferas', `623 3 10 4,624 4 13 5,625 5 16 5,626 6 19 6,627 7 22 7,628 8 24 8,629 9 26 8,634 4 16 5,635 5 19 6,636 6 22 7,637 7 26 9,638 8 28 9,639 9 30 10,604 4 12 4,605 5 14 5,606 6 17 6,607 7 19 6,608 8 22 7,609 9 24 7,694 4 11 4,695 5 13 4,696 6 15 5,697 7 17 5,698 8 19 6,699 9 20 6,684 4 9 2.5,685 5 11 3,686 6 13 3.5,687 7 14 3.5,688 8 16 4,689 9 17 4,MR63 3 6 2.5,MR74 4 7 2.5,MR84 4 8 3,MR85 5 8 2.5,MR95 5 9 3,MR105 5 10 4,MR106 6 10 3,MR115 5 11 4,MR117 7 11 3,MR126 6 12 4,MR128 8 12 3.5,MR137 7 13 4,MR148 8 14 4,60/22 22 44 12,60/28 28 52 12,60/32 32 58 13,62/22 22 50 14,62/28 28 58 16,62/32 32 65 17,63/22 22 56 16,63/28 28 68 18,63/32 32 75 20`, VB);

const VA = k => ({ v: `${k} (contato 40°) · ${k.replace(' B', '')} AC (25°) · par DB/DF/DT para montagem dupla` });
ser('contato', T['60'], c => `70${c} C`, 0, 20, k => ({ v: `${k} (15°) · ${k.replace(' C', '')} AC (25°) · uso em fusos e altas rotações` }));
ser('contato', T['62'], c => `72${c} B`, 0, 40, VA);
ser('contato', T['63'], c => `73${c} B`, 0, 30, VA);
list('contato', `3200 10 30 14,3201 12 32 15.9,3202 15 35 15.9,3203 17 40 17.5,3204 20 47 20.6,3205 25 52 20.6,3206 30 62 23.8,3207 35 72 27,3208 40 80 30.2,3209 45 85 30.2,3210 50 90 30.2,3211 55 100 33.3,3212 60 110 36.5,3213 65 120 38.1,3214 70 125 39.7,3215 75 130 41.3,3216 80 140 44.4,3302 15 42 19,3303 17 47 22.2,3304 20 52 22.2,3305 25 62 25.4,3306 30 72 30.2,3307 35 80 34.9,3308 40 90 36.5,3309 45 100 39.7,3310 50 110 44.4,3311 55 120 49.2,3312 60 130 54,3313 65 140 58.7`,
  k => ({ v: `${k} A (carreira dupla) · ${k}-2Z · ${k}-2RS · antiga série 5${k.slice(1)}` }));

const VS = k => ({ v: `${k} · ${k} K (furo cônico, usa bucha de fixação) · ${k}-2RS · ${k} E (reforçado)` });
ser('autocomp', T['62'], c => '12' + c, 0, 22, VS);
ser('autocomp', T['63'], c => '13' + c, 0, 22, VS);
ser('autocomp', T['22'], c => '22' + c, 0, 22, VS);
ser('autocomp', T['23'], c => '23' + c, 2, 22, VS);

const VC = k => ({ v: `NU · NJ · NUP · N · NF ${k.replace(/^NU /, '')}: mesmas medidas, muda só a posição dos rebordos (veja Como medir)` });
ser('cilindricos', T['62'], c => `NU 2${c} E`, 2, 40, VC);
ser('cilindricos', T['63'], c => `NU 3${c} E`, 3, 30, VC);
ser('cilindricos', T['22'], c => `NU 22${c} E`, 3, 22, VC);
ser('cilindricos', T['23'], c => `NU 23${c} E`, 3, 22, VC);
ser('cilindricos', T['60'], c => `NU 10${c}`, 5, 40, VC);

const cone = (pre, s, x) => { for (const [c, D, B] of rows(s)) add('rol', 'conicos', pre + c, { d: bore(c), D: +D, B: +B }, x || { v: 'Conjunto cone + capa (pista externa). Medida T = largura total montado.' }); };
cone('302', `02 35 11.75,03 40 13.25,04 47 15.25,05 52 16.25,06 62 17.25,07 72 18.25,08 80 19.75,09 85 20.75,10 90 21.75,11 100 22.75,12 110 23.75,13 120 24.75,14 125 26.25,15 130 27.25,16 140 28.25,17 150 30.5,18 160 32.5,19 170 34.5,20 180 37,22 200 41,24 215 43.5`);
cone('303', `02 42 14.25,03 47 15.25,04 52 16.25,05 62 18.25,06 72 20.75,07 80 22.75,08 90 25.25,09 100 27.25,10 110 29.25,11 120 31.5,12 130 33.5,13 140 36,14 150 38,15 160 40,16 170 42.5,17 180 44.5,18 190 46.5,19 200 49.5,20 215 51.5`);
cone('320', `04 42 15,05 47 15,06 55 17,07 62 18,08 68 19,09 75 20,10 80 20,11 90 23,12 95 23,13 100 23,14 110 25,15 115 25,16 125 29,17 130 29,18 140 32,19 145 32,20 150 32`);
cone('322', `04 47 19.25,05 52 19.25,06 62 21.25,07 72 24.25,08 80 24.75,09 85 24.75,10 90 24.75,11 100 26.75,12 110 29.75,13 120 32.75,14 125 33.25,15 130 33.25,16 140 35.25,17 150 38.5,18 160 42.5,19 170 45.5,20 180 49`);
cone('323', `03 47 20.25,04 52 22.25,05 62 25.25,06 72 28.75,07 80 32.75,08 90 35.25,09 100 38.25,10 110 42.25,11 120 45.5,12 130 48.5,13 140 51,14 150 54,15 160 58,16 170 61.5`);
cone('330', `05 47 17,06 55 20,07 62 21,08 68 22,09 75 24,10 80 24,11 90 27,12 95 27,13 100 27,14 110 31,15 115 31`);
cone('332', `05 52 22,06 62 25,07 72 28,08 80 32,09 85 32,10 90 32,11 100 35,12 110 38,13 120 41,14 125 41,15 130 41`);
cone('313', `05 62 18.25,06 72 20.75,07 80 22.75,08 90 25.25,09 100 27.25,10 110 29.25,11 120 31.5,12 130 33.5,13 140 36,14 150 38`, { v: 'Ângulo de contato maior (carga axial alta). Conjunto cone + capa.' });
for (const [k, d, D, B] of rows(`LM11749/LM11710 17.462 39.878 13.843,LM11949/LM11910 19.05 45.237 15.494,LM12749/LM12710 21.987 45.237 15.494,M12649/M12610 21.43 50.005 17.526,L21549/L21511 15.875 34.988 10.998,11590/11520 15.875 42.862 14.288,09067/09195 19.05 49.225 18.034,L44643/L44610 25.4 50.292 14.224,L44649/L44610 26.988 50.292 14.224,L45449/L45410 29 50.292 14.224,M84548/M84510 25.4 57.15 19.431,15101/15245 25.4 62 19.05,M86649/M86610 30.162 64.292 21.433,LM67048/LM67010 31.75 59.131 15.875,15123/15245 31.75 62 19.05,14125A/14276 31.75 69.012 19.845,HM88542/HM88510 31.75 73.025 29.37,2580/2523 31.75 83.058 25.4,M88048/M88010 33.338 68.262 22.225,L68149/L68110 34.987 59.131 15.875,L68149/L68111 34.987 59.974 15.875,LM48548/LM48510 34.925 65.088 18.034,HM88649/HM88610 34.925 72.233 25.4,25877/25821 34.925 73.025 23.812,HM89449/HM89410 36.512 76.2 29.37,JL69349/JL69310 38 63 17,LM29749/LM29710 38.1 65.088 18.034,LM300849/LM300811 40.988 67.975 17.5,LM501349/LM501310 41.275 73.431 19.558,HM801346/HM801310 41.275 82.55 26.543,HM803146/HM803110 41.275 88.9 30.162,25580/25520 44.45 82.931 23.812,HM803149/HM803110 44.45 88.9 30.162,HM903249/HM903210 44.45 95.25 30.958,LM102949/LM102910 45.242 73.431 19.558,LM603049/LM603011 45.242 77.788 19.842,25590/25520 45.618 82.931 23.812,LM503349/LM503310 45.987 74.976 18,JLM104948/JLM104910 50 82 21.5,JM205149/JM205110 50 90 28,LM104949/LM104911 50.8 82.55 21.59,LM104949/LM104912 50.8 82.931 21.59,3782/3720 50.8 93.264 30.162,LM806649/LM806610 54.988 90 23,JLM506849/JLM506810 55 90 23,387A/382A 57.15 96.838 21,39581/39520 63.5 112.712 30.162,HM212049/HM212011 66.675 122.238 38.1,3984/3920 66.675 112.712 30.162,JLM714149/JLM714110 75 115 25,HM218248/HM218210 89.974 146.975 40`))
  add('rol', 'conicos', k, { d: +d, D: +D, B: +B }, { v: `Conjunto em polegada: cone ${k.split('/')[0]} + capa ${k.split('/')[1]}. Podem ser comprados separados.` });

const VE = k => ({ v: `${k} E · CC · CA · MB · ${k} K (furo cônico) · W33 (canal e furos de lubrificação)` });
ser('esfericos', T['22'], c => '222' + c, 5, 40, VE);
ser('esfericos', T['23'], c => '223' + c, 8, 30, VE);
ser('esfericos', T['63'], c => '213' + c, 4, 20, VE);
const sph = (pre, s) => { for (const [c, D, B] of rows(s)) add('rol', 'esfericos', pre + c, { d: bore(c), D: +D, B: +B }, VE(pre + c)); };
sph('230', `22 170 45,24 180 46,26 200 52,28 210 53,30 225 56,32 240 60,34 260 67,36 280 74,38 290 75,40 310 82`);
sph('231', `20 165 52,22 180 56,24 200 62,26 210 64,28 225 68,30 250 80,32 270 86,34 280 88,36 300 96,38 320 104,40 340 112`);
sph('232', `18 160 52.4,20 180 60.3,22 200 69.8,24 215 76,26 230 80,28 250 88,30 270 96,32 290 104,34 310 110,36 320 112,38 340 120,40 360 128`);

const thr = (pre, s) => { for (const [c, D, B] of rows(s)) add('rol', 'axiais', pre + c, { d: bore(c), D: +D, B: +B }, { v: 'Arruela do eixo (furo d) + arruela da caixa + gaiola com esferas. Só carga axial.' }); };
thr('511', `00 24 9,01 26 9,02 28 9,03 30 9,04 35 10,05 42 11,06 47 11,07 52 12,08 60 13,09 65 14,10 70 14,11 78 16,12 85 17,13 90 18,14 95 18,15 100 19,16 105 19,17 110 19,18 120 22,20 135 25`);
thr('512', `00 26 11,01 28 11,02 32 12,03 35 12,04 40 14,05 47 15,06 52 16,07 62 18,08 68 19,09 73 20,10 78 22,11 90 25,12 95 26,13 100 27,14 105 27,15 110 27,16 115 28,17 125 31,18 135 35,20 150 38`);
thr('513', `04 47 18,05 52 18,06 60 21,07 68 24,08 78 26,09 85 28,10 95 31,11 105 35,12 110 35,13 115 36,14 125 40,15 135 44,16 140 44,17 150 49,18 155 50,20 170 55`);

list('agulhas', `HK0306 3 6.5 6,HK0408 4 8 8,HK0509 5 9 9,HK0608 6 10 8,HK0609 6 10 9,HK0709 7 11 9,HK0808 8 12 8,HK0810 8 12 10,HK0910 9 13 10,HK1010 10 14 10,HK1012 10 14 12,HK1210 12 18 10,HK1212 12 18 12,HK1312 13 19 12,HK1412 14 20 12,HK1416 14 20 16,HK1512 15 21 12,HK1516 15 21 16,HK1612 16 22 12,HK1616 16 22 16,HK1712 17 23 12,HK1812 18 24 12,HK1816 18 24 16,HK2010 20 26 10,HK2012 20 26 12,HK2016 20 26 16,HK2020 20 26 20,HK2212 22 28 12,HK2216 22 28 16,HK2220 22 28 20,HK2512 25 32 12,HK2516 25 32 16,HK2520 25 32 20,HK2816 28 35 16,HK2820 28 35 20,HK3012 30 37 12,HK3016 30 37 16,HK3020 30 37 20,HK3516 35 42 16,HK3520 35 42 20,HK4012 40 47 12,HK4016 40 47 16,HK4020 40 47 20,HK4516 45 52 16,HK4520 45 52 20,HK5020 50 58 20,HK5025 50 58 25`,
  k => ({ v: `${k} (casca aberta) · BK${k.slice(2)} (fundo fechado) · ${k}-2RS. d = Fw, diâmetro sobre as agulhas = eixo.` }));
for (const [c, D, B] of rows(`00 22 13,01 24 13,02 28 13,03 30 13,04 37 17,05 42 17,06 47 17,07 55 20,08 62 22,09 68 22,10 72 22,11 80 25,12 85 25,13 90 25,14 100 30`))
  add('rol', 'agulhas', 'NA49' + c, { d: bore(c), D: +D, B: +B }, { v: `NA49${c} (com anel interno) · RNA49${c} (sem anel interno, d = ${({ '00': 14, '01': 16, '02': 20, '03': 22, '04': 25, '05': 30, '06': 35, '07': 42, '08': 48, '09': 52, '10': 58, '11': 63, '12': 68, '13': 72, '14': 80 })[c]} mm)` });

const UC2 = { '01': [47, 31], '02': [47, 31], '03': [47, 31], '04': [47, 31], '05': [52, 34.1], '06': [62, 38.1], '07': [72, 42.9], '08': [80, 49.2], '09': [85, 49.2], '10': [90, 51.6], '11': [100, 55.6], '12': [110, 65.1], '13': [120, 65.1], '14': [125, 74.6], '15': [130, 77.8], '16': [140, 82.6], '17': [150, 85.7], '18': [160, 96] };
const UC3 = { '05': [62, 38], '06': [72, 43], '07': [80, 48], '08': [90, 52], '09': [100, 57], '10': [110, 61], '11': [120, 66], '12': [130, 71], '13': [140, 75], '14': [150, 78], '15': [160, 82], '16': [170, 86] };
const UCIN = { '04': [12], '05': [14, 15, 16], '06': [17, 18, 19, 20], '07': [20, 21, 22, 23], '08': [24, 25], '09': [26, 27, 28], '10': [30, 31, 32], '11': [32, 34, 35], '12': [36, 38, 39], '13': [40], '14': [44], '15': [47, 48], '16': [50] };
const inch16 = n => { const w = Math.floor(n / 16), f = n % 16; let a = f, b = 16; while (a && a % 2 === 0) { a /= 2; b /= 2; } return (w ? w : '') + (f ? (w ? '-' : '') + a + '/' + b : '') + '″'; };
const UCV = k => ({ v: `${k} (parafuso de fixação) · SB/SA (anel excêntrico) · UK${k.slice(2)} + H (bucha). Corpo do mancal: P, F, FL, T, FC…` });
for (const [c, [D, B]] of Object.entries(UC2)) add('rol', 'insert', 'UC2' + c, { d: bore(c), D, B }, UCV('UC2' + c));
for (const [c, [D, B]] of Object.entries(UC3)) add('rol', 'insert', 'UC3' + c, { d: bore(c), D, B }, UCV('UC3' + c));
for (const [c, ns] of Object.entries(UCIN)) for (const n of ns) add('rol', 'insert', `UC2${c}-${n}`, { d: +(n * 25.4 / 16).toFixed(3), D: UC2[c][0], B: UC2[c][1] }, { v: `Furo em polegada: ${inch16(n)}. Mesmo corpo do UC2${c}.` });

/* ---------- Retentores (DIN 3760 e medidas comerciais) ---------- */
for (const [d, D, b] of rows(`6 16 7,6 22 7,7 22 7,8 22 7,8 24 7,9 22 7,10 19 7,10 22 7,10 26 7,11 22 7,12 22 7,12 24 7,12 28 7,12 30 7,12 32 7,14 24 7,14 28 7,14 30 7,15 26 7,15 30 7,15 32 7,15 35 7,16 28 7,16 30 7,16 32 7,17 28 7,17 30 7,17 32 7,17 35 7,17 40 7,18 28 7,18 30 7,18 32 7,18 35 7,19 30 7,19 32 7,19 35 7,20 30 7,20 32 7,20 35 7,20 40 7,20 42 7,20 47 7,22 32 7,22 35 7,22 40 7,22 42 7,22 47 7,24 35 7,24 37 7,24 40 7,24 47 7,25 35 7,25 37 7,25 38 7,25 40 7,25 42 7,25 45 7,25 47 7,25 52 7,26 37 7,26 42 7,28 38 7,28 40 7,28 42 7,28 47 7,28 52 7,30 40 7,30 42 7,30 45 7,30 47 7,30 50 7,30 52 7,30 55 7,30 62 7,32 42 7,32 45 8,32 47 8,32 52 8,35 45 7,35 47 7,35 50 7,35 52 7,35 55 8,35 62 7,35 72 8,36 47 7,36 52 7,38 50 7,38 52 7,38 55 7,38 58 8,38 62 7,40 52 7,40 55 7,40 58 8,40 60 8,40 62 7,40 68 8,40 72 7,42 55 8,42 56 7,42 62 8,42 72 8,44 60 8,45 60 8,45 62 8,45 65 8,45 68 8,45 72 8,48 62 8,48 65 10,48 72 8,50 65 8,50 68 8,50 70 8,50 72 8,50 80 8,52 68 8,52 72 8,55 70 8,55 72 8,55 75 8,55 80 8,56 70 8,56 72 8,58 72 8,58 80 8,60 75 8,60 80 8,60 85 8,60 90 8,62 80 8,62 85 10,63 85 10,65 80 8,65 85 10,65 90 10,68 90 10,70 85 8,70 90 10,70 95 10,70 100 10,72 95 10,75 90 10,75 95 10,75 100 10,78 100 10,80 100 10,80 105 10,80 110 10,85 105 10,85 110 12,85 120 12,90 110 12,90 115 12,90 120 12,95 115 10,95 120 12,95 125 12,100 120 12,100 125 12,100 130 12,105 125 12,105 130 12,110 130 12,110 140 12,115 140 12,120 140 12,120 150 12,125 150 12,130 150 12,130 160 12,135 160 12,140 160 13,140 170 15,145 175 15,150 180 15,155 180 15,160 190 15,170 200 15,180 210 15,190 220 15,200 230 15,210 240 15,220 250 15,230 260 15,240 270 15,250 280 15,260 300 20,280 320 20,300 340 20,320 360 20,340 380 20,360 400 20,380 420 20,400 440 20,420 460 20,440 480 20,460 500 20,480 520 20,500 540 20`))
  add('ret', 'radial', `${d}x${D}x${b}`, { d: +d, D: +D, b: +b }, { v: 'Perfis: BA (simples, com mola) · BASL (com lábio guarda-pó) · B1/B2 (capa metálica). Materiais: NBR (padrão), FKM/Viton (calor, até 200 °C).' });

/* ---------- Cruzetas ---------- */
for (const [k, D, L, v] of [
  ['Spicer 1310', 27.0, 81.8, 'Série 1310: capa 1-1/16″, comprimento 3-7/32″. Picapes e utilitários leves.'],
  ['Spicer 1330', 27.0, 92.1, 'Série 1330: capa 1-1/16″, comprimento 3-5/8″.'],
  ['Spicer 1350', 30.2, 92.1, 'Série 1350: capa 1-3/16″, comprimento 3-5/8″.'],
  ['Spicer 1410', 30.2, 106.4, 'Série 1410: capa 1-3/16″, comprimento 4-3/16″.'],
  ['Spicer 1480', 34.9, 106.4, 'Série 1480: capa 1-3/8″, comprimento 4-3/16″.'],
  ['Spicer 1550', 34.9, 125.4, 'Série 1550: capa 1-3/8″, comprimento 4-15/16″.'],
  ['23,8 x 61,3', 23.83, 61.25, 'Medida comercial comum (capa 15/16″).']
]) add('cru', 'cardan', k, { D, L }, { v });

/* ---------- Mancais ---------- */
const P2 = { '04': [33.3, 127, 95], '05': [36.5, 140, 105], '06': [42.9, 165, 121], '07': [47.6, 167, 127], '08': [49.2, 184, 137], '09': [54, 190, 146], '10': [57.2, 206, 159], '11': [63.5, 219, 171], '12': [69.8, 241, 184], '13': [76.2, 265, 203], '14': [79.4, 266, 210], '15': [82.6, 275, 217], '16': [88.9, 292, 232], '17': [95.2, 310, 247], '18': [101.6, 327, 262] };
const F2 = { '04': [86, 64], '05': [95, 70], '06': [108, 83], '07': [117, 92], '08': [130, 102], '09': [137, 105], '10': [143, 111], '11': [162, 130], '12': [175, 143], '13': [187, 149], '14': [193, 152], '15': [200, 159], '16': [208, 165], '17': [220, 175], '18': [235, 187] };
const FL2 = { '04': [113, 90], '05': [130, 99], '06': [148, 117], '07': [161, 130], '08': [175, 144], '09': [188, 148], '10': [197, 157], '11': [224, 184], '12': [250, 202], '13': [258, 210], '14': [265, 216], '15': [275, 225], '16': [290, 233] };
const housing = c => (+c <= 4 ? '04' : c);
const inserts = () => {
  const out = [];
  for (const c of Object.keys(UC2)) out.push([c, '', bore(c)]);
  for (const [c, ns] of Object.entries(UCIN)) for (const n of ns) out.push([c, '-' + n, +(n * 25.4 / 16).toFixed(3)]);
  return out;
};
for (const [c, sfx, d] of inserts()) {
  const h = housing(c), ins = `UC2${c}${sfx}`;
  if (P2[h]) add('man', 'ucp', `UCP2${c}${sfx}`, { d, H: P2[h][0], J: P2[h][2], L: P2[h][1] }, { v: `Mancal de pedestal ferro fundido P2${h} + rolamento ${ins}.` });
  if (F2[h]) add('man', 'ucf', `UCF2${c}${sfx}`, { d, L: F2[h][0], J: F2[h][1] }, { v: `Flange quadrado 4 furos F2${h} + rolamento ${ins}.` });
  if (FL2[h]) add('man', 'ucfl', `UCFL2${c}${sfx}`, { d, L: FL2[h][0], J: FL2[h][1] }, { v: `Flange oval 2 furos FL2${h} + rolamento ${ins}.` });
}
for (const [k, d, H, L, J, b] of rows(`SN505 20 40 165 130 1205K/2205K/22205K,SN506 25 50 185 150 1206K/2206K/22206K,SN507 30 50 185 150 1207K/2207K/22207K,SN508 35 60 205 170 1208K/2208K/22208K,SN509 40 60 205 170 1209K/2209K/22209K,SN510 45 60 205 170 1210K/2210K/22210K,SN511 50 70 255 210 1211K/2211K/22211K,SN512 55 70 255 210 1212K/2212K/22212K,SN513 60 80 275 230 1213K/2213K/22213K,SN515 65 80 280 230 1215K/2215K/22215K,SN516 70 95 315 260 1216K/2216K/22216K,SN517 75 95 320 260 1217K/2217K/22217K,SN518 80 100 345 290 1218K/2218K/22218K,SN520 90 112 380 320 1220K/2220K/22220K,SN522 100 125 410 350 1222K/2222K/22222K`))
  add('man', 'sn', k, { d: +d, H: +H, J: +J, L: +L }, { v: `Caixa bipartida. Rolamento ${b} com bucha de fixação. d = eixo com bucha.` });

/* ---------- Selos mecânicos (diâmetros de eixo usuais por tipo) ---------- */
const MET = [10, 12, 14, 15, 16, 18, 19, 20, 22, 24, 25, 28, 30, 32, 33, 35, 38, 40, 43, 45, 48, 50, 53, 55, 58, 60, 63, 65, 68, 70, 75, 80, 85, 90, 95, 100];
const POL = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40];
const selo = (kind, mm, pol, v) => {
  for (const d of mm) add('sel', kind, `eixo ${String(d).replace('.', ',')} mm`, { d1: d }, { v });
  for (const n of pol) add('sel', kind, `eixo ${inch16(n)}`, { d1: +(n * 25.4 / 16).toFixed(3) }, { v });
};
selo('bomba', [8, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 25, 28, 30, 32, 35, 38, 40], [8, 10, 12], 'Selo de bomba pequena (BT-AR, 301, 155): mola cônica, sede cerâmica em copo de borracha. Faces carvão x cerâmica.');
selo('fole', MET.filter(d => d <= 80), POL, 'Fole de borracha + mola (tipo 21, 2100, MG1, 560): tolera desalinhamento. Sede com anel O ou copo de borracha.');
selo('mola', MET, POL, 'Mola cônica única (tipo 1, M3N, BIA) ou multimolas: sentido de giro importa na mola cônica.');
selo('cartucho', [25, 28, 30, 32, 35, 38, 40, 43, 45, 48, 50, 53, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100], [16, 20, 24, 28, 32], 'Cartucho (montado na luva com sobreposta): meça eixo, furação da sobreposta e profundidade da câmara.');

/* ---------- Correias ---------- */
const VPROF = { Z: [10, 6], A: [13, 8], B: [17, 11], C: [22, 14], D: [32, 19], E: [38, 23] };
const VRANGE = { Z: [20, 60, 1], A: [20, 120, 1], B: [24, 150, 1], C: [51, 180, 1], D: [120, 300, 5], E: [180, 360, 10] };
for (const [p, [W, H]] of Object.entries(VPROF)) {
  const [a, b, s] = VRANGE[p];
  for (let n = a; n <= b; n += s) {
    const li = n * 25.4;
    add('cor', 'v', `${p}${n}`, { W, H, P: Math.round(li + TAU * H) }, { v: `Perfil ${p} (${W} x ${H} mm). Comprimento interno ${n}″ = ${Math.round(li)} mm · externo ≈ ${Math.round(li + TAU * H)} mm.` });
  }
}
const R40 = [500, 530, 560, 600, 630, 670, 710, 750, 800, 850, 900, 950, 1000, 1060, 1120, 1180, 1250, 1320, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2120, 2240, 2360, 2500, 2650, 2800, 3000, 3150, 3350, 3550, 3750, 4000, 4250, 4500, 4750, 5000, 5300, 5600, 6000, 6300, 6700, 7100, 7500, 8000, 8500, 9000, 9500, 10000, 10600, 11200, 11800, 12500];
const NPROF = { SPZ: [9.7, 8, 13, 630, 3550], SPA: [12.7, 10, 18, 800, 4500], SPB: [16.3, 13, 22, 1250, 8000], SPC: [22, 18, 30, 2000, 12500] };
for (const [p, [W, H, off, a, b]] of Object.entries(NPROF))
  for (const ld of R40.filter(x => x >= a && x <= b)) add('cor', 'estreita', `${p} ${ld}`, { W, H, P: ld + off }, { v: `Perfil estreito ${p} (${W} x ${H} mm). Comprimento primitivo Ld ${ld} mm · externo ≈ ${ld + off} mm.` });
const UPROF = { '3V': [9.5, 8, 250, 1400], '5V': [16, 13.5, 500, 3550], '8V': [25.4, 23, 1000, 6000] };
for (const [p, [W, H, a, b]] of Object.entries(UPROF))
  for (const c of R40.map(x => x / 2).concat(R40).filter(x => x >= a && x <= b && Number.isInteger(x)).filter((x, i, s) => s.indexOf(x) === i).sort((x, y) => x - y))
    add('cor', 'estreita', `${p}${c}`, { W, H, P: Math.round(c / 10 * 25.4) }, { v: `Perfil ${p} (${W} x ${H} mm). Comprimento externo ${c / 10}″ = ${Math.round(c / 10 * 25.4)} mm.` });
for (const [p, s, use] of [['PH', 1.6, 'eletrodomésticos pequenos'], ['PJ', 2.34, 'máquinas de lavar, ferramentas, esteiras'], ['PK', 3.56, 'automotiva (alternador, direção, ar)'], ['PL', 4.7, 'industrial média'], ['PM', 9.4, 'industrial pesada']])
  add('cor', 'polyv', `Perfil ${p}`, { p: s }, { v: `Poly-V (micro-V) ${p}: passo entre nervuras ${String(s).replace('.', ',')} mm. Uso: ${use}. Designação: nº de nervuras + perfil + comprimento efetivo (ex.: 6${p}1045).`, prof: p });
for (const [p, s, f, use] of [['MXL', 2.032, 'trap', 'impressoras, robótica leve'], ['XL', 5.08, 'trap', 'máquinas leves'], ['L', 9.525, 'trap', 'industrial leve'], ['H', 12.7, 'trap', 'industrial'], ['XH', 22.225, 'trap', 'industrial pesada'], ['T2.5', 2.5, 'tm', 'instrumentos'], ['T5', 5, 'tm', 'portões, máquinas'], ['T10', 10, 'tm', 'industrial'], ['T20', 20, 'tm', 'industrial pesada'], ['AT5', 5, 'at', 'transporte linear'], ['AT10', 10, 'at', 'transporte linear'], ['3M', 3, 'htd', 'HTD, dente redondo'], ['5M', 5, 'htd', 'HTD, dente redondo'], ['8M', 8, 'htd', 'HTD, dente redondo (motores, bombas)'], ['14M', 14, 'htd', 'HTD pesada'], ['GT2', 2, 'gt', 'impressoras 3D, CNC'], ['GT3', 3, 'gt', 'robótica, CNC']])
  add('cor', 'sinc', `Perfil ${p}`, { p: s }, { v: `Sincronizada ${p}: passo ${String(s).replace('.', ',')} mm, dente ${({ trap: 'trapezoidal (polegada)', tm: 'trapezoidal métrico', at: 'trapezoidal largo', htd: 'curvo (HTD)', gt: 'curvo modificado (GT)' })[f]}. Uso: ${use}.`, prof: p, fam: f });

/* ---------- Buchas ---------- */
const HS = (ser, s, use) => { for (const [c, d1, B1] of rows(s)) add('buc', 'fixacao', ser + c, { d1: +d1, B1: +B1 }, { v: `Para rolamento com furo cônico d ${bore(c.slice(-2))} mm (${use(c.slice(-2))}). Porca KM${+c.slice(-2)} + arruela MB${+c.slice(-2)}.` }); };
HS('H2', `04 17 24,05 20 26,06 25 27,07 30 29,08 35 31,09 40 33,10 45 35,11 50 37,12 55 38,13 60 40,15 65 43,16 70 46,17 75 50,18 80 52,20 90 58,22 100 63`, c => `12${c}K`);
HS('H3', `04 17 28,05 20 29,06 25 31,07 30 35,08 35 36,09 40 39,10 45 42,11 50 45,12 55 47,13 60 50,15 65 55,16 70 59,17 75 63,18 80 65,20 90 71,22 100 77`, c => `13${c}K, 22${c}K, 222${c}K`);
HS('H23', `05 20 35,06 25 38,07 30 43,08 35 46,09 40 50,10 45 55,11 50 59,12 55 62,13 60 65,15 65 73,16 70 78,17 75 82,18 80 86,20 90 97,22 100 105`, c => `23${c}K, 223${c}K`);
for (const [k, a, b, L] of rows(`1008 9 25 22.3,1108 9 28 22.3,1210 11 32 25.4,1215 11 32 38.1,1310 14 35 25.4,1610 14 42 25.4,1615 14 42 38.1,2012 14 50 31.8,2017 14 50 44.5,2517 16 65 44.5,2525 16 65 63.5,3020 25 75 50.8,3030 35 75 76.2,3525 35 90 63.5,3535 35 90 88.9,4030 40 100 76.2,4040 40 100 101.6,4535 55 110 88.9,4545 55 110 114.3,5040 70 125 101.6,5050 70 125 127`))
  add('buc', 'taper', `Taper-Lock ${k}`, { d: [+a, +b], L: +L }, { v: `Bucha cônica ${k}: furo para eixo de ${a} a ${b} mm (com rasgo de chaveta), comprimento ${L} mm. O furo é usinado na medida do eixo.` });
const DU = { 3: [4.5, '3 4 5 6'], 4: [5.5, '3 4 6 10'], 5: [7, '5 8 10'], 6: [8, '6 8 10'], 7: [9, '10'], 8: [10, '6 8 10 12'], 10: [12, '6 8 10 12 15 20'], 12: [14, '8 10 12 15 20 25'], 13: [15, '10 20'], 14: [16, '10 12 15 20 25'], 15: [17, '10 12 15 20 25'], 16: [18, '10 12 15 20 25'], 18: [20, '10 15 20 25'], 20: [23, '10 15 20 25 30'], 22: [25, '15 20 25 30'], 24: [27, '15 20 25 30'], 25: [28, '15 20 25 30 40 50'], 28: [32, '20 25 30'], 30: [34, '20 25 30 40'], 32: [36, '20 30 40'], 35: [39, '20 30 35 40 50'], 40: [44, '20 30 40 50'], 45: [50, '20 30 40 50'], 50: [55, '20 30 40 50 60'], 55: [60, '30 40 50 60'], 60: [65, '30 40 50 60 70'], 65: [70, '30 50 70'], 70: [75, '40 50 70'], 75: [80, '40 60 80'], 80: [85, '40 60 80 100'], 90: [95, '50 60 100'], 100: [105, '50 60 100'] };
const pad = n => String(n).padStart(2, '0');
for (const [d, [D, Ls]] of Object.entries(DU)) for (const L of Ls.split(' '))
  add('buc', 'du', `${pad(d)}${pad(L)} DU`, { d: +d, D, L: +L }, { v: `Bucha autolubrificante (aço + bronze + PTFE, ISO 3547): ${d} x ${D} x ${L} mm. Equivalentes: PAP ${pad(d)}${pad(L)} P10, SF-1 ${pad(d)}${pad(L)}.` });

/* ---------- Categorias ---------- */
const F = (k, t, x = {}) => ({ k, n: k, t, u: 'mm', ...x });
const C = (k, t) => ({ k, n: k, t, u: 'n' });
const f1 = v => String(Math.round(v * 10) / 10).replace('.', ',');
const near = (v, list) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const MM = v => (Math.abs(v - Math.round(v)) < 0.15 ? String(Math.round(v)) : f1(v));
const CATS = [
  {
    key: 'rol', name: 'Rolamentos', shared: true, fig: 'ball',
    intro: 'Esferas, rolos, cônicos, axiais, agulhas e inserts de mancal.',
    fields: [F('d', 'Diâmetro interno (furo)'), F('D', 'Diâmetro externo'), F('B', 'Largura')],
    kinds: [
      { key: 'esferas', name: 'Rígido de esferas', fig: 'ball', series: '60, 62, 63, 64, 68, 69, 160, 6xx miniatura, MR' },
      { key: 'contato', name: 'Contato angular', fig: 'ball', series: '70, 72 B, 73 B, 32, 33 (carreira dupla)' },
      { key: 'autocomp', name: 'Autocompensador de esferas', fig: 'ball2', series: '12, 13, 22, 23' },
      { key: 'cilindricos', name: 'Rolos cilíndricos', fig: 'roller', series: 'NU/NJ/NUP/N 2, 3, 22, 23, 10' },
      { key: 'conicos', name: 'Rolos cônicos', fig: 'taper', series: '302, 303, 313, 320, 322, 323, 330, 332 e conjuntos em polegada', labels: { B: ['T', 'Largura total montado'] } },
      { key: 'esfericos', name: 'Autocompensador de rolos', fig: 'sphere', series: '213, 222, 223, 230, 231, 232' },
      { key: 'axiais', name: 'Axial de esferas', fig: 'thrust', series: '511, 512, 513', labels: { B: ['H', 'Altura total'] } },
      { key: 'agulhas', name: 'Agulhas', fig: 'needle', series: 'HK, NA49', labels: { d: ['d', 'Diâmetro do eixo (sobre as agulhas)'] } },
      { key: 'insert', name: 'Insert de mancal (UC)', fig: 'insert', series: 'UC2, UC3, UC2 em polegada', labels: { B: ['B', 'Largura do anel interno'] } }
    ]
  },
  {
    key: 'ret', name: 'Retentores', shared: true, fig: 'seal',
    intro: 'Retentores radiais de eixo (DIN 3760) e medidas comerciais.',
    fields: [F('d', 'Diâmetro do eixo'), F('D', 'Diâmetro do alojamento'), F('b', 'Largura (altura)')],
    kinds: [{
      key: 'radial', name: 'Retentor radial', fig: 'seal', series: 'eixos de 6 a 500 mm',
      designate: v => (v.d && v.D ? `Retentor ${MM(v.d)} x ${MM(v.D)}${v.b ? ' x ' + MM(v.b) : ''} mm` : null)
    }]
  },
  {
    key: 'cru', name: 'Cruzetas', shared: true, fig: 'cross',
    intro: 'Cruzetas de cardan: capa (copo) e comprimento de ponta a ponta.',
    fields: [F('D', 'Diâmetro da capa (copo)'), F('L', 'Comprimento de ponta a ponta')],
    kinds: [{
      key: 'cardan', name: 'Cruzeta de cardan', fig: 'cross', series: 'Spicer 1310 a 1550 e medidas comerciais',
      designate: v => (v.D && v.L ? `Cruzeta ${f1(v.D)} x ${f1(v.L)} mm` : null)
    }]
  },
  {
    key: 'tri', name: 'Trizetas', shared: true, fig: 'tripod',
    intro: 'Trizetas (tripoides) de homocinética: estrias e roletes.',
    fields: [C('n', 'Número de estrias'), F('R', 'Diâmetro externo do rolete'), F('W', 'Largura do rolete'), F('E', 'Diâmetro sobre as estrias')],
    kinds: [{
      key: 'tripoide', name: 'Trizeta (tripoide)', fig: 'tripod', series: 'cadastre as do seu estoque',
      designate: v => (v.n || v.R ? `Trizeta${v.n ? ' ' + v.n + ' estrias' : ''}${v.R ? ' · rolete Ø ' + f1(v.R) + ' mm' : ''}${v.W ? ' x ' + f1(v.W) : ''}${v.E ? ' · estria Ø ' + f1(v.E) : ''}` : null)
    }]
  },
  {
    key: 'man', name: 'Mancais', shared: false, fig: 'ucp',
    intro: 'Mancais com rolamento UC (pedestal e flanges) e caixas SN bipartidas.',
    kinds: [
      { key: 'ucp', name: 'Pedestal (UCP)', fig: 'ucp', series: 'UCP201 a UCP218, furos em polegada', fields: [F('d', 'Diâmetro do eixo'), F('H', 'Altura: base até o centro do eixo'), F('J', 'Distância entre furos da base')] },
      { key: 'ucf', name: 'Flange quadrado 4 furos (UCF)', fig: 'ucf', series: 'UCF201 a UCF218', fields: [F('d', 'Diâmetro do eixo'), F('L', 'Lado do flange'), F('J', 'Entre furos (mesmo lado)')] },
      { key: 'ucfl', name: 'Flange oval 2 furos (UCFL)', fig: 'ucfl', series: 'UCFL201 a UCFL216', fields: [F('d', 'Diâmetro do eixo'), F('L', 'Comprimento total'), F('J', 'Entre os 2 furos')] },
      { key: 'sn', name: 'Caixa bipartida (SN)', fig: 'sn', series: 'SN505 a SN522', fields: [F('d', 'Diâmetro do eixo'), F('H', 'Altura: base até o centro do eixo'), F('J', 'Distância entre furos da base')] }
    ]
  },
  {
    key: 'sel', name: 'Selos mecânicos', shared: true, fig: 'mseal',
    intro: 'Selos de bombas: identificados pelo eixo e pelo tipo construtivo.',
    fields: [F('d1', 'Diâmetro do eixo'), F('D', 'Diâmetro externo da sede'), F('L', 'Comprimento de trabalho')],
    kinds: [
      { key: 'bomba', name: 'Bomba pequena (mola cônica)', fig: 'mseal', series: 'eixos 8 a 40 mm' },
      { key: 'fole', name: 'Fole de borracha', fig: 'mseal', series: 'eixos 10 a 80 mm' },
      { key: 'mola', name: 'Mola cônica / multimolas', fig: 'mseal', series: 'eixos 10 a 100 mm' },
      { key: 'cartucho', name: 'Cartucho', fig: 'mseal', series: 'eixos 25 a 100 mm' }
    ],
    designate: (v, it, K) => (v.d1 ? `Selo mecânico ${K ? K.name.toLowerCase() + ' ' : ''}eixo Ø ${MM(v.d1)} mm${v.D ? ' · sede Ø ' + MM(v.D) : ''}${v.L ? ' · L ' + MM(v.L) : ''}` : null)
  },
  {
    key: 'cor', name: 'Correias', shared: false, fig: 'vbelt',
    intro: 'Correias em V, estreitas, Poly-V e sincronizadas (dentadas).',
    kinds: [
      {
        key: 'v', name: 'V clássica (Z, A, B, C, D, E)', fig: 'vbelt', series: 'Z20 a E360',
        fields: [F('W', 'Largura no topo', { tol: v => Math.max(0.8, v * 0.05) }), F('H', 'Altura', { tol: v => Math.max(0.8, v * 0.07) }), F('P', 'Perímetro externo', { tol: v => Math.max(8, v * 0.012) })],
        designate: (v, it) => { if (!it) return null; const p = it.code.replace(/\d+$/, ''); if (!v.P) return `Perfil ${p}`; const H = VPROF[p][1]; return `${p}${Math.round((v.P - TAU * H) / 25.4)}`; }
      },
      {
        key: 'estreita', name: 'Estreita (SPZ, SPA, SPB, SPC, 3V, 5V, 8V)', fig: 'vbelt', series: 'ISO 4184 / RMA',
        fields: [F('W', 'Largura no topo', { tol: v => Math.max(0.8, v * 0.05) }), F('H', 'Altura', { tol: v => Math.max(0.8, v * 0.07) }), F('P', 'Perímetro externo', { tol: v => Math.max(8, v * 0.012) })],
        designate: (v, it) => {
          if (!it) return null; const p = it.code.match(/^(SP[ZABC]|[358]V)/)[1];
          if (!v.P) return `Perfil ${p}`;
          if (NPROF[p]) { const ld = v.P - NPROF[p][2]; const s = near(ld, R40); return `${p} ${Math.abs(s - ld) / ld < 0.015 ? s : Math.round(ld)}`; }
          return `${p}${Math.round(v.P / 25.4 * 10 / 5) * 5}`;
        }
      },
      {
        key: 'polyv', name: 'Poly-V / micro-V (PJ, PK, PL…)', fig: 'polyv', series: 'PH, PJ, PK, PL, PM',
        fields: [C('N', 'Número de nervuras'), F('W', 'Largura total'), F('P', 'Perímetro externo')],
        derive: v => (v.W && v.N ? { p: v.W / v.N } : {}), mfields: [F('p', 'Passo', { tol: v => v * 0.06 })],
        designate: (v, it) => (it ? `${v.N || 'N'}${it.prof}${v.P ? Math.round(v.P / 5) * 5 : ''}` : null)
      },
      {
        key: 'sinc', name: 'Sincronizada / dentada', fig: 'timing', series: 'MXL, XL, L, H, T5, T10, AT, HTD, GT2',
        fields: [F('p', 'Passo (10 dentes ÷ 10)', { tol: v => Math.max(0.08, v * 0.025) }), C('Z', 'Número de dentes'), F('W', 'Largura')],
        derive: v => (v.p ? { p: v.p } : {}), mfields: [F('p', 'Passo', { tol: v => Math.max(0.08, v * 0.025) })],
        designate: (v, it) => {
          if (!it) return null; const len = v.Z ? v.Z * it.dims.p : null; const w = v.W;
          if (it.fam === 'trap') {
            const codes = [[3.2, '012'], [4.8, '019'], [6.35, '025'], [7.9, '031'], [9.5, '037'], [12.7, '050'], [19.05, '075'], [25.4, '100'], [38.1, '150'], [50.8, '200'], [76.2, '300']];
            const wc = w ? codes.reduce((a, b) => (Math.abs(b[0] - w) < Math.abs(a[0] - w) ? b : a))[1] : '';
            return `${len ? Math.round(len / 25.4 * 10) : '…'}${it.prof}${wc}`;
          }
          if (it.fam === 'htd') return `${len ? Math.round(len) : '…'}-${it.prof}-${w ? Math.round(w) : '…'}`;
          if (it.fam === 'gt') return `${it.prof.replace('GT', '')}GT-${len ? Math.round(len) : '…'}-${w ? Math.round(w) : '…'}`;
          return `${it.prof} - ${len ? Math.round(len) : '…'} - ${w ? Math.round(w) + ' mm' : '…'}`;
        }
      }
    ]
  },
  {
    key: 'buc', name: 'Buchas', shared: false, fig: 'hsleeve',
    intro: 'Buchas de fixação (H), cônicas Taper-Lock e autolubrificantes.',
    kinds: [
      { key: 'fixacao', name: 'Bucha de fixação (H)', fig: 'hsleeve', series: 'H2, H3, H23', fields: [F('d1', 'Diâmetro do eixo'), F('B1', 'Largura da bucha')] },
      { key: 'taper', name: 'Bucha cônica Taper-Lock', fig: 'taper-lock', series: '1008 a 5050', fields: [F('d', 'Diâmetro do eixo (furo)'), F('L', 'Comprimento')] },
      {
        key: 'du', name: 'Autolubrificante (DU / PAP)', fig: 'du', series: 'ISO 3547, 3 a 100 mm', fields: [F('d', 'Diâmetro interno'), F('D', 'Diâmetro externo'), F('L', 'Comprimento')],
        designate: v => (v.d && v.D && v.L ? `Bucha ${MM(v.d)} x ${MM(v.D)} x ${MM(v.L)} mm` : null)
      }
    ]
  }
];

window.MC_DATA = { ITEMS, CATS, inch16 };
})();
