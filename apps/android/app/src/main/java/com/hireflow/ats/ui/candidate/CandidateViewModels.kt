package com.hireflow.ats.ui.candidate

import android.content.ContentResolver
import android.net.Uri
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.hireflow.ats.data.remote.EducationDto
import com.hireflow.ats.data.remote.ExperienceDto
import com.hireflow.ats.data.remote.InterviewListItemDto
import com.hireflow.ats.data.remote.JobDto
import com.hireflow.ats.data.remote.MyApplicationDetailDto
import com.hireflow.ats.data.remote.MyApplicationDto
import com.hireflow.ats.data.remote.MyProfileDto
import com.hireflow.ats.data.remote.NotificationDto
import com.hireflow.ats.data.remote.ProfileUpdate
import com.hireflow.ats.data.remote.ContactDto
import com.hireflow.ats.data.remote.ResumeDto
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.HireFlowRepository
import com.hireflow.ats.domain.Pipeline
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.common.toLoad
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant
import javax.inject.Inject

data class CandidateHome(val profile: MyProfileDto, val active: List<MyApplicationDto>, val interviews: List<InterviewListItemDto>, val notifications: List<NotificationDto>)

/** Base for screens that load once, refresh on pull, and refetch when the server reports a change. */
abstract class RefreshingViewModel<T>(private val repo: HireFlowRepository, vararg resources: String) : ViewModel() {
    protected val _state = MutableStateFlow<Load<T>>(Load.Loading)
    val state: StateFlow<Load<T>> = _state

    init {
        viewModelScope.launch { repo.changes(*resources).collect { refresh() } }
    }

    protected abstract suspend fun fetch(): Result<T>

    fun refresh() {
        viewModelScope.launch {
            val current = _state.value
            if (current is Load.Ready) _state.value = current.copy(refreshing = true)
            val r = fetch()
            _state.value = if (r.isFailure && current is Load.Ready) current.copy(refreshing = false) else r.toLoad()
            if (r.isFailure && current is Load.Ready) _error.value = r.exceptionOrNull()?.appError()?.message
        }
    }

    protected val _error = MutableStateFlow<String?>(null)
    /** A refresh that failed while data is on screen: shown as a message, data kept. */
    val transientError: StateFlow<String?> = _error
    fun clearError() { _error.value = null }
}

@HiltViewModel
class CandidateHomeViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<CandidateHome>(repo, "application", "interview", "notification", "candidate") {
    init { refresh() }
    override suspend fun fetch(): Result<CandidateHome> = runCatching {
        coroutineScopeFetch()
    }
    private suspend fun coroutineScopeFetch(): CandidateHome = kotlinx.coroutines.coroutineScope {
        val p = async { repo.profile().getOrThrow() }
        val a = async { repo.myApplications(Pipeline.activeFilter).getOrThrow() }
        val i = async { repo.interviews(status = "SCHEDULED", from = Instant.now().minusSeconds(3600).toString()).getOrThrow() }
        val n = async { repo.notifications().getOrThrow().data.take(4) }
        CandidateHome(p.await(), a.await(), i.await(), n.await())
    }
}

@HiltViewModel
class JobsViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<List<JobDto>>(repo, "job", "application") {
    val query = MutableStateFlow("")
    val employment = MutableStateFlow<String?>(null)
    init { refresh() }
    override suspend fun fetch() = repo.jobs(query.value, employment.value, null)
    fun setQuery(q: String) { query.value = q }
    fun setEmployment(v: String?) { employment.value = v; refresh() }
}

data class ApplyState(val busy: Boolean = false, val error: String? = null, val resumes: List<ResumeDto> = emptyList(), val profile: MyProfileDto? = null)

@HiltViewModel
class JobDetailViewModel @Inject constructor(private val repo: HireFlowRepository, saved: SavedStateHandle) : RefreshingViewModel<JobDto>(repo, "job", "application") {
    private val id: String = checkNotNull(saved["id"])
    val apply = MutableStateFlow(ApplyState())
    init { refresh() }
    override suspend fun fetch() = repo.job(id)
    fun prepareApply() {
        viewModelScope.launch {
            val resumes = repo.resumes().getOrDefault(emptyList())
            val profile = repo.profile().getOrNull()
            apply.update { it.copy(resumes = resumes, profile = profile, error = null) }
        }
    }
    fun submit(resumeId: String?, cover: String, onDone: (String) -> Unit) {
        viewModelScope.launch {
            apply.update { it.copy(busy = true, error = null) }
            repo.apply(id, resumeId, cover)
                .onSuccess { apply.update { s -> s.copy(busy = false) }; onDone(it.id) }
                .onFailure { e -> apply.update { it.copy(busy = false, error = e.appError().message) } }
        }
    }
}

@HiltViewModel
class CandidateApplicationsViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<List<MyApplicationDto>>(repo, "application", "interview") {
    val closed = MutableStateFlow(false)
    init { refresh() }
    override suspend fun fetch() = repo.myApplications(if (closed.value) "HIRED,REJECTED,WITHDRAWN" else Pipeline.activeFilter)
    fun showClosed(v: Boolean) { closed.value = v; _state.value = Load.Loading; refresh() }
}

@HiltViewModel
class ApplicationDetailViewModel @Inject constructor(private val repo: HireFlowRepository, saved: SavedStateHandle) : RefreshingViewModel<MyApplicationDetailDto>(repo, "application", "interview") {
    private val id: String = checkNotNull(saved["id"])
    val withdrawing = MutableStateFlow(false)
    val withdrawError = MutableStateFlow<String?>(null)
    init { refresh() }
    override suspend fun fetch() = repo.myApplication(id)
    fun withdraw(reason: String, onDone: () -> Unit) {
        viewModelScope.launch {
            withdrawing.value = true
            repo.withdraw(id, reason).onSuccess { _state.value = Load.Ready(it); onDone() }.onFailure { withdrawError.value = it.appError().message }
            withdrawing.value = false
        }
    }
}

