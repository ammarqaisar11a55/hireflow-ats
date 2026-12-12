package com.hireflow.ats.ui.staff

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import com.hireflow.ats.data.remote.ApplicationListItemDto
import com.hireflow.ats.data.remote.CandidateDetailDto
import com.hireflow.ats.data.remote.EvaluationGroupDto
import com.hireflow.ats.data.remote.InterviewDetailDto
import com.hireflow.ats.data.remote.InterviewListItemDto
import com.hireflow.ats.data.remote.JobDto
import com.hireflow.ats.data.remote.OverviewDto
import com.hireflow.ats.data.remote.PipelineDto
import com.hireflow.ats.data.remote.ScheduleInterviewRequest
import com.hireflow.ats.data.remote.ScoreDto
import com.hireflow.ats.data.remote.StaffApplicationDetailDto
import com.hireflow.ats.data.remote.UserDto
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.HireFlowRepository
import com.hireflow.ats.domain.Pipeline
import com.hireflow.ats.ui.candidate.RefreshingViewModel
import com.hireflow.ats.ui.common.Load
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class StaffHome(val overview: OverviewDto, val pipeline: PipelineDto, val recent: List<ApplicationListItemDto>)

@HiltViewModel
class StaffHomeViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<StaffHome>(repo, "application", "job", "interview") {
    init { refresh() }
    override suspend fun fetch() = runCatching {
        coroutineScope {
            val o = async { repo.overview().getOrThrow() }
            val p = async { repo.pipeline().getOrThrow() }
            val r = async { repo.staffApplications(status = Pipeline.activeFilter).getOrThrow().take(6) }
            StaffHome(o.await(), p.await(), r.await())
        }
    }
}

@HiltViewModel
class StaffApplicationsViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<List<ApplicationListItemDto>>(repo, "application", "candidate") {
    val filter = MutableStateFlow(Pipeline.activeFilter)
    val query = MutableStateFlow("")
    /** One vacancy, or null for all of them. */
    val jobId = MutableStateFlow<String?>(null)
    val jobs = MutableStateFlow<List<JobDto>>(emptyList())
    init {
        refresh()
        viewModelScope.launch { repo.staffJobs().onSuccess { jobs.value = it } }
    }
    override suspend fun fetch() = repo.staffApplications(filter.value, query.value, jobId.value)
    fun setJob(id: String?) { jobId.value = id; _state.value = Load.Loading; refresh() }
    fun setFilter(f: String) { filter.value = f; _state.value = Load.Loading; refresh() }
    fun setQuery(q: String) { query.value = q }
}

data class DetailUi(val busy: Boolean = false, val error: String? = null, val staff: List<UserDto> = emptyList(), val scheduling: Boolean = false, val scheduleError: String? = null,
    val revealing: Boolean = false, val revealError: String? = null, val recomputing: Boolean = false, val openingResume: Boolean = false)

@HiltViewModel
class StaffApplicationDetailViewModel @Inject constructor(private val repo: HireFlowRepository, saved: SavedStateHandle) : RefreshingViewModel<StaffApplicationDetailDto>(repo, "application", "interview", "candidate", "evaluation") {
    private val id: String = checkNotNull(saved["id"])
    val ui = MutableStateFlow(DetailUi())
    init { refresh() }
    override suspend fun fetch() = repo.staffApplication(id)

    /** An explicit human decision. A stale version (someone else moved it) is reported, not overwritten. */
    fun move(status: String, reason: String, onDone: () -> Unit) {
        val current = (state.value as? Load.Ready)?.data ?: return
        viewModelScope.launch {
            ui.update { it.copy(busy = true, error = null) }
            repo.changeStatus(id, status, reason, current.version)
                .onSuccess { _state.value = Load.Ready(it); ui.update { u -> u.copy(busy = false) }; onDone() }
                .onFailure { e ->
                    val err = e.appError()
                    ui.update { it.copy(busy = false, error = if (err.code == "STALE_VERSION") "Someone else changed this application. It has been refreshed." else err.message) }
                    if (err.isConflict) refresh()
                }
        }
    }

    fun loadStaff() = viewModelScope.launch { repo.staff().onSuccess { s -> ui.update { it.copy(staff = s) } } }

