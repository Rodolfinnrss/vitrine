"""Sintetiza a trilha do filme (sem API): violão dedilhado, pad, baixo e chocalho, seguindo o arco da história.

uso: python3 make_music.py <out.wav> [segundos]
Cada acorde dura 2 s (120 BPM, 4 tempos). A intensidade de cada trecho acompanha os planos:
infância e ascensão (cheia), lesão de 2014 (cai), ouro (sobe), recordes (cheia), lesão de 2023 (cai),
volta e última Copa (cresce), eliminação (piano triste), praia (esperança).
"""
import sys, wave
import numpy as np

OUT = sys.argv[1]
DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 71.0
SR = 48000
N = int(DUR * SR)
rng = np.random.default_rng(7)

NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
def hz(midi): return 440.0 * 2 ** ((midi - 69) / 12)
CHORD = {  # root midi (octave 3) and intervals
    "C": (48, [0, 4, 7]), "G": (43, [0, 4, 7]), "Am": (45, [0, 3, 7]), "F": (41, [0, 4, 7]),
    "Em": (40, [0, 3, 7]), "Dm": (50, [0, 3, 7]),
}
# (chord, pluck, pad, bass, shaker) per 2-second slot
P = lambda c, a, b, d, e: (c, a, b, d, e)
PLAN = (
    [P("C", .8, 0, .3, 0), P("G", .8, 0, .3, 0), P("Am", .8, .15, .4, 0), P("F", .8, .2, .4, 0)]            # 0-8 praia, portão
    + [P("C", .9, .35, .6, .3), P("G", .9, .4, .6, .35), P("Am", .9, .4, .6, .35), P("F", .9, .45, .7, .4)]  # 8-16 estreia, Libertadores
    + [P("C", 1, .5, .7, .45), P("G", 1, .55, .7, .5), P("F", 1, .55, .7, .5)]                          # 16-22 Barcelona, Berlim
    + [P("Am", .25, .45, .4, 0), P("F", .2, .4, .35, 0), P("Am", .15, .4, .3, 0), P("Em", .15, .35, .3, 0)]  # 22-30 2014: joelho, 7 a 1
    + [P("F", .6, .45, .5, .2), P("G", .9, .6, .7, .45), P("C", 1, .7, .8, .5)]                         # 30-36 Maracanã, ouro
    + [P("C", .9, .55, .7, .45), P("G", .9, .55, .7, .45), P("Am", .9, .55, .7, .45), P("F", .9, .6, .7, .5), P("G", .9, .6, .7, .5)]  # 36-46 Paris, Pelé
    + [P("Am", .2, .45, .35, 0), P("F", .2, .4, .3, 0)]                                                  # 46-50 2023: o joelho rompe
    + [P("C", .6, .35, .5, .15), P("G", .7, .4, .55, .25), P("Am", .8, .45, .6, .3), P("F", .8, .5, .6, .3), P("G", .8, .5, .6, .3)]  # 50-60 volta, 4ª Copa, pênalti
    + [P("Am", .35, .35, .25, 0), P("F", .3, .3, .2, 0)]                                                 # 60-64 eliminação, "acabou"
    + [P("C", .6, .3, .4, 0), P("G", .6, .3, .4, 0), P("F", .5, .25, .35, 0), P("C", .4, .2, .3, 0)]    # 64-72 praia, pergunta
)

buf = np.zeros(N)
def add(sig, at):
    i = int(at * SR)
    if i >= N: return
    j = min(N, i + len(sig))
    buf[i:j] += sig[: j - i]

def pluck(f, dur=1.6, amp=0.2):
    t = np.arange(int(dur * SR)) / SR
    s = np.zeros_like(t)
    for k in range(1, 9):
        if f * k > 9000: break
        s += (1 / k ** 1.3) * np.exp(-t * (1.8 + 0.9 * k)) * np.sin(2 * np.pi * f * k * t + k)
    s *= np.minimum(1, t / 0.004)
    return amp * s

def pad(freqs, dur, amp):
    t = np.arange(int(dur * SR)) / SR
    s = np.zeros_like(t)
    for f in freqs:
        for det in (-0.6, 0.0, 0.7):
            ff = f * 2 ** (det / 1200 * 8)
            s += np.sin(2 * np.pi * ff * t) + 0.25 * np.sin(4 * np.pi * ff * t) + 0.08 * np.sin(6 * np.pi * ff * t)
    env = np.minimum(1, t / 0.7) * np.minimum(1, (dur - t) / 0.6)
    return amp * s * env / (len(freqs) * 3)

def bass(f, dur, amp):
    t = np.arange(int(dur * SR)) / SR
    return amp * np.sin(2 * np.pi * f * t) * np.exp(-t * 2.2) * np.minimum(1, t / 0.01)

def shaker(dur, amp):
    n = int(dur * SR); t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    noise = np.diff(np.concatenate([[0], noise]))  # crude high-pass
    return amp * noise * np.exp(-t * 60)

ARP = [0, 2, 4, 1, 4, 2, 1, 2]  # indexes into [root, third, fifth, octave, tenth]
for slot, (c, pl, pd, bs, sh) in enumerate(PLAN):
    t0 = slot * 2.0
    if t0 >= DUR: break
    root, iv = CHORD[c]
    tones = [root + 12 + iv[0], root + 12 + iv[1], root + 12 + iv[2], root + 24, root + 24 + iv[1]]
    if pl > 0:
        for k, idx in enumerate(ARP):
            add(pluck(hz(tones[idx]), amp=0.16 * pl * (1.0 if k % 4 == 0 else 0.8)), t0 + k * 0.25 + rng.uniform(0, 0.008))
    if pd > 0:
        add(pad([hz(root + 12 + x) for x in iv] + [hz(root + 24)], 2.6, 0.22 * pd), t0 - 0.2 if t0 > 0 else 0)
    if bs > 0:
        add(bass(hz(root), 1.0, 0.3 * bs), t0); add(bass(hz(root), 1.0, 0.22 * bs), t0 + 1.0)
    if sh > 0:
        for k in range(16):
            add(shaker(0.08, 0.035 * sh * (1.0 if k % 2 else 0.6)), t0 + k * 0.125)

# simple reverb: convolve with a decaying noise tail
ir_n = int(1.8 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / SR * 3.2)
ir[0] = 0
L = 1 << int(np.ceil(np.log2(N + ir_n)))
wet = np.fft.irfft(np.fft.rfft(buf, L) * np.fft.rfft(ir, L), L)[:N]
wet /= np.max(np.abs(wet)) + 1e-9
dry = buf / (np.max(np.abs(buf)) + 1e-9)
mixd = 0.75 * dry + 0.35 * wet
# fade out the last 3 s
fo = int(3 * SR); mixd[-fo:] *= np.linspace(1, 0, fo)
mixd /= np.max(np.abs(mixd)) + 1e-9
mixd *= 0.8
# stereo: slight width with a tiny delay on the right
right = np.concatenate([np.zeros(int(0.012 * SR)), mixd])[:N]
st = np.stack([mixd, 0.9 * right + 0.1 * mixd], axis=1)
pcm = (np.clip(st, -1, 1) * 32767).astype(np.int16)
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(f"-> {OUT} ({DUR:.1f} s, {len(PLAN)} chords)")
