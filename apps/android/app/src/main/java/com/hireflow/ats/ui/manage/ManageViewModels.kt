package com.hireflow.ats.ui.manage

import androidx.lifecycle.viewModelScope
import com.hireflow.ats.data.remote.AuditEntryDto
import com.hireflow.ats.data.remote.HiringDto
import com.hireflow.ats.data.remote.HrAdminInviteRequest
import com.hireflow.ats.data.remote.JobStatsDto
import com.hireflow.ats.data.remote.Organization
import com.hireflow.ats.data.remote.OrganizationSettingsInput
import com.hireflow.ats.data.remote.OrganizationUpdate
import com.hireflow.ats.data.remote.PipelineDto
import com.hireflow.ats.data.remote.UpdateUserRequest
import com.hireflow.ats.data.remote.UserDto
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.data.repo.HireFlowRepository
import com.hireflow.ats.ui.candidate.RefreshingViewModel
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.platform.FormUi
import com.hireflow.ats.ui.platform.toFormErrors
import com.hireflow.ats.ui.platform.validateAdmin
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import javax.inject.Inject

/** Roles an HR admin can give. Candidates register themselves; platform admins are not part of an organization. */
val STAFF_ROLES = listOf("RECRUITER", "HIRING_MANAGER", "HR_ADMIN")

/** [busyId] is the person being changed, so only their card shows progress. */
data class TeamUi(val busyId: String? = null, val message: String? = null, val error: String? = null, val invite: FormUi = FormUi())

@HiltViewModel
class TeamViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<List<UserDto>>(repo, "user") {
    val includeInactive = MutableStateFlow(false)
    val ui = MutableStateFlow(TeamUi())

    init { refresh() }
    override suspend fun fetch() = repo.team(includeInactive.value)
    fun setIncludeInactive(on: Boolean) { includeInactive.value = on; refresh() }

    fun invite(name: String, email: String, role: String, title: String, onDone: () -> Unit) {
        val errors = validateAdmin(HrAdminInviteRequest(name, email)).let { e -> if (e.adminName != null) e.copy(adminName = "Enter their full name") else e }
        if (errors.any) { ui.update { it.copy(invite = FormUi(errors = errors)) }; return }
        viewModelScope.launch {
            ui.update { it.copy(invite = FormUi(busy = true)) }
            repo.inviteStaff(name, email, role, title)
                .onSuccess { ui.update { it.copy(invite = FormUi(), message = "Invitation sent to ${email.trim()}. The link works for 7 days.") }; onDone() }
                .onFailure { e -> ui.update { it.copy(invite = FormUi(errors = e.appError().toFormErrors())) } }
        }
    }

    fun setRole(user: UserDto, role: String, roleLabel: String, onDone: () -> Unit) =
        change(user, UpdateUserRequest(role = role), "${user.name} is now ${roleLabel.lowercase()}.", onDone)

    fun setActive(user: UserDto, active: Boolean, onDone: () -> Unit) =
        change(user, UpdateUserRequest(isActive = active), if (active) "${user.name} can sign in again." else "${user.name} was deactivated.", onDone)

    private fun change(user: UserDto, update: UpdateUserRequest, done: String, onDone: () -> Unit) {
        if (ui.value.busyId != null) return
        viewModelScope.launch {
            ui.update { it.copy(busyId = user.id, error = null) }
            repo.updateUser(user.id, update)
                .onSuccess { ui.update { it.copy(busyId = null, message = done) }; refresh(); onDone() }
                .onFailure { e -> ui.update { it.copy(busyId = null, error = e.appError().message) } }
        }
    }

    fun clearInvite() = ui.update { it.copy(invite = FormUi()) }
    fun consumeMessage() = ui.update { it.copy(message = null) }
    fun clearActionError() = ui.update { it.copy(error = null) }
}

/** The organization form as edited; null until it has been read. */
data class OrganizationForm(val name: String, val timezone: String, val blindScreening: Boolean, val showRatingsBeforeSubmit: Boolean) {
    val nameError: String? get() = when {
        name.trim().length < 2 -> "Enter at least 2 characters"
        name.trim().length > 160 -> "Keep the name under 160 characters"
        else -> null
    }

    fun toUpdate() = OrganizationUpdate(name.trim(), timezone, OrganizationSettingsInput(blindScreening, showRatingsBeforeSubmit))

    companion object {
        fun from(o: Organization) = OrganizationForm(o.name, o.timezone, o.settings.blindScreening, o.settings.allowEvaluationVisibilityBeforeSubmit)
    }
}

data class OrganizationUi(val form: OrganizationForm? = null, val changed: Boolean = false, val saving: Boolean = false, val error: String? = null, val message: String? = null)

