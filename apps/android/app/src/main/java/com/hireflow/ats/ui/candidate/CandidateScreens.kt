package com.hireflow.ats.ui.candidate

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.selection.selectable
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
import com.hireflow.ats.ui.theme.Hf
import com.hireflow.ats.updater.formatBytes
import kotlinx.coroutines.flow.StateFlow

@Composable
fun CandidateHomeScreen(
    me: MeDto, bottomBar: @Composable () -> Unit, syncState: StateFlow<SyncState>,
    onOpenApplication: (String) -> Unit, onBrowse: () -> Unit, onProfile: () -> Unit, onNotifications: () -> Unit, onSettings: () -> Unit,
    vm: CandidateHomeViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val t = Hf.tokens
    HfScreen(
        title = "Home", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        actions = {
            SyncBadge(syncState)
            IconButton(onClick = onNotifications) { Icon(Icons.Outlined.Notifications, contentDescription = "Notifications") }
            IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, contentDescription = "Settings") }
        },
    ) {
        item { Text("Welcome back, ${me.name.substringBefore(' ')}", style = MaterialTheme.typography.headlineLarge) }
        item { MetaText("Your applications and interviews, the same as on the web.") }
        loadContent(state, vm::refresh) { home ->
            item {
                StockCard(onClick = onProfile) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Profile", style = MaterialTheme.typography.titleMedium)
                        Figure("${home.profile.completeness.percent}%")
                    }
                    LinearProgressIndicator(progress = { home.profile.completeness.percent / 100f }, modifier = Modifier.fillMaxWidth(), color = Hf.colors.ink2, trackColor = Hf.colors.paper3)
                    home.profile.completeness.checks.filter { !it.done }.take(3).forEach { MetaText(it.label) }
                }
            }
            item { SectionTitle("Active applications", Modifier.padding(top = t.spaceSm)) }
            if (home.active.isEmpty()) item { EmptyState("No active applications", "Find a vacancy that fits and apply with your saved profile.", action = { HfButton("Browse vacancies", onBrowse) }) }
            items(home.active, key = { it.id }) { a ->
                StockCard(onClick = { onOpenApplication(a.id) }) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(a.job.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        StatusChip(a.status)
                    }
                    MetaText("${a.job.organizationName.orEmpty()}, updated ${Dates.relative(a.updatedAt)}")
                }
            }
            item { SectionTitle("Upcoming interviews", Modifier.padding(top = t.spaceSm)) }
            if (home.interviews.isEmpty()) item { MetaText("None booked yet. When a team schedules one, it appears here with the time and format.") }
            items(home.interviews, key = { it.id }) { i ->
                StockCard(onClick = { onOpenApplication(i.applicationId) }) {
                    Text("${i.job.title}, round ${i.round}", style = MaterialTheme.typography.titleMedium)
                    Text(Dates.dateTime(i.scheduledAt), style = MaterialTheme.typography.bodyMedium)
                    MetaText("${Labels.interviewType(i.interviewType)}, ${i.duration} minutes")
                }
            }
            if (home.notifications.isNotEmpty()) {
                item { SectionTitle("Latest notifications", Modifier.padding(top = t.spaceSm)) }
                items(home.notifications, key = { it.id }) { n ->
                    Column(Modifier.fillMaxWidth().padding(vertical = t.space2xs)) {
                        Text(n.title, style = if (n.isRead) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.titleSmall)
                        MetaText(Dates.relative(n.createdAt))
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun JobsScreen(bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: JobsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val query by vm.query.collectAsStateWithLifecycle()
    val employment by vm.employment.collectAsStateWithLifecycle()
    val t = Hf.tokens
    HfScreen("Vacancies", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item {
            HfTextField(query, vm::setQuery, "Search by title or skill", help = "Search runs when you press Search.")
            HfButton("Search", vm::refresh, small = true, kind = ButtonKind.Secondary)
        }
        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                listOf(null to "Any type", "FULL_TIME" to "Full time", "CONTRACT" to "Contract", "PART_TIME" to "Part time", "INTERNSHIP" to "Internship").forEach { (v, l) ->
                    FilterChip(selected = employment == v, onClick = { vm.setEmployment(v) }, label = { Text(l) }, colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Hf.colors.paper3))
                }
            }
        }
        loadContent(state, vm::refresh) { jobs ->
            if (jobs.isEmpty()) item { EmptyState("No vacancies match", "Try a different keyword or type. New vacancies appear here as soon as they are published.") }
            items(jobs, key = { it.id }) { j ->
                StockCard(onClick = { onOpen(j.id) }) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column(Modifier.weight(1f)) {
                            Text(j.title, style = MaterialTheme.typography.titleMedium)
                            MetaText(j.organizationName.orEmpty())
                        }
                        j.myApplication?.let { StatusChip(it.status) }
                    }
                    Text(j.description.take(140).let { if (j.description.length > 140) it.substringBeforeLast(' ') + "…" else it }, style = MaterialTheme.typography.bodyMedium, color = Hf.colors.ink2)
                    MetaText("${j.location}, ${Labels.workplace(j.workplaceType).lowercase()}, ${Labels.employment(j.employmentType).lowercase()}${j.deadline?.let { ", closes ${Dates.date(it)}" } ?: ""}")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JobDetailScreen(onBack: () -> Unit, onApplied: (String) -> Unit, vm: JobDetailViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val apply by vm.apply.collectAsStateWithLifecycle()
    var sheet by rememberSaveable { mutableStateOf(false) }
    val t = Hf.tokens
    val job = (state as? Load.Ready)?.data
    HfScreen(job?.title ?: "Vacancy", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        loadContent(state, vm::refresh) { j ->
            item {
                Text(j.title, style = MaterialTheme.typography.headlineLarge)
                MetaText("${j.organizationName.orEmpty()}. ${j.location}, ${Labels.workplace(j.workplaceType).lowercase()}, ${Labels.employment(j.employmentType).lowercase()}.")
            }
            item {
                when {
                    j.myApplication != null -> StockCard { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) { Text("You applied. Stage:"); StatusChip(j.myApplication.status) } }
                    j.isOpen -> HfButton("Apply now", { vm.prepareApply(); sheet = true }, Modifier.fillMaxWidth())
                    else -> MetaText("This vacancy is not accepting applications.")
                }
            }
            item { SectionTitle("About the role") }
            item { Text(j.description, style = MaterialTheme.typography.bodyLarge) }
            if (j.requirements.isNotEmpty()) {
                item { SectionTitle("What you need") }
                items(j.requirements) { Text("• $it", style = MaterialTheme.typography.bodyMedium) }
            }
            item {
                StockCard {
                    Text("Requirements", style = MaterialTheme.typography.titleMedium)
                    MetaText("Skills")
                    SkillChips(j.requiredSkills)
                    if (j.niceToHaveSkills.isNotEmpty()) { MetaText("Nice to have"); SkillChips(j.niceToHaveSkills) }
                    KeyValue("Experience", "${j.experienceRequirements.minYears.toInt()}+ years")
                    KeyValue("Education", Labels.education(j.educationRequirements.minLevel))
                    KeyValue("Closes", Dates.date(j.deadline))
                }
            }
        }
    }
    if (sheet && job != null) {
        var resumeId by rememberSaveable { mutableStateOf<String?>(null) }
        var cover by rememberSaveable { mutableStateOf("") }
        LaunchedEffect(apply.resumes) { if (resumeId == null) resumeId = apply.resumes.firstOrNull { it.isDefault }?.id }
        ModalBottomSheet(onDismissRequest = { sheet = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Hf.colors.cotton) {
            Column(Modifier.padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                Text("Apply for ${job.title}", style = MaterialTheme.typography.headlineSmall)
                MetaText("Review what you are sending. The team sees your profile as it is now.")
                apply.profile?.let { p ->
                    Text(p.headline ?: "No headline yet", style = MaterialTheme.typography.titleSmall)
                    SkillChips(p.skills, matched = job.requiredSkills)
                    MetaText("${p.experience.size} roles, ${p.education.size} education entries. Profile ${p.completeness.percent}% complete.")
                }
                Text("Resume", style = MaterialTheme.typography.titleSmall)
                if (apply.resumes.isEmpty()) MetaText("No resume uploaded. You can still apply, or add one in Profile first.")
                apply.resumes.forEach { r ->
                    Row(
                        Modifier.fillMaxWidth().selectable(selected = resumeId == r.id, onClick = { resumeId = r.id }, role = Role.RadioButton),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(selected = resumeId == r.id, onClick = null)
                        Column { Text(r.originalFilename, style = MaterialTheme.typography.bodyMedium); MetaText(formatBytes(r.fileSize)) }
                    }
                }
                HfTextField(cover, { cover = it }, "Cover letter (optional)", singleLine = false, minLines = 4, help = "Why this role, and anything your profile does not show.")
                apply.error?.let { ErrorState(it, onRetry = null) }
                HfButton("Submit application", { vm.submit(resumeId, cover) { sheet = false; onApplied(it) } }, Modifier.fillMaxWidth(), loading = apply.busy)
            }
        }
    }
}

@Composable
fun CandidateApplicationsScreen(bottomBar: @Composable () -> Unit, onOpen: (String) -> Unit, vm: CandidateApplicationsViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val closed by vm.closed.collectAsStateWithLifecycle()
    HfScreen("My applications", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        item {
            TabRow(selectedTabIndex = if (closed) 1 else 0, containerColor = Hf.colors.paper, contentColor = Hf.colors.ink) {
                Tab(selected = !closed, onClick = { vm.showClosed(false) }, text = { Text("In progress") })
                Tab(selected = closed, onClick = { vm.showClosed(true) }, text = { Text("Closed") })
            }
        }
        loadContent(state, vm::refresh) { apps ->
            if (apps.isEmpty()) item { EmptyState(if (closed) "Nothing closed yet" else "No applications yet", "Applications you send here or on the web are listed together.") }
            items(apps, key = { it.id }) { a ->
                StockCard(onClick = { onOpen(a.id) }) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(a.job.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        StatusChip(a.status)
                    }
                    MetaText("${a.job.organizationName.orEmpty()}, applied ${Dates.date(a.appliedAt)}")
                    a.nextInterview?.let { Text("Interview ${Dates.dateTime(it.scheduledAt)}", style = MaterialTheme.typography.bodySmall) }
                }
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
    HfScreen((state as? Load.Ready)?.data?.job?.title ?: "Application", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh) {
        loadContent(state, vm::refresh) { a ->
            item {
                Text(a.job.title, style = MaterialTheme.typography.headlineMedium)
                MetaText("${a.job.organizationName.orEmpty()}, applied ${Dates.date(a.appliedAt)}")
            }
            item {
                StockCard {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Progress", style = MaterialTheme.typography.titleMedium)
                        StatusChip(a.status)
                    }
                    if (a.status == "REJECTED" || a.status == "WITHDRAWN") {
                        Text(if (a.status == "WITHDRAWN") "You withdrew this application." else "The team decided not to move forward. Thank you for applying.", style = MaterialTheme.typography.bodyMedium)
                    } else {
                        val reached = a.statusHistory.map { it.to }.toSet()
                        Pipeline.stages.take(7).forEach { s ->
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                                Icon(if (s in reached) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked, contentDescription = if (s in reached) "Reached" else "Not yet", tint = if (s in reached) Hf.colors.ink else Hf.colors.rule, modifier = Modifier.size(t.icon))
                                Text(Pipeline.label(s), style = if (a.status == s) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium, color = if (s in reached) Hf.colors.ink else Hf.colors.muted)
                            }
                        }
                    }
                }
            }
            item { SectionTitle("Interviews") }
            if (a.interviews.isEmpty()) item { MetaText("No interviews scheduled yet.") }
            items(a.interviews, key = { it.id }) { i ->
                StockCard {
                    Text("Round ${i.round}: ${i.title ?: Labels.interviewType(i.interviewType)}", style = MaterialTheme.typography.titleMedium)
                    Text(Dates.dateTime(i.scheduledAt), style = MaterialTheme.typography.bodyMedium)
                    MetaText("${Labels.interviewType(i.interviewType)}, ${i.duration} minutes, with ${i.interviewers.joinToString { it.name }}")
                    i.location?.let { MetaText(it) }
                    if (i.status != "SCHEDULED") MetaText(i.status.lowercase().replace('_', ' '))
                    i.meetingUrl?.takeIf { i.status == "SCHEDULED" }?.let { url ->
                        TextButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }) { Text("Join meeting") }
                    }
                }
            }
            item { SectionTitle("History") }
            items(a.statusHistory.reversed()) { h ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(h.label ?: Pipeline.label(h.to), style = MaterialTheme.typography.bodyMedium)
                    MetaText(Dates.date(h.at))
                }
            }
            if (a.canWithdraw) item { HfButton("Withdraw application", { confirm = true }, Modifier.fillMaxWidth(), kind = ButtonKind.Danger) }
        }
    }
    if (confirm) {
        ReasonDialog(
            title = "Withdraw this application?",
            body = "The hiring team is told you withdrew and booked interviews are cancelled. This cannot be undone.",
            confirm = "Withdraw", destructive = true, reasonLabel = "Reason (optional, shared with the team)", busy = withdrawing, error = withdrawError,
            onConfirm = { vm.withdraw(it) { confirm = false } }, onDismiss = { confirm = false },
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
    var newSkill by rememberSaveable { mutableStateOf("") }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> uri?.let { vm.upload(context.contentResolver, it) } }
    HfScreen(
        "Profile", bottomBar = bottomBar, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh,
        actions = { IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, contentDescription = "Settings") } },
    ) {
        loadContent(state, vm::refresh) { _ ->
            item {
                StockCard {
                    Text("Personal details", style = MaterialTheme.typography.titleMedium)
                    HfTextField(d.name, { v -> vm.edit { it.copy(name = v) } }, "Full name")
                    HfTextField(d.headline, { v -> vm.edit { it.copy(headline = v) } }, "Headline", help = "For example: Backend engineer, Node.js and MongoDB")
                    HfTextField(d.phone, { v -> vm.edit { it.copy(phone = v) } }, "Phone", keyboardType = androidx.compose.ui.text.input.KeyboardType.Phone)
                    HfTextField(d.location, { v -> vm.edit { it.copy(location = v) } }, "Location")
                    HfTextField(d.summary, { v -> vm.edit { it.copy(summary = v) } }, "Summary", singleLine = false, minLines = 3)
                }
            }
            item {
                StockCard {
                    Text("Skills", style = MaterialTheme.typography.titleMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                        d.skills.forEach { s ->
                            FilterChip(selected = true, onClick = { vm.edit { it.copy(skills = it.skills - s) } }, label = { Text(s) }, trailingIcon = { Text("×") }, colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Hf.colors.paper3))
                        }
                    }
                    HfTextField(newSkill, { newSkill = it }, "Add a skill")
                    HfButton("Add skill", { if (newSkill.isNotBlank()) { vm.edit { it.copy(skills = it.skills + newSkill.trim()) }; newSkill = "" } }, small = true, kind = ButtonKind.Secondary)
                }
            }
            item {
                StockCard {
                    Text("Experience", style = MaterialTheme.typography.titleMedium)
                    d.experience.forEachIndexed { i, e ->
                        ExperienceEditor(e, onChange = { n -> vm.edit { it.copy(experience = it.experience.toMutableList().also { l -> l[i] = n }) } }, onRemove = { vm.edit { it.copy(experience = it.experience.filterIndexed { k, _ -> k != i }) } })
                    }
                    HfButton("Add role", { vm.edit { it.copy(experience = it.experience + ExperienceDto()) } }, small = true, kind = ButtonKind.Secondary)
                }
            }
            item {
                StockCard {
                    Text("Education", style = MaterialTheme.typography.titleMedium)
                    d.education.forEachIndexed { i, e ->
                        EducationEditor(e, onChange = { n -> vm.edit { it.copy(education = it.education.toMutableList().also { l -> l[i] = n }) } }, onRemove = { vm.edit { it.copy(education = it.education.filterIndexed { k, _ -> k != i }) } })
                    }
                    HfButton("Add education", { vm.edit { it.copy(education = it.education + EducationDto()) } }, small = true, kind = ButtonKind.Secondary)
                }
            }
            item {
                ui.error?.let { ErrorState(it, onRetry = null) }
                if (ui.saved) Text("Saved. Your profile is up to date on the web too.", color = Hf.colors.success, style = MaterialTheme.typography.bodyMedium)
                HfButton("Save profile", vm::save, Modifier.fillMaxWidth(), loading = ui.saving)
            }
            item {
                StockCard {
                    Text("Resumes", style = MaterialTheme.typography.titleMedium)
                    MetaText("PDF or DOCX, up to 5 MB. Stored privately; employers you apply to open them through expiring links.")
                    HfButton("Upload resume", { picker.launch(arrayOf("application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")) }, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, loading = ui.uploading)
                    ui.uploadError?.let { Text(it, color = Hf.colors.error, style = MaterialTheme.typography.bodySmall) }
                    ui.lastParsed?.let { r ->
                        Text("We found ${r.parsedData.skills.size} skills in ${r.originalFilename}.", style = MaterialTheme.typography.bodyMedium)
                        if (r.parsedData.skills.isNotEmpty()) SkillChips(r.parsedData.skills)
                        r.parsedData.warnings.forEach { MetaText(it) }
                        Row(horizontalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                            if (r.parsedData.skills.isNotEmpty()) HfButton("Add these skills", vm::addParsedSkills, small = true)
                            HfButton("Dismiss", vm::dismissParsed, small = true, kind = ButtonKind.Quiet)
                        }
                    }
                    ui.resumes.forEach { r ->
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(r.originalFilename, style = MaterialTheme.typography.bodyMedium)
                                MetaText("${formatBytes(r.fileSize)}${if (r.isDefault) ", default" else ""}${if (r.parseStatus == "FAILED") ", text not readable" else ""}")
                            }
                            if (!r.isDefault) TextButton(onClick = { vm.makeDefault(r.id) }) { Text("Default") }
                            TextButton(onClick = { vm.deleteResume(r.id) }) { Text("Delete", color = Hf.colors.error) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ExperienceEditor(e: ExperienceDto, onChange: (ExperienceDto) -> Unit, onRemove: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(bottom = Hf.tokens.spaceSm)) {
        HfTextField(e.title, { onChange(e.copy(title = it)) }, "Job title")
        HfTextField(e.company, { onChange(e.copy(company = it)) }, "Organization")
        HfTextField(e.startDate?.take(7).orEmpty(), { onChange(e.copy(startDate = monthToIso(it))) }, "Start (YYYY-MM)", help = "For example 2021-03")
        if (!e.current) HfTextField(e.endDate?.take(7).orEmpty(), { onChange(e.copy(endDate = monthToIso(it))) }, "End (YYYY-MM)")
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.selectable(selected = e.current, onClick = { onChange(e.copy(current = !e.current, endDate = null)) }, role = Role.Checkbox)) {
            androidx.compose.material3.Checkbox(checked = e.current, onCheckedChange = null)
            Text("I work here now", style = MaterialTheme.typography.bodyMedium)
        }
        HfButton("Remove role", onRemove, small = true, kind = ButtonKind.Quiet)
    }
}

@Composable
private fun EducationEditor(e: EducationDto, onChange: (EducationDto) -> Unit, onRemove: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(bottom = Hf.tokens.spaceSm)) {
        HfTextField(e.institution, { onChange(e.copy(institution = it)) }, "Institution")
        HfTextField(e.degree.orEmpty(), { onChange(e.copy(degree = it)) }, "Degree")
        DropdownField("Level", e.level, listOf("HIGH_SCHOOL", "DIPLOMA", "BACHELOR", "MASTER", "DOCTORATE").map { it to Labels.education(it) }, { onChange(e.copy(level = it)) })
        HfTextField(e.endYear?.toString().orEmpty(), { onChange(e.copy(endYear = it.toIntOrNull())) }, "Graduation year", keyboardType = androidx.compose.ui.text.input.KeyboardType.Number)
        HfButton("Remove", onRemove, small = true, kind = ButtonKind.Quiet)
    }
}

/** "2021-03" becomes an ISO instant at the start of that month; anything else is left unset. */
fun monthToIso(v: String): String? = Regex("^(\\d{4})-(\\d{2})$").find(v.trim())?.let { "${it.groupValues[1]}-${it.groupValues[2]}-01T00:00:00.000Z" }
