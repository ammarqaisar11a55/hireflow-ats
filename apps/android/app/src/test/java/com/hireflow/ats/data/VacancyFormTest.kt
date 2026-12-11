package com.hireflow.ats.data

import com.hireflow.ats.data.remote.AuthInterceptor
import com.hireflow.ats.data.remote.EducationReq
import com.hireflow.ats.data.remote.ExperienceReq
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.JobDto
import com.hireflow.ats.data.remote.ManagerRef
import com.hireflow.ats.ui.staff.VacancyForm
import com.hireflow.ats.ui.staff.canManageVacancies
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.time.LocalDate
import java.time.ZoneId

class VacancyFormTest {
    private val karachi = ZoneId.of("Asia/Karachi")
    private val today = LocalDate.of(2026, 12, 12)
    private val valid = VacancyForm(
        title = "Android Developer",
        department = "Engineering",
        location = "Lahore",
        openings = "2",
        deadline = LocalDate.of(2027, 1, 31),
        description = "Build and ship the HireFlow Android app with the mobile team.",
        requirements = "Kotlin in production\n\n  Jetpack Compose  \n",
        requiredSkills = "Kotlin, Compose, kotlin,\nSQL",
        minYears = "2.5",
        hiringManagers = setOf("m1"),
    )

    @Test fun `only HR admins and recruiters manage vacancies, as the API allows`() {
        assertTrue(canManageVacancies("HR_ADMIN"))
        assertTrue(canManageVacancies("RECRUITER"))
        assertFalse(canManageVacancies("HIRING_MANAGER"))
        assertFalse(canManageVacancies("CANDIDATE"))
        assertFalse(canManageVacancies("PLATFORM_ADMIN"))
    }

    @Test fun `a complete form passes and an empty one names every required field`() {
        assertEquals(emptyMap<String, String>(), valid.validate(today))
        val errors = VacancyForm(openings = "0", minYears = "60", deadline = today.minusDays(1)).validate(today)
        assertEquals(
            setOf(VacancyForm.TITLE, VacancyForm.LOCATION, VacancyForm.OPENINGS, VacancyForm.DEADLINE, VacancyForm.DESCRIPTION, VacancyForm.MIN_YEARS),
            errors.keys,
        )
    }

    @Test fun `today is still a valid deadline`() {
        assertEquals(emptyMap<String, String>(), valid.copy(deadline = today).validate(today))
    }

    @Test fun `builds the API body the website sends`() {
        val input = valid.toInput(karachi)
        assertEquals("Android Developer", input.title)
        assertEquals(listOf("Kotlin in production", "Jetpack Compose"), input.requirements)
        assertEquals(listOf("Kotlin", "Compose", "SQL"), input.requiredSkills) // repeats dropped, ignoring case
        assertEquals(2, input.openings)
        assertEquals(2.5, input.experienceRequirements.minYears, 0.0)
        // Applications close at the end of the chosen day in the phone's timezone (UTC+5).
        assertEquals("2027-01-31T18:59:59Z", input.deadline.jsonPrimitive.content)
        assertEquals(JsonNull, valid.copy(deadline = null).toInput(karachi).deadline)
        assertEquals(listOf("m1"), input.assignedHiringManagers)
    }

    @Test fun `an existing vacancy fills the form and saves back unchanged`() {
        val job = JobDto(
            id = "j1", title = "Data Analyst", department = null, description = "Turn hiring data into weekly reports for the team.",
            requirements = listOf("SQL", "Dashboards"), requiredSkills = listOf("SQL", "Python"), niceToHaveSkills = listOf("dbt"),
            experienceRequirements = ExperienceReq(3.0, "Analytics"), educationRequirements = EducationReq("BACHELOR", listOf("Statistics")),
            location = "Karachi", workplaceType = "HYBRID", employmentType = "CONTRACT", openings = 1,
            deadline = "2027-01-31T18:59:59Z", status = "DRAFT", assignedHiringManagers = listOf(ManagerRef("m2", "Fatima")),
            allowReapplication = true,
        )
        val form = VacancyForm.from(job, karachi)
        assertEquals(LocalDate.of(2027, 1, 31), form.deadline)
        assertEquals("3", form.minYears)
        val input = form.toInput(karachi)
        assertEquals(job.requirements, input.requirements)
        assertEquals(job.requiredSkills, input.requiredSkills)
        assertEquals(job.niceToHaveSkills, input.niceToHaveSkills)
        assertEquals("Analytics", input.experienceRequirements.description)
        assertEquals("BACHELOR", input.educationRequirements.minLevel)
        assertEquals(listOf("Statistics"), input.educationRequirements.fieldsOfStudy)
        assertEquals(job.deadline, input.deadline.jsonPrimitive.content)
        assertEquals(listOf("m2"), input.assignedHiringManagers)
        assertTrue(input.allowReapplication)
        assertEquals("", input.department)
    }

    @Test fun `an edit sends cleared fields so the server really clears them`() = runTest {
        // The app's JSON settings leave out nulls and default values; a cleared deadline or an
        // emptied list must still be sent, or the server would keep the old value.
        val json = Json { ignoreUnknownKeys = true; explicitNulls = false; coerceInputValues = true; encodeDefaults = false }
        val server = MockWebServer().apply { start() }
        try {
            server.enqueue(MockResponse().setBody("""{"data":{"id":"j1","title":"Android Developer","status":"DRAFT"}}"""))
            val api = Retrofit.Builder().baseUrl(server.url("/api/v1/"))
                .client(OkHttpClient.Builder().addInterceptor(AuthInterceptor(FakeTokenStore().apply { setAccessToken("t") })).build())
                .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
                .build().create(HireFlowApi::class.java)
            val cleared = valid.copy(deadline = null, requirements = "", niceToHaveSkills = "", department = "", hiringManagers = emptySet())
            api.updateJob("j1", cleared.toInput(karachi))

            val request = server.takeRequest()
            assertEquals("PATCH", request.method)
            assertEquals("/api/v1/jobs/j1", request.path)
            val body = json.parseToJsonElement(request.body.readUtf8()).jsonObject
            assertEquals(JsonNull, body["deadline"])
            assertEquals(0, body.getValue("requirements").jsonArray.size)
            assertEquals(0, body.getValue("niceToHaveSkills").jsonArray.size)
            assertEquals(0, body.getValue("assignedHiringManagers").jsonArray.size)
            assertEquals("", body.getValue("department").jsonPrimitive.content)
            assertFalse(body.getValue("allowReapplication").jsonPrimitive.content.toBoolean())
            assertTrue(body.getValue("experienceRequirements") is JsonObject)
        } finally {
            server.shutdown()
        }
    }
}
