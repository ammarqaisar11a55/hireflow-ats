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
                if (tokens.accessToken == null) { delay(2_000); continue }
                val request = Request.Builder().url(BuildConfig.API_BASE_URL + "events/stream").header("Accept", "text/event-stream").build()
                try {
                    client.newCall(request).execute().use { response ->
                        if (!response.isSuccessful) throw java.io.IOException("stream ${response.code}")
                        attempt = 0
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
                _state.value = SyncState.Reconnecting
                attempt++
                delay(minOf(30_000L, 1_000L shl minOf(attempt, 5)))
            }
        }
    }

    fun stop() {
        job?.cancel()
        job = null
        _state.value = SyncState.Idle
    }
}
