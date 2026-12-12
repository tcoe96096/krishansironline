package online.krishansir.app

import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import online.krishansir.shared.results.NativePdfExporter
import online.krishansir.shared.results.NativeStudyExporter
import online.krishansir.shared.results.NativePdfExportCompletion

/** Explicit Android Storage Access Framework save. No broad storage permission. */
class AndroidPdfExporter(private val activity: ComponentActivity) : NativePdfExporter, NativeStudyExporter, DefaultLifecycleObserver {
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
    init { activity.lifecycle.addObserver(this) }
    override fun exportStudy(bytes:ByteArray,format:String,completion:NativePdfExportCompletion) {
        val target=when(format){"pdf"->launcher;"pptx"->pptx;"docx"->docx;else->null}
        val valid=bytes.size in 8..20971520 && when(format){
            "pdf"->bytes.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray())
            "pptx","docx"->bytes.copyOfRange(0,4).contentEquals(byteArrayOf(80,75,3,4))
            else->false
        }
        if(pickerOpen||writing||pending!=null||target==null||!valid){completion.finished(false);return}
        pending=Pending(bytes.copyOf(),completion);pickerOpen=true
        try{target.launch("KSOL-Study-Material."+format)}catch(_:Exception){pickerOpen=false;cancel()}
    }
    override fun export(pdf: ByteArray, completion: NativePdfExportCompletion) {
        if(pickerOpen || writing || pending != null || pdf.size !in 8..10485760 ||
            !pdf.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray())) {
            completion.finished(false); return
        }
        pending = Pending(pdf.copyOf(),completion)
        pickerOpen = true
        try { launcher.launch("KSOL-Official-Scorecard.pdf") }
        catch(_: Exception) { pickerOpen = false; cancel() }
    }
    override fun cancel() {
        val request = pending
        pending = null
        request?.bytes?.fill(0)
        request?.completion?.finished(false)
    }
    override fun onDestroy(owner: LifecycleOwner) { cancel() }
}
