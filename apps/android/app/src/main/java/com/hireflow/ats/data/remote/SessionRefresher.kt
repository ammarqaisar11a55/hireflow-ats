package com.hireflow.ats.data.remote

import com.hireflow.ats.data.local.TokenStore
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import javax.inject.Inject
import javax.inject.Provider
import javax.inject.Singleton

sealed interface RefreshResult {
    /** A usable access token: newly issued, or one another caller obtained while this one waited. */
    data class Success(val accessToken: String) : RefreshResult
    /** No refresh token is stored: the user is signed out. */
    data object NoSession : RefreshResult
    /** The server refused the refresh token (expired, revoked or reused); the session was cleared. */
    data object Rejected : RefreshResult
    /** The refresh could not complete (offline, timeout, server error); the stored session is kept. */
    data class Failed(val cause: Throwable) : RefreshResult
}

/**
 * The one place the app rotates its refresh token. Refresh tokens are single use: if two callers
 * (the 401 authenticator, session restore at start-up, the background notification worker) sent the
 * same token at once, the server would see the second as reuse and revoke the whole session. Every
 * caller therefore goes through this lock, and a caller that waited reuses the token the first one got.
 */
@Singleton
class SessionRefresher @Inject constructor(
    private val tokens: TokenStore,
    private val refreshApi: Provider<AuthRefreshApi>,
) {
    private val mutex = Mutex()

    /**
     * @param staleAccessToken the access token the caller found unusable, or null when it had none.
     * If the current token differs from it, someone else already refreshed and that token is returned.
     *
     * Not cancellable: the server replaces the single-use token as soon as it answers, so stopping
     * before the new one is saved would sign the user out.
     */
    suspend fun refresh(staleAccessToken: String?): RefreshResult = withContext(NonCancellable) { mutex.withLock { rotate(staleAccessToken) } }

    private suspend fun rotate(staleAccessToken: String?): RefreshResult {
        val current = tokens.accessToken
        if (current != null && current != staleAccessToken) return RefreshResult.Success(current)
        val refresh = tokens.refreshToken() ?: return RefreshResult.NoSession
        return runCatching { refreshApi.get().refresh(RefreshRequest(refresh)).data }.fold(
            onSuccess = { session ->
                tokens.setAccessToken(session.accessToken)
                session.refreshToken?.let { tokens.saveRefreshToken(it) }
                RefreshResult.Success(session.accessToken)
            },
            onFailure = { err ->
                if (err is retrofit2.HttpException && err.code() == 401) {
                    tokens.clear()
                    RefreshResult.Rejected
                } else {
                    RefreshResult.Failed(err)
                }
            },
        )
    }
}
