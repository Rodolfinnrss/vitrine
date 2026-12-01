package app.xadrezvisao.vision

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** Onde o tabuleiro está na imagem (pixels da imagem original). Linha 0 = topo da tela. */
data class BoardLocation(
    val left: Double,
    val top: Double,
    val cellW: Double,
    val cellH: Double,
    /** Fração (0..1) das 64 casas cuja cor bate com o padrão quadriculado. */
    val confidence: Double,
    val lightColor: Int,
    val darkColor: Int,
) {
    val right get() = left + 8 * cellW
    val bottom get() = top + 8 * cellH
    fun cellLeft(col: Int) = left + col * cellW
    fun cellTop(row: Int) = top + row * cellH
}

/**
 * Encontra SÓ o tabuleiro numa captura de tela, ignorando o resto da interface.
 *
 * Ideia: nas linhas da grade de um tabuleiro a borda entre casas troca de sinal
 * a cada casa (clara→escura, escura→clara...). Somando separadamente as bordas
 * positivas e negativas por coluna (e por linha) e multiplicando, só as linhas da
 * grade ficam fortes; textos, botões e listas de lances quase não pontuam.
 * Procuramos 7 linhas igualmente espaçadas (as internas) em cada eixo e depois
 * confirmamos o candidato verificando o padrão de cores das 64 casas.
 */
object BoardDetector {
    /** O tabuleiro precisa ocupar pelo menos esta fração da menor dimensão da tela. */
    private const val MIN_BOARD_FRACTION = 0.28
    private const val MIN_CONFIDENCE = 0.70
    private const val EDGE_THRESHOLD = 6
    private const val WORK_SIZE = 540

    private class Seq(val start: Double, val step: Double, val score: Double)

    private class Luma(val w: Int, val h: Int, val v: IntArray)

    fun detect(img: RgbImage): BoardLocation? {
        val sc = max(1, min(img.width, img.height) / WORK_SIZE)
        val l = downscaleLuma(img, sc)
        val minDim = min(l.w, l.h)
        val minStep = minDim * MIN_BOARD_FRACTION / 8.0
        val maxStep = minDim / 8.0 * 1.02

        val xs = findSequences(columnProfile(l, 0, l.h), minStep, maxStep, 4)
        val ys = findSequences(rowProfile(l, 0, l.w), minStep, maxStep, 4)

        var best: BoardLocation? = null
        var bestScore = 0.0
        for (sx in xs) for (sy in ys) {
            if (abs(sx.step - sy.step) > 0.12 * max(sx.step, sy.step)) continue
            // Refina cada eixo usando só a faixa onde o outro eixo diz que está o tabuleiro.
            val rx = refine(columnProfile(l, clampI(sy.start - 1.3 * sy.step, l.h), clampI(sy.start + 7.3 * sy.step, l.h)), sx)
            val ry = refine(rowProfile(l, clampI(rx.start - 1.3 * rx.step, l.w), clampI(rx.start + 7.3 * rx.step, l.w)), sy)
            if (abs(rx.step - ry.step) > 0.08 * max(rx.step, ry.step)) continue
            val cw = rx.step * sc
            val ch = ry.step * sc
            // As 7 linhas achadas normalmente são as internas; mas se a borda externa também
            // alterna de sinal, a sequência pode estar deslocada uma casa: testamos as 3 opções.
            for (dx in -1..1) for (dy in -1..1) {
                val left = (rx.start + 0.5 - rx.step) * sc + dx * cw
                val top = (ry.start + 0.5 - ry.step) * sc + dy * ch
                val v = verify(img, left, top, cw, ch) ?: continue
                val score = v.confidence + (if (dx == 0 && dy == 0) 0.004 else 0.0)
                if (score > bestScore) {
                    bestScore = score
                    best = v
                }
            }
        }
        val found = best?.takeIf { it.confidence >= MIN_CONFIDENCE } ?: return null
        return refineFullRes(img, found)
    }

    // ---------------------------------------------------------------- refinamento subpixel

