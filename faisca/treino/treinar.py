"""
Treino do Faísca do zero, em duas fases:
  pre: modelagem de linguagem em português geral (texto corrido)
  sft: ajuste para conversa (perguntas e respostas), perda só nas respostas
Uso:
  python treinar.py --fase pre --dados <pasta> --passos 1000 --saida pre.pt
  python treinar.py --fase sft --dados <pasta> --passos 1500 --retomar pre.pt --saida final.pt
"""
import argparse
import json
import math
import os
import random
import time

import numpy as np
import torch

from modelo import Config, Faisca
from tokenizador import FIM, IA, PAD, USUARIO, Tokenizador

ap = argparse.ArgumentParser()
ap.add_argument("--fase", choices=["pre", "sft"], required=True)
ap.add_argument("--dados", required=True)
ap.add_argument("--corpus", default=None)
ap.add_argument("--passos", type=int, default=1000)
ap.add_argument("--lote", type=int, default=16)
ap.add_argument("--lr", type=float, default=1e-3)
ap.add_argument("--lr_min", type=float, default=1e-4)
ap.add_argument("--aquecimento", type=int, default=100)
ap.add_argument("--retomar", default=None)
ap.add_argument("--saida", required=True)
ap.add_argument("--mistura_geral", type=float, default=0.2, help="fração de texto geral na fase sft")
ap.add_argument("--compilar", action="store_true")
args = ap.parse_args()

torch.manual_seed(0)
random.seed(0)
np.random.seed(0)
torch.set_num_threads(os.cpu_count())

tok = Tokenizador.carregar(os.path.join(args.dados, "tokenizador.bin"))
cfg = Config(vocab=8192, dim=512, camadas=8, cabecas=8, oculta=1376, contexto=512)
T = cfg.contexto


def tokens_corpus(caminhos):
    cache = os.path.join(args.dados, "pre_tokens.npy")
    if os.path.exists(cache):
        return np.load(cache)
    ids = []
    for c in caminhos:
        for doc in open(c, encoding="utf-8").read().split("\n\n"):
            doc = doc.strip()
            if doc:
                ids.extend(tok.codificar(doc))
                ids.append(FIM)
    arr = np.array(ids, dtype=np.uint16)
    np.save(cache, arr)
    return arr


def conversa_ids(turnos):
    ids, mask = [], []
    for q, a in turnos:
        qi = [USUARIO] + tok.codificar(q) + [IA]
        ai = tok.codificar(a) + [FIM]
        ids += qi + ai
        mask += [0] * len(qi) + [1] * len(ai)
    return ids, mask


def carregar_chat():
    cache = os.path.join(args.dados, "chat_tokens.json")
    if os.path.exists(cache):
        return json.load(open(cache))
    convs = []
    for linha in open(os.path.join(args.dados, "chat.jsonl"), encoding="utf-8"):
        ids, mask = conversa_ids(json.loads(linha)["turnos"])
        if len(ids) <= T + 1:
            convs.append((ids, mask))
    json.dump(convs, open(cache, "w"))
    return convs


def empacotar(convs):
    """Coloca conversas inteiras em linhas de T+1 tokens (sem cortar conversa)."""
    random.shuffle(convs)
    linhas, ids, mask = [], [], []
    for ci, cm in convs:
        if len(ids) + len(ci) > T + 1:
            pad = T + 1 - len(ids)
            linhas.append((ids + [PAD] * pad, mask + [0] * pad))
            ids, mask = [], []
        ids = ids + ci
        mask = mask + cm
    return linhas


caminhos_pre = [os.path.join(args.dados, "conhecimento.txt")]
if args.corpus:
    caminhos_pre.insert(0, args.corpus)
t0 = time.time()
geral = tokens_corpus(caminhos_pre)
print(f"texto geral: {len(geral)/1e6:.2f} M tokens ({time.time()-t0:.0f}s)")
if args.fase == "sft":
    convs = carregar_chat()
    n_tok = sum(len(c[0]) for c in convs)
    print(f"conversas: {len(convs)}  tokens: {n_tok/1e6:.2f} M")
    fila = []


