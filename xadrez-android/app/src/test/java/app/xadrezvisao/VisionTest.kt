package app.xadrezvisao

import app.xadrezvisao.chess.Position
import app.xadrezvisao.vision.BoardDetector
import app.xadrezvisao.vision.BoardReader
import app.xadrezvisao.vision.Orientation
import app.xadrezvisao.vision.ReadOutcome
import app.xadrezvisao.vision.RgbImage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/**
 * Testa a leitura do tabuleiro em prints sintéticos gerados por tools/gen_fixtures.cjs.
 * Nome do arquivo: <tema>__<caso>__<w|b = cor embaixo>__<FEN com '_' no lugar de '/'>.png
 */
class VisionTest {
    private val dir = File(System.getProperty("fixtures") ?: "src/test/fixtures")

    private class Fixture(val file: File, val theme: String, val name: String, val whiteBottom: Boolean, val placement: String)

    private fun fixtures(): List<Fixture> {
        assumeTrue("fixtures ausentes: rode tools/gen_fixtures.cjs", dir.isDirectory)
        return dir.listFiles { f -> f.name.endsWith(".png") }!!.sortedBy { it.name }.map {
            val p = it.nameWithoutExtension.split("__")
            Fixture(it, p[0], p[1], p[2] == "w", p[3].replace('_', '/'))
        }
    }

    /** javax.imageio não está no classpath do Android, mas existe na JVM onde o teste roda. */
    private fun load(f: File): RgbImage {
        val bi = Class.forName("javax.imageio.ImageIO").getMethod("read", File::class.java).invoke(null, f)
        val w = bi.javaClass.getMethod("getWidth").invoke(bi) as Int
        val h = bi.javaClass.getMethod("getHeight").invoke(bi) as Int
        val px = IntArray(w * h)
        val t = Int::class.javaPrimitiveType
        bi.javaClass.getMethod("getRGB", t, t, t, t, IntArray::class.java, t, t).invoke(bi, 0, 0, w, h, px, 0, w)
        return RgbImage(w, h, px)
    }

    private fun expand(placement: String): CharArray {
        val b = CharArray(64) { '.' }
        placement.split('/').forEachIndexed { i, row ->
            var f = 0
            for (ch in row) {
                if (ch.isDigit()) f += ch - '0' else b[(7 - i) * 8 + f++] = ch
            }
        }
        return b
    }

    @Test
    fun rejectsScreensWithoutBoard() {
        for (fx in fixtures().filter { it.theme == "none" }) {
            assertNull(fx.file.name, BoardDetector.detect(load(fx.file)))
        }
    }

    @Test
    fun readsAllPositionsAfterAutoCalibration() {
        val all = fixtures().filter { it.theme != "none" }
        val tmp = File.createTempFile("templates", ".bin").also { it.delete() }
        val reader = BoardReader(tmp)
        val failures = ArrayList<String>()
        var total = 0
        // 1) Antes de calibrar: precisa pedir a posição inicial.
        val first = all.first { it.name != "start_wb" && it.name != "start_bb" }
        val r0 = reader.read(load(first.file), first.whiteBottom, Orientation.AUTO)
        assertTrue("deveria pedir calibração", r0 is ReadOutcome.Fail && r0.location != null)

        // 2) Calibra todos os temas pela posição inicial, depois lê o resto com TODOS os estilos salvos.
        for (theme in all.map { it.theme }.distinct()) {
            val start = all.first { it.theme == theme && it.name == "start_wb" }
            val r = reader.read(load(start.file), true, Orientation.AUTO)
            assertTrue("calibrar $theme", r is ReadOutcome.Ok && r.reading.calibratedNow)
        }
        val nSets = reader.sets.size
        println("estilos salvos: $nSets")

        for (fx in all) {
            total++
            val t0 = System.nanoTime()
            val img = load(fx.file)
            val out = reader.read(img, fx.whiteBottom, Orientation.AUTO)
            val ms = (System.nanoTime() - t0) / 1_000_000
            if (out is ReadOutcome.Fail) {
                failures.add("${fx.file.name}: FALHOU: ${out.message}")
                continue
            }
            val rd = (out as ReadOutcome.Ok).reading
            val exp = expand(fx.placement)
            val wrong = (0 until 64).filter { rd.board[it] != exp[it] }
            val loc = rd.location
            println(
                String.format(
                    "%-40s %4dms board=(%.0f,%.0f %.1fx%.1f) conf=%.2f dist=%.3f wb=%s duvidas=%d erros=%d",
                    fx.theme + "/" + fx.name, ms, loc.left, loc.top, loc.cellW * 8, loc.cellH * 8,
                    loc.confidence, rd.meanDistance, rd.whiteBottom, rd.uncertain.size, wrong.size,
                ),
            )
            if (rd.whiteBottom != fx.whiteBottom) failures.add("${fx.file.name}: orientação errada")
            if (wrong.isNotEmpty()) {
                failures.add("${fx.file.name}: " + wrong.joinToString { "${"abcdefgh"[it % 8]}${it / 8 + 1} esperado ${exp[it]} lido ${rd.board[it]}" })
            }
        }
        // Recalibrar com o mesmo tema não deve duplicar estilos.
        val again = all.first { it.theme == "green" && it.name == "start_bb" }
        reader.read(load(again.file), false, Orientation.AUTO)
        assertEquals("estilos não deveriam duplicar", nSets, reader.sets.size)
        // Persistência: um novo leitor carrega os estilos do arquivo.
        assertEquals(nSets, BoardReader(tmp).sets.size)

        failures.forEach { println("ERRO " + it) }
        assertTrue("${failures.size}/$total imagens com problemas", failures.isEmpty())
    }

