package br.faisca.ia;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Calculadora exata para mensagens que são só uma conta ("quanto é 125 + 37?").
 * Modelos pequenos erram contas com números grandes; aqui a conta é feita
 * de verdade. Qualquer outra mensagem vai para o modelo.
 */
public final class Calculadora {
    private static final String[] PREFIXOS = {
            "faísca,", "faisca,", "e", "me diz", "me diga", "me fala", "por favor,", "por favor", "você sabe", "vc sabe",
            "qual é o resultado de", "qual e o resultado de", "qual o resultado de", "qual o resultado da conta",
            "resultado de", "quanto é que é", "quanto é", "quanto e", "quanto eh", "quanto dá", "quanto da",
            "quanto que é", "quanto q é", "calcule", "calcula", "faz a conta", "faça a conta", "conta:", "conta"};

    private static final Pattern PORCENTO = Pattern.compile("^(\\d+(?:[.,]\\d+)?)\\s*(?:%|por ?cento)\\s*(?:de|do|da)\\s*(\\d+(?:[.,]\\d+)?)$");
    private static final Pattern NUMERO = Pattern.compile("\\d[\\d.,]*");

    private String s;
    private int p;

    public static String tentar(String mensagem) {
        String t = mensagem.trim().toLowerCase(Locale.ROOT);
        t = t.replaceAll("[?!=]+$", "").trim();
        if (t.endsWith(".")) t = t.substring(0, t.length() - 1).trim();
        boolean mudou = true;
        while (mudou) {
            mudou = false;
            for (String pre : PREFIXOS) {
                if (t.startsWith(pre + " ") || t.startsWith(pre + ":") || t.equals(pre)) {
                    t = t.substring(pre.length()).replaceFirst("^[:\\s]+", "");
                    mudou = true;
                }
            }
        }
        if (t.isEmpty()) return null;

        Matcher pc = PORCENTO.matcher(t);
        if (pc.matches()) {
            double a = numero(pc.group(1)), b = numero(pc.group(2));
            return pc.group(1) + "% de " + pc.group(2) + " é " + formatar(a * b / 100.0) + ".";
        }

        String e = " " + t + " ";
        e = e.replace(" dividido por ", " / ").replace(" divido por ", " / ").replace(" multiplicado por ", " * ")
                .replace(" elevado a ", " ^ ").replace(" elevado ao ", " ^ ").replace(" mais ", " + ")
                .replace(" menos ", " - ").replace(" vezes ", " * ");
        e = e.replaceAll("(\\d)\\s*[x×]\\s*(?=\\d|\\()", "$1*").replace("÷", "/").replace(":", "/").replace("²", "^2").replace("³", "^3");
        e = e.trim();
        if (!e.matches("[0-9+\\-*/^()., ]+")) return null;
        if (!e.matches(".*\\d.*[+\\-*/^].*\\d.*")) return null;

        Calculadora c = new Calculadora();
        c.s = e.replace(" ", "");
        c.p = 0;
        double r;
        try {
            r = c.expressao();
            if (c.p != c.s.length()) return null;
        } catch (ArithmeticException ex) {
            return "Não é possível dividir por zero: a operação não tem resultado definido.";
        } catch (Exception ex) {
            return null;
        }
        if (Double.isNaN(r) || Double.isInfinite(r)) return null;
        String bonito = c.s.replace("*", " × ").replace("/", " ÷ ").replace("+", " + ").replace("^", " ^ ")
                .replaceAll("(?<=[\\d)])-", " - ");
        return bonito + " = " + formatar(r) + ".";
    }

    private static double numero(String t) {
        // padrão brasileiro: "1.234,5" ; "1,5" ; "1.5" (ponto como decimal se não houver 3 dígitos depois)
        if (t.contains(",")) t = t.replace(".", "").replace(",", ".");
        else if (t.matches("\\d{1,3}(\\.\\d{3})+")) t = t.replace(".", "");
        return Double.parseDouble(t);
    }

    static String formatar(double v) {
        DecimalFormatSymbols sim = new DecimalFormatSymbols(Locale.forLanguageTag("pt-BR"));
        sim.setDecimalSeparator(',');
        sim.setGroupingSeparator('.');
        DecimalFormat f = new DecimalFormat("#,##0.######", sim);
        return f.format(v);
    }

    // gramática: expressao = termo (('+'|'-') termo)* ; termo = fator (('*'|'/') fator)* ; fator = base ('^' fator)?
    private double expressao() {
        double v = termo();
        while (p < s.length()) {
            char c = s.charAt(p);
            if (c == '+') { p++; v += termo(); }
            else if (c == '-') { p++; v -= termo(); }
            else break;
        }
        return v;
    }

    private double termo() {
        double v = fator();
        while (p < s.length()) {
            char c = s.charAt(p);
            if (c == '*') { p++; v *= fator(); }
            else if (c == '/') {
                p++;
                double d = fator();
                if (d == 0) throw new ArithmeticException();
                v /= d;
            } else break;
        }
        return v;
    }

    private double fator() {
        double b = base();
        if (p < s.length() && s.charAt(p) == '^') {
            p++;
            return Math.pow(b, fator());
        }
        return b;
    }

    private double base() {
        if (p >= s.length()) throw new IllegalArgumentException();
        char c = s.charAt(p);
        if (c == '-') { p++; return -base(); }
        if (c == '+') { p++; return base(); }
        if (c == '(') {
            p++;
            double v = expressao();
            if (p >= s.length() || s.charAt(p) != ')') throw new IllegalArgumentException();
            p++;
            return v;
        }
        Matcher m = NUMERO.matcher(s);
        if (!m.find(p) || m.start() != p) throw new IllegalArgumentException();
        String n = m.group();
        // não deixa o número "comer" o ponto final de uma frase
        p = m.end();
        return numero(n);
    }
}