def lote_geral(B):
    ix = np.random.randint(0, len(geral) - T - 1, B)
    x = np.stack([geral[i:i + T + 1].astype(np.int64) for i in ix])
    return torch.from_numpy(x), torch.ones(B, T + 1, dtype=torch.bool)


def lote_chat(B):
    global fila
    xs, ms = [], []
    while len(xs) < B:
        if not fila:
            fila = empacotar(list(convs))
        i, m = fila.pop()
        xs.append(i)
        ms.append(m)
    return torch.tensor(xs, dtype=torch.long), torch.tensor(ms, dtype=torch.bool)


def obter_lote():
    B = args.lote
    if args.fase == "pre":
        return lote_geral(B)
    ng = int(round(B * args.mistura_geral))
    xc, mc = lote_chat(B - ng)
    if ng == 0:
        return xc, mc
    xg, mg = lote_geral(ng)
    return torch.cat([xc, xg]), torch.cat([mc, mg])


modelo = Faisca(cfg)
if args.retomar:
    modelo.load_state_dict(torch.load(args.retomar, map_location="cpu")["modelo"])
    print("retomado de", args.retomar)
print(f"parâmetros: {modelo.n_params()/1e6:.1f} M")

decay = [p for n, p in modelo.named_parameters() if p.dim() >= 2]
no_decay = [p for n, p in modelo.named_parameters() if p.dim() < 2]
opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.1}, {"params": no_decay, "weight_decay": 0.0}],
                        lr=args.lr, betas=(0.9, 0.95), eps=1e-8)

passo_fn = modelo
if args.compilar:
    passo_fn = torch.compile(modelo)


def lr_em(p):
    if p < args.aquecimento:
        return args.lr * (p + 1) / args.aquecimento
    r = (p - args.aquecimento) / max(1, args.passos - args.aquecimento)
    return args.lr_min + 0.5 * (args.lr - args.lr_min) * (1 + math.cos(math.pi * min(1.0, r)))


def amostras():
    perguntas = ["Oi, tudo bem?", "Qual é a capital da França?", "O que é fotossíntese?", "Quem foi Santos Dumont?",
                 "Quanto é 7 x 8?", "Me conta uma piada", "O que é inteligência artificial?", "Como fazer arroz?"]
    for q in perguntas:
        ids = [USUARIO] + tok.codificar(q) + [IA]
        out = modelo.gerar(ids, max_novos=80, temperatura=0.0, penal_rep=1.0)
        print(f"  > {q}\n    {tok.decodificar(out)}")
    modelo.train()


def salvar(caminho):
    torch.save({"modelo": modelo.state_dict(), "cfg": cfg.__dict__}, caminho)


modelo.train()
t0 = time.time()
media = None
for passo in range(args.passos):
    for g in opt.param_groups:
        g["lr"] = lr_em(passo)
    x, m = obter_lote()
    entrada, alvo, mascara = x[:, :-1].contiguous(), x[:, 1:].contiguous(), m[:, 1:].contiguous()
    with torch.autocast("cpu", dtype=torch.bfloat16):
        _, perda = passo_fn(entrada, alvo, mascara)
    perda.backward()
    torch.nn.utils.clip_grad_norm_(modelo.parameters(), 1.0)
    opt.step()
    opt.zero_grad(set_to_none=True)
    v = perda.item()
    media = v if media is None else 0.95 * media + 0.05 * v
    if passo % 20 == 0 or passo == args.passos - 1:
        dt = time.time() - t0
        tps = (passo + 1) * args.lote * T / dt
        resta = (args.passos - passo - 1) * dt / (passo + 1)
        print(f"passo {passo:5d}  perda {v:.3f}  média {media:.3f}  lr {lr_em(passo):.2e}  {tps:.0f} tok/s  resta {resta/60:.0f} min", flush=True)
    if passo > 0 and passo % 250 == 0:
        salvar(args.saida)
    if passo > 0 and passo % 500 == 0:
        modelo.eval()
        amostras()
salvar(args.saida)
modelo.eval()
amostras()
print(f"concluído em {(time.time()-t0)/60:.1f} min -> {args.saida}")
