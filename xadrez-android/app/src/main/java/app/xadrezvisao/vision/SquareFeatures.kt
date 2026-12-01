package app.xadrezvisao.vision

import kotlin.math.max
import kotlin.math.min

/**
 * Descrição de uma casa independente da cor da casa: a silhueta da peça (máscara)
 * e o brilho dentro da silhueta, numa grade de [FEAT]x[FEAT].
 */
class SquareFeatures(
    /** 0..1 = fração do bloco coberta pela peça. */
    val mask: FloatArray,
    /** brilho médio (0..255) da parte coberta pela peça em cada bloco. */
    val lum: FloatArray,
    /** fração da casa coberta pela peça. */
    val fg: Float,
    /** brilho médio da peça. */
    val fgLum: Float,
) {
    /** soma da máscara e centróide (em células) — usados para alinhar peça e molde. */
    val mass: Float
    val cx: Float
    val cy: Float

    /** brilho médio da silhueta (separa peças brancas de pretas). */
    val meanLum: Float

    init {
        var m = 0f
        var sx = 0f
        var sy = 0f
        var sl = 0f
        for (i in 0 until CELLS) {
            val v = mask[i]
            m += v
            sx += v * (i % FEAT)
            sy += v * (i / FEAT)
            sl += v * lum[i]
        }
        mass = m
        cx = if (m > 0f) sx / m else FEAT / 2f
        cy = if (m > 0f) sy / m else FEAT / 2f
        meanLum = if (m > 0f) sl / m else 0f
    }

    companion object {
        const val FEAT = 32
        const val CELLS = FEAT * FEAT
    }
}

object SquareExtractor {
    private const val WORK = 64
    private const val RING = 3

    /**
     * Extrai as 64 casas, na ordem da tela: índice = linha * 8 + coluna (linha 0 = topo).
     * Antes, monta um "modelo de casa vazia" para as casas claras e outro para as escuras
     * (mediana, pixel a pixel, das casas mais claramente vazias). Isso aprende molduras em
     * relevo, texturas e degradês do tema, que enganariam um fundo de cor única.
     */
    fun extractAll(img: RgbImage, loc: BoardLocation): Array<SquareFeatures> {
        val squares = Array(64) { k ->
            val r = k / 8
            val c = k % 8
            cropSquare(img, loc.cellLeft(c), loc.cellTop(r), loc.cellW, loc.cellH)
        }
        val models = Array(2) { parity -> emptyModel(squares, parity) }
        return Array(64) { k -> features(squares[k], models[(k / 8 + k % 8) % 2]) }
    }

    fun extract(img: RgbImage, x0: Double, y0: Double, w: Double, h: Double): SquareFeatures =
        features(cropSquare(img, x0, y0, w, h), null)

    private fun cropSquare(img: RgbImage, x0: Double, y0: Double, w: Double, h: Double): IntArray {
        val m = 0.03
        return resample(img, x0 + m * w, y0 + m * h, w * (1 - 2 * m), h * (1 - 2 * m))
    }

    private val ringIdx: IntArray by lazy {
        val l = ArrayList<Int>(WORK * RING * 4)
        for (y in 0 until WORK) for (x in 0 until WORK) {
            if (x < RING || y < RING || x >= WORK - RING || y >= WORK - RING) l.add(y * WORK + x)
        }
        l.toIntArray()
    }

    /** "Agitação" no miolo da casa: baixa em casas vazias, alta onde há peça. */
    private fun centralEnergy(px: IntArray): Int {
        var e = 0
        for (y in 16 until 48) for (x in 16 until 48) {
            val i = y * WORK + x
            e += kotlin.math.abs(luma(px[i + 1]) - luma(px[i - 1])) + kotlin.math.abs(luma(px[i + WORK]) - luma(px[i - WORK]))
        }
        return e
    }

    /** Casa vazia "típica" das casas de uma cor (paridade), ou null se não houver casas suficientes. */
    private fun emptyModel(squares: Array<IntArray>, parity: Int): IntArray? {
        val idx = (0 until 64).filter { (it / 8 + it % 8) % 2 == parity }
        val chosen = idx.sortedBy { centralEnergy(squares[it]) }.take(6).map { squares[it] }
        if (chosen.size < 3) return null
        val n = chosen.size
        val r = IntArray(n)
        val g = IntArray(n)
        val b = IntArray(n)
        return IntArray(WORK * WORK) { i ->
            for (j in 0 until n) {
                val p = chosen[j][i]
                r[j] = red(p); g[j] = green(p); b[j] = blue(p)
            }
            r.sort(); g.sort(); b.sort()
            rgb(r[n / 2], g[n / 2], b[n / 2])
        }
    }

