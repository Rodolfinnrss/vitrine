package br.faisca.ia;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Motor de inferência do Faísca, escrito do zero em Java puro.
 * Mesma arquitetura do modelo.py: RMSNorm, atenção causal com RoPE,
 * MLP SwiGLU e embeddings compartilhados. Pesos em int8 com escala por linha.
 * Processa um token por vez, guardando chaves e valores (cache KV).
 */
public final class Modelo {
    /** Matriz quantizada: valor real = w[i][j] * escala[i]. */
    static final class Q8 {
        final int linhas, colunas;
        final float[] escala;
        final byte[] w;

        Q8(ByteBuffer b, int linhas, int colunas) {
            this.linhas = linhas;
            this.colunas = colunas;
            escala = new float[linhas];
            b.asFloatBuffer().get(escala);
            b.position(b.position() + 4 * linhas);
            w = new byte[linhas * colunas];
            b.get(w);
        }
    }

    public final int vocab, dim, camadas, cabecas, oculta, contexto, hd;
    private final float eps;
    private final Q8 emb;
    private final float[][] normAt, normMlp;
    private final Q8[] wq, wk, wv, wo, w1, w3, w2;
    private final float[] normFinal;
    private final float[] cosT, sinT;

    private final float[][] kc, vc;
    private int pos = 0;
    private final float[] x, xb, xb2, q, k, v, att, hb, hb2, logits;

    private final ExecutorService pool;
    private final int nThreads;

    public Modelo(ByteBuffer b, int threads) {
        b.order(ByteOrder.LITTLE_ENDIAN);
        byte[] magic = new byte[4];
        b.get(magic);
        if (!new String(magic, StandardCharsets.US_ASCII).equals("FAIS"))
            throw new IllegalArgumentException("arquivo de modelo inválido");
        b.getInt(); // versão
        vocab = b.getInt();
        dim = b.getInt();
        camadas = b.getInt();
        cabecas = b.getInt();
        oculta = b.getInt();
        contexto = b.getInt();
        eps = b.getFloat();
        float theta = b.getFloat();
        hd = dim / cabecas;

        emb = new Q8(b, vocab, dim);
        normAt = new float[camadas][];
        normMlp = new float[camadas][];
        wq = new Q8[camadas]; wk = new Q8[camadas]; wv = new Q8[camadas]; wo = new Q8[camadas];
        w1 = new Q8[camadas]; w3 = new Q8[camadas]; w2 = new Q8[camadas];
        for (int l = 0; l < camadas; l++) {
            normAt[l] = vetor(b, dim);
            wq[l] = new Q8(b, dim, dim);
            wk[l] = new Q8(b, dim, dim);
            wv[l] = new Q8(b, dim, dim);
            wo[l] = new Q8(b, dim, dim);
            normMlp[l] = vetor(b, dim);
            w1[l] = new Q8(b, oculta, dim);
            w3[l] = new Q8(b, oculta, dim);
            w2[l] = new Q8(b, dim, oculta);
        }
        normFinal = vetor(b, dim);

        int meia = hd / 2;
        cosT = new float[contexto * meia];
        sinT = new float[contexto * meia];
        for (int t = 0; t < contexto; t++) {
            for (int i = 0; i < meia; i++) {
                float freq = (float) (1.0 / Math.pow(theta, (2.0 * i) / hd));
                float ang = t * freq;
                cosT[t * meia + i] = (float) Math.cos(ang);
                sinT[t * meia + i] = (float) Math.sin(ang);
            }
        }
        kc = new float[camadas][contexto * dim];
        vc = new float[camadas][contexto * dim];
        x = new float[dim]; xb = new float[dim]; xb2 = new float[dim];
        q = new float[dim]; k = new float[dim]; v = new float[dim];
        att = new float[contexto];
        hb = new float[oculta]; hb2 = new float[oculta];
        logits = new float[vocab];

        nThreads = Math.max(1, threads);
        pool = nThreads > 1 ? Executors.newFixedThreadPool(nThreads - 1, r -> {
            Thread t = new Thread(r, "faisca-calc");
            t.setDaemon(true);
            return t;
        }) : null;
    }

    private static float[] vetor(ByteBuffer b, int n) {
        float[] f = new float[n];
        b.asFloatBuffer().get(f);
        b.position(b.position() + 4 * n);
        return f;
    }

    public int posicao() { return pos; }

    public void reiniciar() { pos = 0; }

    public int parametros() {
        return vocab * dim + camadas * (4 * dim * dim + 3 * dim * oculta + 2 * dim) + dim;
    }

    // ------------------------------------------------------------ operações
    private void rmsnorm(float[] out, float[] in, float[] peso) {
        double ss = 0;
        for (int i = 0; i < dim; i++) ss += in[i] * in[i];
        float r = (float) (1.0 / Math.sqrt(ss / dim + eps));
        for (int i = 0; i < dim; i++) out[i] = in[i] * r * peso[i];
    }

