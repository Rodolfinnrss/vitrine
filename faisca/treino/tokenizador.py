"""
Tokenizador BPE (Byte Pair Encoding) em nível de bytes, escrito do zero.

- Pré-tokenização: separa o texto em pedaços (palavras com espaço inicial,
  dígitos individuais, pontuação, quebras de linha). A mesma regra é
  reimplementada em Java no app (Tokenizador.java), então as duas precisam
  ficar idênticas.
- Vocabulário base: os 256 bytes do UTF-8 (nunca há "palavra desconhecida").
- Treino: junta repetidamente o par de tokens vizinhos mais frequente.
"""
import collections
import struct

# Tokens especiais (ficam depois dos 256 bytes)
ESPECIAIS = ["<|fim|>", "<|usuario|>", "<|ia|>", "<|pad|>"]
FIM, USUARIO, IA, PAD = 256, 257, 258, 259
PRIMEIRO_MERGE = 256 + len(ESPECIAIS)  # 260


def _classe(c):
    if c.isalpha():
        return "L"
    if c.isdecimal():
        return "D"
    if c == "\n":
        return "N"
    if c.isspace():
        return "S"
    return "P"


def pre_tokenizar(texto):
    """Divide o texto em pedaços. Mesma lógica do Java (ver Tokenizador.java)."""
    pedacos = []
    i, n = 0, len(texto)
    while i < n:
        c = texto[i]
        k = _classe(c)
        # um espaço simples gruda na palavra/pontuação seguinte
        if c == " " and i + 1 < n and _classe(texto[i + 1]) in ("L", "P"):
            j = i + 1
            k2 = _classe(texto[j])
            while j < n and _classe(texto[j]) == k2:
                j += 1
            pedacos.append(texto[i:j])
            i = j
            continue
        if k == "D" or k == "N":  # cada dígito e cada quebra de linha sozinhos
            pedacos.append(c)
            i += 1
            continue
        j = i + 1
        while j < n and _classe(texto[j]) == k:
            j += 1
        if k == "S" and j < n and j - i > 1 and texto[j - 1] == " " and _classe(texto[j]) in ("L", "P"):
            j -= 1  # deixa o último espaço para grudar na próxima palavra
        pedacos.append(texto[i:j])
        i = j
    return pedacos


class Tokenizador:
    def __init__(self):
        self.merges = []          # lista de (a, b) na ordem aprendida
        self.ranks = {}           # (a, b) -> índice do merge
        self.vocab = {i: bytes([i]) for i in range(256)}
        for i, e in enumerate(ESPECIAIS):
            self.vocab[256 + i] = e.encode("utf-8")
        self.cache = {}

    @property
    def tamanho(self):
        return PRIMEIRO_MERGE + len(self.merges)

    # ---------------------------------------------------------------- treino
    def treinar(self, textos, tamanho_vocab, min_freq=2, log=print):
        cont = collections.Counter()
        for t in textos:
            cont.update(pre_tokenizar(t))
        palavras = [list(p.encode("utf-8")) for p in cont]
        freqs = list(cont.values())
        log(f"  pedaços únicos: {len(palavras)}")

        pares = collections.Counter()
        onde = collections.defaultdict(set)
        for wi, w in enumerate(palavras):
            f = freqs[wi]
            for a, b in zip(w, w[1:]):
                pares[(a, b)] += f
                onde[(a, b)].add(wi)

        n_merges = tamanho_vocab - PRIMEIRO_MERGE
        import heapq
        heap = [(-c, p) for p, c in pares.items()]
        heapq.heapify(heap)
        while len(self.merges) < n_merges and heap:
            negc, par = heapq.heappop(heap)
            c = pares.get(par, 0)
            if c != -negc:
                if c > 0:
                    heapq.heappush(heap, (-c, par))
                continue
            if c < min_freq:
                break
            novo = PRIMEIRO_MERGE + len(self.merges)
            self.merges.append(par)
            self.vocab[novo] = self.vocab[par[0]] + self.vocab[par[1]]
            a, b = par
            mudados = collections.Counter()
            for wi in list(onde[par]):
                w = palavras[wi]
                f = freqs[wi]
                # remove contagens antigas
                for x, y in zip(w, w[1:]):
                    pares[(x, y)] -= f
                    mudados[(x, y)] += 0
                nw = []
                i = 0
                while i < len(w):
                    if i + 1 < len(w) and w[i] == a and w[i + 1] == b:
                        nw.append(novo)
                        i += 2
                    else:
                        nw.append(w[i])
                        i += 1
                palavras[wi] = nw
                for x, y in zip(nw, nw[1:]):
                    pares[(x, y)] += f
                    onde[(x, y)].add(wi)
                    mudados[(x, y)] += 0
            pares.pop(par, None)
            onde.pop(par, None)
            for p in mudados:
                if pares.get(p, 0) > 0:
                    heapq.heappush(heap, (-pares[p], p))
            if len(self.merges) % 1000 == 0:
                log(f"  merges: {len(self.merges)}  último: {self.vocab[novo]!r} ({c})")
        self.ranks = {p: i for i, p in enumerate(self.merges)}
        self.cache = {}

    # ------------------------------------------------------------ codificar
    def _bpe(self, pedaco):
        if pedaco in self.cache:
            return self.cache[pedaco]
        ids = list(pedaco.encode("utf-8"))
        while len(ids) > 1:
            melhor, mi = None, -1
            for i in range(len(ids) - 1):
                r = self.ranks.get((ids[i], ids[i + 1]))
                if r is not None and (melhor is None or r < melhor):
                    melhor, mi = r, i
            if melhor is None:
                break
            novo = PRIMEIRO_MERGE + melhor
            a, b = self.merges[melhor]
            out, i = [], 0
            while i < len(ids):
                if i + 1 < len(ids) and ids[i] == a and ids[i + 1] == b:
                    out.append(novo)
                    i += 2
                else:
                    out.append(ids[i])
                    i += 1
            ids = out
        if len(self.cache) < 500000:
            self.cache[pedaco] = ids
        return ids

    def codificar(self, texto):
        out = []
        for p in pre_tokenizar(texto):
            out.extend(self._bpe(p))
        return out

    def decodificar(self, ids):
        bs = b"".join(self.vocab[i] for i in ids if i < 256 or i >= PRIMEIRO_MERGE)
        return bs.decode("utf-8", errors="replace")

    # ------------------------------------------------------------- arquivos
    def salvar(self, caminho):
        """Formato binário simples lido pelo app: 'FTOK', n_merges, pares (int32)."""
        with open(caminho, "wb") as f:
            f.write(b"FTOK")
            f.write(struct.pack("<ii", 1, len(self.merges)))
            for a, b in self.merges:
                f.write(struct.pack("<ii", a, b))

    @classmethod
    def carregar(cls, caminho):
        t = cls()
        with open(caminho, "rb") as f:
            assert f.read(4) == b"FTOK"
            _, n = struct.unpack("<ii", f.read(8))
            for _ in range(n):
                a, b = struct.unpack("<ii", f.read(8))
                novo = PRIMEIRO_MERGE + len(t.merges)
                t.merges.append((a, b))
                t.vocab[novo] = t.vocab[a] + t.vocab[b]
        t.ranks = {p: i for i, p in enumerate(t.merges)}
        return t