    private fun features(px: IntArray, model: IntArray?): SquareFeatures {
        val dist: FloatArray
        if (model == null) {
            // Sem modelo: fundo = mediana do anel externo.
            val bg = medianColor(px, ringIdx.asList())
            dist = FloatArray(WORK * WORK) { colorDist(px[it], bg).toFloat() }
        } else {
            // Com modelo: compara com a casa vazia típica, descontando um desvio de cor uniforme
            // medido no anel (casas destacadas pelo último lance, xeque etc.).
            val dr = IntArray(ringIdx.size)
            val dg = IntArray(ringIdx.size)
            val db = IntArray(ringIdx.size)
            for ((j, i) in ringIdx.withIndex()) {
                dr[j] = red(px[i]) - red(model[i])
                dg[j] = green(px[i]) - green(model[i])
                db[j] = blue(px[i]) - blue(model[i])
            }
            dr.sort(); dg.sort(); db.sort()
            val or = dr[dr.size / 2]
            val og = dg[dg.size / 2]
            val ob = db[db.size / 2]
            dist = FloatArray(WORK * WORK) { i ->
                val p = px[i]
                val m = model[i]
                val a = (red(p) - or - red(m)).toFloat()
                val bb = (green(p) - og - green(m)).toFloat()
                val c = (blue(p) - ob - blue(m)).toFloat()
                kotlin.math.sqrt(a * a + bb * bb + c * c)
            }
        }
        val ringD = FloatArray(ringIdx.size) { dist[ringIdx[it]] }
        ringD.sort()
        val mad = ringD[ringD.size / 2]
        val thr = (20f + 3f * mad).coerceIn(22f, 70f)

        // Inunda o fundo a partir das bordas: tudo que não for alcançado é peça.
        // Assim o interior de uma peça branca numa casa clara (cercado pelo contorno) conta como peça.
        val bgMask = BooleanArray(WORK * WORK)
        val queue = IntArray(WORK * WORK)
        var qh = 0
        var qt = 0
        for (i in ringIdx) {
            val x = i % WORK
            val y = i / WORK
            val onEdge = x == 0 || y == 0 || x == WORK - 1 || y == WORK - 1
            if (onEdge && dist[i] < thr && !bgMask[i]) {
                bgMask[i] = true
                queue[qt++] = i
            }
        }
        while (qh < qt) {
            val i = queue[qh++]
            val x = i % WORK
            val y = i / WORK
            if (x > 0) qt = visit(i - 1, dist, thr, bgMask, queue, qt)
            if (x < WORK - 1) qt = visit(i + 1, dist, thr, bgMask, queue, qt)
            if (y > 0) qt = visit(i - WORK, dist, thr, bgMask, queue, qt)
            if (y < WORK - 1) qt = visit(i + WORK, dist, thr, bgMask, queue, qt)
        }

        removeSmallComponents(bgMask)

        val f = SquareFeatures.FEAT
        val mask = FloatArray(f * f)
        val cnt = IntArray(f * f)
        val lsum = IntArray(f * f)
        var fgCount = 0
        var fgLumSum = 0.0
        val s = WORK / f
        for (by in 0 until f) for (bx in 0 until f) {
            var n = 0
            var ls = 0
            for (yy in 0 until s) for (xx in 0 until s) {
                val i = (by * s + yy) * WORK + bx * s + xx
                if (!bgMask[i]) {
                    n++
                    ls += luma(px[i])
                }
            }
            mask[by * f + bx] = n / (s * s).toFloat()
            cnt[by * f + bx] = n
            lsum[by * f + bx] = ls
            fgCount += n
            fgLumSum += ls
        }
        // Brilho suavizado (vizinhança 3x3): tolera pequenos desalinhamentos dos detalhes internos.
        val lum = FloatArray(f * f)
        for (by in 0 until f) for (bx in 0 until f) {
            if (cnt[by * f + bx] == 0) continue
            var n = 0
            var ls = 0
            for (yy in max(0, by - 1)..min(f - 1, by + 1)) for (xx in max(0, bx - 1)..min(f - 1, bx + 1)) {
                n += cnt[yy * f + xx]
                ls += lsum[yy * f + xx]
            }
            lum[by * f + bx] = ls / n.toFloat()
        }
        return SquareFeatures(
            mask, lum,
            fgCount / (WORK * WORK).toFloat(),
            if (fgCount > 0) (fgLumSum / fgCount).toFloat() else 0f,
        )
    }

