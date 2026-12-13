"""Monta folhas de contato (3 colunas, 640x360 por quadro, com o número do quadro) a partir de f*.png.
uso: python3 sheet.py <pasta> [por_folha]"""
import glob, subprocess, sys
d = sys.argv[1]; per = int(sys.argv[2]) if len(sys.argv) > 2 else 12
fs = sorted(glob.glob(f"{d}/f*.png"))
for i in range(0, len(fs), per):
    ch = fs[i:i + per]
    args = sum((["-i", f] for f in ch), [])
    n = len(ch)
    filt = "".join(f"[{k}:v]scale=640:360,drawtext=text='{ch[k][-8:-4]}':x=8:y=8:fontsize=28:fontcolor=yellow:box=1:boxcolor=black[v{k}];" for k in range(n))
    if n == 1:
        filt += "[v0]null[o]"
    else:
        lay = "|".join(f"{(k % 3) * 640}_{(k // 3) * 360}" for k in range(n))
        filt += "".join(f"[v{k}]" for k in range(n)) + f"xstack=inputs={n}:layout={lay}:fill=black[o]"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args, "-filter_complex", filt, "-map", "[o]", f"{d}/sheet{i // per}.jpg"], check=True)
print("ok")
