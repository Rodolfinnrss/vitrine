#!/usr/bin/env python3
"""Monta o app "Free Fire (Hydroid)" do PS5 a partir de um app pronto do Hydroid.

Qualquer app de um jogo só do Hydroid (os .zip da página de Releases) é o motor completo
mais o nome, o ícone e o título de um jogo. Este script troca essas partes pelas do
Free Fire, para ele ganhar o próprio ícone na tela inicial sem apagar o outro jogo.
Não precisa compilar nada.

    python3 criar_app.py <pasta do app do Hydroid descompactado>
    python3 criar_app.py PPSA26371 --jogo FreeFire.xapk     (já copia o jogo para dentro)
    python3 criar_app.py PPSA26371 --max                      (Free Fire MAX)

Resultado: dist/PPSA26390 (ou PPSA26391 com --max). Copie a pasta para /data/homebrew/ no
PS5 e ponha o jogo (.apk/.xapk/.apks/.apkm, versão arm64) na pasta game dela.

Precisa de Pillow (pip install pillow). Com etcpak (pip install etcpak) também troca a
imagem de fundo da tela inicial; sem ele, fica o fundo do app de origem.
"""
import argparse
import json
import os
import shutil
import struct
import sys

aqui = os.path.dirname(os.path.abspath(__file__))

VARIANTES = {
    False: {"name": "Free Fire (Hydroid)", "package": "com.dts.freefireth", "titleId": "PPSA26390",
            "label": "FREEFIREHYDROID1"},
    True: {"name": "Free Fire MAX (Hydroid)", "package": "com.dts.freefiremax", "titleId": "PPSA26391",
           "label": "FFMAXHYDROID0001"},
}

# o que é do jogo de origem, não do motor: fica de fora da cópia
NAO_COPIAR = {"game", "games", "data", "android.log", "android-old.log", "trace.txt", ".uploaded",
              "game.apk", "game.xapk", "game.apks", "game.apkm", "touchmap.txt", "keyedit.txt",
              "single_game.txt", "kbmap.txt", "kbm_off.txt"}
EXTENSOES_JOGO = (".apk", ".xapk", ".apks", ".apkm")


def le_jogo_json(max_):
    with open(os.path.join(aqui, "jogo", "game.json"), encoding="utf-8") as f:
        g = json.load(f)
    if max_:
        g.update(VARIANTES[True])
    return g


def valida(g):
    erros = []
    if len(g["label"]) != 16 or not g["label"].isalnum():
        erros.append("label precisa ter 16 letras/números")
    t = g["titleId"]
    if len(t) != 9 or not t.startswith("PPSA") or not t[4:].isdigit():
        erros.append("titleId precisa ser PPSA + 5 dígitos")
    if "." not in g["package"]:
        erros.append("package inválido")
    return erros


def dds_bc7(img, caminho):
    """Fundo da tela inicial do PS5: 3840x2160 em BC7, num arquivo DDS (cabeçalho DX10)."""
    import etcpak
    w, h = img.size
    dados = etcpak.compress_bc7(img.convert("RGBA").tobytes(), w, h)
    flags = 0x1 | 0x2 | 0x4 | 0x1000 | 0x20000 | 0x80000  # caps, height, width, pixelformat, mipmapcount, linearsize
    cab = struct.pack("<4sIIIIIII44x", b"DDS ", 124, flags, h, w, len(dados), 1, 1)
    fmt = struct.pack("<II4s5I", 32, 0x4, b"DX10", 0, 0, 0, 0, 0)
    caps = struct.pack("<5I", 0x1000, 0, 0, 0, 0)
    dx10 = struct.pack("<5I", 98, 3, 0, 1, 1)  # DXGI_FORMAT_BC7_UNORM, textura 2D, 1 imagem
    with open(caminho, "wb") as f:
        f.write(cab + fmt + caps + dx10 + dados)


def fundo_16x9(caminho):
    from PIL import Image
    img = Image.open(caminho).convert("RGB")
    w, h = img.size
    if w / h > 16 / 9:
        nw = round(h * 16 / 9)
        img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = round(w * 9 / 16)
        img = img.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    return img.resize((3840, 2160), Image.LANCZOS)


