package com.hireflow.ats.data.local

import com.hireflow.ats.BuildConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject
import javax.inject.Singleton

/**
 * The HireFlow server this phone talks to. It starts as the address the app was built with and can be
 * changed on the sign-in screen, so the same APK works against a laptop on the local network or a
 * deployed server. The choice is stored on the device.
 */
@Singleton
class ServerConfig @Inject constructor(private val prefs: AppPreferences) {
    private val _url = MutableStateFlow(runBlocking { prefs.serverUrl.first() } ?: BuildConfig.API_BASE_URL)
    val url: StateFlow<String> = _url.asStateFlow()
    val current: String get() = _url.value
    val isDefault: Boolean get() = _url.value == BuildConfig.API_BASE_URL

    suspend fun set(normalized: String) { prefs.setServerUrl(normalized); _url.value = normalized }
    suspend fun reset() { prefs.setServerUrl(null); _url.value = BuildConfig.API_BASE_URL }

    companion object {
        /**
         * Turns what someone types ("10.0.0.5:4000", "https://hr.example.com") into the API base URL
         * ("http://10.0.0.5:4000/api/v1/"). Plain HTTP is allowed only for addresses on a private
         * network and only in builds made for local testing; anything else must use HTTPS.
         */
        fun normalize(input: String, allowLanHttp: Boolean = BuildConfig.ALLOW_LAN_HTTP): Result<String> {
            val raw = input.trim().trimEnd('/')
            if (raw.isEmpty()) return Result.failure(IllegalArgumentException("Enter the server address, for example 192.168.1.20:4000"))
            val hasScheme = raw.startsWith("http://", ignoreCase = true) || raw.startsWith("https://", ignoreCase = true)
            val hostGuess = raw.substringAfter("://").substringBefore('/').substringBefore(':')
            val withScheme = if (hasScheme) raw else (if (isPrivateHost(hostGuess)) "http://$raw" else "https://$raw")
            val parsed = withScheme.toHttpUrlOrNull() ?: return Result.failure(IllegalArgumentException("That does not look like a server address"))
            if (!parsed.host.contains('.') && parsed.host != "localhost") return Result.failure(IllegalArgumentException("That does not look like a server address"))
            if (!parsed.isHttps) {
                if (!isPrivateHost(parsed.host)) return Result.failure(IllegalArgumentException("Use https:// for servers on the internet. Plain http is only for your own local network."))
                if (!allowLanHttp) return Result.failure(IllegalArgumentException("This build only connects over https"))
            }
            val path = parsed.encodedPath.trimEnd('/')
            val base = parsed.newBuilder().encodedPath(if (path.endsWith("/api/v1")) "$path/" else "$path/api/v1/").query(null).fragment(null).build()
            return Result.success(base.toString())
        }

        /** Loopback, the emulator's host alias, private IPv4 ranges and .local names. */
        fun isPrivateHost(host: String): Boolean {
            val h = host.lowercase()
            if (h == "localhost" || h == "10.0.2.2" || h.endsWith(".local")) return true
            val p = h.split('.').mapNotNull { it.toIntOrNull() }
            if (p.size != 4 || p.any { it !in 0..255 }) return false
            return p[0] == 127 || p[0] == 10 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && p[1] in 16..31)
        }
    }
}

/** Sends every API call to the chosen server: the build-time base is replaced by [ServerConfig.current]. */
class ServerUrlInterceptor @Inject constructor(private val server: ServerConfig) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val req = chain.request()
        val url = req.url.toString()
        if (server.isDefault || !url.startsWith(BuildConfig.API_BASE_URL)) return chain.proceed(req)
        val target: HttpUrl = (server.current + url.removePrefix(BuildConfig.API_BASE_URL)).toHttpUrlOrNull() ?: return chain.proceed(req)
        return chain.proceed(req.newBuilder().url(target).build())
    }
}
