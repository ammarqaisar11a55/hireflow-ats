package com.hireflow.ats.ui.manage

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Apartment
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.PersonOff
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hireflow.ats.data.remote.AuditEntryDto
import com.hireflow.ats.data.remote.JobStatsDto
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.UserDto
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.ui.auth.AccountButton
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.Avatar
import com.hireflow.ats.ui.components.BarRow
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.DropdownField
import com.hireflow.ats.ui.components.EmptyState
import com.hireflow.ats.ui.components.ErrorState
import com.hireflow.ats.ui.components.Figure
import com.hireflow.ats.ui.components.FormSheet
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.IconBadge
import com.hireflow.ats.ui.components.KeyValue
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.ReasonDialog
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.SwitchRow
import com.hireflow.ats.ui.components.ValueBars
import com.hireflow.ats.ui.components.WebChip
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.platform.timeZoneOptions
import com.hireflow.ats.ui.staff.PipelineBars
import com.hireflow.ats.ui.staff.statusLabel
import com.hireflow.ats.ui.theme.Hf

/** Who may open what, as on the website; the API enforces the same rules. */
fun canSeeTeam(role: String) = role == "HR_ADMIN" || role == "RECRUITER"
fun canManageOrganization(role: String) = role == "HR_ADMIN"

/** The staff tools that have no tab of their own. */
@Composable
fun MoreScreen(me: MeDto, bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit) {
    HfScreen("More", bottomBar = bottomBar, actions = { AccountButton() }) {
        item { MoreRow(Icons.Outlined.BarChart, "Analytics", "Hiring rates, time to hire and progress by vacancy") { onOpen("analytics") } }
        if (canSeeTeam(me.role)) item {
            MoreRow(Icons.Outlined.Groups, "Team", if (canManageOrganization(me.role)) "Invite staff, change roles, deactivate accounts" else "Everyone in your organization") { onOpen("team") }
        }
        item { MoreRow(Icons.Outlined.Apartment, "Organization", if (canManageOrganization(me.role)) "Name, timezone and blind screening" else "How your organization is set up") { onOpen("organization-settings") } }
        if (canManageOrganization(me.role)) item { MoreRow(Icons.Outlined.History, "Audit log", "Decisions, identity reveals, sign-ins and team changes") { onOpen("audit") } }
        item { MoreRow(Icons.Outlined.Settings, "Settings", "Your details, password, accounts, app lock and updates") { onOpen("settings") } }
    }
}

@Composable
private fun MoreRow(icon: ImageVector, title: String, body: String, onClick: () -> Unit) {
    val s = MaterialTheme.colorScheme
    StockCard(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm)) {
            IconBadge(icon, s.surfaceContainerHighest, s.onSurface)
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                MetaText(body)
            }
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = s.onSurfaceVariant)
        }
    }
}

