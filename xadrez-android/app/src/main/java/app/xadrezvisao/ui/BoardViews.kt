package app.xadrezvisao.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View
import app.xadrezvisao.Analysis
import app.xadrezvisao.vision.BoardLocation
import app.xadrezvisao.vision.BoardReading
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

/** Desenha a seta do melhor lance em cima do tabuleiro (coordenadas da captura de tela). */
object MoveArrow {
    private val fromPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(110, 255, 235, 59) }
    private val toPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(130, 76, 175, 80) }
    private val arrowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(235, 46, 160, 67)
        style = Paint.Style.FILL
    }
    private val outlinePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(220, 10, 40, 15)
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }

    fun draw(canvas: Canvas, loc: BoardLocation, reading: BoardReading, from: Int, to: Int) {
        val cw = loc.cellW.toFloat()
        val ch = loc.cellH.toFloat()
        fun rect(sq: Int): RectF {
            val l = (loc.left + reading.screenCol(sq) * loc.cellW).toFloat()
            val t = (loc.top + reading.screenRow(sq) * loc.cellH).toFloat()
            return RectF(l, t, l + cw, t + ch)
        }
        val rf = rect(from)
        val rt = rect(to)
        canvas.drawRect(rf, fromPaint)
        canvas.drawRect(rt, toPaint)
        val x0 = rf.centerX()
        val y0 = rf.centerY()
        val x1 = rt.centerX()
        val y1 = rt.centerY()
        val len = hypot(x1 - x0, y1 - y0)
        if (len < 1f) return
        val ang = atan2(y1 - y0, x1 - x0)
        val cell = min(cw, ch)
        val w = cell * 0.20f
        val headL = cell * 0.48f
        val headW = cell * 0.30f
        val body = len - headL
        val path = Path()
        fun pt(along: Float, across: Float, first: Boolean = false) {
            val x = x0 + along * cos(ang) - across * sin(ang)
            val y = y0 + along * sin(ang) + across * cos(ang)
            if (first) path.moveTo(x, y) else path.lineTo(x, y)
        }
        pt(cell * 0.15f, -w / 2, true)
        pt(body, -w / 2)
        pt(body, -headW)
        pt(len, 0f)
        pt(body, headW)
        pt(body, w / 2)
        pt(cell * 0.15f, w / 2)
        path.close()
        outlinePaint.strokeWidth = cell * 0.05f
        canvas.drawPath(path, outlinePaint)
        canvas.drawPath(path, arrowPaint)
    }
}

/** Janela transparente em tela cheia com a seta do melhor lance. */
class ArrowView(context: Context) : View(context) {
    private var analysis: Analysis? = null
    private var scale = 1f
    private val loc = IntArray(2)
    private val framePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.argb(200, 255, 193, 7)
    }

    fun show(a: Analysis?, captureToScreen: Float) {
        analysis = a
        scale = captureToScreen
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val a = analysis ?: return
        val board = a.location ?: return
        getLocationOnScreen(loc)
        canvas.save()
        canvas.translate(-loc[0].toFloat(), -loc[1].toFloat())
        canvas.scale(scale, scale)
        framePaint.strokeWidth = (board.cellW * 0.04).toFloat()
        canvas.drawRect(board.left.toFloat(), board.top.toFloat(), board.right.toFloat(), board.bottom.toFloat(), framePaint)
        val r = a.reading
        val m = a.moves.firstOrNull()
        if (r != null && m != null) MoveArrow.draw(canvas, board, r, m.from, m.to)
        canvas.restore()
    }
}

/** Mini-tabuleiro com a posição que o app leu (para conferir) e o melhor lance. */
class MiniBoardView(context: Context) : View(context) {
    private var reading: BoardReading? = null
    private var from = -1
    private var to = -1
    private val light = Paint().apply { color = Color.rgb(238, 238, 210) }
    private val dark = Paint().apply { color = Color.rgb(118, 150, 86) }
    private val hlFrom = Paint().apply { color = Color.argb(150, 255, 235, 59) }
    private val hlTo = Paint().apply { color = Color.argb(170, 46, 160, 67) }
    private val doubt = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.rgb(229, 57, 53)
    }
    private val glyphFill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.DEFAULT
    }
    private val glyphStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }

    fun show(r: BoardReading?, moveFrom: Int, moveTo: Int) {
        reading = r
        from = moveFrom
        to = moveTo
        visibility = if (r == null) GONE else VISIBLE
        invalidate()
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val w = MeasureSpec.getSize(widthMeasureSpec)
        setMeasuredDimension(w, w)
    }

    override fun onDraw(canvas: Canvas) {
        val r = reading ?: return
        val cell = width / 8f
        glyphFill.textSize = cell * 0.82f
        glyphStroke.textSize = cell * 0.82f
        glyphStroke.strokeWidth = cell * 0.06f
        doubt.strokeWidth = cell * 0.08f
        for (row in 0 until 8) for (col in 0 until 8) {
            val sq = if (r.whiteBottom) (7 - row) * 8 + col else row * 8 + (7 - col)
            val l = col * cell
            val t = row * cell
            val isLight = (sq % 8 + sq / 8) % 2 == 1
            canvas.drawRect(l, t, l + cell, t + cell, if (isLight) light else dark)
            if (sq == from) canvas.drawRect(l, t, l + cell, t + cell, hlFrom)
            if (sq == to) canvas.drawRect(l, t, l + cell, t + cell, hlTo)
            if ((row * 8 + col) in r.uncertain) {
                val m = doubt.strokeWidth / 2
                canvas.drawRect(l + m, t + m, l + cell - m, t + cell - m, doubt)
            }
            val p = r.board[sq]
            if (p == '.') continue
            val glyph = GLYPHS[p.lowercaseChar()] + "︎"
            val white = p.isUpperCase()
            val y = t + cell * 0.80f
            glyphStroke.color = if (white) Color.rgb(30, 30, 30) else Color.rgb(235, 235, 235)
            glyphFill.color = if (white) Color.WHITE else Color.rgb(20, 20, 20)
            canvas.drawText(glyph, l + cell / 2, y, glyphStroke)
            canvas.drawText(glyph, l + cell / 2, y, glyphFill)
        }
    }

    private companion object {
        // Glifos "cheios" para as duas cores; a cor vem do preenchimento.
        val GLYPHS = mapOf('k' to "♚", 'q' to "♛", 'r' to "♜", 'b' to "♝", 'n' to "♞", 'p' to "♟")
    }
}
