"""
Transforma as tabelas de conhecimento (pasta dados/) em milhares de
exemplos de conversa (pergunta -> resposta), com variações de escrita
(minúsculas, sem acento, sem pontuação, pequenos erros de digitação) e
diálogos com várias trocas.
Saídas:
  chat.jsonl         - uma conversa por linha: {"turnos": [[pergunta, resposta], ...]}
  conhecimento.txt   - o mesmo conhecimento em forma de texto corrido
Uso: python gerar_dataset.py <pasta_saida>
"""
import json
import os
import random
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dados.conversa import CONVERSA
from dados.geografia import PAISES, ESTADOS, FAQ_GEO
from dados.ciencia import CIENCIA, FAQ_CIENCIA
from dados.tecnologia import TECNOLOGIA, FAQ_TEC
from dados.historia import PESSOAS, FAQ_HIST
from dados.sociedade import SOCIEDADE, FAQ_SOC
from dados.animais import ANIMAIS
from dados.cotidiano import COTIDIANO
from dados import matematica as mat
from dados.extra import EXTRA, FAQ_EXTRA
from dados.porque import PORQUE
from dados.geral import GERAL, GERAL_FAQ
from dados.invencoes import INVENCOES, CONCEITOS_MODERNOS

rng = random.Random(1234)

ART = {"m": "o", "f": "a", "mp": "os", "fp": "as", "": ""}
DE = {"m": "do", "f": "da", "mp": "dos", "fp": "das", "": "de"}
PREP_ART = {"do": "o", "da": "a", "dos": "os", "das": "as", "de": ""}
PREP_EM = {"do": "no", "da": "na", "dos": "nos", "das": "nas", "de": "em"}


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def cap(s):
    return s[:1].upper() + s[1:] if s else s


def minusc_inicio(s):
    # deixa a primeira letra minúscula, a não ser que pareça sigla/nome próprio
    if len(s) > 1 and s[1].islower():
        return s[0].lower() + s[1:]
    return s


def erro_digitacao(s):
    letras = [i for i, c in enumerate(s) if c.isalpha()]
    if len(letras) < 6:
        return s
    i = rng.choice(letras[1:-1])
    t = rng.random()
    if t < 0.4 and i + 1 < len(s) and s[i + 1].isalpha():
        return s[:i] + s[i + 1] + s[i] + s[i + 2:]
    if t < 0.7:
        return s[:i] + s[i + 1:]
    return s[:i] + s[i] + s[i:]


PREFIXOS = ["Faísca, ", "Ei, ", "Me diz: ", "Por favor, ", "Me responde: ", "Uma pergunta: ", "Oi, ", "Você sabe? ", "Me ajuda: ", "Pergunta: "]
SUFIXOS = [" por favor", " pfv", " rs", " me explica", " ?", "??", "!"]


INFORMAL = [(" você ", " vc "), ("Você ", "Vc "), (" que ", " q "), (" é ", " eh "), ("Por que ", "Pq "), (" por que ", " pq "),
            (" não ", " nao "), (" também", " tb"), (" qual ", " ql "), ("Qual é ", "Qual eh "), (" está ", " tá "), (" para ", " pra ")]


def informal(q):
    q = " " + q + " "
    for a, b in INFORMAL:
        if a in q and rng.random() < 0.7:
            q = q.replace(a, b)
    return q.strip()


def variar(q):
    """Gera uma variação de escrita da pergunta, como um usuário real escreveria."""
    if rng.random() < 0.12:
        q = informal(q)
    r = rng.random()
    if r < 0.12:
        q = rng.choice(PREFIXOS) + minusc_inicio(q)
    if rng.random() < 0.05:
        q = q.rstrip("?.!") + rng.choice(SUFIXOS)
    if rng.random() < 0.3:
        q = q.rstrip("?.!")
    if rng.random() < 0.3:
        q = q.lower()
    if rng.random() < 0.12:
        q = sem_acento(q)
    if rng.random() < 0.06:
        q = erro_digitacao(q)
    return q.strip()


conversas = []   # lista de listas de (pergunta, resposta)
textos = []      # textos corridos de conhecimento


def add(q, a, n_var=1, original=True):
    """Adiciona a pergunta original e n_var variações."""
    if original:
        conversas.append([(q, a)])
    for _ in range(n_var):
        conversas.append([(variar(q), a)])


# ------------------------------------------------------------------ conversa
for perguntas, respostas in CONVERSA:
    for q in perguntas:
        for k in range(3):
            add(q if k == 0 else variar(q), rng.choice(respostas), n_var=0)
    for r in respostas:
        textos.append(r)

