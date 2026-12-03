package com.hireflow.ats.updater

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.KeyValue
import com.hireflow.ats.ui.theme.Hf
import java.util.Locale

fun formatBytes(bytes: Long): String = if (bytes >= 1024 * 1024) String.format(Locale.US, "%.1f MB", bytes / 1048576.0) else "${(bytes / 1024).coerceAtLeast(1)} KB"

/** Native bottom sheet for a new stable release: what changes, how big, and the user's choice. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UpdateSheet(state: UpdateUiState, onUpdate: () -> Unit, onInstall: () -> Unit, onLater: () -> Unit, onRetry: () -> Unit, onDismiss: () -> Unit) {
    val info = state.info ?: return
    val t = Hf.tokens
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = { !info.mandatory || it != androidx.compose.material3.SheetValue.Hidden })
    ModalBottomSheet(onDismissRequest = { if (!info.mandatory) onDismiss() }, sheetState = sheet, containerColor = Hf.colors.cotton) {
        Column(Modifier.fillMaxWidth().padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(t.spaceMd)) {
            Text(if (info.mandatory) "Update required" else "A new version is ready", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
            if (info.mandatory) Text("This version of HireFlow is no longer supported. Update to keep using the app.", style = MaterialTheme.typography.bodyMedium)
            Column(verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                KeyValue("Installed", state.installedVersion)
                KeyValue("Available", info.versionName)
                KeyValue("Download", formatBytes(info.apkSize))
            }
            if (info.releaseNotes.isNotBlank()) {
                Text("What changed", style = MaterialTheme.typography.titleSmall)
                Text(info.releaseNotes, style = MaterialTheme.typography.bodyMedium, color = Hf.colors.ink2, modifier = Modifier.heightIn(max = 180.dp).verticalScroll(rememberScrollState()))
            }
            when (state.phase) {
                UpdatePhase.Downloading, UpdatePhase.Verifying -> {
                    LinearProgressIndicator(progress = { state.progress / 100f }, modifier = Modifier.fillMaxWidth(), color = Hf.colors.ink, trackColor = Hf.colors.paper3)
                    Text(
                        if (state.phase == UpdatePhase.Verifying) "Checking the download's checksum and signature…" else "Downloading ${state.progress}%",
                        style = MaterialTheme.typography.bodySmall, color = Hf.colors.muted,
                    )
                    state.error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Hf.colors.muted) }
                }
                UpdatePhase.ReadyToInstall, UpdatePhase.NeedsPermission, UpdatePhase.Installing, UpdatePhase.AwaitingConfirmation -> {
                    Text(
                        when (state.phase) {
                            UpdatePhase.NeedsPermission -> "Android needs your permission for HireFlow to install updates. Turn on \"Allow from this source\", then come back."
                            UpdatePhase.AwaitingConfirmation -> "Confirm the update in the Android dialog."
                            else -> "Verified: the checksum and signing certificate match this release. Android will ask you to confirm."
                        },
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    state.error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Hf.colors.error) }
                    HfButton("Install update", onInstall, Modifier.fillMaxWidth(), loading = state.phase == UpdatePhase.Installing)
                }
                UpdatePhase.Failed -> {
                    Text(state.error ?: "The update failed.", style = MaterialTheme.typography.bodyMedium, color = Hf.colors.error)
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        HfButton("Try again", onRetry, Modifier.weight(1f))
                        if (!info.mandatory) HfButton("Remind me later", onLater, Modifier.weight(1f), kind = ButtonKind.Secondary)
                    }
                }
                else -> Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                    HfButton("Update now", onUpdate, Modifier.weight(1f))
                    if (!info.mandatory) HfButton("Remind me later", onLater, Modifier.weight(1f), kind = ButtonKind.Secondary)
                }
            }
        }
    }
}
