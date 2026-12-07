package online.krishansir.shared.auth

object StudentLoginContract {
    fun emailFor(identifier: String): String {
        val input = identifier.trim()
        if ('@' in input) {
            require(Regex("^[^\\s@]+@[^\\s@]+$").matches(input)) { "Enter a valid email address." }
            return input.lowercase()
        }
        val value = input.replace(Regex("[\\s()-]"), "")
        val normalized = when {
            Regex("^\\d{10}$").matches(value) -> "+91$value"
            value.startsWith("0091") -> "+" + value.drop(2)
            else -> value
        }
        require(Regex("^\\+91[6-9]\\d{9}$").matches(normalized)) { "Enter a valid Indian mobile number." }
        return "student." + normalized.filter { it in '0'..'9' } + "@login.krishansir.online"
    }

    fun isActive(approvalStatus: String?, accountStatus: String?, deletedAt: String?): Boolean =
        approvalStatus == "approved" && accountStatus == "active" && deletedAt == null
}
