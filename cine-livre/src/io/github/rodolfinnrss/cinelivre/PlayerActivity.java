package io.github.rodolfinnrss.cinelivre;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.MediaController;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

/** Player em tela cheia (VideoView + MediaController), com retomada de onde parou. */
public class PlayerActivity extends Activity {

    static final String EXTRA_URLS = "urls";
    static final String EXTRA_LABELS = "labels";
    static final String EXTRA_INDEX = "index";

    private VideoView video;
    private ProgressBar spinner;
    private TextView title;
    private MediaController controller;
    private SharedPreferences prefs;
    private final Handler handler = new Handler();

    private String[] urls;
    private String[] labels;
    private int index;
    private int pendingSeek;
    private boolean prepared;
    private AlertDialog errorDialog;

    private final Runnable hideTitle = new Runnable() {
        @Override
        public void run() {
            title.animate().alpha(0f).setDuration(400).start();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        urls = getIntent().getStringArrayExtra(EXTRA_URLS);
        labels = getIntent().getStringArrayExtra(EXTRA_LABELS);
        index = getIntent().getIntExtra(EXTRA_INDEX, 0);
        if (urls == null || urls.length == 0) {
            finish();
            return;
        }
        if (labels == null || labels.length != urls.length) labels = new String[urls.length];
        if (index < 0 || index >= urls.length) index = 0;
        prefs = getSharedPreferences("player", MODE_PRIVATE);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        video = new VideoView(this);
        root.addView(video, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));

        spinner = new ProgressBar(this);
        root.addView(spinner, new FrameLayout.LayoutParams(dp(56), dp(56), Gravity.CENTER));

        title = new TextView(this);
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setMaxLines(2);
        title.setShadowLayer(6f, 0f, 1f, 0xCC000000);
        title.setPadding(dp(24), dp(18), dp(24), dp(36));
        title.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{0xB0000000, 0x00000000}));
        root.addView(title, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));

        setContentView(root);

        controller = new MediaController(this);
        video.setMediaController(controller);
        if (urls.length > 1) {
            controller.setPrevNextListeners(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (index + 1 < urls.length) jump(index + 1);
                }
            }, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (index > 0) jump(index - 1);
                }
            });
        }

        video.setOnTouchListener(new View.OnTouchListener() {
            @Override
            public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) showTitle();
                return false;
            }
        });

        video.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
            @Override
            public void onPrepared(MediaPlayer mp) {
                prepared = true;
                spinner.setVisibility(View.GONE);
                if (pendingSeek > 0) {
                    video.seekTo(pendingSeek);
                    pendingSeek = 0;
                }
                video.start();
                controller.show(3000);
            }
        });

        video.setOnInfoListener(new MediaPlayer.OnInfoListener() {
            @Override
            public boolean onInfo(MediaPlayer mp, int what, int extra) {
                if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) spinner.setVisibility(View.VISIBLE);
                else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END
                        || what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) spinner.setVisibility(View.GONE);
                return false;
            }
        });

        video.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
            @Override
            public void onCompletion(MediaPlayer mp) {
                prefs.edit().remove(key(urls[index])).apply();
                prepared = false;
                if (index + 1 < urls.length) jump(index + 1);
                else finish();
            }
        });

        video.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            @Override
            public boolean onError(MediaPlayer mp, int what, int extra) {
                spinner.setVisibility(View.GONE);
                int pos = prepared ? video.getCurrentPosition() : 0;
                prepared = false;
                showError(pos);
                return true;
            }
        });

        load(index, true);
    }

    private void load(int i, boolean resume) {
        index = i;
        prepared = false;
        String label = labels[i];
        title.setText(label != null ? label : "");
        showTitle();
        spinner.setVisibility(View.VISIBLE);
        pendingSeek = resume ? prefs.getInt(key(urls[i]), 0) : 0;
        if (pendingSeek > 0) {
            Toast.makeText(this, "Continuando de " + clock(pendingSeek), Toast.LENGTH_SHORT).show();
        }
        video.setVideoURI(Uri.parse(urls[i]));
    }

    private void jump(int i) {
        savePosition();
        video.stopPlayback();
        load(i, true);
    }

    private void showTitle() {
        handler.removeCallbacks(hideTitle);
        title.animate().cancel();
        title.setAlpha(1f);
        handler.postDelayed(hideTitle, 3500);
    }

    private void showError(final int position) {
        if (isFinishing()) return;
        if (errorDialog != null && errorDialog.isShowing()) return;
        errorDialog = new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Não foi possível reproduzir")
                .setMessage("O vídeo não carregou. Pode ser a conexão ou um formato que este player não suporta.")
                .setPositiveButton("Tentar de novo", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        video.stopPlayback();
                        load(index, false);
                        pendingSeek = position;
                    }
                })
                .setNeutralButton("Abrir em outro app", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(Uri.parse(urls[index]), "video/*");
                        try {
                            startActivity(Intent.createChooser(i, "Abrir vídeo com"));
                        } catch (ActivityNotFoundException e) {
                            Toast.makeText(PlayerActivity.this, "Nenhum app de vídeo encontrado.", Toast.LENGTH_LONG).show();
                        }
                        finish();
                    }
                })
                .setNegativeButton("Fechar", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        finish();
                    }
                })
                .setCancelable(false)
                .create();
        errorDialog.show();
    }

    private void savePosition() {
        if (!prepared || urls == null) return;
        int pos = video.getCurrentPosition();
        int dur = video.getDuration();
        SharedPreferences.Editor e = prefs.edit();
        if (pos > 10000 && (dur <= 0 || pos < dur - 30000)) e.putInt(key(urls[index]), pos);
        else e.remove(key(urls[index]));
        e.apply();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (urls == null) return;
        if (prepared) {
            savePosition();
            // se o app for para segundo plano, o VideoView recria o player; volta deste ponto
            pendingSeek = video.getCurrentPosition();
        }
        video.pause();
    }

    @Override
    protected void onStop() {
        super.onStop();
        // a superfície foi destruída e o player liberado; o próximo onPrepared retoma
        prepared = false;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (prepared) {
            // só pausou (diálogo, tela dividida): continua de onde estava
            pendingSeek = 0;
            video.start();
        }
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (errorDialog != null) errorDialog.dismiss();
        if (video != null) video.stopPlayback();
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

    private static String key(String url) {
        return "pos:" + url;
    }

    private static String clock(int ms) {
        int s = ms / 1000;
        int h = s / 3600, m = (s % 3600) / 60, sec = s % 60;
        return h > 0 ? String.format("%d:%02d:%02d", h, m, sec) : String.format("%d:%02d", m, sec);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
