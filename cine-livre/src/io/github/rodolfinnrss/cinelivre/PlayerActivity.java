package io.github.rodolfinnrss.cinelivre;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import androidx.media3.ui.PlayerView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Player em tela cheia com ExoPlayer (Media3).
 * Cada parte do filme tem uma lista de endereços alternativos (outros arquivos do
 * mesmo vídeo e acesso direto aos servidores do Internet Archive). Se um falhar,
 * o player tenta o próximo sozinho, do mesmo ponto.
 */
public class PlayerActivity extends Activity {

    static final String EXTRA_JSON = "json";

    private static final class Sub {
        String url, lang, label, mime;
    }

    private static final class Part {
        String label;
        final List<String> urls = new ArrayList<>();
        final List<Sub> subs = new ArrayList<>();
        int tried;
    }

    private final List<Part> parts = new ArrayList<>();
    private String movieTitle = "";
    private int startIndex;

    private ExoPlayer player;
    private PlayerView view;
    private TextView title;
    private LinearLayout errorBox;
    private TextView errorText;
    private SharedPreferences prefs;
    private int lastIndex = -1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!parse(getIntent().getStringExtra(EXTRA_JSON))) {
            Toast.makeText(this, "Vídeo indisponível.", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }
        prefs = getSharedPreferences("player", MODE_PRIVATE);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        view = new PlayerView(this);
        view.setShowBuffering(PlayerView.SHOW_BUFFERING_ALWAYS);
        view.setControllerShowTimeoutMs(3500);
        view.setShowNextButton(parts.size() > 1);
        view.setShowPreviousButton(parts.size() > 1);
        view.setKeepScreenOn(true);
        root.addView(view, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        title = new TextView(this);
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setMaxLines(2);
        title.setShadowLayer(6f, 0f, 1f, 0xCC000000);
        title.setPadding(dp(24), dp(16), dp(24), dp(32));
        title.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{0xB0000000, 0x00000000}));
        root.addView(title, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));
        view.setControllerVisibilityListener(new PlayerView.ControllerVisibilityListener() {
            @Override
            public void onVisibilityChanged(int visibility) {
                title.setVisibility(visibility);
            }
        });

        buildErrorBox(root);
        setContentView(root);
        createPlayer();
    }

    private boolean parse(String json) {
        if (json == null) return false;
        try {
            JSONObject o = new JSONObject(json);
            movieTitle = o.optString("title", "");
            startIndex = o.optInt("index", 0);
            JSONArray ps = o.getJSONArray("parts");
            for (int i = 0; i < ps.length(); i++) {
                JSONObject p = ps.getJSONObject(i);
                Part part = new Part();
                part.label = p.optString("label", movieTitle);
                JSONArray urls = p.getJSONArray("urls");
                for (int k = 0; k < urls.length(); k++) {
                    String u = urls.getString(k);
                    if (u.startsWith("https://") || u.startsWith("http://")) part.urls.add(u);
                }
                JSONArray subs = p.optJSONArray("subs");
                if (subs != null) {
                    for (int k = 0; k < subs.length(); k++) {
                        JSONObject s = subs.getJSONObject(k);
                        Sub sub = new Sub();
                        sub.url = s.getString("url");
                        sub.lang = s.optString("lang", null);
                        sub.label = s.optString("label", "Legenda");
                        sub.mime = "vtt".equals(s.optString("type")) ? MimeTypes.TEXT_VTT : MimeTypes.APPLICATION_SUBRIP;
                        part.subs.add(sub);
                    }
                }
                if (!part.urls.isEmpty()) parts.add(part);
            }
        } catch (Exception e) {
            return false;
        }
        if (startIndex < 0 || startIndex >= parts.size()) startIndex = 0;
        return !parts.isEmpty();
    }

    private void createPlayer() {
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setUserAgent("CineLivre/1.1 (Android " + Build.VERSION.RELEASE + ") Media3")
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(20000)
                .setReadTimeoutMs(30000);
        DefaultMediaSourceFactory sources = new DefaultMediaSourceFactory(new DefaultDataSource.Factory(this, http))
                .setLoadErrorHandlingPolicy(new DefaultLoadErrorHandlingPolicy(6));
        DefaultLoadControl buffer = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(30000, 120000, 2500, 5000)
                .build();

        player = new ExoPlayer.Builder(this)
                .setMediaSourceFactory(sources)
                .setLoadControl(buffer)
                .setSeekBackIncrementMs(10000)
                .setSeekForwardIncrementMs(10000)
                .setHandleAudioBecomingNoisy(true)
                .build();
        player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                .build(), true);
        // legenda em português liga sozinha quando existir; as outras ficam no botão "CC"
        player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon()
                .setPreferredTextLanguage("pt")
                .build());
        view.setPlayer(player);

        player.addListener(new Player.Listener() {
            @Override
            public void onMediaItemTransition(MediaItem item, int reason) {
                int i = player.getCurrentMediaItemIndex();
                if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO && lastIndex >= 0 && lastIndex < parts.size()) {
                    prefs.edit().remove(key(lastIndex)).apply();
                }
                lastIndex = i;
                updateTitle();
            }

            @Override
            public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY) errorBox.setVisibility(View.GONE);
                if (state == Player.STATE_ENDED) {
                    int i = player.getCurrentMediaItemIndex();
                    if (i >= 0 && i < parts.size()) prefs.edit().remove(key(i)).apply();
                    finish();
                }
            }

            @Override
            public void onPlayerError(PlaybackException error) {
                int i = player.getCurrentMediaItemIndex();
                long pos = Math.max(0, player.getCurrentPosition());
                if (i >= 0 && i < parts.size() && parts.get(i).tried + 1 < parts.get(i).urls.size()) {
                    // tenta o próximo endereço deste vídeo, do mesmo ponto
                    parts.get(i).tried++;
                    reload(i, pos);
                    return;
                }
                showError(error);
            }
        });

        List<MediaItem> items = new ArrayList<>();
        for (int i = 0; i < parts.size(); i++) items.add(mediaItem(i));
        long resume = prefs.getLong(key(startIndex), 0);
        if (resume > 0) {
            Toast.makeText(this, "Continuando de " + clock(resume), Toast.LENGTH_SHORT).show();
        }
        player.setMediaItems(items, startIndex, resume);
        player.setPlayWhenReady(true);
        player.prepare();
        lastIndex = startIndex;
        updateTitle();
    }

    private MediaItem mediaItem(int i) {
        Part p = parts.get(i);
        List<MediaItem.SubtitleConfiguration> subs = new ArrayList<>();
        for (Sub s : p.subs) {
            subs.add(new MediaItem.SubtitleConfiguration.Builder(Uri.parse(s.url))
                    .setMimeType(s.mime)
                    .setLanguage(s.lang)
                    .setLabel(s.label)
                    .build());
        }
        return new MediaItem.Builder()
                .setUri(p.urls.get(Math.min(p.tried, p.urls.size() - 1)))
                .setMediaId(String.valueOf(i))
                .setSubtitleConfigurations(subs)
                .setMediaMetadata(new MediaMetadata.Builder().setTitle(p.label).build())
                .build();
    }

    private void reload(int i, long position) {
        player.replaceMediaItem(i, mediaItem(i));
        player.seekTo(i, position);
        player.prepare();
        player.play();
    }

    private void updateTitle() {
        int i = player != null ? player.getCurrentMediaItemIndex() : startIndex;
        if (i < 0 || i >= parts.size()) i = 0;
        String label = parts.get(i).label;
        title.setText(label == null || label.isEmpty() ? movieTitle : label);
    }

    private void buildErrorBox(FrameLayout root) {
        errorBox = new LinearLayout(this);
        errorBox.setOrientation(LinearLayout.VERTICAL);
        errorBox.setGravity(Gravity.CENTER);
        errorBox.setBackgroundColor(0xE6000000);
        errorBox.setPadding(dp(32), dp(24), dp(32), dp(24));
        errorBox.setClickable(true);
        errorBox.setVisibility(View.GONE);

        errorText = new TextView(this);
        errorText.setTextColor(Color.WHITE);
        errorText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        errorText.setGravity(Gravity.CENTER);
        errorBox.addView(errorText, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER);
        row.setPadding(0, dp(20), 0, 0);
        row.addView(button("Tentar de novo", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                int i = Math.max(0, player.getCurrentMediaItemIndex());
                parts.get(i).tried = 0;
                errorBox.setVisibility(View.GONE);
                reload(i, Math.max(0, player.getCurrentPosition()));
            }
        }));
        row.addView(button("Abrir em outro app", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                int i = Math.max(0, player.getCurrentMediaItemIndex());
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(Uri.parse(parts.get(i).urls.get(0)), "video/*");
                try {
                    startActivity(Intent.createChooser(intent, "Abrir vídeo com"));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(PlayerActivity.this, "Nenhum app de vídeo encontrado.", Toast.LENGTH_LONG).show();
                }
            }
        }));
        row.addView(button("Fechar", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        }));
        errorBox.addView(row);

        root.addView(errorBox, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private Button button(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(dp(6), 0, dp(6), 0);
        b.setLayoutParams(lp);
        return b;
    }

    private void showError(PlaybackException e) {
        int code = e.errorCode;
        String why;
        if (code == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED
                || code == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT) {
            why = "Sem conexão com o servidor do Internet Archive, ou a conexão está muito lenta.";
        } else if (code == PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS
                || code == PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND) {
            why = "O Internet Archive não entregou o arquivo deste vídeo (pode ter sido removido).";
        } else if (code >= 3000 && code < 4000) {
            why = "O arquivo deste vídeo está num formato que o player não reconhece.";
        } else if (code >= 4000 && code < 5000) {
            why = "Este celular não consegue decodificar o vídeo.";
        } else {
            why = "Ocorreu um erro ao carregar o vídeo.";
        }
        errorText.setText("Não foi possível reproduzir.\n" + why + "\n\nDetalhe técnico: " + e.getErrorCodeName());
        errorBox.setVisibility(View.VISIBLE);
        view.hideController();
    }

    private void savePosition() {
        if (player == null) return;
        int i = player.getCurrentMediaItemIndex();
        if (i < 0 || i >= parts.size()) return;
        long pos = player.getCurrentPosition();
        long dur = player.getDuration();
        SharedPreferences.Editor e = prefs.edit();
        if (pos > 10000 && (dur == C.TIME_UNSET || pos < dur - 30000)) e.putLong(key(i), pos);
        else e.remove(key(i));
        e.apply();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (player != null && errorBox.getVisibility() != View.VISIBLE) player.play();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (player != null) {
            savePosition();
            player.pause();
        }
    }

    @Override
    protected void onDestroy() {
        if (player != null) {
            player.release();
            player = null;
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @SuppressWarnings("deprecation")
    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    /** A posição salva fica atrelada ao primeiro endereço da parte (o mesmo entre sessões). */
    private String key(int i) {
        return "pos2:" + parts.get(i).urls.get(0);
    }

    private static String clock(long ms) {
        long s = ms / 1000;
        long h = s / 3600, m = (s % 3600) / 60, sec = s % 60;
        return h > 0 ? String.format("%d:%02d:%02d", h, m, sec) : String.format("%d:%02d", m, sec);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