    fun schedule(req: ScheduleInterviewRequest, onDone: () -> Unit) {
        viewModelScope.launch {
            ui.update { it.copy(scheduling = true, scheduleError = null) }
            repo.schedule(req)
                .onSuccess { ui.update { it.copy(scheduling = false) }; refresh(); onDone() }
                .onFailure { e -> ui.update { it.copy(scheduling = false, scheduleError = e.appError().message) } }
        }
    }

    /** Shows who the candidate is, for everyone reviewing this application. The reason goes to the audit log. */
    fun reveal(reason: String, onDone: () -> Unit) {
        viewModelScope.launch {
            ui.update { it.copy(revealing = true, revealError = null) }
            repo.revealIdentity(id, reason)
                .onSuccess { _state.value = Load.Ready(it); ui.update { u -> u.copy(revealing = false) }; onDone() }
                .onFailure { e -> ui.update { it.copy(revealing = false, revealError = e.appError().message) } }
        }
    }

    /** Scores the candidate again from their profile and the vacancy as they are now. */
    fun recompute() {
        if (ui.value.recomputing) return
        viewModelScope.launch {
            ui.update { it.copy(recomputing = true, error = null) }
            repo.recomputeScreening(id).onSuccess { _state.value = Load.Ready(it) }.onFailure { e -> ui.update { it.copy(error = e.appError().message) } }
            ui.update { it.copy(recomputing = false) }
        }
    }

    /** Asks for a link that works for a few minutes; the server records who opened the file. */
    fun openResume(resumeId: String, open: (String) -> Unit) {
        if (ui.value.openingResume) return
        viewModelScope.launch {
            ui.update { it.copy(openingResume = true, error = null) }
            repo.resumeLink(resumeId).onSuccess(open).onFailure { e -> ui.update { it.copy(error = e.appError().message) } }
            ui.update { it.copy(openingResume = false) }
        }
    }
    fun showError(message: String) = ui.update { it.copy(error = message) }
    fun clearErrors() = ui.update { it.copy(error = null, scheduleError = null, revealError = null) }
}

@HiltViewModel
class StaffInterviewsViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<List<InterviewListItemDto>>(repo, "interview", "evaluation") {
    val tab = MutableStateFlow("mine")
    init { refresh() }
    override suspend fun fetch() = when (tab.value) {
        "mine" -> repo.interviews(mine = true)
        "upcoming" -> repo.interviews(status = "SCHEDULED")
        else -> repo.interviews(status = "COMPLETED")
    }
    fun setTab(t: String) { tab.value = t; _state.value = Load.Loading; refresh() }
}

data class EvaluationScreenData(val interview: InterviewDetailDto, val group: EvaluationGroupDto?)
data class RubricEntry(val score: Int? = null, val comment: String = "")
data class EvalForm(val entries: Map<String, RubricEntry> = emptyMap(), val comments: String = "", val recommendation: String? = null, val errors: Map<String, String> = emptyMap(), val busy: Boolean = false, val message: String? = null, val failure: String? = null, val loadedFor: String? = null)

@HiltViewModel
class EvaluationViewModel @Inject constructor(private val repo: HireFlowRepository, saved: SavedStateHandle) : RefreshingViewModel<EvaluationScreenData>(repo, "interview", "evaluation") {
    private val id: String = checkNotNull(saved["id"])
    val form = MutableStateFlow(EvalForm())
    init { refresh() }
    override suspend fun fetch() = runCatching {
        val interview = repo.interview(id).getOrThrow()
        val group = if (interview.isInterviewer || interview.canManage) repo.evaluations(id).getOrNull() else null
        val mine = group?.mine
        if (mine != null && form.value.loadedFor != mine.id) {
            form.value = EvalForm(mine.scores.associate { it.criterionKey to RubricEntry(it.score, it.comment.orEmpty()) }, mine.comments.orEmpty(), mine.recommendation, loadedFor = mine.id)
        }
        EvaluationScreenData(interview, group)
    }

    fun setScore(key: String, score: Int) = form.update { f -> f.copy(entries = f.entries + (key to (f.entries[key] ?: RubricEntry()).copy(score = score)), message = null) }
    fun setComment(key: String, c: String) = form.update { f -> f.copy(entries = f.entries + (key to (f.entries[key] ?: RubricEntry()).copy(comment = c)), message = null) }
    fun setSummary(c: String) = form.update { it.copy(comments = c, message = null) }
    fun setRecommendation(r: String?) = form.update { it.copy(recommendation = r) }

