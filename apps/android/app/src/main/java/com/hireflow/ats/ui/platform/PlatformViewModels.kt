package com.hireflow.ats.ui.platform

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import com.hireflow.ats.data.remote.AppError
import com.hireflow.ats.data.remote.HrAdminInviteRequest
import com.hireflow.ats.data.remote.PlatformOrganizationDetailDto
import com.hireflow.ats.data.remote.PlatformOrganizationDto
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.HireFlowRepository
import com.hireflow.ats.ui.candidate.RefreshingViewModel
import com.hireflow.ats.ui.common.Load
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

/** Field-level problems in the create and invite forms, plus a message for anything else. */
data class FormErrors(
    val orgName: String? = null,
    val adminName: String? = null,
    val adminEmail: String? = null,
    val general: String? = null,
) {
    val any get() = orgName != null || adminName != null || adminEmail != null || general != null
}

data class FormUi(val busy: Boolean = false, val errors: FormErrors = FormErrors())

private val EMAIL = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")

/** Client-side checks that mirror the API's rules, so a typo is caught before a round trip. */
internal fun validateAdmin(admin: HrAdminInviteRequest): FormErrors = FormErrors(
    adminName = if (admin.name.trim().length < 2) "Enter the HR admin's full name" else null,
    adminEmail = if (!EMAIL.matches(admin.email.trim())) "Enter a valid email address" else null,
)

/** Maps an API failure onto the form: a taken email belongs to the email field. */
internal fun AppError.toFormErrors(): FormErrors = when (code) {
    "EMAIL_TAKEN" -> FormErrors(adminEmail = "An account already uses this email.")
    "EMAIL_INVITED" -> FormErrors(adminEmail = message) // names the organization holding the open invitation
    "VALIDATION_ERROR" -> FormErrors(general = "Some details are not valid. Check the fields and try again.")
    else -> FormErrors(general = message)
}

@HiltViewModel
class OrganizationsViewModel @Inject constructor(private val repo: HireFlowRepository) :
    RefreshingViewModel<List<PlatformOrganizationDto>>(repo, "organization", "user") {
    val query = MutableStateFlow("")
    val form = MutableStateFlow(FormUi())

    init { refresh() }
    override suspend fun fetch() = repo.organizations(query.value)
    fun setQuery(q: String) { query.value = q }
    fun search() { _state.value = Load.Loading; refresh() }

    /** Creates the organization and invites its first HR admin in one step; [onDone] gets the new id. */
    fun create(name: String, timezone: String, blindScreening: Boolean, admin: HrAdminInviteRequest, onDone: (String) -> Unit) {
        val local = validateAdmin(admin).copy(orgName = if (name.trim().length < 2) "Enter at least 2 characters" else null)
        if (local.any) { form.value = FormUi(errors = local); return }
        viewModelScope.launch {
            form.value = FormUi(busy = true)
            repo.createOrganization(name, timezone, blindScreening, admin)
                .onSuccess { form.value = FormUi(); refresh(); onDone(it.id) }
                .onFailure { e -> form.value = FormUi(errors = e.appError().toFormErrors()) }
        }
    }

    fun clearForm() { form.value = FormUi() }
}

/** What the detail screen is doing right now, so only the button that was pressed shows progress. */
data class OrgActionUi(
    val busyId: String? = null,
    val message: String? = null,
    val error: String? = null,
    val invite: FormUi = FormUi(),
)

@HiltViewModel
class OrganizationDetailViewModel @Inject constructor(private val repo: HireFlowRepository, saved: SavedStateHandle) :
    RefreshingViewModel<PlatformOrganizationDetailDto>(repo, "organization", "user") {
    private val id: String = checkNotNull(saved["id"])
    val ui = MutableStateFlow(OrgActionUi())

    init { refresh() }
    override suspend fun fetch() = repo.organization(id)

    private fun act(actionId: String, done: String, call: suspend () -> Result<PlatformOrganizationDetailDto>, after: () -> Unit = {}) {
        viewModelScope.launch {
            ui.update { it.copy(busyId = actionId, error = null) }
            call()
                .onSuccess { org -> _state.value = Load.Ready(org); ui.update { it.copy(busyId = null, message = done) }; after() }
                .onFailure { e -> ui.update { it.copy(busyId = null, error = e.appError().message) } }
        }
    }

    fun invite(admin: HrAdminInviteRequest, onDone: () -> Unit) {
        val local = validateAdmin(admin)
        if (local.any) { ui.update { it.copy(invite = FormUi(errors = local)) }; return }
        viewModelScope.launch {
            ui.update { it.copy(invite = FormUi(busy = true)) }
            repo.inviteHrAdmin(id, admin)
                .onSuccess { org -> _state.value = Load.Ready(org); ui.update { it.copy(invite = FormUi(), message = "Invitation sent to ${admin.email.trim()}") }; onDone() }
                .onFailure { e -> ui.update { it.copy(invite = FormUi(errors = e.appError().toFormErrors())) } }
        }
    }

    fun resend(invitationId: String, email: String) = act(invitationId, "A new link was sent to $email. The earlier link no longer works.", { repo.resendInvitation(invitationId) })
    fun revoke(invitationId: String, email: String, onDone: () -> Unit) = act("revoke-$invitationId", "The invitation to $email was revoked.", { repo.revokeInvitation(invitationId) }, onDone)
    fun setActive(userId: String, name: String, active: Boolean, onDone: () -> Unit) =
        act("active-$userId", if (active) "$name can sign in again." else "$name was deactivated and signed out everywhere.", { repo.setHrAdminActive(userId, active) }, onDone)

    fun consumeMessage() = ui.update { it.copy(message = null) }
    fun clearActionError() = ui.update { it.copy(error = null) }
    fun clearInvite() = ui.update { it.copy(invite = FormUi()) }
}