/** HR staff of the organization. HR admins invite, change roles and deactivate; recruiters read. */
@Composable
fun TeamScreen(me: MeDto, onBack: () -> Unit, vm: TeamViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val ui by vm.ui.collectAsStateWithLifecycle()
    val inactive by vm.includeInactive.collectAsStateWithLifecycle()
    val transient by vm.transientError.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val admin = canManageOrganization(me.role)
    var inviting by rememberSaveable { mutableStateOf(false) }
    var changingRole by remember { mutableStateOf<UserDto?>(null) }
    var deactivating by remember { mutableStateOf<UserDto?>(null) }
    LaunchedEffect(ui.message) { ui.message?.let { vm.consumeMessage(); snackbar.showSnackbar(it) } }
    LaunchedEffect(transient) { transient?.let { vm.clearError(); snackbar.showSnackbar(it) } }
    HfScreen(
        "Team", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh, snackbar = snackbar,
        fab = {
            if (admin) ExtendedFloatingActionButton(
                onClick = { vm.clearInvite(); inviting = true },
                containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary,
                icon = { Icon(Icons.Outlined.PersonAdd, contentDescription = null) }, text = { Text("Invite") },
            )
        },
    ) {
        item { MetaText("HR staff join by invitation only. Roles decide what each person can see and do, and the server enforces them.") }
        item { StockCard { SwitchRow("Include deactivated accounts", "People who can no longer sign in.", inactive, onChange = vm::setIncludeInactive) } }
        val error = ui.error
        if (error != null && changingRole == null && deactivating == null) item { ErrorState(error, onRetry = null) }
        loadContent(state, vm::refresh) { users ->
            items(users, key = { it.id }) { u ->
                TeamCard(
                    u, isMe = u.id == me.id, admin = admin, busy = ui.busyId == u.id,
                    onRole = { vm.clearActionError(); changingRole = u },
                    onDeactivate = { vm.clearActionError(); deactivating = u },
                    onReactivate = { vm.setActive(u, true) {} },
                )
            }
            if (users.size <= 1) item { EmptyState("Just you so far", "Invite recruiters and hiring managers to share the pipeline.", icon = Icons.Outlined.Groups) }
        }
    }
    if (inviting) InviteSheet(ui, onDismiss = { inviting = false }) { name, email, role, title -> vm.invite(name, email, role, title) { inviting = false } }
    changingRole?.let { u ->
        var role by rememberSaveable(u.id) { mutableStateOf(u.role) }
        FormSheet(
            title = "Change role", body = "${u.name} is signed out everywhere and sees the new role after signing in again.",
            confirm = "Change role", busy = ui.busyId == u.id, error = ui.error, confirmEnabled = role != u.role,
            onConfirm = { vm.setRole(u, role, Labels.role(role)) { changingRole = null } }, onDismiss = { changingRole = null; vm.clearActionError() },
        ) { DropdownField("Role", role, STAFF_ROLES.map { it to Labels.role(it) }, { role = it }, Modifier.fillMaxWidth()) }
    }
    deactivating?.let { u ->
        ReasonDialog(
            title = "Deactivate ${u.name}?",
            body = "They are signed out on every device and cannot sign in until you reactivate them. Nothing they created is deleted.",
            confirm = "Deactivate", destructive = true, reasonLabel = null, busy = ui.busyId == u.id, error = ui.error,
            onConfirm = { vm.setActive(u, false) { deactivating = null } }, onDismiss = { deactivating = null; vm.clearActionError() },
            icon = Icons.Outlined.PersonOff,
        )
    }
}

@Composable
private fun TeamCard(u: UserDto, isMe: Boolean, admin: Boolean, busy: Boolean, onRole: () -> Unit, onDeactivate: () -> Unit, onReactivate: () -> Unit) {
    val t = Hf.tokens
    StockCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            Avatar(u.name)
            Column(Modifier.weight(1f)) {
                Text(if (isMe) "${u.name} (you)" else u.name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                MetaText(u.email, maxLines = 1)
                MetaText(listOfNotNull(Labels.role(u.role), u.title?.takeIf { it.isNotBlank() }).joinToString(", "), maxLines = 1)
            }
            if (!u.isActive) WebChip("Deactivated", quiet = true)
        }
        MetaText("Last sign-in: ${u.lastLoginAt?.let { Dates.relative(it) } ?: "never"}. Joined ${Dates.date(u.createdAt)}.")
        // The API does not let anyone change their own role or deactivate themselves.
        if (admin && !isMe) Row(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
            if (u.isActive) {
                HfButton("Change role", onRole, small = true, kind = ButtonKind.Secondary, enabled = !busy)
                HfButton("Deactivate", onDeactivate, small = true, kind = ButtonKind.Quiet, enabled = !busy)
            } else {
                HfButton("Reactivate", onReactivate, small = true, kind = ButtonKind.Secondary, loading = busy)
            }
        }
    }
}

@Composable
private fun InviteSheet(ui: TeamUi, onDismiss: () -> Unit, onInvite: (String, String, String, String) -> Unit) {
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var role by rememberSaveable { mutableStateOf(STAFF_ROLES.first()) }
    var title by rememberSaveable { mutableStateOf("") }
    val errors = ui.invite.errors
    FormSheet(
        title = "Invite a team member", body = "They get an email with a link to set a password and join your organization. Inviting the same email again replaces the earlier link.",
        confirm = "Send invitation", busy = ui.invite.busy, error = errors.general, onConfirm = { onInvite(name, email, role, title) }, onDismiss = onDismiss,
    ) {
        HfTextField(name, { name = it }, "Full name", error = errors.adminName)
        HfTextField(email, { email = it }, "Work email", keyboardType = KeyboardType.Email, error = errors.adminEmail)
        DropdownField("Role", role, STAFF_ROLES.map { it to Labels.role(it) }, { role = it }, Modifier.fillMaxWidth())
        HfTextField(title, { title = it }, "Job title (optional)")
    }
}

