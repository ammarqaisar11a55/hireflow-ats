package com.hireflow.ats.ui.staff

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.ScheduleInterviewRequest
import com.hireflow.ats.data.remote.SyncState
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.domain.Pipeline
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.DropdownField
import com.hireflow.ats.ui.components.EmptyState
import com.hireflow.ats.ui.components.ErrorState
import com.hireflow.ats.ui.components.Figure
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.KeyValue
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.ReasonDialog
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.SkillChips
import com.hireflow.ats.ui.components.StatusChip
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.navigation.SyncBadge
import com.hireflow.ats.ui.theme.FigureStyle
import com.hireflow.ats.ui.theme.Hf
import kotlinx.coroutines.flow.StateFlow
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset

@Composable
fun StaffHomeScreen(
    me: MeDto, bottomBar: @Composable () -> Unit, syncState: StateFlow<SyncState>,
    onOpenApplication: (String) -> Unit, onNotifications: () -> Unit, onSettings: () -> Unit,
    vm: StaffHomeViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val t = Hf.tokens
    HfScreen(
        "Overview", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        actions = {
            SyncBadge(syncState)
            IconButton(onClick = onNotifications) { Icon(Icons.Outlined.Notifications, contentDescription = "Notifications") }
            IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, contentDescription = "Settings") }
        },
    ) {
        item {
            Text("Recruitment overview", style = MaterialTheme.typography.headlineLarge)
            MetaText("${me.organization?.name.orEmpty()}${if (me.role == "HIRING_MANAGER") ", your assigned vacancies" else ""}. Counted live from shared records.")
        }
        loadContent(state, vm::refresh) { home ->
            item {
                val o = home.overview
                val figures = listOf("Active vacancies" to o.activeJobs, "Applications" to o.totalApplications, "Awaiting review" to o.awaitingReview, "Shortlisted" to o.shortlisted, "Interviews scheduled" to o.scheduledInterviews, "Interviews completed" to o.completedInterviews, "Open offers" to o.offers, "Hired" to o.hired)
                StockCard {
                    figures.chunked(2).forEach { row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                            row.forEach { (label, value) ->
                                Column(Modifier.weight(1f).padding(vertical = t.space2xs).semantics(mergeDescendants = true) {}) {
                                    MetaText(label)
                                    Figure(value.toString())
                                }
                            }
                        }
                    }
                }
            }
            item { SectionTitle("Pipeline", Modifier.padding(top = t.spaceSm)) }
            item { PipelineBars(home.pipeline.stages.filter { it.status != "WITHDRAWN" }.map { it.label to it.count }) }
            item { SectionTitle("Recent applications", Modifier.padding(top = t.spaceSm)) }
            if (home.recent.isEmpty()) item { EmptyState("No active applications", "Applications from the web and the Android app appear here as they arrive.") }
            items(home.recent, key = { it.id }) { a -> ApplicationRow(a.candidate?.displayName ?: "Candidate", a.job.title, a.status, a.matchScore, a.updatedAt, a.blind) { onOpenApplication(a.id) } }
        }
    }
}

/** Horizontal bars, one accent-free ink series, values beside each bar (data-viz rules). */
@Composable
fun PipelineBars(rows: List<Pair<String, Int>>) {
    val t = Hf.tokens
    val c = Hf.colors
    val max = (rows.maxOfOrNull { it.second } ?: 0).coerceAtLeast(1)
    StockCard {
        rows.forEach { (label, count) ->
            Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = "$label: $count" }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                Text(label, style = MaterialTheme.typography.bodySmall, modifier = Modifier.width(132.dp))
                Box(Modifier.weight(1f).height(t.spaceMd)) {
                    Box(Modifier.fillMaxHeight().fillMaxWidth(count.toFloat() / max).background(c.accent, RoundedCornerShape(topEnd = t.radiusXs, bottomEnd = t.radiusXs)))
                }
                Text(count.toString(), style = MaterialTheme.typography.bodySmall.merge(FigureStyle), modifier = Modifier.width(28.dp))
            }
        }
    }
}

