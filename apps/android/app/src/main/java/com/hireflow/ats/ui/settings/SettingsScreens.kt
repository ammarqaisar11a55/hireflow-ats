package com.hireflow.ats.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Dns
import androidx.compose.material.icons.outlined.DoneAll
import androidx.compose.material.icons.outlined.Fingerprint
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.SwitchAccount
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.SystemUpdate
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.fragment.app.FragmentActivity
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.AccountVault
import com.hireflow.ats.data.local.AppPreferences
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.NotificationDto
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.data.repo.HireFlowRepository
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.ui.auth.LocalAccountSwitcher
import com.hireflow.ats.ui.candidate.RefreshingViewModel
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.Avatar
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.EmptyState
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.IconBadge
import com.hireflow.ats.ui.components.InfoRow
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.security.AppLock
import com.hireflow.ats.ui.theme.Hf
import com.hireflow.ats.updater.UpdatePhase
import com.hireflow.ats.updater.UpdateViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class SettingsViewModel @Inject constructor(private val prefs: AppPreferences) : ViewModel() {
    val appLock = prefs.appLock.stateIn(viewModelScope, SharingStarted.Eagerly, false)
    fun setAppLock(on: Boolean) = viewModelScope.launch { prefs.setAppLock(on) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(me: MeDto, auth: AuthRepository, updates: UpdateViewModel, onBack: () -> Unit, vm: SettingsViewModel = hiltViewModel()) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val update by updates.state.collectAsStateWithLifecycle()
    val lock by vm.appLock.collectAsStateWithLifecycle()
    var resent by rememberSaveable { mutableStateOf<String?>(null) }
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val lockAvailable = remember { AppLock.isAvailable(context) }
    val snackbar = remember { SnackbarHostState() }
    HfScreen("Settings", onBack = onBack, snackbar = snackbar) {
        item {
            StockCard {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                    Avatar(me.name, size = 56.dp)
                    Column(Modifier.weight(1f)) {
                        Text(me.name, style = MaterialTheme.typography.titleLarge)
                        MetaText(me.email)
                        MetaText(Labels.role(me.role) + (me.organization?.let { ", ${it.name}" } ?: ""))
                    }
                }
                if (me.role == "CANDIDATE" && !me.isVerified) {
                    MetaText("Your email is not confirmed yet. Confirm it to apply for vacancies.")
                    if (resent != null) Text(resent!!, style = MaterialTheme.typography.bodySmall, color = Hf.colors.success)
                    else HfButton("Send confirmation email", { scope.launch { auth.resendVerification().onSuccess { resent = it } } }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.MarkEmailRead)
                }
            }
        }
        item { SectionTitle("Your account") }
        item { AccountSettings(me, auth, onMessage = { scope.launch { snackbar.showSnackbar(it) } }) }
        item { SectionTitle("Accounts on this phone") }
        item {
            val accounts by auth.accounts.collectAsStateWithLifecycle()
            val switcher = LocalAccountSwitcher.current
            StockCard {
                MetaText(
                    if (accounts.size > 1) "${accounts.size} accounts are signed in on this phone. Switch between them without signing in again."
                    else "Add another HireFlow account to switch between them without signing in again.",
                )
                if (switcher != null) {
                    if (accounts.size > 1) HfButton("Switch account", switcher.open, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, icon = Icons.Outlined.SwitchAccount)
                    if (accounts.size < AccountVault.MAX_ACCOUNTS) HfButton("Add account", auth::startAddingAccount, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, icon = Icons.Outlined.PersonAdd)
                    else MetaText("This phone has the most accounts it can keep (${AccountVault.MAX_ACCOUNTS}). Sign out of one to add another.")
                }
            }
        }
        item { SectionTitle("Security") }
        item {
            StockCard {
                SettingSwitch(
                    icon = Icons.Outlined.Fingerprint, title = "App lock",
                    subtitle = if (lockAvailable) "Ask for your fingerprint, face or screen lock when HireFlow opens." else "Set up a screen lock on this phone to use app lock.",
                    checked = lock && lockAvailable, enabled = lockAvailable,
                    onChange = { on ->
                        val activity = context as? FragmentActivity
                        // Turning the lock on is confirmed with the same prompt, so it cannot lock someone out.
                        if (on && activity != null) AppLock.prompt(activity, onSuccess = { vm.setAppLock(true) }) else vm.setAppLock(false)
                    },
                )
            }
        }
        item { SectionTitle("App") }
        item {
            StockCard {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                    IconBadge(Icons.Outlined.SystemUpdate, s.secondaryContainer, s.onSecondaryContainer, size = 40.dp)
                    Column(Modifier.weight(1f)) {
                        Text("Version ${BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.titleMedium)
                        MetaText(if (update.lastCheckedMs > 0) "Checked ${Dates.relative(java.time.Instant.ofEpochMilli(update.lastCheckedMs).toString())}" else "Not checked yet")
                    }
                }
                val serverUrl by hiltViewModel<com.hireflow.ats.ui.auth.ServerViewModel>().url.collectAsStateWithLifecycle()
                InfoRow(Icons.Outlined.Dns, "Server: ${com.hireflow.ats.ui.auth.ServerViewModel.display(serverUrl)} (change it on the sign-in screen)")
                MetaText("Updates come from signed stable releases on GitHub. Android asks you to confirm every install.")
                when (update.phase) {
                    UpdatePhase.UpToDate -> InfoRow(Icons.Outlined.CheckCircle, "You have the latest version.")
                    UpdatePhase.Failed -> Text(update.error ?: "The check failed.", style = MaterialTheme.typography.bodyMedium, color = s.error)
                    UpdatePhase.Available, UpdatePhase.Downloading, UpdatePhase.Verifying, UpdatePhase.ReadyToInstall, UpdatePhase.NeedsPermission ->
                        HfButton("Version ${update.info?.versionName} is available", updates::openSheet, Modifier.fillMaxWidth(), icon = Icons.Outlined.SystemUpdate)
                    else -> Unit
                }
                HfButton("Check for updates", updates::checkNow, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, loading = update.phase == UpdatePhase.Checking, icon = Icons.Outlined.Refresh)
            }
        }
        item {
            val accounts by auth.accounts.collectAsStateWithLifecycle()
            var busy by remember { mutableStateOf(false) }
            Column(verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                if (accounts.size > 1) {
                    MetaText("Signing out of ${me.name} switches to your other account on this phone.")
                    HfButton("Sign out of ${me.email}", { scope.launch { busy = true; auth.logout() } }, Modifier.fillMaxWidth(), kind = ButtonKind.Danger, icon = Icons.AutoMirrored.Outlined.Logout, loading = busy)
                    HfButton("Sign out of all ${accounts.size} accounts", { scope.launch { busy = true; auth.logoutAll() } }, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet)
                } else {
                    HfButton("Sign out", { scope.launch { busy = true; auth.logout() } }, Modifier.fillMaxWidth(), kind = ButtonKind.Danger, icon = Icons.AutoMirrored.Outlined.Logout, loading = busy)
                }
            }
        }
        if (me.role == "CANDIDATE") {
            item { SectionTitle("Delete account") }
            item { DeleteAccountCard(auth) }
        }
    }
}

