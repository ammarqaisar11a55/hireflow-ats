package com.hireflow.ats.data

import com.hireflow.ats.data.remote.AuditEntryDto
import com.hireflow.ats.data.remote.AuthInterceptor
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.OrganizationSettingsInput
import com.hireflow.ats.data.remote.UpdateInterviewRequest
import com.hireflow.ats.data.remote.UpdateUserRequest
import com.hireflow.ats.ui.candidate.toDraft
import com.hireflow.ats.ui.candidate.toUpdate
import com.hireflow.ats.ui.candidate.webAddress
import com.hireflow.ats.ui.candidate.webAddressError
import com.hireflow.ats.ui.manage.AuditList
import com.hireflow.ats.ui.manage.OrganizationForm
import com.hireflow.ats.ui.manage.canManageOrganization
import com.hireflow.ats.ui.manage.canSeeTeam
import com.hireflow.ats.ui.manage.days
import com.hireflow.ats.ui.manage.describeChange
import com.hireflow.ats.ui.manage.percent
import com.hireflow.ats.ui.manage.weekStart
import com.hireflow.ats.ui.settings.canEditOwnDetails
import com.hireflow.ats.ui.staff.startError
import com.hireflow.ats.ui.staff.startInstant
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.time.Instant
import java.time.ZoneId

/**
 * The features the website has and the app gained in 1.5.0. The files in resources/api are responses
 * recorded from the real API (services/api), not written by hand.
 */
