"""Gera os ícones PNG (Android 5 a 7) em res/mipmap-*/ic_launcher.png.

Uso: python3 tools/make_icons.py
"""
import os
from PIL import Image, ImageDraw

SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "res")


def icon(px):
    s = px * 4  # desenha grande e reduz (antisserrilhado)
    grad = Image.new("RGBA", (s, s))
    a, b = (0xFF, 0x5F, 0x6D), (0xFF, 0x9A, 0x44)
    d = ImageDraw.Draw(grad)
    for i in range(2 * s):  # degradê diagonal
        t = i / (2 * s - 1)
        c = tuple(round(a[k] + (b[k] - a[k]) * t) for k in range(3)) + (255,)
        d.line([(i, 0), (0, i)], fill=c, width=2)
    m = round(s * 0.04)
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([m, m, s - m, s - m], radius=round(s * 0.24), fill=255)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(grad, (0, 0), mask)
    tri = [(s * 0.40, s * 0.29), (s * 0.40, s * 0.71), (s * 0.73, s * 0.50)]
    ImageDraw.Draw(out).polygon(tri, fill=(255, 255, 255, 255))
    return out.resize((px, px), Image.LANCZOS)


for name, px in SIZES.items():
    folder = os.path.join(ROOT, "mipmap-" + name)
    os.makedirs(folder, exist_ok=True)
    icon(px).save(os.path.join(folder, "ic_launcher.png"))
print("ok")
