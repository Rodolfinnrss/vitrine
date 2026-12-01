package app.xadrezvisao

import app.xadrezvisao.engine.UciEngine
import app.xadrezvisao.vision.BoardReader
import app.xadrezvisao.vision.Orientation
import app.xadrezvisao.vision.RgbImage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/** Print → leitura do tabuleiro → Stockfish → lance. Requer STOCKFISH_BIN (binário para PC). */
class EndToEndTest {
    private val dir = File(System.getProperty("fixtures") ?: "src/test/fixtures")
    private val bin = System.getProperty("stockfish").orEmpty()

    private fun load(f: File): RgbImage {
        val bi = Class.forName("javax.imageio.ImageIO").getMethod("read", File::class.java).invoke(null, f)
        val w = bi.javaClass.getMethod("getWidth").invoke(bi) as Int
        val h = bi.javaClass.getMethod("getHeight").invoke(bi) as Int
        val px = IntArray(w * h)
        val t = Int::class.javaPrimitiveType
        bi.javaClass.getMethod("getRGB", t, t, t, t, IntArray::class.java, t, t).invoke(bi, 0, 0, w, h, px, 0, w)
        return RgbImage(w, h, px)
    }

    private fun fixture(prefix: String) = dir.listFiles()!!.first { it.name.startsWith(prefix) }

    @Test
    fun suggestsMovesFromScreenshots() {
        assumeTrue("defina STOCKFISH_BIN", bin.isNotEmpty() && File(bin).canExecute() && dir.isDirectory)
        val engine = UciEngine(listOf(bin), File(bin).parentFile, 2, 32)
        val tmp = File.createTempFile("tpl", ".bin").also { it.delete() }
        val analyzer = Analyzer(BoardReader(tmp)) { engine }
        try {
            // Calibra com a posição inicial: já sugere um lance de abertura.
            val start = analyzer.analyze(load(fixture("green__start_wb")), true, Orientation.AUTO, 300, 3)
            println("inicial: ${start.moves.map { it.san + " " + it.score }} ${start.notes}")
            assertNull(start.error)
            assertTrue(start.moves.size == 3)

            // Pretas jogam na italiana (tabuleiro invertido).
            val it = analyzer.analyze(load(fixture("green__italiana_bb")), false, Orientation.AUTO, 500, 3)
            println("italiana pretas: ${it.fen} -> ${it.moves.map { m -> m.san + " " + m.score }}")
            assertEquals("r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1", it.fen)
            assertNotNull(it.moves.firstOrNull())

            // Brancas com dama e torre: final ganho.
            val fin = analyzer.analyze(load(fixture("green__final_wb")), true, Orientation.AUTO, 500, 1)
            println("final: ${fin.fen} -> ${fin.moves.map { m -> m.san + " " + m.score }}")
            assertNotNull(fin.moves.firstOrNull())

            // Xeque-mate: brancas não têm lances.
            val mate = analyzer.analyze(load(fixture("green__xeque_wb")), true, Orientation.AUTO, 300, 1)
            println("mate: ${mate.error}")
            assertTrue(mate.moves.isEmpty() && mate.error!!.contains("Xeque-mate"))

            // Cor errada: é a vez das pretas, mas o rei branco está em xeque? Não — aqui o usuário
            // diz que é preto numa posição em que o rei branco está em xeque => posição inválida.
            val wrong = analyzer.analyze(load(fixture("green__xeque_wb")), false, Orientation.AUTO, 300, 1)
            println("cor errada: ${wrong.error}")
            assertTrue(wrong.moves.isEmpty() && wrong.error != null)

            // Promoção: pretas embaixo mas o usuário joga de brancas. A posição é ambígua
            // (as duas leituras são legais), então o usuário fixa a orientação nas configurações.
            val promo = analyzer.analyze(load(fixture("blue__start_wb")), true, Orientation.AUTO, 200, 1)
            assertNull(promo.error)
            val p2 = analyzer.analyze(load(fixture("blue__promo_bb")), true, Orientation.BLACK_BOTTOM, 500, 1)
            println("promo: ${p2.fen} -> ${p2.moves.map { m -> m.san + " " + m.score }}")
            // A leitura tem que estar certa; o lance exato pode variar (o motor usa várias threads).
            assertEquals("4k3/1P6/8/8/8/8/6p1/4K3 w - - 0 1", p2.fen)
            assertTrue(p2.moves.isNotEmpty() && (p2.moves.first().score.startsWith("+") || p2.moves.first().score.startsWith("mate em")))
        } finally {
            engine.close()
        }
    }
}
