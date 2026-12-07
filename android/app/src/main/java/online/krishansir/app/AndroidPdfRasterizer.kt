package online.krishansir.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import online.krishansir.shared.results.NativePdfRaster
import online.krishansir.shared.results.NativePdfRasterizer
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** PdfRenderer requires a seekable descriptor. Unlink the app-private temporary file before rendering. */
class AndroidPdfRasterizer(context: Context) : NativePdfRasterizer {
    private val cache = context.applicationContext.cacheDir
    override fun rasterize(pdf: ByteArray, index: Int): NativePdfRaster? {
        if(pdf.size !in 8..10485760 || index < 0) return null
        val temporary = File.createTempFile("ksol-private-result-", ".pdf", cache)
        try {
            temporary.writeBytes(pdf)
            val descriptor = ParcelFileDescriptor.open(temporary,ParcelFileDescriptor.MODE_READ_ONLY)
            if(!temporary.delete()) { descriptor.close(); return null }
            val renderer = try { PdfRenderer(descriptor) }
                catch(e: Exception) { descriptor.close(); throw e }
            renderer.use { document ->
                if(document.pageCount !in 1..1000 || index >= document.pageCount) return null
                document.openPage(index).use { page ->
                    if(page.width <= 0 || page.height <= 0) return null
                    val scale = min(3.0,1800.0/max(page.width,page.height))
                    val width = (page.width*scale).roundToInt().coerceAtLeast(1)
                    val height = (page.height*scale).roundToInt().coerceAtLeast(1)
                    val bitmap = Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
                    try {
                        bitmap.eraseColor(Color.WHITE)
                        page.render(bitmap,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        val output = ByteArrayOutputStream()
                        if(!bitmap.compress(Bitmap.CompressFormat.PNG,100,output) || output.size() > 8000000) return null
                        return NativePdfRaster(output.toByteArray(),document.pageCount)
                    } finally { bitmap.recycle() }
                }
            }
        } catch(_: Exception) { return null }
        finally { temporary.delete() }
    }
}
