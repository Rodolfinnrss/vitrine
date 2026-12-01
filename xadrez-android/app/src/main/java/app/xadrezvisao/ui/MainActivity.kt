package app.xadrezvisao.ui

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.Button
import android.widget.CheckBox
import android.widget.ImageView
import android.widget.RadioGroup
import android.widget.TextView
import android.widget.Toast
import app.xadrezvisao.Analysis
import app.xadrezvisao.AppState
import app.xadrezvisao.R
import app.xadrezvisao.Settings
import app.xadrezvisao.service.CaptureService
import app.xadrezvisao.vision.Orientation
import app.xadrezvisao.vision.RgbImage
import kotlin.concurrent.thread
import kotlin.math.max
import kotlin.math.min
import android.provider.Settings as SystemSettings

class MainActivity : Activity() {
    private lateinit var settings: Settings
    private lateinit var btnOverlay: Button
    private lateinit var btnStart: Button
    private lateinit var txtStyles: TextView
    private lateinit var txtResult: TextView
    private lateinit var imgResult: ImageView
    private val main = Handler(Looper.getMainLooper())
    private var pickAsWhite = true

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        settings = Settings(this)
        btnOverlay = findViewById(R.id.btnOverlay)
        btnStart = findViewById(R.id.btnStart)
        txtStyles = findViewById(R.id.txtStyles)
        txtResult = findViewById(R.id.txtResult)
        imgResult = findViewById(R.id.imgResult)

