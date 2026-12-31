package online.krishansir.shared.auth

object StudentLoginContract {
    private val realEmailPattern = Regex("^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}$")
    private val syntheticDomain = "@login.krishansir.online"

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
        return "student." + normalized.filter { it in '0'..'9' } + syntheticDomain
    }

    fun normalizeIndianMobileOrNull(identifier: String): String? {
        val value = identifier.trim().replace(Regex("[\\s()-]"), "")
        val normalized = when {
            Regex("^\\d{10}$").matches(value) -> "+91$value"
            value.startsWith("0091") -> "+" + value.drop(2)
            else -> value
        }
        return normalized.takeIf { Regex("^\\+91[6-9]\\d{9}$").matches(it) }
    }

    fun isSyntheticEmail(email: String): Boolean =
        email.trim().lowercase().endsWith(syntheticDomain)

    fun isRecoverableEmail(identifier: String): Boolean {
        val address = identifier.trim().lowercase()
        return address.length in 5..254 &&
            realEmailPattern.matches(address) &&
            !isSyntheticEmail(address)
    }

    fun isValidEmail(identifier: String): Boolean {
        val address = identifier.trim().lowercase()
        return address.length in 5..254 &&
            realEmailPattern.matches(address) &&
            !isSyntheticEmail(address)
    }

    fun isActive(approvalStatus: String?, accountStatus: String?, deletedAt: String?): Boolean =
        approvalStatus == "approved" && accountStatus == "active" && deletedAt == null
}

/** Shared password rules matching KSOL website AuthContext.tsx and Supabase bcrypt limits. */
object StudentPasswordPolicy {
    const val MIN_LENGTH = 8
    const val MAX_UTF8_BYTES = 72

    fun hasMinLength(password: String): Boolean = password.length >= MIN_LENGTH
    fun withinByteLimit(password: String): Boolean = password.encodeToByteArray().size <= MAX_UTF8_BYTES
    fun hasLetter(password: String): Boolean = password.any { it in 'a'..'z' || it in 'A'..'Z' }
    fun hasDigit(password: String): Boolean = password.any { it in '0'..'9' }
    fun isAcceptable(password: String): Boolean =
        hasMinLength(password) && withinByteLimit(password) && hasLetter(password) && hasDigit(password)
}

