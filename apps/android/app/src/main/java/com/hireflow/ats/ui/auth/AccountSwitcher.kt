package com.hireflow.ats.ui.auth

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hireflow.ats.data.local.AccountVault
import com.hireflow.ats.data.local.SavedAccount
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.ui.components.Avatar
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.theme.Hf
import kotlinx.coroutines.launch

/** The signed-in account's name and a way to open the account switcher, for top bars. */
class AccountSwitcherHandle(val name: String, val open: () -> Unit)

val LocalAccountSwitcher = compositionLocalOf<AccountSwitcherHandle?> { null }

/** The active account's initials in the top bar; a tap opens the account switcher, as on Instagram. */
@Composable
fun AccountButton() {
    val handle = LocalAccountSwitcher.current ?: return
    IconButton(onClick = handle.open, modifier = Modifier.semantics { contentDescription = "Switch account. Signed in as ${handle.name}" }) {
        Avatar(handle.name, size = 32.dp, modifier = Modifier.clearAndSetSemantics { })
    }
}

/** One line per saved account: initials, name, email, and role with organization. */
@Composable
fun AccountRow(
    account: SavedAccount,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    current: Boolean = false,
    busy: Boolean = false,
    enabled: Boolean = true,
    trailing: @Composable () -> Unit = {},
) {
    val t = Hf.tokens
    val name = account.name.ifBlank { account.email.ifBlank { "Saved account" } }
    Row(
        modifier
            .fillMaxWidth()
            .clickable(enabled = enabled, role = Role.Button, onClickLabel = if (current) null else "Switch to $name", onClick = onClick)
            .semantics(mergeDescendants = true) { selected = current }
            .padding(vertical = t.spaceSm, horizontal = t.space2xs),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(t.spaceSm),
    ) {
        Avatar(name, size = 44.dp)
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (account.email.isNotBlank() && account.email != name) MetaText(account.email, maxLines = 1)
            if (account.role.isNotBlank()) MetaText(Labels.role(account.role) + (account.organizationName?.let { ", $it" } ?: ""), maxLines = 1)
        }
        when {
            busy -> CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
            current -> Icon(Icons.Filled.CheckCircle, contentDescription = "Current account", tint = MaterialTheme.colorScheme.primary)
            else -> trailing()
        }
    }
}

/**
 * Accounts signed in on this phone. Tapping one switches to it at once; each keeps its own session.
 * "Add account" opens sign-in without signing out of the current one.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AccountSwitcherSheet(auth: AuthRepository, currentId: String, onDismiss: () -> Unit) {
    val t = Hf.tokens
    val scope = rememberCoroutineScope()
    val accounts by auth.accounts.collectAsStateWithLifecycle()
    var switching by remember { mutableStateOf<String?>(null) }
    var failure by remember { mutableStateOf<String?>(null) }
    val full = accounts.size >= AccountVault.MAX_ACCOUNTS
    ModalBottomSheet(onDismissRequest = { if (switching == null) onDismiss() }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
            Text("Switch account", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
            MetaText("Every account here stays signed in on this phone.")
            accounts.forEach { account ->
                val current = account.id == currentId
                AccountRow(
                    account,
                    current = current,
                    busy = switching == account.id,
                    enabled = switching == null,
                    onClick = {
                        if (current) onDismiss() else scope.launch {
                            switching = account.id; failure = null
                            auth.switchTo(account.id).onFailure { failure = it.appError().message }
                            switching = null
                        }
                    },
                )
            }
            failure?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) }
            HorizontalDivider(Modifier.padding(vertical = t.space2xs))
            Row(
                Modifier
                    .fillMaxWidth()
                    .clickable(enabled = !full && switching == null, role = Role.Button) { auth.startAddingAccount(); onDismiss() }
                    .padding(vertical = t.spaceSm, horizontal = t.space2xs),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(t.spaceSm),
            ) {
                val tint = if (full) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.primary
                Icon(Icons.Outlined.PersonAdd, contentDescription = null, tint = tint, modifier = Modifier.size(44.dp).padding(10.dp))
                Column(Modifier.weight(1f)) {
                    Text("Add account", style = MaterialTheme.typography.titleMedium, color = tint)
                    if (full) MetaText("Up to ${AccountVault.MAX_ACCOUNTS} accounts. Sign out of one in Settings to add another.")
                }
            }
        }
    }
}

/** On the sign-in screen: the accounts still signed in on this phone, one tap to continue. */
@Composable
fun SavedAccountsList(auth: AuthRepository, onSessionEnded: (email: String, message: String) -> Unit) {
    val scope = rememberCoroutineScope()
    val accounts by auth.accounts.collectAsStateWithLifecycle()
    var switching by remember { mutableStateOf<String?>(null) }
    var failure by remember { mutableStateOf<String?>(null) }
    Column {
        accounts.forEach { account ->
            AccountRow(
                account,
                busy = switching == account.id,
                enabled = switching == null,
                onClick = {
                    scope.launch {
                        switching = account.id; failure = null
                        auth.switchTo(account.id).onFailure {
                            val error = it.appError()
                            if (error.code == "SESSION_ENDED") onSessionEnded(account.email, error.message) else failure = error.message
                        }
                        switching = null
                    }
                },
                trailing = {
                    IconButton(onClick = { scope.launch { auth.forget(account.id) } }, enabled = switching == null) {
                        Icon(Icons.Outlined.Close, contentDescription = "Remove ${account.name.ifBlank { account.email }} from this phone")
                    }
                },
            )
        }
        failure?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) }
    }
}
