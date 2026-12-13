"""Sintetiza a trilha sombria do filme do Prateado (sem API): piano abafado, arpejo frio, pad, drone grave e um pulso de coração.

uso: python3 make_score.py <out.wav> <segundos>
A trilha segue as seções do filme (tempos em segundos da composição, quadro/30). Cada acorde ocupa um slot de 2 s.
Há silêncio total entre 159,8 s e 162,1 s (o corte para o preto no clímax).
"""
import sys, wave
import numpy as np

OUT = sys.argv[1]; DUR = float(sys.argv[2])
SR = 48000; N = int(DUR * SR)
rng = np.random.default_rng(11)
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
CH = {  # raiz (oitava 3) e intervalos
    "Dm": (50, [0, 3, 7]), "Bb": (46, [0, 4, 7]), "Gm": (43, [0, 3, 7]), "A": (45, [0, 4, 7]), "C": (48, [0, 4, 7]),
    "F": (41, [0, 4, 7]), "Eb": (51, [0, 4, 7]),
}
# (início, fim, acordes em ciclo, piano, arpejo, pad, drone, pulso)
SECTIONS = [
    (0.0, 13.3, ["Dm", "Dm", "Bb", "Bb", "Gm", "A", "A"], .55, 0, .3, .6, 0),      # gancho: martelo, pia, espelho
    (13.3, 36.0, ["Dm", "Bb", "Gm", "A"], .2, .55, .35, .4, .25),                   # celular, looksmaxxing, espelho
    (36.0, 50.2, ["Dm", "Dm", "Bb", "Bb", "A", "A", "Dm"], .3, 0, .45, .7, .5),     # a raiva, a namorada
    (50.2, 65.4, ["Dm", "C", "Bb", "A"], .15, .8, .4, .45, .7),                      # mudar, correr, balança
    (65.4, 69.8, ["Gm", "A"], 0, 0, .65, .85, 0),                                    # o espelho mostra o mesmo
    (69.8, 96.8, ["Dm", "Bb", "Gm", "A"], .15, .45, .4, .6, .5),                     # bone smashing
    (96.8, 109.5, ["Dm", "Gm", "Dm", "A"], .5, 0, .3, .5, 0),                        # os médicos, fratura
    (109.5, 122.0, ["F", "C", "Dm", "Bb"], .6, .45, .4, .1, .15),                    # a festa, a Isabelle
    (122.0, 145.3, ["Dm", "Dm", "Bb", "A"], .25, 0, .45, .7, .35),                   # o tapa, o silêncio
    (145.3, 159.8, ["Dm", "Dm", "Bb", "A"], 0, .3, .5, .9, .8),                      # o banheiro, a porta, a Isabelle
    (162.1, 175.0, ["Dm", "Bb", "F", "A"], .5, 0, .3, .3, 0),                        # a manhã, a calçada
    (175.0, 999, ["Dm", "Bb", "F", "C", "Dm"], .6, 0, .35, .25, 0),                  # final e pergunta
]
buf = np.zeros(N)
def add(sig, at):
    i = int(at * SR)
    if i >= N or i < 0: return
    j = min(N, i + len(sig)); buf[i:j] += sig[: j - i]
def piano(f, dur=3.2, amp=0.2):
    t = np.arange(int(dur * SR)) / SR; s = np.zeros_like(t)
    for k in range(1, 7):
        if f * k > 6000: break
        s += (1 / k ** 1.6) * np.exp(-t * (0.9 + 0.7 * k)) * np.sin(2 * np.pi * f * k * t + k * 0.7)
    return amp * s * np.minimum(1, t / 0.006)
def arp(f, dur=0.24, amp=0.1):
    t = np.arange(int(dur * SR)) / SR
    sq = np.tanh(3 * np.sin(2 * np.pi * f * t)) * 0.6 + 0.4 * np.sin(2 * np.pi * f * 2 * t)
    return amp * sq * np.exp(-t * 9) * np.minimum(1, t / 0.004)