@Composable
private fun ApplicationRow(name: String, job: String, status: String, match: Int?, updated: String, blind: Boolean, onClick: () -> Unit) {
    StockCard(onClick = onClick) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(name, style = MaterialTheme.typography.titleMedium)
                MetaText(job)
            }
            StatusChip(status)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            MetaText(if (blind) "Identity hidden, updated ${Dates.relative(updated)}" else "Updated ${Dates.relative(updated)}")
            if (match != null) Text("match $match", style = MaterialTheme.typography.bodySmall.merge(FigureStyle), color = Hf.colors.muted)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StaffApplicationsScreen(me: MeDto, bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: StaffApplicationsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val filter by vm.filter.collectAsStateWithLifecycle()
    val query by vm.query.collectAsStateWithLifecycle()
    val t = Hf.tokens
    val filters = listOf(Pipeline.activeFilter to "All active", "APPLIED,UNDER_REVIEW" to "To review", "SHORTLISTED" to "Shortlisted", "INTERVIEW_SCHEDULED,INTERVIEW_COMPLETED" to "Interviewing", "OFFERED" to "Offered", "HIRED,REJECTED,WITHDRAWN" to "Closed")
    HfScreen("Candidates", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item { MetaText(if (me.role == "HIRING_MANAGER") "Candidates for vacancies you are assigned to." else "Everyone who applied to your organization's vacancies.") }
        item {
            HfTextField(query, vm::setQuery, "Search by skill, reference or vacancy")
            HfButton("Search", vm::refresh, small = true, kind = ButtonKind.Secondary)
        }
        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                filters.forEach { (v, l) -> FilterChip(selected = filter == v, onClick = { vm.setFilter(v) }, label = { Text(l) }, colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Hf.colors.paper3)) }
            }
        }
        loadContent(state, vm::refresh) { apps ->
            if (apps.isEmpty()) item { EmptyState("No candidates here", "Try another stage or search. New applications appear as soon as candidates apply.") }
            items(apps, key = { it.id }) { a -> ApplicationRow(a.candidate?.displayName ?: "Candidate", a.job.title, a.status, a.matchScore, a.updatedAt, a.blind) { onOpen(a.id) } }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StaffApplicationDetailScreen(me: MeDto, onBack: () -> Unit, onOpenInterview: (String) -> Unit, vm: StaffApplicationDetailViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val ui by vm.ui.collectAsStateWithLifecycle()
    var target by rememberSaveable { mutableStateOf<String?>(null) }
    var scheduling by rememberSaveable { mutableStateOf(false) }
    val t = Hf.tokens
    val a = (state as? Load.Ready)?.data
    HfScreen(a?.candidate?.displayName ?: "Application", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        loadContent(state, vm::refresh) { app ->
            item {
                Text(app.candidate?.displayName ?: "Candidate", style = MaterialTheme.typography.headlineMedium)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) { StatusChip(app.status); MetaText("for ${app.job.title}, applied ${Dates.date(app.appliedAt)}") }
            }
            if (app.blind) item {
                StockCard {
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        Icon(Icons.Outlined.VisibilityOff, contentDescription = null)
                        Text("Blind screening: name, contact details and resume stay hidden in initial review. Reveal identity on the web, where the reason is recorded.", style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
            ui.error?.let { item { ErrorState(it, onRetry = null) } }
            val moves = app.allowedTransitions.filter { it != "INTERVIEW_COMPLETED" }
            if (moves.isNotEmpty()) item {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                    moves.forEach { s ->
                        when (s) {
                            "INTERVIEW_SCHEDULED" -> HfButton("Schedule interview", { vm.loadStaff(); scheduling = true }, small = true, kind = ButtonKind.Secondary)
                            "REJECTED" -> HfButton("Decline", { target = s }, small = true, kind = ButtonKind.Danger)
                            "OFFERED" -> HfButton("Record offer", { target = s }, small = true)
                            "HIRED" -> HfButton("Confirm hire", { target = s }, small = true)
                            else -> HfButton(if (s == "APPLIED") "Back to applied" else "Move to ${Pipeline.label(s).lowercase()}", { target = s }, small = true, kind = ButtonKind.Secondary)
                        }
                    }
                }
            }
            app.candidate?.let { c ->
                item {
                    StockCard {
                        Text(if (c.blind) "Candidate ${c.referenceId}" else c.name.orEmpty(), style = MaterialTheme.typography.titleMedium)
                        c.headline?.let { MetaText(it) }
                        if (!c.blind) {
                            c.email?.let { KeyValue("Email", it) }
                            c.contactInformation?.phone?.let { KeyValue("Phone", it) }
                            c.contactInformation?.location?.let { KeyValue("Location", it) }
                        }
                        MetaText("Skills")
                        SkillChips(c.skills, matched = app.screening?.breakdown?.skills?.matched.orEmpty())
                        if (c.experience.isNotEmpty()) MetaText("Experience")
                        c.experience.forEach { e -> Text("${e.title}, ${e.company} (${Dates.date(e.startDate)} to ${if (e.current) "present" else Dates.date(e.endDate)})", style = MaterialTheme.typography.bodyMedium) }
                        if (c.education.isNotEmpty()) MetaText("Education")
                        c.education.forEach { e -> Text("${e.degree ?: Labels.education(e.level)}, ${e.institution}", style = MaterialTheme.typography.bodyMedium) }
                    }
                }
            }
            app.screening?.let { m ->
                item {
                    StockCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Screening support", style = MaterialTheme.typography.titleMedium)
                            Figure("${m.score}/100")
                        }
                        KeyValue("Skills", "${m.breakdown.skills.score}% (weight 60%)")
                        KeyValue("Experience", "${m.breakdown.experience.candidateYears} years listed, ${m.breakdown.experience.requiredYears.toInt()} required")
                        KeyValue("Education", "${Labels.education(m.breakdown.education.candidateLevel)} listed, ${Labels.education(m.breakdown.education.requiredLevel).lowercase()} required")
                        if (m.breakdown.skills.missing.isNotEmpty()) MetaText("Not listed: ${m.breakdown.skills.missing.joinToString()}")
                        m.explanation.forEach { Text("• $it", style = MaterialTheme.typography.bodySmall) }
                        MetaText(m.disclaimer)
                    }
                }
            }
            item { SectionTitle("Interviews") }
            if (app.interviews.isEmpty()) item { MetaText("No interviews yet.") }
            items(app.interviews, key = { it.id }) { i ->
                StockCard(onClick = { onOpenInterview(i.id) }) {
                    Text("Round ${i.round}: ${i.title ?: Labels.interviewType(i.interviewType)}", style = MaterialTheme.typography.titleMedium)
                    MetaText("${Dates.dateTime(i.scheduledAt)}, ${i.interviewers.joinToString { it.name }}")
                    MetaText(if (i.status == "COMPLETED") "Completed, ${i.submittedEvaluations} evaluations" else i.status.lowercase().replace('_', ' '))
                }
            }
            app.decision?.let { d -> item { StockCard { Text("Decision: ${Pipeline.label(d.outcome)}", style = MaterialTheme.typography.titleMedium); MetaText("By ${d.decidedBy ?: "a team member"} on ${Dates.date(d.decidedAt)}"); d.justification?.let { Text(it, style = MaterialTheme.typography.bodyMedium) } } } }
            item { SectionTitle("History") }
            items(app.statusHistory.reversed()) { h ->
                Column(Modifier.fillMaxWidth()) {
                    Text(Pipeline.label(h.to), style = MaterialTheme.typography.titleSmall)
                    MetaText(Dates.dateTime(h.at))
                    h.reason?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                }
            }
        }
    }
    target?.let { s ->
        val decision = s in Pipeline.decisions
        ReasonDialog(
            title = when (s) { "OFFERED" -> "Record an offer"; "HIRED" -> "Confirm the hire"; "REJECTED" -> "Decline this application"; else -> "Move to ${Pipeline.label(s).lowercase()}" },
            body = if (s == "REJECTED") "This is a person's decision; the match score never declines anyone. The candidate is notified." else "The candidate sees the new stage in their applications.",
            confirm = when (s) { "OFFERED" -> "Record offer"; "HIRED" -> "Confirm hire"; "REJECTED" -> "Decline"; else -> "Move" },
            destructive = s == "REJECTED",
            reasonLabel = if (decision) "Justification (required)" else "Note (optional)",
            reasonRequired = decision,
            busy = ui.busy, error = ui.error,
            onConfirm = { vm.move(s, it) { target = null } },
            onDismiss = { target = null; vm.clearErrors() },
        )
    }
    if (scheduling && a != null) ScheduleDialog(me, ui.staff, ui.scheduling, ui.scheduleError, onDismiss = { scheduling = false; vm.clearErrors() }) { req -> vm.schedule(req.copy(applicationId = a.id)) { scheduling = false } }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ScheduleDialog(me: MeDto, staff: List<com.hireflow.ats.data.remote.UserDto>, busy: Boolean, error: String?, onDismiss: () -> Unit, onSubmit: (ScheduleInterviewRequest) -> Unit) {
    val t = Hf.tokens
    val zone = ZoneId.systemDefault()
    var date by rememberSaveable { mutableStateOf(LocalDate.now().plusDays(2).toString()) }
    var time by rememberSaveable { mutableStateOf("11:00") }
    var duration by rememberSaveable { mutableStateOf("60") }
    var type by rememberSaveable { mutableStateOf("VIDEO") }
    var link by rememberSaveable { mutableStateOf("") }
    var panel by rememberSaveable { mutableStateOf(listOf(me.id)) }
    var pickDate by rememberSaveable { mutableStateOf(false) }
    var pickTime by rememberSaveable { mutableStateOf(false) }
    var localError by rememberSaveable { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Hf.colors.cotton,
        title = { Text("Schedule an interview") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                MetaText("Times are in this device's timezone (${zone.id}) and stored in UTC. The candidate is notified.")
                Row(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                    HfButton(date, { pickDate = true }, small = true, kind = ButtonKind.Secondary)
                    HfButton(time, { pickTime = true }, small = true, kind = ButtonKind.Secondary)
                }
                DropdownField("Duration", duration, listOf("30", "45", "60", "90").map { it to "$it minutes" }, { duration = it })
                DropdownField("Type", type, listOf("PHONE_SCREEN", "VIDEO", "TECHNICAL", "ONSITE", "PANEL", "HR").map { it to Labels.interviewType(it) }, { type = it })
                HfTextField(link, { link = it }, if (type == "ONSITE" || type == "HR" || type == "PANEL") "Location" else "Meeting link")
                Text("Interviewers", style = MaterialTheme.typography.titleSmall)
                Column(Modifier.selectableGroup()) {
                    staff.forEach { s ->
                        Row(
                            Modifier.fillMaxWidth().selectable(selected = s.id in panel, onClick = { panel = if (s.id in panel) panel - s.id else panel + s.id }, role = Role.Checkbox),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(checked = s.id in panel, onCheckedChange = null)
                            Text("${s.name}${s.title?.let { ", $it" } ?: ""}", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                    if (staff.isEmpty()) MetaText("Loading staff…")
                }
                (localError ?: error)?.let { Text(it, color = Hf.colors.error, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            HfButton("Schedule", {
                val start = runCatching { LocalDate.parse(date).atTime(LocalTime.parse(time)).atZone(zone).toInstant() }.getOrNull()
                localError = when {
                    start == null -> "Choose a valid date and time"
                    start.isBefore(Instant.now()) -> "Choose a time in the future"
                    panel.isEmpty() -> "Choose at least one interviewer"
                    else -> null
                }
                if (localError == null) {
                    val isPlace = type == "ONSITE" || type == "HR" || type == "PANEL"
                    onSubmit(ScheduleInterviewRequest("", panel, start!!.atOffset(ZoneOffset.UTC).toString(), duration.toInt(), type, meetingUrl = link.takeIf { !isPlace && it.isNotBlank() }, location = link.takeIf { isPlace && it.isNotBlank() }))
                }
            }, loading = busy, small = true)
        },
        dismissButton = { HfButton("Cancel", onDismiss, kind = ButtonKind.Quiet, small = true) },
    )
    if (pickDate) {
        val s = rememberDatePickerState(initialSelectedDateMillis = LocalDate.parse(date).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
        DatePickerDialog(onDismissRequest = { pickDate = false }, confirmButton = {
            TextButton(onClick = { s.selectedDateMillis?.let { date = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }; pickDate = false }) { Text("OK") }
        }) { DatePicker(state = s) }
    }
    if (pickTime) {
        val parts = time.split(":")
        val s = rememberTimePickerState(initialHour = parts[0].toInt(), initialMinute = parts[1].toInt(), is24Hour = true)
        AlertDialog(onDismissRequest = { pickTime = false }, containerColor = Hf.colors.cotton, title = { Text("Time") }, text = { TimePicker(state = s) }, confirmButton = {
            TextButton(onClick = { time = "%02d:%02d".format(s.hour, s.minute); pickTime = false }) { Text("OK") }
        })
    }
}

@Composable
fun StaffInterviewsScreen(bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: StaffInterviewsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val tab by vm.tab.collectAsStateWithLifecycle()
    val tabs = listOf("mine" to "Mine", "upcoming" to "Upcoming", "completed" to "Completed")
    HfScreen("Interviews", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item {
            TabRow(selectedTabIndex = tabs.indexOfFirst { it.first == tab }, containerColor = Hf.colors.paper, contentColor = Hf.colors.ink) {
                tabs.forEach { (v, l) -> Tab(selected = tab == v, onClick = { vm.setTab(v) }, text = { Text(l) }) }
            }
        }
        loadContent(state, vm::refresh) { list ->
            if (list.isEmpty()) item { EmptyState("No interviews here", "Interviews scheduled on the web or here appear for everyone on the panel.") }
            items(list, key = { it.id }) { i ->
                StockCard(onClick = { onOpen(i.id) }) {
                    Text("${i.candidateName ?: "Candidate"}, ${i.job.title}", style = MaterialTheme.typography.titleMedium)
                    Text(Dates.dateTime(i.scheduledAt), style = MaterialTheme.typography.bodyMedium)
                    MetaText("Round ${i.round}, ${Labels.interviewType(i.interviewType)}, ${i.duration} min")
                    MetaText(when { !i.isInterviewer -> "Not on the panel"; i.myEvaluationStatus == "SUBMITTED" -> "Your evaluation is submitted"; i.myEvaluationStatus == "DRAFT" -> "Your evaluation is a draft"; else -> "Your evaluation is to do" })
                }
            }
        }
    }
}

@Composable
fun EvaluationScreen(onBack: () -> Unit, vm: EvaluationViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val form by vm.form.collectAsStateWithLifecycle()
    val t = Hf.tokens
    HfScreen("Interview", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        loadContent(state, vm::refresh) { d ->
            val i = d.interview
            item {
                Text("Round ${i.round}: ${i.title ?: Labels.interviewType(i.interviewType)}", style = MaterialTheme.typography.headlineSmall)
                MetaText("${i.candidate?.displayName ?: "Candidate"} for ${i.job.title}")
                MetaText("${Dates.dateTime(i.scheduledAt)}, ${i.duration} minutes, ${i.interviewers.joinToString { it.name }}")
            }
            val started = runCatching { Instant.parse(i.scheduledAt).isBefore(Instant.now().plusSeconds(900)) }.getOrDefault(false)
            if (i.status == "SCHEDULED" && started && (i.isInterviewer || i.canManage)) item { HfButton("Mark interview completed", { vm.markCompleted() }, kind = ButtonKind.Secondary) }
            if (i.questions.isNotEmpty()) item { StockCard { Text("Standard questions", style = MaterialTheme.typography.titleMedium); i.questions.forEachIndexed { n, q -> Text("${n + 1}. $q", style = MaterialTheme.typography.bodyMedium) } } }
            val mine = d.group?.mine
            if (i.isInterviewer && i.status != "CANCELLED") {
                if (mine?.status == "SUBMITTED") {
                    item { StockCard { Text("Your evaluation is submitted and locked.", style = MaterialTheme.typography.titleSmall); mine.overallScore?.let { Text("Overall $it / 5", style = MaterialTheme.typography.bodyMedium.merge(FigureStyle)) } } }
                } else {
                    item { SectionTitle("Your evaluation") }
                    item { MetaText("Score each criterion from what you observed. Colleagues' ratings stay hidden until you submit.") }
                    items(i.criteria, key = { it.key }) { c ->
                        val entry = form.entries[c.key]
                        StockCard {
                            Text(c.label, style = MaterialTheme.typography.titleMedium)
                            c.description?.let { MetaText(it) }
                            Row(Modifier.selectableGroup(), horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                                (1..5).forEach { n ->
                                    HfButton(n.toString(), { vm.setScore(c.key, n) }, Modifier.weight(1f).semantics { contentDescription = "${c.label}: score $n of 5${if (entry?.score == n) ", selected" else ""}" }, kind = if (entry?.score == n) ButtonKind.Primary else ButtonKind.Secondary, small = true)
                                }
                            }
                            HfTextField(entry?.comment.orEmpty(), { vm.setComment(c.key, it) }, "Observed evidence", singleLine = false, minLines = 2, error = form.errors[c.key])
                        }
                    }
                    item { HfTextField(form.comments, vm::setSummary, "Evidence summary", singleLine = false, minLines = 3, error = form.errors["comments"], help = "Facts from the interview that support your scores.") }
                    item { DropdownField("Recommendation (optional)", form.recommendation ?: "", listOf("" to "No recommendation") + Labels.recommendations, { vm.setRecommendation(it.ifBlank { null }) }) }
                    item {
                        form.failure?.let { ErrorState(it, onRetry = null) }
                        form.message?.let { Text(it, color = Hf.colors.success, style = MaterialTheme.typography.bodyMedium) }
                        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            HfButton("Save draft", { vm.save(false) }, Modifier.weight(1f), kind = ButtonKind.Secondary, loading = form.busy)
                            HfButton("Submit", { vm.save(true) }, Modifier.weight(1f), enabled = started || i.status == "COMPLETED", loading = form.busy)
                        }
                    }
                }
            }
            d.group?.let { g ->
                if (!g.canViewOthers && g.hiddenCount > 0) item { StockCard { Text("${g.hiddenCount} colleague evaluation(s) submitted. They unlock after you submit yours, so every rating stays independent.", style = MaterialTheme.typography.bodyMedium) } }
                if (g.canViewOthers && g.evaluations.isNotEmpty()) {
                    item { SectionTitle("Panel evaluations") }
                    items(g.evaluations, key = { it.id }) { e ->
                        StockCard {
                            Text("${e.interviewer.name}${e.overallScore?.let { ", $it / 5" } ?: ""}", style = MaterialTheme.typography.titleMedium)
                            e.recommendation?.let { r -> MetaText(Labels.recommendations.firstOrNull { it.first == r }?.second ?: r) }
                            e.scores.forEach { s -> Text("${g.criteria.firstOrNull { it.key == s.criterionKey }?.label ?: s.criterionKey}: ${s.score}. ${s.comment.orEmpty()}", style = MaterialTheme.typography.bodySmall) }
                            e.comments?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun VacanciesScreen(me: MeDto, bottomBar: @Composable () -> Unit, onOpenCandidates: () -> Unit, vm: VacanciesViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    HfScreen("Vacancies", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item { MetaText(if (me.role == "HIRING_MANAGER") "Vacancies you are assigned to." else "Your organization's vacancies. Create and edit them on the web.") }
        loadContent(state, vm::refresh) { jobs ->
            if (jobs.isEmpty()) item { EmptyState("No vacancies", if (me.role == "HIRING_MANAGER") "When a recruiter assigns you to a vacancy, it appears here." else "Create a vacancy on the web and publish it.") }
            items(jobs, key = { it.id }) { j ->
                StockCard(onClick = onOpenCandidates) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(j.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        Text(j.status.lowercase().replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.labelSmall, color = Hf.colors.muted)
                    }
                    MetaText("${j.department ?: ""}${if (j.department != null) ", " else ""}${j.location}")
                    Text("${j.applicationCount ?: 0} applications, ${j.activeApplicationCount ?: 0} in progress", style = MaterialTheme.typography.bodySmall.merge(FigureStyle))
                }
            }
        }
    }
}

