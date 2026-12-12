package com.hireflow.ats.ui.candidate

import com.hireflow.ats.ui.auth.AccountButton
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Apartment
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.CloudUpload
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Psychology
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Videocam
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hireflow.ats.data.remote.EducationDto
import com.hireflow.ats.data.remote.ExperienceDto
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.SyncState
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.domain.Pipeline
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.Avatar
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
import com.hireflow.ats.ui.components.KeyValue
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.NO_APP_FOR_LINK
import com.hireflow.ats.ui.components.ReasonDialog
import com.hireflow.ats.ui.components.ScoreRing
import com.hireflow.ats.ui.components.SearchField
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.SkillChips
import com.hireflow.ats.ui.components.StageNode
import com.hireflow.ats.ui.components.StatusChip
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.components.openLink
import com.hireflow.ats.ui.navigation.SyncBadge
import com.hireflow.ats.ui.theme.Hf
import com.hireflow.ats.updater.formatBytes
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** One application as a list card: organization avatar, title, organization, stage. */
@Composable
private fun ApplicationCard(title: String, organization: String, subtitle: String, status: String, extra: String? = null, onClick: () -> Unit) {
    val t = Hf.tokens
    StockCard(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
            Avatar(organization.ifBlank { title })
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                MetaText(subtitle, maxLines = 1)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
            StatusChip(status)
            if (extra != null) InfoRow(Icons.Outlined.Event, extra)
        }
    }
}

/** An interview as a calendar tile with the day, time and format beside it. */
@Composable
private fun InterviewCard(title: String, scheduledAt: String, detail: String, onClick: (() -> Unit)?, footer: @Composable () -> Unit = {}) {
    val t = Hf.tokens
    StockCard(onClick = onClick) {
        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalAlignment = Alignment.CenterVertically) {
            DateTile(scheduledAt)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                InfoRow(Icons.Outlined.Schedule, Dates.weekdayTime(scheduledAt))
                MetaText(detail, maxLines = 2)
            }
        }
        footer()
    }
}