def pad(freqs, dur, amp):
    t = np.arange(int(dur * SR)) / SR; s = np.zeros_like(t)
    for f in freqs:
        for det in (-7, 0, 6):
            ff = f * 2 ** (det / 1200); s += np.sin(2 * np.pi * ff * t) + 0.18 * np.sin(4 * np.pi * ff * t)
    env = np.minimum(1, t / 0.9) * np.minimum(1, (dur - t) / 0.8)
    return amp * s * env / (len(freqs) * 3)
def drone(f, dur, amp):
    t = np.arange(int(dur * SR)) / SR
    s = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 1.5 * t) + 0.15 * np.sin(2 * np.pi * f * 2 * t)
    return amp * s * np.minimum(1, t / 0.5) * np.minimum(1, (dur - t) / 0.5) * (0.85 + 0.15 * np.sin(2 * np.pi * 0.2 * t))
def thump(amp):
    t = np.arange(int(0.35 * SR)) / SR
    f = 60 * np.exp(-t * 8) + 38
    return amp * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14)

ARP = [0, 1, 2, 3, 2, 1, 0, 2]
slot = 0
for (a, b, chords, pi, ar, pd, dr, pu) in SECTIONS:
    t0, k = a, 0
    while t0 < min(b, DUR):
        root, iv = CH[chords[k % len(chords)]]
        tones = [root + 12 + iv[0], root + 12 + iv[1], root + 12 + iv[2], root + 24]
        seg = min(2.0, b - t0)
        if pi > 0:
            for beat in (0.0, 1.0):
                if beat == 0.0 or rng.uniform() < 0.6:
                    add(piano(hz(tones[rng.integers(0, 4)] + 12), amp=0.22 * pi), t0 + beat + rng.uniform(0, 0.02))
            if k % 2 == 0: add(piano(hz(root), amp=0.18 * pi), t0)
        if ar > 0:
            for j, idx in enumerate(ARP):
                if j * 0.25 < seg: add(arp(hz(tones[idx] + 12), amp=0.07 * ar * (1 if j % 4 == 0 else 0.75)), t0 + j * 0.25)
        if pd > 0: add(pad([hz(root + 12 + x) for x in iv], seg + 0.8, 0.24 * pd), max(0, t0 - 0.3))
        if dr > 0: add(drone(hz(root - 12), seg + 0.8, 0.22 * dr), max(0, t0 - 0.3))
        if pu > 0:
            for beat in (0.0, 1.0):
                if beat < seg: add(thump(0.5 * pu), t0 + beat); add(thump(0.32 * pu), t0 + beat + 0.24)
        t0 += 2.0; k += 1

ir_n = int(2.4 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / SR * 2.4); ir[0] = 0
L = 1 << int(np.ceil(np.log2(N + ir_n)))
wet = np.fft.irfft(np.fft.rfft(buf, L) * np.fft.rfft(ir, L), L)[:N]
wet /= np.max(np.abs(wet)) + 1e-9
dry = buf / (np.max(np.abs(buf)) + 1e-9)
m = 0.7 * dry + 0.4 * wet
# silêncio no corte para o preto (159,8 s → 162,1 s), com rampas curtas
g = np.ones(N); t = np.arange(N) / SR
g = np.where((t > 159.8) & (t < 162.1), 0.0, g)
ramp_out = (t > 159.65) & (t <= 159.8); g[ramp_out] = (159.8 - t[ramp_out]) / 0.15
ramp_in = (t >= 162.1) & (t < 162.6); g[ramp_in] = (t[ramp_in] - 162.1) / 0.5
m *= g
fo = int(3 * SR); m[-fo:] *= np.linspace(1, 0, fo)
m /= np.max(np.abs(m)) + 1e-9; m *= 0.8
right = np.concatenate([np.zeros(int(0.014 * SR)), m])[:N]
st = np.stack([m, 0.9 * right + 0.1 * m], axis=1)
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(st, -1, 1) * 32767).astype(np.int16).tobytes())
print(f"-> {OUT} ({DUR:.1f} s)")
