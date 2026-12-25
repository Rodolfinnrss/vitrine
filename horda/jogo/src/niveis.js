// Fases e melhorias. Tudo que define a dificuldade fica aqui.

const FASES = [
  // 1: a cena do vídeo. Um portão x99 na largura toda e a horda já encostada nele.
  { linhas: 250, vel: 0.6, vida: 2.4, furia: 0.035, portoes: [{ x: 0, larg: 10, mult: 99 }] },
  // 2: menos multiplicação, horda maior.
  { linhas: 260, vel: 0.65, vida: 2.2, furia: 0.028, portoes: [{ x: 0, larg: 10, mult: 60 }] },
  // 3: portão estreito que anda de um lado para o outro.
  { linhas: 280, vel: 0.62, vida: 3.2, furia: 0.035, portoes: [{ x: 0, larg: 5, mult: 99, amp: 2.4, ritmo: 0.55 }] },
  // 4: primeiro gigante.
  { linhas: 290, vel: 0.65, vida: 3.8, furia: 0.04, portoes: [{ x: 0, larg: 10, mult: 80 }], gigantes: 1 },
  // 5: dois portões trocando de lado; só um vale a pena.
  { linhas: 300, vel: 0.65, vida: 4.0, furia: 0.04, portoes: [{ x: -2.5, larg: 4.6, mult: 99, amp: 2.5, ritmo: 0.4, fase: 0 }, { x: 2.5, larg: 4.6, mult: 5, amp: 2.5, ritmo: 0.4, fase: 0, espelho: true }] },
  // 6: horda rápida.
  { linhas: 300, vel: 0.9, vida: 4.2, furia: 0.04, portoes: [{ x: 0, larg: 10, mult: 90 }] },
  // 7: três gigantes.
  { linhas: 320, vel: 0.65, vida: 4.6, furia: 0.045, portoes: [{ x: 0, larg: 10, mult: 99 }], gigantes: 3 },
];

export function fase(n) {
  const base = FASES[n <= FASES.length ? n - 1 : 1 + ((n - 2) % (FASES.length - 1))];
  const volta = n <= FASES.length ? 0 : Math.floor((n - 2) / (FASES.length - 1));
  const linhas = Math.min(430, base.linhas + volta * 30);
  const qtd = (base.gigantes || 0) + (volta > 0 ? Math.min(3, volta) : 0);
  const gigantes = [];
  for (let i = 0; i < qtd; i++) {
    gigantes.push({ linha: Math.round(linhas * (0.18 + 0.68 * (i + 0.5) / qtd)), col: [22, 11, 33, 16, 28, 22][i % 6], vida: 1400 + volta * 500 });
  }
  return {
    n, linhas, gigantes,
    furia: base.furia * (1 + volta * 0.12),
    vel: base.vel * (1 + volta * 0.06),
    vida: base.vida * (1 + volta * 0.16),
    portoes: base.portoes.map((p) => ({ amp: 0, ritmo: 0, fase: 0, espelho: false, ...p })),
    placas: 40,
  };
}

export const MELHORIAS = {
  soldados: { nome: 'Soldados', max: 8, custo: (n) => 60 + n * 70 },
  cadencia: { nome: 'Cadência', max: 8, custo: (n) => 50 + n * 60 },
  arqueiro: { nome: 'Arqueiro', max: 8, custo: (n) => 70 + n * 80 },
};