class WebParityTest {
    private lateinit var server: MockWebServer
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false; coerceInputValues = true; encodeDefaults = false }

    @Before fun setUp() { server = MockWebServer().apply { start() } }
    @After fun tearDown() { server.shutdown() }

    private fun recorded(name: String) = MockResponse().setBody(checkNotNull(javaClass.getResource("/api/$name.json")).readText())

    private fun api(): HireFlowApi = Retrofit.Builder().baseUrl(server.url("/api/v1/"))
        .client(OkHttpClient.Builder().addInterceptor(AuthInterceptor(FakeTokenStore().apply { setAccessToken("t") })).build())
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType())).build().create(HireFlowApi::class.java)

    private fun sentBody(): JsonObject = json.parseToJsonElement(server.takeRequest().body.readUtf8()).jsonObject

    @Test fun `each staff tool is offered to the roles the website offers it to`() {
        assertEquals(listOf("HR_ADMIN", "RECRUITER"), listOf("HR_ADMIN", "RECRUITER", "HIRING_MANAGER", "CANDIDATE").filter(::canSeeTeam))
        assertEquals(listOf("HR_ADMIN"), listOf("HR_ADMIN", "RECRUITER", "HIRING_MANAGER", "CANDIDATE").filter(::canManageOrganization))
        assertFalse(canEditOwnDetails("CANDIDATE"))
        assertFalse(canEditOwnDetails("PLATFORM_ADMIN")) // the API refuses platform admins there
    }

    // Candidate profile: the contact links

    @Test fun `saving the profile keeps the links entered on the website`() = runTest {
        server.enqueue(recorded("candidate-me"))
        server.enqueue(recorded("candidate-me"))
        val draft = api().myProfile().data.toDraft()
        server.takeRequest()
        api().updateProfile(draft.copy(phone = "0300 7654321").toUpdate())
        val contact = sentBody().getValue("contactInformation").jsonObject
        assertEquals("0300 7654321", contact.getValue("phone").jsonPrimitive.content)
        assertEquals("https://linkedin.com/in/sara", contact.getValue("linkedinUrl").jsonPrimitive.content)
        assertEquals("https://sara.example", contact.getValue("portfolioUrl").jsonPrimitive.content)
    }

    @Test fun `a cleared link is sent as empty so the server clears it`() = runTest {
        server.enqueue(recorded("candidate-me"))
        server.enqueue(recorded("candidate-me"))
        val draft = api().myProfile().data.toDraft()
        server.takeRequest()
        api().updateProfile(draft.copy(linkedinUrl = " ").toUpdate())
        assertEquals("", sentBody().getValue("contactInformation").jsonObject.getValue("linkedinUrl").jsonPrimitive.content)
    }

    @Test fun `web addresses can be typed without https`() {
        assertEquals("https://linkedin.com/in/me", webAddress(" linkedin.com/in/me "))
        assertEquals("http://me.example", webAddress("http://me.example"))
        assertEquals("", webAddress("  "))
        assertNull(webAddressError(""))
        assertNull(webAddressError("linkedin.com/in/me"))
        assertNull(webAddressError("https://me.github.io/work?x=1"))
        assertNotNull(webAddressError("my linkedin"))
        assertNotNull(webAddressError("linkedin"))
        assertNotNull(webAddressError("javascript://x.example/%0aalert(1)"))
    }

    // Applications and candidates

    @Test fun `reads a blind application without a resume, then the revealed one`() = runTest {
        server.enqueue(recorded("application-blind"))
        server.enqueue(recorded("application-revealed"))
        val blind = api().staffApplication("a1").data
        assertTrue(blind.blind)
        assertNull(blind.resumeId)
        assertTrue(blind.resumeHidden)
        assertFalse(blind.identityReveal.revealed)
        server.takeRequest()

        val open = api().recomputeScreening("a1").data
        val req = server.takeRequest()
        assertEquals("POST", req.method)
        assertEquals("/api/v1/applications/a1/screening/recompute", req.path)
        assertFalse(open.blind)
        assertNotNull(open.resumeId)
        assertEquals("Contact needed", open.identityReveal.reason)
        assertEquals("I would like to join.", open.coverLetter)
        assertEquals("One month", open.answers.single().answer)
    }

    @Test fun `reads a candidate with every application and interview`() = runTest {
        server.enqueue(recorded("candidate-detail"))
        val c = api().candidate("c1").data
        assertEquals("Sara Demo", c.displayName)
        assertEquals("cv.pdf", c.resume!!.originalFilename)
        assertEquals("https://linkedin.com/in/sara", c.contactInformation!!.linkedinUrl)
        assertEquals("Backend Engineer", c.applications.single().job.title)
        assertEquals(70, c.applications.single().matchScore)
        assertEquals(1, c.interviews.size)
        assertEquals("Built APIs", c.experience.single().description)
    }

    @Test fun `asks for one vacancy's applicants in match order`() = runTest {
        server.enqueue(recorded("applicants"))
        val list = api().staffApplications(jobId = "j1", sort = "match", pageSize = 200).data
        val url = server.takeRequest().requestUrl!!
        assertEquals("j1", url.queryParameter("jobId"))
        assertEquals("match", url.queryParameter("sort"))
        assertEquals(70, list.single().matchScore)
    }

    // Interviews

    @Test fun `rescheduling sends only the new time, length and reason`() = runTest {
        server.enqueue(recorded("interview-rescheduled"))
        val i = api().updateInterview("i1", UpdateInterviewRequest(scheduledAt = "2031-12-20T06:00:00Z", duration = 45, reason = "Panel clash")).data
        // A status here would be refused for a moved interview, so it must not be sent at all.
        assertEquals(setOf("scheduledAt", "duration", "reason"), sentBody().keys)
        assertEquals("2031-12-20T06:00:00.000Z", i.scheduledAt)
        assertEquals("Panel clash", i.rescheduleHistory.single().reason)
        assertEquals("https://meet.example/abc", i.meetingUrl)
    }

    @Test fun `reads why an interview was cancelled`() = runTest {
        server.enqueue(recorded("interview-cancelled"))
        val i = api().updateInterview("i1", UpdateInterviewRequest(status = "CANCELLED", reason = "Role on hold")).data
        assertEquals("CANCELLED", i.status)
        assertEquals("Role on hold", i.cancellationReason)
    }

    @Test fun `an interview time is read in the phone's timezone and must be in the future`() {
        val karachi = ZoneId.of("Asia/Karachi")
        assertEquals("2026-12-20T06:00:00Z", startInstant("2026-12-20", "11:00", karachi).toString())
        assertNull(startInstant("2026-13-40", "11:00", karachi))
        val now = Instant.parse("2026-12-20T06:00:00Z")
        assertNull(startError(now.plusSeconds(60), now))
        assertEquals("Choose a time in the future", startError(now.minusSeconds(60), now))
        assertEquals("Choose a valid date and time", startError(null, now))
    }

    // Team and organization

    @Test fun `reads the team with deactivated people`() = runTest {
        server.enqueue(recorded("team"))
        val team = api().staff(includeInactive = "true").data
        assertEquals("true", server.takeRequest().requestUrl!!.queryParameter("includeInactive"))
        assertEquals(4, team.size)
        assertEquals(1, team.count { !it.isActive })
        assertNotNull(team.first().lastLoginAt)
    }

    @Test fun `a change to a person sends only that change`() = runTest {
        repeat(2) { server.enqueue(MockResponse().setBody("""{"data":{"id":"u1","name":"A","email":"a@x.test","role":"RECRUITER"}}""")) }
        api().updateUser("u1", UpdateUserRequest(isActive = false))
        val body = sentBody()
        assertEquals(setOf("isActive"), body.keys)
        assertEquals("false", body.getValue("isActive").jsonPrimitive.content)
        api().updateUser("u1", UpdateUserRequest(role = "HIRING_MANAGER"))
        assertEquals(setOf("role"), sentBody().keys)
    }

    @Test fun `switching a setting off is really sent`() = runTest {
        server.enqueue(recorded("organization"))
        server.enqueue(recorded("organization"))
        val form = OrganizationForm.from(api().myOrganization().data)
        server.takeRequest()
        assertEquals("Acme Renamed", form.name)
        assertEquals(OrganizationSettingsInput(blindScreening = false, allowEvaluationVisibilityBeforeSubmit = false), form.toUpdate().settings)
        api().updateOrganization(form.copy(blindScreening = false).toUpdate())
        // The app's JSON settings leave out default values; false must reach the server all the same.
        assertEquals("false", sentBody().getValue("settings").jsonObject.getValue("blindScreening").jsonPrimitive.content)
        assertNotNull(form.copy(name = " ").nameError)
        assertNull(form.nameError)
    }

    // Audit log

    @Test fun `reads the audit log and shows only what changed`() = runTest {
        server.enqueue(recorded("audit"))
        val page = api().audit(action = "user", page = 1)
        assertEquals("user", server.takeRequest().requestUrl!!.queryParameter("action"))
        val org = page.data.first { it.action == "organization.updated" }
        val after = describeChange(org.newValues, org.previousValues)
        assertTrue(after, "name: Acme Renamed" in after && "settings.blindScreening: false" in after)
        assertFalse(after, "timezone" in after) // unchanged
        val invited = page.data.first { it.action == "user.invited" }
        assertEquals("email: new@acme.test, role: RECRUITER", describeChange(invited.newValues, invited.previousValues))
        assertEquals("", describeChange(invited.previousValues, invited.newValues))
    }

    @Test fun `older entries are added without repeats`() {
        fun entry(id: String) = AuditEntryDto(id = id, action = "auth.login", timestamp = "2026-12-12T00:00:00Z")
        val first = AuditList(listOf(entry("c"), entry("b")), total = 3, page = 1)
        assertTrue(first.hasMore)
        // "b" moved to the second page because something was recorded in between.
        val all = first.plus(listOf(entry("b"), entry("a")), total = 3, page = 2)
        assertEquals(listOf("c", "b", "a"), all.entries.map { it.id })
        assertFalse(all.hasMore)
    }

    // Analytics

    @Test fun `a rate that cannot be calculated is no data, not zero`() = runTest {
        server.enqueue(recorded("hiring"))
        server.enqueue(recorded("job-stats"))
        val h = api().hiring("j1").data
        assertEquals("j1", server.takeRequest().requestUrl!!.queryParameter("jobId"))
        assertEquals("100%", percent(h.rates.shortlistingRate))
        assertEquals("No data", percent(h.rates.offerAcceptanceRate))
        assertEquals("0 d", days(h.stageDurations.first().averageDays))
        assertEquals("No data", days(h.timeToHire.medianDays))
        assertEquals("33.3%", percent(33.3))
        val job = api().jobStats().data.single()
        assertEquals(1, job.byStatus["SHORTLISTED"])
        assertEquals(1, job.inProgress)
    }

    @Test fun `weeks are named by the Monday they start on`() {
        assertEquals("7 Dec", weekStart("2026-W50"))
        assertEquals("30 Dec", weekStart("2025-W01")) // the first week of 2025 began in 2024
        assertEquals("odd", weekStart("odd"))
    }

    @Test fun `the signed-in person carries the organization's settings`() = runTest {
        server.enqueue(recorded("me"))
        val me = api().me().data
        assertEquals("Acme Renamed", me.organization!!.name)
        assertFalse(me.organization!!.settings.blindScreening)
    }
}
