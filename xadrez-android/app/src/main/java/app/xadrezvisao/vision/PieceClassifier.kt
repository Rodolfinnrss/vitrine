package app.xadrezvisao.vision

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Classes: vazio e as 12 peças (maiúsculas = brancas). */
const val PIECE_CLASSES = ".PNBRQKpnbrqk"

class Template(val piece: Char, val mask: FloatArray, val lum: FloatArray) {
    /** mesmas grandezas de [SquareFeatures], para alinhar pelo centróide. */
    val shape = SquareFeatures(mask, lum, 0f, 0f)
}

/** Um "estilo" de peças/tabuleiro aprendido (ex.: chess.com, lichess...). */
class TemplateSet(val id: Long, val created: Long, val templates: List<Template>)

class Recognition(
    /** 64 casas na ordem da tela (índice = linha*8+coluna, linha 0 = topo), '.' = vazia. */
    val pieces: CharArray,
    /** distância de cada casa para cada classe de [PIECE_CLASSES]. */
    val classDist: Array<DoubleArray>,
    val setId: Long,
    val meanDistance: Double,
    /** casas com reconhecimento duvidoso. */
    val uncertain: List<Int>,
) {
    /** distância média só nas casas com peça (mede se o estilo de peças é conhecido). */
    val pieceDistance: Double
        get() {
            val occ = (0 until 64).filter { pieces[it] != '.' }
            if (occ.isEmpty()) return 0.0
            return occ.sumOf { classDist[it][PIECE_CLASSES.indexOf(pieces[it])] } / occ.size
        }
}

object PieceClassifier {
    private const val MAX_SETS = 8

    /** Abaixo disso, uma nova calibração é considerada o mesmo estilo de um já salvo. */
    private const val SAME_STYLE_DISTANCE = 0.05
    private const val MAX_TEMPLATES_PER_SET = 192

    /**
     * Distância entre uma casa e um molde: diferença de silhueta (tipo de peça) +
     * diferença de brilho dentro da silhueta (cor da peça). O molde é deslocado para
     * alinhar os centróides, o que tolera pequenos erros na grade detectada.
     */
    fun distance(f: SquareFeatures, t: Template): Double {
        val n = SquareFeatures.FEAT
        var dx = 0
        var dy = 0
        if (f.mass > 20f && t.shape.mass > 20f) {
            dx = (t.shape.cx - f.cx).roundToInt().coerceIn(-3, 3)
            dy = (t.shape.cy - f.cy).roundToInt().coerceIn(-3, 3)
        }
        var diff = 0.0
        var uni = 0.0
        var lw = 0.0
        var ld = 0.0
        val fm = f.mask
        val tm = t.mask
        for (y in 0 until n) {
            val ty = y + dy
            for (x in 0 until n) {
                val i = y * n + x
                val tx = x + dx
                val j = if (ty in 0 until n && tx in 0 until n) ty * n + tx else -1
                val a = fm[i]
                val b = if (j >= 0) tm[j] else 0f
                diff += abs(a - b)
                uni += max(a, b)
                val w = min(a, b)
                if (w > 0f) {
                    lw += w
                    ld += w * abs(f.lum[i] - t.lum[j])
                }
            }
        }
        val shape = diff / (uni + 60.0)
        val lumTerm = if (lw > 8.0) ld / lw / 255.0 else 0.0
        // Brilho médio da peça inteira: separa brancas de pretas mesmo com pequenos desalinhamentos.
        val colorTerm = if (f.mass > 20f && t.shape.mass > 20f) abs(f.meanLum - t.shape.meanLum) / 255.0 else 0.0
        return shape + 0.9 * lumTerm + 0.6 * colorTerm
    }

    private fun classDistances(f: SquareFeatures, set: TemplateSet): DoubleArray {
        val d = DoubleArray(PIECE_CLASSES.length) { Double.MAX_VALUE }
        for (t in set.templates) {
            val ci = PIECE_CLASSES.indexOf(t.piece)
            val v = distance(f, t)
            if (v < d[ci]) d[ci] = v
        }
        return d
    }

