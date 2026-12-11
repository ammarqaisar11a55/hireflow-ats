package com.hireflow.ats.data.local

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import java.security.KeyStore
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.inject.Inject
import javax.inject.Singleton

private val Context.sessionStore: DataStore<Preferences> by preferencesDataStore(name = "session")

/**
 * Session credentials at rest. Refresh tokens are encrypted with an AES-256-GCM key that is
 * generated inside, and never leaves, the Android Keystore; DataStore only ever holds ciphertext.
 * Short-lived access tokens live in memory only. Passwords are never stored.
 *
 * [TokenStore] is the active account's session: what the network layer and [SessionRefresher]
 * read and rotate. [AccountTokenStore] adds the other accounts signed in on this phone.
 */
interface TokenStore {
    suspend fun refreshToken(): String?
    suspend fun saveRefreshToken(token: String)
    /** Ends the active account's session on this phone; other saved accounts stay signed in. */
    suspend fun clear()
    val accessToken: String?
    fun setAccessToken(token: String?)
}

interface AccountTokenStore : TokenStore {
    /** Saved accounts, most recently used first. Filled once the store has been read. */
    val accounts: StateFlow<List<SavedAccount>>
    suspend fun activeAccountId(): String?
    /** Saves a newly signed-in account and makes it active. Returns its temporary id. */
    suspend fun addAccount(refreshToken: String, accessToken: String): String
    /** Records the active account's profile; returns refresh tokens of duplicate entries it replaced. */
    suspend fun saveActiveProfile(profile: SavedAccount): List<String>
    /** Makes another saved account active (null: none). Its access token, if still in memory, is reused. */
    suspend fun activate(id: String?)
    /** Removes a saved account; returns its refresh token so its server session can be ended. */
    suspend fun remove(id: String): String?
    suspend fun allRefreshTokens(): List<String>
    suspend fun clearAll()
}

/** Where the encrypted vault is kept; in memory in unit tests. */
interface VaultPersistence {
    suspend fun read(): AccountVault?
    suspend fun write(vault: AccountVault)
}

open class VaultTokenStore(private val persistence: VaultPersistence, private val clock: () -> Long = System::currentTimeMillis) : AccountTokenStore {
    private val mutex = Mutex()
    private var vault: AccountVault? = null
    @Volatile private var activeId: String? = null
    private val accessTokens = ConcurrentHashMap<String, String>()
    private val _accounts = MutableStateFlow<List<SavedAccount>>(emptyList())
    override val accounts: StateFlow<List<SavedAccount>> = _accounts

    override val accessToken: String? get() = accessTokens[activeId ?: NO_ACCOUNT]

    override fun setAccessToken(token: String?) {
        val key = activeId ?: NO_ACCOUNT
        if (token == null) accessTokens.remove(key) else accessTokens[key] = token
    }

    private suspend fun loaded(): AccountVault = vault ?: (persistence.read() ?: AccountVault()).also { publish(it) }

    private fun publish(next: AccountVault) {
        vault = next
        activeId = next.activeId
        _accounts.value = next.summaries
    }

    private suspend fun update(change: (AccountVault) -> AccountVault): AccountVault {
        val next = change(loaded())
        persistence.write(next)
        publish(next)
        return next
    }

    override suspend fun refreshToken(): String? = mutex.withLock { loaded().active?.refreshToken }

    override suspend fun saveRefreshToken(token: String) = mutex.withLock { update { it.withActiveRefreshToken(token) }; Unit }

    override suspend fun clear() = mutex.withLock {
        val id = loaded().activeId
        accessTokens.remove(id ?: NO_ACCOUNT)
        if (id != null) update { it.without(id) }
        Unit
    }

    override suspend fun activeAccountId(): String? = mutex.withLock { loaded().activeId }

    override suspend fun addAccount(refreshToken: String, accessToken: String): String = mutex.withLock {
        val id = AccountVault.PENDING_PREFIX + UUID.randomUUID()
        update { it.withNewAccount(id, refreshToken, clock()) }
        accessTokens[id] = accessToken
        id
    }

    override suspend fun saveActiveProfile(profile: SavedAccount): List<String> = mutex.withLock {
        val before = loaded().activeId ?: return@withLock emptyList()
        var dropped = emptyList<String>()
        update { v -> v.withActiveProfile(profile).also { dropped = it.second }.first }
        if (before != profile.id) accessTokens.remove(before)?.let { accessTokens[profile.id] = it }
        dropped
    }

    override suspend fun activate(id: String?) = mutex.withLock { update { it.activate(id, clock()) }; Unit }

    override suspend fun remove(id: String): String? = mutex.withLock {
        accessTokens.remove(id)
        val token = loaded().accounts.firstOrNull { it.account.id == id }?.refreshToken
        update { it.without(id) }
        token
    }

    override suspend fun allRefreshTokens(): List<String> = mutex.withLock { loaded().accounts.map { it.refreshToken } }

    override suspend fun clearAll() = mutex.withLock {
        accessTokens.clear()
        update { AccountVault() }
        Unit
    }

    private companion object {
        const val NO_ACCOUNT = ""
    }
}

/** The vault as one Keystore-encrypted JSON value. Sessions saved by older versions are moved in once. */
@Singleton
class SecureTokenStore @Inject constructor(@ApplicationContext context: Context, json: Json) :
    VaultTokenStore(DataStoreVaultPersistence(context, json))

private class DataStoreVaultPersistence(private val context: Context, private val json: Json) : VaultPersistence {
    private val vaultKey = stringPreferencesKey("accounts_enc")
    private val legacyKey = stringPreferencesKey("refresh_token_enc")

    override suspend fun read(): AccountVault? {
        val prefs = context.sessionStore.data.first()
        prefs[vaultKey]?.let { stored ->
            return runCatching { json.decodeFromString(AccountVault.serializer(), KeystoreCipher.decrypt(stored)) }.getOrElse {
                // Key invalidated (device reset, restore to a new device): the sessions cannot be recovered.
                context.sessionStore.edit { it.remove(vaultKey) }
                null
            }
        }
        val legacy = prefs[legacyKey] ?: return null
        val token = runCatching { KeystoreCipher.decrypt(legacy) }.getOrNull()
        context.sessionStore.edit { it.remove(legacyKey) }
        if (token == null) return null
        val migrated = AccountVault().withNewAccount(AccountVault.LEGACY_ID, token, System.currentTimeMillis())
        write(migrated)
        return migrated
    }

    override suspend fun write(vault: AccountVault) {
        val encrypted = KeystoreCipher.encrypt(json.encodeToString(AccountVault.serializer(), vault))
        context.sessionStore.edit { it[vaultKey] = encrypted }
    }
}

internal object KeystoreCipher {
    private const val ALIAS = "hireflow_session_key"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, secretKey()) }
        val out = cipher.iv + cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(out, Base64.NO_WRAP)
    }

    fun decrypt(encoded: String): String {
        val bytes = Base64.decode(encoded, Base64.NO_WRAP)
        val iv = bytes.copyOfRange(0, 12)
        val cipher = Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv)) }
        return String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8)
    }
}
