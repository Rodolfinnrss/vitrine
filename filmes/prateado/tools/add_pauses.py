"""Open dramatic pauses in a narration take and shift the word timings to match.

usage: python3 add_pauses.py <in.mp3> <transcript.json> <out.wav> <out_transcript.json> WORD:SECONDS [WORD:SECONDS ...]
WORD is the 0-based index of the word AFTER which the silence is inserted (see cues.py's table order).
The cut is placed in the gap between that word's end and the next word's start, so no syllable is clipped.
"""
import json, re, subprocess, sys, tempfile, os

src, tjson, out_wav, out_json, *specs = sys.argv[1:]
pauses = {int(k): float(v) for k, v in (s.split(":") for s in specs)}
segs = json.load(open(tjson))
words = [w for seg in segs for w in seg["words"]]

# real silences in the take (the alignment's word ends often run into the pause)
log = subprocess.run(["ffmpeg", "-i", src, "-af", "silencedetect=n=-38dB:d=0.08", "-f", "null", "-"], capture_output=True, text=True).stderr
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
sil = list(zip(starts, ends))

# cut points (seconds in the original take): the middle of the silence at the word boundary
cuts = []
for i in sorted(pauses):
    a, b = words[i]["e"], words[i + 1]["s"]
    lo, hi = a - 0.35, b + 0.05
    near = [(s0, s1) for s0, s1 in sil if s1 > lo and s0 < hi and (not cuts or (s0 + s1) / 2 > cuts[-1][1] + 0.05)]
    if near:
        s0, s1 = max(near, key=lambda z: min(z[1], hi) - max(z[0], lo))
        t = (s0 + s1) / 2
    else:
        t = (a + b) / 2
        print(f"warning: no silence found after word {i} ({words[i]['w']}), cutting at {t:.2f}")
    cuts.append((i, t, pauses[i]))

tmp = tempfile.mkdtemp()
parts, t0 = [], 0.0
for n, (i, t, dur) in enumerate(cuts):
    p = os.path.join(tmp, f"p{n}.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ss", str(t0), "-to", str(t), "-ar", "48000", "-ac", "1", p], check=True)
    s = os.path.join(tmp, f"s{n}.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"anullsrc=r=48000:cl=mono", "-t", str(dur), s], check=True)
    parts += [p, s]
    t0 = t
last = os.path.join(tmp, "last.wav")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ss", str(t0), "-ar", "48000", "-ac", "1", last], check=True)
parts.append(last)
lst = os.path.join(tmp, "list.txt")
open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out_wav], check=True)

# shift timings: every word after cut k moves by the sum of pauses up to k
for w_i, w in enumerate(words):
    shift = sum(d for (i, t, d) in cuts if w_i > i)
    w["s"] = round(w["s"] + shift, 3)
    w["e"] = round(w["e"] + shift, 3)
json.dump([{"s": words[0]["s"], "e": words[-1]["e"], "t": " ".join(w["w"] for w in words), "words": words}], open(out_json, "w"), ensure_ascii=False, indent=1)
print(f"-> {out_wav} + {out_json}: {len(cuts)} pauses, +{sum(pauses.values()):.2f} s")
