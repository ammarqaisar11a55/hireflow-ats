package com.hireflow.ats.data

import com.hireflow.ats.data.local.TokenStore
import com.hireflow.ats.data.remote.AuthInterceptor
import com.hireflow.ats.data.remote.AuthRefreshApi
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.ProfileUpdate
import com.hireflow.ats.data.remote.SessionEvents
import com.hireflow.ats.data.remote.SessionRefresher
import com.hireflow.ats.data.remote.RefreshResult
import com.hireflow.ats.data.remote.ChangeStream
import com.hireflow.ats.data.remote.StatusChangeRequest
import com.hireflow.ats.data.remote.ApplyRequest
import com.hireflow.ats.data.remote.TokenAuthenticator
import com.hireflow.ats.data.remote.apiCall
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.ui.candidate.monthToIso
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.runTest
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import javax.inject.Provider

class FakeTokenStore(var refresh: String? = null) : TokenStore {
    override var accessToken: String? = null
        private set
    var cleared = false
    override suspend fun refreshToken() = refresh
    override suspend fun saveRefreshToken(token: String) { refresh = token }
    override suspend fun clear() { refresh = null; accessToken = null; cleared = true }
    override fun setAccessToken(token: String?) { accessToken = token }
}

class AuthAndApiTest {
    private lateinit var server: MockWebServer
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false; coerceInputValues = true }
    private val session = """{"data":{"user":{"id":"u1","name":"Demo","email":"d@example.com","role":"CANDIDATE"},"accessToken":"%s","refreshToken":"%s"}}"""

    @Before fun setUp() { server = MockWebServer().apply { start() } }
    @After fun tearDown() { server.shutdown() }

    private fun build(tokens: TokenStore, events: SessionEvents = SessionEvents()): HireFlowApi {
        val factory = json.asConverterFactory("application/json".toMediaType())
        val bare = OkHttpClient.Builder().addInterceptor(AuthInterceptor(tokens)).build()
        val refreshApi = Retrofit.Builder().baseUrl(server.url("/api/v1/")).client(bare).addConverterFactory(factory).build().create(AuthRefreshApi::class.java)
        val client = bare.newBuilder().authenticator(TokenAuthenticator(SessionRefresher(tokens, Provider { refreshApi }), events)).build()
        return Retrofit.Builder().baseUrl(server.url("/api/v1/")).client(client).addConverterFactory(factory).build().create(HireFlowApi::class.java)
    }

    @Test fun `identifies the Android client and rotates the refresh token on 401`() = runTest {
        val tokens = FakeTokenStore(refresh = "refresh-1").apply { setAccessToken("expired") }
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest) = when {
                request.path == "/api/v1/auth/refresh" -> {
                    assertEquals("android", request.getHeader("X-Client-Type"))
                    assertTrue(request.body.readUtf8().contains("refresh-1"))
                    MockResponse().setBody(session.format("fresh", "refresh-2"))
                }
                request.getHeader("Authorization") == "Bearer fresh" -> MockResponse().setBody("""{"data":{"id":"u1","name":"Demo","email":"d@example.com","role":"CANDIDATE"}}""")
                else -> MockResponse().setResponseCode(401).setBody("""{"error":{"code":"TOKEN_EXPIRED","message":"expired"}}""")
            }
        }
        val me = build(tokens).me().data
        assertEquals("u1", me.id)
        assertEquals("fresh", tokens.accessToken)
        assertEquals("refresh-2", tokens.refresh)
    }

    @Test fun `clears the session when refresh is rejected`() = runTest {
        val tokens = FakeTokenStore(refresh = "reused").apply { setAccessToken("expired") }
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest) = MockResponse().setResponseCode(401).setBody("""{"error":{"code":"SESSION_REUSED","message":"Sign in again."}}""")
        }
        val r = apiCall { build(tokens).me() }
        assertTrue(r.isFailure)
        assertTrue(tokens.cleared)
        assertNull(tokens.refresh)
    }

    @Test fun `maps API errors to readable messages`() = runTest {
        server.enqueue(MockResponse().setResponseCode(409).setBody("""{"error":{"code":"DUPLICATE_APPLICATION","message":"You have already applied for this vacancy."}}"""))
        val r = apiCall { build(FakeTokenStore().apply { setAccessToken("a") }).apply(ApplyRequest("j1")) }
        val err = r.exceptionOrNull()!!.appError()
        assertEquals("DUPLICATE_APPLICATION", err.code)
        assertEquals("You have already applied for this vacancy.", err.message)
        assertTrue(err.isConflict)
    }

    @Test fun `sends profile updates and status changes in the shared contract's shape`() = runTest {
        val api = build(FakeTokenStore().apply { setAccessToken("a") })
        server.enqueue(MockResponse().setBody("""{"data":{"id":"u1","skills":["Kotlin"],"completeness":{"percent":40,"checks":[]}}}"""))
        val profile = api.updateProfile(ProfileUpdate(headline = "Android developer", skills = listOf("Kotlin"))).data
        assertEquals(listOf("Kotlin"), profile.skills)
        val req1 = server.takeRequest()
        assertEquals("PATCH", req1.method)
        assertEquals("/api/v1/candidates/me", req1.path)
        assertTrue(req1.body.readUtf8().contains("\"headline\":\"Android developer\""))

        server.enqueue(MockResponse().setBody("""{"data":{"id":"a1","status":"SHORTLISTED","version":2,"appliedAt":"2026-12-01T00:00:00Z","updatedAt":"2026-12-02T00:00:00Z","job":{"id":"j1","title":"Backend"}}}"""))
        api.changeStatus("a1", StatusChangeRequest("SHORTLISTED", "Strong portfolio", 1))
        val body = server.takeRequest().body.readUtf8()
        assertTrue(body.contains("\"expectedVersion\":1"))
        assertTrue(body.contains("\"reason\":\"Strong portfolio\""))
    }

    private fun refresher(tokens: TokenStore): SessionRefresher {
        val factory = json.asConverterFactory("application/json".toMediaType())
        val bare = OkHttpClient.Builder().addInterceptor(AuthInterceptor(tokens)).build()
        val api = Retrofit.Builder().baseUrl(server.url("/api/v1/")).client(bare).addConverterFactory(factory).build().create(AuthRefreshApi::class.java)
        return SessionRefresher(tokens, Provider { api })
    }

    @Test fun `parallel refreshes send the single-use refresh token only once`() = runBlocking {
        // Start-up restore, the background worker and the 401 authenticator can all ask at once.
        // A second request with the same refresh token would be treated as reuse and sign the user out.
        val tokens = FakeTokenStore(refresh = "refresh-1")
        val calls = AtomicInteger()
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                calls.incrementAndGet()
                Thread.sleep(150) // a slow network widens the window
                return MockResponse().setBody(session.format("fresh", "refresh-2"))
            }
        }
        val shared = refresher(tokens)
        val results = (1..4).map { async(Dispatchers.IO) { shared.refresh(staleAccessToken = null) } }.awaitAll()
        assertEquals(1, calls.get())
        assertTrue(results.all { it == RefreshResult.Success("fresh") })
        assertEquals("refresh-2", tokens.refresh)
    }

    @Test fun `a failed refresh keeps the session and a rejected one clears it`() = runTest {
        val tokens = FakeTokenStore(refresh = "refresh-1")
        server.enqueue(MockResponse().setResponseCode(503))
        assertTrue(refresher(tokens).refresh(null) is RefreshResult.Failed)
        assertEquals("refresh-1", tokens.refresh)

        server.enqueue(MockResponse().setResponseCode(401).setBody("""{"error":{"code":"SESSION_REUSED","message":"Sign in again."}}"""))
        assertEquals(RefreshResult.Rejected, refresher(tokens).refresh(null))
        assertTrue(tokens.cleared)
        assertEquals(RefreshResult.NoSession, refresher(tokens).refresh(null))
    }

    @Test fun `a live event stream ended by the host's time limit is reopened without the reconnecting state`() {
        assertTrue(ChangeStream.isPlannedEnd(liveSince = 1_000, endedAt = 61_000)) // Vercel's 60 s limit
        assertTrue(!ChangeStream.isPlannedEnd(liveSince = 1_000, endedAt = 2_000)) // closed almost at once: back off
        assertTrue(!ChangeStream.isPlannedEnd(liveSince = 0, endedAt = 61_000)) // never went live: back off
    }

    @Test fun `converts month inputs to ISO dates and rejects anything else`() {
        assertEquals("2021-03-01T00:00:00.000Z", monthToIso("2021-03"))
        assertNull(monthToIso("March 2021"))
    }
}
