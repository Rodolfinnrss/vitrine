"""Medida Certa no iPhone: baixa (ou atualiza) o app e liga o servidor.

No app a-Shell (gratuito, App Store):
    curl -LO https://raw.githubusercontent.com/Rodolfinnrss/vitrine/main/medida-certa/iphone.py
    python3 iphone.py               liga o servidor (baixa o app na primeira vez)
    python3 iphone.py atualizar     baixa a versão mais nova e liga o servidor

Depois abra http://localhost:8080 no Safari.
Funciona igual em computador (Windows, Mac, Linux) com Python 3.
"""
import http.server
import os
import socket
import sys
import urllib.request

PORT = int(os.environ.get("PORT", "8080"))
RAW = "https://raw.githubusercontent.com/Rodolfinnrss/vitrine/{}/medida-certa/"
BRANCHES = ["main", "claude/elegant-mendel-9ka25b"]
FILES = ["index.html", "app.css", "data.js", "fig.js", "app.js", "sw.js", "manifest.webmanifest",
         "icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "iphone.py"]

here = os.path.dirname(os.path.abspath(__file__))
inside_app = os.path.exists(os.path.join(here, "data.js")) and os.path.exists(os.path.join(here, "fig.js"))
dest = here if inside_app else os.path.join(here, "medida-certa")


def baixar():
    os.makedirs(dest, exist_ok=True)
    for branch in BRANCHES:
        base = RAW.format(branch)
        try:
            with urllib.request.urlopen(base + "index.html", timeout=20) as r:
                r.read(1)
        except Exception:
            continue
        print("Baixando de", branch, "...")
        for f in FILES:
            with urllib.request.urlopen(base + f, timeout=30) as r, open(os.path.join(dest, f), "wb") as out:
                out.write(r.read())
            print("  ok", f)
        return True
    print("Não consegui baixar. Confira a internet e tente de novo.")
    return False


def ip_local():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))  # não envia nada, só descobre a interface do Wi-Fi
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return None


if __name__ == "__main__":
    if "atualizar" in sys.argv[1:] or not os.path.exists(os.path.join(dest, "index.html")):
        if not baixar() and not os.path.exists(os.path.join(dest, "index.html")):
            sys.exit(1)
    os.chdir(dest)
    handler = http.server.SimpleHTTPRequestHandler
    handler.extensions_map.update({".webmanifest": "application/manifest+json", ".js": "text/javascript"})
    servidor = http.server.ThreadingHTTPServer(("", PORT), handler)
    ip = ip_local()
    print("\nSatélite Rolamentos: catálogo ligado.")
    print("  Neste iPhone:      http://localhost:%d" % PORT)
    if ip:
        print("  Outros aparelhos:  http://%s:%d  (mesmo Wi-Fi)" % (ip, PORT))
    print("Para desligar: Ctrl+C (ou feche o a-Shell).\n")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("Servidor desligado.")
