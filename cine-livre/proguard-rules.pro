# Métodos chamados pelo JavaScript do WebView (window.Android)
-keepclassmembers class io.github.rodolfinnrss.cinelivre.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