def ajusta_param(param, g):
    param["titleId"] = g["titleId"]
    param["contentId"] = f"UP9000-{g['titleId']}_00-{g['label']}"
    param["conceptId"] = g["titleId"][4:]
    loc = param.setdefault("localizedParameters", {"defaultLanguage": "en-US"})
    idiomas = [k for k, v in loc.items() if isinstance(v, dict)] or [loc.get("defaultLanguage", "en-US")]
    for k in idiomas:
        loc.setdefault(k, {})["titleName"] = g["name"]
    param["downloadDataSize"] = 0  # os dados do jogo ficam na pasta do app
    return param


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("motor", help="pasta de um app do Hydroid descompactado (tem eboot.bin)")
    ap.add_argument("--max", action="store_true", help="Free Fire MAX em vez do Free Fire")
    ap.add_argument("--jogo", help="arquivo do jogo (.apk/.xapk/.apks/.apkm) para copiar para a pasta game")
    ap.add_argument("--saida", default=os.path.join(aqui, "dist"))
    a = ap.parse_args(argv)

    motor = os.path.abspath(a.motor)
    if not os.path.isfile(os.path.join(motor, "eboot.bin")):
        sys.exit(f"{motor}: não tem eboot.bin. Use a pasta de um app do Hydroid (ex.: PPSA26371).")
    if not os.path.isfile(os.path.join(motor, "sce_sys", "param.json")):
        sys.exit(f"{motor}: não tem sce_sys/param.json.")
    if a.jogo and not a.jogo.lower().endswith(EXTENSOES_JOGO):
        sys.exit("--jogo: precisa ser .apk, .xapk, .apks ou .apkm")

    g = le_jogo_json(a.max)
    erros = valida(g)
    if erros:
        sys.exit("jogo/game.json: " + "; ".join(erros))

    saida = os.path.join(os.path.abspath(a.saida), g["titleId"])
    if os.path.commonpath([saida, motor]) == motor or saida == motor:
        sys.exit("--saida não pode ficar dentro da pasta do motor")
    shutil.rmtree(saida, ignore_errors=True)
    shutil.copytree(motor, saida, ignore=lambda d, nomes: [n for n in nomes if d == motor and n in NAO_COPIAR])
    os.makedirs(os.path.join(saida, "game"), exist_ok=True)

    with open(os.path.join(saida, "single_game.txt"), "w", newline="\n") as f:
        f.write(g["package"] + "\n")

    with open(os.path.join(motor, "sce_sys", "param.json"), encoding="utf-8") as f:
        param = json.load(f)
    with open(os.path.join(saida, "sce_sys", "param.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(ajusta_param(param, g), f, indent=4, ensure_ascii=False)

    from PIL import Image
    Image.open(os.path.join(aqui, "jogo", "icon0.png")).convert("RGBA").resize((512, 512), Image.LANCZOS).save(
        os.path.join(saida, "sce_sys", "icon0.png"))
    try:
        fundo = fundo_16x9(os.path.join(aqui, "jogo", "background.png"))
        dds_bc7(fundo, os.path.join(saida, "sce_sys", "pic0.dds"))
        dds_bc7(fundo, os.path.join(saida, "sce_sys", "pic1.dds"))
    except ImportError:
        print("aviso: sem etcpak (pip install etcpak): o fundo da tela inicial fica o do app de origem")

    # os layouts que o app traz: o do DualSense (todo motor do Hydroid lê) e o de teclado e
    # mouse (só o motor com o patch de hydroid/)
    for layout in ("touchmap.txt", "kbmap.txt"):
        origem = os.path.join(aqui, "jogo", layout)
        if os.path.isfile(origem):
            shutil.copyfile(origem, os.path.join(saida, layout))

    if a.jogo:
        destino = os.path.join(saida, "game", os.path.basename(a.jogo))
        print(f"copiando {a.jogo} ...")
        shutil.copyfile(a.jogo, destino)

    print(f"{saida}: {g['name']} ({g['titleId']}, {g['package']})")
    if not a.jogo:
        print(f"Agora ponha o jogo (versão arm64) em {os.path.join(saida, 'game')} ou, no PS5, em "
              f"/data/homebrew/{g['titleId']}/game")
    return saida


if __name__ == "__main__":
    main()
