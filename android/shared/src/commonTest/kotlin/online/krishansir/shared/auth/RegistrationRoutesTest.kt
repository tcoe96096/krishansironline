package online.krishansir.shared.auth

import kotlin.test.*

class RegistrationRoutesTest {
    @Test fun roleRoutesAreFixedFirstPartyHttps() {
        assertEquals("https://krishansir.online/student-dashboard/",RegistrationRoutes.forRole(true))
        assertEquals("https://krishansir.online/teacher-registration/",RegistrationRoutes.forRole(false))
    }
}
