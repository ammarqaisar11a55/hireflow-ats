package com.hireflow.ats.ui.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Archive
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Pending
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Publish
import androidx.compose.material.icons.outlined.Replay
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Unpublished
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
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
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hireflow.ats.data.remote.JobDto
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.domain.Pipeline
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.DropdownField
import com.hireflow.ats.ui.components.ErrorState
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.InfoRow
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.ReasonDialog
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.SkillChips
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.WebChip
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.theme.Hf
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

internal fun statusLabel(status: String) = status.lowercase().replaceFirstChar { it.uppercase() }

private fun plural(n: Int, one: String, many: String = one + "s") = "$n ${if (n == 1) one else many}"

/** A vacancy: its details, and for HR admins and recruiters the actions the website offers. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun VacancyDetailScreen(
    me: MeDto,
    onBack: () -> Unit,
    onEdit: (String) -> Unit,
    onOpenApplication: (String) -> Unit,
    vm: VacancyDetailViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val action by vm.action.collectAsStateWithLifecycle()
    val applicants by vm.applicants.collectAsStateWithLifecycle()
    val transient by vm.transientError.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var confirm by remember { mutableStateOf<String?>(null) } // "archive" or "delete"
    LaunchedEffect(action.message) { action.message?.let { vm.consumeMessage(); snackbar.showSnackbar(it) } }
    LaunchedEffect(transient) { transient?.let { vm.clearError(); snackbar.showSnackbar(it) } }
    val job = (state as? Load.Ready)?.data
    val manage = canManageVacancies(me.role)
    // Back from the edit form: show the saved version.
    LaunchedEffect(Unit) { if (state is Load.Ready) vm.refresh() }
    val t = Hf.tokens
    HfScreen(job?.title ?: "Vacancy", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh, snackbar = snackbar) {
        loadContent(state, vm::refresh) { j ->
            item {
                StockCard {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        Column(Modifier.weight(1f)) {
                            Text(j.title, style = MaterialTheme.typography.titleLarge)
                            if (!j.department.isNullOrBlank()) MetaText(j.department)
                        }
                        WebChip(statusLabel(j.status), strong = j.status == "PUBLISHED", quiet = j.status == "ARCHIVED")
                    }
                    InfoRow(Icons.Outlined.Place, "${j.location}, ${Labels.workplace(j.workplaceType).lowercase()}")
                    InfoRow(Icons.Outlined.Work, "${Labels.employment(j.employmentType)}, ${plural(j.openings, "opening")}")
                    InfoRow(Icons.Outlined.Event, if (j.deadline != null) "Applications close ${Dates.date(j.deadline)}" else "No application deadline")
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(t.spaceLg), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                        InfoRow(Icons.Outlined.People, plural(j.applicationCount ?: 0, "application"))
                        InfoRow(Icons.Outlined.Pending, "${j.activeApplicationCount ?: 0} in progress")
                    }
                    MetaText(statusHelp(j.status))
                }
            }
            action.error?.let { item { ErrorState(it, onRetry = null) } }
            if (manage) item { VacancyActions(j, action.busy, onEdit = { onEdit(j.id) }, onTransition = { key, done -> vm.clearActionError(); vm.setStatus(key, done) }, onConfirm = { confirm = it }) }
            if (j.pipeline.values.sum() > 0) {
                item { SectionTitle("Pipeline") }
                item { PipelineBars(Pipeline.stages.filter { it != "WITHDRAWN" }.map { Triple(it, Pipeline.label(it), j.pipeline[it] ?: 0) }) }
            }
            item { SectionTitle("Applicants by match") }
            item { MetaText("The score assists review; people decide.") }
            when (val list = applicants) {
                Load.Loading -> item { MetaText("Loading applicants…") }
                is Load.Failed -> item { ErrorState(list.error.message, onRetry = { vm.loadApplicants() }, offline = list.error.offline) }
                is Load.Ready -> {
                    if (list.data.isEmpty()) item { MetaText(if (j.status == "PUBLISHED") "No applications yet. They appear here as candidates apply." else "No applications yet. Publish the vacancy so candidates can apply.") }
                    items(list.data, key = { "applicant-${it.id}" }) { a -> ApplicationRow(a.candidate?.displayName ?: "Candidate", a.job.title, a.status, a.matchScore, a.updatedAt, a.blind) { onOpenApplication(a.id) } }
                }
            }
            item { SectionTitle("Description") }
            item { StockCard { Text(j.description, style = MaterialTheme.typography.bodyMedium) } }
            if (j.requirements.isNotEmpty()) {
                item { SectionTitle("Requirements") }
                item { StockCard { j.requirements.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium) } } }
            }
            item { SectionTitle("Screening criteria") }
            item {
                StockCard {
                    if (j.requiredSkills.isNotEmpty()) { Text("Required skills", style = MaterialTheme.typography.titleSmall); SkillChips(j.requiredSkills) }
                    if (j.niceToHaveSkills.isNotEmpty()) { Text("Nice to have", style = MaterialTheme.typography.titleSmall); SkillChips(j.niceToHaveSkills) }
                    val years = j.experienceRequirements.minYears
                    InfoRow(Icons.Outlined.Work, if (years > 0) "At least ${if (years % 1.0 == 0.0) years.toInt() else years} years of experience" else "No minimum experience")
                    j.experienceRequirements.description?.takeIf { it.isNotBlank() }?.let { MetaText(it) }
                    InfoRow(Icons.Outlined.School, "Education: ${Labels.education(j.educationRequirements.minLevel)}" + j.educationRequirements.fieldsOfStudy.takeIf { it.isNotEmpty() }?.let { ", ${it.joinToString()}" }.orEmpty())
                }
            }
            item { SectionTitle("Hiring team") }
            item {
                StockCard {
                    InfoRow(Icons.Outlined.Groups, if (j.assignedHiringManagers.isEmpty()) "No hiring manager assigned" else j.assignedHiringManagers.joinToString { it.name ?: "Hiring manager" })
                    InfoRow(Icons.Outlined.Replay, if (j.allowReapplication) "Candidates who withdrew may apply again" else "Candidates who withdrew cannot apply again")
                }
            }
        }
    }
    when (confirm) {
        "archive" -> ReasonDialog(
            title = "Archive this vacancy?",
            body = "It closes to candidates and can no longer be edited. Applications and decisions stay in the records.",
            confirm = "Archive", destructive = true, reasonLabel = null, busy = action.busy == "archive", error = null,
            onConfirm = { vm.setStatus("archive", "Vacancy archived."); confirm = null }, onDismiss = { confirm = null },
            icon = Icons.Outlined.Archive,
        )
        "delete" -> ReasonDialog(
            title = "Delete this draft?",
            body = "A draft with no applications is deleted for good. If anyone has applied, it is archived instead.",
            confirm = "Delete", destructive = true, reasonLabel = null, busy = action.busy == "delete", error = null,
            onConfirm = { vm.delete(onDeleted = onBack); confirm = null }, onDismiss = { confirm = null },
            icon = Icons.Outlined.DeleteOutline,
        )
    }
}

private fun statusHelp(status: String) = when (status) {
    "DRAFT" -> "Draft: only your team can see it. Publish it when it is ready for candidates."
    "PUBLISHED" -> "Published: candidates can find it and apply."
    "UNPUBLISHED" -> "Unpublished: hidden from candidates. Existing applications continue."
    "ARCHIVED" -> "Archived: closed and kept for the records. It cannot be edited."
    else -> ""
}

/** The actions each status allows, matching the API's transitions. */
@Composable
private fun VacancyActions(j: JobDto, busy: String?, onEdit: () -> Unit, onTransition: (String, String) -> Unit, onConfirm: (String) -> Unit) {
    val t = Hf.tokens
    val idle = busy == null
    Column(verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
        when (j.status) {
            "DRAFT", "UNPUBLISHED" -> HfButton(
                "Publish", { onTransition("publish", "Published. Candidates can apply now.") }, Modifier.fillMaxWidth(),
                enabled = idle, loading = busy == "publish", icon = Icons.Outlined.Publish,
            )
            "PUBLISHED" -> HfButton(
                "Unpublish", { onTransition("unpublish", "Unpublished. Hidden from candidates.") }, Modifier.fillMaxWidth(),
                kind = ButtonKind.Secondary, enabled = idle, loading = busy == "unpublish", icon = Icons.Outlined.Unpublished,
            )
        }
        if (j.status != "ARCHIVED") {
            HfButton("Edit vacancy", onEdit, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, enabled = idle, icon = Icons.Outlined.Edit)
            if (j.status == "DRAFT") HfButton("Delete draft", { onConfirm("delete") }, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet, enabled = idle, icon = Icons.Outlined.DeleteOutline)
            else HfButton("Archive", { onConfirm("archive") }, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet, enabled = idle, icon = Icons.Outlined.Archive)
        }
    }
}

