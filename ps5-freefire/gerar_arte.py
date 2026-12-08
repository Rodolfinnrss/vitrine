#!/usr/bin/env python3
# Gera o ícone (512x512) e o fundo (1920x1080) do app: arte original (uma chama),
# sem logo nem arte do jogo.
#   python3 gerar_arte.py            -> jogo/icon0.png, jogo/background.png
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

aqui = os.path.dirname(os.path.abspath(__file__))


def fonte(tam):
    for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans-Bold.ttf", "arialbd.ttf"):
        try:
            return ImageFont.truetype(f, tam)
        except OSError:
            pass
    return ImageFont.load_default()


def chama(cx, base, alt, larg):
    """Contorno de uma chama: base redonda, corpo que afina e ponta curvada para o lado."""
    n = 90
    esq, dir_ = [], []
    for i in range(n + 1):
        s = i / n  # 0 = base, 1 = ponta
        meia = larg * math.sin(math.pi * min(1.0, 0.18 + s * 0.82)) ** 0.9 * (1 - s) ** 0.35
        meia = max(meia, 0.0)
        desvio = larg * 0.45 * s ** 2.2  # a ponta pende para a direita
        y = base - alt * s
        esq.append((cx + desvio - meia, y))
        dir_.append((cx + desvio + meia, y))
    r0 = esq[0][0], dir_[0][0]  # a base fecha num arco da largura da chama
    meio, raio = (r0[0] + r0[1]) / 2, (r0[1] - r0[0]) / 2
    fundo = [(meio + raio * math.cos(math.radians(a)), base + raio * 0.6 * math.sin(math.radians(a)))
             for a in range(0, 181, 6)]
    return esq + dir_[::-1] + fundo


def degrade(w, h, topo, fundo):
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        k = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(topo[i] + (fundo[i] - topo[i]) * k) for i in range(3)))
    return img


def desenha_chamas(img, cx, base, alt, larg):
    brilho = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(brilho).polygon(chama(cx, base, alt * 1.08, larg * 1.25), fill=(255, 90, 20, 150))
    img.alpha_composite(brilho.filter(ImageFilter.GaussianBlur(larg * 0.25)))
    camada = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(camada)
    d.polygon(chama(cx, base, alt, larg), fill=(255, 84, 24, 255))
    d.polygon(chama(cx, base, alt * 0.72, larg * 0.68), fill=(255, 168, 40, 255))
    d.polygon(chama(cx, base, alt * 0.42, larg * 0.38), fill=(255, 236, 150, 255))
    img.alpha_composite(camada)


def icone():
    img = degrade(512, 512, (28, 18, 40), (10, 8, 16)).convert("RGBA")
    desenha_chamas(img, 256, 345, 280, 105)
    d = ImageDraw.Draw(img)
    f = fonte(64)
    txt = "FF"
    w = d.textlength(txt, font=f)
    d.text(((512 - w) / 2, 410), txt, font=f, fill=(255, 255, 255, 255))
    return img


def fundo():
    img = degrade(1920, 1080, (24, 14, 34), (6, 4, 10)).convert("RGBA")
    for cx, alt, larg in ((1450, 620, 190), (1660, 430, 120), (1260, 380, 100)):
        desenha_chamas(img, cx, 1000, alt, larg)
    d = ImageDraw.Draw(img)
    d.text((140, 420), "Free Fire", font=fonte(120), fill=(255, 255, 255, 255))
    d.text((146, 570), "via Hydroid (experimental)", font=fonte(48), fill=(255, 190, 120, 255))
    return img


if __name__ == "__main__":
    destino = sys.argv[1] if len(sys.argv) > 1 else os.path.join(aqui, "jogo")
    os.makedirs(destino, exist_ok=True)
    icone().save(os.path.join(destino, "icon0.png"))
    fundo().convert("RGB").save(os.path.join(destino, "background.png"))
    print("arte em", destino)
