package online.krishansir.shared.auth

import kotlin.test.*

class StudentLoginContractTest {
    @Test fun mobileAliasesMatchWebsite() {
        listOf("9876543210", "+91 98765-43210", "00919876543210").forEach {
            assertEquals("student.919876543210@login.krishansir.online", StudentLoginContract.emailFor(it))
        }
    }
    @Test fun emailAndInvalidInput() {
        assertEquals("student@example.com", StudentLoginContract.emailFor(" Student@Example.com "))
        assertFailsWith<IllegalArgumentException> { StudentLoginContract.emailFor("1234567890") }
        assertFailsWith<IllegalArgumentException> { StudentLoginContract.emailFor("a@") }
    }
    @Test fun lifecycleFailsClosed() {
        assertTrue(StudentLoginContract.isActive("approved", "active", null))
        assertFalse(StudentLoginContract.isActive("pending", "active", null))
        assertFalse(StudentLoginContract.isActive("approved", "suspended", null))
        assertFalse(StudentLoginContract.isActive("approved", "active", "deleted"))
        assertFalse(StudentLoginContract.isActive(null, null, null))
    }
}
