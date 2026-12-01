package app.xadrezvisao.vision

import java.io.File

enum class Orientation { AUTO, WHITE_BOTTOM, BLACK_BOTTOM }

class BoardReading(
    val location: BoardLocation,
    /** peças na ordem da tela (linha 0 = topo). */
    val screenPieces: CharArray,
    /** brancas embaixo na tela? */
    val whiteBottom: Boolean,
    /** peças por casa: 0 = a1 ... 63 = h8. */
    val board: CharArray,
    /** acabou de aprender o estilo das peças (posição inicial)? */
    val calibratedNow: Boolean,
    /** casas (ordem da tela) com reconhecimento duvidoso. */
    val uncertain: List<Int>,
    val meanDistance: Double,
) {
    /** Linha/coluna na tela da casa [sq] (0 = a1). */
    fun screenRow(sq: Int) = if (whiteBottom) 7 - sq / 8 else sq / 8
    fun screenCol(sq: Int) = if (whiteBottom) sq % 8 else 7 - sq % 8
}

sealed class ReadOutcome {
    class Ok(val reading: BoardReading) : ReadOutcome()
    class Fail(val message: String, val location: BoardLocation? = null) : ReadOutcome()
}

/**
 * Lê o tabuleiro de uma captura de tela, de uma vez: acha o tabuleiro, separa as 64 casas,
 * reconhece as peças e decide a orientação. Se o tabuleiro estiver na posição inicial,
 * aprende (ou reaprende) o estilo das peças automaticamente.
 */
class BoardReader(private val templatesFile: File?) {
    @Volatile
    var sets: List<TemplateSet> = templatesFile?.let { PieceClassifier.load(it) } ?: emptyList()
        private set

    @Synchronized
    fun clearCalibration() {
        sets = emptyList()
        templatesFile?.delete()
    }

    @Synchronized
    fun read(
        img: RgbImage,
        userIsWhite: Boolean,
        orientation: Orientation,
        flip: Boolean = false,
        region: ManualRegion? = null,
    ): ReadOutcome {
        val loc = (if (region != null) BoardDetector.detectInRegion(img, region) else BoardDetector.detect(img))
            ?: return ReadOutcome.Fail(NOT_FOUND)
        val feats = SquareExtractor.extractAll(img, loc)

        var calibrated = false
        if (PieceClassifier.looksLikeStartPosition(feats)) {
            val wb = PieceClassifier.startWhiteAtBottom(feats)
            val newSet = PieceClassifier.buildStartSet(feats, wb, System.currentTimeMillis())
            sets = PieceClassifier.mergeSet(sets, feats, newSet, wb)
            templatesFile?.let { PieceClassifier.save(it, sets) }
            calibrated = true
        }
        if (sets.isEmpty()) {
            return ReadOutcome.Fail(
                "Ainda não conheço as peças deste app. Abra um tabuleiro na POSIÇÃO INICIAL " +
                    "(uma partida nova) e toque de novo: eu aprendo as peças sozinho, uma única vez.",
                loc,
            )
        }
        val rec = PieceClassifier.classify(feats, sets)!!
        if (rec.pieceDistance > MAX_PIECE_DISTANCE) {
            return ReadOutcome.Fail(
                "Estas peças não parecem com nenhum estilo que aprendi. Mostre uma partida na " +
                    "POSIÇÃO INICIAL neste app e toque de novo para eu aprender.",
                loc,
            )
        }
        var wb = decideOrientation(rec.pieces, userIsWhite, orientation)
        if (flip) wb = !wb
        val board = CharArray(64) { '.' }
        for (k in 0 until 64) {
            val r = k / 8
            val c = k % 8
            val sq = if (wb) (7 - r) * 8 + c else r * 8 + (7 - c)
            board[sq] = rec.pieces[k]
        }
        return ReadOutcome.Ok(BoardReading(loc, rec.pieces, wb, board, calibrated, rec.uncertain, rec.meanDistance))
    }

    /**
     * "Aprender peças": o usuário garante que a tela mostra a POSIÇÃO INICIAL. Aprende o estilo
     * mesmo que a checagem automática da posição inicial não tenha disparado.
     * Retorna (deu certo?, mensagem).
     */
    @Synchronized
    fun learnStartPosition(img: RgbImage, region: ManualRegion?): Pair<Boolean, String> {
        val loc = (if (region != null) BoardDetector.detectInRegion(img, region) else BoardDetector.detect(img))
            ?: return false to NOT_FOUND
        val feats = SquareExtractor.extractAll(img, loc)
        // Checagem frouxa: as 4 fileiras com peças têm que ter bem mais "peça" que as 4 do meio.
        val occ = (0 until 64).filter { it / 8 <= 1 || it / 8 >= 6 }.map { feats[it].fg }.sorted()
        val emp = (0 until 64).filter { it / 8 in 2..5 }.map { feats[it].fg }.sorted()
        if (occ[4] <= emp[27] + 0.02f) {
            return false to "Isto não parece a posição inicial: deixe na tela uma partida nova " +
                "(todas as peças nas casas iniciais) e toque em Aprender peças de novo."
        }
        val wb = PieceClassifier.startWhiteAtBottom(feats)
        val newSet = PieceClassifier.buildStartSet(feats, wb, System.currentTimeMillis())
        sets = PieceClassifier.mergeSet(sets, feats, newSet, wb)
        templatesFile?.let { PieceClassifier.save(it, sets) }
        return true to "Aprendi as peças deste app ✓ (${if (wb) "brancas" else "pretas"} embaixo). " +
            "Agora, em qualquer posição, toque em Brancas ou Pretas."
    }

    companion object {
        const val NOT_FOUND = "Não encontrei o tabuleiro na tela. Toque em ⬚ Marcar e ajuste o quadrado " +
            "em cima do tabuleiro (uma vez só; o app lembra)."

        /** Acima disso (média nas casas com peça) o estilo das peças não foi aprendido. */
        const val MAX_PIECE_DISTANCE = 0.25

        /**
         * Brancas embaixo? Usa a configuração, ou (automático) a cor do usuário embaixo, como fazem
         * os apps de xadrez, a menos que os peões/reis indiquem claramente o contrário.
         */
        fun decideOrientation(p: CharArray, userIsWhite: Boolean, mode: Orientation): Boolean {
            when (mode) {
                Orientation.WHITE_BOTTOM -> return true
                Orientation.BLACK_BOTTOM -> return false
                Orientation.AUTO -> Unit
            }
            var e = 0.0 // > 0 favorece brancas embaixo
            for (k in 0 until 64) {
                val rank = 7 - k / 8 // fileira (0..7) se as brancas estivessem embaixo
                when (p[k]) {
                    'P' -> e += 2.5 - (rank - 1)
                    'p' -> e += 2.5 - (6 - rank)
                    'K' -> e += if (rank <= 1) 1.0 else if (rank >= 6) -1.0 else 0.0
                    'k' -> e += if (rank >= 6) 1.0 else if (rank <= 1) -1.0 else 0.0
                }
            }
            return when {
                e > 4.0 -> true
                e < -4.0 -> false
                else -> userIsWhite
            }
        }
    }
}
