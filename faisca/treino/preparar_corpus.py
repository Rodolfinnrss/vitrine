"""
Monta o corpus de português geral (para o pré-treino) a partir de textos
livres do NLTK, baixados como arquivos zip:
  - machado:    obras completas de Machado de Assis (domínio público)
  - mac_morpho: notícias da Folha de S.Paulo (1994), português do Brasil
  - floresta:   frases do jornal Público (português europeu)
Uso: python preparar_corpus.py <pasta_dos_corpora> <saida.txt>
"""
import glob
import os
import re
import sys

CONTRACOES = {
    ("de", "o"): "do", ("de", "a"): "da", ("de", "os"): "dos", ("de", "as"): "das",
    ("em", "o"): "no", ("em", "a"): "na", ("em", "os"): "nos", ("em", "as"): "nas",
    ("a", "o"): "ao", ("a", "a"): "à", ("a", "os"): "aos", ("a", "as"): "às",
    ("por", "o"): "pelo", ("por", "a"): "pela", ("por", "os"): "pelos", ("por", "as"): "pelas",
    ("per", "o"): "pelo", ("per", "a"): "pela", ("per", "os"): "pelos", ("per", "as"): "pelas",
    ("de", "ele"): "dele", ("de", "ela"): "dela", ("de", "eles"): "deles", ("de", "elas"): "delas",
    ("em", "ele"): "nele", ("em", "ela"): "nela", ("em", "eles"): "neles", ("em", "elas"): "nelas",
    ("de", "este"): "deste", ("de", "esta"): "desta", ("de", "estes"): "destes", ("de", "estas"): "destas",
    ("de", "esse"): "desse", ("de", "essa"): "dessa", ("de", "esses"): "desses", ("de", "essas"): "dessas",
    ("de", "aquele"): "daquele", ("de", "aquela"): "daquela", ("de", "aqueles"): "daqueles", ("de", "aquelas"): "daquelas",
    ("em", "este"): "neste", ("em", "esta"): "nesta", ("em", "estes"): "nestes", ("em", "estas"): "nestas",
    ("em", "esse"): "nesse", ("em", "essa"): "nessa", ("em", "esses"): "nesses", ("em", "essas"): "nessas",
    ("em", "aquele"): "naquele", ("em", "aquela"): "naquela", ("em", "aqueles"): "naqueles", ("em", "aquelas"): "naquelas",
    ("a", "aquele"): "àquele", ("a", "aquela"): "àquela", ("a", "aqueles"): "àqueles", ("a", "aquelas"): "àquelas",
    ("de", "isso"): "disso", ("de", "isto"): "disto", ("de", "aquilo"): "daquilo",
    ("em", "isso"): "nisso", ("em", "isto"): "nisto", ("em", "aquilo"): "naquilo",
    ("em", "um"): "num", ("em", "uma"): "numa", ("de", "aqui"): "daqui", ("de", "onde"): "donde",
    ("de", "outro"): "doutro", ("de", "outra"): "doutra",
}
SEM_ESPACO_ANTES = set(",.;:!?)]}%")
SEM_ESPACO_DEPOIS = set("([{")


def juntar_tokens(toks):
    """Une tokens isolados em texto normal, refazendo contrações (de+o = do)."""
    out = []
    i = 0
    while i < len(toks):
        w = toks[i]
        if i + 1 < len(toks):
            par = (w.lower(), toks[i + 1].lower())
            if par in CONTRACOES:
                c = CONTRACOES[par]
                if w[0].isupper():
                    c = c[0].upper() + c[1:]
                out.append(c)
                i += 2
                continue
        out.append(w)
        i += 1
    s = ""
    aspas_abertas = False
    grudar = False
    for w in out:
        if w == '"':
            if aspas_abertas:
                s += '"'
                aspas_abertas = False
            else:
                s += (' "' if s else '"')
                aspas_abertas = True
                grudar = True
            continue
        if grudar:
            s += w
            grudar = False
            continue
        if not s:
            s = w
        elif w in SEM_ESPACO_ANTES or (len(w) == 1 and w in SEM_ESPACO_ANTES):
            s += w
        elif s[-1] in SEM_ESPACO_DEPOIS:
            s += w
        else:
            s += " " + w
    s = re.sub(r"\s+([,.;:!?])", r"\1", s)
    s = re.sub(r"Editoria: ?\w+ P[ÁáA]GINA: ?[\w\-]+ ?", "", s, flags=re.I)
    return s.strip()


def ler(caminho):
    with open(caminho, "rb") as f:
        b = f.read()
    try:
        return b.decode("utf-8")
    except UnicodeDecodeError:
        return b.decode("latin-1")


def machado(pasta):
    textos = []
    for arq in sorted(glob.glob(os.path.join(pasta, "machado", "machado", "*", "*.txt"))):
        t = ler(arq).replace("\r", "")
        # junta linhas quebradas dentro de parágrafos
        pars = re.split(r"\n\s*\n", t)
        limpos = []
        for p in pars:
            p = re.sub(r"\s*\n\s*", " ", p).strip()
            p = re.sub(r"\s+", " ", p)
            if len(p) > 40:
                limpos.append(p)
        if limpos:
            textos.append("\n".join(limpos))
    return textos


def mac_morpho(pasta):
    textos = []
    for arq in sorted(glob.glob(os.path.join(pasta, "mac_morpho", "mac_morpho", "*.txt"))):
        linhas = ler(arq).split("\n")
        frase, frases = [], []
        for ln in linhas:
            ln = ln.strip()
            if not ln or "_" not in ln:
                continue
            w = ln.rsplit("_", 1)[0]
            frase.append(w)
            if w in (".", "!", "?"):
                s = juntar_tokens(frase)
                if len(s) > 30:
                    frases.append(s)
                frase = []
        if frases:
            # agrupa em parágrafos de ~5 frases
            for k in range(0, len(frases), 5):
                textos.append(" ".join(frases[k:k + 5]))
    return textos


def floresta(pasta):
    t = ler(os.path.join(pasta, "floresta", "floresta", "Floresta_7.4.ptb"))
    frases = []
    for m in re.finditer(r"^#\d+ \S+ (.+)$", t, re.M):
        s = m.group(1).strip().replace("_", " ")
        s = re.sub(r"\s+([,.;:!?])", r"\1", s)
        if len(s) > 30 and s[-1] in ".!?":
            frases.append(s)
    return [" ".join(frases[k:k + 6]) for k in range(0, len(frases), 6)]


if __name__ == "__main__":
    pasta, saida = sys.argv[1], sys.argv[2]
    partes = {"machado": machado(pasta), "mac_morpho": mac_morpho(pasta), "floresta": floresta(pasta)}
    with open(saida, "w", encoding="utf-8") as f:
        for nome, docs in partes.items():
            tam = sum(len(d) for d in docs)
            print(f"{nome}: {len(docs)} documentos, {tam/1e6:.1f} M caracteres")
            for d in docs:
                f.write(d.replace("\x00", "") + "\n\n")
