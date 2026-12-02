"""Treina o tokenizador BPE do zero. Uso: python treinar_tokenizador.py <corpus_geral> <pasta_dados> <saida.bin>"""
import json
import sys
import time

from tokenizador import Tokenizador

corpus, pasta, saida = sys.argv[1], sys.argv[2], sys.argv[3]
textos = open(corpus, encoding="utf-8").read().split("\n\n")
textos += open(f"{pasta}/conhecimento.txt", encoding="utf-8").read().split("\n\n")
for linha in open(f"{pasta}/chat.jsonl", encoding="utf-8"):
    for q, a in json.loads(linha)["turnos"]:
        textos.append(q)
        textos.append(a)
t = time.time()
tok = Tokenizador()
tok.treinar(textos, tamanho_vocab=8192)
tok.salvar(saida)
print(f"vocabulário: {tok.tamanho}  tempo: {time.time()-t:.0f}s")
amostra = "Olá! Qual é a capital da França? A fotossíntese é o processo em que as plantas usam a luz do sol. 123 + 45 = 168."
ids = tok.codificar(amostra)
print(len(amostra), "caracteres ->", len(ids), "tokens")
print([tok.decodificar([i]) for i in ids])
assert tok.decodificar(ids) == amostra