    /**
     * Reajusta a grade na resolução cheia: localiza cada uma das 7 linhas internas com
     * precisão subpixel e ajusta início + tamanho da casa por mínimos quadrados.
     */
    private fun refineFullRes(img: RgbImage, b: BoardLocation): BoardLocation {
        val y0 = b.top.toInt().coerceIn(0, img.height)
        val y1 = b.bottom.toInt().coerceIn(0, img.height)
        val x0 = b.left.toInt().coerceIn(0, img.width)
        val x1 = b.right.toInt().coerceIn(0, img.width)
        val xs = fitAxis(b.left, b.cellW, img.width) { lo, hi -> fullColumnProfile(img, lo, hi, y0, y1) }
        val ys = fitAxis(b.top, b.cellH, img.height) { lo, hi -> fullRowProfile(img, lo, hi, x0, x1) }
        val left = xs?.first ?: b.left
        val cw = xs?.second ?: b.cellW
        val top = ys?.first ?: b.top
        val ch = ys?.second ?: b.cellH
        if (abs(cw - b.cellW) > 0.03 * b.cellW || abs(ch - b.cellH) > 0.03 * b.cellH) return b
        return verify(img, left, top, cw, ch)?.takeIf { it.confidence >= b.confidence - 0.02 } ?: b
    }

    /** Retorna (início, passo) ajustados, ou null se não houver linhas suficientes. */
    private fun fitAxis(start: Double, step: Double, n: Int, profile: (Int, Int) -> DoubleArray): Pair<Double, Double>? {
        val ks = ArrayList<Int>()
        val pos = ArrayList<Double>()
        val strengths = ArrayList<Double>()
        val half = max(2, (step * 0.15).toInt())
        for (k in 1..7) {
            val c = (start + k * step).roundToInt()
            val lo = (c - half).coerceIn(1, n - 1)
            val hi = (c + half).coerceIn(1, n - 1)
            if (hi - lo < 3) continue
            val p = profile(lo, hi)
            var bi = 0
            for (i in p.indices) if (p[i] > p[bi]) bi = i
            if (p[bi] <= 0.0) continue
            var sw = 0.0
            var sx = 0.0
            for (i in max(0, bi - 2)..min(p.size - 1, bi + 2)) {
                sw += p[i]
                sx += p[i] * (lo + i)
            }
            ks.add(k)
            pos.add(sx / sw + 0.5) // a diferença central marca a borda meio pixel antes
            strengths.add(p[bi])
        }
        if (ks.size < 4) return null
        val med = strengths.sorted()[strengths.size / 2]
        val keep = ks.indices.filter { strengths[it] >= 0.3 * med }
        if (keep.size < 4) return null
        // mínimos quadrados: pos = a + k * d
        val nK = keep.size.toDouble()
        val sk = keep.sumOf { ks[it].toDouble() }
        val sp = keep.sumOf { pos[it] }
        val skk = keep.sumOf { ks[it].toDouble() * ks[it] }
        val skp = keep.sumOf { ks[it] * pos[it] }
        val d = (nK * skp - sk * sp) / (nK * skk - sk * sk)
        val a = (sp - d * sk) / nK
        return a to d
    }

    /** Perfil de linha vertical alternada nas colunas [lo, hi) usando as linhas y0 until y1 (resolução cheia). */
    private fun fullColumnProfile(img: RgbImage, lo: Int, hi: Int, y0: Int, y1: Int): DoubleArray {
        val pos = DoubleArray(hi - lo)
        val neg = DoubleArray(hi - lo)
        val w = img.width
        for (y in y0 until y1) {
            val row = y * w
            for (x in lo until hi) {
                if (x < 1 || x >= w - 1) continue
                val g = luma(img.pixels[row + x + 1]) - luma(img.pixels[row + x - 1])
                if (g > EDGE_THRESHOLD) pos[x - lo] += g.toDouble() else if (g < -EDGE_THRESHOLD) neg[x - lo] -= g.toDouble()
            }
        }
        return DoubleArray(hi - lo) { sqrt(pos[it] * neg[it]) }
    }