        btnOverlay.setOnClickListener {
            startActivity(Intent(SystemSettings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
        }
        btnStart.setOnClickListener { toggleService() }

        val times = mapOf(R.id.t1 to 1000, R.id.t2 to 2000, R.id.t4 to 4000, R.id.t8 to 8000)
        val grpTime = findViewById<RadioGroup>(R.id.grpTime)
        grpTime.check(times.entries.minBy { kotlin.math.abs(it.value - settings.movetimeMs) }.key)
        grpTime.setOnCheckedChangeListener { _, id -> times[id]?.let { settings.movetimeMs = it } }

        val orients = mapOf(R.id.oAuto to Orientation.AUTO, R.id.oWhite to Orientation.WHITE_BOTTOM, R.id.oBlack to Orientation.BLACK_BOTTOM)
        val grpOr = findViewById<RadioGroup>(R.id.grpOrientation)
        grpOr.check(orients.entries.first { it.value == settings.orientation }.key)
        grpOr.setOnCheckedChangeListener { _, id -> orients[id]?.let { settings.orientation = it } }

        val chk = findViewById<CheckBox>(R.id.chkLines)
        chk.isChecked = settings.lines > 1
        chk.setOnCheckedChangeListener { _, on -> settings.lines = if (on) 3 else 1 }

        findViewById<Button>(R.id.btnForget).setOnClickListener {
            AlertDialog.Builder(this)
                .setMessage("Esquecer todos os estilos de peças aprendidos? Depois será preciso mostrar a posição inicial de novo.")
                .setPositiveButton("Esquecer") { _, _ ->
                    AppState.reader(this).clearCalibration()
                    refresh()
                }
                .setNegativeButton("Cancelar", null)
                .show()
        }
        findViewById<Button>(R.id.btnPickWhite).setOnClickListener { pick(true) }
        findViewById<Button>(R.id.btnPickBlack).setOnClickListener { pick(false) }

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF)
        }
        if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE), REQ_NOTIF)
        }
        handleShare(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleShare(intent)
    }

    override fun onResume() {
        super.onResume()
        refresh()
        // O serviço pode demorar um instante para atualizar o estado.
        main.postDelayed({ refresh() }, 600)
    }

    private fun refresh() {
        val canOverlay = SystemSettings.canDrawOverlays(this)
        btnOverlay.text = if (canOverlay) "1. Sobreposição permitida ✓" else "1. Permitir sobreposição"
        btnOverlay.isEnabled = !canOverlay
        btnStart.text = if (CaptureService.running) "Parar" else "2. Iniciar"
        val n = AppState.reader(this).sets.size
        txtStyles.text = if (n == 0) "Ainda não aprendi nenhum estilo de peças. Mostre uma partida na posição inicial."
        else "Estilos de peças aprendidos: $n"
    }

    private fun toggleService() {
        if (CaptureService.running) {
            CaptureService.stop(this)
            main.postDelayed({ refresh() }, 400)
            return
        }
        if (!SystemSettings.canDrawOverlays(this)) {
            Toast.makeText(this, "Primeiro permita a sobreposição a outros apps.", Toast.LENGTH_LONG).show()
            return
        }
        val mpm = getSystemService(MediaProjectionManager::class.java)
        @Suppress("DEPRECATION")
        startActivityForResult(mpm.createScreenCaptureIntent(), REQ_CAPTURE)
    }

    @Deprecated("API de Activity simples, sem AndroidX")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        when (requestCode) {
            REQ_CAPTURE -> if (resultCode == RESULT_OK && data != null) {
                CaptureService.start(this, resultCode, data)
                Toast.makeText(this, "Pronto! Abra seu app de xadrez e use o painel flutuante.", Toast.LENGTH_LONG).show()
                main.postDelayed({ moveTaskToBack(true) }, 300)
            } else {
                Toast.makeText(this, "Sem permissão de captura de tela.", Toast.LENGTH_SHORT).show()
            }
            REQ_PICK -> if (resultCode == RESULT_OK) data?.data?.let { analyzeUri(it, pickAsWhite) }
        }
    }

    private fun pick(asWhite: Boolean) {
        pickAsWhite = asWhite
        val i = Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE)
        @Suppress("DEPRECATION")
        startActivityForResult(Intent.createChooser(i, "Escolha um print do tabuleiro"), REQ_PICK)
    }

    private fun handleShare(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        val uri: Uri = (if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)) ?: return
        AlertDialog.Builder(this)
            .setTitle("Qual é a sua cor?")
            .setPositiveButton("♔ Brancas") { _, _ -> analyzeUri(uri, true) }
            .setNegativeButton("♚ Pretas") { _, _ -> analyzeUri(uri, false) }
            .show()
    }

    private fun analyzeUri(uri: Uri, asWhite: Boolean) {
        txtResult.text = "Analisando…"
        imgResult.visibility = View.GONE
        thread {
            val bmp = try {
                decode(uri)
            } catch (e: Exception) {
                null
            }
            if (bmp == null) {
                main.post { txtResult.text = "Não consegui abrir a imagem." }
                return@thread
            }
            val px = IntArray(bmp.width * bmp.height)
            bmp.getPixels(px, 0, bmp.width, 0, 0, bmp.width, bmp.height)
            val img = RgbImage(bmp.width, bmp.height, px)
            val a = try {
                AppState.analyzer(this).analyze(img, asWhite, settings.orientation, settings.movetimeMs, settings.lines)
            } catch (e: Throwable) {
                Analysis(asWhite, null, null, emptyList(), null, "Erro: ${e.message}", emptyList())
            }
            val preview = a.location?.let { renderPreview(bmp, a) }
            main.post { showResult(a, preview) }
        }
    }

    private fun decode(uri: Uri): Bitmap? {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
        var sample = 1
        while (max(opts.outWidth, opts.outHeight) / sample > 3000) sample *= 2
        val o2 = BitmapFactory.Options().apply {
            inSampleSize = sample
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        return contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, o2) }
    }

    /** Recorte do tabuleiro com a seta do melhor lance. */
    private fun renderPreview(src: Bitmap, a: Analysis): Bitmap {
        val loc = a.location!!
        val m = (loc.cellW * 0.25).toInt()
        val l = max(0, loc.left.toInt() - m)
        val t = max(0, loc.top.toInt() - m)
        val r = min(src.width, loc.right.toInt() + m)
        val b = min(src.height, loc.bottom.toInt() + m)
        val out = Bitmap.createBitmap(src, l, t, r - l, b - t).copy(Bitmap.Config.ARGB_8888, true)
        val best = a.moves.firstOrNull()
        val reading = a.reading
        if (best != null && reading != null) {
            val c = Canvas(out)
            c.translate(-l.toFloat(), -t.toFloat())
            MoveArrow.draw(c, loc, reading, best.from, best.to)
        }
        return out
    }

    private fun showResult(a: Analysis, preview: Bitmap?) {
        val head = if (a.moves.isNotEmpty()) ResultFormatter.title(a) else "Não consegui analisar"
        txtResult.text = head + "\n" + ResultFormatter.details(a) + (a.fen?.let { "\nFEN: $it" } ?: "")
        if (preview != null) {
            imgResult.setImageBitmap(preview)
            imgResult.visibility = View.VISIBLE
        }
        refresh()
    }

    private companion object {
        const val REQ_CAPTURE = 1
        const val REQ_PICK = 2
        const val REQ_NOTIF = 3
    }
}
