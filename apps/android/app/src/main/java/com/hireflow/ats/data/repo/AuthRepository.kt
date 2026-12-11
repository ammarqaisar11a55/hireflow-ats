package com.hireflow.ats.data.repo

import com.hireflow.ats.data.local.TokenStore
import com.hireflow.ats.data.remote.ApiFailure
import com.hireflow.ats.data.remote.RefreshResult
import com.hireflow.ats.data.remote.EmailRequest
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.LoginRequest
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.RefreshRequest
import com.hireflow.ats.data.remote.RegisterRequest
import com.hireflow.ats.data.remote.SessionDto
import com.hireflow.ats.data.remote.SessionEvents
import com.hireflow.ats.data.remote.SessionRefresher
import com.hireflow.ats.data.remote.apiCall
import com.hireflow.ats.data.remote.toAppError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import javax.inject.Inject
import javax.inject.Singleton

sealed interface SessionState {
    data object Restoring : SessionState
    data object SignedOut : SessionState
    data class SignedIn(val me: MeDto) : SessionState
}

@Singleton
class AuthRepository @Inject constructor(
    private val api: HireFlowApi,
    private val refresher: SessionRefresher,
    private val tokens: TokenStore,
    val sessionEvents: SessionEvents,
) {
    private val _state = MutableStateFlow<SessionState>(SessionState.Restoring)
    val state: StateFlow<SessionState> = _state

    /** Restores a session from the Keystore-protected refresh token, rotating it. */
    suspend fun restore() {
        when (val result = refresher.refresh(staleAccessToken = null)) {
            is RefreshResult.Success -> try {
                _state.value = SessionState.SignedIn(api.me().data)
            } catch (e: Exception) {
                if (!e.toAppError().offline) tokens.clear()
                _state.value = SessionState.SignedOut
            }
            RefreshResult.NoSession, RefreshResult.Rejected -> _state.value = SessionState.SignedOut
            is RefreshResult.Failed -> {
                // Offline: keep the stored session so the user can retry when the connection returns.
                if (!result.cause.toAppError().offline) tokens.clear()
                _state.value = SessionState.SignedOut
            }
        }
    }

    private suspend fun adopt(session: SessionDto) {
        tokens.setAccessToken(session.accessToken)
        session.refreshToken?.let { tokens.saveRefreshToken(it) }
        _state.value = SessionState.SignedIn(api.me().data)
    }

    suspend fun login(email: String, password: String): Result<Unit> = apiCall { adopt(api.login(LoginRequest(email.trim(), password)).data) }
    suspend fun register(name: String, email: String, password: String): Result<Unit> = apiCall { adopt(api.register(RegisterRequest(name.trim(), email.trim(), password)).data) }
    suspend fun forgotPassword(email: String): Result<String> = apiCall { api.forgotPassword(EmailRequest(email.trim())).data.message }
    suspend fun resendVerification(): Result<String> = apiCall { api.resendVerification().data.message }

    suspend fun reloadMe(): Result<MeDto> = apiCall { api.me().data.also { _state.value = SessionState.SignedIn(it) } }

    suspend fun logout() {
        tokens.refreshToken()?.let { runCatching { api.logout(RefreshRequest(it)) } }
        tokens.clear()
        _state.value = SessionState.SignedOut
    }

    suspend fun onSessionExpired() {
        tokens.clear()
        _state.value = SessionState.SignedOut
    }

    companion object {
        fun failureMessage(t: Throwable) = (t as? ApiFailure)?.error?.message ?: t.toAppError().message
    }
}