# ------------------------------------------------------------- definições
def perguntas_definicao(termo, g):
    art = ART[g]
    plural = g in ("mp", "fp")
    eh = "são" if plural else "é"
    com_art = (art + " " + termo).strip()
    t = termo
    qs = [
        f"O que {eh} {t}?", f"O que {eh} {com_art}?", f"o que {eh} {t}", f"O que significa {t}?",
        f"Me explica o que {eh} {t}.", f"Você sabe o que {eh} {t}?", f"Defina {t}.", f"Explique {com_art}.",
        f"Me fala sobre {com_art}.", f"O que você sabe sobre {com_art}?", f"Qual o significado de {t}?",
        f"{cap(t)}, o que {eh}?", f"Explica {com_art} de forma simples", f"Fale sobre {com_art}",
        f"Pode me explicar {com_art}?", f"O que quer dizer {t}?", f"{cap(t)}?", f"Me conta sobre {com_art}",
        f"Quero saber sobre {com_art}", f"Como funciona {com_art}?",
    ]
    return qs


DEFINICOES = CIENCIA + TECNOLOGIA + SOCIEDADE + mat.MATEMATICA + ANIMAIS + EXTRA + GERAL + CONCEITOS_MODERNOS
for termo, g, d in DEFINICOES:
    qs = perguntas_definicao(termo, g)
    escolhidas = rng.sample(qs, 9)
    for i, q in enumerate(escolhidas):
        add(q if i < 4 else variar(q), d, n_var=0)
    textos.append(d)

# -------------------------------------------------------------------- países
def continente_em(c):
    if " e " in c and "," not in c:
        a, b = c.split(" e ")
        return f"entre a {a} e a {b}"
    return f"na {c}"


def continente_de(c):
    if " e " in c and "," not in c:
        a, b = c.split(" e ")
        return f"que fica entre a {a} e a {b}"
    return f"da {c}"


def art_moeda(m):
    fem = ("libra", "coroa", "rupia", "lira", "naira", "dobra", "grívnia", "lempira")
    return "a" if m.split()[0] in fem else "o"


def com_artigo_pais(nome, prep):
    a = PREP_ART[prep]
    return f"{a} {nome}".strip()


for nome, prep, capital, cont, idioma, moeda, curio in PAISES:
    o_nome = com_artigo_pais(nome, prep)
    em = PREP_EM[prep]
    cap_simples = "," not in capital
    # capital
    resp_cap = f"A capital {prep} {nome} é {capital}."
    qs = [f"Qual é a capital {prep} {nome}?", f"Qual a capital {prep} {nome}?", f"capital {prep} {nome}",
          f"Me diz a capital {prep} {nome}", f"Você sabe qual é a capital {prep} {nome}?", f"Qual é a capital {prep} {nome}",
          f"{nome} capital", f"Capital {prep} {nome}?"]
    for i, q in enumerate(rng.sample(qs, 6)):
        add(q if i < 2 else variar(q), resp_cap if (i % 2 == 0 or not cap_simples) else f"{capital} é a capital {prep} {nome}.", n_var=0)
    if cap_simples and capital != nome:
        for q in [f"{capital} é capital de qual país?", f"De que país {capital} é a capital?", f"{capital} fica em qual país?"]:
            add(q, f"{capital} é a capital {prep} {nome}, que fica {continente_em(cont)}.", n_var=1)
    # continente
    resp_cont = f"{cap(o_nome)} fica {continente_em(cont)}."
    for q in rng.sample([f"Em que continente fica {o_nome}?", f"Onde fica {o_nome}?", f"{cap(o_nome)} fica em que continente?",
                         f"Em qual continente está {o_nome}?", f"onde fica {o_nome}"], 3):
        add(q, resp_cont, n_var=1)
    # idioma
    resp_lingua = f"{cap(em)} {nome} se fala {idioma}."
    for q in rng.sample([f"Qual a língua falada {em} {nome}?", f"Que idioma se fala {em} {nome}?", f"Qual o idioma {prep} {nome}?",
                         f"Qual é a língua oficial {prep} {nome}?", f"O que se fala {em} {nome}?"], 3):
        add(q, resp_lingua, n_var=1)
    # moeda
    resp_moeda = f"A moeda {prep} {nome} é {art_moeda(moeda)} {moeda}."
    for q in rng.sample([f"Qual a moeda {prep} {nome}?", f"Qual é a moeda {prep} {nome}?", f"Qual o dinheiro {prep} {nome}?",
                         f"Que moeda se usa {em} {nome}?"], 2):
        add(q, resp_moeda, n_var=1)
    # sobre
    sobre = (f"{cap(o_nome)} é um país {continente_de(cont)}. Sua capital é {capital}, "
             f"o idioma é {idioma} e a moeda é {art_moeda(moeda)} {moeda}. {curio}")
    for q in rng.sample([f"Me fala sobre {o_nome}", f"O que você sabe sobre {o_nome}?", f"Fale sobre {o_nome}.",
                         f"Me conta sobre {o_nome}", f"Como é {o_nome}?", f"Curiosidades sobre {o_nome}"], 4):
        add(q, sobre, n_var=0)
    add(f"Me conta uma curiosidade sobre {o_nome}", curio, n_var=1)
    textos.append(sobre)