data class ProfileDraft(
    val name: String = "", val headline: String = "", val summary: String = "", val phone: String = "", val location: String = "",
    val linkedinUrl: String = "", val portfolioUrl: String = "",
    val skills: List<String> = emptyList(), val experience: List<ExperienceDto> = emptyList(), val education: List<EducationDto> = emptyList(),
)

/** "linkedin.com/in/me" is what people type; the API needs the full address. Blank stays blank, which clears the link. */
fun webAddress(typed: String): String = typed.trim().let { if (it.isEmpty() || it.contains("://")) it else "https://$it" }

/** A message when [typed] cannot be a web address, or null when it is fine or blank. */
fun webAddressError(typed: String): String? {
    val url = webAddress(typed)
    if (url.isEmpty()) return null
    val ok = Regex("^https?://[^\\s/.]+(\\.[^\\s/.]+)+([/?#]\\S*)?$", RegexOption.IGNORE_CASE).matches(url) && url.length <= 300
    return if (ok) null else "Enter a web address, like linkedin.com/in/your-name"
}

/**
 * All four contact fields are always sent, so what is on the screen is what is saved. Leaving the
 * links out used to erase the ones entered on the website.
 */
fun ProfileDraft.toUpdate() = ProfileUpdate(
    name = name, headline = headline, summary = summary, skills = skills, experience = experience, education = education,
    contactInformation = ContactDto(phone = phone, location = location, linkedinUrl = webAddress(linkedinUrl), portfolioUrl = webAddress(portfolioUrl)),
)

fun MyProfileDto.toDraft() = ProfileDraft(
    name.orEmpty(), headline.orEmpty(), summary.orEmpty(), contactInformation?.phone.orEmpty(), contactInformation?.location.orEmpty(),
    contactInformation?.linkedinUrl.orEmpty(), contactInformation?.portfolioUrl.orEmpty(), skills, experience, education,
)

data class ProfileUi(val saving: Boolean = false, val saved: Boolean = false, val error: String? = null, val uploading: Boolean = false, val uploadError: String? = null, val resumes: List<ResumeDto> = emptyList(), val lastParsed: ResumeDto? = null, val openingResume: String? = null)

@HiltViewModel
class ProfileViewModel @Inject constructor(private val repo: HireFlowRepository) : RefreshingViewModel<MyProfileDto>(repo, "candidate") {
    val draft = MutableStateFlow(ProfileDraft())
    val ui = MutableStateFlow(ProfileUi())
    private var dirty = false
    init { refresh(); loadResumes() }
    override suspend fun fetch() = repo.profile().onSuccess { p ->
        if (!dirty) draft.value = p.toDraft()
    }
    private fun loadResumes() = viewModelScope.launch { repo.resumes().onSuccess { r -> ui.update { it.copy(resumes = r) } } }
    fun edit(change: (ProfileDraft) -> ProfileDraft) { dirty = true; draft.update(change); ui.update { it.copy(saved = false) } }
    fun save() {
        val d = draft.value
        if (webAddressError(d.linkedinUrl) != null || webAddressError(d.portfolioUrl) != null) {
            ui.update { it.copy(error = "Check the LinkedIn and portfolio addresses under Personal details.") }
            return
        }
        viewModelScope.launch {
            ui.update { it.copy(saving = true, error = null) }
            repo.updateProfile(d.toUpdate())
                .onSuccess { p -> dirty = false; _state.value = Load.Ready(p); ui.update { it.copy(saving = false, saved = true) } }
                .onFailure { e -> ui.update { it.copy(saving = false, error = e.appError().message) } }
        }
    }
    fun upload(resolver: ContentResolver, uri: Uri) {
        viewModelScope.launch {
            ui.update { it.copy(uploading = true, uploadError = null) }
            repo.uploadResume(resolver, uri)
                .onSuccess { r -> ui.update { it.copy(uploading = false, lastParsed = r) }; loadResumes(); refresh() }
                .onFailure { e -> ui.update { it.copy(uploading = false, uploadError = e.appError().message) } }
        }
    }
    /** Adds only skills the resume actually listed; the candidate still reviews and saves. */
    fun addParsedSkills() {
        val parsed = ui.value.lastParsed?.parsedData?.skills.orEmpty()
        edit { d -> d.copy(skills = (d.skills + parsed.filter { s -> d.skills.none { it.equals(s, true) } })) }
        ui.update { it.copy(lastParsed = null) }
    }
    fun dismissParsed() = ui.update { it.copy(lastParsed = null) }
    /** Opens one of the candidate's own files through a link that works for a few minutes. */
    fun openResume(id: String, open: (String) -> Unit) {
        if (ui.value.openingResume != null) return
        viewModelScope.launch {
            ui.update { it.copy(openingResume = id, uploadError = null) }
            repo.resumeLink(id).onSuccess(open).onFailure { e -> ui.update { it.copy(uploadError = e.appError().message) } }
            ui.update { it.copy(openingResume = null) }
        }
    }
    fun deleteResume(id: String) = viewModelScope.launch {
        repo.deleteResume(id).onSuccess { loadResumes(); refresh() }.onFailure { e -> ui.update { it.copy(uploadError = e.appError().message) } }
    }
    fun makeDefault(id: String) = viewModelScope.launch { repo.updateProfile(ProfileUpdate(resumeId = id)).onSuccess { loadResumes(); refresh() } }
}
