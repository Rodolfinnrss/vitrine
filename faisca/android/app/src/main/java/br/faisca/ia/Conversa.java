package br.faisca.ia;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Random;

/**
 * Guarda o histórico da conversa (em tokens), gera respostas token a token
 * e faz a amostragem (temperatura, top-k, top-p e penalidade de repetição).
 * Formato igual ao do treino: <|usuario|> pergunta <|ia|> resposta <|fim|>
 */
public final class Conversa {
    public interface Ouvinte {
        /** Chamado a cada novo pedaço: texto completo gerado até agora. */
        void aoTexto(String textoAteAgora);
    }

    public static final class Resultado {
        public final String texto;
        public final int tokens;
        public final double tokensPorSegundo;
        public final boolean calculadora;

        Resultado(String texto, int tokens, double tps, boolean calculadora) {
            this.texto = texto;
            this.tokens = tokens;
            this.tokensPorSegundo = tps;
            this.calculadora = calculadora;
        }
    }

    private final Modelo modelo;
    private final Tokenizador tok;
    private final Random rng = new Random();
    private final ArrayList<Integer> historico = new ArrayList<>();
    private float[] ultimosLogits = null;

    public volatile float temperatura = 0.5f;
    public volatile int topK = 40;
    public volatile float topP = 0.9f;
    public volatile float penalRep = 1.1f;
    public volatile int maxNovos = 300;
    private volatile boolean parar = false;

    public Conversa(Modelo modelo, Tokenizador tok) {
        this.modelo = modelo;
        this.tok = tok;
    }

    public void parar() { parar = true; }

    public synchronized void limpar() {
        historico.clear();
        modelo.reiniciar();
        ultimosLogits = null;
    }

    public void semente(long s) { rng.setSeed(s); }

    private void alimentar(int t) {
        ultimosLogits = modelo.passo(t);
        historico.add(t);
    }

    /** Garante espaço no contexto descartando as trocas mais antigas. */
    private void abrirEspaco(int precisa) {
        int ctx = modelo.contexto;
        if (historico.size() + precisa <= ctx) return;
        int corte = -1;
        for (int i = 1; i < historico.size(); i++) {
            if (historico.get(i) == Tokenizador.USUARIO && historico.size() - i + precisa <= ctx) {
                corte = i;
                break;
            }
        }
        ArrayList<Integer> manter = new ArrayList<>();
        if (corte > 0) manter.addAll(historico.subList(corte, historico.size()));
        historico.clear();
        modelo.reiniciar();
        for (int t : manter) alimentar(t);
    }

    public synchronized Resultado responder(String pergunta, Ouvinte ouvinte) {
        parar = false;
        String conta = Calculadora.tentar(pergunta);
        if (conta != null) {
            // conta exata: mostra na hora e depois registra a troca no histórico (contexto)
            if (ouvinte != null) ouvinte.aoTexto(conta);
            int[] q = tok.codificar(pergunta.trim());
            int[] r = tok.codificar(conta);
            if (q.length + r.length + 3 < modelo.contexto / 2) {
                abrirEspaco(q.length + r.length + 3);
                alimentar(Tokenizador.USUARIO);
                for (int t : q) alimentar(t);
                alimentar(Tokenizador.IA);
                for (int t : r) alimentar(t);
                alimentar(Tokenizador.FIM);
            }
            return new Resultado(conta, 0, 0, true);
        }
        int[] q = tok.codificar(pergunta.trim());
        int limiteQ = modelo.contexto / 2;
        if (q.length > limiteQ) {
            int[] r = new int[limiteQ];
            System.arraycopy(q, q.length - limiteQ, r, 0, limiteQ);
            q = r;
        }
        int maxN = Math.min(maxNovos, modelo.contexto - q.length - 3);
        abrirEspaco(q.length + 2 + maxN + 1);

        long t0 = System.nanoTime();
        alimentar(Tokenizador.USUARIO);
        for (int t : q) alimentar(t);
        alimentar(Tokenizador.IA);

        ArrayList<Integer> gerados = new ArrayList<>();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        String texto = "";
        long tGer = System.nanoTime();
        while (gerados.size() < maxN && !parar && modelo.posicao() < modelo.contexto - 1) {
            int t = amostrar(ultimosLogits, gerados);
            if (t == Tokenizador.FIM) break;
            gerados.add(t);
            byte[] b = tok.bytesDe(t);
            bytes.write(b, 0, b.length);
            byte[] tudo = bytes.toByteArray();
            int n = Tokenizador.prefixoUtf8Completo(tudo, tudo.length);
            texto = new String(tudo, 0, n, StandardCharsets.UTF_8);
            if (ouvinte != null) ouvinte.aoTexto(texto);
            alimentar(t);
        }
        if (modelo.posicao() < modelo.contexto) alimentar(Tokenizador.FIM);
        double seg = (System.nanoTime() - tGer) / 1e9;
        texto = new String(bytes.toByteArray(), StandardCharsets.UTF_8).trim();
        return new Resultado(texto, gerados.size(), gerados.isEmpty() ? 0 : gerados.size() / Math.max(seg, 1e-6), false);
    }

    private int amostrar(float[] logitsOrig, ArrayList<Integer> gerados) {
        int V = logitsOrig.length;
        float[] lg = logitsOrig.clone();
        lg[Tokenizador.USUARIO] = Float.NEGATIVE_INFINITY;
        lg[Tokenizador.IA] = Float.NEGATIVE_INFINITY;
        lg[Tokenizador.PAD] = Float.NEGATIVE_INFINITY;
        if (penalRep != 1f && !gerados.isEmpty()) {
            HashSet<Integer> vistos = new HashSet<>(gerados.subList(Math.max(0, gerados.size() - 64), gerados.size()));
            for (int t : vistos) lg[t] = lg[t] > 0 ? lg[t] / penalRep : lg[t] * penalRep;
        }
        if (temperatura <= 0.01f) {
            int m = 0;
            for (int i = 1; i < V; i++) if (lg[i] > lg[m]) m = i;
            return m;
        }
        // top-k
        int K = Math.min(topK, V);
        int[] idx = new int[K];
        float[] val = new float[K];
        int n = 0;
        for (int i = 0; i < V; i++) {
            float x = lg[i];
            if (n < K) {
                int j = n++;
                while (j > 0 && val[j - 1] < x) { val[j] = val[j - 1]; idx[j] = idx[j - 1]; j--; }
                val[j] = x; idx[j] = i;
            } else if (x > val[K - 1]) {
                int j = K - 1;
                while (j > 0 && val[j - 1] < x) { val[j] = val[j - 1]; idx[j] = idx[j - 1]; j--; }
                val[j] = x; idx[j] = i;
            }
        }
        // softmax com temperatura
        double[] p = new double[n];
        double soma = 0;
        for (int i = 0; i < n; i++) {
            p[i] = Math.exp((val[i] - val[0]) / temperatura);
            soma += p[i];
        }
        // top-p (núcleo)
        double acum = 0;
        int corte = n;
        for (int i = 0; i < n; i++) {
            acum += p[i] / soma;
            if (acum >= topP) { corte = i + 1; break; }
        }
        double s2 = 0;
        for (int i = 0; i < corte; i++) s2 += p[i];
        double r = rng.nextDouble() * s2;
        for (int i = 0; i < corte; i++) {
            r -= p[i];
            if (r <= 0) return idx[i];
        }
        return idx[0];
    }
}
