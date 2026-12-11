package com.hireflow.ats.data.local

import kotlinx.serialization.Serializable

/** What the account switcher shows for one signed-in account. Never holds a token or a password. */
@Serializable
data class SavedAccount(
    val id: String,
    val name: String = "",
    val email: String = "",
    val role: String = "",
    val organizationName: String? = null,
    val lastUsedAt: Long = 0,
)

@Serializable
data class StoredAccount(val account: SavedAccount, val refreshToken: String)

/**
 * Every account signed in on this phone, as Instagram keeps them: each with its own refresh token,
 * one of them active. The whole vault is encrypted at rest by [SecureTokenStore]. All operations
 * return a new vault, so they can be tested without Android.
 */
@Serializable
data class AccountVault(val accounts: List<StoredAccount> = emptyList(), val activeId: String? = null) {
    val active: StoredAccount? get() = accounts.firstOrNull { it.account.id == activeId }

    /** Saved accounts, most recently used first. */
    val summaries: List<SavedAccount> get() = accounts.map { it.account }.sortedByDescending { it.lastUsedAt }

    /** A freshly signed-in account whose profile is not known yet; it becomes the active one. */
    fun withNewAccount(pendingId: String, refreshToken: String, now: Long): AccountVault =
        copy(accounts = accounts + StoredAccount(SavedAccount(id = pendingId, lastUsedAt = now), refreshToken), activeId = pendingId)

    fun withActiveRefreshToken(token: String): AccountVault =
        copy(accounts = accounts.map { if (it.account.id == activeId) it.copy(refreshToken = token) else it })

    /**
     * Records the active account's profile. A pending account takes its real id here; if the same
     * person was already saved (signed in twice), the older entry is dropped and its refresh token
     * is returned so the caller can end that session on the server.
     */
    fun withActiveProfile(profile: SavedAccount): Pair<AccountVault, List<String>> {
        val current = active ?: return this to emptyList()
        val duplicates = accounts.filter { it.account.id == profile.id && it !== current }
        val updated = current.copy(account = profile.copy(lastUsedAt = maxOf(profile.lastUsedAt, current.account.lastUsedAt)))
        val next = accounts.filterNot { it in duplicates }.map { if (it === current) updated else it }
        return copy(accounts = next, activeId = profile.id) to duplicates.map { it.refreshToken }
    }

    fun activate(id: String?, now: Long): AccountVault = when {
        id == null -> copy(activeId = null)
        accounts.none { it.account.id == id } -> this
        else -> copy(
            activeId = id,
            accounts = accounts.map { if (it.account.id == id) it.copy(account = it.account.copy(lastUsedAt = now)) else it },
        )
    }

    fun without(id: String): AccountVault =
        copy(accounts = accounts.filterNot { it.account.id == id }, activeId = activeId.takeUnless { it == id })

    companion object {
        /** The most accounts one phone keeps signed in, as on Instagram. */
        const val MAX_ACCOUNTS = 5
        const val PENDING_PREFIX = "pending-"
        /** The id given to a session saved by an app version before multiple accounts. */
        const val LEGACY_ID = "pending-legacy"
    }
}
