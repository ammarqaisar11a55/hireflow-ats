package com.hireflow.ats.ui.platform

import com.hireflow.ats.ui.auth.AccountButton
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Domain
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.PersonOff
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hireflow.ats.data.remote.HrAdminDto
import com.hireflow.ats.data.remote.HrAdminHealth
import com.hireflow.ats.data.remote.HrAdminInviteRequest
import com.hireflow.ats.data.remote.HrInvitationDto
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.PlatformOrganizationDto
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.Avatar
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.DropdownField
import com.hireflow.ats.ui.components.EmptyState
import com.hireflow.ats.ui.components.ErrorState
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.IconBadge
import com.hireflow.ats.ui.components.InfoRow
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.ReasonDialog
import com.hireflow.ats.ui.components.SearchField
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.WebChip
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.theme.Hf
import java.time.ZoneId

/*
 * Platform administration on the phone: the same console as the website's /platform pages.
 * A platform admin creates organizations, invites their HR admins, resends or revokes invitations,
 * and deactivates or reactivates HR admins. Every figure is a count; no recruitment data is shown.
 */

/** Common IANA zones for a phone-sized list; the device's own zone is always offered first. */
private val COMMON_ZONES = listOf(
    "UTC", "Asia/Karachi", "Asia/Dubai", "Asia/Riyadh", "Asia/Kolkata", "Asia/Dhaka", "Asia/Singapore", "Asia/Tokyo",
    "Europe/London", "Europe/Berlin", "Europe/Paris", "Europe/Istanbul", "Africa/Cairo", "Africa/Lagos", "Africa/Nairobi",
    "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto", "America/Sao_Paulo",
    "Australia/Sydney", "Pacific/Auckland",
)

internal fun timeZoneOptions(device: String = runCatching { ZoneId.systemDefault().id }.getOrDefault("UTC")): List<String> =
    (listOf(device).filter { it.contains('/') || it == "UTC" } + COMMON_ZONES).distinct()

internal fun plural(n: Int, one: String, many: String = one + "s") = "$n ${if (n == 1) one else many}"

@Composable
fun OrganizationsScreen(me: MeDto, onOpen: (String) -> Unit, onSettings: () -> Unit, vm: OrganizationsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val query by vm.query.collectAsStateWithLifecycle()
    val transient by vm.transientError.collectAsStateWithLifecycle()
    var creating by rememberSaveable { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(transient) { transient?.let { vm.clearError(); snackbar.showSnackbar(it) } }
    HfScreen(
        "Organizations",
        refreshing = (state as? Load.Ready)?.refreshing == true,
        onRefresh = vm::refresh,
        actions = {
            AccountButton()
            IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, contentDescription = "Settings") }
        },
        fab = {
            ExtendedFloatingActionButton(
                onClick = { vm.clearForm(); creating = true },
                containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary,
                icon = { Icon(Icons.Outlined.Domain, contentDescription = null) }, text = { Text("New organization") },
            )
        },
        snackbar = snackbar,
    ) {
        item { MetaText("${me.name}, platform admin. You manage organizations and their HR admins; each organization's recruitment data stays private to it.") }
        item { SearchField(query, vm::setQuery, "Search organizations", onSearch = vm::search) }
        loadContent(state, vm::refresh) { orgs ->
            if (orgs.isEmpty()) {
                item {
                    if (query.isBlank()) EmptyState("No organizations yet", "Create the first organization and invite its HR admin. They set up the team, vacancies and settings.", icon = Icons.Outlined.Domain)
                    else EmptyState("No organization matches", "Nothing is called \"$query\". Check the spelling or clear the search.", icon = Icons.Outlined.Domain)
                }
            }
            items(orgs, key = { it.id }) { o -> OrganizationCard(o) { onOpen(o.id) } }
        }
    }
    if (creating) NewOrganizationSheet(vm, onDismiss = { creating = false }, onCreated = { creating = false; onOpen(it) })
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun OrganizationCard(o: PlatformOrganizationDto, onClick: () -> Unit) {
    val t = Hf.tokens
    StockCard(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            Avatar(o.name)
            Column(Modifier.weight(1f)) {
                Text(o.name, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                MetaText(o.timezone + if (o.blindScreening) ", blind screening on" else "", maxLines = 1)
            }
        }
        AdminHealth(o.hrAdmins)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
            InfoRow(Icons.Outlined.People, plural(o.otherStaff, "other staff member"))
            InfoRow(Icons.Outlined.Work, plural(o.openVacancies, "open vacancy", "open vacancies"))
            InfoRow(Icons.Outlined.Inbox, plural(o.applications, "application"))
        }
    }
}