# diálogos com pergunta de continuação ("E da Itália?")
for _ in range(700):
    p1, p2 = rng.sample(PAISES, 2)
    tipo = rng.choice(["capital", "capital", "moeda", "lingua"])
    def pq(p, primeira):
        nome, prep, capital, cont, idioma, moeda, _ = p
        em = PREP_EM[prep]
        if tipo == "capital":
            q = f"Qual a capital {prep} {nome}?" if primeira else rng.choice([f"E {prep} {nome}?", f"e {prep} {nome}", f"E a {prep} {nome}?"])
            return q, f"A capital {prep} {nome} é {capital}."
        if tipo == "moeda":
            q = f"Qual a moeda {prep} {nome}?" if primeira else rng.choice([f"E {prep} {nome}?", f"e {em} {nome}?"])
            return q, f"A moeda {prep} {nome} é {art_moeda(moeda)} {moeda}."
        q = f"Que língua se fala {em} {nome}?" if primeira else rng.choice([f"E {em} {nome}?", f"e {em} {nome}"])
        return q, f"{cap(em)} {nome} se fala {idioma}."
    t1 = pq(p1, True)
    t2 = pq(p2, False)
    conversas.append([(variar(t1[0]) if rng.random() < 0.5 else t1[0], t1[1]), t2])

# --------------------------------------------------------------------- estados
for est, prep, sigla, capital, regiao in ESTADOS:
    o_est = com_artigo_pais(est, prep)
    if est != "Distrito Federal":
        for q in rng.sample([f"Qual a capital {prep} {est}?", f"Qual é a capital {prep} {est}?", f"capital {prep} {est}",
                             f"Qual a capital de {sigla}?", f"Me diz a capital {prep} {est}"], 4):
            add(q, f"A capital {prep} {est} é {capital}.", n_var=1)
        if capital != est:
            add(f"{capital} é capital de qual estado?", f"{capital} é a capital {prep} {est}, na região {regiao} do Brasil.", n_var=1)
    for q in [f"Em que região fica {o_est}?", f"{cap(o_est)} fica em qual região?", f"Onde fica {o_est}?"]:
        add(q, f"{cap(o_est)} fica na região {regiao} do Brasil.", n_var=1)
    add(f"Qual a sigla {prep} {est}?", f"A sigla {prep} {est} é {sigla}.", n_var=1)
    add(f"{sigla} é qual estado?", f"{sigla} é a sigla {prep} {est}.", n_var=1)
    sobre = f"{cap(o_est)} ({sigla}) é uma unidade federativa da região {regiao} do Brasil, e sua capital é {capital}."
    if est == "Distrito Federal":
        sobre = "O Distrito Federal (DF) fica na região Centro-Oeste do Brasil. É onde está Brasília, a capital do país."
    add(f"Me fala sobre {o_est}", sobre, n_var=1)
    textos.append(sobre)

for reg in ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"]:
    ests = [e[0] for e in ESTADOS if e[4] == reg]
    lista = ", ".join(ests[:-1]) + " e " + ests[-1]
    r = f"A região {reg} do Brasil é formada por: {lista}."
    for q in [f"Quais são os estados da região {reg}?", f"Quais estados ficam no {reg}?", f"Estados do {reg}"]:
        add(q, r, n_var=1)
    textos.append(r)

# --------------------------------------------------------------------- pessoas
for nome, desc in PESSOAS:
    qs = [f"Quem foi {nome}?", f"Quem é {nome}?", f"Me fala sobre {nome}", f"O que {nome} fez?", f"Você conhece {nome}?",
          f"Quem era {nome}?", f"{nome}?", f"Fale sobre {nome}.", f"Me conta quem foi {nome}", f"O que você sabe sobre {nome}?"]
    for i, q in enumerate(rng.sample(qs, 7)):
        add(q if i < 3 else variar(q), desc, n_var=0)
    textos.append(desc)

