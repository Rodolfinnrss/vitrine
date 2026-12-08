#!/usr/bin/env python3
"""Resume o android.log do Hydroid: em que ponto o jogo parou e o que falta responder.

    python3 analisar_log.py android.log            (só a última vez que o app abriu)
    python3 analisar_log.py android.log --todas    (todas as aberturas do arquivo)

O android.log fica na pasta do app no PS5: /data/homebrew/PPSA26390/android.log.
Mande para mim o relatório que este script imprime (ou o arquivo inteiro).
"""
import argparse
import re
import sys
from collections import Counter, OrderedDict

ABERTURA = re.compile(r"^==== launch, pid (\d+) \(Hydroid ([^)]*)\) ====")
PADROES = OrderedDict([
    ("java_falta", re.compile(r"^java: (?:static )?(\S+?) -> NOT FOUND")),
    ("java_por_nome", re.compile(r"^java: (?:static )?(\S+?) -> FalsoJNI \(by name\)")),
    ("java_stub", re.compile(r"^java: stub (\S+?) called: (.*)")),
    ("import_chamado", re.compile(r"^arm: missing import called: (\S+)")),
    ("import_faltando", re.compile(r"^missing import: (\S+)")),
    ("crash", re.compile(r"^CRASH signal (\d+)(.*)")),
    ("fps", re.compile(r"^unity: ([\d.]+) fps, slowest frame ([\d.]+) ms")),
    ("conexao", re.compile(r"^NetSpy: #\d+ connect (.+)")),
    ("pacote", re.compile(r"^apk: package (\S+), base (\S+), (\d+) split")),
    ("versao", re.compile(r"^apk: version (.+?) \(code (-?\d+)\)")),
    ("bibliotecas", re.compile(r"^apk: ready in [\d.]+ s \((\d+) libraries\)")),
    ("motor", re.compile(r"^Android: (Unity|Godot|cocos2d-x|Mortar|Rockstar|NativeActivity|GameActivity)\b(.*)")),
    ("nao_carregado", re.compile(r"^modules: (\S+) never loaded \((.*)\)")),
    ("sem_jogo", re.compile(r"^(No game file|one-game app: \S+ isn't in .*)")),
    ("jogo_rodando", re.compile(r"^Android: game (running|started)")),
])
SINAIS = {4: "SIGILL (instrução inválida)", 6: "SIGABRT (o jogo abortou)", 8: "SIGFPE", 10: "SIGBUS",
          11: "SIGSEGV (acesso a memória inválido)"}


def separa_aberturas(linhas):
    """Lista de (versão do Hydroid, linhas) por abertura do app."""
    blocos, atual, versao = [], [], "?"
    for l in linhas:
        m = ABERTURA.match(l)
        if m:
            if atual:
                blocos.append((versao, atual))
            atual, versao = [], m.group(2)
        atual.append(l)
    if atual:
        blocos.append((versao, atual))
    return blocos


def analisa(linhas):
    r = {k: [] for k in PADROES}
    relatorio_threads = []
    pegando_threads = 0
    for i, l in enumerate(linhas):
        if l.startswith("arm: thread report"):
            pegando_threads = 25
        if pegando_threads:
            relatorio_threads.append(l)
            pegando_threads -= 1
        for nome, p in PADROES.items():
            m = p.match(l)
            if m:
                r[nome].append(m.groups())
                break
    r["threads"] = relatorio_threads
    r["ultimas"] = linhas[-15:]
    return r


def unicos(itens, chave=lambda g: g[0]):
    c = Counter(chave(g) for g in itens)
    vistos = OrderedDict()
    for g in itens:
        vistos.setdefault(chave(g), g)
    return [(k, c[k], vistos[k]) for k in vistos]