    /** Reconhece as 64 casas usando o estilo aprendido que melhor explica a imagem. */
    fun classify(feats: Array<SquareFeatures>, sets: List<TemplateSet>): Recognition? {
        var best: Recognition? = null
        for (set in sets) {
            val dist = Array(64) { classDistances(feats[it], set) }
            val pieces = CharArray(64)
            var total = 0.0
            for (k in 0 until 64) {
                val ci = argmin(dist[k], null)
                pieces[k] = PIECE_CLASSES[ci]
                total += dist[k][ci]
            }
            val mean = total / 64
            if (best == null || mean < best.meanDistance) {
                best = Recognition(pieces, dist, set.id, mean, emptyList())
            }
        }
        best ?: return null
        enforceConstraints(best.pieces, best.classDist)
        val uncertain = (0 until 64).filter { k ->
            val d = best.classDist[k]
            val ci = PIECE_CLASSES.indexOf(best.pieces[k])
            val second = d.indices.filter { it != ci }.minOf { d[it] }
            d[ci] > 0.32 || second - d[ci] < 0.03
        }
        return Recognition(best.pieces, best.classDist, best.setId, best.meanDistance, uncertain)
    }

    private fun argmin(d: DoubleArray, exclude: String?): Int {
        var bi = -1
        for (i in d.indices) {
            if (exclude != null && PIECE_CLASSES[i] in exclude) continue
            if (bi < 0 || d[i] < d[bi]) bi = i
        }
        return bi
    }

    /**
     * Corrige impossibilidades usando a 2a melhor opção: peões na 1a/8a fileira
     * (linhas do topo/base da tela em qualquer orientação) e exatamente um rei de cada cor.
     */
    internal fun enforceConstraints(p: CharArray, dist: Array<DoubleArray>) {
        for (k in 0 until 64) {
            val r = k / 8
            if ((r == 0 || r == 7) && (p[k] == 'P' || p[k] == 'p')) p[k] = PIECE_CLASSES[argmin(dist[k], "Pp")]
        }
        for (king in charArrayOf('K', 'k')) {
            val ki = PIECE_CLASSES.indexOf(king)
            val kings = (0 until 64).filter { p[it] == king }
            if (kings.size > 1) {
                val keep = kings.minBy { dist[it][ki] }
                for (k in kings) if (k != keep) {
                    val r = k / 8
                    p[k] = PIECE_CLASSES[argmin(dist[k], if (r == 0 || r == 7) "KkPp" else "Kk")]
                }
            } else if (kings.isEmpty()) {
                val other = if (king == 'K') 'k' else 'K'
                val cand = (0 until 64).filter { p[it] != other }
                    .minByOrNull { dist[it][ki] - dist[it][PIECE_CLASSES.indexOf(p[it])] }
                if (cand != null && dist[cand][ki] < 0.6) p[cand] = king
            }
        }
    }

    // ---------------------------------------------------------------- calibração automática

    /** Tabuleiro na posição inicial? (2 fileiras cheias em cima, 2 embaixo, meio vazio) */
    fun looksLikeStartPosition(f: Array<SquareFeatures>): Boolean {
        var minOcc = 1f
        var maxEmpty = 0f
        for (k in 0 until 64) {
            val r = k / 8
            if (r <= 1 || r >= 6) minOcc = min(minOcc, f[k].fg) else maxEmpty = max(maxEmpty, f[k].fg)
        }
        return minOcc > 0.08f && maxEmpty < 0.07f && minOcc > 2.5f * maxEmpty
    }

    /** Na posição inicial, as brancas estão embaixo? (peças de baixo mais claras) */
    fun startWhiteAtBottom(f: Array<SquareFeatures>): Boolean {
        val top = (0 until 16).map { f[it].fgLum }.sorted()
        val bottom = (48 until 64).map { f[it].fgLum }.sorted()
        return bottom[8] > top[8]
    }