    private fun scaled(img: RgbImage, f: Double): RgbImage {
        val w = (img.width * f).toInt()
        val h = (img.height * f).toInt()
        val px = IntArray(w * h)
        for (y in 0 until h) for (x in 0 until w) {
            // média de área (caixa) da origem
            val x0 = (x / f).toInt(); val x1 = maxOf(x0 + 1, ((x + 1) / f).toInt()).coerceAtMost(img.width)
            val y0 = (y / f).toInt(); val y1 = maxOf(y0 + 1, ((y + 1) / f).toInt()).coerceAtMost(img.height)
            var r = 0; var g = 0; var b = 0; var n = 0
            for (yy in y0 until y1) for (xx in x0 until x1) {
                val p = img.pixels[yy * img.width + xx]
                r += (p shr 16) and 255; g += (p shr 8) and 255; b += p and 255; n++
            }
            px[y * w + x] = (0xFF shl 24) or ((r / n) shl 16) or ((g / n) shl 8) or (b / n)
        }
        return RgbImage(w, h, px)
    }

    private fun noisy(img: RgbImage, amp: Int): RgbImage {
        val rnd = java.util.Random(42)
        val px = IntArray(img.pixels.size) {
            val p = img.pixels[it]
            fun ch(v: Int) = (v + rnd.nextInt(2 * amp + 1) - amp).coerceIn(0, 255)
            (0xFF shl 24) or (ch((p shr 16) and 255) shl 16) or (ch((p shr 8) and 255) shl 8) or ch(p and 255)
        }
        return RgbImage(img.width, img.height, px)
    }

    /** Quadrado marcado à mão, meio torto (deslocado e um pouco maior), ainda lê tudo certo. */
    @Test
    fun manualRegionIsRefined() {
        val all = fixtures()
        val reader = BoardReader(null)
        assertTrue(reader.read(load(all.first { it.theme == "green" && it.name == "start_wb" }.file), true, Orientation.AUTO) is ReadOutcome.Ok)
        for (name in listOf("meio_bb", "italiana_wb", "final_wb")) {
            val fx = all.first { it.theme == "green" && it.name == name }
            val img = load(fx.file)
            val real = BoardDetector.detect(img)!!
            val cell = real.cellW
            val region = app.xadrezvisao.vision.ManualRegion(
                (real.left + 0.2 * cell).toInt(), (real.top - 0.25 * cell).toInt(), (real.cellW * 8 * 1.03).toInt(),
            )
            val loc = BoardDetector.detectInRegion(img, region)
            assertTrue("$name: grade ajustada", kotlin.math.abs(loc.left - real.left) < 3 && kotlin.math.abs(loc.top - real.top) < 3)
            val out = reader.read(img, fx.whiteBottom, Orientation.AUTO, region = region)
            assertTrue(name, out is ReadOutcome.Ok)
            assertEquals(name, String(expand(fx.placement)), String((out as ReadOutcome.Ok).reading.board))
        }
    }

