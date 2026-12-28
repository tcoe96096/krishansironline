package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import kotlin.test.*

class StudentSessionControllerTest {
    private val id = "11111111-1111-4111-8111-111111111111"
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")

    @Test fun accountSwitchClearsOldSessionEvenWhenRevocationFails() = runTest {
        var requests = 0
        var logouts = 0
        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> {
                    requests++
                    if (requests == 1) respond("""{"access_token":"fixture","expires_in":3600,"user":{"id":"$id"}}""")
                    else respond("", HttpStatusCode.Unauthorized)
                }
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                "/auth/v1/logout" -> { logouts++; respond("", HttpStatusCode.InternalServerError) }
                else -> error("Unexpected request")
            }
        }
        val client = StudentAuthClient(config, engine)
        try {
            val controller = StudentSessionController(client)
            controller.signIn("9876543210", "fixture")
            assertEquals(StudentSessionState.SignedIn, controller.state.value)
            assertTrue(controller.hasUnexpiredSession())
            controller.signIn("9876543211", "fixture")
            assertEquals(StudentSessionState.Rejected, controller.state.value)
            assertFalse(controller.hasUnexpiredSession())
            assertEquals(1, logouts)
        } finally { client.close() }
    }

    @Test fun successfulAccountSwitchInvalidatesOldHandleAndStoresOnlyNewCredential() = runTest {
        val other = "22222222-2222-4222-8222-222222222222"
        val store = FixtureStore()
        var loginCount = 0
        var logoutCount = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> {
                    loginCount++
                    val who = if (loginCount == 1) id else other
                    respond("""{"access_token":"access-$loginCount","refresh_token":"refresh-$loginCount","expires_in":3600,"user":{"id":"$who"}}""")
                }
                "/rest/v1/student_profiles" -> {
                    val who = if (loginCount == 1) id else other
                    respond("""[{"user_id":"$who","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                }
                "/auth/v1/logout" -> { logoutCount++; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client, refreshStore = store)
            controller.signIn("9876543210", "fixture")
            val old = assertNotNull(controller.verifiedSession())
            assertEquals(id, old.userId)
            controller.signIn("9876543211", "fixture")
            val current = assertNotNull(controller.verifiedSession())
            assertEquals(StudentSessionState.SignedIn, controller.state.value)
            assertTrue(old.isExpired())
            assertFalse(current.isExpired())
            assertEquals(other, current.userId)
            assertEquals("refresh-2", store.credential?.token)
            assertEquals(1, logoutCount)
        } finally { client.close() }
    }

    @Test fun staleRefreshCannotRevalidateOrLogoutReplacementAccount() = runTest {
        val other = "22222222-2222-4222-8222-222222222222"
        var loginCount = 0
        var userChecks = 0
        var logoutCount = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> {
                    loginCount++
                    val who = if (loginCount == 1) id else other
                    respond("""{"access_token":"access-$loginCount","expires_in":3600,"user":{"id":"$who"}}""")
                }
                "/auth/v1/user" -> { userChecks++; respond("""{"id":"$other"}""") }
                "/rest/v1/student_profiles" -> {
                    val who = if (loginCount == 1) id else other
                    respond("""[{"user_id":"$who","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                }
                "/auth/v1/logout" -> { logoutCount++; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client)
            controller.signIn("9876543210", "fixture")
            val old = assertNotNull(controller.verifiedSession())
            controller.signIn("9876543211", "fixture")
            val replacement = assertNotNull(controller.verifiedSession())
            assertFalse(controller.refreshIfCurrent(old))
            assertEquals(0, userChecks)
            assertEquals(1, logoutCount)
            assertTrue(replacement === controller.verifiedSession())
            assertEquals(other, replacement.userId)
            assertTrue(controller.refreshIfCurrent(replacement))
            assertEquals(1, userChecks)
            assertEquals(1, logoutCount)
        } finally { client.close() }
    }

    @Test fun refreshRejectsSuspendedStudentAndInvalidatesHandle() = runTest {
        var active = true
        var logouts = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fixture","expires_in":3600,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> respond("""{"id":"$id"}""")
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"${if (active) "active" else "suspended"}","deleted_at":null}]""")
                "/auth/v1/logout" -> { logouts++; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client)
            controller.signIn("9876543210", "fixture")
            val handle = assertNotNull(controller.verifiedSession())
            assertTrue(controller.refresh())
            active = false
            assertFalse(controller.refresh())
            assertTrue(handle.isExpired())
            assertFalse(controller.hasUnexpiredSession())
            assertEquals(1, logouts)
        } finally { client.close() }
    }

    @Test fun missingExpiryFailsClosed() = runTest {
        var revoked = false
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fixture","user":{"id":"$id"}}""")
                "/auth/v1/logout" -> { revoked = true; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client)
            controller.signIn("9876543210", "fixture")
            assertEquals(StudentSessionState.Rejected, controller.state.value)
            assertFalse(controller.hasUnexpiredSession())
            assertTrue(revoked)
        } finally { client.close() }
    }

    @Test fun restoreExchangesCredentialAndRevalidatesExactStudent() = runTest {
        var calls = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            calls++
            when (request.url.encodedPath) {
                "/auth/v1/token" -> {
                    assertEquals("refresh_token", request.url.parameters["grant_type"])
                    respond("""{"access_token":"fresh-access","refresh_token":"fresh-refresh","expires_in":3600,"user":{"id":"$id"}}""")
                }
                "/auth/v1/user" -> {
                    assertEquals("Bearer fresh-access", request.headers[HttpHeaders.Authorization])
                    respond("""{"id":"$id"}""")
                }
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                else -> error("Unexpected request")
            }
        })
        try {
            val result = assertIs<StudentSignInResult.Verified>(
                client.restore(StudentRefreshCredential(config.projectUrl, id, "old-refresh")))
            assertEquals(id, result.session.userId)
            assertEquals("fresh-refresh", result.session.refreshCredential?.token)
            assertFalse(result.session.isExpired())
            assertEquals(3, calls)
        } finally { client.close() }
    }

    @Test fun restoreDeniesForeignIdentityAndRevokesIssuedToken() = runTest {
        var logouts = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fresh-access","refresh_token":"fresh-refresh","expires_in":3600,"user":{"id":"22222222-2222-4222-8222-222222222222"}}""")
                "/auth/v1/logout" -> { logouts++; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            assertEquals(StudentSignInResult.Rejected,
                client.restore(StudentRefreshCredential(config.projectUrl, id, "old-refresh")))
            assertEquals(1, logouts)
        } finally { client.close() }
    }

    @Test fun restoreVerificationOutageIsUnavailableAndNeverPublishesSession() = runTest {
        for (failedPath in listOf("/auth/v1/user", "/rest/v1/student_profiles")) {
            var revoked = 0
            val client = StudentAuthClient(config, MockEngine { request ->
                when (request.url.encodedPath) {
                    "/auth/v1/token" -> respond("""{"access_token":"fresh","refresh_token":"rotated","expires_in":3600,"user":{"id":"$id"}}""")
                    "/auth/v1/user" -> if (failedPath == request.url.encodedPath) respond("", HttpStatusCode.ServiceUnavailable) else respond("""{"id":"$id"}""")
                    "/rest/v1/student_profiles" -> respond("", HttpStatusCode.ServiceUnavailable)
                    "/auth/v1/logout" -> { revoked++; respond("", HttpStatusCode.NoContent) }
                    else -> error("Unexpected request")
                }
            })
            try {
                val result = client.restore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
                assertEquals(StudentSignInResult.Unavailable, result)
                assertEquals(1, revoked)
            } finally { client.close() }
        }
    }

    @Test fun controllerKeepsExistingCredentialWhenRestoreVerificationIsUnavailable() = runTest {
        val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
        var revoked = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fresh","refresh_token":"rotated","expires_in":3600,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> respond("", HttpStatusCode.ServiceUnavailable)
                "/auth/v1/logout" -> { revoked++; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client, refreshStore = store)
            assertFalse(controller.restoreStoredSession())
            assertEquals(StudentSessionState.Unavailable, controller.state.value)
            assertNull(controller.verifiedSession())
            assertEquals("old-refresh", store.credential?.token)
            assertEquals(1, revoked)
        } finally { client.close() }
    }

    @Test fun controllerClearsStoredCredentialOnDefinitiveRestoreDenial() = runTest {
        for (failedPath in listOf("/auth/v1/token", "/auth/v1/user", "/rest/v1/student_profiles")) {
            val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
            var revoked = 0
            val client = StudentAuthClient(config, MockEngine { request ->
                when (request.url.encodedPath) {
                    "/auth/v1/token" -> if (failedPath == request.url.encodedPath)
                        respond("", HttpStatusCode.Unauthorized)
                    else respond("""{"access_token":"fresh","refresh_token":"rotated","expires_in":3600,"user":{"id":"$id"}}""")
                    "/auth/v1/user" -> if (failedPath == request.url.encodedPath)
                        respond("", HttpStatusCode.Forbidden) else respond("""{"id":"$id"}""")
                    "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"suspended","deleted_at":null}]""")
                    "/auth/v1/logout" -> { revoked++; respond("", HttpStatusCode.NoContent) }
                    else -> error("Unexpected request")
                }
            })
            try {
                val controller = StudentSessionController(client, refreshStore = store)
                assertFalse(controller.restoreStoredSession())
                assertEquals(StudentSessionState.Rejected, controller.state.value)
                assertNull(controller.verifiedSession())
                assertNull(store.credential)
                assertEquals(if (failedPath == "/auth/v1/token") 0 else 1, revoked)
            } finally { client.close() }
        }
    }

    @Test fun controllerNeverPublishesOrStoresCredentialForForeignRestoredIdentity() = runTest {
        val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
        var revoked = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"foreign-access","refresh_token":"foreign-refresh","expires_in":3600,"user":{"id":"22222222-2222-4222-8222-222222222222"}}""")
                "/auth/v1/logout" -> { revoked++; respond("", HttpStatusCode.NoContent) }
                else -> error("Foreign identity must not reach profile verification")
            }
        })
        try {
            val controller = StudentSessionController(client, refreshStore = store)
            assertFalse(controller.restoreStoredSession())
            assertEquals(StudentSessionState.Rejected, controller.state.value)
            assertNull(controller.verifiedSession())
            assertNull(store.credential)
            assertEquals(1, revoked)
        } finally { client.close() }
    }

    @Test fun failedRevocationDoesNotConvertVerificationOutageIntoAccessOrRejection() = runTest {
        for (logoutStatus in listOf(HttpStatusCode.ServiceUnavailable, HttpStatusCode.Unauthorized)) {
            val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
            var logoutCalls = 0
            val client = StudentAuthClient(config, MockEngine { request ->
                when (request.url.encodedPath) {
                    "/auth/v1/token" -> respond("""{"access_token":"fresh","refresh_token":"rotated","expires_in":3600,"user":{"id":"$id"}}""")
                    "/auth/v1/user" -> respond("", HttpStatusCode.ServiceUnavailable)
                    "/auth/v1/logout" -> { logoutCalls++; respond("", logoutStatus) }
                    else -> error("Unexpected request")
                }
            })
            try {
                val controller = StudentSessionController(client, refreshStore = store)
                assertFalse(controller.restoreStoredSession())
                assertEquals(StudentSessionState.Unavailable, controller.state.value)
                assertNull(controller.verifiedSession())
                assertEquals("old-refresh", store.credential?.token)
                assertEquals(1, logoutCalls)
            } finally { client.close() }
        }
    }

    @Test fun restoreRejectsForeignEnvironmentWithoutNetwork() = runTest {
        val client = StudentAuthClient(config, MockEngine { error("No request allowed") })
        try {
            assertEquals(StudentSignInResult.Rejected,
                client.restore(StudentRefreshCredential("https://foreign.supabase.co", id, "old-refresh")))
        } finally { client.close() }
    }

    @Test fun restoreRejectsSuspendedProfileAndRevokesIssuedToken() = runTest {
        var logouts = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fresh-access","refresh_token":"fresh-refresh","expires_in":3600,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> respond("""{"id":"$id"}""")
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"suspended","deleted_at":null}]""")
                "/auth/v1/logout" -> { logouts++; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            assertEquals(StudentSignInResult.Rejected,
                client.restore(StudentRefreshCredential(config.projectUrl, id, "old-refresh")))
            assertEquals(1, logouts)
        } finally { client.close() }
    }

    private class FixtureStore(var credential: StudentRefreshCredential? = null) : StudentRefreshStore {
        var failWrite = false
        var failClear = false
        override fun read() = credential
        override fun write(credential: StudentRefreshCredential) {
            if (failWrite) error("fixture write failed")
            this.credential = credential
        }
        override fun clear() {
            if (failClear) error("fixture clear failed")
            credential = null
        }
    }

    @Test fun storedSessionRotatesBeforeAccessAndLogoutClearsIt() = runTest {
        val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fresh-access","refresh_token":"fresh-refresh","expires_in":3600,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> respond("""{"id":"$id"}""")
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                "/auth/v1/logout" -> respond("", HttpStatusCode.NoContent)
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client, refreshStore = store)
            assertFalse(controller.hasUnexpiredSession())
            assertTrue(controller.restoreStoredSession())
            assertEquals("fresh-refresh", store.credential?.token)
            assertTrue(controller.hasUnexpiredSession())
            val handle = assertNotNull(controller.verifiedSession())
            assertTrue(controller.signOut())
            assertNull(store.credential)
            assertTrue(handle.isExpired())
        } finally { client.close() }
    }

    @Test fun temporaryRestoreOutagePreservesCredentialWithoutGrantingAccess() = runTest {
        val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
        var offline = true
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> if (offline) respond("", HttpStatusCode.ServiceUnavailable)
                    else respond("""{"access_token":"fresh-access","refresh_token":"fresh-refresh","expires_in":3600,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> respond("""{"id":"$id"}""")
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                "/auth/v1/logout" -> respond("", HttpStatusCode.NoContent)
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client, refreshStore = store)
            assertFalse(controller.restoreStoredSession())
            assertEquals(StudentSessionState.Unavailable, controller.state.value)
            assertNull(controller.verifiedSession())
            assertEquals("old-refresh", store.credential?.token)
            offline = false
            assertTrue(controller.restoreStoredSession())
            assertEquals("fresh-refresh", store.credential?.token)
            assertTrue(controller.hasUnexpiredSession())
        } finally { client.close() }
    }

    @Test fun failedRotationNeverPublishesRestoredSession() = runTest {
        val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
        store.failWrite = true
        var logouts = 0
        val client = StudentAuthClient(config, MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fresh-access","refresh_token":"fresh-refresh","expires_in":3600,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> respond("""{"id":"$id"}""")
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                "/auth/v1/logout" -> { logouts++; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = StudentSessionController(client, refreshStore = store)
            assertFalse(controller.restoreStoredSession())
            assertEquals(StudentSessionState.Unavailable, controller.state.value)
            assertNull(controller.verifiedSession())
            assertNull(store.credential)
            assertEquals(1, logouts)
        } finally { client.close() }
    }

    @Test fun failedStoreClearBlocksAccountSwitchAndNetwork() = runTest {
        val store = FixtureStore(StudentRefreshCredential(config.projectUrl, id, "old-refresh"))
        store.failClear = true
        val client = StudentAuthClient(config, MockEngine { error("No request allowed") })
        try {
            val controller = StudentSessionController(client, refreshStore = store)
            controller.signIn("9876543210", "fixture")
            assertEquals(StudentSessionState.Unavailable, controller.state.value)
            assertFalse(controller.restoreStoredSession())
            assertFalse(controller.hasUnexpiredSession())
            assertFalse(controller.signOut())
        } finally { client.close() }
    }

    @Test fun periodicRenewalPreservesAnOpenExamHandleAndRotatesTheVault() = runTest {
        val store=FixtureStore()
        var unavailable=false
        var logouts=0
        val client=StudentAuthClient(config,MockEngine { request ->
            when(request.url.encodedPath){
                "/auth/v1/token" -> if(request.url.parameters["grant_type"]=="refresh_token")
                    respond("""{"access_token":"restored","refresh_token":"rotated","expires_in":3600,"user":{"id":"$id"}}""")
                    else respond("""{"access_token":"fixture","refresh_token":"initial","expires_in":120,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> if(unavailable) respond("",HttpStatusCode.ServiceUnavailable) else respond("""{"id":"$id"}""")
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                "/auth/v1/logout" -> {logouts++;respond("",HttpStatusCode.NoContent)}
                else -> error("Unexpected request")
            }
        })
        try{
            val controller=StudentSessionController(client,refreshStore=store)
            controller.signIn("9876543210","fixture")
            val old=assertNotNull(controller.verifiedSession())
            assertTrue(controller.refreshIfCurrent(old))
            assertTrue(old === controller.verifiedSession())
            assertEquals("restored",old.accessToken)
            assertEquals("rotated",store.credential?.token)
            assertFalse(old.renewalDue())
            assertEquals(0,logouts)
            assertTrue(controller.signOut())
            assertTrue(old.isExpired())
            assertFalse(controller.refreshIfCurrent(old))
        } finally { client.close() }
    }

    @Test fun temporaryRevalidationOutageBlocksAccessButAllowsExplicitSecureRestore() = runTest {
        val store=FixtureStore()
        var unavailable=false
        var logouts=0
        val client=StudentAuthClient(config,MockEngine { request ->
            when(request.url.encodedPath){
                "/auth/v1/token" -> if(request.url.parameters["grant_type"]=="refresh_token")
                    respond("""{"access_token":"restored","refresh_token":"rotated","expires_in":3600,"user":{"id":"$id"}}""")
                    else respond("""{"access_token":"fixture","refresh_token":"initial","expires_in":3600,"user":{"id":"$id"}}""")
                "/auth/v1/user" -> if(unavailable) respond("",HttpStatusCode.ServiceUnavailable) else respond("""{"id":"$id"}""")
                "/rest/v1/student_profiles" -> respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                "/auth/v1/logout" -> {logouts++;respond("",HttpStatusCode.NoContent)}
                else -> error("Unexpected request")
            }
        })
        try{
            val controller=StudentSessionController(client,refreshStore=store)
            controller.signIn("9876543210","fixture")
            val old=assertNotNull(controller.verifiedSession())
            unavailable=true
            assertFalse(controller.refresh())
            assertEquals(StudentSessionState.Unavailable,controller.state.value)
            assertTrue(old.isExpired())
            assertNull(controller.verifiedSession())
            assertEquals("initial",store.credential?.token)
            assertEquals(0,logouts)
            unavailable=false
            assertTrue(controller.restoreStoredSession())
            assertEquals("rotated",store.credential?.token)
            assertEquals(id,controller.verifiedSession()?.userId)
            assertTrue(controller.signOut())
            assertNull(store.credential)
            assertEquals(1,logouts)
        }finally{client.close()}
    }
}