    private fun fullRowProfile(img: RgbImage, lo: Int, hi: Int, x0: Int, x1: Int): DoubleArray {
        val pos = DoubleArray(hi - lo)
        val neg = DoubleArray(hi - lo)
        val w = img.width
        for (y in lo until hi) {
            if (y < 1 || y >= img.height - 1) continue
            val up = (y - 1) * w
            val down = (y + 1) * w
            for (x in x0 until x1) {
                val g = luma(img.pixels[down + x]) - luma(img.pixels[up + x])
                if (g > EDGE_THRESHOLD) pos[y - lo] += g.toDouble() else if (g < -EDGE_THRESHOLD) neg[y - lo] -= g.toDouble()
            }
        }
        return DoubleArray(hi - lo) { sqrt(pos[it] * neg[it]) }
    }

    // ---------------------------------------------------------------- perfis de borda

    private fun downscaleLuma(img: RgbImage, sc: Int): Luma {
        val w = img.width / sc
        val h = img.height / sc
        val out = IntArray(w * h)
        val n = sc * sc
        for (y in 0 until h) for (x in 0 until w) {
            var s = 0
            for (yy in 0 until sc) {
                val row = (y * sc + yy) * img.width + x * sc
                for (xx in 0 until sc) s += luma(img.pixels[row + xx])
            }
            out[y * w + x] = s / n
        }
        return Luma(w, h, out)
    }

    /** Força de "linha vertical alternada" para cada x, usando as linhas y0 until y1. */
    private fun columnProfile(l: Luma, y0: Int, y1: Int): DoubleArray {
        val pos = DoubleArray(l.w)
        val neg = DoubleArray(l.w)
        for (y in y0 until y1) {
            val row = y * l.w
            for (x in 1 until l.w - 1) {
                val g = l.v[row + x + 1] - l.v[row + x - 1]
                if (g > EDGE_THRESHOLD) pos[x] += g.toDouble() else if (g < -EDGE_THRESHOLD) neg[x] -= g.toDouble()
            }
        }
        return DoubleArray(l.w) { sqrt(pos[it] * neg[it]) }
    }

    /** Força de "linha horizontal alternada" para cada y, usando as colunas x0 until x1. */
    private fun rowProfile(l: Luma, x0: Int, x1: Int): DoubleArray {
        val pos = DoubleArray(l.h)
        val neg = DoubleArray(l.h)
        for (y in 1 until l.h - 1) {
            val up = (y - 1) * l.w
            val down = (y + 1) * l.w
            var p = 0.0
            var n = 0.0
            for (x in x0 until x1) {
                val g = l.v[down + x] - l.v[up + x]
                if (g > EDGE_THRESHOLD) p += g else if (g < -EDGE_THRESHOLD) n -= g
            }
            pos[y] = p
            neg[y] = n
        }
        return DoubleArray(l.h) { sqrt(pos[it] * neg[it]) }
    }

    private fun dilate(p: DoubleArray) = DoubleArray(p.size) { i ->
        max(p[i], max(if (i > 0) p[i - 1] else 0.0, if (i < p.size - 1) p[i + 1] else 0.0))
    }

    private fun seqScore(d: DoubleArray, s: Double, step: Double): Double {
        var sum = 0.0
        for (k in 0..6) {
            val i = (s + k * step).roundToInt()
            if (i < 0 || i >= d.size) return -1.0
            sum += d[i]
        }
        return sum
    }

    /** As melhores sequências de 7 picos igualmente espaçados (uma por "família"). */
    private fun findSequences(profile: DoubleArray, minStep: Double, maxStep: Double, keep: Int): List<Seq> {
        val d = dilate(profile)
        val starts = ArrayList<Int>()
        val steps = ArrayList<Double>()
        val scores = ArrayList<Double>()
        var step = minStep
        while (step <= maxStep) {
            val maxS = (d.size - 1 - 6 * step).toInt()
            // Guarda só o melhor início local de cada janela de meia casa, para não explodir a lista.
            var s = 0
            val win = max(1, (step / 2).toInt())
            while (s <= maxS) {
                var bs = -1
                var bv = 0.0
                val end = min(maxS, s + win - 1)
                for (t in s..end) {
                    val v = seqScore(d, t.toDouble(), step)
                    if (v > bv) {
                        bv = v
                        bs = t
                    }
                }
                if (bs >= 0) {
                    starts.add(bs); steps.add(step); scores.add(bv)
                }
                s = end + 1
            }
            step += 0.25
        }
        val order = scores.indices.sortedByDescending { scores[it] }
        val out = ArrayList<Seq>()
        for (i in order) {
            val c = Seq(starts[i].toDouble(), steps[i], scores[i])
            val dup = out.any { o ->
                abs(o.step - c.step) < 0.07 * o.step && abs(o.start - c.start) < 1.5 * o.step
            }
            if (!dup) out.add(c)
            if (out.size >= keep) break
        }
        return out
    }