    /** Com só um estilo aprendido, um app com peças bem diferentes deve pedir calibração. */
    @Test
    fun asksToCalibrateUnknownPieceStyle() {
        val all = fixtures()
        val reader = BoardReader(null)
        assertTrue(reader.read(load(all.first { it.theme == "green" && it.name == "start_wb" }.file), true, Orientation.AUTO) is ReadOutcome.Ok)
        for (fx in all.filter { it.theme in setOf("brown", "blue") && !it.name.startsWith("start") }) {
            val out = reader.read(load(fx.file), fx.whiteBottom, Orientation.AUTO)
            assertTrue(fx.file.name, out is ReadOutcome.Fail && out.message.contains("POSIÇÃO INICIAL"))
        }
    }

    /** Calibra num tamanho de tela e lê em outro (outro celular) e com ruído (JPEG). */
    @Test
    fun robustToScaleAndNoise() {
        val all = fixtures()
        for (theme in listOf("green", "brown", "blue")) {
            val reader = BoardReader(null)
            val start = all.first { it.theme == theme && it.name == "start_wb" }
            assertTrue(reader.read(load(start.file), true, Orientation.AUTO) is ReadOutcome.Ok)
            for (fx in all.filter { it.theme == theme && it.name in setOf("meio_bb", "italiana_wb", "final_wb") }) {
                val exp = expand(fx.placement)
                for ((label, img) in listOf(
                    "72%" to scaled(load(fx.file), 0.72),
                    "55%" to scaled(load(fx.file), 0.55),
                    "ruido" to noisy(load(fx.file), 10),
                )) {
                    val out = reader.read(img, fx.whiteBottom, Orientation.AUTO)
                    val ok = out is ReadOutcome.Ok
                    val wrong = if (ok) (0 until 64).count { (out as ReadOutcome.Ok).reading.board[it] != exp[it] } else -1
                    if (ok && wrong > 0) { val rd = (out as ReadOutcome.Ok).reading; (0 until 64).filter { rd.board[it] != exp[it] }.forEach { println("   casa ${"abcdefgh"[it % 8]}${it / 8 + 1}: esperado ${exp[it]} lido ${rd.board[it]}") } }
                    println("$theme/${fx.name} $label: ${if (ok) "erros=$wrong dist=%.3f".format((out as ReadOutcome.Ok).reading.meanDistance) else (out as ReadOutcome.Fail).message}")
                    assertEquals("$theme/${fx.name} $label", 0, wrong)
                }
            }
        }
    }

    @Test
    fun portugueseNotationAndValidation() {
        val start = Position(expand("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"), true, "KQkq")
        assertEquals(20, start.legalMoves().size)
        assertEquals("Cf3", start.san(start.parseUci("g1f3")!!))
        assertEquals("e4", start.san(start.parseUci("e2e4")!!))
        val mate = Position(expand("rnb1kbnr/pppp1ppp/8/4p3/5PPq/8/PPPPP2P/RNBQKBNR"), true, "KQkq")
        assertTrue(mate.legalMoves().isEmpty() && mate.inCheck(true))
        val wrongSide = Position(expand("rnb1kbnr/pppp1ppp/8/4p3/5PPq/8/PPPPP2P/RNBQKBNR"), false, "KQkq")
        assertTrue(wrongSide.validate() != null)
        val promo = Position(expand("4k3/1P6/8/8/8/8/6p1/4K3"), true, "-")
        assertEquals("b8=D+", promo.san(promo.parseUci("b7b8q")!!))
        val castle = Position(expand("r3k2r/8/8/8/8/8/8/R3K2R"), true, "KQkq")
        assertEquals("O-O", castle.san(castle.parseUci("e1g1")!!))
        assertEquals("O-O-O", castle.san(castle.parseUci("e1c1")!!))
        assertEquals("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", castle.toFen())
        // Dois cavalos podem ir para a mesma casa: desambiguação.
        val two = Position(expand("4k3/8/8/8/8/8/8/1N2KN2"), true, "-")
        assertEquals("Cbd2", two.san(two.parseUci("b1d2")!!))
    }
}