/** Name, timezone and screening rules. Everyone on staff can read them; HR admins change them. */
@Composable
fun OrganizationSettingsScreen(me: MeDto, onBack: () -> Unit, vm: OrganizationSettingsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val ui by vm.ui.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val admin = canManageOrganization(me.role)
    LaunchedEffect(ui.message) { ui.message?.let { vm.consumeMessage(); snackbar.showSnackbar(it) } }
    HfScreen("Organization", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh, snackbar = snackbar) {
        loadContent(state, vm::refresh) { _ ->
            val f = ui.form ?: return@loadContent
            if (!admin) item { MetaText("Only HR admins can change these settings.") }
            item {
                StockCard {
                    HfTextField(f.name, { v -> vm.edit { it.copy(name = v) } }, "Name", enabled = admin, error = f.nameError.takeIf { ui.changed })
                    if (admin) DropdownField("Timezone", f.timezone, timeZoneOptions(f.timezone).map { it to it }, { v -> vm.edit { it.copy(timezone = v) } }, Modifier.fillMaxWidth())
                    else KeyValue("Timezone", f.timezone)
                    MetaText("The website and emails show interview times in this zone. This app shows them in the phone's own timezone.")
                }
            }
            item { SectionTitle("Screening") }
            item {
                StockCard {
                    SwitchRow(
                        "Blind screening", "Hide names, contact details and resumes while applications are in initial review.",
                        f.blindScreening, enabled = admin, onChange = { on -> vm.edit { it.copy(blindScreening = on) } },
                    )
                    SwitchRow(
                        "Show ratings before submitting", "Let interviewers see colleagues' ratings before they submit their own. Not recommended.",
                        f.showRatingsBeforeSubmit, enabled = admin, onChange = { on -> vm.edit { it.copy(showRatingsBeforeSubmit = on) } },
                    )
                }
            }
            ui.error?.let { item { ErrorState(it, onRetry = null) } }
            if (admin) item { HfButton("Save organization", vm::save, Modifier.fillMaxWidth(), loading = ui.saving, enabled = ui.changed && f.nameError == null) }
        }
    }
}

/** The append-only record of sensitive actions, for HR admins. */
@Composable
fun AuditScreen(onBack: () -> Unit, vm: AuditViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val filter by vm.filter.collectAsStateWithLifecycle()
    val loadingMore by vm.loadingMore.collectAsStateWithLifecycle()
    val transient by vm.transientError.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(transient) { transient?.let { vm.clearError(); snackbar.showSnackbar(it) } }
    HfScreen("Audit log", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh, snackbar = snackbar) {
        item { MetaText("A record of sensitive actions that nobody can edit: decisions, identity reveals, resume downloads, sign-ins and permission changes.") }
        item { DropdownField("Show", filter, AUDIT_FILTERS, vm::setFilter, Modifier.fillMaxWidth()) }
        loadContent(state, vm::refresh) { list ->
            if (list.entries.isEmpty()) item { EmptyState("No entries", "Nothing matches this filter yet.", icon = Icons.Outlined.History) }
            items(list.entries, key = { it.id }) { AuditCard(it) }
            if (list.hasMore) item { HfButton("Show older entries", vm::loadMore, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, loading = loadingMore) }
            else if (list.entries.isNotEmpty()) item { MetaText("${list.entries.size} entries. That is everything.") }
        }
    }
}

@Composable
private fun AuditCard(e: AuditEntryDto) {
    StockCard {
        Text(e.action, style = MaterialTheme.typography.titleSmall)
        MetaText("${e.actor?.name?.ifBlank { null } ?: "System"}${e.actorRole?.let { ", ${Labels.role(it).lowercase()}" } ?: ""}. ${Dates.dateTime(e.timestamp)}")
        MetaText(e.resourceType + (e.resourceId?.let { " ${it.takeLast(6)}" } ?: ""))
        describeChange(e.previousValues, e.newValues).takeIf { it.isNotEmpty() }?.let { MetaText("Before: $it") }
        describeChange(e.newValues, e.previousValues).takeIf { it.isNotEmpty() }?.let { Text("After: $it", style = MaterialTheme.typography.bodySmall) }
    }
}

