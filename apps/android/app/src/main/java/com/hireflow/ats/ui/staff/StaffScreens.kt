package com.hireflow.ats.ui.staff

import com.hireflow.ats.ui.auth.AccountButton
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Gavel
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Pending
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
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
import com.hireflow.ats.ui.components.Avatar
import com.hireflow.ats.ui.components.BarRow
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.DateTile
import com.hireflow.ats.ui.components.DropdownField
import com.hireflow.ats.ui.components.EmptyState
import com.hireflow.ats.ui.components.ErrorState
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.IconBadge
import com.hireflow.ats.ui.components.InfoRow
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.NO_APP_FOR_LINK
import com.hireflow.ats.ui.components.MIN_REASON
import com.hireflow.ats.ui.components.ReasonDialog
import com.hireflow.ats.ui.components.ScoreRing
import com.hireflow.ats.ui.components.SearchField
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.SkillChips
import com.hireflow.ats.ui.components.StatTile
import com.hireflow.ats.ui.components.StatusChip
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.ValueBars
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.components.openLink
import com.hireflow.ats.ui.components.stageStyle
import com.hireflow.ats.ui.navigation.SyncBadge
import com.hireflow.ats.ui.theme.FigureStyle
import com.hireflow.ats.ui.theme.Hf
import kotlinx.coroutines.flow.StateFlow
import java.time.Instant
import java.time.LocalDate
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
    val s = MaterialTheme.colorScheme
    val c = Hf.colors
    HfScreen(
        "Hi, ${me.name.substringBefore(' ')}", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        actions = {
            SyncBadge(syncState)
            IconButton(onClick = onNotifications) { Icon(Icons.Outlined.Notifications, contentDescription = "Notifications") }
            AccountButton()
            IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, contentDescription = "Settings") }
        },
    ) {
        item { MetaText("${me.organization?.name.orEmpty()}${if (me.role == "HIRING_MANAGER") ", your assigned vacancies" else ""}. Counted live from shared records.") }
        loadContent(state, vm::refresh) { home ->
            item {
                val o = home.overview
                val tiles = listOf(
                    StatSpec("Awaiting review", o.awaitingReview, Icons.Outlined.Inbox, s.primaryContainer, s.onPrimaryContainer),
                    StatSpec("Shortlisted", o.shortlisted, Icons.Outlined.StarOutline, s.secondaryContainer, s.onSecondaryContainer),
                    StatSpec("Interviews", o.scheduledInterviews, Icons.Outlined.Event, s.tertiaryContainer, s.onTertiaryContainer),
                    StatSpec("Hired", o.hired, Icons.Outlined.EmojiEvents, c.successContainer, c.onSuccessContainer),
                )
                Column(verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                    tiles.chunked(2).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            row.forEach { st -> StatTile(st.label, st.value.toString(), st.icon, st.bg, st.fg, Modifier.weight(1f)) }
                        }
                    }
                }
            }
            item {
                val o = home.overview
                StockCard {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        MiniFigure("Open vacancies", o.activeJobs); MiniFigure("Applications", o.totalApplications); MiniFigure("Open offers", o.offers)
                    }
                }
            }
            item { SectionTitle("Pipeline") }
            item { PipelineBars(home.pipeline.stages.filter { it.status != "WITHDRAWN" }.map { Triple(it.status, it.label, it.count) }) }
            item { SectionTitle("Recent applications") }
            if (home.recent.isEmpty()) item { EmptyState("No active applications", "Applications from the web and the Android app appear here as they arrive.", icon = Icons.Outlined.Inbox) }
            items(home.recent, key = { it.id }) { a -> ApplicationRow(a.candidate?.displayName ?: "Candidate", a.job.title, a.status, a.matchScore, a.updatedAt, a.blind) { onOpenApplication(a.id) } }
        }
    }
}

private data class StatSpec(val label: String, val value: Int, val icon: androidx.compose.ui.graphics.vector.ImageVector, val bg: androidx.compose.ui.graphics.Color, val fg: androidx.compose.ui.graphics.Color)

