package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlin.test.*

class TeacherAccessTest {
    private val id = "11111111-1111-4111-8111-111111111111"
    private val active = "22222222-2222-4222-8222-222222222222"
    private val revoked = "33333333-3333-4333-8333-333333333333"
    private fun snapshot(status: String = "approved", owner: String = id) =
        """{"user_id":"$owner","status":"$status","employee_id":"KSOL-T-12345678","display_name":"Fixture Teacher","assignments":[{"id":"$active","class_level":"10","subject":"Social Science","work_type":"materials.draft","status":"active"},{"id":"$revoked","class_level":"9","subject":"English","work_type":"result.review","status":"revoked"}]}"""

    @Test fun onlyApprovedOwnActiveAssignmentsAreDisplayed() {
        val approved = TeacherAccessContract.approved(Json.parseToJsonElement(snapshot()), id)
        assertEquals(listOf(active), approved?.scopes?.map { it.id })
        for (status in listOf("pending", "rejected", "suspended")) {
            assertNull(TeacherAccessContract.approved(Json.parseToJsonElement(snapshot(status)), id))
        }
        assertNull(TeacherAccessContract.approved(Json.parseToJsonElement(snapshot(owner = revoked)), id))
        assertNull(TeacherAccessContract.approved(Json.parseToJsonElement(snapshot().replace("Social Science", "Unknown")), id))
    }

    @Test fun identityIsFetchedBeforeTeacherSnapshot() = runTest {
        var calls = 0
        val engine = MockEngine { request ->
            assertEquals("Bearer fixture", request.headers[HttpHeaders.Authorization])
            calls++
            when (request.url.encodedPath) {
                "/auth/v1/user" -> respond("""{"id":"$id","user_metadata":{"role":"admin"}}""")
                "/rest/v1/rpc/teacher_v2_snapshot" -> {
                    assertEquals(2, calls)
                    respond(snapshot())
                }
                else -> error("Unexpected request")
            }
        }
        val client = TeacherAccessClient(MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture"), engine)
        try {
            val result = assertIs<TeacherAccessResult.Approved>(client.verify("fixture"))
            assertEquals(1, result.profile.scopes.size)
        } finally { client.close() }
    }
}
