package online.krishansir.shared.auth

import kotlinx.serialization.json.*

internal data class TeacherScope(val id: String, val classLevel: String, val subject: String, val workType: String)
internal data class ApprovedTeacher(val employeeId: String, val displayName: String, val scopes: List<TeacherScope>)

/** Display-only projection of an authenticated teacher_v2_snapshot.
 * Never grant API permissions from this projection; every RPC must enforce them.
 */
internal object TeacherAccessContract {
    private val classes = (6..12).map { it.toString() }.toSet()
    private val examScope = Regex("^exam:[a-z0-9][a-z0-9-]{0,62}$")
    private val subjects = setOf("Hindi", "English", "Sanskrit", "Punjabi", "Urdu", "Bengali", "Gujarati",
        "Marathi", "Tamil", "Telugu", "Kannada", "Malayalam", "Odia", "Assamese", "French", "German",
        "Spanish", "Arabic", "Persian", "Mathematics", "Science", "Social Science",
        "Physics", "Chemistry", "Biology", "Computer Science", "Political Science", "History", "Geography",
        "Economics", "Accountancy", "Business Studies", "Psychology", "Physical Education", "Fine Arts", "Other")
    private val work = setOf("materials.draft", "materials.review", "assessment.draft", "result.review")
    internal val uuid = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

    private fun JsonObject.string(key: String): String? =
        (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull

    fun approved(snapshot: JsonElement, authenticatedUserId: String): ApprovedTeacher? {
        if (!uuid.matches(authenticatedUserId)) return null
        val row = snapshot as? JsonObject ?: return null
        if (row.string("user_id") != authenticatedUserId || row.string("status") != "approved" ||
            (row["archived_at"] != null && row["archived_at"] != JsonNull) ||
            (row["archive_kind"] != null && row["archive_kind"] != JsonNull)) return null
        val employee = row.string("employee_id")?.takeIf { Regex("^KSOL-T-[A-Z0-9]{8,16}$").matches(it) } ?: return null
        val name = row.string("display_name")?.takeIf { it.isNotBlank() && it.length <= 200 } ?: return null
        val assignments = row["assignments"] as? JsonArray ?: return null
        val scopes = mutableListOf<TeacherScope>()
        val ids = mutableSetOf<String>()
        for (entry in assignments) {
            val item = entry as? JsonObject ?: return null
            val id = item.string("id")?.takeIf { uuid.matches(it) } ?: return null
            if (!ids.add(id)) return null
            val level = item.string("class_level")?.takeIf { it in classes || examScope.matches(it) } ?: return null
            val subject = item.string("subject")?.takeIf { it in subjects } ?: return null
            val kind = item.string("work_type")?.takeIf { it in work } ?: return null
            when (item.string("status")) {
                "active" -> scopes.add(TeacherScope(id, level, subject, kind))
                "revoked" -> Unit
                else -> return null
            }
        }
        return ApprovedTeacher(employee, name, scopes.toList())
    }
}
