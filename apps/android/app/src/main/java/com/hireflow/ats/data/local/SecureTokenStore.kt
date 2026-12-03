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
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.inject.Inject
import javax.inject.Singleton

private val Context.sessionStore: DataStore<Preferences> by preferencesDataStore(name = "session")

/**
 * Session credentials at rest. The refresh token is encrypted with an AES-256-GCM key that is
 * generated inside, and never leaves, the Android Keystore; DataStore only ever holds ciphertext.
 * The short-lived access token lives in memory only. Passwords are never stored.
 */
interface TokenStore {
    suspend fun refreshToken(): String?
    suspend fun saveRefreshToken(token: String)
    suspend fun clear()
    val accessToken: String?
    fun setAccessToken(token: String?)
}

@Singleton
class SecureTokenStore @Inject constructor(@ApplicationContext private val context: Context) : TokenStore {
    private val key = stringPreferencesKey("refresh_token_enc")
    private val mutex = Mutex()
    @Volatile override var accessToken: String? = null
        private set

    override fun setAccessToken(token: String?) {
        accessToken = token
    }

    override suspend fun refreshToken(): String? = mutex.withLock {
        val stored = context.sessionStore.data.map { it[key] }.first() ?: return@withLock null
        runCatching { KeystoreCipher.decrypt(stored) }.getOrElse {
            // Key invalidated (device reset, restore to a new device): the session cannot be recovered.
            context.sessionStore.edit { it.remove(key) }
            null
        }
    }

    override suspend fun saveRefreshToken(token: String) = mutex.withLock {
        val encrypted = KeystoreCipher.encrypt(token)
        context.sessionStore.edit { it[key] = encrypted }
        Unit
    }

    override suspend fun clear() = mutex.withLock {
        accessToken = null
        context.sessionStore.edit { it.remove(key) }
        Unit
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