    private static void faixa(float[] out, Q8 m, float[] in, int ini, int fim) {
        final int c = m.colunas;
        final byte[] w = m.w;
        final int c4 = c & ~3;
        for (int i = ini; i < fim; i++) {
            int o = i * c;
            float s0 = 0, s1 = 0, s2 = 0, s3 = 0;
            int j = 0;
            for (; j < c4; j += 4) {
                s0 += w[o + j] * in[j];
                s1 += w[o + j + 1] * in[j + 1];
                s2 += w[o + j + 2] * in[j + 2];
                s3 += w[o + j + 3] * in[j + 3];
            }
            for (; j < c; j++) s0 += w[o + j] * in[j];
            out[i] = (s0 + s1 + s2 + s3) * m.escala[i];
        }
    }

    private void matmul(float[] out, Q8 m, float[] in) {
        if (pool == null || (long) m.linhas * m.colunas < 120_000) {
            faixa(out, m, in, 0, m.linhas);
            return;
        }
        int n = nThreads;
        int passo = (m.linhas + n - 1) / n;
        @SuppressWarnings("unchecked")
        Future<?>[] fs = new Future[n - 1];
        for (int t = 1; t < n; t++) {
            final int a = Math.min(m.linhas, t * passo), z = Math.min(m.linhas, a + passo);
            fs[t - 1] = pool.submit(() -> faixa(out, m, in, a, z));
        }
        faixa(out, m, in, 0, Math.min(m.linhas, passo));
        for (Future<?> f : fs) {
            try { f.get(); } catch (Exception e) { throw new RuntimeException(e); }
        }
    }

    private void rope(float[] vet, int p) {
        int meia = hd / 2;
        int base = p * meia;
        for (int h = 0; h < cabecas; h++) {
            int ho = h * hd;
            for (int i = 0; i < meia; i++) {
                int idx = ho + 2 * i;
                float a = vet[idx], b2 = vet[idx + 1];
                float c = cosT[base + i], s = sinT[base + i];
                vet[idx] = a * c - b2 * s;
                vet[idx + 1] = a * s + b2 * c;
            }
        }
    }

    /** Alimenta um token e devolve os logits do próximo (o array é reutilizado). */
    public float[] passo(int token) {
        if (pos >= contexto) throw new IllegalStateException("contexto cheio");
        float s = emb.escala[token];
        int off = token * dim;
        for (int j = 0; j < dim; j++) x[j] = emb.w[off + j] * s;

        final float escalaAt = (float) (1.0 / Math.sqrt(hd));
        for (int l = 0; l < camadas; l++) {
            rmsnorm(xb, x, normAt[l]);
            matmul(q, wq[l], xb);
            matmul(k, wk[l], xb);
            matmul(v, wv[l], xb);
            rope(q, pos);
            rope(k, pos);
            float[] K = kc[l], V = vc[l];
            System.arraycopy(k, 0, K, pos * dim, dim);
            System.arraycopy(v, 0, V, pos * dim, dim);
            for (int h = 0; h < cabecas; h++) {
                int ho = h * hd;
                float max = Float.NEGATIVE_INFINITY;
                for (int t = 0; t <= pos; t++) {
                    int ko = t * dim + ho;
                    float sc = 0;
                    for (int i = 0; i < hd; i++) sc += q[ho + i] * K[ko + i];
                    sc *= escalaAt;
                    att[t] = sc;
                    if (sc > max) max = sc;
                }
                float soma = 0;
                for (int t = 0; t <= pos; t++) {
                    float e = (float) Math.exp(att[t] - max);
                    att[t] = e;
                    soma += e;
                }
                for (int i = 0; i < hd; i++) xb2[ho + i] = 0;
                for (int t = 0; t <= pos; t++) {
                    float a = att[t] / soma;
                    int vo = t * dim + ho;
                    for (int i = 0; i < hd; i++) xb2[ho + i] += a * V[vo + i];
                }
            }
            matmul(xb, wo[l], xb2);
            for (int j = 0; j < dim; j++) x[j] += xb[j];

            rmsnorm(xb, x, normMlp[l]);
            matmul(hb, w1[l], xb);
            matmul(hb2, w3[l], xb);
            for (int i = 0; i < oculta; i++) {
                float a = hb[i];
                hb[i] = a / (1f + (float) Math.exp(-a)) * hb2[i];
            }
            matmul(xb, w2[l], hb);
            for (int j = 0; j < dim; j++) x[j] += xb[j];
        }
        rmsnorm(x, x, normFinal);
        matmul(logits, emb, x);
        pos++;
        return logits;
    }

    public void fechar() {
        if (pool != null) pool.shutdownNow();
    }
}
