package app.xadrezvisao.service

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.view.WindowManager
import app.xadrezvisao.Analysis
import app.xadrezvisao.AppState
import app.xadrezvisao.R
import app.xadrezvisao.Settings
import app.xadrezvisao.engine.EngineProvider
import app.xadrezvisao.ui.MainActivity
import app.xadrezvisao.vision.RgbImage
import java.util.concurrent.Executors

/**
 * Serviço em primeiro plano que espelha a tela (MediaProjection) e, quando o usuário toca
 * em "Brancas" ou "Pretas", pega o quadro atual, lê o tabuleiro e mostra o melhor lance.
 */
class CaptureService : Service() {
    private val main = Handler(Looper.getMainLooper())
    private lateinit var captureThread: HandlerThread
    private lateinit var captureHandler: Handler
    private val worker = Executors.newSingleThreadExecutor()

    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var width = 0
    private var height = 0
    private var dpi = 0

    // Último quadro recebido (só acessado na captureThread).
    private var latest: Image? = null
    private var latestAt = 0L

    private var overlay: OverlayController? = null
    private var lastImage: RgbImage? = null
    private var lastUserWhite = true
    private var lastFlip = false
    private var busy = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        running = true
        captureThread = HandlerThread("captura").apply { start() }
        captureHandler = Handler(captureThread.looper)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        startInForeground()
        if (projection == null) {
            val code = intent?.getIntExtra(EXTRA_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
            val data: Intent? = if (Build.VERSION.SDK_INT >= 33) {
                intent?.getParcelableExtra(EXTRA_DATA, Intent::class.java)
            } else {
                @Suppress("DEPRECATION") intent?.getParcelableExtra(EXTRA_DATA)
            }
            if (code != Activity.RESULT_OK || data == null) {
                stopSelf()
                return START_NOT_STICKY
            }
            try {
                startProjection(code, data)
            } catch (e: Exception) {
                stopSelf()
                return START_NOT_STICKY
            }
            overlay = OverlayController(this, ::onAnalyze, ::onFlip, ::stopSelf).also { it.show() }
            // Prepara o motor em segundo plano para a 1a análise ser rápida.
            worker.execute { runCatching { EngineProvider.get(this) } }
        }
        return START_NOT_STICKY
    }

