package com.hireflow.ats.data.remote

import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.TokenStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@Serializable data class ChangeEvent(val type: String, val resource: String, val resourceId: String? = null, val at: String? = null)

enum class SyncState { Idle, Live, Reconnecting, Offline }

/**
 * Listens to the API's Server-Sent Events change feed while the app is in the foreground.
 * Events carry identifiers only; repositories refetch through REST. When the stream is down,
 * screens still refresh on pull-to-refresh and on return to the foreground.
 *
 * Serverless hosts end long requests on a timer (Vercel after 60 seconds). A stream that was live
 * for at least [MIN_PLANNED_STREAM_MS] is reopened at once and the state stays Live, so the
 * "Reconnecting" badge only appears when reconnecting actually fails.
 */
@Singleton
class ChangeStream @Inject constructor(baseClient: OkHttpClient, private val tokens: TokenStore, private val json: Json) {
    private val client = baseClient.newBuilder().readTimeout(0, TimeUnit.MILLISECONDS).build()
    private val _events = MutableSharedFlow<ChangeEvent>(extraBufferCapacity = 64)
    val events: SharedFlow<ChangeEvent> = _events
    private val _state = MutableStateFlow(SyncState.Idle)
    val state: StateFlow<SyncState> = _state
    private var job: Job? = null

    fun start(scope: CoroutineScope) {
        if (job?.isActive == true) return
        job = scope.launch(Dispatchers.IO) {
            var attempt = 0
            while (isActive) {
                var liveSince = 0L
                if (tokens.accessToken == null) { delay(2_000); continue }
                val request = Request.Builder().url(BuildConfig.API_BASE_URL + "events/stream").header("Accept", "text/event-stream").build()
                try {
                    client.newCall(request).execute().use { response ->
                        if (!response.isSuccessful) throw java.io.IOException("stream ${response.code}")
                        attempt = 0
                        liveSince = System.currentTimeMillis()
                        _state.value = SyncState.Live
                        val source = response.body?.source() ?: return@use
                        var event: String? = null
                        while (isActive && !source.exhausted()) {
                            val line = source.readUtf8LineStrict()
                            when {
                                line.startsWith("event:") -> event = line.removePrefix("event:").trim()
                                line.startsWith("data:") && event == "change" ->
                                    runCatching { json.decodeFromString(ChangeEvent.serializer(), line.removePrefix("data:").trim()) }.getOrNull()?.let { _events.tryEmit(it) }
                                line.isEmpty() -> event = null
                            }
                        }
                    }
                } catch (_: Exception) {
                    // fall through to backoff
                }
                if (!isActive) break
                // A stream that was live for a while was most likely ended by the host's time limit:
                // reopen it at once and keep showing Live. If that attempt fails, liveSince stays 0
                // and the normal backoff (with the Reconnecting badge) applies.
                if (isPlannedEnd(liveSince, System.currentTimeMillis())) continue
                _state.value = SyncState.Reconnecting
                attempt++
                delay(minOf(30_000L, 1_000L shl minOf(attempt, 5)))
            }
        }
    }

    companion object {
        /** A stream that stayed live at least this long before ending is reopened at once, without backoff. */
        const val MIN_PLANNED_STREAM_MS = 5_000L

        fun isPlannedEnd(liveSince: Long, endedAt: Long): Boolean = liveSince > 0 && endedAt - liveSince >= MIN_PLANNED_STREAM_MS
    }

    /** Reconnects with the current access token, for example after switching accounts. */
    fun restart(scope: CoroutineScope) {
        stop()
        start(scope)
    }

    fun stop() {
        job?.cancel()
        job = null
        _state.value = SyncState.Idle
    }
}