@Composable
private fun SettingSwitch(icon: ImageVector, title: String, subtitle: String, checked: Boolean, enabled: Boolean, onChange: (Boolean) -> Unit) {
    val t = Hf.tokens
    Row(
        Modifier.fillMaxWidth().toggleable(value = checked, enabled = enabled, role = Role.Switch, onValueChange = onChange).padding(vertical = t.space2xs),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm),
    ) {
        Icon(icon, contentDescription = null, tint = if (enabled) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            MetaText(subtitle)
        }
        Switch(checked = checked, onCheckedChange = null, enabled = enabled)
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
        actions = { IconButton(onClick = vm::markAll) { Icon(Icons.Outlined.DoneAll, contentDescription = "Mark all read") } },
    ) {
        loadContent(state, vm::refresh) { list ->
            if (list.isEmpty()) item { EmptyState("You are up to date", "Application updates, interviews and decisions arrive here and on the web.", icon = Icons.Outlined.NotificationsNone) }
            items(list, key = { it.id }) { n ->
                val sc = MaterialTheme.colorScheme
                StockCard(onClick = { if (!n.isRead) vm.markRead(n.id) }, container = if (n.isRead) sc.surfaceContainerLow else sc.secondaryContainer) {
                    Row(horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm)) {
                        IconBadge(Icons.Outlined.NotificationsNone, if (n.isRead) sc.surfaceContainerHigh else sc.primaryContainer, if (n.isRead) sc.onSurfaceVariant else sc.onPrimaryContainer, size = 40.dp)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Hf.tokens.space2xs)) {
                            Text(n.title, style = MaterialTheme.typography.titleSmall)
                            Text(n.message, style = MaterialTheme.typography.bodyMedium)
                            MetaText(Dates.relative(n.createdAt) + if (!n.isRead) ", unread" else "")
                        }
                    }
                }
            }
        }
    }
}