    private fun startInForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Captura do tabuleiro", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(
            this, 1, Intent(this, CaptureService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE,
        )
        val n = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("Xadrez Visão ativo")
            .setContentText("Toque em Brancas ou Pretas no painel flutuante para ver o melhor lance.")
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, "Parar", stop).build())
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIFICATION_ID, n)
        }
    }

    private fun screenSize(): Triple<Int, Int, Int> {
        val wm = getSystemService(WindowManager::class.java)
        val density = resources.displayMetrics.densityDpi
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val b = wm.maximumWindowMetrics.bounds
            Triple(b.width(), b.height(), density)
        } else {
            val m = android.util.DisplayMetrics()
            @Suppress("DEPRECATION") wm.defaultDisplay.getRealMetrics(m)
            Triple(m.widthPixels, m.heightPixels, density)
        }
    }

    private fun startProjection(code: Int, data: Intent) {
        val mpm = getSystemService(MediaProjectionManager::class.java)
        val p = mpm.getMediaProjection(code, data) ?: throw IllegalStateException("sem permissão de captura")
        projection = p
        p.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                main.post { stopSelf() }
            }
        }, main)
        val (w, h, d) = screenSize()
        width = w; height = h; dpi = d
        val r = newReader(w, h)
        reader = r
        display = p.createVirtualDisplay(
            "xadrez-visao", w, h, d, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, r.surface, null, captureHandler,
        )
    }

    private fun newReader(w: Int, h: Int): ImageReader =
        ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 3).apply {
            setOnImageAvailableListener({ rd ->
                val img = try {
                    rd.acquireLatestImage()
                } catch (_: Exception) {
                    null
                }
                if (img != null) {
                    latest?.close()
                    latest = img
                    latestAt = SystemClock.uptimeMillis()
                }
            }, captureHandler)
        }

    /** Ao girar a tela, redimensiona o espelhamento (o MediaProjection só permite um VirtualDisplay). */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val vd = display ?: return
        val (w, h, d) = screenSize()
        if (w == width && h == height) return
        width = w; height = h; dpi = d
        val old = reader
        val r = newReader(w, h)
        reader = r
        vd.resize(w, h, d)
        vd.surface = r.surface
        captureHandler.post {
            latest?.close()
            latest = null
            old?.close()
        }
    }

    // ------------------------------------------------------------------ análise

    private fun onAnalyze(userIsWhite: Boolean) {
        if (busy) return
        val ov = overlay ?: return
        busy = true
        lastUserWhite = userIsWhite
        lastFlip = false
        ov.setHiddenForCapture(true)
        val hiddenAt = SystemClock.uptimeMillis()
        captureHandler.post { waitForFrame(hiddenAt, hiddenAt + 900) }
    }

    /** Espera um quadro posterior ao sumiço do painel (para ele não sair no print). */
    private fun waitForFrame(hiddenAt: Long, deadline: Long) {
        val now = SystemClock.uptimeMillis()
        if (latestAt < hiddenAt + 90 && now < deadline) {
            captureHandler.postDelayed({ waitForFrame(hiddenAt, deadline) }, 25)
            return
        }
        val img = latest?.let { toRgb(it) }
        main.post {
            overlay?.setHiddenForCapture(false)
            if (img == null) {
                busy = false
                overlay?.showMessage("Não consegui capturar a tela. Toque em Parar e inicie de novo.")
            } else {
                lastImage = img
                runAnalysis(img)
            }
        }
    }

    private fun onFlip() {
        val img = lastImage ?: return
        if (busy) return
        busy = true
        lastFlip = !lastFlip
        runAnalysis(img)
    }

    private fun runAnalysis(img: RgbImage) {
        val ov = overlay ?: return
        ov.setBusy("Analisando…")
        val settings = Settings(this)
        val userWhite = lastUserWhite
        val flip = lastFlip
        val scale = width / img.width.toFloat()
        worker.execute {
            val result: Analysis = try {
                AppState.analyzer(this).analyze(img, userWhite, settings.orientation, settings.movetimeMs, settings.lines, flip)
            } catch (e: Throwable) {
                Analysis(userWhite, null, null, emptyList(), null, "Erro: ${e.message}", emptyList())
            }
            main.post {
                busy = false
                overlay?.showResult(result, scale)
            }
        }
    }

    /** RGBA_8888 → ARGB. Linha a linha, porque a última linha do buffer pode não ter o padding. */
    private fun toRgb(image: Image): RgbImage? = try {
        val plane = image.planes[0]
        val ps = plane.pixelStride
        val rs = plane.rowStride
        val w = image.width
        val h = image.height
        val buf = plane.buffer
        val px = IntArray(w * h)
        val row = ByteArray(w * ps)
        for (y in 0 until h) {
            buf.position(y * rs)
            buf.get(row, 0, w * ps)
            var i = 0
            val o = y * w
            for (x in 0 until w) {
                px[o + x] = (0xFF shl 24) or
                    ((row[i].toInt() and 0xFF) shl 16) or
                    ((row[i + 1].toInt() and 0xFF) shl 8) or
                    (row[i + 2].toInt() and 0xFF)
                i += ps
            }
        }
        RgbImage(w, h, px)
    } catch (_: Exception) {
        null
    }

    override fun onDestroy() {
        running = false
        overlay?.remove()
        overlay = null
        display?.release()
        display = null
        projection?.stop()
        projection = null
        captureHandler.post {
            latest?.close()
            latest = null
            reader?.close()
            reader = null
            captureThread.quitSafely()
        }
        worker.execute { EngineProvider.shutdown() }
        worker.shutdown()
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "app.xadrezvisao.STOP"
        const val EXTRA_CODE = "code"
        const val EXTRA_DATA = "data"
        private const val CHANNEL = "captura"
        private const val NOTIFICATION_ID = 1

        @Volatile
        var running = false
            private set

        fun start(context: Context, resultCode: Int, data: Intent) {
            val i = Intent(context, CaptureService::class.java)
                .putExtra(EXTRA_CODE, resultCode)
                .putExtra(EXTRA_DATA, data)
            context.startForegroundService(i)
        }

        fun stop(context: Context) {
            context.startService(Intent(context, CaptureService::class.java).setAction(ACTION_STOP))
        }
    }
}
