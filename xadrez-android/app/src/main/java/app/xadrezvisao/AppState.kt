package app.xadrezvisao

import android.content.Context
import app.xadrezvisao.engine.EngineProvider
import app.xadrezvisao.vision.BoardReader
import app.xadrezvisao.vision.Orientation
import java.io.File

/** Configurações do usuário. */
class Settings(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("config", Context.MODE_PRIVATE)

    var movetimeMs: Int
        get() = prefs.getInt("movetime", 2000)
        set(v) = prefs.edit().putInt("movetime", v).apply()

    var orientation: Orientation
        get() = runCatching { Orientation.valueOf(prefs.getString("orientation", null)!!) }.getOrDefault(Orientation.AUTO)
        set(v) = prefs.edit().putString("orientation", v.name).apply()

    var lines: Int
        get() = prefs.getInt("lines", 3)
        set(v) = prefs.edit().putInt("lines", v).apply()
}

/** Objetos compartilhados entre a tela principal e o serviço de captura. */
object AppState {
    @Volatile
    private var reader: BoardReader? = null

    @Synchronized
    fun reader(context: Context): BoardReader =
        reader ?: BoardReader(File(context.applicationContext.filesDir, "templates.bin")).also { reader = it }

    fun analyzer(context: Context): Analyzer {
        val app = context.applicationContext
        return Analyzer(reader(app)) { EngineProvider.get(app) }
    }
}
