package app.xadrezvisao.engine

import android.content.Context
import android.os.Build
import java.io.File

/**
 * Prepara o Stockfish embutido no APK: o executável vem como "libstockfish*.so" (o Android
 * só permite executar binários instalados em nativeLibraryDir) e a rede neural NNUE vem
 * nos assets, sendo copiada uma vez para filesDir (diretório de trabalho do motor).
 */
object EngineProvider {
    @Volatile
    private var engine: UciEngine? = null

    @Synchronized
    fun get(context: Context): UciEngine {
        engine?.let { return it }
        val app = context.applicationContext
        copyNetworks(app)
        val dir = File(app.applicationInfo.nativeLibraryDir)
        val dot = File(dir, "libstockfish_dotprod.so")
        val exe = if (dot.exists() && cpuHasDotProduct()) dot else File(dir, "libstockfish.so")
        if (!exe.exists()) throw IllegalStateException("motor não encontrado para ${Build.SUPPORTED_ABIS.joinToString()}")
        val threads = (Runtime.getRuntime().availableProcessors() - 1).coerceIn(1, 4)
        return UciEngine(listOf(exe.absolutePath), app.filesDir, threads, 64).also { engine = it }
    }

    @Synchronized
    fun shutdown() {
        engine?.close()
        engine = null
    }

    private fun copyNetworks(context: Context) {
        val assets = context.assets
        for (name in assets.list("")!!.filter { it.endsWith(".nnue") }) {
            // O nome da rede contém o hash dela, e a cópia só ganha o nome final quando termina.
            val dst = File(context.filesDir, name)
            if (dst.exists()) continue
            val tmp = File(context.filesDir, "$name.tmp")
            assets.open(name).use { input -> tmp.outputStream().use { input.copyTo(it, 1 shl 16) } }
            tmp.renameTo(dst)
        }
    }

    /** Instruções de produto escalar (ARMv8.2+) deixam o Stockfish bem mais rápido. */
    private fun cpuHasDotProduct(): Boolean = try {
        File("/proc/cpuinfo").readLines().any { it.startsWith("Features") && " asimddp" in it }
    } catch (_: Exception) {
        false
    }
}
