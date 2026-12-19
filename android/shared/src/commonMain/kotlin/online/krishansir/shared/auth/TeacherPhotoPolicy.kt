package online.krishansir.shared.auth

/** Reject oversized images before native bitmap decoding. Only normalized still WebP. */
internal object TeacherPhotoPolicy {
    const val MAX_BYTES=3*1024*1024
    fun accepts(b: ByteArray): Boolean {
        if(b.size !in 30..MAX_BYTES) return false
        fun tag(i:Int,s:String)=s.indices.all { b[i+it].toInt()==s[it].code }
        fun u(i:Int)=b[i].toInt() and 255
        fun n24(i:Int)=u(i)+(u(i+1) shl 8)+(u(i+2) shl 16)
        fun n32(i:Int)=n24(i).toLong()+(u(i+3).toLong() shl 24)
        if(!tag(0,"RIFF") || !tag(8,"WEBP") || n32(4)!=b.size.toLong()-8) return false
        if(n32(16)>b.size.toLong()-20) return false
        val dimensions=when {
            tag(12,"VP8X") -> {
                if(n32(16)!=10L || (u(20) and 2)!=0) return false
                (1+n24(24)) to (1+n24(27))
            }
            tag(12,"VP8L") -> {
                if(n32(16)<5 || u(20)!=47) return false
                (1+(u(21) or ((u(22) and 63) shl 8))) to
                    (1+((u(22) shr 6) or (u(23) shl 2) or ((u(24) and 15) shl 10)))
            }
            tag(12,"VP8 ") -> {
                if(n32(16)<10 || u(23)!=157 || u(24)!=1 || u(25)!=42) return false
                ((u(26) or (u(27) shl 8)) and 16383) to ((u(28) or (u(29) shl 8)) and 16383)
            }
            else -> return false
        }
        return dimensions.first in 1..1024 && dimensions.second in 1..1024
    }
}
