package com.hireflow.ats.data

import com.hireflow.ats.data.local.AccountVault
import com.hireflow.ats.data.local.SavedAccount
import com.hireflow.ats.data.local.VaultPersistence
import com.hireflow.ats.data.local.VaultTokenStore
import com.hireflow.ats.data.remote.AuthInterceptor
import com.hireflow.ats.data.remote.AuthRefreshApi
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.SessionEvents
import com.hireflow.ats.data.remote.SessionRefresher
import com.hireflow.ats.data.remote.TokenAuthenticator
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.data.repo.SessionState
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import javax.inject.Provider

/** Keeps the vault in memory; on the phone it is Keystore-encrypted DataStore. */
private class MemoryPersistence : VaultPersistence {
    var stored: AccountVault? = null
    override suspend fun read() = stored
    override suspend fun write(vault: AccountVault) { stored = vault }
}

/**
 * A small stand-in for the API: single-use refresh tokens, access tokens tied to one user,
 * and sign-out that revokes a refresh token.
 */
private class FakeAuthServer : Dispatcher() {
    val users = mapOf(
        "ayesha@example.com" to Triple("u-ayesha", "Ayesha Khan", "CANDIDATE"),
        "bilal@example.com" to Triple("u-bilal", "Bilal Ahmed", "RECRUITER"),
        "admin@example.com" to Triple("u-admin", "Platform Admin", "PLATFORM_ADMIN"),
        "c1@example.com" to Triple("u-c1", "Candidate One", "CANDIDATE"),
        "c2@example.com" to Triple("u-c2", "Candidate Two", "CANDIDATE"),
        "c3@example.com" to Triple("u-c3", "Candidate Three", "CANDIDATE"),
    )
    private val counter = AtomicInteger()
    val liveRefresh = ConcurrentHashMap<String, String>() // refresh token -> user id
    private val access = ConcurrentHashMap<String, String>() // access token -> user id
    val revoked = mutableListOf<String>()
    val meCalls = mutableListOf<String>() // user id seen by GET users/me

    fun revokeAllFor(userId: String) { liveRefresh.entries.removeIf { it.value == userId } }

    private fun session(userId: String): MockResponse {
        val n = counter.incrementAndGet()
        val refresh = "r-$userId-$n"
        val token = "a-$userId-$n"
        liveRefresh[refresh] = userId
        access[token] = userId
        val (email, triple) = users.entries.first { it.value.first == userId }.let { it.key to it.value }
        return MockResponse().setBody("""{"data":{"user":{"id":"$userId","name":"${triple.second}","email":"$email","role":"${triple.third}"},"accessToken":"$token","refreshToken":"$refresh"}}""")
    }

    private fun bodyField(request: RecordedRequest, field: String) =
        Regex("\"$field\":\"([^\"]*)\"").find(request.body.readUtf8())?.groupValues?.get(1)

    override fun dispatch(request: RecordedRequest): MockResponse {
        val path = request.path.orEmpty()
        return when {
            path.endsWith("auth/login") -> {
                val user = users[bodyField(request, "email")] ?: return MockResponse().setResponseCode(401).setBody("""{"error":{"code":"INVALID_CREDENTIALS","message":"Email or password is incorrect."}}""")
                session(user.first)
            }
            path.endsWith("auth/refresh") -> {
                val presented = bodyField(request, "refreshToken")
                val userId = presented?.let { liveRefresh.remove(it) } ?: return MockResponse().setResponseCode(401).setBody("""{"error":{"code":"SESSION_EXPIRED","message":"Sign in again."}}""")
                session(userId)
            }
            path.endsWith("auth/logout") -> {
                bodyField(request, "refreshToken")?.let { liveRefresh.remove(it); revoked += it }
                MockResponse().setResponseCode(204)
            }
            path.endsWith("users/me") -> {
                val userId = request.getHeader("Authorization")?.removePrefix("Bearer ")?.let { access[it] }
                    ?: return MockResponse().setResponseCode(401)
                meCalls += userId
                val (email, t) = users.entries.first { it.value.first == userId }.let { it.key to it.value }
                MockResponse().setBody("""{"data":{"id":"$userId","name":"${t.second}","email":"$email","role":"${t.third}","organization":{"id":"o1","name":"Northwind"}}}""")
            }
            else -> MockResponse().setResponseCode(404)
        }
    }
}