    /** Same rules as the server: every criterion scored, each with an observation, plus a summary of evidence. */
    fun validate(criteria: List<String>): Map<String, String> {
        val f = form.value
        val errors = mutableMapOf<String, String>()
        criteria.forEach { k ->
            val e = f.entries[k]
            when {
                e?.score == null -> errors[k] = "Choose a score"
                e.comment.trim().length < 10 -> errors[k] = "Describe what the candidate said or did (10+ characters)"
            }
        }
        if (f.comments.trim().length < 20) errors["comments"] = "Summarise the evidence in at least 20 characters"
        return errors
    }

    fun save(submit: Boolean) {
        val data = (state.value as? Load.Ready)?.data ?: return
        val criteria = data.interview.criteria.map { it.key }
        if (submit) {
            val errors = validate(criteria)
            form.update { it.copy(errors = errors) }
            if (errors.isNotEmpty()) return
        }
        val f = form.value
        viewModelScope.launch {
            form.update { it.copy(busy = true, failure = null) }
            val scores = f.entries.filter { it.value.score != null }.map { (k, v) -> ScoreDto(k, v.score!!, v.comment.ifBlank { null }) }
            repo.saveEvaluation(id, data.group?.mine?.id, scores, f.comments, f.recommendation, submit)
                .onSuccess { form.update { it.copy(busy = false, message = if (submit) "Submitted. Your evaluation is now locked." else "Draft saved.") }; refresh() }
                .onFailure { e -> form.update { it.copy(busy = false, failure = e.appError().message) } }
        }
    }

    /** What is being done to the interview itself, apart from the evaluation form. */
    val change = MutableStateFlow(InterviewChangeUi())

    /** [status] is COMPLETED, NO_SHOW or CANCELLED. */
    fun setStatus(status: String, reason: String? = null, onDone: () -> Unit = {}) = update(status, onDone) { repo.setInterviewStatus(id, status, reason) }
    fun reschedule(scheduledAt: String, duration: Int, reason: String, onDone: () -> Unit) = update("RESCHEDULE", onDone) { repo.rescheduleInterview(id, scheduledAt, duration, reason) }

    private fun update(key: String, onDone: () -> Unit, block: suspend () -> Result<InterviewDetailDto>) {
        if (change.value.busy != null) return
        viewModelScope.launch {
            change.value = InterviewChangeUi(busy = key)
            block()
                .onSuccess { change.value = InterviewChangeUi(); refresh(); onDone() }
                .onFailure { e -> change.value = InterviewChangeUi(error = e.appError().message) }
        }
    }
    fun showChangeError(message: String) { change.value = InterviewChangeUi(error = message) }
    fun clearChangeError() = change.update { it.copy(error = null) }
}

data class InterviewChangeUi(val busy: String? = null, val error: String? = null)

/** A candidate across all their applications to this organization. */
@HiltViewModel
class CandidateProfileViewModel @Inject constructor(private val repo: HireFlowRepository, saved: SavedStateHandle) : RefreshingViewModel<CandidateDetailDto>(repo, "candidate", "application", "interview") {
    private val id: String = checkNotNull(saved["id"])
    val openingResume = MutableStateFlow(false)
    val resumeError = MutableStateFlow<String?>(null)
    init { refresh() }
    override suspend fun fetch() = repo.candidate(id)
    fun openResume(resumeId: String, open: (String) -> Unit) {
        if (openingResume.value) return
        viewModelScope.launch {
            openingResume.value = true
            resumeError.value = null
            repo.resumeLink(resumeId).onSuccess(open).onFailure { resumeError.value = it.appError().message }
            openingResume.value = false
        }
    }
}

@HiltViewModel
class VacanciesViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<List<JobDto>>(repo, "job", "application") {
    val query = MutableStateFlow("")
    /** Null shows every vacancy that is not archived, as on the website. */
    val status = MutableStateFlow<String?>(null)
    val employment = MutableStateFlow<String?>(null)
    val sort = MutableStateFlow("newest")
    val filtered get() = query.value.isNotBlank() || status.value != null || employment.value != null
    init { refresh() }
    override suspend fun fetch() = repo.staffJobs(query.value, status.value, employment.value, sort.value)
    fun setQuery(q: String) { query.value = q }
    fun setStatus(v: String?) { status.value = v; reload() }
    fun setEmployment(v: String?) { employment.value = v; reload() }
    fun setSort(v: String) { sort.value = v; reload() }
    private fun reload() { _state.value = Load.Loading; refresh() }
}
