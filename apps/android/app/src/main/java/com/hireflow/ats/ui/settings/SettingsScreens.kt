package com.hireflow.ats.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.NotificationDto
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.data.repo.HireFlowRepository
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.ui.candidate.RefreshingViewModel
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.EmptyState
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.KeyValue
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.theme.Hf
import com.hireflow.ats.updater.UpdatePhase
import com.hireflow.ats.updater.UpdateViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.launch
import javax.inject.Inject

@Composable
fun SettingsScreen(me: MeDto, auth: AuthRepository, updates: UpdateViewModel, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    val update by updates.state.collectAsStateWithLifecycle()
    var resent by rememberSaveable { mutableStateOf<String?>(null) }
    HfScreen("Settings", onBack = onBack) {
        item {
            StockCard {
                Text("Account", style = MaterialTheme.typography.titleMedium)
                KeyValue("Name", me.name)
                KeyValue("Email", me.email)
                KeyValue("Role", Labels.role(me.role))
                me.organization?.let { KeyValue("Organization", it.name) }
                if (me.role == "CANDIDATE" && !me.isVerified) {
                    MetaText("Your email is not confirmed yet. Confirm it to apply for vacancies.")
                    if (resent != null) Text(resent!!, style = MaterialTheme.typography.bodySmall, color = Hf.colors.success)
                    else HfButton("Send confirmation email", { scope.launch { auth.resendVerification().onSuccess { resent = it } } }, small = true, kind = ButtonKind.Secondary)
                }
            }
        }
        item {
            StockCard {
                Text("App version", style = MaterialTheme.typography.titleMedium)
                KeyValue("Installed", "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                KeyValue("Last checked", if (update.lastCheckedMs > 0) Dates.dateTime(java.time.Instant.ofEpochMilli(update.lastCheckedMs).toString()) else "Not yet")
                MetaText("Updates come from signed stable releases on GitHub. Android asks you to confirm every install.")
                when (update.phase) {
                    UpdatePhase.UpToDate -> Text("You have the latest version.", style = MaterialTheme.typography.bodyMedium, color = Hf.colors.success)
                    UpdatePhase.Failed -> Text(update.error ?: "The check failed.", style = MaterialTheme.typography.bodyMedium, color = Hf.colors.error)
                    UpdatePhase.Available, UpdatePhase.Downloading, UpdatePhase.Verifying, UpdatePhase.ReadyToInstall, UpdatePhase.NeedsPermission ->
                        TextButton(onClick = updates::openSheet) { Text("Version ${update.info?.versionName} is available") }
                    else -> Unit
                }
                HfButton("Check for updates", updates::checkNow, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, loading = update.phase == UpdatePhase.Checking)
            }
        }
        item { HfButton("Sign out", { scope.launch { auth.logout() } }, Modifier.fillMaxWidth(), kind = ButtonKind.Danger) }
    }
}

@HiltViewModel
class NotificationsViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<List<NotificationDto>>(repo, "notification") {
    init { refresh() }
    override suspend fun fetch() = repo.notifications().map { it.data }
    fun markRead(id: String) = viewModelScope.launch { repo.markRead(id); refresh() }
    fun markAll() = viewModelScope.launch { repo.markAllRead(); refresh() }
}

@Composable
fun NotificationsScreen(onBack: () -> Unit, vm: NotificationsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    HfScreen(
        "Notifications", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        actions = { TextButton(onClick = vm::markAll) { Text("Mark all read") } },
    ) {
        loadContent(state, vm::refresh) { list ->
            if (list.isEmpty()) item { EmptyState("You are up to date", "Application updates, interviews and decisions arrive here and on the web.") }
            items(list, key = { it.id }) { n ->
                Column(Modifier.fillMaxWidth().clickable { if (!n.isRead) vm.markRead(n.id) }.padding(vertical = Hf.tokens.spaceXs)) {
                    Text(n.title, style = if (n.isRead) MaterialTheme.typography.bodyLarge else MaterialTheme.typography.titleSmall)
                    Text(n.message, style = MaterialTheme.typography.bodyMedium, color = Hf.colors.ink2)
                    MetaText(Dates.relative(n.createdAt) + if (!n.isRead) ", unread" else "")
                }
            }
        }
    }
}
