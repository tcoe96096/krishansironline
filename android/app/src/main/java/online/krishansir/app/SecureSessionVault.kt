package online.krishansir.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import online.krishansir.shared.auth.StudentRefreshVault
import java.io.File
import java.io.FileNotFoundException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Independent lesson keys and files never share the login credential namespace. */
internal class SecureSessionVault(context: Context, lessonKey: String? = null) : StudentRefreshVault {
    private val file = AtomicFile(File(context.applicationContext.noBackupFilesDir, if (lessonKey == null) "ksol-student-session-v1" else "ksol-video-$lessonKey"))
    private val alias = if (lessonKey == null) "ksol.student.session.v1" else "ksol.video.v1.$lessonKey"
    private val store get() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    private val aad = alias.toByteArray(Charsets.UTF_8)

    private fun key(create: Boolean): SecretKey? {
        val existing = store.getKey(alias, null) as? SecretKey
        if (existing != null || !create) return existing
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build())
        }.generateKey()
    }

    override fun readEncoded(): String? = try {
        val bytes = read()
        if (bytes == null) "" else try {
            require(bytes.isNotEmpty())
            bytes.decodeToString(throwOnInvalidSequence = true)
        } finally { bytes.fill(0) }
    } catch (_: Exception) { null }

    override fun writeEncoded(value: String): Boolean = try {
        val bytes = value.encodeToByteArray()
        try { write(bytes); true } finally { bytes.fill(0) }
    } catch (_: Exception) { false }

    override fun clearEncoded(): Boolean = try { clear(); true } catch (_: Exception) { false }

    /** Opaque device-local bytes only, never a password. Caller must clear input buffers. */
    @Synchronized
    fun write(value: ByteArray) {
        require(value.isNotEmpty() && value.size <= 32768)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, checkNotNull(key(true)))
        cipher.updateAAD(aad)
        val iv = cipher.iv
        check(iv.size == 12)
        val encrypted = cipher.doFinal(value)
        val stream = file.startWrite()
        try {
            stream.write(byteArrayOf(1))
            stream.write(iv)
            stream.write(encrypted)
            file.finishWrite(stream)
        } catch (e: Exception) {
            file.failWrite(stream)
            throw e
        }
    }

    /** Missing state is null; corruption or key failure throws, never unlocks a session. */
    @Synchronized
    fun read(): ByteArray? {
        val inputStream = try { file.openRead() } catch (e: FileNotFoundException) {
            val base = file.baseFile
            if (base.exists() || File(base.path + ".bak").exists() || File(base.path + ".new").exists()) throw e
            return null
        }
        val bytes = inputStream.use { input ->
            val result = ByteArray(1 + 12 + 32768 + 16 + 1)
            var offset = 0
            while (offset < result.size) {
                val count = input.read(result, offset, result.size - offset)
                if (count < 0) break
                offset += count
            }
            require(offset < result.size)
            result.copyOf(offset)
        }
        require(bytes.size >= 30 && bytes[0] == 1.toByte())
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, checkNotNull(key(false)), GCMParameterSpec(128, bytes.copyOfRange(1, 13)))
        cipher.updateAAD(aad)
        return cipher.doFinal(bytes, 13, bytes.size - 13)
    }

    /** Destroy key before deleting ciphertext; callers must handle any failure. */
    @Synchronized
    fun clear() {
        store.deleteEntry(alias)
        file.delete()
        val base = file.baseFile
        check(!base.exists() && !File(base.path + ".bak").exists() && !File(base.path + ".new").exists())
    }
}

internal class AndroidLessonStorage(private val context: Context) : online.krishansir.shared.LessonStorage {
    private fun vault(owner: String): SecureSessionVault {
        val key = java.security.MessageDigest.getInstance("SHA-256").digest(owner.encodeToByteArray())
            .joinToString("") { "%02x".format(it.toInt() and 255) }
        return SecureSessionVault(context, key)
    }
    override fun readLessons(owner: String) = vault(owner).readEncoded()
    override fun writeLessons(owner: String, value: String): Boolean {
        val target = vault(owner)
        return if (value.isEmpty()) target.clearEncoded() else target.writeEncoded(value)
    }
}