# ------------------------------------------------------------------------- FAQs
for faq in [FAQ_GEO, FAQ_CIENCIA, FAQ_TEC, FAQ_HIST, FAQ_SOC, COTIDIANO, mat.FAQ_MAT, FAQ_EXTRA, PORQUE, GERAL_FAQ, INVENCOES]:
    for perguntas, resp in faq:
        lista = resp if isinstance(resp, list) else [resp]
        for q in perguntas:
            add(q, rng.choice(lista), n_var=0)
            for _ in range(2):
                conversas.append([(variar(q), rng.choice(lista))])
        textos.extend(lista)

# ------------------------------------------- assuntos que a IA não conhece
# Termos e nomes tirados do corpus de notícias que NÃO aparecem nos dados de
# conversa: a IA aprende a admitir que não sabe em vez de inventar.
desc = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "dados", "desconhecidos.json"), encoding="utf-8"))
NAO_SEI_TERMO = [
    "Não sei explicar bem o que é {x}. Esse assunto não apareceu no meu treinamento e, como sou uma IA pequena, prefiro não inventar. Pode me perguntar de outro jeito ou sobre outro assunto?",
    "Desculpe, não conheço bem o significado de {x}. Fui treinada com um conjunto limitado de assuntos e não quero te passar uma informação errada.",
    "Não tenho informações confiáveis sobre {x}. Sou um modelo pequeno, que roda offline, e esse assunto ficou de fora do que eu aprendi.",
]
NAO_SEI_NOME = [
    "Não tenho informações sobre {x} no meu treinamento, então prefiro não inventar. Sou uma IA pequena e não conheço todas as pessoas, lugares e organizações.",
    "Desculpe, não sei quem ou o que é {x}. Esse nome não apareceu no que eu aprendi, e não quero te dar uma resposta errada.",
    "Não conheço {x}. Como sou um modelo pequeno, que funciona sem internet, só sei sobre os assuntos que vi no meu treinamento.",
]
for termo in desc["termos"]:
    q = rng.choice([f"O que é {termo}?", f"O que significa {termo}?", f"Me explica o que é {termo}", f"o que é {termo}",
                    f"Defina {termo}", f"Qual o significado de {termo}?", f"Me fala sobre {termo}"])
    conversas.append([(variar(q) if rng.random() < 0.3 else q, rng.choice(NAO_SEI_TERMO).format(x=termo))])
for nome in desc["nomes"]:
    q = rng.choice([f"Quem é {nome}?", f"Quem foi {nome}?", f"O que é {nome}?", f"Me fala sobre {nome}", f"O que você sabe sobre {nome}?",
                    f"Você conhece {nome}?"])
    conversas.append([(variar(q) if rng.random() < 0.3 else q, rng.choice(NAO_SEI_NOME).format(x=nome))])

# ------------------------------------------------------------------- matemática
for q, r in mat.gerar_contas(rng, 5000) + mat.gerar_contas_extenso(rng, 500) + mat.gerar_par_impar_primo(rng, 800):
    conversas.append([(variar(q) if rng.random() < 0.3 else q, r)])

# --------------------------------------------- diálogos longos (várias trocas)
simples = [c[0] for c in conversas if len(c) == 1]
n_multi = len(simples) // 5
for _ in range(n_multi):
    k = rng.choice([2, 2, 3, 3, 4])
    conversas.append(rng.sample(simples, k))

rng.shuffle(conversas)

if __name__ == "__main__":
    saida = sys.argv[1] if len(sys.argv) > 1 else "."
    os.makedirs(saida, exist_ok=True)
    with open(os.path.join(saida, "chat.jsonl"), "w", encoding="utf-8") as f:
        for c in conversas:
            f.write(json.dumps({"turnos": c}, ensure_ascii=False) + "\n")
    # texto de conhecimento repetido algumas vezes em ordem diferente
    with open(os.path.join(saida, "conhecimento.txt"), "w", encoding="utf-8") as f:
        for _ in range(3):
            rng.shuffle(textos)
            for t in textos:
                f.write(t + "\n\n")
    n_chars = sum(len(q) + len(a) for c in conversas for q, a in c)
    print(f"conversas: {len(conversas)}  (multi-turno: {n_multi})  caracteres: {n_chars/1e6:.1f} M")
    print(f"textos de conhecimento: {len(textos)}")
