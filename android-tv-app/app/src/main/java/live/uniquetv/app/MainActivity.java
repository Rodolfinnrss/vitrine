package live.uniquetv.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {

    private WebView webView;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Fullscreen TV mode
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        );

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        // Inject Tizen-compatible APIs for Android
        webView.addJavascriptInterface(new TizenBridge(this), "__AndroidBridge");

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                // Inject fake Tizen/webapis stubs so the React app funciona no Android
                view.evaluateJavascript(
                    "window.tizen = {" +
                    "  application: {" +
                    "    exit: function() { __AndroidBridge.exitApp(); }," +
                    "    getRequestedAppControl: function() { return null; }" +
                    "  }," +
                    "  tvinputdevice: {" +
                    "    getSupportedKeys: function() { return []; }," +
                    "    registerKey: function() {}" +
                    "  }" +
                    "};" +
                    "window.webapis = {" +
                    "  avplay: null," +
                    "  network: { isConnectedToGateway: function() { return true; } }" +
                    "};",
                    null
                );
            }
        });

        // Load app from assets
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        // Map Android/TV remote keys to key events the React app understands
        int jsKeyCode = -1;
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_UP:        jsKeyCode = 38; break;
            case KeyEvent.KEYCODE_DPAD_DOWN:      jsKeyCode = 40; break;
            case KeyEvent.KEYCODE_DPAD_LEFT:      jsKeyCode = 37; break;
            case KeyEvent.KEYCODE_DPAD_RIGHT:     jsKeyCode = 39; break;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:          jsKeyCode = 13; break;
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:         jsKeyCode = 10009; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: jsKeyCode = 415; break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE:    jsKeyCode = 19; break;
            case KeyEvent.KEYCODE_MEDIA_STOP:     jsKeyCode = 413; break;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: jsKeyCode = 417; break;
            case KeyEvent.KEYCODE_MEDIA_REWIND:   jsKeyCode = 412; break;
        }

        if (jsKeyCode != -1) {
            final int code = jsKeyCode;
            webView.post(() -> webView.evaluateJavascript(
                "(function() {" +
                "  var e = new KeyboardEvent('keydown', {" +
                "    keyCode: " + code + "," +
                "    which: " + code + "," +
                "    bubbles: true," +
                "    cancelable: true" +
                "  });" +
                "  Object.defineProperty(e, 'keyCode', {get: function(){return " + code + ";}});" +
                "  document.dispatchEvent(e);" +
                "})()",
                null
            ));
            return true;
        }

        if (keyCode == KeyEvent.KEYCODE_BACK) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new KeyboardEvent('keydown', {keyCode:10009,which:10009,bubbles:true}));",
                null
            );
            return true;
        }

        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onBackPressed() {
        webView.evaluateJavascript(
            "window.dispatchEvent(new KeyboardEvent('keydown', {keyCode:10009,which:10009,bubbles:true}));",
            null
        );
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

    // Bridge between WebView JavaScript and Android
    public static class TizenBridge {
        private final Activity activity;
        TizenBridge(Activity a) { this.activity = a; }

        @JavascriptInterface
        public void exitApp() {
            activity.runOnUiThread(() -> activity.finish());
        }
    }
}
