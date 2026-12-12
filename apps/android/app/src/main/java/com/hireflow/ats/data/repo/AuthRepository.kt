package com.hireflow.ats.data.repo

import com.hireflow.ats.data.local.AccountTokenStore
import com.hireflow.ats.data.local.AccountVault
import com.hireflow.ats.data.local.SavedAccount
import com.hireflow.ats.data.remote.AppError
import com.hireflow.ats.data.remote.ApiFailure
import com.hireflow.ats.data.remote.ChangePasswordRequest
import com.hireflow.ats.data.remote.UpdateUserRequest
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
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import javax.inject.Inject
import javax.inject.Singleton

sealed interface SessionState {
    data object Restoring : SessionState
    /** No active account. Accounts still saved on this phone are offered on the sign-in screen. */
    data object SignedOut : SessionState
    data class SignedIn(val me: MeDto) : SessionState
    /** Signing in to another account while [current] stays signed in; cancelling returns to it. */
    data class AddingAccount(val current: MeDto) : SessionState
}

/**
 * Sessions on this phone. Several accounts can be signed in at once, each with its own refresh
 * token, and one is active, as in Instagram's account switcher. Mobile only: the website keeps one
 * account per browser.
 */
@Singleton
class AuthRepository @Inject constructor(
    private val api: HireFlowApi,
    private val refresher: SessionRefresher,
    private val tokens: AccountTokenStore,
    val sessionEvents: SessionEvents,
) {
    private val _state = MutableStateFlow<SessionState>(SessionState.Restoring)
    val state: StateFlow<SessionState> = _state

    /** Accounts signed in on this phone, most recently used first. */
    val accounts: StateFlow<List<SavedAccount>> = tokens.accounts

    /** Restores the active account from its Keystore-protected refresh token, rotating it. */
    suspend fun restore() {
        when (val result = refresher.refresh(staleAccessToken = null)) {
            is RefreshResult.Success -> try {
                signIn(api.me().data)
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

    /**
     * Runs a change of account to its end even if the screen that started it goes away. Signing out
     * removes the Settings screen, and with it the coroutine that was running; stopping there would
     * leave the app between two accounts, or lose a refresh token the server has already replaced.
     */
    private suspend fun <T> toTheEnd(block: suspend () -> T): T = withContext(NonCancellable) { block() }

    private suspend fun signIn(me: MeDto) {
        // Signing in again to an account that was already saved replaces the older entry; end its session.
        tokens.saveActiveProfile(me.toSavedAccount()).forEach { endServerSession(it) }
        _state.value = SessionState.SignedIn(me)
    }

    private suspend fun endServerSession(refreshToken: String) {
        runCatching { api.logout(RefreshRequest(refreshToken)) }
    }

    /** Saves a new session as an extra account and makes it active; on failure the previous account stays active. */
    private suspend fun adopt(session: SessionDto): Unit = toTheEnd {
        val refresh = session.refreshToken ?: error("The server did not return a session for this app. Check the server address.")
        val previous = tokens.activeAccountId()
        val pending = tokens.addAccount(refresh, session.accessToken)
        try {
            signIn(api.me().data)
        } catch (e: Exception) {
            tokens.remove(pending)
            tokens.activate(previous)
            throw e
        }
    }

    private fun checkRoomFor(email: String) {
        val saved = accounts.value
        if (saved.size >= AccountVault.MAX_ACCOUNTS && saved.none { it.email.equals(email.trim(), ignoreCase = true) }) {
            throw ApiFailure(AppError("This phone already has ${AccountVault.MAX_ACCOUNTS} accounts signed in. Sign out of one in Settings first.", "TOO_MANY_ACCOUNTS"))
        }
    }

    suspend fun login(email: String, password: String): Result<Unit> = apiCall {
        checkRoomFor(email)
        adopt(api.login(LoginRequest(email.trim(), password)).data)
    }

    suspend fun register(name: String, email: String, password: String): Result<Unit> = apiCall {
        checkRoomFor(email)
        adopt(api.register(RegisterRequest(name.trim(), email.trim(), password)).data)
    }

    suspend fun forgotPassword(email: String): Result<String> = apiCall { api.forgotPassword(EmailRequest(email.trim())).data.message }
    suspend fun resendVerification(): Result<String> = apiCall { api.resendVerification().data.message }

    /** Reads the signed-in person again after their details or organization changed, and updates the account switcher. */
    suspend fun reloadMe(): Result<MeDto> = apiCall { api.me().data.also { signIn(it) } }

    /** Staff edit their own name and job title. Candidates do this in their profile. */
    suspend fun updateOwnDetails(name: String, title: String): Result<Unit> = apiCall {
        val me = (_state.value as? SessionState.SignedIn)?.me ?: error("Sign in first.")
        api.updateUser(me.id, UpdateUserRequest(name = name.trim(), title = title.trim()))
        signIn(api.me().data)
    }

    /**
     * Changes the password. The server then ends every session of this account, this phone's included,
     * so the app signs in again with the new password and the person stays signed in here.
     * Returns the message to show.
     */
    suspend fun changePassword(current: String, new: String): Result<String> = toTheEnd { apiCall { replacePassword(current, new) } }

    private suspend fun replacePassword(current: String, new: String): String {
        val me = (_state.value as? SessionState.SignedIn)?.me ?: error("Sign in first.")
        api.changePassword(ChangePasswordRequest(current, new))
        // From here the password is changed, whatever happens to the new sign-in.
        return runCatching { adopt(api.login(LoginRequest(me.email, new)).data) }.fold(
            onSuccess = { "Password changed. Your other devices were signed out." },
            onFailure = { "Password changed. You will be asked to sign in again with the new password." },
        )
    }

    /** A candidate closes their account for good. Another account saved on this phone takes over, if any. */
    suspend fun deleteAccount(): Result<Unit> = toTheEnd {
        apiCall {
            api.deleteMyAccount()
            leaveActiveAccount()
        }
    }

    /** Opens the sign-in screens for another account; the current one stays signed in. */
    fun startAddingAccount() {
        val current = (_state.value as? SessionState.SignedIn)?.me ?: return
        _state.value = SessionState.AddingAccount(current)
    }

    fun cancelAddingAccount() {
        val adding = _state.value as? SessionState.AddingAccount ?: return
        _state.value = SessionState.SignedIn(adding.current)
    }

    /**
     * Makes another saved account the active one. Its refresh token is rotated to get a fresh access
     * token. If that account's session has ended it is removed, and the previous account stays active.
     */
    suspend fun switchTo(id: String): Result<Unit> = toTheEnd { switchAccount(id) }

    private suspend fun switchAccount(id: String): Result<Unit> {
        val previous = tokens.activeAccountId()
        val current = _state.value
        if (id == previous && current is SessionState.SignedIn) return Result.success(Unit)
        val target = accounts.value.firstOrNull { it.id == id }
            ?: return Result.failure(ApiFailure(AppError("That account is no longer signed in on this phone.", "ACCOUNT_MISSING")))
        val previousAccess = tokens.accessToken
        tokens.activate(id)
        tokens.setAccessToken(null)
        val goBack: suspend () -> Unit = {
            tokens.activate(previous)
            if (previous != null && previousAccess != null) tokens.setAccessToken(previousAccess)
        }
        return when (val result = refresher.refresh(staleAccessToken = null)) {
            is RefreshResult.Success -> try {
                signIn(api.me().data)
                Result.success(Unit)
            } catch (e: Exception) {
                goBack()
                Result.failure(ApiFailure(e.toAppError()))
            }
            RefreshResult.NoSession, RefreshResult.Rejected -> {
                // The refresher already removed the ended session.
                goBack()
                Result.failure(ApiFailure(AppError("The session for ${target.email.ifBlank { "that account" }} has ended. Sign in to it again.", "SESSION_ENDED", 401)))
            }
            is RefreshResult.Failed -> {
                goBack()
                Result.failure(ApiFailure(result.cause.toAppError()))
            }
        }
    }

    /** Signs out of the active account only. Another saved account, if any, takes over, as on Instagram. */
    suspend fun logout(): Unit = toTheEnd {
        tokens.refreshToken()?.let { endServerSession(it) }
        leaveActiveAccount()
    }

    private suspend fun leaveActiveAccount() {
        tokens.clear()
        _state.value = SessionState.Restoring
        val next = accounts.value.firstOrNull()
        if (next == null || switchTo(next.id).isFailure) _state.value = SessionState.SignedOut
    }

    /** Signs out of every account on this phone. */
    suspend fun logoutAll(): Unit = toTheEnd {
        val refreshTokens = tokens.allRefreshTokens()
        tokens.activate(null)
        refreshTokens.forEach { endServerSession(it) }
        tokens.clearAll()
        _state.value = SessionState.SignedOut
    }

    /** Removes a saved account that is not the active one, ending its session on the server. */
    suspend fun forget(id: String) {
        if (id == tokens.activeAccountId()) return logout()
        toTheEnd {
            val refreshToken = tokens.remove(id)
            if (refreshToken != null) {
                // Sent without the active account's access token, so the sign-out is not recorded against it.
                val active = tokens.accessToken
                tokens.setAccessToken(null)
                endServerSession(refreshToken)
                tokens.setAccessToken(active)
            }
        }
    }

    suspend fun onSessionExpired() {
        tokens.clear()
        _state.value = SessionState.SignedOut
    }

    companion object {
        fun failureMessage(t: Throwable) = (t as? ApiFailure)?.error?.message ?: t.toAppError().message
    }
}

/** The switcher's copy of a profile; when it was last used is kept by the vault. */
fun MeDto.toSavedAccount() = SavedAccount(id = id, name = name, email = email, role = role, organizationName = organization?.name)
