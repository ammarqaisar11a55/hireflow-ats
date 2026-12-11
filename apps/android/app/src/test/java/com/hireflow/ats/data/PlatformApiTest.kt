package com.hireflow.ats.data

import com.hireflow.ats.data.remote.AppError
import com.hireflow.ats.data.remote.AuthInterceptor
import com.hireflow.ats.data.remote.CreateOrganizationRequest
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.HrAdminInviteRequest
import com.hireflow.ats.data.remote.SetActiveRequest
import com.hireflow.ats.ui.platform.plural
import com.hireflow.ats.ui.platform.timeZoneOptions
import com.hireflow.ats.ui.platform.toFormErrors
import com.hireflow.ats.ui.platform.validateAdmin
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

/** The platform console talks to /api/v1/platform/... exactly as the website does. */
class PlatformApiTest {
    private lateinit var server: MockWebServer
    // Same settings as NetworkModule.json(): nulls are omitted, which the API's optional fields require.
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false; coerceInputValues = true; encodeDefaults = false }

    // Shapes copied from services/api/src/services/platform.service.ts responses.
    private val detail = """{"data":{"id":"o1","name":"Bluewater Logistics (Demo)","slug":"bluewater-logistics-demo","timezone":"Europe/London",
        "blindScreening":false,"createdAt":"2026-08-13T14:53:27.000Z",
        "hrAdmins":[{"id":"u1","name":"Grace Okafor","email":"admin@bluewater.demo","role":"HR_ADMIN","organizationId":"o1","title":"HR Director",
          "isVerified":true,"isActive":true,"createdAt":"2026-08-13T14:53:28.000Z","lastLoginAt":null}],
        "invitations":[{"id":"i1","email":"tom.reyes@bluewater.demo","name":"Tom Reyes","invitedAt":"2026-12-09T10:00:00.000Z",
          "expiresAt":"2026-12-16T10:00:00.000Z","status":"PENDING","invitedBy":"Imran Sheikh"}],
        "counts":{"otherStaff":0,"openVacancies":1,"applications":0}}}"""

    @Before fun setUp() { server = MockWebServer().apply { start() } }
    @After fun tearDown() { server.shutdown() }

    private fun api(): HireFlowApi {
        val tokens = FakeTokenStore().apply { setAccessToken("platform-token") }
        val client = OkHttpClient.Builder().addInterceptor(AuthInterceptor(tokens)).build()
        return Retrofit.Builder().baseUrl(server.url("/api/v1/")).client(client)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType())).build().create(HireFlowApi::class.java)
    }

    @Test fun `reads the organizations list with its HR admin health and counts`() = runTest {
        server.enqueue(MockResponse().setBody("""{"data":[{"id":"o1","name":"Northwind Talent (Demo)","slug":"northwind-talent-demo","timezone":"Asia/Karachi",
            "blindScreening":true,"createdAt":"2026-08-13T14:53:27.000Z","hrAdmins":{"active":1,"inactive":0,"pendingInvitations":0},
            "otherStaff":3,"openVacancies":4,"applications":13}],"meta":{"page":1,"pageSize":100,"total":1,"totalPages":1}}"""))
        val orgs = api().organizations(q = "north").data
        val req = server.takeRequest()
        assertEquals("/api/v1/platform/organizations?q=north&pageSize=100", req.path)
        assertEquals("Bearer platform-token", req.getHeader("Authorization"))
        assertEquals(1, orgs.size)
        assertEquals(1, orgs[0].hrAdmins.active)
        assertEquals(13, orgs[0].applications)
        assertTrue(orgs[0].blindScreening)
    }

    @Test fun `reads an organization with HR admins and invitations`() = runTest {
        server.enqueue(MockResponse().setBody(detail))
        val o = api().organization("o1").data
        assertEquals("Europe/London", o.timezone)
        assertEquals("Grace Okafor", o.hrAdmins.single().name)
        assertNull(o.hrAdmins.single().lastLoginAt)
        assertEquals("Imran Sheikh", o.invitations.single().invitedBy)
        assertEquals(1, o.counts.openVacancies)
    }

    @Test fun `sends create, invite, resend, revoke and deactivate in the API's shape`() = runTest {
        repeat(5) { server.enqueue(MockResponse().setBody(detail)) }
        val api = api()

        api.createOrganization(CreateOrganizationRequest("Harbour Foods (Demo)", "Asia/Karachi", true, HrAdminInviteRequest("Sara Ali", "sara@harbour.demo")))
        server.takeRequest().let {
            assertEquals("POST", it.method)
            assertEquals("/api/v1/platform/organizations", it.path)
            val body = it.body.readUtf8()
            assertTrue(body.contains("\"firstAdmin\":{\"name\":\"Sara Ali\",\"email\":\"sara@harbour.demo\"}"))
            assertTrue(body.contains("\"blindScreening\":true"))
            assertFalse("an empty title is left out, not sent as null", body.contains("title"))
        }

        api.inviteHrAdmin("o1", HrAdminInviteRequest("Tom Reyes", "tom@bluewater.demo", "People Partner"))
        server.takeRequest().let {
            assertEquals("/api/v1/platform/organizations/o1/hr-admins", it.path)
            assertTrue(it.body.readUtf8().contains("\"title\":\"People Partner\""))
        }

        api.resendInvitation("i1")
        server.takeRequest().let { assertEquals("POST", it.method); assertEquals("/api/v1/platform/invitations/i1/resend", it.path) }

        api.revokeInvitation("i1")
        server.takeRequest().let { assertEquals("DELETE", it.method); assertEquals("/api/v1/platform/invitations/i1", it.path) }

        api.setHrAdminActive("u1", SetActiveRequest(false))
        server.takeRequest().let {
            assertEquals("PATCH", it.method)
            assertEquals("/api/v1/platform/hr-admins/u1", it.path)
            assertEquals("{\"isActive\":false}", it.body.readUtf8())
        }
    }

    @Test fun `form rules match the API and errors land on the right field`() {
        val bad = validateAdmin(HrAdminInviteRequest("A", "not-an-email"))
        assertTrue(bad.adminName != null && bad.adminEmail != null)
        assertFalse(validateAdmin(HrAdminInviteRequest("Sara Ali", "sara@harbour.demo")).any)

        assertEquals("An account already uses this email.", AppError("taken", "EMAIL_TAKEN", 409).toFormErrors().adminEmail)
        val invitedElsewhere = "This email already has an open invitation to Harbour Foods. Revoke that invitation first, or use a different email."
        assertEquals(invitedElsewhere, AppError(invitedElsewhere, "EMAIL_INVITED", 409).toFormErrors().adminEmail)
        assertEquals("No active HR admin", AppError("No active HR admin", "LAST_HR_ADMIN", 409).toFormErrors().general)
    }

    @Test fun `offers the phone's own timezone first and pluralises counts`() {
        assertEquals("Asia/Karachi", timeZoneOptions(device = "Asia/Karachi").first())
        assertEquals(1, timeZoneOptions(device = "Asia/Karachi").count { it == "Asia/Karachi" })
        assertEquals("America/Bogota", timeZoneOptions(device = "America/Bogota").first())
        assertEquals("UTC", timeZoneOptions(device = "GMT+05:00").first()) // offsets are not IANA names
        assertEquals("1 open vacancy", plural(1, "open vacancy", "open vacancies"))
        assertEquals("4 applications", plural(4, "application"))
    }
}