/** An organization with no active HR admin cannot run itself, so that is said in the error colour. */
@Composable
private fun AdminHealth(h: HrAdminHealth) {
    val pending = if (h.pendingInvitations > 0) ", ${plural(h.pendingInvitations, "invitation")} pending" else ""
    if (h.active == 0) {
        Text("No active HR admin$pending", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
    } else {
        val inactive = if (h.inactive > 0) ", ${h.inactive} deactivated" else ""
        Text("${plural(h.active, "HR admin")}$inactive$pending", style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun SwitchRow(title: String, body: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = Hf.tokens.hitTarget).toggleable(value = checked, role = Role.Switch, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm),
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            MetaText(body)
        }
        Switch(checked = checked, onCheckedChange = null)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewOrganizationSheet(vm: OrganizationsViewModel, onDismiss: () -> Unit, onCreated: (String) -> Unit) {
    val form by vm.form.collectAsStateWithLifecycle()
    val zones = remember { timeZoneOptions() }
    var name by rememberSaveable { mutableStateOf("") }
    var tz by rememberSaveable { mutableStateOf(zones.first()) }
    var blind by rememberSaveable { mutableStateOf(true) }
    var adminName by rememberSaveable { mutableStateOf("") }
    var adminEmail by rememberSaveable { mutableStateOf("") }
    var adminTitle by rememberSaveable { mutableStateOf("") }
    val t = Hf.tokens
    ModalBottomSheet(onDismissRequest = { if (!form.busy) onDismiss() }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding().padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg),
            verticalArrangement = Arrangement.spacedBy(t.spaceSm),
        ) {
            Text("New organization", style = MaterialTheme.typography.titleLarge)
            MetaText("Its first HR admin gets an email to set a password, then sets up the team, vacancies and settings.")
            HfTextField(name, { name = it }, "Organization name", error = form.errors.orgName)
            DropdownField("Timezone", tz, zones.map { it to it }, { tz = it })
            MetaText("Interview times are shown in this zone. The HR admin can change it later.")
            SwitchRow("Start with blind screening", "Candidate names stay hidden from reviewers until someone reveals them, with a reason.", blind) { blind = it }
            SectionTitle("First HR admin")
            HfTextField(adminName, { adminName = it }, "Full name", error = form.errors.adminName)
            HfTextField(adminEmail, { adminEmail = it }, "Work email", keyboardType = KeyboardType.Email, error = form.errors.adminEmail)
            HfTextField(adminTitle, { adminTitle = it }, "Job title (optional)")
            form.errors.general?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(t.spaceSm, Alignment.End)) {
                HfButton("Cancel", onDismiss, kind = ButtonKind.Quiet, enabled = !form.busy)
                HfButton("Create and invite", { vm.create(name, tz, blind, HrAdminInviteRequest(adminName, adminEmail, adminTitle), onCreated) }, loading = form.busy)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OrganizationDetailScreen(onBack: () -> Unit, vm: OrganizationDetailViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val ui by vm.ui.collectAsStateWithLifecycle()
    val transient by vm.transientError.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var inviting by rememberSaveable { mutableStateOf(false) }
    var deactivating by remember { mutableStateOf<HrAdminDto?>(null) }
    var revoking by remember { mutableStateOf<HrInvitationDto?>(null) }
    LaunchedEffect(ui.message) { ui.message?.let { vm.consumeMessage(); snackbar.showSnackbar(it) } }
    LaunchedEffect(transient) { transient?.let { vm.clearError(); snackbar.showSnackbar(it) } }
    val org = (state as? Load.Ready)?.data
    val t = Hf.tokens
    HfScreen(
        org?.name ?: "Organization",
        onBack = onBack,
        refreshing = (state as? Load.Ready)?.refreshing == true,
        onRefresh = vm::refresh,
        snackbar = snackbar,
        fab = {
            if (org != null) {
                ExtendedFloatingActionButton(
                    onClick = { vm.clearInvite(); inviting = true },
                    containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary,
                    icon = { Icon(Icons.Outlined.PersonAdd, contentDescription = null) }, text = { Text("Add HR admin") },
                )
            }
        },
    ) {
        loadContent(state, vm::refresh) { o ->
            item {
                StockCard {
                    InfoRow(Icons.Outlined.Public, "${o.timezone} timezone")
                    InfoRow(Icons.Outlined.VisibilityOff, if (o.blindScreening) "Blind screening on" else "Blind screening off")
                    InfoRow(Icons.Outlined.CalendarMonth, "Created ${Dates.date(o.createdAt)}")
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                        InfoRow(Icons.Outlined.People, plural(o.counts.otherStaff, "other staff member"))
                        InfoRow(Icons.Outlined.Work, plural(o.counts.openVacancies, "open vacancy", "open vacancies"))
                        InfoRow(Icons.Outlined.Inbox, plural(o.counts.applications, "application"))
                    }
                }
            }
            val error = ui.error
            if (error != null && deactivating == null && revoking == null) item { ErrorState(error, onRetry = null) }
            val activeCount = o.hrAdmins.count { it.isActive }
            item { SectionTitle("HR admins") }
            if (o.hrAdmins.isEmpty()) item { MetaText("No HR admin has accepted an invitation yet.") }
            items(o.hrAdmins, key = { "admin-${it.id}" }) { u ->
                HrAdminCard(
                    u,
                    onlyActive = u.isActive && activeCount == 1,
                    busy = ui.busyId == "active-${u.id}",
                    onDeactivate = { vm.clearActionError(); deactivating = u },
                    onReactivate = { vm.setActive(u.id, u.name, true) {} },
                )
            }
            item { SectionTitle("Invitations") }
            if (o.invitations.isEmpty()) item { MetaText("No open invitations.") }
            items(o.invitations, key = { "invite-${it.id}" }) { i ->
                InvitationCard(i, resending = ui.busyId == i.id, onResend = { vm.resend(i.id, i.email) }, onRevoke = { vm.clearActionError(); revoking = i })
            }
        }
    }

    deactivating?.let { u ->
        ReasonDialog(
            title = "Deactivate this HR admin?",
            body = "${u.name} is signed out on every device, including this app, and cannot sign in until reactivated. Nothing they created is deleted.",
            confirm = "Deactivate",
            destructive = true,
            reasonLabel = null,
            busy = ui.busyId == "active-${u.id}",
            error = ui.error,
            onConfirm = { vm.setActive(u.id, u.name, false) { deactivating = null } },
            onDismiss = { deactivating = null; vm.clearActionError() },
            icon = Icons.Outlined.PersonOff,
        )
    }
    revoking?.let { i ->
        ReasonDialog(
            title = "Revoke this invitation?",
            body = "The link sent to ${i.email} stops working at once. You can invite them again later.",
            confirm = "Revoke",
            destructive = true,
            reasonLabel = null,
            busy = ui.busyId == "revoke-${i.id}",
            error = ui.error,
            onConfirm = { vm.revoke(i.id, i.email) { revoking = null } },
            onDismiss = { revoking = null; vm.clearActionError() },
            icon = Icons.Outlined.Email,
        )
    }
    if (inviting && org != null) InviteHrAdminSheet(org.name, vm, onDismiss = { inviting = false })
}

@Composable
private fun HrAdminCard(u: HrAdminDto, onlyActive: Boolean, busy: Boolean, onDeactivate: () -> Unit, onReactivate: () -> Unit) {
    val t = Hf.tokens
    StockCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            Avatar(u.name)
            Column(Modifier.weight(1f)) {
                Text(u.name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                MetaText(u.email, maxLines = 1)
                u.title?.let { MetaText(it, maxLines = 1) }
            }
            WebChip(if (u.isActive) "Active" else "Deactivated", quiet = !u.isActive)
        }
        MetaText(if (u.lastLoginAt != null) "Last signed in ${Dates.relative(u.lastLoginAt)}" else "Never signed in")
        if (u.isActive) {
            HfButton("Deactivate", onDeactivate, kind = ButtonKind.Danger, small = true, enabled = !onlyActive, loading = busy)
            if (onlyActive) MetaText("The only active HR admin cannot be deactivated. Add another HR admin first.")
        } else {
            HfButton("Reactivate", onReactivate, kind = ButtonKind.Secondary, small = true, loading = busy)
        }
    }
}

@Composable
private fun InvitationCard(i: HrInvitationDto, resending: Boolean, onResend: () -> Unit, onRevoke: () -> Unit) {
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val expired = i.status == "EXPIRED"
    StockCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            IconBadge(Icons.Outlined.Email, s.surfaceContainerHighest, s.onSurfaceVariant)
            Column(Modifier.weight(1f)) {
                Text(i.name ?: i.email, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (i.name != null) MetaText(i.email, maxLines = 1)
            }
            WebChip(if (expired) "Expired" else "Pending", quiet = expired)
        }
        MetaText(
            buildString {
                append("Invited ${Dates.relative(i.invitedAt)}")
                i.invitedBy?.let { append(" by $it") }
                append(if (expired) ". The link has expired." else ". The link works until ${Dates.date(i.expiresAt)}.")
            },
        )
        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            HfButton("Resend", onResend, kind = ButtonKind.Secondary, small = true, icon = Icons.AutoMirrored.Outlined.Send, loading = resending)
            HfButton("Revoke", onRevoke, kind = ButtonKind.Danger, small = true)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun InviteHrAdminSheet(orgName: String, vm: OrganizationDetailViewModel, onDismiss: () -> Unit) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val form = ui.invite
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var title by rememberSaveable { mutableStateOf("") }
    val t = Hf.tokens
    ModalBottomSheet(onDismissRequest = { if (!form.busy) onDismiss() }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding().padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg),
            verticalArrangement = Arrangement.spacedBy(t.spaceSm),
        ) {
            Text("Add an HR admin", style = MaterialTheme.typography.titleLarge)
            MetaText("They get an email to join $orgName and set a password. The link works for 7 days.")
            HfTextField(name, { name = it }, "Full name", error = form.errors.adminName)
            HfTextField(email, { email = it }, "Work email", keyboardType = KeyboardType.Email, error = form.errors.adminEmail)
            HfTextField(title, { title = it }, "Job title (optional)")
            form.errors.general?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(t.spaceSm, Alignment.End)) {
                HfButton("Cancel", onDismiss, kind = ButtonKind.Quiet, enabled = !form.busy)
                HfButton("Send invitation", { vm.invite(HrAdminInviteRequest(name, email, title), onDismiss) }, loading = form.busy)
            }
        }
    }
}
