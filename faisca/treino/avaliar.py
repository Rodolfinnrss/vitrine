"""Faz perguntas ao modelo treinado (vistas e inéditas) para avaliar a qualidade.
Uso: python avaliar.py final.pt tokenizador.bin [temperatura]"""
import sys

import torch

from modelo import Config, Faisca
from tokenizador import IA, USUARIO, Tokenizador

ck = torch.load(sys.argv[1], map_location="cpu")
m = Faisca(Config(**ck["cfg"]))
m.load_state_dict(ck["modelo"])
m.eval()
tok = Tokenizador.carregar(sys.argv[2])
temp = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
torch.manual_seed(0)

PERGUNTAS = [
    # parecidas com o treino
    "Oi, tudo bem?", "Qual é a capital da Alemanha?", "O que é fotossíntese?", "Quem foi Machado de Assis?",
    "Quanto é 9 x 7?", "Quanto é 125 + 37?", "Me conta uma piada", "Como fazer bolo de chocolate?",
    "Qual a capital de Pernambuco?", "O que é inflação?", "Por que o céu é azul?",
    # escritas de outro jeito / assuntos fora do treino
    "me explica direito o que é um buraco negro", "qual eh a capital da australia", "vc sabe quem foi o pele?",
    "Como funciona uma geladeira por dentro?", "O que é um vulcão e por que ele explode?",
    "Quem inventou a roda?", "O que é um computador quântico?", "Me dá dicas para estudar matemática",
    "Qual o melhor jeito de aprender inglês?", "O que é amor?", "Escreva um poema sobre o mar",
    "Quanto é 15% de 80?", "Qual a capital da Bahia e qual a região?", "Me fala sobre o Japão",
    # informais
    "o q vc sabe sobre o sol", "pq o mar eh salgado", "qm foi einstein", "oi faisca blz?", "capital do canada",
    # fora do treino (deve admitir que não sabe ou responder algo razoável)
    "Quem foi Tancredo Neves?", "O que é um algoritmo genético?", "Qual a altura da Torre de Pisa?",
    "O que é criptoanálise?", "Quem ganhou o Oscar de 2023?",
    # conhecidos que não devem virar "não sei"
    "O que é democracia?", "Quem foi Tiradentes?", "O que é um vírus?", "O que é o Pix?", "Quem foi Pelé?",
    "O que é saudade?", "O que é o Saci?", "Qual a moeda do Japão?", "Quantos ossos tem o corpo humano?",
]
ids = []
for q in ["Qual a capital da Itália?", "E da Espanha?", "Me conta uma curiosidade sobre a Espanha"]:
    ids += [USUARIO] + tok.codificar(q) + [IA]
    out = m.gerar(ids, max_novos=80, temperatura=temp)
    print(f"[diálogo] > {q}\n  {tok.decodificar(out)}")
    ids += out + [256]
print()
for q in PERGUNTAS:
    ids = [USUARIO] + tok.codificar(q) + [IA]
    out = m.gerar(ids, max_novos=120, temperatura=temp, top_k=40, top_p=0.9, penal_rep=1.1)
    print(f"> {q}\n  {tok.decodificar(out)}\n")
