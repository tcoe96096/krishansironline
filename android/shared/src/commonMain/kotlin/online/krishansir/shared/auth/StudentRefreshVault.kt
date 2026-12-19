package online.krishansir.shared.auth

import kotlinx.serialization.json.*

/** Platform bridge for encrypted, device-local opaque refresh data only.
 * Empty string means missing; null means read failure. Writes/clears report success.
 * Never implement this using plain preferences or cloud-backed storage.
 */
interface StudentRefreshVault {
    fun readEncoded(): String?
    fun writeEncoded(value: String): Boolean
    fun clearEncoded(): Boolean
}

internal class VaultStudentRefreshStore(private val vault: StudentRefreshVault) : StudentRefreshStore {
    override fun read(): StudentRefreshCredential? {
        val raw = checkNotNull(vault.readEncoded())
        if (raw.isEmpty()) return null
        require(raw.length <= 32768 && raw.encodeToByteArray().size <= 32768)
        val row = Json.parseToJsonElement(raw).jsonObject
        require(row.keys == setOf("version", "project", "user", "refresh"))
        require(row["version"] == JsonPrimitive(1))
        fun field(key: String): String =
            (row[key] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: error("Invalid credential")
        return StudentRefreshCredential(field("project"), field("user"), field("refresh")).also { validate(it) }
    }

    override fun write(credential: StudentRefreshCredential) {
        validate(credential)
        val encoded = buildJsonObject {
            put("version", 1)
            put("project", credential.projectUrl)
            put("user", credential.userId)
            put("refresh", credential.token)
        }.toString()
        require(encoded.encodeToByteArray().size <= 32768)
        check(vault.writeEncoded(encoded))
    }

    override fun clear() { check(vault.clearEncoded()) }

    private fun validate(credential: StudentRefreshCredential) {
        require(Regex("^https://[a-z0-9]+\\.supabase\\.co$").matches(credential.projectUrl))
        require(TeacherAccessContract.uuid.matches(credential.userId))
        require(credential.token.isNotBlank() && credential.token.length <= 16384 &&
            credential.token.none { it.isWhitespace() || it.isISOControl() })
    }
}
