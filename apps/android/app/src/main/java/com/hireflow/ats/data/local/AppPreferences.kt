package com.hireflow.ats.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

private val Context.appPrefs: DataStore<Preferences> by preferencesDataStore(name = "app_prefs")

/** Non-secret app state in DataStore: update-check bookkeeping and notification sync cursor. */
@Singleton
class AppPreferences @Inject constructor(@ApplicationContext private val context: Context) {
    private val lastUpdateCheck = longPreferencesKey("last_update_check_ms")
    private val remindLaterVersion = intPreferencesKey("remind_later_version_code")
    private val remindLaterUntil = longPreferencesKey("remind_later_until_ms")
    private val lastNotificationSeen = stringPreferencesKey("last_notification_seen_at")
    private val pendingUpdateWorkId = stringPreferencesKey("pending_update_work_id")
    private val dynamicColorKey = booleanPreferencesKey("dynamic_color")
    private val appLockKey = booleanPreferencesKey("app_lock")
    private val themeModeKey = stringPreferencesKey("theme_mode")
    private val serverUrlKey = stringPreferencesKey("server_url")

    /** A server address chosen on the sign-in screen, or null for the one the app was built with. */
    val serverUrl: Flow<String?> = context.appPrefs.data.map { it[serverUrlKey] }
    suspend fun setServerUrl(url: String?) = context.appPrefs.edit { if (url == null) it.remove(serverUrlKey) else it[serverUrlKey] = url }.let { }

    /** "SYSTEM" (follow the phone), "LIGHT" or "DARK". */
    val themeMode: Flow<String> = context.appPrefs.data.map { it[themeModeKey] ?: "SYSTEM" }
    suspend fun setThemeMode(mode: String) = context.appPrefs.edit { it[themeModeKey] = mode }.let { }

    /** Material You: take colours from the wallpaper on Android 12+. Off keeps the HireFlow coral. */
    val dynamicColor: Flow<Boolean> = context.appPrefs.data.map { it[dynamicColorKey] ?: false }
    suspend fun setDynamicColor(on: Boolean) = context.appPrefs.edit { it[dynamicColorKey] = on }.let { }

    /** Ask for fingerprint, face or device PIN when the app is opened. */
    val appLock: Flow<Boolean> = context.appPrefs.data.map { it[appLockKey] ?: false }
    suspend fun setAppLock(on: Boolean) = context.appPrefs.edit { it[appLockKey] = on }.let { }

    val lastUpdateCheckMs: Flow<Long> = context.appPrefs.data.map { it[lastUpdateCheck] ?: 0L }

    suspend fun lastUpdateCheck(): Long = lastUpdateCheckMs.first()
    suspend fun setLastUpdateCheck(ms: Long) = context.appPrefs.edit { it[lastUpdateCheck] = ms }.let { }

    suspend fun remindLater(versionCode: Int, untilMs: Long) = context.appPrefs.edit {
        it[remindLaterVersion] = versionCode
        it[remindLaterUntil] = untilMs
    }.let { }

    suspend fun isSnoozed(versionCode: Int, now: Long): Boolean {
        val p = context.appPrefs.data.first()
        return p[remindLaterVersion] == versionCode && (p[remindLaterUntil] ?: 0L) > now
    }

    suspend fun lastNotificationSeen(): String? = context.appPrefs.data.first()[lastNotificationSeen]
    suspend fun setLastNotificationSeen(iso: String) = context.appPrefs.edit { it[lastNotificationSeen] = iso }.let { }

    suspend fun pendingUpdateWork(): String? = context.appPrefs.data.first()[pendingUpdateWorkId]
    suspend fun setPendingUpdateWork(id: String?) = context.appPrefs.edit {
        if (id == null) it.remove(pendingUpdateWorkId) else it[pendingUpdateWorkId] = id
    }.let { }
}