/** New vacancy or edit, with the same fields and rules as the website's form. New ones are saved as drafts. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VacancyFormScreen(onBack: () -> Unit, onSaved: (JobDto, created: Boolean) -> Unit, vm: VacancyEditorViewModel = hiltViewModel()) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val editing = vm.jobId != null
    val f = ui.form
    val e = ui.errors
    var pickingDate by rememberSaveable { mutableStateOf(false) }
    val t = Hf.tokens
    HfScreen(if (editing) "Edit vacancy" else "New vacancy", onBack = onBack) {
        when {
            ui.loading -> item { MetaText("Loading the vacancy…") }
            ui.loadError != null -> item { ErrorState(ui.loadError!!, onRetry = vm::load) }
            ui.status == "ARCHIVED" -> item { ErrorState("Archived vacancies cannot be edited.", onRetry = null) }
            else -> {
                item { MetaText(if (editing) "Changes apply as soon as you save. Candidates see published vacancies." else "Saved as a draft. Publish it from the vacancy when it is ready for candidates.") }
                item { SectionTitle("The role") }
                item {
                    StockCard {
                        HfTextField(f.title, { v -> vm.edit { it.copy(title = v) } }, "Job title", error = e[VacancyForm.TITLE])
                        HfTextField(f.department, { v -> vm.edit { it.copy(department = v) } }, "Department (optional)", error = e[VacancyForm.DEPARTMENT])
                        HfTextField(f.location, { v -> vm.edit { it.copy(location = v) } }, "Location", help = "For example Lahore", error = e[VacancyForm.LOCATION])
                        DropdownField("Employment type", f.employmentType, VacancyForm.employmentTypes.map { it to Labels.employment(it) }, { v -> vm.edit { it.copy(employmentType = v) } }, Modifier.fillMaxWidth())
                        DropdownField("Workplace", f.workplaceType, VacancyForm.workplaceTypes.map { it to Labels.workplace(it) }, { v -> vm.edit { it.copy(workplaceType = v) } }, Modifier.fillMaxWidth())
                        HfTextField(f.openings, { v -> vm.edit { it.copy(openings = v.filter(Char::isDigit).take(3)) } }, "Openings", keyboardType = KeyboardType.Number, error = e[VacancyForm.OPENINGS])
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                            Column(Modifier.weight(1f)) {
                                Text("Application deadline", style = MaterialTheme.typography.titleSmall)
                                MetaText(f.deadline?.let { "Closes at the end of ${it.format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.UK))}" } ?: "No deadline")
                                e[VacancyForm.DEADLINE]?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
                            }
                            TextButton(onClick = { pickingDate = true }) { Text(if (f.deadline == null) "Set" else "Change") }
                            if (f.deadline != null) TextButton(onClick = { vm.edit { it.copy(deadline = null) } }) { Text("Clear") }
                        }
                    }
                }
                item { SectionTitle("Description and requirements") }
                item {
                    StockCard {
                        HfTextField(f.description, { v -> vm.edit { it.copy(description = v) } }, "Description", singleLine = false, minLines = 6, help = "What the person will do, who they work with and what success looks like.", error = e[VacancyForm.DESCRIPTION])
                        HfTextField(f.requirements, { v -> vm.edit { it.copy(requirements = v) } }, "Requirements (optional)", singleLine = false, minLines = 3, help = "One requirement per line.", error = e[VacancyForm.REQUIREMENTS])
                    }
                }
                item { SectionTitle("Screening criteria") }
                item {
                    StockCard {
                        HfTextField(f.requiredSkills, { v -> vm.edit { it.copy(requiredSkills = v) } }, "Required skills", singleLine = false, help = "Separate skills with commas, for example Kotlin, SQL.", error = e[VacancyForm.REQUIRED_SKILLS])
                        HfTextField(f.niceToHaveSkills, { v -> vm.edit { it.copy(niceToHaveSkills = v) } }, "Nice-to-have skills (optional)", singleLine = false, error = e[VacancyForm.NICE_SKILLS])
                        HfTextField(f.minYears, { v -> vm.edit { it.copy(minYears = v.filter { c -> c.isDigit() || c == '.' }.take(4)) } }, "Minimum years of experience", keyboardType = KeyboardType.Decimal, error = e[VacancyForm.MIN_YEARS])
                        HfTextField(f.experienceNotes, { v -> vm.edit { it.copy(experienceNotes = v) } }, "Experience notes (optional)", help = "For example backend development in a product team", error = e[VacancyForm.EXPERIENCE_NOTES])
                        DropdownField("Minimum education", f.minEducation, VacancyForm.educationLevels.map { it to Labels.education(it) }, { v -> vm.edit { it.copy(minEducation = v) } }, Modifier.fillMaxWidth())
                        HfTextField(f.fieldsOfStudy, { v -> vm.edit { it.copy(fieldsOfStudy = v) } }, "Preferred fields of study (optional)", help = "Reported to reviewers; equivalent experience still counts.", error = e[VacancyForm.FIELDS_OF_STUDY])
                    }
                }
                item { SectionTitle("Hiring team and rules") }
                item {
                    StockCard {
                        Text("Hiring managers", style = MaterialTheme.typography.titleSmall)
                        MetaText("Assigned managers see this vacancy and its applicants, and evaluate candidates.")
                        when {
                            ui.managersLoading -> MetaText("Loading hiring managers…")
                            ui.managers.isEmpty() -> MetaText("No hiring managers yet. An HR admin can invite them under More, Team.")
                            else -> ui.managers.forEach { m ->
                                val checked = m.id in f.hiringManagers
                                Row(
                                    Modifier.fillMaxWidth().heightIn(min = t.hitTarget).toggleable(value = checked, role = Role.Checkbox, onValueChange = { on -> vm.edit { it.copy(hiringManagers = if (on) it.hiringManagers + m.id else it.hiringManagers - m.id) } }),
                                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm),
                                ) {
                                    Checkbox(checked = checked, onCheckedChange = null)
                                    Column(Modifier.weight(1f)) {
                                        Text(m.name, style = MaterialTheme.typography.bodyLarge)
                                        m.title?.let { MetaText(it) }
                                    }
                                }
                            }
                        }
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = t.hitTarget).toggleable(value = f.allowReapplication, role = Role.Switch, onValueChange = { on -> vm.edit { it.copy(allowReapplication = on) } }),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm),
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text("Allow reapplication", style = MaterialTheme.typography.titleSmall)
                                MetaText("Candidates who withdrew may apply again.")
                            }
                            Switch(checked = f.allowReapplication, onCheckedChange = null)
                        }
                    }
                }
                ui.saveError?.let { item { ErrorState(it, onRetry = null) } }
                item {
                    HfButton(
                        if (editing) "Save changes" else "Save draft",
                        { vm.save { job -> onSaved(job, !editing) } },
                        Modifier.fillMaxWidth(), loading = ui.saving,
                    )
                }
                item { HfButton("Cancel", onBack, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet, enabled = !ui.saving) }
            }
        }
    }
    if (pickingDate) {
        val today = LocalDate.now()
        val todayUtcMillis = today.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
        val state = rememberDatePickerState(
            initialSelectedDateMillis = (f.deadline ?: today.plusDays(30)).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis >= todayUtcMillis
                override fun isSelectableYear(year: Int) = year >= today.year
            },
        )
        DatePickerDialog(
            onDismissRequest = { pickingDate = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { ms -> vm.edit { it.copy(deadline = Instant.ofEpochMilli(ms).atZone(ZoneOffset.UTC).toLocalDate()) } }
                    pickingDate = false
                }) { Text("Set deadline") }
            },
            dismissButton = { TextButton(onClick = { pickingDate = false }) { Text("Cancel") } },
        ) { DatePicker(state = state) }
    }
}