@Composable
fun CandidateHomeScreen(
    me: MeDto, bottomBar: @Composable () -> Unit, syncState: StateFlow<SyncState>,
    onOpenApplication: (String) -> Unit, onBrowse: () -> Unit, onProfile: () -> Unit, onNotifications: () -> Unit, onSettings: () -> Unit,
    vm: CandidateHomeViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    HfScreen(
        title = "Hi, ${me.name.substringBefore(' ')}", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        actions = {
            SyncBadge(syncState)
            IconButton(onClick = onNotifications) { Icon(Icons.Outlined.Notifications, contentDescription = "Notifications") }
            AccountButton()
            IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, contentDescription = "Settings") }
        },
        fab = { ExtendedFloatingActionButton(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary, onClick = onBrowse, icon = { Icon(Icons.Outlined.Search, contentDescription = null) }, text = { Text("Find jobs") }) },
    ) {
        loadContent(state, vm::refresh) { home ->
            item {
                val missing = home.profile.completeness.checks.filter { !it.done }
                StockCard(onClick = onProfile, container = s.primaryContainer) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                        ScoreRing(home.profile.completeness.percent, label = "Profile complete", color = s.onPrimaryContainer, track = s.onPrimaryContainer.copy(alpha = 0.25f))
                        Column(Modifier.weight(1f)) {
                            Text("Profile strength", style = MaterialTheme.typography.titleMedium, color = s.onPrimaryContainer)
                            Text(
                                if (missing.isEmpty()) "Complete. Teams see everything they need." else "Next: ${missing.first().label.replaceFirstChar { it.lowercase() }}",
                                style = MaterialTheme.typography.bodyMedium, color = s.onPrimaryContainer,
                            )
                        }
                        Icon(Icons.AutoMirrored.Outlined.ArrowForward, contentDescription = null, tint = s.onPrimaryContainer)
                    }
                }
            }
            item { SectionTitle("Active applications") }
            if (home.active.isEmpty()) item { EmptyState("No active applications", "Find a vacancy that fits and apply with your saved profile.", icon = Icons.Outlined.WorkOutline, action = { HfButton("Browse vacancies", onBrowse, icon = Icons.Outlined.Search) }) }
            items(home.active, key = { it.id }) { a ->
                ApplicationCard(a.job.title, a.job.organizationName.orEmpty(), "${a.job.organizationName.orEmpty()}, updated ${Dates.relative(a.updatedAt)}", a.status) { onOpenApplication(a.id) }
            }
            item { SectionTitle("Upcoming interviews") }
            if (home.interviews.isEmpty()) item { MetaText("None booked yet. When a team schedules one, it appears here with the time and format.") }
            items(home.interviews, key = { it.id }) { i ->
                InterviewCard("${i.job.title}, round ${i.round}", i.scheduledAt, "${Labels.interviewType(i.interviewType)}, ${i.duration} minutes", onClick = { onOpenApplication(i.applicationId) })
            }
            if (home.notifications.isNotEmpty()) {
                item { SectionTitle("Latest notifications", action = { TextButton(onClick = onNotifications) { Text("See all") } }) }
                item {
                    StockCard {
                        home.notifications.forEachIndexed { idx, n ->
                            if (idx > 0) HorizontalDivider(color = s.outlineVariant)
                            Row(Modifier.fillMaxWidth().padding(vertical = t.space2xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                                IconBadge(Icons.Outlined.NotificationsNone, if (n.isRead) s.surfaceContainerHigh else s.secondaryContainer, if (n.isRead) s.onSurfaceVariant else s.onSecondaryContainer, size = 40.dp)
                                Column(Modifier.weight(1f)) {
                                    Text(n.title, style = if (n.isRead) MaterialTheme.typography.bodyLarge else MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    MetaText(if (n.isRead) Dates.relative(n.createdAt) else "New, ${Dates.relative(n.createdAt)}")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun JobsScreen(bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: JobsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val query by vm.query.collectAsStateWithLifecycle()
    val employment by vm.employment.collectAsStateWithLifecycle()
    val t = Hf.tokens
    HfScreen("Find jobs", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item { SearchField(query, vm::setQuery, "Search titles or skills", onSearch = vm::refresh) }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                items(listOf(null to "Any type", "FULL_TIME" to "Full time", "CONTRACT" to "Contract", "PART_TIME" to "Part time", "INTERNSHIP" to "Internship")) { (v, l) ->
                    FilterChip(
                        selected = employment == v, onClick = { vm.setEmployment(v) }, label = { Text(l) },
                        leadingIcon = if (employment == v) { { Icon(Icons.Outlined.Check, contentDescription = null, modifier = Modifier.size(FilterChipDefaults.IconSize)) } } else null,
                    )
                }
            }
        }
        loadContent(state, vm::refresh) { jobs ->
            if (jobs.isEmpty()) item { EmptyState("No vacancies match", "Try a different keyword or type. New vacancies appear here as soon as they are published.", icon = Icons.Outlined.Search) }
            items(jobs, key = { it.id }) { j ->
                StockCard(onClick = { onOpen(j.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        Avatar(j.organizationName.orEmpty().ifBlank { j.title })
                        Column(Modifier.weight(1f)) {
                            Text(j.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            MetaText(j.organizationName.orEmpty(), maxLines = 1)
                        }
                    }
                    Text(j.description, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    FlowRowInfo(
                        Icons.Outlined.LocationOn to "${j.location}, ${Labels.workplace(j.workplaceType).lowercase()}",
                        Icons.Outlined.Work to Labels.employment(j.employmentType),
                        *(j.deadline?.let { arrayOf(Icons.Outlined.CalendarMonth to "Closes ${Dates.date(it)}") } ?: emptyArray()),
                    )
                    j.myApplication?.let { StatusChip(it.status) }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FlowRowInfo(vararg facts: Pair<androidx.compose.ui.graphics.vector.ImageVector, String>) {
    val t = Hf.tokens
    FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
        facts.forEach { (icon, text) -> InfoRow(icon, text) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JobDetailScreen(onBack: () -> Unit, onApplied: (String) -> Unit, vm: JobDetailViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val apply by vm.apply.collectAsStateWithLifecycle()
    var sheet by rememberSaveable { mutableStateOf(false) }
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val haptics = LocalHapticFeedback.current
    val job = (state as? Load.Ready)?.data
    HfScreen(
        "Vacancy", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        fab = {
            if (job != null && job.myApplication == null && job.isOpen) {
                ExtendedFloatingActionButton(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary, onClick = { vm.prepareApply(); sheet = true }, icon = { Icon(Icons.AutoMirrored.Outlined.Send, contentDescription = null) }, text = { Text("Apply now") })
            }
        },
    ) {
        loadContent(state, vm::refresh) { j ->
            item {
                Column(Modifier.fillMaxWidth().padding(vertical = t.spaceXs), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                    Avatar(j.organizationName.orEmpty().ifBlank { j.title }, size = t.avatarLg)
                    Text(j.title, style = MaterialTheme.typography.headlineSmall, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    MetaText(j.organizationName.orEmpty())
                }
            }
            item {
                StockCard {
                    InfoRow(Icons.Outlined.LocationOn, "${j.location}, ${Labels.workplace(j.workplaceType).lowercase()}")
                    InfoRow(Icons.Outlined.Work, Labels.employment(j.employmentType))
                    InfoRow(Icons.Outlined.CalendarMonth, if (j.deadline != null) "Closes ${Dates.date(j.deadline)}" else "Open until filled")
                }
            }
            item {
                when {
                    j.myApplication != null -> StockCard(container = s.secondaryContainer) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            Text("You applied", style = MaterialTheme.typography.titleMedium, color = s.onSecondaryContainer, modifier = Modifier.weight(1f))
                            StatusChip(j.myApplication.status)
                        }
                    }
                    !j.isOpen -> MetaText("This vacancy is not accepting applications.")
                    else -> Unit
                }
            }
            item { SectionTitle("About the role") }
            item { Text(j.description, style = MaterialTheme.typography.bodyLarge) }
            if (j.requirements.isNotEmpty()) {
                item { SectionTitle("What you need") }
                items(j.requirements) { r ->
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        Icon(Icons.Outlined.Check, contentDescription = null, tint = s.primary, modifier = Modifier.size(t.iconSm).padding(top = 2.dp))
                        Text(r, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }
            item { SectionTitle("Skills") }
            item { SkillChips(j.requiredSkills) }
            if (j.niceToHaveSkills.isNotEmpty()) {
                item { MetaText("Nice to have") }
                item { SkillChips(j.niceToHaveSkills) }
            }
            item {
                StockCard {
                    KeyValue("Experience", "${j.experienceRequirements.minYears.toInt()}+ years")
                    KeyValue("Education", Labels.education(j.educationRequirements.minLevel))
                }
            }
        }
    }
    if (sheet && job != null) {
        var resumeId by rememberSaveable { mutableStateOf<String?>(null) }
        var cover by rememberSaveable { mutableStateOf("") }
        LaunchedEffect(apply.resumes) { if (resumeId == null) resumeId = apply.resumes.firstOrNull { it.isDefault }?.id }
        ModalBottomSheet(onDismissRequest = { sheet = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            Column(Modifier.padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                Text("Apply for ${job.title}", style = MaterialTheme.typography.headlineSmall)
                MetaText("Review what you are sending. The team sees your profile as it is now.")
                apply.profile?.let { p ->
                    StockCard {
                        Text(p.headline ?: "No headline yet", style = MaterialTheme.typography.titleSmall)
                        SkillChips(p.skills, matched = job.requiredSkills)
                        MetaText("${p.experience.size} roles, ${p.education.size} education entries. Profile ${p.completeness.percent}% complete.")
                    }
                }
                Text("Resume", style = MaterialTheme.typography.titleMedium)
                if (apply.resumes.isEmpty()) MetaText("No resume uploaded. You can still apply, or add one in Profile first.")
                apply.resumes.forEach { r ->
                    Row(
                        Modifier.fillMaxWidth().selectable(selected = resumeId == r.id, onClick = { resumeId = r.id }, role = Role.RadioButton),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm),
                    ) {
                        RadioButton(selected = resumeId == r.id, onClick = null)
                        Icon(Icons.Outlined.Description, contentDescription = null, tint = s.onSurfaceVariant)
                        Column(Modifier.weight(1f)) { Text(r.originalFilename, style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis); MetaText(formatBytes(r.fileSize)) }
                    }
                }
                HfTextField(cover, { cover = it }, "Cover letter (optional)", singleLine = false, minLines = 4, help = "Why this role, and anything your profile does not show.")
                apply.error?.let { ErrorState(it, onRetry = null) }
                HfButton("Submit application", { vm.submit(resumeId, cover) { haptics.performHapticFeedback(HapticFeedbackType.LongPress); sheet = false; onApplied(it) } }, Modifier.fillMaxWidth(), loading = apply.busy, icon = Icons.AutoMirrored.Outlined.Send)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CandidateApplicationsScreen(bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: CandidateApplicationsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val closed by vm.closed.collectAsStateWithLifecycle()
    HfScreen("Applications", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                SegmentedButton(selected = !closed, onClick = { vm.showClosed(false) }, shape = SegmentedButtonDefaults.itemShape(0, 2)) { Text("In progress") }
                SegmentedButton(selected = closed, onClick = { vm.showClosed(true) }, shape = SegmentedButtonDefaults.itemShape(1, 2)) { Text("Closed") }
            }
        }
        loadContent(state, vm::refresh) { apps ->
            if (apps.isEmpty()) item { EmptyState(if (closed) "Nothing closed yet" else "No applications yet", "Applications you send here or on the web are listed together.", icon = Icons.Outlined.Description) }
            items(apps, key = { it.id }) { a ->
                ApplicationCard(
                    a.job.title, a.job.organizationName.orEmpty(), "${a.job.organizationName.orEmpty()}, applied ${Dates.date(a.appliedAt)}", a.status,
                    extra = a.nextInterview?.let { Dates.dateTime(it.scheduledAt).substringBeforeLast(' ') },
                ) { onOpen(a.id) }
            }
        }
    }
}

@Composable
fun ApplicationDetailScreen(onBack: () -> Unit, vm: ApplicationDetailViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val withdrawing by vm.withdrawing.collectAsStateWithLifecycle()
    val withdrawError by vm.withdrawError.collectAsStateWithLifecycle()
    var confirm by rememberSaveable { mutableStateOf(false) }
    val context = LocalContext.current
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    HfScreen("Application", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        loadContent(state, vm::refresh) { a ->
            item {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                    Avatar(a.job.organizationName.orEmpty().ifBlank { a.job.title }, size = 56.dp)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                        Text(a.job.title, style = MaterialTheme.typography.titleLarge)
                        MetaText("${a.job.organizationName.orEmpty()}, applied ${Dates.date(a.appliedAt)}")
                        StatusChip(a.status)
                    }
                }
            }
            item {
                StockCard {
                    Text("Progress", style = MaterialTheme.typography.titleMedium)
                    if (a.status == "REJECTED" || a.status == "WITHDRAWN") {
                        Text(if (a.status == "WITHDRAWN") "You withdrew this application." else "The team decided not to move forward. Thank you for applying.", style = MaterialTheme.typography.bodyMedium)
                    } else {
                        val reachedAt = a.statusHistory.associate { it.to to it.at }
                        val stages = Pipeline.stages.take(7)
                        stages.forEachIndexed { idx, st ->
                            val reached = st in reachedAt
                            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxHeight()) {
                                    StageNode(reached, current = a.status == st)
                                    if (idx < stages.lastIndex) Box(Modifier.width(2.dp).weight(1f).background(if (reached && stages[idx + 1] in reachedAt) s.primary else s.outlineVariant))
                                }
                                Column(Modifier.weight(1f).padding(bottom = t.spaceSm)) {
                                    Text(Pipeline.label(st), style = if (a.status == st) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyLarge, color = if (reached) s.onSurface else s.onSurfaceVariant)
                                    reachedAt[st]?.let { MetaText(Dates.date(it)) }
                                }
                            }
                        }
                    }
                }
            }
            item { SectionTitle("Interviews") }
            if (a.interviews.isEmpty()) item { MetaText("No interviews scheduled yet.") }
            items(a.interviews, key = { it.id }) { i ->
                InterviewCard(
                    "Round ${i.round}: ${i.title ?: Labels.interviewType(i.interviewType)}", i.scheduledAt,
                    "${Labels.interviewType(i.interviewType)}, ${i.duration} minutes, with ${i.interviewers.joinToString { it.name }}${i.location?.let { ". $it" } ?: ""}${if (i.status != "SCHEDULED") ". ${i.status.lowercase().replace('_', ' ')}" else ""}",
                    onClick = null,
                ) {
                    i.meetingUrl?.takeIf { i.status == "SCHEDULED" }?.let { url ->
                        FilledTonalButton(onClick = { openLink(context, url) }, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.Outlined.Videocam, contentDescription = null, modifier = Modifier.size(t.iconSm)); Spacer(Modifier.width(t.spaceXs)); Text("Join meeting")
                        }
                    }
                }
            }
            item { SectionTitle("Activity") }
            item {
                StockCard {
                    a.statusHistory.reversed().forEach { h -> InfoRow(Icons.Outlined.History, "${h.label ?: Pipeline.label(h.to)}, ${Dates.date(h.at)}") }
                }
            }
            if (a.canWithdraw) item { HfButton("Withdraw application", { confirm = true }, Modifier.fillMaxWidth(), kind = ButtonKind.Danger, icon = Icons.Outlined.Close) }
        }
    }
    if (confirm) {
        ReasonDialog(
            title = "Withdraw this application?",
            body = "The hiring team is told you withdrew and booked interviews are cancelled. This cannot be undone.",
            confirm = "Withdraw", destructive = true, reasonLabel = "Reason (optional, shared with the team)", busy = withdrawing, error = withdrawError,
            onConfirm = { vm.withdraw(it) { confirm = false } }, onDismiss = { confirm = false }, icon = Icons.Outlined.Close,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(bottomBar: @Composable () -> Unit, onSettings: () -> Unit, vm: ProfileViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val d by vm.draft.collectAsStateWithLifecycle()
    val ui by vm.ui.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    var newSkill by rememberSaveable { mutableStateOf("") }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> uri?.let { vm.upload(context.contentResolver, it) } }
    LaunchedEffect(ui.saved) { if (ui.saved) snackbar.showSnackbar("Profile saved. It is up to date on the web too.") }
    HfScreen(
        "Profile", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh, snackbar = snackbar,
        actions = {
            AccountButton()
            IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, contentDescription = "Settings") }
        },
        fab = {
            if (state is Load.Ready) ExtendedFloatingActionButton(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary, onClick = vm::save, icon = { if (ui.saving) androidx.compose.material3.CircularProgressIndicator(Modifier.size(t.iconSm), strokeWidth = 2.dp) else Icon(Icons.Outlined.Save, contentDescription = null) }, text = { Text("Save") })
        },
    ) {
        loadContent(state, vm::refresh) { _ ->
            item {
                Column(Modifier.fillMaxWidth().padding(vertical = t.spaceXs), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                    Avatar(d.name.ifBlank { "?" }, size = 88.dp)
                    Text(d.name.ifBlank { "Your name" }, style = MaterialTheme.typography.headlineSmall)
                    if (d.headline.isNotBlank()) MetaText(d.headline)
                }
            }
            ui.error?.let { item { ErrorState(it, onRetry = null) } }
            item {
                ProfileSection("Personal details", Icons.Outlined.Person) {
                    HfTextField(d.name, { v -> vm.edit { it.copy(name = v) } }, "Full name")
                    HfTextField(d.headline, { v -> vm.edit { it.copy(headline = v) } }, "Headline", help = "For example: Backend engineer, Node.js and MongoDB")
                    HfTextField(d.phone, { v -> vm.edit { it.copy(phone = v) } }, "Phone", keyboardType = androidx.compose.ui.text.input.KeyboardType.Phone)
                    HfTextField(d.location, { v -> vm.edit { it.copy(location = v) } }, "Location", leadingIcon = Icons.Outlined.LocationOn)
                    HfTextField(d.linkedinUrl, { v -> vm.edit { it.copy(linkedinUrl = v) } }, "LinkedIn", keyboardType = androidx.compose.ui.text.input.KeyboardType.Uri, help = "For example linkedin.com/in/your-name", error = webAddressError(d.linkedinUrl))
                    HfTextField(d.portfolioUrl, { v -> vm.edit { it.copy(portfolioUrl = v) } }, "Portfolio", keyboardType = androidx.compose.ui.text.input.KeyboardType.Uri, error = webAddressError(d.portfolioUrl))
                    HfTextField(d.summary, { v -> vm.edit { it.copy(summary = v) } }, "Summary", singleLine = false, minLines = 3)
                }
            }
            item {
                ProfileSection("Skills", Icons.Outlined.Psychology) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                        d.skills.forEach { sk ->
                            InputChip(
                                selected = false, onClick = { vm.edit { it.copy(skills = it.skills - sk) } }, label = { Text(sk) },
                                trailingIcon = { Icon(Icons.Outlined.Close, contentDescription = "Remove $sk", modifier = Modifier.size(18.dp)) },
                            )
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        HfTextField(newSkill, { newSkill = it }, "Add a skill", Modifier.weight(1f))
                        IconButton(onClick = { if (newSkill.isNotBlank()) { vm.edit { it.copy(skills = it.skills + newSkill.trim()) }; newSkill = "" } }) { Icon(Icons.Outlined.Add, contentDescription = "Add skill", tint = s.primary) }
                    }
                }
            }
            item {
                ProfileSection("Experience", Icons.Outlined.Work) {
                    d.experience.forEachIndexed { i, e ->
                        if (i > 0) HorizontalDivider(color = s.outlineVariant)
                        ExperienceEditor(e, onChange = { n -> vm.edit { it.copy(experience = it.experience.toMutableList().also { l -> l[i] = n }) } }, onRemove = { vm.edit { it.copy(experience = it.experience.filterIndexed { k, _ -> k != i }) } })
                    }
                    HfButton("Add role", { vm.edit { it.copy(experience = it.experience + ExperienceDto()) } }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.Add)
                }
            }
            item {
                ProfileSection("Education", Icons.Outlined.School) {
                    d.education.forEachIndexed { i, e ->
                        if (i > 0) HorizontalDivider(color = s.outlineVariant)
                        EducationEditor(e, onChange = { n -> vm.edit { it.copy(education = it.education.toMutableList().also { l -> l[i] = n }) } }, onRemove = { vm.edit { it.copy(education = it.education.filterIndexed { k, _ -> k != i }) } })
                    }
                    HfButton("Add education", { vm.edit { it.copy(education = it.education + EducationDto()) } }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.Add)
                }
            }
            item {
                ProfileSection("Resumes", Icons.Outlined.Description) {
                    MetaText("PDF or DOCX, up to 5 MB. Stored privately; employers you apply to open them through expiring links.")
                    ui.resumes.forEach { r ->
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            Icon(Icons.Outlined.Description, contentDescription = null, tint = s.primary)
                            Column(Modifier.weight(1f)) {
                                Text(r.originalFilename, style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                MetaText("${formatBytes(r.fileSize)}${if (r.isDefault) ", default" else ""}${if (r.parseStatus == "FAILED") ", text not readable" else ""}")
                            }
                            TextButton(onClick = { vm.openResume(r.id) { url -> if (!openLink(context, url)) scope.launch { snackbar.showSnackbar(NO_APP_FOR_LINK) } } }, enabled = ui.openingResume == null) { Text(if (ui.openingResume == r.id) "Opening…" else "Open") }
                            if (!r.isDefault) TextButton(onClick = { vm.makeDefault(r.id) }) { Text("Make default") }
                            IconButton(onClick = { vm.deleteResume(r.id) }) { Icon(Icons.Outlined.DeleteOutline, contentDescription = "Delete ${r.originalFilename}", tint = s.error) }
                        }
                    }
                    HfButton("Upload resume", { picker.launch(arrayOf("application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")) }, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, loading = ui.uploading, icon = Icons.Outlined.CloudUpload)
                    ui.uploadError?.let { Text(it, color = s.error, style = MaterialTheme.typography.bodySmall) }
                    ui.lastParsed?.let { r ->
                        StockCard(container = s.secondaryContainer) {
                            Text("We found ${r.parsedData.skills.size} skills in ${r.originalFilename}", style = MaterialTheme.typography.titleSmall, color = s.onSecondaryContainer)
                            if (r.parsedData.skills.isNotEmpty()) SkillChips(r.parsedData.skills)
                            r.parsedData.warnings.forEach { MetaText(it) }
                            Row(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                                if (r.parsedData.skills.isNotEmpty()) HfButton("Add these skills", vm::addParsedSkills, small = true, icon = Icons.Outlined.Add)
                                HfButton("Dismiss", vm::dismissParsed, small = true, kind = ButtonKind.Quiet)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ProfileSection(title: String, icon: androidx.compose.ui.graphics.vector.ImageVector, content: @Composable () -> Unit) {
    val t = Hf.tokens
    StockCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm), modifier = Modifier.padding(bottom = t.space2xs)) {
            Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            Text(title, style = MaterialTheme.typography.titleMedium)
        }
        Column(verticalArrangement = Arrangement.spacedBy(t.spaceSm)) { content() }
    }
}

@Composable
private fun ExperienceEditor(e: ExperienceDto, onChange: (ExperienceDto) -> Unit, onRemove: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(vertical = Hf.tokens.space2xs), verticalArrangement = Arrangement.spacedBy(Hf.tokens.spaceXs)) {
        HfTextField(e.title, { onChange(e.copy(title = it)) }, "Job title")
        HfTextField(e.company, { onChange(e.copy(company = it)) }, "Organization", leadingIcon = Icons.Outlined.Apartment)
        HfTextField(e.startDate?.take(7).orEmpty(), { onChange(e.copy(startDate = monthToIso(it))) }, "Start (YYYY-MM)", help = "For example 2021-03")
        if (!e.current) HfTextField(e.endDate?.take(7).orEmpty(), { onChange(e.copy(endDate = monthToIso(it))) }, "End (YYYY-MM)")
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.selectable(selected = e.current, onClick = { onChange(e.copy(current = !e.current, endDate = null)) }, role = Role.Checkbox)) {
            androidx.compose.material3.Checkbox(checked = e.current, onCheckedChange = null)
            Text("I work here now", style = MaterialTheme.typography.bodyLarge)
        }
        HfButton("Remove role", onRemove, small = true, kind = ButtonKind.Quiet, icon = Icons.Outlined.DeleteOutline)
    }
}

@Composable
private fun EducationEditor(e: EducationDto, onChange: (EducationDto) -> Unit, onRemove: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(vertical = Hf.tokens.space2xs), verticalArrangement = Arrangement.spacedBy(Hf.tokens.spaceXs)) {
        HfTextField(e.institution, { onChange(e.copy(institution = it)) }, "Institution", leadingIcon = Icons.Outlined.School)
        HfTextField(e.degree.orEmpty(), { onChange(e.copy(degree = it)) }, "Degree")
        DropdownField("Level", e.level, listOf("HIGH_SCHOOL", "DIPLOMA", "BACHELOR", "MASTER", "DOCTORATE").map { it to Labels.education(it) }, { onChange(e.copy(level = it)) })
        HfTextField(e.endYear?.toString().orEmpty(), { onChange(e.copy(endYear = it.toIntOrNull())) }, "Graduation year", keyboardType = androidx.compose.ui.text.input.KeyboardType.Number)
        HfButton("Remove", onRemove, small = true, kind = ButtonKind.Quiet, icon = Icons.Outlined.DeleteOutline)
    }
}

/** "2021-03" becomes an ISO instant at the start of that month; anything else is left unset. */
fun monthToIso(v: String): String? = Regex("^(\\d{4})-(\\d{2})$").find(v.trim())?.let { "${it.groupValues[1]}-${it.groupValues[2]}-01T00:00:00.000Z" }
