package online.krishansir.shared.results

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.compose.resources.decodeToImageBitmap

/** Public platform bridge, no network, no stored PDF. Only called by the result preview. */
interface NativePdfRasterizer {
    fun rasterize(pdf: ByteArray, index: Int): NativePdfRaster?
}
class NativePdfRaster(val png: ByteArray, val pageCount: Int)

internal class RasterizedPdfRenderer(private val native: NativePdfRasterizer) : ResultPdfRenderer {
    override suspend fun render(bytes: ByteArray, index: Int): ResultPdfPage? = withContext(Dispatchers.Default) {
        if (index < 0 || bytes.size !in 8..10485760 ||
            !bytes.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray())) return@withContext null
        try {
            val output = native.rasterize(bytes,index) ?: return@withContext null
            try {
                if(output.pageCount !in 1..1000 || index >= output.pageCount ||
                    output.png.size !in 8..8000000) return@withContext null
                val bitmap = output.png.decodeToImageBitmap()
                if(bitmap.width !in 1..4096 || bitmap.height !in 1..4096 ||
                    bitmap.width.toLong()*bitmap.height > 12000000L) return@withContext null
                ResultPdfPage(bitmap,output.pageCount)
            } finally { output.png.fill(0) }
        } catch(e: CancellationException) { throw e }
          catch(_: Exception) { null }
    }
}
