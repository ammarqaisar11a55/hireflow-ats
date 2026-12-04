package com.hireflow.ats.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.imePadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Dns
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.NetworkCheck
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.ServerConfig
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.theme.Hf
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit
import javax.inject.Inject

/** What the last connection test found, in words a person can act on. */
data class ServerCheck(val busy: Boolean = false, val ok: Boolean? = null, val message: String? = null)

@HiltViewModel
class ServerViewModel @Inject constructor(private val server: ServerConfig) : ViewModel() {
    val url: StateFlow<String> = server.url
    private val _check = MutableStateFlow(ServerCheck())
    val check: StateFlow<ServerCheck> = _check.asStateFlow()
    private val probe = OkHttpClient.Builder().callTimeout(6, TimeUnit.SECONDS).build()

    fun clearCheck() { _check.value = ServerCheck() }

    /** Validates the address and calls its health endpoint; saves it when [save] and the server answers. */
    fun test(input: String, save: Boolean) = viewModelScope.launch {
        val normalized = ServerConfig.normalize(input).getOrElse { _check.value = ServerCheck(ok = false, message = it.message); return@launch }
        _check.value = ServerCheck(busy = true)
        val reached = withContext(Dispatchers.IO) {
            runCatching { probe.newCall(Request.Builder().url(normalized + "health").build()).execute().use { it.isSuccessful } }
        }
        _check.value = when {
            reached.getOrNull() == true -> {
                if (save) server.set(normalized)
                ServerCheck(ok = true, message = if (save) "Saved. HireFlow will use ${display(normalized)}." else "Connected to ${display(normalized)}.")
            }
            reached.isSuccess -> ServerCheck(ok = false, message = "The server answered but is not a HireFlow API. Check the address and port.")
            else -> ServerCheck(ok = false, message = "Could not reach ${display(normalized)}. Is the server running, and is this phone on the same Wi-Fi?")
        }
    }

    fun reset() = viewModelScope.launch { server.reset(); _check.value = ServerCheck(ok = true, message = "Using the default server again.") }

    companion object {
        /** "http://10.0.0.5:4000/api/v1/" shows as "10.0.0.5:4000". */
        fun display(url: String) = url.substringAfter("://").removeSuffix("/").removeSuffix("/api/v1")
    }
}

/** A row on the sign-in screens showing which server the app uses, opening a sheet to change it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ServerSetting(vm: ServerViewModel = hiltViewModel()) {
    val url by vm.url.collectAsStateWithLifecycle()
    val check by vm.check.collectAsStateWithLifecycle()
    var open by rememberSaveable { mutableStateOf(false) }
    var input by rememberSaveable { mutableStateOf("") }
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    TextButton(onClick = { input = ServerViewModel.display(url); vm.clearCheck(); open = true }, modifier = Modifier.fillMaxWidth()) {
        Icon(Icons.Outlined.Dns, contentDescription = null, modifier = Modifier.padding(end = t.spaceXs))
        Text("Server: ${ServerViewModel.display(url)}")
    }
    if (open) {
        ModalBottomSheet(onDismissRequest = { open = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            Column(Modifier.padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg).navigationBarsPadding().imePadding(), verticalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                Text("HireFlow server", style = MaterialTheme.typography.headlineSmall)
                MetaText(
                    if (BuildConfig.ALLOW_LAN_HTTP) "Enter the address of the computer or server running the HireFlow API, for example your laptop on this Wi-Fi: 192.168.1.20:4000. Servers on the internet need https://."
                    else "Enter the https address of your HireFlow server.",
                )
                HfTextField(input, { input = it; vm.clearCheck() }, "Server address", keyboardType = KeyboardType.Uri, leadingIcon = Icons.Outlined.Dns, help = "The phone and the server must be able to reach each other.")
                check.message?.let { msg ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                        Icon(if (check.ok == true) Icons.Outlined.CheckCircle else Icons.Outlined.ErrorOutline, contentDescription = null, tint = if (check.ok == true) Hf.colors.success else s.error)
                        Text(msg, style = MaterialTheme.typography.bodyMedium, color = if (check.ok == true) Hf.colors.success else s.error)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                    HfButton("Test", { vm.test(input, save = false) }, Modifier.weight(1f), kind = ButtonKind.Secondary, loading = check.busy, icon = Icons.Outlined.NetworkCheck)
                    HfButton("Save", { vm.test(input, save = true) }, Modifier.weight(1f), loading = check.busy)
                }
                HfButton("Use the default (${ServerViewModel.display(BuildConfig.API_BASE_URL)})", { vm.reset(); input = ServerViewModel.display(BuildConfig.API_BASE_URL) }, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet, small = true)
            }
        }
    }
}