@Composable
private fun MiniFigure(label: String, value: Int) {
    Column(Modifier.semantics(mergeDescendants = true) {}) {
        Text(value.toString(), style = MaterialTheme.typography.titleLarge.merge(FigureStyle))
        MetaText(label)
    }
}

/** Applications in each stage, as bars with their counts. */
@Composable
fun PipelineBars(rows: List<Triple<String, String, Int>>) = ValueBars(rows.map { (_, label, count) -> BarRow(label, count.toDouble(), count.toString()) })

@Composable
internal fun ApplicationRow(name: String, job: String, status: String, match: Int?, updated: String, blind: Boolean, onClick: () -> Unit) {
    val t = Hf.tokens
    StockCard(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            Avatar(name, hidden = blind)
            Column(Modifier.weight(1f)) {
                Text(name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                MetaText(job, maxLines = 1)
            }
            if (match != null) {
                Column(horizontalAlignment = Alignment.End) {
                    Text("$match", style = MaterialTheme.typography.titleLarge.merge(FigureStyle), color = MaterialTheme.colorScheme.primary)
                    MetaText("match")
                }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            StatusChip(status)
            MetaText(if (blind) "Identity hidden, ${Dates.relative(updated)}" else Dates.relative(updated), maxLines = 1)
        }
    }
}

@Composable
fun StaffApplicationsScreen(me: MeDto, bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: StaffApplicationsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val filter by vm.filter.collectAsStateWithLifecycle()
    val query by vm.query.collectAsStateWithLifecycle()
    val jobId by vm.jobId.collectAsStateWithLifecycle()
    val jobs by vm.jobs.collectAsStateWithLifecycle()
    val t = Hf.tokens
    val filters = listOf(Pipeline.activeFilter to "All active", "APPLIED,UNDER_REVIEW" to "To review", "SHORTLISTED" to "Shortlisted", "INTERVIEW_SCHEDULED,INTERVIEW_COMPLETED" to "Interviewing", "OFFERED" to "Offered", "HIRED,REJECTED,WITHDRAWN" to "Closed")
    HfScreen("Candidates", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item { SearchField(query, vm::setQuery, "Skill, reference or vacancy", onSearch = vm::refresh) }
        if (jobs.isNotEmpty()) item { DropdownField("Vacancy", jobId.orEmpty(), listOf("" to "All vacancies") + jobs.map { it.id to it.title }, { vm.setJob(it.ifBlank { null }) }, Modifier.fillMaxWidth()) }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                items(filters) { (v, l) ->
                    FilterChip(
                        selected = filter == v, onClick = { vm.setFilter(v) }, label = { Text(l) },
                        leadingIcon = if (filter == v) { { Icon(Icons.Outlined.Check, contentDescription = null, modifier = Modifier.size(FilterChipDefaults.IconSize)) } } else null,
                    )
                }
            }
        }
        item { MetaText(if (me.role == "HIRING_MANAGER") "Candidates for vacancies you are assigned to." else "Everyone who applied to your organization's vacancies.") }
        loadContent(state, vm::refresh) { apps ->
            if (apps.isEmpty()) item { EmptyState("No candidates here", "Try another stage or search. New applications appear as soon as candidates apply.", icon = Icons.Outlined.People) }
            items(apps, key = { it.id }) { a -> ApplicationRow(a.candidate?.displayName ?: "Candidate", a.job.title, a.status, a.matchScore, a.updatedAt, a.blind) { onOpen(a.id) } }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun StaffApplicationDetailScreen(me: MeDto, onBack: () -> Unit, onOpenInterview: (String) -> Unit, onOpenCandidate: (String) -> Unit, vm: StaffApplicationDetailViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val ui by vm.ui.collectAsStateWithLifecycle()
    var target by rememberSaveable { mutableStateOf<String?>(null) }
    var scheduling by rememberSaveable { mutableStateOf(false) }
    var moveSheet by rememberSaveable { mutableStateOf(false) }
    var revealing by rememberSaveable { mutableStateOf(false) }
    val context = LocalContext.current
    // Revealing identity and recalculating the match are for HR admins and recruiters, as in the API.
    val canScreen = canManageVacancies(me.role)
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    val a = (state as? Load.Ready)?.data
    HfScreen("Candidate", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        loadContent(state, vm::refresh) { app ->
            item {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                    Avatar(app.candidate?.displayName ?: "Candidate", size = 56.dp, hidden = app.blind)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                        Text(app.candidate?.displayName ?: "Candidate", style = MaterialTheme.typography.titleLarge)
                        MetaText("${app.job.title}, applied ${Dates.date(app.appliedAt)}")
                        StatusChip(app.status)
                    }
                }
            }
            if (app.blind) item {
                StockCard(container = s.surfaceContainerHigh) {
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        Icon(Icons.Outlined.VisibilityOff, contentDescription = null, tint = s.onSurfaceVariant)
                        Text("Blind screening: name, contact details and resume stay hidden in initial review, so the first read rests on skills and experience.", style = MaterialTheme.typography.bodyMedium)
                    }
                    if (canScreen) HfButton("Reveal identity", { vm.clearErrors(); revealing = true }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.Visibility)
                }
            }
            app.identityReveal.takeIf { it.revealed }?.let { r ->
                item { MetaText("Identity revealed by ${r.revealedBy ?: "a team member"} on ${Dates.date(r.revealedAt)}: ${r.reason.orEmpty()}") }
            }
            ui.error?.let { item { ErrorState(it, onRetry = null) } }
            val moves = app.allowedTransitions.filter { it != "INTERVIEW_COMPLETED" }
            // Another round can be added while one is already scheduled.
            val canSchedule = "INTERVIEW_SCHEDULED" in moves || (app.status == "INTERVIEW_SCHEDULED" && app.allowedTransitions.isNotEmpty())
            if (moves.isNotEmpty() || canSchedule) item {
                Row(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                    if (moves.any { it != "INTERVIEW_SCHEDULED" }) HfButton("Move stage", { moveSheet = true }, Modifier.weight(1f), icon = Icons.AutoMirrored.Outlined.ArrowForward)
                    if (canSchedule) HfButton("Schedule", { vm.loadStaff(); scheduling = true }, Modifier.weight(1f), kind = ButtonKind.Secondary, icon = Icons.Outlined.Event)
                }
            }
            app.screening?.let { m ->
                item {
                    StockCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                            ScoreRing(m.score, size = 72.dp, label = "Match")
                            Column(Modifier.weight(1f)) {
                                Text("Screening support", style = MaterialTheme.typography.titleMedium)
                                MetaText("Decision support only; it never moves anyone.")
                            }
                        }
                        FactorBar("Skills", m.breakdown.skills.score, "weight 60%")
                        FactorBar("Experience", m.breakdown.experience.score, "${m.breakdown.experience.candidateYears} of ${m.breakdown.experience.requiredYears.toInt()} years")
                        FactorBar("Education", m.breakdown.education.score, Labels.education(m.breakdown.education.candidateLevel))
                        if (m.breakdown.skills.missing.isNotEmpty()) MetaText("Not listed: ${m.breakdown.skills.missing.joinToString()}")
                        if (canScreen) HfButton("Recalculate", vm::recompute, small = true, kind = ButtonKind.Quiet, loading = ui.recomputing, icon = Icons.Outlined.Refresh)
                    }
                }
            }
            app.candidate?.let { cnd ->
                item {
                    StockCard {
                        Text(if (cnd.blind) "Candidate ${cnd.referenceId}" else cnd.name.orEmpty(), style = MaterialTheme.typography.titleMedium)
                        cnd.headline?.let { MetaText(it) }
                        if (!cnd.blind) {
                            cnd.email?.let { InfoRow(Icons.Outlined.Email, it) }
                            cnd.contactInformation?.phone?.let { InfoRow(Icons.Outlined.Phone, it) }
                            cnd.contactInformation?.location?.let { InfoRow(Icons.Outlined.LocationOn, it) }
                        }
                        Text("Skills", style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = t.space2xs))
                        SkillChips(cnd.skills, matched = app.screening?.breakdown?.skills?.matched.orEmpty())
                        if (cnd.experience.isNotEmpty()) Text("Experience", style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = t.space2xs))
                        cnd.experience.forEach { e -> InfoRow(Icons.Outlined.Work, "${e.title}, ${e.company} (${Dates.date(e.startDate)} to ${if (e.current) "present" else Dates.date(e.endDate)})") }
                        if (cnd.education.isNotEmpty()) Text("Education", style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = t.space2xs))
                        cnd.education.forEach { e -> InfoRow(Icons.Outlined.School, "${e.degree ?: Labels.education(e.level)}, ${e.institution}") }
                        if (app.resumeHidden) MetaText("A resume is attached. It stays hidden during blind screening.")
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                            app.resumeId?.let { rid ->
                                HfButton("Open resume", { vm.openResume(rid) { if (!openLink(context, it)) vm.showError(NO_APP_FOR_LINK) } }, small = true, kind = ButtonKind.Secondary, loading = ui.openingResume, icon = Icons.Outlined.Description)
                            }
                            HfButton("Full profile", { onOpenCandidate(cnd.id) }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.Person)
                        }
                    }
                }
            }
            app.coverLetter?.takeIf { it.isNotBlank() }?.let { letter ->
                item { SectionTitle("Cover letter") }
                item { StockCard { Text(letter, style = MaterialTheme.typography.bodyMedium) } }
            }
            if (app.answers.isNotEmpty()) {
                item { SectionTitle("Answers") }
                item { StockCard { app.answers.forEach { qa -> Text(qa.question, style = MaterialTheme.typography.titleSmall); Text(qa.answer, style = MaterialTheme.typography.bodyMedium) } } }
            }
            item { SectionTitle("Interviews") }
            if (app.interviews.isEmpty()) item { MetaText("No interviews yet.") }
            items(app.interviews, key = { it.id }) { i ->
                StockCard(onClick = { onOpenInterview(i.id) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalAlignment = Alignment.CenterVertically) {
                        DateTile(i.scheduledAt)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                            Text("Round ${i.round}: ${i.title ?: Labels.interviewType(i.interviewType)}", style = MaterialTheme.typography.titleMedium)
                            InfoRow(Icons.Outlined.Schedule, Dates.weekdayTime(i.scheduledAt))
                            MetaText(if (i.status == "COMPLETED") "Completed, ${i.submittedEvaluations} evaluations" else "With ${i.interviewers.joinToString { it.name }}", maxLines = 2)
                        }
                    }
                }
            }
            app.decision?.let { d ->
                item {
                    StockCard(container = s.secondaryContainer) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) { Icon(Icons.Outlined.Gavel, contentDescription = null, tint = s.onSecondaryContainer); Text("Decision: ${Pipeline.label(d.outcome)}", style = MaterialTheme.typography.titleMedium, color = s.onSecondaryContainer) }
                        MetaText("By ${d.decidedBy ?: "a team member"} on ${Dates.date(d.decidedAt)}")
                        d.justification?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = s.onSecondaryContainer) }
                    }
                }
            }
            item { SectionTitle("History") }
            item {
                StockCard {
                    app.statusHistory.reversed().forEach { h ->
                        Column {
                            InfoRow(Icons.Outlined.History, "${Pipeline.label(h.to)}, ${Dates.dateTime(h.at).substringBeforeLast(' ')}")
                            h.reason?.let { Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(start = t.iconSm + t.spaceXs)) }
                        }
                    }
                }
            }
        }
    }
    if (moveSheet && a != null) {
        val moves = a.allowedTransitions.filter { it != "INTERVIEW_COMPLETED" && it != "INTERVIEW_SCHEDULED" }
        ModalBottomSheet(onDismissRequest = { moveSheet = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            Column(Modifier.padding(bottom = t.spaceLg).navigationBarsPadding()) {
                Text("Move ${a.candidate?.displayName ?: "candidate"} to", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(horizontal = t.spaceLg, vertical = t.spaceXs))
                MetaText("Only the stages the pipeline allows from here are listed. Offers, hires and declines need a written reason.", Modifier.padding(horizontal = t.spaceLg))
                Spacer(Modifier.height(t.spaceXs))
                moves.forEach { st ->
                    val (bg, fg, icon) = stageStyle(st)
                    ListItem(
                        headlineContent = { Text(if (st == "APPLIED") "Back to applied" else Pipeline.label(st), color = if (st == "REJECTED") s.error else androidx.compose.ui.graphics.Color.Unspecified) },
                        supportingContent = { Text(when (st) { "OFFERED" -> "Record that the team is making an offer"; "HIRED" -> "The candidate accepted"; "REJECTED" -> "Decline; the candidate is notified"; else -> "The candidate sees the new stage" }) },
                        leadingContent = { IconBadge(icon, bg, fg, size = 40.dp) },
                        modifier = Modifier.clickable { haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove); moveSheet = false; target = st },
                    )
                }
            }
        }
    }
    target?.let { st ->
        val decision = st in Pipeline.decisions
        ReasonDialog(
            title = when (st) { "OFFERED" -> "Record an offer"; "HIRED" -> "Confirm the hire"; "REJECTED" -> "Decline this application"; else -> "Move to ${Pipeline.label(st).lowercase()}" },
            body = if (st == "REJECTED") "This is a person's decision; the match score never declines anyone. The candidate is notified." else "The candidate sees the new stage in their applications.",
            confirm = when (st) { "OFFERED" -> "Record offer"; "HIRED" -> "Confirm hire"; "REJECTED" -> "Decline"; else -> "Move" },
            destructive = st == "REJECTED",
            reasonLabel = if (decision) "Justification (required)" else "Note (optional)",
            reasonRequired = decision,
            busy = ui.busy, error = ui.error,
            icon = stageStyle(st).third,
            onConfirm = { vm.move(st, it) { haptics.performHapticFeedback(HapticFeedbackType.LongPress); target = null } },
            onDismiss = { target = null; vm.clearErrors() },
        )
    }
    if (revealing) ReasonDialog(
        title = "Reveal candidate identity",
        body = "Everyone reviewing this application will see the name, contact details and resume. Your name, the time and your reason are written to the audit log.",
        confirm = "Reveal", destructive = false, reasonLabel = "Reason (required)", reasonRequired = true,
        reasonMissing = "Give a short reason (at least $MIN_REASON characters)", reasonHelp = "For example: contact needed to arrange an interview.",
        busy = ui.revealing, error = ui.revealError,
        onConfirm = { vm.reveal(it) { revealing = false } }, onDismiss = { revealing = false; vm.clearErrors() }, icon = Icons.Outlined.Visibility,
    )
    if (scheduling && a != null) ScheduleDialog(me, ui.staff, ui.scheduling, ui.scheduleError, onDismiss = { scheduling = false; vm.clearErrors() }) { req -> vm.schedule(req.copy(applicationId = a.id)) { scheduling = false } }
}

