package br.faisca.ia;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    // cores
    static final int FUNDO = 0xFF0F1115, BARRA = 0xFF15181E, BOLHA_IA = 0xFF1E222A, TEXTO = 0xFFE8EAED,
            TEXTO2 = 0xFF9AA0A6, LARANJA = 0xFFFF7A1A, LARANJA2 = 0xFFFF9A3D, CAMPO = 0xFF1E222A;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService trabalho = Executors.newSingleThreadExecutor();
    private Modelo modelo;
    private Conversa conversa;
    private boolean gerando = false;

    private LinearLayout lista;
    private ScrollView rolagem;
    private EditText campo;
    private TextView botao, status;
    private View boasVindas;
    private SharedPreferences prefs;

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private GradientDrawable fundoArredondado(int cor, float raio) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(cor);
        g.setCornerRadius(dp(raio));
        return g;
    }

    @Override
    protected void onCreate(Bundle s) {
        super.onCreate(s);
        prefs = getSharedPreferences("faisca", MODE_PRIVATE);
        Window w = getWindow();
        w.setStatusBarColor(BARRA);
        w.setNavigationBarColor(FUNDO);

        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setBackgroundColor(FUNDO);

        raiz.addView(criarCabecalho());

        rolagem = new ScrollView(this);
        rolagem.setFillViewport(true);
        lista = new LinearLayout(this);
        lista.setOrientation(LinearLayout.VERTICAL);
        lista.setPadding(dp(12), dp(12), dp(12), dp(12));
        rolagem.addView(lista, new ViewGroup.LayoutParams(-1, -2));
        raiz.addView(rolagem, new LinearLayout.LayoutParams(-1, 0, 1f));

        boasVindas = criarBoasVindas();
        lista.addView(boasVindas);

        raiz.addView(criarEntrada());
        setContentView(raiz);
        carregarModelo();
    }

    private View criarCabecalho() {
        LinearLayout cab = new LinearLayout(this);
        cab.setOrientation(LinearLayout.HORIZONTAL);
        cab.setGravity(Gravity.CENTER_VERTICAL);
        cab.setBackgroundColor(BARRA);
        cab.setPadding(dp(16), dp(12), dp(8), dp(12));

        TextView logo = new TextView(this);
        logo.setText("⚡");
        logo.setTextSize(20);
        logo.setGravity(Gravity.CENTER);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{LARANJA2, LARANJA});
        g.setShape(GradientDrawable.OVAL);
        logo.setBackground(g);
        cab.addView(logo, new LinearLayout.LayoutParams(dp(40), dp(40)));

        LinearLayout textos = new LinearLayout(this);
        textos.setOrientation(LinearLayout.VERTICAL);
        textos.setPadding(dp(12), 0, 0, 0);
        TextView titulo = new TextView(this);
        titulo.setText("Faísca");
        titulo.setTextColor(TEXTO);
        titulo.setTextSize(18);
        titulo.setTypeface(Typeface.DEFAULT_BOLD);
        status = new TextView(this);
        status.setText("Carregando o modelo…");
        status.setTextColor(TEXTO2);
        status.setTextSize(12);
        textos.addView(titulo);
        textos.addView(status);
        cab.addView(textos, new LinearLayout.LayoutParams(0, -2, 1f));

        TextView menu = new TextView(this);
        menu.setText("⋮");
        menu.setTextColor(TEXTO);
        menu.setTextSize(24);
        menu.setGravity(Gravity.CENTER);
        menu.setOnClickListener(this::abrirMenu);
        cab.addView(menu, new LinearLayout.LayoutParams(dp(44), dp(44)));
        return cab;
    }

    private View criarBoasVindas() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER_HORIZONTAL);
        c.setPadding(dp(16), dp(48), dp(16), dp(16));

        TextView grande = new TextView(this);
        grande.setText("⚡");
        grande.setTextSize(48);
        grande.setGravity(Gravity.CENTER);
        c.addView(grande);

        TextView t = new TextView(this);
        t.setText("Olá! Eu sou a Faísca");
        t.setTextColor(TEXTO);
        t.setTextSize(22);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(8), 0, dp(6));
        c.addView(t);

        TextView sub = new TextView(this);
        sub.setText("Uma IA criada e treinada do zero, rodando inteira no seu celular. Sem internet, sem enviar nada para fora.");
        sub.setTextColor(TEXTO2);
        sub.setTextSize(14);
        sub.setGravity(Gravity.CENTER);
        sub.setLineSpacing(0, 1.2f);
        c.addView(sub);

        String[] sugestoes = {"O que é fotossíntese?", "Qual a capital do Japão?", "Me conta uma piada",
                "Quem foi Santos Dumont?", "Quanto é 12 x 7?", "Como economizar dinheiro?"};
        LinearLayout chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.VERTICAL);
        chips.setPadding(0, dp(24), 0, 0);
        chips.setGravity(Gravity.CENTER_HORIZONTAL);
        for (String sg : sugestoes) {
            TextView chip = new TextView(this);
            chip.setText(sg);
            chip.setTextColor(TEXTO);
            chip.setTextSize(14);
            chip.setPadding(dp(16), dp(10), dp(16), dp(10));
            GradientDrawable bg = fundoArredondado(BOLHA_IA, 20);
            bg.setStroke(dp(1), 0xFF2C313A);
            chip.setBackground(bg);
            chip.setOnClickListener(v -> enviar(sg));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
            lp.setMargins(0, dp(4), 0, dp(4));
            chips.addView(chip, lp);
        }
        c.addView(chips);
        return c;
    }

    private View criarEntrada() {
        LinearLayout barra = new LinearLayout(this);
        barra.setOrientation(LinearLayout.HORIZONTAL);
        barra.setGravity(Gravity.CENTER_VERTICAL);
        barra.setBackgroundColor(BARRA);
        barra.setPadding(dp(10), dp(8), dp(10), dp(10));

        campo = new EditText(this);
        campo.setHint("Pergunte qualquer coisa…");
        campo.setHintTextColor(0xFF6B7178);
        campo.setTextColor(TEXTO);
        campo.setTextSize(15);
        // campo de uma "linha lógica" que quebra visualmente: a tecla Enter do teclado vira "Enviar"
        campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        campo.setImeOptions(EditorInfo.IME_ACTION_SEND);
        campo.setHorizontallyScrolling(false);
        campo.setMaxLines(5);
        campo.setBackground(fundoArredondado(CAMPO, 22));
        campo.setPadding(dp(16), dp(10), dp(16), dp(10));
        campo.setOnEditorActionListener((v, id, ev) -> {
            // Enter só envia (nunca interrompe); o evento pode chegar duas vezes (apertar e soltar)
            if (id == EditorInfo.IME_ACTION_SEND) {
                if (!gerando) enviarDoCampo();
                return true;
            }
            if (ev != null && ev.getKeyCode() == KeyEvent.KEYCODE_ENTER) {
                if (ev.getAction() == KeyEvent.ACTION_DOWN && !gerando) enviarDoCampo();
                return true;
            }
            return false;
        });
        barra.addView(campo, new LinearLayout.LayoutParams(0, -2, 1f));

        botao = new TextView(this);
        botao.setText("➤");
        botao.setTextColor(Color.WHITE);
        botao.setTextSize(18);
        botao.setGravity(Gravity.CENTER);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{LARANJA2, LARANJA});
        g.setShape(GradientDrawable.OVAL);
        botao.setBackground(g);
        botao.setOnClickListener(v -> aoBotao());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(46), dp(46));
        lp.setMargins(dp(8), 0, 0, 0);
        barra.addView(botao, lp);
        return barra;
    }

    private TextView adicionarBolha(String texto, boolean usuario) {
        if (boasVindas != null) {
            lista.removeView(boasVindas);
            boasVindas = null;
        }
        LinearLayout linha = new LinearLayout(this);
        linha.setOrientation(LinearLayout.VERTICAL);
        linha.setGravity(usuario ? Gravity.END : Gravity.START);
        linha.setPadding(0, dp(4), 0, dp(4));

        TextView b = new TextView(this);
        b.setText(texto);
        b.setTextSize(15);
        b.setLineSpacing(0, 1.15f);
        b.setPadding(dp(14), dp(10), dp(14), dp(10));
        b.setMaxWidth((int) (getResources().getDisplayMetrics().widthPixels * 0.82));
        if (usuario) {
            b.setTextColor(Color.WHITE);
            GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{LARANJA2, LARANJA});
            g.setCornerRadii(new float[]{dp(18), dp(18), dp(4), dp(4), dp(18), dp(18), dp(18), dp(18)});
            b.setBackground(g);
        } else {
            b.setTextColor(TEXTO);
            GradientDrawable g = new GradientDrawable();
            g.setColor(BOLHA_IA);
            g.setCornerRadii(new float[]{dp(4), dp(4), dp(18), dp(18), dp(18), dp(18), dp(18), dp(18)});
            b.setBackground(g);
        }
        b.setOnLongClickListener(v -> {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("Faísca", b.getText()));
            Toast.makeText(this, "Texto copiado", Toast.LENGTH_SHORT).show();
            return true;
        });
        linha.addView(b, new LinearLayout.LayoutParams(-2, -2));
        lista.addView(linha, new LinearLayout.LayoutParams(-1, -2));
        rolarParaBaixo();
        return b;
    }

    private TextView adicionarRodape() {
        TextView t = new TextView(this);
        t.setTextColor(0xFF5F656C);
        t.setTextSize(11);
        t.setPadding(dp(6), dp(2), 0, dp(6));
        lista.addView(t);
        return t;
    }

    private void rolarParaBaixo() {
        rolagem.post(() -> rolagem.scrollTo(0, lista.getHeight()));
    }

    private void aoBotao() {
        if (gerando) {
            if (conversa != null) conversa.parar();
            return;
        }
        enviarDoCampo();
    }

    private void enviarDoCampo() {
        String q = campo.getText().toString().trim();
        if (q.isEmpty()) return;
        if (conversa == null) {
            Toast.makeText(this, "Aguarde, o modelo ainda está carregando…", Toast.LENGTH_SHORT).show();
            return;
        }
        campo.setText("");
        enviar(q);
    }

    private void enviar(String pergunta) {
        if (gerando) return;
        if (conversa == null) {
            Toast.makeText(this, "Aguarde, o modelo ainda está carregando…", Toast.LENGTH_SHORT).show();
            return;
        }
        adicionarBolha(pergunta, true);
        final TextView resp = adicionarBolha("…", false);
        final TextView rodape = adicionarRodape();
        gerando = true;
        botao.setText("■");
        aplicarConfig();
        trabalho.execute(() -> {
            Conversa.Resultado r;
            try {
                r = conversa.responder(pergunta, parcial -> ui.post(() -> {
                    resp.setText(parcial.isEmpty() ? "…" : parcial);
                    rolarParaBaixo();
                }));
            } catch (Throwable e) {
                r = null;
                final String msg = "Erro: " + e;
                ui.post(() -> resp.setText(msg));
            }
            final Conversa.Resultado fr = r;
            ui.post(() -> {
                gerando = false;
                botao.setText("➤");
                if (fr != null) {
                    resp.setText(fr.texto.isEmpty() ? "(sem resposta)" : fr.texto);
                    if (fr.calculadora) rodape.setText("calculadora exata");
                    else rodape.setText(String.format(java.util.Locale.US, "%d tokens · %.1f tokens/s", fr.tokens, fr.tokensPorSegundo));
                }
                rolarParaBaixo();
            });
        });
    }

    private void aplicarConfig() {
        int criatividade = prefs.getInt("criatividade", 35);
        conversa.temperatura = 0.05f + criatividade / 100f;
        conversa.maxNovos = prefs.getInt("max_tokens", 300);
    }

    private void abrirMenu(View ancora) {
        PopupMenu pm = new PopupMenu(this, ancora);
        pm.getMenu().add(0, 1, 0, "Nova conversa");
        pm.getMenu().add(0, 2, 1, "Criatividade");
        pm.getMenu().add(0, 3, 2, "Sobre a Faísca");
        pm.setOnMenuItemClickListener(item -> {
            switch (item.getItemId()) {
                case 1: novaConversa(); return true;
                case 2: dialogoCriatividade(); return true;
                case 3: dialogoSobre(); return true;
            }
            return false;
        });
        pm.show();
    }

    private void novaConversa() {
        if (gerando) {
            Toast.makeText(this, "Espere a resposta terminar", Toast.LENGTH_SHORT).show();
            return;
        }
        lista.removeAllViews();
        boasVindas = criarBoasVindas();
        lista.addView(boasVindas);
        if (conversa != null) trabalho.execute(() -> conversa.limpar());
    }

    private void dialogoCriatividade() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(24), dp(16), dp(24), dp(8));
        TextView info = new TextView(this);
        info.setText("Pouca criatividade deixa as respostas mais precisas e repetitivas. Mais criatividade deixa as respostas variadas, mas aumenta a chance de erro.");
        info.setTextSize(14);
        l.addView(info);
        final TextView valor = new TextView(this);
        valor.setPadding(0, dp(16), 0, 0);
        l.addView(valor);
        SeekBar sb = new SeekBar(this);
        sb.setMax(100);
        sb.setProgress(prefs.getInt("criatividade", 35));
        valor.setText("Criatividade: " + sb.getProgress() + "%");
        sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            public void onProgressChanged(SeekBar s, int p, boolean u) { valor.setText("Criatividade: " + p + "%"); }
            public void onStartTrackingTouch(SeekBar s) {}
            public void onStopTrackingTouch(SeekBar s) {}
        });
        l.addView(sb);
        new AlertDialog.Builder(this)
                .setTitle("Criatividade")
                .setView(l)
                .setPositiveButton("Salvar", (d, i) -> prefs.edit().putInt("criatividade", sb.getProgress()).apply())
                .setNegativeButton("Cancelar", null)
                .show();
    }

    private void dialogoSobre() {
        String params = modelo != null ? String.format(java.util.Locale.US, "%.1f milhões", modelo.parametros() / 1e6) : "?";
        String camadas = modelo != null ? String.valueOf(modelo.camadas) : "?";
        String ctx = modelo != null ? String.valueOf(modelo.contexto) : "?";
        new AlertDialog.Builder(this)
                .setTitle("Sobre a Faísca")
                .setMessage("A Faísca é uma inteligência artificial criada e treinada do zero, sem usar nenhum modelo pronto.\n\n"
                        + "• Arquitetura: transformer decodificador com " + camadas + " camadas\n"
                        + "• Parâmetros: " + params + " (pesos em int8)\n"
                        + "• Memória de conversa: " + ctx + " tokens\n"
                        + "• Tokenizador BPE próprio\n"
                        + "• Treinada com textos em português e exemplos de conversa\n\n"
                        + "Tudo roda no seu celular, sem internet. Por ser um modelo pequeno, ela pode errar: confira informações importantes.")
                .setPositiveButton("OK", null)
                .show();
    }

    private ByteBuffer lerAsset(String nome) throws Exception {
        try {
            AssetFileDescriptor fd = getAssets().openFd(nome);
            FileInputStream in = fd.createInputStream();
            FileChannel ch = in.getChannel();
            ByteBuffer b = ch.map(FileChannel.MapMode.READ_ONLY, fd.getStartOffset(), fd.getDeclaredLength());
            return b;
        } catch (Exception e) {
            InputStream in = getAssets().open(nome);
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            in.close();
            return ByteBuffer.wrap(o.toByteArray());
        }
    }

    private void carregarModelo() {
        trabalho.execute(() -> {
            try {
                long t0 = System.currentTimeMillis();
                Tokenizador tok = new Tokenizador(lerAsset("tokenizador.bin"));
                int threads = Math.min(4, Math.max(1, Runtime.getRuntime().availableProcessors()));
                modelo = new Modelo(lerAsset("modelo.bin"), threads);
                conversa = new Conversa(modelo, tok);
                ui.post(() -> status.setText(String.format(java.util.Locale.US, "Pronta · offline · %.0fM parâmetros", modelo.parametros() / 1e6)));
            } catch (Throwable e) {
                ui.post(() -> status.setText("Erro ao carregar: " + e.getMessage()));
            }
        });
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (conversa != null) conversa.parar();
        trabalho.shutdownNow();
        if (modelo != null) modelo.fechar();
    }
}
