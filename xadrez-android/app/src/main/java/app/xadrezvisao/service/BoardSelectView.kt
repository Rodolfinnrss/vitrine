package app.xadrezvisao.service

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * Tela cheia para o usuário marcar onde está o tabuleiro: um quadrado com grade 8x8
 * que se move arrastando e muda de tamanho puxando um canto. Coordenadas sempre da tela.
 */
@SuppressLint("ViewConstructor")
class BoardSelectView(
    context: Context,
    initial: Rect,
    /** a captura congelada, desenhada ocupando [screenW] x [screenH] (coordenadas da tela). */
    private val frozen: android.graphics.Bitmap?,
    private val screenW: Int,
    private val screenH: Int,
    /** aviso exibido acima dos botões (ex.: captura preta). */
    warning: String?,
    private val onConfirm: (Rect) -> Unit,
    private val onAuto: () -> Unit,
    private val onCancel: () -> Unit,
) : FrameLayout(context) {

    private val sel = RectF(initial)
    private val loc = IntArray(2)

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics)

    private val canvasView = object : View(context) {
        private val dim = Paint().apply { color = Color.argb(140, 0, 0, 0) }
        private val frame = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            color = Color.rgb(255, 193, 7)
            strokeWidth = dp(3f)
        }
        private val grid = Paint().apply {
            color = Color.argb(170, 255, 255, 255)
            strokeWidth = dp(1f)
        }
        private val handle = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(255, 193, 7) }

        private val bmpPaint = Paint(Paint.FILTER_BITMAP_FLAG)

        override fun onDraw(c: Canvas) {
            getLocationOnScreen(loc)
            c.save()
            c.translate(-loc[0].toFloat(), -loc[1].toFloat())
            frozen?.let { c.drawBitmap(it, null, RectF(0f, 0f, screenW.toFloat(), screenH.toFloat()), bmpPaint) }
            val w = width + loc[0].toFloat()
            val h = height + loc[1].toFloat()
            c.drawRect(0f, 0f, w, sel.top, dim)
            c.drawRect(0f, sel.bottom, w, h, dim)
            c.drawRect(0f, sel.top, sel.left, sel.bottom, dim)
            c.drawRect(sel.right, sel.top, w, sel.bottom, dim)
            val cell = sel.width() / 8f
            for (i in 1..7) {
                c.drawLine(sel.left + i * cell, sel.top, sel.left + i * cell, sel.bottom, grid)
                c.drawLine(sel.left, sel.top + i * cell, sel.right, sel.top + i * cell, grid)
            }
            c.drawRect(sel, frame)
            val r = dp(11f)
            for ((x, y) in corners()) c.drawCircle(x, y, r, handle)
            c.restore()
        }
    }

    private fun corners() = listOf(
        sel.left to sel.top, sel.right to sel.top, sel.left to sel.bottom, sel.right to sel.bottom,
    )

    init {
        addView(canvasView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        val bar = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable().apply {
                setColor(Color.argb(235, 28, 28, 28))
                cornerRadius = dp(14f)
            }
            val p = dp(12f).toInt()
            setPadding(p, p, p, p)
        }
        if (warning != null) bar.addView(TextView(context).apply {
            text = warning
            setTextColor(Color.rgb(255, 138, 128))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, 0, 0, dp(8f).toInt())
        })
        bar.addView(TextView(context).apply {
            text = "Esta é a imagem que o app capturou. Arraste o quadrado até o tabuleiro e puxe " +
                "um canto para ajustar o tamanho, com as linhas da grade nas divisões das casas."
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setPadding(0, 0, 0, dp(10f).toInt())
        })
        val row = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
        fun button(label: String, bg: Int, fg: Int, bold: Boolean, action: () -> Unit) = Button(context).apply {
            text = label
            isAllCaps = false
            setTextColor(fg)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            if (bold) typeface = Typeface.DEFAULT_BOLD
            background = GradientDrawable().apply {
                setColor(bg)
                cornerRadius = dp(10f)
            }
            minHeight = 0
            minimumHeight = 0
            val p = dp(10f).toInt()
            setPadding(p, p, p, p)
            setOnClickListener { action() }
        }
        val lp = { LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(6f).toInt() } }
        row.addView(button("Cancelar", Color.rgb(70, 70, 70), Color.WHITE, false) { onCancel() }, lp())
        row.addView(button("Automático", Color.rgb(70, 70, 70), Color.WHITE, false) { onAuto() }, lp())
        row.addView(button("Confirmar", Color.rgb(46, 160, 67), Color.WHITE, true) {
            onConfirm(Rect(sel.left.toInt(), sel.top.toInt(), sel.right.toInt(), sel.bottom.toInt()))
        }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.2f))
        bar.addView(row)
        addView(bar, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM).apply {
            val m = dp(12f).toInt()
            setMargins(m, m, m, dp(56f).toInt())
        })
    }

    // ------------------------------------------------------------------ toque

    private var mode = 0 // 0 = nada, 1 = mover, 2 = redimensionar
    private var lastX = 0f
    private var lastY = 0f
    private var anchorX = 0f
    private var anchorY = 0f

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(ev: MotionEvent): Boolean {
        val x = ev.rawX
        val y = ev.rawY
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                val near = corners().minByOrNull { (cx, cy) -> hypot(cx - x, cy - y) }!!
                if (hypot(near.first - x, near.second - y) < dp(44f)) {
                    mode = 2
                    // âncora = canto oposto
                    anchorX = if (near.first == sel.left) sel.right else sel.left
                    anchorY = if (near.second == sel.top) sel.bottom else sel.top
                } else {
                    mode = 1
                }
                lastX = x
                lastY = y
            }
            MotionEvent.ACTION_MOVE -> {
                getLocationOnScreen(loc)
                val minX = loc[0].toFloat()
                val minY = loc[1].toFloat()
                val maxX = minX + width
                val maxY = minY + height
                if (mode == 1) {
                    var dx = x - lastX
                    var dy = y - lastY
                    dx = dx.coerceIn(minX - sel.left, maxX - sel.right)
                    dy = dy.coerceIn(minY - sel.top, maxY - sel.bottom)
                    sel.offset(dx, dy)
                    lastX = x
                    lastY = y
                } else if (mode == 2) {
                    val sx = if (x >= anchorX) 1f else -1f
                    val sy = if (y >= anchorY) 1f else -1f
                    val limitX = if (sx > 0) maxX - anchorX else anchorX - minX
                    val limitY = if (sy > 0) maxY - anchorY else anchorY - minY
                    val size = max(abs(x - anchorX), abs(y - anchorY)).coerceIn(dp(120f), min(limitX, limitY))
                    val l = if (sx > 0) anchorX else anchorX - size
                    val t = if (sy > 0) anchorY else anchorY - size
                    sel.set(l, t, l + size, t + size)
                }
                canvasView.invalidate()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> mode = 0
        }
        return true
    }
}