@Composable
private fun FactorBar(label: String, score: Int, detail: String) {
    val t = Hf.tokens
    Column(verticalArrangement = Arrangement.spacedBy(t.space2xs), modifier = Modifier.semantics(mergeDescendants = true) {}) {
        Row(Modifier.fillMaxWidth()) {
            Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
            Text("$score%", style = MaterialTheme.typography.labelLarge.merge(FigureStyle))
        }
        LinearProgressIndicator(progress = { score / 100f }, modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)), trackColor = MaterialTheme.colorScheme.surfaceContainerHighest, drawStopIndicator = {})
        MetaText(detail)
    }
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
    var localError by rememberSaveable { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Schedule an interview") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                MetaText("Times are in this device's timezone (${zone.id}) and stored in UTC. The candidate is notified.")
                DateTimeButtons(date, time, onDate = { date = it }, onTime = { time = it })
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
                val start = startInstant(date, time, zone)
                localError = when {
                    startError(start, Instant.now()) != null -> startError(start, Instant.now())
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
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StaffInterviewsScreen(bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: StaffInterviewsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val tab by vm.tab.collectAsStateWithLifecycle()
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val c = Hf.colors
    val tabs = listOf("mine" to "Mine", "upcoming" to "Upcoming", "completed" to "Done")
    HfScreen("Interviews", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                tabs.forEachIndexed { idx, (v, l) -> SegmentedButton(selected = tab == v, onClick = { vm.setTab(v) }, shape = SegmentedButtonDefaults.itemShape(idx, tabs.size)) { Text(l) } }
            }
        }
        loadContent(state, vm::refresh) { list ->
            if (list.isEmpty()) item { EmptyState("No interviews here", "Interviews scheduled on the web or here appear for everyone on the panel.", icon = Icons.Outlined.Event) }
            items(list, key = { it.id }) { i ->
                StockCard(onClick = { onOpen(i.id) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalAlignment = Alignment.CenterVertically) {
                        DateTile(i.scheduledAt)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                            Text(i.candidateName ?: "Candidate", style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            MetaText(i.job.title, maxLines = 1)
                            InfoRow(Icons.Outlined.Schedule, "${Dates.weekdayTime(i.scheduledAt)}, ${i.duration} min")
                        }
                    }
                    val (label, bg, fg) = when {
                        !i.isInterviewer -> Triple("Not on the panel", s.surfaceContainerHigh, s.onSurfaceVariant)
                        i.myEvaluationStatus == "SUBMITTED" -> Triple("Evaluation submitted", c.successContainer, c.onSuccessContainer)
                        i.myEvaluationStatus == "DRAFT" -> Triple("Evaluation in draft", s.tertiaryContainer, s.onTertiaryContainer)
                        else -> Triple("Evaluation to do", s.primaryContainer, s.onPrimaryContainer)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                        Surface(color = bg, contentColor = fg, shape = androidx.compose.foundation.shape.CircleShape) {
                            Text(label, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = t.spaceSm, vertical = t.space2xs))
                        }
                        MetaText("Round ${i.round}, ${Labels.interviewType(i.interviewType)}", maxLines = 1)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EvaluationScreen(onBack: () -> Unit, vm: EvaluationViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val form by vm.form.collectAsStateWithLifecycle()
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    val change by vm.change.collectAsStateWithLifecycle()
    var dialog by rememberSaveable { mutableStateOf<String?>(null) } // "reschedule" or "cancel"
    HfScreen("Interview", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        loadContent(state, vm::refresh) { d ->
            val i = d.interview
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalAlignment = Alignment.CenterVertically) {
                    DateTile(i.scheduledAt)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                        Text("Round ${i.round}: ${i.title ?: Labels.interviewType(i.interviewType)}", style = MaterialTheme.typography.titleLarge)
                        MetaText("${i.candidate?.displayName ?: "Candidate"} for ${i.job.title}")
                        InfoRow(Icons.Outlined.Schedule, "${Dates.weekdayTime(i.scheduledAt)}, ${i.duration} minutes")
                        InfoRow(Icons.Outlined.People, i.interviewers.joinToString { it.name })
                    }
                }
            }
            val started = runCatching { Instant.parse(i.scheduledAt).isBefore(Instant.now().plusSeconds(900)) }.getOrDefault(false)
            item { InterviewDetails(i, onLinkFailed = { vm.showChangeError(NO_APP_FOR_LINK) }) }
            change.error?.takeIf { dialog == null }?.let { item { ErrorState(it, onRetry = null) } }
            if (i.status == "SCHEDULED" && (i.canManage || (i.isInterviewer && started))) item {
                InterviewActions(i, started, change.busy, onStatus = { vm.setStatus(it) }, onReschedule = { vm.clearChangeError(); dialog = "reschedule" }, onCancel = { vm.clearChangeError(); dialog = "cancel" })
            }
            if (i.questions.isNotEmpty()) item {
                StockCard {
                    Text("Standard questions", style = MaterialTheme.typography.titleMedium)
                    i.questions.forEachIndexed { n, q ->
                        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            Text("${n + 1}", style = MaterialTheme.typography.titleSmall.merge(FigureStyle), color = s.primary)
                            Text(q, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
            val mine = d.group?.mine
            if (i.isInterviewer && i.status != "CANCELLED") {
                if (mine?.status == "SUBMITTED") {
                    item {
                        StockCard(container = Hf.colors.successContainer) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                                Icon(Icons.Outlined.Lock, contentDescription = null, tint = Hf.colors.onSuccessContainer)
                                Text("Your evaluation is submitted and locked${mine.overallScore?.let { ". Overall $it / 5" } ?: ""}.", style = MaterialTheme.typography.titleSmall, color = Hf.colors.onSuccessContainer)
                            }
                        }
                    }
                } else {
                    item { SectionTitle("Your evaluation") }
                    item { MetaText("Score each criterion from what you observed. Colleagues' ratings stay hidden until you submit.") }
                    items(i.criteria, key = { it.key }) { cr ->
                        val entry = form.entries[cr.key]
                        StockCard {
                            Text(cr.label, style = MaterialTheme.typography.titleMedium)
                            cr.description?.let { MetaText(it) }
                            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                                (1..5).forEach { n ->
                                    SegmentedButton(
                                        selected = entry?.score == n,
                                        onClick = { haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove); vm.setScore(cr.key, n) },
                                        shape = SegmentedButtonDefaults.itemShape(n - 1, 5),
                                        icon = {},
                                        modifier = Modifier.semantics { contentDescription = "${cr.label}: score $n of 5" },
                                    ) { Text(n.toString()) }
                                }
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { MetaText("No evidence"); MetaText("Strong evidence") }
                            HfTextField(entry?.comment.orEmpty(), { vm.setComment(cr.key, it) }, "Observed evidence", singleLine = false, minLines = 2, error = form.errors[cr.key])
                        }
                    }
                    item { HfTextField(form.comments, vm::setSummary, "Evidence summary", singleLine = false, minLines = 3, error = form.errors["comments"], help = "Facts from the interview that support your scores.") }
                    item { DropdownField("Recommendation (optional)", form.recommendation ?: "", listOf("" to "No recommendation") + Labels.recommendations, { vm.setRecommendation(it.ifBlank { null }) }) }
                    item {
                        form.failure?.let { ErrorState(it, onRetry = null) }
                        form.message?.let { Text(it, color = Hf.colors.success, style = MaterialTheme.typography.bodyMedium) }
                        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            HfButton("Save draft", { vm.save(false) }, Modifier.weight(1f), kind = ButtonKind.Secondary, loading = form.busy)
                            HfButton("Submit", { vm.save(true) }, Modifier.weight(1f), enabled = started || i.status == "COMPLETED", loading = form.busy, icon = Icons.AutoMirrored.Outlined.Send)
                        }
                    }
                }
            }
            d.group?.let { g ->
                if (!g.canViewOthers && g.hiddenCount > 0) item {
                    StockCard(container = s.surfaceContainerHigh) {
                        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            Icon(Icons.Outlined.Lock, contentDescription = null, tint = s.onSurfaceVariant)
                            Text("${g.hiddenCount} colleague evaluation(s) submitted. They unlock after you submit yours, so every rating stays independent.", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
                if (g.canViewOthers && g.evaluations.isNotEmpty()) {
                    item { SectionTitle("Panel evaluations") }
                    items(g.evaluations, key = { it.id }) { e ->
                        StockCard {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                                Avatar(e.interviewer.name, size = 40.dp)
                                Column(Modifier.weight(1f)) {
                                    Text(e.interviewer.name, style = MaterialTheme.typography.titleMedium)
                                    e.recommendation?.let { r -> MetaText(Labels.recommendations.firstOrNull { it.first == r }?.second ?: r) }
                                }
                                e.overallScore?.let { Text("$it", style = MaterialTheme.typography.titleLarge.merge(FigureStyle), color = s.primary) }
                            }
                            e.scores.forEach { sc -> Text("${g.criteria.firstOrNull { it.key == sc.criterionKey }?.label ?: sc.criterionKey}: ${sc.score}. ${sc.comment.orEmpty()}", style = MaterialTheme.typography.bodySmall) }
                            e.comments?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                        }
                    }
                }
            }
        }
    }
    val interview = (state as? Load.Ready)?.data?.interview
    if (interview != null && dialog == "reschedule") RescheduleSheet(
        interview, busy = change.busy == "RESCHEDULE", error = change.error, onDismiss = { dialog = null; vm.clearChangeError() },
    ) { at, minutes, reason -> vm.reschedule(at, minutes, reason) { dialog = null } }
    if (interview != null && dialog == "cancel") ReasonDialog(
        title = "Cancel this interview?", body = "The candidate and the panel are notified. The record stays in the history.",
        confirm = "Cancel interview", destructive = true, reasonLabel = "Reason (optional)", reasonHelp = "Shared with the candidate.",
        busy = change.busy == "CANCELLED", error = change.error,
        onConfirm = { vm.setStatus("CANCELLED", it) { dialog = null } }, onDismiss = { dialog = null; vm.clearChangeError() }, icon = Icons.Outlined.Event,
    )
}

@Composable
fun VacanciesScreen(me: MeDto, bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, onCreate: () -> Unit, vm: VacanciesViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val manage = canManageVacancies(me.role)
    val query by vm.query.collectAsStateWithLifecycle()
    val status by vm.status.collectAsStateWithLifecycle()
    val employment by vm.employment.collectAsStateWithLifecycle()
    val sort by vm.sort.collectAsStateWithLifecycle()
    // Coming back from creating, editing or publishing one: show the list as it is now.
    LaunchedEffect(Unit) { if (state is Load.Ready) vm.refresh() }
    HfScreen(
        "Vacancies", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        fab = {
            if (manage) {
                ExtendedFloatingActionButton(
                    onClick = onCreate,
                    containerColor = s.primary, contentColor = s.onPrimary,
                    icon = { Icon(Icons.Outlined.Add, contentDescription = null) }, text = { Text("New vacancy") },
                )
            }
        },
    ) {
        item { MetaText(if (manage) "Your organization's vacancies. Tap one to publish, edit or archive it." else "Vacancies you are assigned to.") }
        item { SearchField(query, vm::setQuery, "Title, skill or location", onSearch = vm::refresh) }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                items(listOf(null to "All active", "PUBLISHED" to "Published", "DRAFT" to "Drafts", "UNPUBLISHED" to "Unpublished", "ARCHIVED" to "Archived")) { (v, l) ->
                    FilterChip(
                        selected = status == v, onClick = { vm.setStatus(v) }, label = { Text(l) },
                        leadingIcon = if (status == v) { { Icon(Icons.Outlined.Check, contentDescription = null, modifier = Modifier.size(FilterChipDefaults.IconSize)) } } else null,
                    )
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                DropdownField("Type", employment.orEmpty(), listOf("" to "Any type") + VacancyForm.employmentTypes.map { it to Labels.employment(it) }, { vm.setEmployment(it.ifBlank { null }) }, Modifier.weight(1f))
                DropdownField("Sort", sort, listOf("newest" to "Newest first", "deadline" to "Closing soonest", "title" to "Title A to Z"), vm::setSort, Modifier.weight(1f))
            }
        }
        loadContent(state, vm::refresh) { jobs ->
            if (jobs.isEmpty() && vm.filtered) item { EmptyState("No vacancies match", "Try another search, status or type.", icon = Icons.Outlined.Search) }
            else if (jobs.isEmpty()) item { EmptyState("No vacancies", if (manage) "Create one with New vacancy. It stays a draft until you publish it." else "When a recruiter assigns you to a vacancy, it appears here.", icon = Icons.Outlined.Work) }
            items(jobs, key = { it.id }) { j ->
                val published = j.status == "PUBLISHED"
                StockCard(onClick = { onOpen(j.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        IconBadge(Icons.Outlined.Work, if (published) s.primaryContainer else s.surfaceContainerHighest, if (published) s.onPrimaryContainer else s.onSurfaceVariant)
                        Column(Modifier.weight(1f)) {
                            Text(j.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            MetaText(listOfNotNull(j.department?.takeIf { it.isNotBlank() }, j.location.takeIf { it.isNotBlank() }).joinToString(", "), maxLines = 1)
                        }
                        com.hireflow.ats.ui.components.WebChip(statusLabel(j.status), strong = published, quiet = j.status == "ARCHIVED")
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceLg)) {
                        InfoRow(Icons.Outlined.People, "${j.applicationCount ?: 0} applications")
                        InfoRow(Icons.Outlined.Pending, "${j.activeApplicationCount ?: 0} in progress")
                    }
                }
            }
        }
    }
}
