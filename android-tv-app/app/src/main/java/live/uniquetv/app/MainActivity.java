package live.uniquetv.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.UiModeManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

public class MainActivity extends Activity {

    // Códigos de tecla do controle da Samsung Tizen, que o app React espera.
    private static final int KEY_LEFT = 37;
    private static final int KEY_UP = 38;
    private static final int KEY_RIGHT = 39;
    private static final int KEY_DOWN = 40;
    private static final int KEY_ENTER = 13;
    private static final int KEY_BACK = 10009;
    private static final int KEY_PLAY = 415;
    private static final int KEY_PAUSE = 19;
    private static final int KEY_PLAY_PAUSE = 10252;
    private static final int KEY_STOP = 413;
    private static final int KEY_FAST_FWD = 417;
    private static final int KEY_REWIND = 412;

    private static final String TIZEN_STUB =
        "window.tizen = window.tizen || {" +
        "  application: { getCurrentApplication: function () {" +
        "    return { exit: function () { __AndroidBridge.exitApp(); } }; } }," +
        "  tvinputdevice: { getSupportedKeys: function () { return []; }, registerKey: function () {} }" +
        "};";

    private WebView webView;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        // Como na TV (<access origin="*">): a página local chama a API de outro domínio sem CORS.
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new Bridge(), "__AndroidBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(TIZEN_STUB, null);
            }
        });
        webView.loadUrl("file:///android_asset/index.html");

        if (!isTv()) {
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM | Gravity.END);
            lp.setMargins(dp(12), dp(12), dp(12), dp(12));
            root.addView(buildRemote(), lp);
        }

        setContentView(root);
        webView.requestFocus();
        hideSystemUi();
    }

    private boolean isTv() {
        UiModeManager ui = (UiModeManager) getSystemService(UI_MODE_SERVICE);
        return ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = mapKey(event.getKeyCode());
        if (code == 0) return super.dispatchKeyEvent(event);
        if (event.getAction() == KeyEvent.ACTION_DOWN) sendKey(code);
        return true;
    }

    private static int mapKey(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_UP: return KEY_UP;
            case KeyEvent.KEYCODE_DPAD_DOWN: return KEY_DOWN;
            case KeyEvent.KEYCODE_DPAD_LEFT: return KEY_LEFT;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return KEY_RIGHT;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER: return KEY_ENTER;
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE: return KEY_BACK;
            case KeyEvent.KEYCODE_MEDIA_PLAY: return KEY_PLAY;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: return KEY_PAUSE;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: return KEY_PLAY_PAUSE;
            case KeyEvent.KEYCODE_MEDIA_STOP: return KEY_STOP;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return KEY_FAST_FWD;
            case KeyEvent.KEYCODE_MEDIA_REWIND: return KEY_REWIND;
            default: return 0;
        }
    }

    private void sendKey(int code) {
        webView.evaluateJavascript(
            "(function(){var e=document.createEvent('Event');e.initEvent('keydown',true,true);" +
            "e.keyCode=" + code + ";e.which=" + code + ";window.dispatchEvent(e);})();",
            null);
    }

    private View buildRemote() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER_HORIZONTAL);
        panel.setPadding(dp(6), dp(6), dp(6), dp(6));
        panel.setBackground(rounded(0x99000000, 22));

        final LinearLayout pad = new LinearLayout(this);
        pad.setOrientation(LinearLayout.VERTICAL);
        pad.addView(row(null, key("▲", KEY_UP), null));
        pad.addView(row(key("◀", KEY_LEFT), key("OK", KEY_ENTER), key("▶", KEY_RIGHT)));
        pad.addView(row(null, key("▼", KEY_DOWN), null));
        pad.addView(row(key("↩", KEY_BACK), key("⏯", KEY_PLAY_PAUSE), null));

        final Button toggle = key("–", 0);
        toggle.setOnClickListener(v -> {
            boolean show = pad.getVisibility() != View.VISIBLE;
            pad.setVisibility(show ? View.VISIBLE : View.GONE);
            toggle.setText(show ? "–" : "🎮");
        });

        panel.addView(row(null, null, toggle));
        panel.addView(pad);
        return panel;
    }

    private LinearLayout row(View a, View b, View c) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        for (View v : new View[] {a, b, c}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(46), dp(46));
            lp.setMargins(dp(3), dp(3), dp(3), dp(3));
            row.addView(v != null ? v : new View(this), lp);
        }
        return row;
    }

    private Button key(String label, final int code) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(16);
        b.setPadding(0, 0, 0, 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        b.setFocusable(false);
        b.setBackground(rounded(0xDD2A2A3A, 23));
        if (code != 0) b.setOnClickListener(v -> sendKey(code));
        return b;
    }

    private GradientDrawable rounded(int color, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radiusDp));
        return d;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    protected void onPause() {
        super.onPause();
        webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        webView.destroy();
        super.onDestroy();
    }

    public class Bridge {
        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(MainActivity.this::finish);
        }
    }
}
