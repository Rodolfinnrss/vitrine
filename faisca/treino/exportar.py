"""
Exporta o modelo treinado para o formato binário lido pelo app (Modelo.java).
Matrizes são quantizadas em int8 com uma escala por linha (reduz o tamanho
em 4x); normas ficam em float32.
Formato (little-endian):
  "FAIS" int32 versão
  int32 vocab, dim, camadas, cabecas, oculta, contexto ; float32 eps, rope_theta
  emb [Q8]; por camada: norm_at [F], wq wk wv wo [Q8], norm_mlp [F], w1 w3 w2 [Q8]; norm_final [F]
  [Q8] = float32 escalas[linhas] + int8 valores[linhas*colunas] ; [F] = float32[n]
Uso: python exportar.py final.pt modelo.bin
"""
import struct
import sys

import numpy as np
import torch

from modelo import Config, Faisca


def q8(w):
    w = w.float().numpy()
    escala = np.abs(w).max(axis=1) / 127.0
    escala[escala == 0] = 1.0
    q = np.clip(np.round(w / escala[:, None]), -127, 127).astype(np.int8)
    return escala.astype(np.float32), q


def dequant(w):
    e, q = q8(w)
    return torch.from_numpy(q.astype(np.float32) * e[:, None])


def exportar(ck, saida):
    sd = ck["modelo"]
    cfg = Config(**ck["cfg"])
    with open(saida, "wb") as f:
        f.write(b"FAIS")
        f.write(struct.pack("<i", 1))
        f.write(struct.pack("<6i", cfg.vocab, cfg.dim, cfg.camadas, cfg.cabecas, cfg.oculta, cfg.contexto))
        f.write(struct.pack("<2f", cfg.eps, cfg.rope_theta))

        def m(nome):
            e, q = q8(sd[nome])
            f.write(e.tobytes())
            f.write(q.tobytes())

        def v(nome):
            f.write(sd[nome].float().numpy().astype(np.float32).tobytes())

        m("emb.weight")
        for i in range(cfg.camadas):
            p = f"blocos.{i}."
            v(p + "norm_at.peso")
            for n in ("wq", "wk", "wv", "wo"):
                m(p + f"at.{n}.weight")
            v(p + "norm_mlp.peso")
            for n in ("w1", "w3", "w2"):
                m(p + f"mlp.{n}.weight")
        v("norm.peso")
    return cfg


if __name__ == "__main__":
    ck = torch.load(sys.argv[1], map_location="cpu")
    cfg = exportar(ck, sys.argv[2])
    # compara o modelo original com a versão quantizada
    modelo = Faisca(cfg)
    modelo.load_state_dict(ck["modelo"])
    quant = Faisca(cfg)
    sd = {k: (dequant(v) if v.dim() == 2 else v) for k, v in ck["modelo"].items()}
    quant.load_state_dict(sd)
    torch.manual_seed(0)
    x = torch.randint(0, cfg.vocab, (1, 64))
    with torch.no_grad():
        a = torch.softmax(modelo(x), -1)
        b = torch.softmax(quant(x), -1)
    print("diferença máxima de probabilidade (float vs int8):", float((a - b).abs().max()))
    print("mesmo token mais provável:", float((a.argmax(-1) == b.argmax(-1)).float().mean()))