    /** Rótulos das 64 casas da posição inicial vistas na tela. */
    fun startLabels(whiteBottom: Boolean): CharArray {
        val back = "RNBQKBNR"
        return CharArray(64) { k ->
            val r = k / 8
            val c = k % 8
            val file = if (whiteBottom) c else 7 - c
            val topWhite = !whiteBottom
            when (r) {
                0 -> if (topWhite) back[file] else back[file].lowercaseChar()
                1 -> if (topWhite) 'P' else 'p'
                6 -> if (topWhite) 'p' else 'P'
                7 -> if (topWhite) back[file].lowercaseChar() else back[file]
                else -> '.'
            }
        }
    }

    fun buildStartSet(f: Array<SquareFeatures>, whiteBottom: Boolean, now: Long): TemplateSet {
        val labels = startLabels(whiteBottom)
        val ts = (0 until 64).map { Template(labels[it], f[it].mask.copyOf(), f[it].lum.copyOf()) }
        return TemplateSet(now, now, ts)
    }

    /**
     * Junta um novo estilo aprendido aos existentes. Se algum estilo salvo já reconhece
     * esta posição inicial quase perfeitamente, é o mesmo tema: os moldes novos são somados
     * aos antigos (até [MAX_TEMPLATES_PER_SET]); senão vira um estilo novo.
     */
    fun mergeSet(existing: List<TemplateSet>, f: Array<SquareFeatures>, newSet: TemplateSet, whiteBottom: Boolean): List<TemplateSet> {
        val labels = startLabels(whiteBottom)
        val same = existing.firstOrNull { set ->
            val rec = classify(f, listOf(set)) ?: return@firstOrNull false
            rec.pieces.contentEquals(labels) && rec.meanDistance < SAME_STYLE_DISTANCE
        }
        val out = existing.filter { it !== same }.toMutableList()
        val merged = if (same == null) newSet else
            TemplateSet(same.id, newSet.created, (newSet.templates + same.templates).take(MAX_TEMPLATES_PER_SET))
        out.add(0, merged)
        while (out.size > MAX_SETS) out.removeAt(out.size - 1)
        return out
    }

    // ---------------------------------------------------------------- persistência

    private const val MAGIC = 0x58565431 // "XVT1"

    fun save(file: File, sets: List<TemplateSet>) {
        val tmp = File(file.path + ".tmp")
        DataOutputStream(tmp.outputStream().buffered()).use { out ->
            out.writeInt(MAGIC)
            out.writeInt(sets.size)
            for (s in sets) {
                out.writeLong(s.id)
                out.writeLong(s.created)
                out.writeInt(s.templates.size)
                for (t in s.templates) {
                    out.writeChar(t.piece.code)
                    val b = ByteArray(SquareFeatures.CELLS * 2)
                    for (i in 0 until SquareFeatures.CELLS) {
                        b[i] = (t.mask[i] * 255f).roundToInt().coerceIn(0, 255).toByte()
                        b[SquareFeatures.CELLS + i] = t.lum[i].roundToInt().coerceIn(0, 255).toByte()
                    }
                    out.write(b)
                }
            }
        }
        if (!tmp.renameTo(file)) {
            file.delete()
            tmp.renameTo(file)
        }
    }

    fun load(file: File): List<TemplateSet> {
        if (!file.exists()) return emptyList()
        return try {
            DataInputStream(file.inputStream().buffered()).use { inp ->
                if (inp.readInt() != MAGIC) return emptyList()
                val n = inp.readInt()
                List(n) {
                    val id = inp.readLong()
                    val created = inp.readLong()
                    val nt = inp.readInt()
                    val ts = List(nt) {
                        val piece = inp.readChar()
                        val b = ByteArray(SquareFeatures.CELLS * 2)
                        inp.readFully(b)
                        val m = FloatArray(SquareFeatures.CELLS) { i -> (b[i].toInt() and 0xFF) / 255f }
                        val l = FloatArray(SquareFeatures.CELLS) { i -> (b[SquareFeatures.CELLS + i].toInt() and 0xFF).toFloat() }
                        Template(piece, m, l)
                    }
                    TemplateSet(id, created, ts)
                }
            }
        } catch (e: Exception) {
            emptyList()
        }
    }
}
