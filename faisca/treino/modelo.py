"""
Faísca: transformer decodificador (estilo GPT) escrito do zero em PyTorch.
PyTorch é usado só como biblioteca de álgebra/gradientes; nenhum peso
pré-treinado é usado. Arquitetura: RMSNorm + atenção causal com RoPE +
MLP SwiGLU, embeddings de entrada/saída compartilhados.
A mesma conta é refeita em Java no app (Modelo.java).
"""
import math
from dataclasses import dataclass

import torch
import torch.nn as nn
import torch.nn.functional as F


@dataclass
class Config:
    vocab: int = 8192
    dim: int = 384
    camadas: int = 8
    cabecas: int = 6
    oculta: int = 1024
    contexto: int = 512
    eps: float = 1e-5
    rope_theta: float = 10000.0


class RMSNorm(nn.Module):
    def __init__(self, dim, eps):
        super().__init__()
        self.eps = eps
        self.peso = nn.Parameter(torch.ones(dim))

    def forward(self, x):
        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.peso


def tabela_rope(cfg):
    hd = cfg.dim // cfg.cabecas
    freqs = 1.0 / (cfg.rope_theta ** (torch.arange(0, hd, 2).float() / hd))
    t = torch.arange(cfg.contexto).float()
    ang = torch.outer(t, freqs)  # (T, hd/2)
    return torch.cos(ang), torch.sin(ang)


def aplicar_rope(x, cos, sin):
    # x: (B, H, T, hd) ; pares consecutivos (0,1), (2,3), ... são rotacionados
    x1 = x[..., 0::2]
    x2 = x[..., 1::2]
    r1 = x1 * cos - x2 * sin
    r2 = x1 * sin + x2 * cos
    return torch.stack((r1, r2), dim=-1).flatten(-2)


class Atencao(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.h = cfg.cabecas
        self.hd = cfg.dim // cfg.cabecas
        self.wq = nn.Linear(cfg.dim, cfg.dim, bias=False)
        self.wk = nn.Linear(cfg.dim, cfg.dim, bias=False)
        self.wv = nn.Linear(cfg.dim, cfg.dim, bias=False)
        self.wo = nn.Linear(cfg.dim, cfg.dim, bias=False)

    def forward(self, x, cos, sin):
        B, T, C = x.shape
        q = self.wq(x).view(B, T, self.h, self.hd).transpose(1, 2)
        k = self.wk(x).view(B, T, self.h, self.hd).transpose(1, 2)
        v = self.wv(x).view(B, T, self.h, self.hd).transpose(1, 2)
        q = aplicar_rope(q, cos[:T], sin[:T])
        k = aplicar_rope(k, cos[:T], sin[:T])
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        y = y.transpose(1, 2).contiguous().view(B, T, C)
        return self.wo(y)


class MLP(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.w1 = nn.Linear(cfg.dim, cfg.oculta, bias=False)
        self.w3 = nn.Linear(cfg.dim, cfg.oculta, bias=False)
        self.w2 = nn.Linear(cfg.oculta, cfg.dim, bias=False)

    def forward(self, x):
        return self.w2(F.silu(self.w1(x)) * self.w3(x))


class Bloco(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.norm_at = RMSNorm(cfg.dim, cfg.eps)
        self.at = Atencao(cfg)
        self.norm_mlp = RMSNorm(cfg.dim, cfg.eps)
        self.mlp = MLP(cfg)

    def forward(self, x, cos, sin):
        x = x + self.at(self.norm_at(x), cos, sin)
        x = x + self.mlp(self.norm_mlp(x))
        return x


class Faisca(nn.Module):
    def __init__(self, cfg: Config):
        super().__init__()
        self.cfg = cfg
        self.emb = nn.Embedding(cfg.vocab, cfg.dim)
        self.blocos = nn.ModuleList([Bloco(cfg) for _ in range(cfg.camadas)])
        self.norm = RMSNorm(cfg.dim, cfg.eps)
        cos, sin = tabela_rope(cfg)
        self.register_buffer("cos", cos, persistent=False)
        self.register_buffer("sin", sin, persistent=False)
        self.apply(self._init)
        for n, p in self.named_parameters():
            if n.endswith("wo.weight") or n.endswith("w2.weight"):
                nn.init.normal_(p, 0.0, 0.02 / math.sqrt(2 * cfg.camadas))

    def _init(self, m):
        if isinstance(m, nn.Linear):
            nn.init.normal_(m.weight, 0.0, 0.02)
        elif isinstance(m, nn.Embedding):
            nn.init.normal_(m.weight, 0.0, 0.02)

    def forward(self, idx, alvos=None, mascara=None):
        x = self.emb(idx)
        for b in self.blocos:
            x = b(x, self.cos, self.sin)
        x = self.norm(x)
        logits = x @ self.emb.weight.t()  # embeddings compartilhados
        if alvos is None:
            return logits
        perda = F.cross_entropy(logits.view(-1, logits.size(-1)), alvos.reshape(-1), reduction="none")
        if mascara is not None:
            m = mascara.reshape(-1).float()
            perda = (perda * m).sum() / m.sum().clamp(min=1)
        else:
            perda = perda.mean()
        return logits, perda

    def n_params(self):
        return sum(p.numel() for p in self.parameters())

    @torch.no_grad()
    def gerar(self, ids, max_novos=200, temperatura=0.7, top_k=40, top_p=0.9, parar_em=(256,), penal_rep=1.1):
        self.eval()
        x = torch.tensor([ids], dtype=torch.long)
        out = []
        for _ in range(max_novos):
            xc = x[:, -self.cfg.contexto:]
            logits = self(xc)[0, -1].float()
            if penal_rep != 1.0 and out:
                for t in set(out[-64:]):
                    logits[t] = logits[t] / penal_rep if logits[t] > 0 else logits[t] * penal_rep
            if temperatura <= 0:
                prox = int(torch.argmax(logits))
            else:
                logits = logits / temperatura
                if top_k:
                    v, _ = torch.topk(logits, top_k)
                    logits[logits < v[-1]] = -float("inf")
                probs = F.softmax(logits, dim=-1)
                if top_p < 1.0:
                    sp, si = torch.sort(probs, descending=True)
                    acum = torch.cumsum(sp, 0)
                    corte = acum - sp > top_p
                    sp[corte] = 0
                    probs = torch.zeros_like(probs).scatter_(0, si, sp)
                    probs = probs / probs.sum()
                prox = int(torch.multinomial(probs, 1))
            if prox in parar_em:
                break
            out.append(prox)
            x = torch.cat([x, torch.tensor([[prox]])], dim=1)
        return out
