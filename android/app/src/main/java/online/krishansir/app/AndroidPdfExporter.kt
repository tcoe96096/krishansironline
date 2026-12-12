package online.krishansir.app

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.roundToInt
import online.krishansir.shared.results.NativeScorecardImageExporter
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import online.krishansir.shared.results.NativePdfExporter
import online.krishansir.shared.results.NativeStudyExporter
import online.krishansir.shared.results.NativePdfExportCompletion

/** Explicit Android Storage Access Framework save. No broad storage permission. */
class AndroidPdfExporter(private val activity: ComponentActivity) : NativePdfExporter, NativeStudyExporter, NativeScorecardImageExporter, DefaultLifecycleObserver {
    private data class Pending(val bytes: ByteArray, val completion: NativePdfExportCompletion)
    private var pending: Pending? = null
    private var pickerOpen = false
    private var writing = false
    private fun register(mime: String) = activity.registerForActivityResult(ActivityResultContracts.CreateDocument(mime)) { uri ->
        pickerOpen = false
        val request = pending
        pending = null
        if(request != null) {
            if(uri == null) {
                request.bytes.fill(0)
                request.completion.finished(false)
            } else {
                writing = true
                Thread {
                    val saved = try {
                        activity.contentResolver.openOutputStream(uri,"w")?.use { it.write(request.bytes); it.flush() } != null
                    } catch(_: Exception) { false }
                    finally { request.bytes.fill(0) }
                    activity.runOnUiThread {
                        writing = false
                        request.completion.finished(saved)
                    }
                }.start()
            }
        }
    }
    private val launcher=register("application/pdf")
    private val pptx=register("application/vnd.openxmlformats-officedocument.presentationml.presentation")
    private val docx=register("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    private val png = register("image/png")
    private val jpg = register("image/jpeg")
    private var rendering: Pending? = null

    private fun encodePage(pdf: ByteArray, index: Int, format: String): ByteArray? {
        val file = File.createTempFile("ksol-export-", ".pdf", activity.cacheDir)
        try {
            file.writeBytes(pdf)
            val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
            if (!file.delete()) { fd.close(); return null }
            val renderer = try { PdfRenderer(fd) } catch (e: Exception) { fd.close(); throw e }
            renderer.use { doc ->
                if (index !in 0 until doc.pageCount) return null
                doc.openPage(index).use { page ->
                    if (page.width <= 0 || page.height <= 0) return null
                    val scale = 3840.0 / maxOf(page.width, page.height)
                    val bitmap = Bitmap.createBitmap((page.width * scale).roundToInt().coerceAtLeast(1),
                        (page.height * scale).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
                    try {
                        bitmap.eraseColor(Color.WHITE)
                        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                        val codec = if (format == "png") Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG
                        val output = ByteArrayOutputStream()
                        return if (bitmap.compress(codec, 97, output)) output.toByteArray() else null
                    } finally { bitmap.recycle() }
                }
            }
        } finally { file.delete() }
    }

    override fun exportImage(pdf: ByteArray, pageIndex: Int, format: String, completion: NativePdfExportCompletion) {
        if (pickerOpen || writing || rendering != null || pending != null || pageIndex < 0 ||
            format !in listOf("png","jpg") || pdf.size !in 8..10485760 ||
            !pdf.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray())) {
            completion.finished(false); return
        }
        val job = Pending(pdf.copyOf(), completion)
        rendering = job
        Thread {
            val data = try { encodePage(job.bytes, pageIndex, format) }
                catch (_: Exception) { null } catch (_: OutOfMemoryError) { null }
                finally { job.bytes.fill(0) }
            activity.runOnUiThread {
                if (rendering !== job) { data?.fill(0); return@runOnUiThread }
                rendering = null
                if (data == null) { completion.finished(false); return@runOnUiThread }
                pending = Pending(data, completion)
                pickerOpen = true
                try { (if (format == "png") png else jpg).launch("KSOL-Scorecard-${pageIndex + 1}.$format") }
                catch (_: Exception) { pickerOpen = false; cancel() }
            }
        }.start()
    }
    init { activity.lifecycle.addObserver(this) }
    override fun exportStudy(bytes:ByteArray,format:String,completion:NativePdfExportCompletion) {
        val target=when(format){"pdf"->launcher;"pptx"->pptx;"docx"->docx;else->null}
        val valid=bytes.size in 8..20971520 && when(format){
            "pdf"->bytes.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray())
            "pptx","docx"->bytes.copyOfRange(0,4).contentEquals(byteArrayOf(80,75,3,4))
            else->false
        }
        if(rendering!=null||pickerOpen||writing||pending!=null||target==null||!valid){completion.finished(false);return}
        pending=Pending(bytes.copyOf(),completion);pickerOpen=true
        try{target.launch("KSOL-Study-Material."+format)}catch(_:Exception){pickerOpen=false;cancel()}
    }
    override fun export(pdf: ByteArray, completion: NativePdfExportCompletion) {
        if(rendering != null || pickerOpen || writing || pending != null || pdf.size !in 8..10485760 ||
            !pdf.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray())) {
            completion.finished(false); return
        }
        pending = Pending(pdf.copyOf(),completion)
        pickerOpen = true
        try { launcher.launch("KSOL-Official-Scorecard.pdf") }
        catch(_: Exception) { pickerOpen = false; cancel() }
    }
    override fun cancel() {
        val job = rendering
        rendering = null
        job?.completion?.finished(false)
        val request = pending
        pending = null
        request?.bytes?.fill(0)
        request?.completion?.finished(false)
    }
    override fun onDestroy(owner: LifecycleOwner) { cancel() }
}
