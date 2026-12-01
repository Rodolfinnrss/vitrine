package app.xadrezvisao.engine

import java.io.BufferedWriter
import java.io.Closeable
import java.io.File
import java.io.IOException
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

class EngineLine(val multipv: Int, val depth: Int, val cp: Int?, val mate: Int?, val pv: List<String>)

class EngineResult(val bestMove: String?, val lines: List<EngineLine>)

/** Conversa com o Stockfish pelo protocolo UCI (processo separado, stdin/stdout). */
class UciEngine(
    private val command: List<String>,
    private val workDir: File,
    private val threads: Int,
    private val hashMb: Int,
) : Closeable {
    private var process: Process? = null
    private var writer: BufferedWriter? = null
    private val lines = LinkedBlockingQueue<String>()
    private var multiPv = 1

    @Synchronized
    private fun ensureStarted() {
        if (process?.isAlive == true) return
        lines.clear()
        val p = ProcessBuilder(command).directory(workDir).redirectErrorStream(true).start()
        process = p
        writer = p.outputStream.bufferedWriter()
        Thread({
            try {
                p.inputStream.bufferedReader().forEachLine { lines.put(it) }
            } catch (_: IOException) {
            }
            lines.put(EOF)
        }, "stockfish-reader").apply { isDaemon = true }.start()
        send("uci")
        waitFor("uciok", 10_000)
        send("setoption name Threads value $threads")
        send("setoption name Hash value $hashMb")
        multiPv = 1
        send("isready")
        waitFor("readyok", 20_000)
    }

    private fun send(cmd: String) {
        val w = writer ?: throw IOException("motor não iniciado")
        w.write(cmd)
        w.write("\n")
        w.flush()
    }

    private fun waitFor(prefix: String, timeoutMs: Long): String {
        val deadline = System.currentTimeMillis() + timeoutMs
        while (true) {
            val left = deadline - System.currentTimeMillis()
            if (left <= 0) throw IOException("o Stockfish não respondeu ($prefix)")
            val line = lines.poll(left, TimeUnit.MILLISECONDS) ?: continue
            if (line == EOF) throw IOException("o Stockfish fechou inesperadamente")
            if (line.startsWith(prefix)) return line
        }
    }

    /** Analisa a posição por [movetimeMs] ms e devolve as [wantedPv] melhores linhas. */
    @Synchronized
    fun analyze(fen: String, movetimeMs: Int, wantedPv: Int): EngineResult {
        try {
            return analyzeOnce(fen, movetimeMs, wantedPv)
        } catch (e: IOException) {
            // Uma nova tentativa com o processo reiniciado.
            close()
            return analyzeOnce(fen, movetimeMs, wantedPv)
        }
    }

    private fun analyzeOnce(fen: String, movetimeMs: Int, wantedPv: Int): EngineResult {
        ensureStarted()
        if (wantedPv != multiPv) {
            send("setoption name MultiPV value $wantedPv")
            multiPv = wantedPv
        }
        send("ucinewgame")
        send("isready")
        waitFor("readyok", 10_000)
        send("position fen $fen")
        send("go movetime $movetimeMs")
        val best = HashMap<Int, EngineLine>()
        val deadline = System.currentTimeMillis() + movetimeMs + 10_000
        var stopSent = false
        while (true) {
            val left = deadline - System.currentTimeMillis()
            if (left <= 0) {
                if (stopSent) throw IOException("o Stockfish travou")
                send("stop")
                stopSent = true
                continue
            }
            val line = lines.poll(left, TimeUnit.MILLISECONDS) ?: continue
            if (line == EOF) throw IOException("o Stockfish fechou inesperadamente")
            if (line.startsWith("info ")) parseInfo(line)?.let { best[it.multipv] = it }
            if (line.startsWith("bestmove")) {
                val mv = line.split(" ").getOrNull(1)?.takeIf { it != "(none)" }
                return EngineResult(mv, best.values.sortedBy { it.multipv })
            }
        }
    }

    private fun parseInfo(line: String): EngineLine? {
        val t = line.split(' ').filter { it.isNotEmpty() }
        var depth = 0
        var mpv = 1
        var cp: Int? = null
        var mate: Int? = null
        var pv: List<String>? = null
        var i = 1
        while (i < t.size) {
            when (t[i]) {
                "depth" -> depth = t.getOrNull(++i)?.toIntOrNull() ?: 0
                "multipv" -> mpv = t.getOrNull(++i)?.toIntOrNull() ?: 1
                "score" -> {
                    val kind = t.getOrNull(++i)
                    val v = t.getOrNull(++i)?.toIntOrNull()
                    if (kind == "cp") cp = v else if (kind == "mate") mate = v
                }
                "lowerbound", "upperbound" -> return null
                "pv" -> {
                    pv = t.subList(i + 1, t.size)
                    i = t.size
                }
            }
            i++
        }
        if (pv.isNullOrEmpty() || (cp == null && mate == null)) return null
        return EngineLine(mpv, depth, cp, mate, pv)
    }

    @Synchronized
    override fun close() {
        try {
            writer?.let {
                it.write("quit\n")
                it.flush()
            }
        } catch (_: IOException) {
        }
        process?.let { p ->
            if (!p.waitFor(500, TimeUnit.MILLISECONDS)) p.destroy()
        }
        process = null
        writer = null
    }

    private companion object {
        const val EOF = "\u0000EOF"
    }
}