class MultiAccountTest {
    private lateinit var server: MockWebServer
    private lateinit var fake: FakeAuthServer
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false; coerceInputValues = true }

    @Before fun setUp() {
        fake = FakeAuthServer()
        server = MockWebServer().apply { dispatcher = fake; start() }
    }

    @After fun tearDown() { server.shutdown() }

    private fun repository(persistence: MemoryPersistence = MemoryPersistence()): Pair<AuthRepository, VaultTokenStore> {
        var now = 1_000L
        val tokens = VaultTokenStore(persistence) { now++ }
        val factory = json.asConverterFactory("application/json".toMediaType())
        val bare = OkHttpClient.Builder().addInterceptor(AuthInterceptor(tokens)).build()
        val refreshApi = Retrofit.Builder().baseUrl(server.url("/api/v1/")).client(bare).addConverterFactory(factory).build().create(AuthRefreshApi::class.java)
        val refresher = SessionRefresher(tokens, Provider { refreshApi })
        val events = SessionEvents()
        val client = bare.newBuilder().authenticator(TokenAuthenticator(refresher, events)).build()
        val api = Retrofit.Builder().baseUrl(server.url("/api/v1/")).client(client).addConverterFactory(factory).build().create(HireFlowApi::class.java)
        return AuthRepository(api, refresher, tokens, events) to tokens
    }

    private fun AuthRepository.signedInId() = (state.value as? SessionState.SignedIn)?.me?.id

    @Test fun `adding a second account keeps the first signed in`() = runTest {
        val (auth, tokens) = repository()
        assertTrue(auth.login("ayesha@example.com", "pw").isSuccess)
        auth.startAddingAccount()
        assertTrue(auth.state.value is SessionState.AddingAccount)
        assertTrue(auth.login("bilal@example.com", "pw").isSuccess)

        assertEquals("u-bilal", auth.signedInId())
        assertEquals(listOf("u-bilal", "u-ayesha"), auth.accounts.value.map { it.id })
        assertEquals("Northwind", auth.accounts.value.first().organizationName)
        assertEquals("u-bilal", tokens.activeAccountId())
        assertTrue(fake.liveRefresh.values.containsAll(listOf("u-ayesha", "u-bilal")))
    }

    @Test fun `switching uses the other account's own session and never asks for a password`() = runTest {
        val (auth, tokens) = repository()
        auth.login("ayesha@example.com", "pw")
        auth.startAddingAccount()
        auth.login("bilal@example.com", "pw")
        val loginsBefore = server.requestCount

        assertTrue(auth.switchTo("u-ayesha").isSuccess)
        assertEquals("u-ayesha", auth.signedInId())
        assertTrue(tokens.accessToken!!.startsWith("a-u-ayesha-"))
        assertEquals("u-ayesha", fake.meCalls.last())

        assertTrue(auth.switchTo("u-bilal").isSuccess)
        assertEquals("u-bilal", auth.signedInId())
        assertEquals(listOf("u-bilal", "u-ayesha"), auth.accounts.value.map { it.id }) // most recent first
        // Each switch is one refresh and one profile request; no login requests.
        assertEquals(4, server.requestCount - loginsBefore)
    }

    @Test fun `cancelling add account returns to the current account`() = runTest {
        val (auth, _) = repository()
        auth.login("ayesha@example.com", "pw")
        auth.startAddingAccount()
        auth.cancelAddingAccount()
        assertEquals("u-ayesha", auth.signedInId())
    }

    @Test fun `a failed sign-in while adding leaves the current account active`() = runTest {
        val (auth, tokens) = repository()
        auth.login("ayesha@example.com", "pw")
        val before = tokens.accessToken
        auth.startAddingAccount()
        val result = auth.login("nobody@example.com", "pw")

        assertTrue(result.isFailure)
        assertEquals("Email or password is incorrect.", result.exceptionOrNull()!!.appError().message)
        assertEquals(listOf("u-ayesha"), auth.accounts.value.map { it.id })
        assertEquals("u-ayesha", tokens.activeAccountId())
        assertEquals(before, tokens.accessToken)
    }

    @Test fun `switching to an account whose session ended removes it and stays on the current one`() = runTest {
        val (auth, tokens) = repository()
        auth.login("ayesha@example.com", "pw")
        auth.startAddingAccount()
        auth.login("bilal@example.com", "pw")
        val bilalAccess = tokens.accessToken
        fake.revokeAllFor("u-ayesha") // e.g. password changed on the website

        val result = auth.switchTo("u-ayesha")
        assertEquals("SESSION_ENDED", result.exceptionOrNull()!!.appError().code)
        assertEquals("u-bilal", auth.signedInId())
        assertEquals(listOf("u-bilal"), auth.accounts.value.map { it.id })
        assertEquals("u-bilal", tokens.activeAccountId())
        assertEquals(bilalAccess, tokens.accessToken)
    }

    @Test fun `signing out of one account switches to the next and ends only that session`() = runTest {
        val (auth, _) = repository()
        auth.login("ayesha@example.com", "pw")
        auth.startAddingAccount()
        auth.login("bilal@example.com", "pw")
        val bilalRefresh = fake.liveRefresh.entries.first { it.value == "u-bilal" }.key

        auth.logout()
        assertEquals("u-ayesha", auth.signedInId())
        assertEquals(listOf("u-ayesha"), auth.accounts.value.map { it.id })
        assertTrue(bilalRefresh in fake.revoked)
        assertTrue(fake.liveRefresh.values.contains("u-ayesha"))

        auth.logout()
        assertEquals(SessionState.SignedOut, auth.state.value)
        assertTrue(auth.accounts.value.isEmpty())
    }

    @Test fun `sign out of all accounts ends every session`() = runTest {
        val (auth, _) = repository()
        auth.login("ayesha@example.com", "pw")
        auth.startAddingAccount()
        auth.login("bilal@example.com", "pw")
        auth.logoutAll()
        assertEquals(SessionState.SignedOut, auth.state.value)
        assertTrue(auth.accounts.value.isEmpty())
        assertTrue(fake.liveRefresh.isEmpty())
    }

    @Test fun `signing in again to a saved account replaces it instead of adding a copy`() = runTest {
        val (auth, _) = repository()
        auth.login("ayesha@example.com", "pw")
        val first = fake.liveRefresh.keys.single()
        auth.startAddingAccount()
        auth.login("ayesha@example.com", "pw")
        assertEquals(listOf("u-ayesha"), auth.accounts.value.map { it.id })
        assertTrue(first in fake.revoked)
    }

    @Test fun `a phone keeps at most five accounts`() = runTest {
        val (auth, _) = repository()
        listOf("ayesha", "bilal", "admin", "c1", "c2").forEachIndexed { i, who ->
            if (i > 0) auth.startAddingAccount()
            assertTrue(auth.login("$who@example.com", "pw").isSuccess)
        }
        auth.startAddingAccount()
        val sixth = auth.login("c3@example.com", "pw")
        assertTrue(sixth.isFailure)
        assertTrue(sixth.exceptionOrNull()!!.appError().message.contains("5 accounts"))
        assertEquals(5, auth.accounts.value.size)
        // Signing in again to one that is already saved is still allowed.
        assertTrue(auth.login("c1@example.com", "pw").isSuccess)
    }

    @Test fun `saved accounts survive a restart and the last active one is restored`() = runTest {
        val disk = MemoryPersistence()
        val (first, _) = repository(disk)
        first.login("ayesha@example.com", "pw")
        first.startAddingAccount()
        first.login("bilal@example.com", "pw")
        first.switchTo("u-ayesha")

        val (afterRestart, _) = repository(disk)
        afterRestart.restore()
        assertEquals("u-ayesha", afterRestart.signedInId())
        assertEquals(setOf("u-ayesha", "u-bilal"), afterRestart.accounts.value.map { it.id }.toSet())
    }

    @Test fun `a removed saved account is signed out on the server too`() = runTest {
        val (auth, _) = repository()
        auth.login("ayesha@example.com", "pw")
        auth.startAddingAccount()
        auth.login("bilal@example.com", "pw")
        val ayeshaRefresh = fake.liveRefresh.entries.first { it.value == "u-ayesha" }.key
        auth.forget("u-ayesha")
        assertEquals(listOf("u-bilal"), auth.accounts.value.map { it.id })
        assertTrue(ayeshaRefresh in fake.revoked)
        assertEquals("u-bilal", auth.signedInId())
    }

    @Test fun `vault gives a pending account its real id and drops duplicates`() {
        val vault = AccountVault()
            .withNewAccount("pending-1", "r1", now = 1)
            .withActiveProfile(SavedAccount("u1", "Ayesha", "a@example.com", "CANDIDATE")).first
            .withNewAccount("pending-2", "r2", now = 2)
        val (merged, dropped) = vault.withActiveProfile(SavedAccount("u1", "Ayesha", "a@example.com", "CANDIDATE"))
        assertEquals(listOf("u1"), merged.accounts.map { it.account.id })
        assertEquals("r2", merged.active!!.refreshToken)
        assertEquals(listOf("r1"), dropped)

        val removed = merged.without("u1")
        assertNull(removed.activeId)
        assertFalse(removed.accounts.any())
    }
}