@HiltViewModel
class OrganizationSettingsViewModel @Inject constructor(private val repo: HireFlowRepository, private val auth: AuthRepository) :
    RefreshingViewModel<Organization>(repo, "organization") {
    val ui = MutableStateFlow(OrganizationUi())

    init { refresh() }
    // Someone else's change is shown, but never over edits that are not saved yet.
    override suspend fun fetch() = repo.myOrganization().onSuccess { o -> ui.update { if (it.changed) it else it.copy(form = OrganizationForm.from(o)) } }

    fun edit(change: (OrganizationForm) -> OrganizationForm) = ui.update { it.copy(form = it.form?.let(change), changed = true, error = null) }

    fun save() {
        val form = ui.value.form ?: return
        if (form.nameError != null || ui.value.saving) return
        viewModelScope.launch {
            ui.update { it.copy(saving = true, error = null) }
            repo.updateOrganization(form.toUpdate())
                .onSuccess { o ->
                    _state.value = Load.Ready(o)
                    ui.value = OrganizationUi(form = OrganizationForm.from(o), message = "Organization settings saved.")
                    auth.reloadMe() // the name and timezone are shown on other screens
                }
                .onFailure { e -> ui.update { it.copy(saving = false, error = e.appError().message) } }
        }
    }

    fun consumeMessage() = ui.update { it.copy(message = null) }
}

/** The website's filters: each value is the start of the action names it matches. */
val AUDIT_FILTERS = listOf(
    "" to "All actions",
    "application.decision_recorded" to "Hiring decisions",
    "application.identity_revealed" to "Identity reveals",
    "application" to "Application changes",
    "resume" to "Resume access",
    "interview" to "Interviews",
    "evaluation" to "Evaluations",
    "job" to "Vacancies",
    "auth" to "Sign-ins",
    "user" to "Team changes",
)

data class AuditList(val entries: List<AuditEntryDto>, val total: Int, val page: Int) {
    val hasMore get() = entries.size < total

    /** The next page after this one. Entries written meanwhile shift the pages, so repeats are dropped. */
    fun plus(next: List<AuditEntryDto>, total: Int, page: Int) = AuditList((entries + next).distinctBy { it.id }, total, page)
}

@HiltViewModel
class AuditViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<AuditList>(repo) {
    val filter = MutableStateFlow("")
    val loadingMore = MutableStateFlow(false)

    init { refresh() }
    override suspend fun fetch() = repo.audit(filter.value, page = 1).map { AuditList(it.data, it.meta.total, 1) }
    fun setFilter(f: String) { filter.value = f; _state.value = Load.Loading; refresh() }

    fun loadMore() {
        val current = (state.value as? Load.Ready)?.data ?: return
        val action = filter.value
        if (loadingMore.value || !current.hasMore) return
        viewModelScope.launch {
            loadingMore.value = true
            repo.audit(action, current.page + 1)
                .onSuccess { r ->
                    // The filter may have changed, or the list been refreshed, while this page was loading.
                    val now = (state.value as? Load.Ready)?.data
                    if (filter.value == action && now?.page == current.page) {
                        // An empty page means there is nothing further, whatever the count says.
                        _state.value = Load.Ready(now.plus(r.data, if (r.data.isEmpty()) now.entries.size else r.meta.total, current.page + 1))
                    }
                }
                .onFailure { _error.value = it.appError().message }
            loadingMore.value = false
        }
    }
}

/**
 * "status: OFFERED, reason: Strong interview": the values in [values] that differ from [other]. Entries
 * record whole records before and after; on a phone only what changed is worth reading.
 */
fun describeChange(values: JsonElement?, other: JsonElement? = null): String {
    val before = plainValues(other)
    return plainValues(values).filter { (k, v) -> before[k] != v }.map { (k, v) -> "$k: $v" }.joinToString(", ")
}

/** Text, numbers and yes/no values by name; those inside a group are named "settings.blindScreening". */
private fun plainValues(e: JsonElement?, prefix: String = ""): Map<String, String> = buildMap {
    (e as? JsonObject)?.forEach { (k, v) ->
        when (v) {
            is JsonNull -> Unit
            is JsonPrimitive -> put(prefix + k, v.content)
            is JsonObject -> putAll(plainValues(v, "$prefix$k."))
            else -> Unit
        }
    }
}

data class Analytics(val hiring: HiringDto, val pipeline: PipelineDto, val jobs: List<JobStatsDto>)

@HiltViewModel
class AnalyticsViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<Analytics>(repo, "application", "job", "interview") {
    /** One vacancy, or null for all. The list by vacancy always covers all of them. */
    val jobId = MutableStateFlow<String?>(null)

    init { refresh() }
    override suspend fun fetch() = runCatching {
        coroutineScope {
            val h = async { repo.hiring(jobId.value).getOrThrow() }
            val p = async { repo.pipeline(jobId.value).getOrThrow() }
            val j = async { repo.jobStats().getOrThrow() }
            Analytics(h.await(), p.await(), j.await())
        }
    }
    fun setJob(id: String?) { jobId.value = id; refresh() }
}

/** A rate, or "No data" when there is nothing to calculate it from: that is not the same as 0%. */
fun percent(v: Double?): String = if (v == null) "No data" else "${trimNumber(v)}%"
fun days(v: Double?): String = if (v == null) "No data" else "${trimNumber(v)} d"
private fun trimNumber(v: Double) = if (v % 1.0 == 0.0) v.toInt().toString() else v.toString()

/** "2026-W50" becomes the Monday that week starts on, "7 Dec". */
fun weekStart(week: String): String =
    runCatching { LocalDate.parse("$week-1", DateTimeFormatter.ISO_WEEK_DATE).format(DateTimeFormatter.ofPattern("d MMM", Locale.UK)) }.getOrDefault(week)