def estagio(r):
    """Até onde o jogo chegou, do pior para o melhor."""
    if r["sem_jogo"]:
        return "1/6 sem jogo", "O app não achou o jogo na pasta game (ou achou mais de um arquivo)."
    if r["bibliotecas"] and r["bibliotecas"][-1][0] == "0":
        return "2/6 sem arm64", "O APK não tem bibliotecas arm64 (lib/arm64-v8a). Baixe a versão arm64 do jogo."
    if not r["motor"]:
        if r["pacote"]:
            return "3/6 motor", "O APK abriu, mas nenhum motor (Unity etc.) foi reconhecido ou o app parou antes."
        return "1/6 início", "O app parou antes de abrir o APK."
    if r["crash"]:
        return "4/6 travou", "O motor começou e o jogo travou (veja CRASH e o relatório de threads)."
    if r["fps"]:
        return "6/6 rodando", "O jogo está desenhando quadros. Veja o que falta para login e partidas."
    return "5/6 carregando", "O motor começou e não travou, mas ainda não desenhou quadros (preso no carregamento?)."


def imprime(r, versao, n_abertura, total, limite):
    out = []
    p = out.append
    p(f"== Hydroid {versao} · abertura {n_abertura} de {total} ==")
    if r["pacote"]:
        pk, base, splits = r["pacote"][-1]
        ver = r["versao"][-1] if r["versao"] else ("?", "?")
        p(f"jogo: {pk} versão {ver[0]} (código {ver[1]}), {splits} split(s)")
    if r["bibliotecas"]:
        p(f"bibliotecas arm64: {r['bibliotecas'][-1][0]}")
    if r["motor"]:
        m = r["motor"][-1]
        p(f"motor: {m[0]}{m[1]}")
    est, explica = estagio(r)
    p(f"estágio: {est}: {explica}")

    def lista(titulo, itens, fmt):
        if not itens:
            return
        p("")
        p(f"{titulo} ({len(itens)}):")
        for item in itens[:limite]:
            p("  " + fmt(item))
        if len(itens) > limite:
            p(f"  ... e mais {len(itens) - limite}")

    lista("Java sem resposta (NOT FOUND)", unicos(r["java_falta"]), lambda x: f"{x[0]}  ×{x[1]}")
    lista("Java respondido só pelo nome (pode estar errado)", unicos(r["java_por_nome"]), lambda x: f"{x[0]}  ×{x[1]}")
    lista("Java respondido por stub", unicos(r["java_stub"]), lambda x: f"{x[0]}: {x[2][1]}  ×{x[1]}")
    lista("Funções C chamadas que não existem", unicos(r["import_chamado"]), lambda x: f"{x[0]}  ×{x[1]}")
    lista("Bibliotecas não carregadas", unicos(r["nao_carregado"]), lambda x: f"{x[0]}: {x[2][1]}")
    lista("Conexões de rede (NetSpy)", unicos(r["conexao"]), lambda x: f"{x[0]}  ×{x[1]}")
    if r["fps"]:
        fps, pior = r["fps"][-1]
        p("")
        p(f"desempenho: {fps} fps (quadro mais lento {pior} ms) na última medição")
    for sig, resto in r["crash"][:3]:
        p("")
        p(f"CRASH: sinal {sig} {SINAIS.get(int(sig), '')}{resto}")
    if r["threads"]:
        p("")
        p("relatório de threads (início):")
        for l in r["threads"][:limite]:
            p("  " + l)
    p("")
    p("últimas linhas:")
    for l in r["ultimas"]:
        p("  " + l)
    return "\n".join(out)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("log", help="android.log (ou android-old.log)")
    ap.add_argument("--todas", action="store_true", help="todas as aberturas, não só a última")
    ap.add_argument("--limite", type=int, default=40, help="itens por lista (padrão 40)")
    a = ap.parse_args(argv)
    with open(a.log, encoding="utf-8", errors="replace") as f:
        linhas = [l.rstrip("\r\n") for l in f]
    blocos = separa_aberturas(linhas)
    if not blocos:
        sys.exit("log vazio")
    escolha = list(enumerate(blocos, 1)) if a.todas else [(len(blocos), blocos[-1])]
    textos = [imprime(analisa(b), v, n, len(blocos), a.limite) for n, (v, b) in escolha]
    print("\n\n".join(textos))


if __name__ == "__main__":
    main()