    /**
     * Remove manchas pequenas e soltas (letras/números das coordenadas nos cantos, sujeira),
     * mantendo a peça: componentes com menos de 25% da área do maior são descartados.
     */
    private fun removeSmallComponents(bg: BooleanArray) {
        val n = WORK * WORK
        val label = IntArray(n) { -1 }
        val sizes = ArrayList<Int>()
        val stack = IntArray(n)
        for (start in 0 until n) {
            if (bg[start] || label[start] >= 0) continue
            val id = sizes.size
            var sp = 0
            var size = 0
            stack[sp++] = start
            label[start] = id
            while (sp > 0) {
                val i = stack[--sp]
                size++
                val x = i % WORK
                val y = i / WORK
                if (x > 0 && !bg[i - 1] && label[i - 1] < 0) { label[i - 1] = id; stack[sp++] = i - 1 }
                if (x < WORK - 1 && !bg[i + 1] && label[i + 1] < 0) { label[i + 1] = id; stack[sp++] = i + 1 }
                if (y > 0 && !bg[i - WORK] && label[i - WORK] < 0) { label[i - WORK] = id; stack[sp++] = i - WORK }
                if (y < WORK - 1 && !bg[i + WORK] && label[i + WORK] < 0) { label[i + WORK] = id; stack[sp++] = i + WORK }
            }
            sizes.add(size)
        }
        if (sizes.size <= 1) return
        val biggest = sizes.max()
        for (i in 0 until n) {
            val l = label[i]
            if (l >= 0 && sizes[l] < biggest / 4) bg[i] = true
        }
    }

    private fun visit(j: Int, dist: FloatArray, thr: Float, bg: BooleanArray, q: IntArray, qt: Int): Int {
        if (bg[j] || dist[j] >= thr) return qt
        bg[j] = true
        q[qt] = j
        return qt + 1
    }

    /** Reamostra a região para WORK x WORK por média de área. */
    private fun resample(img: RgbImage, x0: Double, y0: Double, w: Double, h: Double): IntArray {
        val out = IntArray(WORK * WORK)
        for (ty in 0 until WORK) {
            val sy0 = (y0 + ty * h / WORK).toInt().coerceIn(0, img.height - 1)
            val sy1 = max(sy0 + 1, (y0 + (ty + 1) * h / WORK).toInt()).coerceAtMost(img.height)
            for (tx in 0 until WORK) {
                val sx0 = (x0 + tx * w / WORK).toInt().coerceIn(0, img.width - 1)
                val sx1 = max(sx0 + 1, (x0 + (tx + 1) * w / WORK).toInt()).coerceAtMost(img.width)
                var r = 0
                var g = 0
                var b = 0
                var n = 0
                for (y in sy0 until sy1) {
                    val row = y * img.width
                    for (x in sx0 until sx1) {
                        val p = img.pixels[row + x]
                        r += red(p); g += green(p); b += blue(p); n++
                    }
                }
                out[ty * WORK + tx] = if (n == 0) 0 else rgb(r / n, g / n, b / n)
            }
        }
        return out
    }

    private fun medianColor(px: IntArray, idx: List<Int>): Int {
        val hr = IntArray(256)
        val hg = IntArray(256)
        val hb = IntArray(256)
        for (i in idx) {
            val p = px[i]
            hr[red(p)]++; hg[green(p)]++; hb[blue(p)]++
        }
        val half = idx.size / 2
        return rgb(hMedian(hr, half), hMedian(hg, half), hMedian(hb, half))
    }

    private fun hMedian(h: IntArray, half: Int): Int {
        var acc = 0
        for (v in 0 until 256) {
            acc += h[v]
            if (acc > half) return v
        }
        return 255
    }

    internal fun clamp01(v: Float) = min(1f, max(0f, v))
}