/** The website's analytics page: rates with the counts behind them, all calculated by the server on request. */
@Composable
fun AnalyticsScreen(onBack: () -> Unit, onOpenVacancy: (String) -> Unit, vm: AnalyticsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val jobId by vm.jobId.collectAsStateWithLifecycle()
    val transient by vm.transientError.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val t = Hf.tokens
    LaunchedEffect(transient) { transient?.let { vm.clearError(); snackbar.showSnackbar(it) } }
    HfScreen("Analytics", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh, snackbar = snackbar) {
        loadContent(state, vm::refresh) { a ->
            val h = a.hiring
            item { MetaText("Calculated from your organization's records just now. Small samples move quickly; read rates with their counts.") }
            item { DropdownField("Vacancy", jobId.orEmpty(), listOf("" to "All vacancies") + a.jobs.map { it.jobId to it.title }, { vm.setJob(it.ifBlank { null }) }, Modifier.fillMaxWidth()) }
            item {
                val figures = listOf(
                    Triple("Shortlisting rate", percent(h.rates.shortlistingRate), "${h.totals.reachedShortlist} of ${h.totals.applications} applications"),
                    Triple("Interviews completed", percent(h.rates.interviewCompletionRate), "${h.interviews.completed} completed, ${h.interviews.noShow} no-show"),
                    Triple("Offers extended", h.totals.reachedOffer.toString(), "${percent(h.rates.offerAcceptanceRate)} accepted so far"),
                    Triple("Median time to hire", days(h.timeToHire.medianDays), "${h.totals.hired} hired"),
                )
                Column(verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                    figures.chunked(2).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            row.forEach { (label, value, detail) -> StockCard(Modifier.weight(1f)) { MetaText(label); Figure(value); MetaText(detail) } }
                        }
                    }
                }
            }
            item { SectionTitle("Pipeline distribution") }
            if (a.pipeline.total == 0) item { MetaText("No applications yet.") }
            else item { PipelineBars(a.pipeline.stages.map { Triple(it.status, it.label, it.count) }) }
            item { SectionTitle("Average days between stages") }
            if (h.stageDurations.all { it.averageDays == null }) item { MetaText("No data yet. It appears once applications move between stages.") }
            else item { ValueBars(h.stageDurations.map { BarRow(it.label, it.averageDays ?: 0.0, days(it.averageDays)) }, labelWidth = 150.dp, valueWidth = 64.dp) }
            item { SectionTitle("Applications per week") }
            if (h.applicationsPerWeek.isEmpty()) item { MetaText("No applications in the last 12 weeks.") }
            else item { ValueBars(h.applicationsPerWeek.map { BarRow("From ${weekStart(it.week)}", it.count.toDouble(), it.count.toString()) }, labelWidth = 100.dp) }
            item { SectionTitle("Progress by vacancy") }
            if (a.jobs.isEmpty()) item { EmptyState("No vacancies", "Create a vacancy to track its progress.", icon = Icons.Outlined.Work) }
            items(a.jobs, key = { it.jobId }) { j -> JobProgressCard(j) { onOpenVacancy(j.jobId) } }
        }
    }
}

@Composable
private fun JobProgressCard(j: JobStatsDto, onClick: () -> Unit) {
    StockCard(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm)) {
            Column(Modifier.weight(1f)) {
                Text(j.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (!j.department.isNullOrBlank()) MetaText(j.department, maxLines = 1)
            }
            WebChip(statusLabel(j.status), strong = j.status == "PUBLISHED")
        }
        KeyValue("Applications", "${j.applications}, ${j.inProgress} in progress")
        KeyValue("Shortlisted", percent(j.shortlistingRate))
        KeyValue("Open offers", (j.byStatus["OFFERED"] ?: 0).toString())
        KeyValue("Hired", "${j.hired} of ${j.openings}")
    }
}
