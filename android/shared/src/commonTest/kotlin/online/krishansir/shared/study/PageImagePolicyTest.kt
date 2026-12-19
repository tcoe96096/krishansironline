package online.krishansir.shared.study

import kotlin.test.*

class PageImagePolicyTest {
    private fun header(width: Int, height: Int): ByteArray {
        val result = ByteArray(33)
        byteArrayOf(-119,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82).copyInto(result)
        fun put(offset: Int, n: Int) {
            for(i in 0..3) result[offset+i] = (n ushr (24-i*8)).toByte()
        }
        put(16,width); put(20,height)
        return result
    }
    @Test fun validatesPngEnvelopeAndDimensions() {
        assertTrue(PageImagePolicy.accepts(header(1920,1080)))
        assertFalse(PageImagePolicy.accepts(header(50000,50000)))
        assertFalse(PageImagePolicy.accepts(header(0,100)))
        assertFalse(PageImagePolicy.accepts("not png".encodeToByteArray()))
    }
}
