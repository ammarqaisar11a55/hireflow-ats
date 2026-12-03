package com.hireflow.ats.data.remote

import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.TokenStore
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import javax.inject.Inject
import javax.inject.Provider
import javax.inject.Singleton

/** Identifies the client and attaches the in-memory access token. */
class AuthInterceptor @Inject constructor(private val tokens: TokenStore) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val builder = chain.request().newBuilder()
            .header("X-Client-Type", "android")
            .header("User-Agent", "HireFlow-Android/${BuildConfig.VERSION_NAME}")
        tokens.accessToken?.let { builder.header("Authorization", "Bearer $it") }
        return chain.proceed(builder.build())
    }
}

/** Emits when the session can no longer be renewed, so the UI returns to sign-in. */
@Singleton
class SessionEvents @Inject constructor() {
    private val _expired = kotlinx.coroutines.flow.MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val expired: kotlinx.coroutines.flow.SharedFlow<Unit> = _expired
    fun signalExpired() { _expired.tryEmit(Unit) }
}

/**
 * On 401, rotates the refresh token once (serialised, so concurrent requests share one refresh)
 * and retries with the new access token. A failed or reused refresh clears the session.
 */
@Singleton
class TokenAuthenticator @Inject constructor(
    private val tokens: TokenStore,
    private val refreshApi: Provider<AuthRefreshApi>,
    private val events: SessionEvents,
) : Authenticator {
    private val mutex = Mutex()

    override fun authenticate(route: Route?, response: Response): Request? {
        if (response.request.url.encodedPath.contains("/auth/")) return null
        if (responseCount(response) >= 2) return null
        val failedToken = response.request.header("Authorization")?.removePrefix("Bearer ")
        return runBlocking {
            mutex.withLock {
                // Another request may have refreshed while this one waited.
                val current = tokens.accessToken
                if (current != null && current != failedToken) return@withLock retry(response.request, current)
                val refresh = tokens.refreshToken() ?: return@withLock null.also { events.signalExpired() }
                runCatching { refreshApi.get().refresh(RefreshRequest(refresh)).data }
                    .fold(
                        onSuccess = { session ->
                            tokens.setAccessToken(session.accessToken)
                            session.refreshToken?.let { tokens.saveRefreshToken(it) }
                            retry(response.request, session.accessToken)
                        },
                        onFailure = {
                            if (it is retrofit2.HttpException && it.code() == 401) {
                                tokens.clear()
                                events.signalExpired()
                            }
                            null
                        },
                    )
            }
        }
    }

    private fun retry(request: Request, token: String) = request.newBuilder().header("Authorization", "Bearer $token").build()

    private fun responseCount(response: Response): Int {
        var r: Response? = response
        var n = 1
        while (r?.priorResponse != null) { n++; r = r.priorResponse }
        return n
    }
}
