package app.xadrezvisao.service

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import app.xadrezvisao.Analysis
import kotlin.math.min
import app.xadrezvisao.ui.ArrowView
import app.xadrezvisao.ui.MiniBoardView
import app.xadrezvisao.ui.ResultFormatter

/**
 * Janelas flutuantes por cima do app de xadrez: um painel arrastável com os botões
 * "Brancas"/"Pretas" e o resultado, e uma camada transparente com a seta do lance.
 */
class OverlayController(
    private val context: Context,
    private val onAnalyze: (userIsWhite: Boolean) -> Unit,
    private val onFlip: () -> Unit,
    private val onStop: () -> Unit,
    /** tamanho real da tela (o mesmo da captura). */
    private val screenSize: () -> Pair<Int, Int>,
) {
    private val wm = context.getSystemService(WindowManager::class.java)
    private val prefs = context.getSharedPreferences("overlay", Context.MODE_PRIVATE)
    private val arrow = ArrowView(context)
    private val panel = LinearLayout(context)
    private val title = TextView(context)
    private val details = TextView(context)
    private val mini = MiniBoardView(context)
    private val resultBox = LinearLayout(context)
    private val btnWhite = Button(context)
    private val btnBlack = Button(context)
    private val markBtn = TextView(context)
    private val capturePreview = ImageView(context)
    private var selectView: BoardSelectView? = null
    private var shown = false

    private val panelParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
        PixelFormat.TRANSLUCENT,
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = prefs.getInt("x", dp(8))
        y = prefs.getInt("y", dp(80))
    }

    private val arrowParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.TRANSLUCENT,
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        // Android 12+: toques só atravessam janelas de outros apps com opacidade <= 0.8.
        alpha = 0.8f
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
    }

    init {
        buildPanel()
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), context.resources.displayMetrics).toInt()

    private fun rounded(color: Int, radiusDp: Int) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = dp(radiusDp).toFloat()
    }

    private fun smallButton(text: String, bg: Int, fg: Int, onClick: () -> Unit) = Button(context).apply {
        this.text = text
        isAllCaps = false
        setTextColor(fg)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        background = rounded(bg, 8)
        minHeight = 0
        minimumHeight = 0
        minWidth = 0
        minimumWidth = 0
        setPadding(dp(10), dp(6), dp(10), dp(6))
        setOnClickListener { onClick() }
    }

    @SuppressLint("ClickableViewAccessibility", "SetTextI18n")
    private fun buildPanel() {
        panel.orientation = LinearLayout.VERTICAL
        panel.background = rounded(Color.argb(235, 28, 28, 28), 14)
        panel.setPadding(dp(8), dp(4), dp(8), dp(8))

        val header = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val handle = TextView(context).apply {
            text = "⠿  Xadrez Visão"
            setTextColor(Color.rgb(200, 200, 200))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setPadding(dp(2), dp(6), dp(12), dp(6))
        }
        val close = TextView(context).apply {
            text = "✕"
            setTextColor(Color.rgb(200, 200, 200))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            setPadding(dp(12), dp(2), dp(4), dp(2))
            setOnClickListener { onStop() }
        }
        markBtn.apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(10), dp(5), dp(10), dp(5))
            setOnClickListener { startSelection() }
        }
        updateMarkButton()
        header.addView(handle, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        header.addView(markBtn)
        header.addView(close)
        panel.addView(header)

        // Arrastar o painel pela barra de título.
        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        handle.setOnTouchListener { _, ev ->
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = ev.rawX; downY = ev.rawY; startX = panelParams.x; startY = panelParams.y
                }
                MotionEvent.ACTION_MOVE -> {
                    panelParams.x = startX + (ev.rawX - downX).toInt()
                    panelParams.y = startY + (ev.rawY - downY).toInt()
                    if (shown) wm.updateViewLayout(panel, panelParams)
                }
                MotionEvent.ACTION_UP -> prefs.edit().putInt("x", panelParams.x).putInt("y", panelParams.y).apply()
            }
            true
        }

        val buttons = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
        btnWhite.apply {
            text = "♔ Brancas"
            isAllCaps = false
            setTextColor(Color.rgb(20, 20, 20))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = Typeface.DEFAULT_BOLD
            background = rounded(Color.rgb(245, 245, 240), 10)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            setOnClickListener { onAnalyze(true) }
        }
        btnBlack.apply {
            text = "♚ Pretas"
            isAllCaps = false
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = Typeface.DEFAULT_BOLD
            background = rounded(Color.rgb(60, 60, 60), 10).apply { setStroke(dp(1), Color.rgb(140, 140, 140)) }
            setPadding(dp(12), dp(10), dp(12), dp(10))
            setOnClickListener { onAnalyze(false) }
        }
        val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(6) }
        buttons.addView(btnWhite, lp)
        buttons.addView(btnBlack, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        panel.addView(buttons, LinearLayout.LayoutParams(dp(232), LinearLayout.LayoutParams.WRAP_CONTENT))

        resultBox.orientation = LinearLayout.VERTICAL
        resultBox.visibility = View.GONE
        title.apply {
            setTextColor(Color.rgb(129, 230, 137))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(8), 0, 0)
        }
        details.apply {
            setTextColor(Color.rgb(230, 230, 230))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setPadding(0, dp(2), 0, dp(6))
        }
        resultBox.addView(title)
        resultBox.addView(details)
        resultBox.addView(mini, LinearLayout.LayoutParams(dp(150), dp(150)).apply { gravity = Gravity.CENTER_HORIZONTAL })
        capturePreview.visibility = View.GONE
        capturePreview.adjustViewBounds = true
        resultBox.addView(capturePreview, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(170)).apply {
            gravity = Gravity.CENTER_HORIZONTAL
        })
        val actions = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(8), 0, 0)
        }
        val grey = Color.rgb(70, 70, 70)
        val weight = { LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(5) } }
        actions.addView(smallButton("⇅ Girar", grey, Color.WHITE) { onFlip() }, weight())
        actions.addView(smallButton("▦ Leitura", grey, Color.WHITE) { toggleMini() }, weight())
        actions.addView(smallButton("Ocultar", grey, Color.WHITE) { clearResult() })
        resultBox.addView(actions)
        panel.addView(resultBox, LinearLayout.LayoutParams(dp(232), LinearLayout.LayoutParams.WRAP_CONTENT))
    }

    fun show() {
        if (shown) return
        wm.addView(arrow, arrowParams)
        wm.addView(panel, panelParams)
        shown = true
    }

    fun remove() {
        if (!shown) return
        selectView?.let { runCatching { wm.removeView(it) } }
        selectView = null
        runCatching { wm.removeView(panel) }
        runCatching { wm.removeView(arrow) }
        shown = false
    }

    // ------------------------------------------------------------------ marcar o tabuleiro

    private fun updateMarkButton() {
        val (w, h) = screenSize()
        val on = manualRegion(w, h) != null
        markBtn.text = if (on) "⬚ Marcado" else "⬚ Marcar"
        markBtn.setTextColor(if (on) Color.rgb(20, 20, 20) else Color.WHITE)
        markBtn.background = rounded(if (on) Color.rgb(255, 193, 7) else Color.rgb(70, 70, 70), 8)
    }

    /** Quadrado marcado pelo usuário (pixels da tela), se for desta orientação/tamanho de tela. */
    fun manualRegion(screenW: Int, screenH: Int): android.graphics.Rect? {
        if (!prefs.contains("rs")) return null
        if (prefs.getInt("rsw", 0) != screenW || prefs.getInt("rsh", 0) != screenH) return null
        val l = prefs.getInt("rx", 0)
        val t = prefs.getInt("ry", 0)
        val size = prefs.getInt("rs", 0)
        return android.graphics.Rect(l, t, l + size, t + size)
    }

    private var lastBoardOnScreen: android.graphics.Rect? = null

    private fun startSelection() {
        if (selectView != null || !shown) return
        val (w, h) = screenSize()
        val initial = manualRegion(w, h) ?: lastBoardOnScreen ?: run {
            val size = (min(w, h) * 0.9).toInt()
            android.graphics.Rect((w - size) / 2, (h - size) / 2, (w + size) / 2, (h + size) / 2)
        }
        setHiddenForCapture(true)
        val v = BoardSelectView(
            context, initial,
            onConfirm = { r ->
                prefs.edit().putInt("rx", r.left).putInt("ry", r.top).putInt("rs", r.width())
                    .putInt("rsw", w).putInt("rsh", h).apply()
                endSelection()
                showMessage("Tabuleiro marcado ✓ Agora toque em Brancas ou Pretas.", ok = true)
            },
            onAuto = {
                prefs.edit().remove("rx").remove("ry").remove("rs").remove("rsw").remove("rsh").apply()
                endSelection()
                showMessage("Voltei a procurar o tabuleiro sozinho.", ok = true)
            },
            onCancel = { endSelection() },
        )
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        wm.addView(v, params)
        selectView = v
    }

    private fun endSelection() {
        selectView?.let { runCatching { wm.removeView(it) } }
        selectView = null
        setHiddenForCapture(false)
        updateMarkButton()
    }

    /** Retângulo do painel na tela (pixels). */
    fun panelRectOnScreen(): android.graphics.Rect {
        val loc = IntArray(2)
        panel.getLocationOnScreen(loc)
        return android.graphics.Rect(loc[0], loc[1], loc[0] + panel.width, loc[1] + panel.height)
    }

    /** Esconde tudo durante a captura, para o print não incluir o próprio painel. */
    fun setHiddenForCapture(hidden: Boolean) {
        val v = if (hidden) View.INVISIBLE else View.VISIBLE
        panel.visibility = v
        arrow.visibility = v
    }

    fun setBusy(message: String) {
        btnWhite.isEnabled = false
        btnBlack.isEnabled = false
        btnWhite.alpha = 0.5f
        btnBlack.alpha = 0.5f
        resultBox.visibility = View.VISIBLE
        title.setTextColor(Color.rgb(255, 213, 79))
        title.text = message
        details.text = ""
        mini.show(null, -1, -1)
        capturePreview.visibility = View.GONE
        arrow.show(null, 1f)
    }

    private var lastReading: Analysis? = null

    /** Mostra/esconde o mini-tabuleiro com a posição lida. */
    private fun toggleMini() {
        val a = lastReading ?: return
        if (mini.visibility == View.VISIBLE) mini.show(null, -1, -1) else {
            val best = a.moves.firstOrNull()
            mini.show(a.reading, best?.from ?: -1, best?.to ?: -1)
        }
        panel.post { keepOffBoard(a, lastScale) }
    }

    private var lastScale = 1f

    /**
     * Se o painel estiver em cima do tabuleiro, move-o para cima ou para baixo do tabuleiro
     * (onde couber), para não esconder a seta.
     */
    private fun keepOffBoard(a: Analysis, scale: Float) {
        val b = a.location ?: return
        if (!shown) return
        val boardTop = (b.top * scale).toInt()
        val boardBottom = (b.bottom * scale).toInt()
        val boardLeft = (b.left * scale).toInt()
        val boardRight = (b.right * scale).toInt()
        val r = panelRectOnScreen()
        val overlaps = r.left < boardRight && r.right > boardLeft && r.top < boardBottom && r.bottom > boardTop
        if (!overlaps) return
        val screenH = context.resources.displayMetrics.heightPixels
        val h = panel.height
        val gap = dp(6)
        // A posição da janela (y) é relativa à área de layout; ajustamos pela diferença atual.
        val offset = r.top - panelParams.y
        val below = boardBottom + gap
        val above = boardTop - gap - h
        val newTop = when {
            below + h <= screenH -> below
            above >= 0 -> above
            else -> return
        }
        panelParams.y = newTop - offset
        wm.updateViewLayout(panel, panelParams)
    }

    fun showResult(a: Analysis, captureToScreen: Float, preview: android.graphics.Bitmap? = null) {
        lastReading = a
        lastScale = captureToScreen
        a.location?.let { b ->
            lastBoardOnScreen = android.graphics.Rect(
                (b.left * captureToScreen).toInt(), (b.top * captureToScreen).toInt(),
                (b.right * captureToScreen).toInt(), (b.bottom * captureToScreen).toInt(),
            )
        }
        // Sem tabuleiro: mostra o que foi capturado (ajuda a ver se a captura veio preta, etc.).
        if (preview != null) {
            capturePreview.setImageBitmap(preview)
            capturePreview.visibility = View.VISIBLE
        } else {
            capturePreview.visibility = View.GONE
        }
        btnWhite.isEnabled = true
        btnBlack.isEnabled = true
        btnWhite.alpha = 1f
        btnBlack.alpha = 1f
        resultBox.visibility = View.VISIBLE
        val ok = a.moves.isNotEmpty()
        title.setTextColor(if (ok) Color.rgb(129, 230, 137) else Color.rgb(255, 138, 128))
        title.text = if (ok) ResultFormatter.title(a) else "Não consegui analisar"
        details.text = ResultFormatter.details(a)
        val best = a.moves.firstOrNull()
        // Mini-tabuleiro só quando ajuda a entender um problema (o botão "Leitura" mostra sempre).
        val doubtful = a.error != null || (a.reading?.uncertain?.isNotEmpty() == true)
        mini.show(if (doubtful) a.reading else null, best?.from ?: -1, best?.to ?: -1)
        arrow.show(a, captureToScreen)
        panel.post { keepOffBoard(a, captureToScreen) }
    }

    fun showMessage(message: String, ok: Boolean = false) {
        btnWhite.isEnabled = true
        btnBlack.isEnabled = true
        btnWhite.alpha = 1f
        btnBlack.alpha = 1f
        resultBox.visibility = View.VISIBLE
        title.setTextColor(if (ok) Color.rgb(129, 230, 137) else Color.rgb(255, 138, 128))
        title.text = if (ok) "Pronto" else "Atenção"
        details.text = message
        mini.show(null, -1, -1)
        capturePreview.visibility = View.GONE
        arrow.show(null, 1f)
    }

    fun clearResult() {
        resultBox.visibility = View.GONE
        capturePreview.visibility = View.GONE
        arrow.show(null, 1f)
    }
}
