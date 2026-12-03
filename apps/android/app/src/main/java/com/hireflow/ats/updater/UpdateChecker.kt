package com.hireflow.ats.updater

import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.AppPreferences
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import javax.inject.Inject
import javax.inject.Named
import javax.inject.Singleton

data class UpdateInfo(
    val versionName: String,
    val versionCode: Int,
    val releaseNotes: String,
    val apkUrl: String,
    val apkAssetName: String,
    val apkSize: Long,
    val sha256: String,
    val signingCertSha256: String?,
    val mandatory: Boolean,
)

sealed interface UpdateCheckResult {
    data object NotDue : UpdateCheckResult
    data object UpToDate : UpdateCheckResult
    data object Snoozed : UpdateCheckResult
    data class Available(val info: UpdateInfo) : UpdateCheckResult
    data class Failed(val message: String) : UpdateCheckResult
}

/**
 * Finds the newest stable release on GitHub. /releases/latest never returns drafts or
 * prereleases; both flags are still checked so a misconfigured release is ignored.
 */
@Singleton
class UpdateChecker(
    private val client: OkHttpClient,
    private val prefs: AppPreferences?,
    private val apiBase: String,
    private val owner: String,
    private val repo: String,
    private val installedVersionCode: () -> Int,
    private val now: () -> Long = System::currentTimeMillis,
) {
    @Inject constructor(@Named("github") client: OkHttpClient, prefs: AppPreferences) :
        this(client, prefs, "https://api.github.com", BuildConfig.UPDATE_OWNER, BuildConfig.UPDATE_REPO, { BuildConfig.VERSION_CODE })

    private val json = Json { ignoreUnknownKeys = true }

    suspend fun check(force: Boolean): UpdateCheckResult = withContext(Dispatchers.IO) {
        val last = prefs?.lastUpdateCheck() ?: 0L
        if (!force && !VersionPolicy.isDue(last, now())) return@withContext UpdateCheckResult.NotDue
        val result = runCatching { fetch() }.getOrElse { e ->
            UpdateCheckResult.Failed(
                when (e) {
                    is InvalidManifestException -> e.message ?: "The release manifest is invalid."
                    is IOException -> "Could not reach GitHub to check for updates. Check your connection."
                    else -> "The update check failed."
                },
            )
        }
        if (result !is UpdateCheckResult.Failed) prefs?.setLastUpdateCheck(now())
        if (result is UpdateCheckResult.Available && !force && !result.info.mandatory && prefs?.isSnoozed(result.info.versionCode, now()) == true) {
            return@withContext UpdateCheckResult.Snoozed
        }
        result
    }

    private suspend fun fetch(): UpdateCheckResult {
        val releaseText = get("$apiBase/repos/$owner/$repo/releases/latest", accept = "application/vnd.github+json")
            ?: return UpdateCheckResult.UpToDate // 404: no stable release published yet
        val release = json.decodeFromString(GitHubRelease.serializer(), releaseText)
        if (release.draft || release.prerelease) return UpdateCheckResult.UpToDate
        val manifestAsset = release.assets.firstOrNull { it.name == "release-manifest.json" }
            ?: throw InvalidManifestException("The latest release has no release-manifest.json.")
        val manifest = ManifestParser.parse(get(manifestAsset.url, accept = "application/octet-stream") ?: throw IOException("manifest missing"))
        val apk = release.assets.firstOrNull { it.name == manifest.apkAssetName }
            ?: throw InvalidManifestException("The release does not contain ${manifest.apkAssetName}.")
        val installed = installedVersionCode()
        if (!VersionPolicy.isNewer(manifest.versionCode, installed)) return UpdateCheckResult.UpToDate
        return UpdateCheckResult.Available(
            UpdateInfo(
                versionName = manifest.versionName,
                versionCode = manifest.versionCode,
                releaseNotes = manifest.releaseNotes.ifBlank { release.body.orEmpty() },
                apkUrl = apk.url,
                apkAssetName = apk.name,
                apkSize = manifest.apkSize ?: apk.size,
                sha256 = manifest.sha256.lowercase(),
                signingCertSha256 = manifest.signingCertSha256?.let(VersionPolicy::normalizeDigest),
                mandatory = VersionPolicy.isMandatory(manifest.minSupportedVersionCode, installed),
            ),
        )
    }

    /** GET with a short retry for transient failures; null on 404. */
    private suspend fun get(url: String, accept: String): String? {
        var attempt = 0
        while (true) {
            try {
                val request = Request.Builder().url(url).header("Accept", accept).header("User-Agent", "HireFlow-Android-Updater").build()
                client.newCall(request).execute().use { r ->
                    if (r.code == 404) return null
                    if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
                    return r.body?.string() ?: throw IOException("empty body")
                }
            } catch (e: IOException) {
                if (++attempt >= 3) throw e
                delay(500L * attempt)
            }
        }
    }
}
