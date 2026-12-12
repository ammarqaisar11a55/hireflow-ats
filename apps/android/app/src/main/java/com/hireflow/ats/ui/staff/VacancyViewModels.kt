package com.hireflow.ats.ui.staff

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.hireflow.ats.data.remote.ApplicationListItemDto
import com.hireflow.ats.data.remote.JobDto
import com.hireflow.ats.data.remote.UserDto
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.HireFlowRepository
import com.hireflow.ats.ui.candidate.RefreshingViewModel
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.common.toLoad
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

/** Only these roles may create, edit, publish or archive vacancies; the API enforces the same rule. */
fun canManageVacancies(role: String) = role == "HR_ADMIN" || role == "RECRUITER"

data class VacancyEditorUi(
    val loading: Boolean = false,
    val loadError: String? = null,
    val form: VacancyForm = VacancyForm(),
    val errors: Map<String, String> = emptyMap(),
    val saving: Boolean = false,
    val saveError: String? = null,
    val managers: List<UserDto> = emptyList(),
    val managersLoading: Boolean = true,
    /** Status of the vacancy being edited; null for a new one. */
    val status: String? = null,
)

/** New vacancy (no id in the route) or edit of an existing one. New vacancies are saved as drafts. */
@HiltViewModel
class VacancyEditorViewModel @Inject constructor(
    savedState: SavedStateHandle,
    private val repo: HireFlowRepository,
) : ViewModel() {
    val jobId: String? = savedState.get<String>("id")
    private val zone: ZoneId = ZoneId.systemDefault()
    private val _ui = MutableStateFlow(VacancyEditorUi(loading = jobId != null))
    val ui: StateFlow<VacancyEditorUi> = _ui

    init {
        loadManagers()
        if (jobId != null) load()
    }

    fun load() {
        val id = jobId ?: return
        viewModelScope.launch {
            _ui.update { it.copy(loading = true, loadError = null) }
            repo.job(id)
                .onSuccess { job -> _ui.update { it.copy(loading = false, form = VacancyForm.from(job, zone), status = job.status) } }
                .onFailure { e -> _ui.update { it.copy(loading = false, loadError = e.appError().message) } }
        }
    }

    private fun loadManagers() = viewModelScope.launch {
        val managers = repo.hiringManagers().getOrDefault(emptyList())
        _ui.update { it.copy(managers = managers, managersLoading = false) }
    }

    /** Applies an edit and clears that field's error once it is fixed. */
    fun edit(change: (VacancyForm) -> VacancyForm) = _ui.update { ui ->
        val form = change(ui.form)
        val stillWrong = if (ui.errors.isEmpty()) emptyMap() else form.validate(LocalDate.now(zone))
        ui.copy(form = form, errors = ui.errors.filterKeys { it in stillWrong }, saveError = null)
    }

    fun save(onSaved: (JobDto) -> Unit) {
        val current = _ui.value
        if (current.saving) return
        val errors = current.form.validate(LocalDate.now(zone))
        if (errors.isNotEmpty()) {
            _ui.update { it.copy(errors = errors, saveError = "Check the highlighted fields.") }
            return
        }
        viewModelScope.launch {
            _ui.update { it.copy(saving = true, saveError = null) }
            repo.saveJob(jobId, current.form.toInput(zone))
                .onSuccess { job -> _ui.update { it.copy(saving = false) }; onSaved(job) }
                .onFailure { e -> _ui.update { it.copy(saving = false, saveError = e.appError().message) } }
        }
    }
}

data class VacancyActionUi(val busy: String? = null, val message: String? = null, val error: String? = null)

@HiltViewModel
class VacancyDetailViewModel @Inject constructor(
    savedState: SavedStateHandle,
    private val repo: HireFlowRepository,
) : RefreshingViewModel<JobDto>(repo, "job", "application") {
    val jobId: String = checkNotNull(savedState["id"])
    private val _action = MutableStateFlow(VacancyActionUi())
    val action: StateFlow<VacancyActionUi> = _action

    /** Everyone who applied to this vacancy, best match first. */
    private val _applicants = MutableStateFlow<Load<List<ApplicationListItemDto>>>(Load.Loading)
    val applicants: StateFlow<Load<List<ApplicationListItemDto>>> = _applicants

    init { refresh() }
    // Read together, so the list and the counts above it agree.
    override suspend fun fetch() = repo.job(jobId).onSuccess { loadApplicants() }

    fun loadApplicants() = viewModelScope.launch {
        val r = repo.applicantsByMatch(jobId)
        // A failed refresh keeps the list that is already shown.
        if (r.isSuccess || _applicants.value !is Load.Ready) _applicants.value = r.toLoad()
    }

    /** [transition] is publish, unpublish or archive; [done] is the message shown when it succeeds. */
    fun setStatus(transition: String, done: String) = perform(transition) {
        repo.setJobStatus(jobId, transition).map { job ->
            _state.value = Load.Ready(job)
            done
        }
    }

    /** Deletes a draft without applications; the API archives one that has history instead. */
    fun delete(onDeleted: () -> Unit) = perform("delete") {
        repo.deleteJob(jobId).map { r ->
            if (r.deleted) onDeleted() else refresh()
            if (r.deleted) "Draft deleted." else "This vacancy has applications, so it was archived instead of deleted."
        }
    }

    private fun perform(key: String, block: suspend () -> Result<String>) {
        if (_action.value.busy != null) return
        viewModelScope.launch {
            _action.value = VacancyActionUi(busy = key)
            block()
                .onSuccess { _action.value = VacancyActionUi(message = it) }
                .onFailure { _action.value = VacancyActionUi(error = it.appError().message) }
        }
    }

    fun consumeMessage() = _action.update { it.copy(message = null) }
    fun clearActionError() = _action.update { it.copy(error = null) }
}
