package com.hireflow.ats.data.remote

import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.TokenStore
import kotlinx.coroutines.runBlocking
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import javax.inject.Inject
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
 * On 401, renews the session through [SessionRefresher] (shared with start-up restore and the
 * background worker, so only one refresh runs at a time) and retries with the new access token.
 * A rejected refresh clears the session and returns the UI to sign-in.
 */
@Singleton
class TokenAuthenticator @Inject constructor(
    private val refresher: SessionRefresher,
    private val events: SessionEvents,
) : Authenticator {
    override fun authenticate(route: Route?, response: Response): Request? {
        // Sign-in, refresh and the like carry no session to renew. These two do, so an expired access
        // token is renewed for them as for any other request.
        val path = response.request.url.encodedPath
        if (path.contains("/auth/") && !path.endsWith("/auth/change-password") && !path.endsWith("/auth/resend-verification")) return null
        if (responseCount(response) >= 2) return null
        val failedToken = response.request.header("Authorization")?.removePrefix("Bearer ")
        return when (val result = runBlocking { refresher.refresh(failedToken) }) {
            is RefreshResult.Success -> retry(response.request, result.accessToken)
            RefreshResult.NoSession, RefreshResult.Rejected -> null.also { events.signalExpired() }
            is RefreshResult.Failed -> null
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
