package br.faisca.ia;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

/**
 * Tokenizador BPE em nível de bytes, idêntico ao tokenizador.py usado no treino.
 * Não depende de nenhuma classe do Android (pode ser testado no PC).
 */
public final class Tokenizador {
    public static final int FIM = 256, USUARIO = 257, IA = 258, PAD = 259;
    private static final int PRIMEIRO_MERGE = 260;

    private final int[][] merges;
    private final HashMap<Long, Integer> ranks = new HashMap<>();
    private final byte[][] vocab;
    private final HashMap<String, int[]> cache = new HashMap<>();

    public Tokenizador(ByteBuffer buf) {
        buf.order(ByteOrder.LITTLE_ENDIAN);
        byte[] magic = new byte[4];
        buf.get(magic);
        if (!new String(magic, StandardCharsets.US_ASCII).equals("FTOK"))
            throw new IllegalArgumentException("arquivo de tokenizador inválido");
        buf.getInt(); // versão
        int n = buf.getInt();
        merges = new int[n][2];
        vocab = new byte[PRIMEIRO_MERGE + n][];
        for (int i = 0; i < 256; i++) vocab[i] = new byte[]{(byte) i};
        for (int i = 256; i < PRIMEIRO_MERGE; i++) vocab[i] = new byte[0];
        for (int i = 0; i < n; i++) {
            int a = buf.getInt(), b = buf.getInt();
            merges[i][0] = a;
            merges[i][1] = b;
            ranks.put(chave(a, b), i);
            byte[] va = vocab[a], vb = vocab[b];
            byte[] v = new byte[va.length + vb.length];
            System.arraycopy(va, 0, v, 0, va.length);
            System.arraycopy(vb, 0, v, va.length, vb.length);
            vocab[PRIMEIRO_MERGE + i] = v;
        }
    }

    public int tamanho() { return vocab.length; }

    private static long chave(int a, int b) { return ((long) a << 32) | (b & 0xffffffffL); }

    // Classes de caractere: mesma regra do Python (isalpha / isdecimal / \n / isspace)
    private static char classe(int cp) {
        if (Character.isLetter(cp)) return 'L';
        if (Character.isDigit(cp)) return 'D';
        if (cp == '\n') return 'N';
        if (Character.isWhitespace(cp) || Character.isSpaceChar(cp)) return 'S';
        return 'P';
    }

    /** Divide o texto em pedaços (mesma lógica de pre_tokenizar no Python). */
    public static List<String> preTokenizar(String texto) {
        int[] cps = texto.codePoints().toArray();
        int n = cps.length;
        List<String> pedacos = new ArrayList<>();
        int i = 0;
        while (i < n) {
            int c = cps[i];
            char k = classe(c);
            if (c == ' ' && i + 1 < n && (classe(cps[i + 1]) == 'L' || classe(cps[i + 1]) == 'P')) {
                int j = i + 1;
                char k2 = classe(cps[j]);
                while (j < n && classe(cps[j]) == k2) j++;
                pedacos.add(new String(cps, i, j - i));
                i = j;
                continue;
            }
            if (k == 'D' || k == 'N') {
                pedacos.add(new String(cps, i, 1));
                i++;
                continue;
            }
            int j = i + 1;
            while (j < n && classe(cps[j]) == k) j++;
            if (k == 'S' && j < n && j - i > 1 && cps[j - 1] == ' ' && (classe(cps[j]) == 'L' || classe(cps[j]) == 'P')) j--;
            pedacos.add(new String(cps, i, j - i));
            i = j;
        }
        return pedacos;
    }

    private int[] bpe(String pedaco) {
        int[] em = cache.get(pedaco);
        if (em != null) return em;
        byte[] bs = pedaco.getBytes(StandardCharsets.UTF_8);
        int[] ids = new int[bs.length];
        int len = bs.length;
        for (int i = 0; i < len; i++) ids[i] = bs[i] & 0xff;
        while (len > 1) {
            int melhor = Integer.MAX_VALUE, mi = -1;
            for (int i = 0; i < len - 1; i++) {
                Integer r = ranks.get(chave(ids[i], ids[i + 1]));
                if (r != null && r < melhor) { melhor = r; mi = i; }
            }
            if (mi < 0) break;
            int a = merges[melhor][0], b = merges[melhor][1], novo = PRIMEIRO_MERGE + melhor;
            int w = 0;
            for (int i = 0; i < len; i++) {
                if (i + 1 < len && ids[i] == a && ids[i + 1] == b) { ids[w++] = novo; i++; }
                else ids[w++] = ids[i];
            }
            len = w;
        }
        int[] out = new int[len];
        System.arraycopy(ids, 0, out, 0, len);
        if (cache.size() < 20000) cache.put(pedaco, out);
        return out;
    }

    public synchronized int[] codificar(String texto) {
        ArrayList<Integer> out = new ArrayList<>();
        for (String p : preTokenizar(texto)) for (int id : bpe(p)) out.add(id);
        int[] r = new int[out.size()];
        for (int i = 0; i < r.length; i++) r[i] = out.get(i);
        return r;
    }

    public byte[] bytesDe(int id) { return vocab[id]; }

    public String decodificar(int[] ids) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (int id : ids) { byte[] b = vocab[id]; o.write(b, 0, b.length); }
        return new String(o.toByteArray(), StandardCharsets.UTF_8);
    }

    /** Quantos bytes do início formam caracteres UTF-8 completos (para mostrar texto aos poucos). */
    public static int prefixoUtf8Completo(byte[] b, int len) {
        int i = len - 1, volta = 0;
        while (i >= 0 && volta < 4 && (b[i] & 0xC0) == 0x80) { i--; volta++; }
        if (i < 0) return len;
        int c = b[i] & 0xff;
        int precisa = c < 0x80 ? 1 : (c >> 5) == 0x6 ? 2 : (c >> 4) == 0xE ? 3 : (c >> 3) == 0x1E ? 4 : 1;
        return (len - i >= precisa) ? len : i;
    }
}