    private fun refine(profile: DoubleArray, approx: Seq): Seq {
        val d = dilate(profile)
        var best = Seq(approx.start, approx.step, seqScore(d, approx.start, approx.step))
        var step = approx.step * 0.96
        while (step <= approx.step * 1.04) {
            val s0 = (approx.start - 0.6 * approx.step).toInt()
            val s1 = (approx.start + 0.6 * approx.step).toInt()
            for (s in s0..s1) {
                val v = seqScore(d, s.toDouble(), step)
                if (v > best.score) best = Seq(s.toDouble(), step, v)
            }
            step += 0.125
        }
        return best
    }

    private fun clampI(v: Double, n: Int) = v.roundToInt().coerceIn(0, n)

    // ---------------------------------------------------------------- verificação por cores

    /** Confere o padrão de cores das 64 casas. Usa amostras perto dos cantos (raramente cobertos por peças). */
    internal fun verify(img: RgbImage, left: Double, top: Double, cw: Double, ch: Double): BoardLocation? {
        val tolX = 0.04 * cw
        val tolY = 0.04 * ch
        if (left < -tolX || top < -tolY || left + 8 * cw > img.width + tolX || top + 8 * ch > img.height + tolY) return null
        val radius = max(1, (0.03 * min(cw, ch)).toInt())
        val colors = IntArray(64)
        val corners = IntArray(4)
        for (r in 0 until 8) for (c in 0 until 8) {
            val x0 = left + c * cw
            val y0 = top + r * ch
            var i = 0
            for (fy in CORNER) for (fx in CORNER) corners[i++] = patchMean(img, x0 + fx * cw, y0 + fy * ch, radius)
            colors[r * 8 + c] = medoid(corners)
        }
        val g0 = IntArray(32)
        val g1 = IntArray(32)
        var i0 = 0
        var i1 = 0
        for (k in 0 until 64) if ((k / 8 + k % 8) % 2 == 0) g0[i0++] = colors[k] else g1[i1++] = colors[k]
        val m0 = medoid(g0)
        val m1 = medoid(g1)
        val sep = colorDist(m0, m1)
        if (sep < 20) return null
        val tol = max(16.0, 0.35 * sep)
        var matches = 0
        for (k in 0 until 64) {
            val even = (k / 8 + k % 8) % 2 == 0
            val own = if (even) m0 else m1
            val other = if (even) m1 else m0
            val d = colorDist(colors[k], own)
            if (d < tol && d < colorDist(colors[k], other)) matches++
        }
        val light = if (luma(m0) >= luma(m1)) m0 else m1
        val dark = if (light == m0) m1 else m0
        return BoardLocation(left, top, cw, ch, matches / 64.0, light, dark)
    }

    private val CORNER = doubleArrayOf(0.09, 0.91)

    private fun patchMean(img: RgbImage, cx: Double, cy: Double, r: Int): Int {
        val x = cx.toInt().coerceIn(0, img.width - 1)
        val y = cy.toInt().coerceIn(0, img.height - 1)
        var sr = 0
        var sg = 0
        var sb = 0
        var n = 0
        for (yy in max(0, y - r)..min(img.height - 1, y + r)) {
            val row = yy * img.width
            for (xx in max(0, x - r)..min(img.width - 1, x + r)) {
                val p = img.pixels[row + xx]
                sr += red(p); sg += green(p); sb += blue(p); n++
            }
        }
        return rgb(sr / n, sg / n, sb / n)
    }
}
