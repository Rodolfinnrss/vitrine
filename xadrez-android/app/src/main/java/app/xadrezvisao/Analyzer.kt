package app.xadrezvisao

import app.xadrezvisao.chess.Position
import app.xadrezvisao.engine.EngineLine
import app.xadrezvisao.engine.UciEngine
import app.xadrezvisao.vision.BoardLocation
import app.xadrezvisao.vision.BoardReader
import app.xadrezvisao.vision.BoardReading
import app.xadrezvisao.vision.ManualRegion
import app.xadrezvisao.vision.Orientation
import app.xadrezvisao.vision.ReadOutcome
import app.xadrezvisao.vision.RgbImage
import java.util.Locale
import kotlin.math.abs

class SuggestedMove(val uci: String, val san: String, val from: Int, val to: Int, val score: String)

class Analysis(
    val userIsWhite: Boolean,
    val location: BoardLocation?,
    val reading: BoardReading?,
    val moves: List<SuggestedMove>,
    val fen: String?,
    /** mensagem principal quando não há lance (erro, mate, etc.). */
    val error: String?,
    /** avisos extras (calibração feita, casas duvidosas...). */
    val notes: List<String>,
)

/** Captura → tabuleiro → posição → Stockfish → melhores lances. Sem dependência do Android. */
class Analyzer(private val reader: BoardReader, private val engine: () -> UciEngine) {

    fun analyze(
        img: RgbImage,
        userIsWhite: Boolean,
        orientation: Orientation,
        movetimeMs: Int,
        lines: Int,
        flip: Boolean = false,
        region: ManualRegion? = null,
    ): Analysis {
        val outcome = reader.read(img, userIsWhite, orientation, flip, region)
        if (outcome is ReadOutcome.Fail) {
            return Analysis(userIsWhite, outcome.location, null, emptyList(), null, outcome.message, emptyList())
        }
        val reading = (outcome as ReadOutcome.Ok).reading
        val notes = ArrayList<String>()
        if (reading.calibratedNow) notes.add("Aprendi as peças deste app ✓")
        if (reading.uncertain.isNotEmpty()) {
            notes.add("Atenção: ${reading.uncertain.size} casa(s) com dúvida (marcadas no mini-tabuleiro).")
        }
        val pos = Position(reading.board, userIsWhite, Position.inferCastling(reading.board))
        val fen = pos.toFen()
        fun fail(msg: String) = Analysis(userIsWhite, reading.location, reading, emptyList(), fen, msg, notes)

        pos.validate()?.let {
            return fail("$it Confira no mini-tabuleiro se as peças foram lidas certo, ou se a cor escolhida está correta.")
        }
        val legal = pos.legalMoves()
        if (legal.isEmpty()) {
            return fail(if (pos.inCheck(userIsWhite)) "Xeque-mate: não há lances." else "Afogamento: não há lances (empate).")
        }

        val result = try {
            engine().analyze(fen, movetimeMs, lines)
        } catch (e: Exception) {
            return fail("Erro no motor de xadrez: ${e.message}")
        }
        val moves = ArrayList<SuggestedMove>()
        val ordered = result.lines.ifEmpty {
            result.bestMove?.let { listOf(EngineLine(1, 0, null, null, listOf(it))) } ?: emptyList()
        }
        for (l in ordered) {
            val uci = l.pv.first()
            val m = pos.parseUci(uci) ?: continue
            moves.add(SuggestedMove(uci, pos.san(m), m.from, m.to, scoreText(l)))
        }
        // Garante que o "bestmove" final venha primeiro.
        result.bestMove?.let { bm ->
            val i = moves.indexOfFirst { it.uci == bm }
            if (i > 0) moves.add(0, moves.removeAt(i))
            if (i < 0) pos.parseUci(bm)?.let { m -> moves.add(0, SuggestedMove(bm, pos.san(m), m.from, m.to, "")) }
        }
        if (moves.isEmpty()) return fail("O motor não devolveu nenhum lance.")
        return Analysis(userIsWhite, reading.location, reading, moves, fen, null, notes)
    }

    companion object {
        /** Avaliação do ponto de vista de quem joga (o usuário). */
        fun scoreText(l: EngineLine): String {
            l.mate?.let { m ->
                return if (m > 0) "mate em $m" else "leva mate em ${abs(m)}"
            }
            val cp = l.cp ?: return ""
            return String.format(Locale.US, "%+.2f", cp / 100.0)
        }
    }
}
