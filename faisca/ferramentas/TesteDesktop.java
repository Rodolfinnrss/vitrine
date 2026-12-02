import br.faisca.ia.Conversa;
import br.faisca.ia.Modelo;
import br.faisca.ia.Tokenizador;

import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;

/**
 * Testa no PC o mesmo código Java que roda no celular.
 * Uso: java TesteDesktop modelo.bin tokenizador.bin [arquivo_de_textos_para_conferir_tokenizador]
 */
public class TesteDesktop {
    public static void main(String[] a) throws Exception {
        Tokenizador tok = new Tokenizador(ByteBuffer.wrap(Files.readAllBytes(Paths.get(a[1]))));
        if (a.length > 2) {
            // cada linha: texto \t ids separados por espaço (gerado pelo Python)
            List<String> linhas = Files.readAllLines(Paths.get(a[2]));
            int ok = 0;
            for (String l : linhas) {
                String[] p = l.split("\t");
                String texto = p[0].replace("\\n", "\n");
                StringBuilder sb = new StringBuilder();
                for (int id : tok.codificar(texto)) sb.append(sb.length() > 0 ? " " : "").append(id);
                if (sb.toString().equals(p.length > 1 ? p[1] : "")) ok++;
                else System.out.println("DIFERENTE: " + texto + "\n  java: " + sb + "\n  py:   " + (p.length > 1 ? p[1] : ""));
            }
            System.out.println("tokenizador: " + ok + "/" + linhas.size() + " iguais ao Python");
        }
        long t0 = System.nanoTime();
        Modelo m = new Modelo(ByteBuffer.wrap(Files.readAllBytes(Paths.get(a[0]))), 4);
        System.out.printf("modelo carregado: %.1f M parâmetros em %.1f s%n", m.parametros() / 1e6, (System.nanoTime() - t0) / 1e9);
        Conversa c = new Conversa(m, tok);
        c.temperatura = 0f;
        String[] perguntas = {"Oi, tudo bem?", "Qual é a capital da França?", "E da Itália?", "O que é fotossíntese?",
                "Quem foi Santos Dumont?", "Quanto é 7 x 8?", "Me conta uma piada", "O que é inteligência artificial?",
                "Como fazer arroz?", "Qual a capital do Japão?", "quem descobriu o brasil", "Quanto é 125 + 37?", "e quanto é 15% de 80?"};
        for (String q : perguntas) {
            Conversa.Resultado r = c.responder(q, null);
            System.out.printf("> %s%n  %s%n  [%d tokens, %.1f tokens/s]%n", q, r.texto, r.tokens, r.tokensPorSegundo);
        }
        m.fechar();
    }
}
