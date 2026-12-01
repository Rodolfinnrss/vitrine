package app.xadrezvisao.vision

import kotlin.math.sqrt

/**
 * Imagem ARGB simples (um Int por pixel), sem dependência do Android,
 * para que toda a visão computacional possa ser testada na JVM.
 */
class RgbImage(val width: Int, val height: Int, val pixels: IntArray) {
    init {
        require(width > 0 && height > 0 && pixels.size >= width * height) { "imagem inválida" }
    }

    fun argb(x: Int, y: Int): Int = pixels[y * width + x]

    fun crop(x: Int, y: Int, w: Int, h: Int): RgbImage {
        val out = IntArray(w * h)
        for (r in 0 until h) System.arraycopy(pixels, (y + r) * width + x, out, r * w, w)
        return RgbImage(w, h, out)
    }
}

internal fun red(c: Int) = (c shr 16) and 0xFF
internal fun green(c: Int) = (c shr 8) and 0xFF
internal fun blue(c: Int) = c and 0xFF
internal fun luma(c: Int) = (red(c) * 299 + green(c) * 587 + blue(c) * 114) / 1000
internal fun rgb(r: Int, g: Int, b: Int) = (0xFF shl 24) or (r shl 16) or (g shl 8) or b

internal fun colorDist(a: Int, b: Int): Double {
    val dr = (red(a) - red(b)).toDouble()
    val dg = (green(a) - green(b)).toDouble()
    val db = (blue(a) - blue(b)).toDouble()
    return sqrt(dr * dr + dg * dg + db * db)
}

/** Cor "central" de um conjunto: a que tem a menor soma de distâncias às demais (robusta a outliers). */
internal fun medoid(colors: IntArray): Int {
    var best = colors[0]
    var bestSum = Double.MAX_VALUE
    for (a in colors) {
        var s = 0.0
        for (b in colors) s += colorDist(a, b)
        if (s < bestSum) {
            bestSum = s
            best = a
        }
    }
    return best
}
