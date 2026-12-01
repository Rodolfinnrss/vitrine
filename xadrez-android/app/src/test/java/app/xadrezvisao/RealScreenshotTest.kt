package app.xadrezvisao

import app.xadrezvisao.vision.BoardReader
import app.xadrezvisao.vision.Orientation
import app.xadrezvisao.vision.ReadOutcome
import app.xadrezvisao.vision.RgbImage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/**
 * Prints reais (não versionados: ficam em src/test/fixtures-real). Tema do chess.com com casas
 * de pedra em relevo e peças temáticas; a posição inicial foi montada a partir do próprio print.
 */
class RealScreenshotTest {
    private val dir = File((System.getProperty("fixtures") ?: "src/test/fixtures") + "-real")

    private fun load(f: File): RgbImage {
        val bi = Class.forName("javax.imageio.ImageIO").getMethod("read", File::class.java).invoke(null, f)
        val w = bi.javaClass.getMethod("getWidth").invoke(bi) as Int
        val h = bi.javaClass.getMethod("getHeight").invoke(bi) as Int
        val px = IntArray(w * h)
        val t = Int::class.javaPrimitiveType
        bi.javaClass.getMethod("getRGB", t, t, t, t, IntArray::class.java, t, t).invoke(bi, 0, 0, w, h, px, 0, w)
        return RgbImage(w, h, px)
    }

    @Test
    fun chessComStoneThemeThemedPieces() {
        val start = File(dir, "chesscom_grook_start_bb.png")
        assumeTrue("prints reais ausentes", start.exists())
        val reader = BoardReader(null)
        val r0 = reader.read(load(start), false, Orientation.AUTO)
        assertTrue("aprender na posição inicial", r0 is ReadOutcome.Ok && r0.reading.calibratedNow && !r0.reading.whiteBottom)
        // depois de 1.e4, pretas embaixo, em várias resoluções de tela
        val exp = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR"
        for (name in listOf("chesscom_grook_bb.jpg", "chesscom_grook_bb_1080.png", "chesscom_grook_bb_1440.png")) {
            val f = File(dir, name)
            if (!f.exists()) continue
            val out = reader.read(load(f), false, Orientation.AUTO)
            assertTrue(name, out is ReadOutcome.Ok)
            val rd = (out as ReadOutcome.Ok).reading
            assertEquals(name, exp, app.xadrezvisao.chess.Position(rd.board, false).toFen().substringBefore(' '))
        }
    }
}
