package com.hireflow.ats.data.repo

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns
import com.hireflow.ats.data.remote.ApplyRequest
import com.hireflow.ats.data.remote.ChangeStream
import com.hireflow.ats.data.remote.CreateOrganizationRequest
import com.hireflow.ats.data.remote.HrAdminInviteRequest
import com.hireflow.ats.data.remote.InviteStaffRequest
import com.hireflow.ats.data.remote.JobInput
import com.hireflow.ats.data.remote.OrganizationUpdate
import com.hireflow.ats.data.remote.RevealRequest
import com.hireflow.ats.data.remote.UpdateUserRequest
import com.hireflow.ats.data.remote.SetActiveRequest
import com.hireflow.ats.data.remote.EvaluationRequest
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.ProfileUpdate
import com.hireflow.ats.data.remote.ScheduleInterviewRequest
import com.hireflow.ats.data.remote.ScoreDto
import com.hireflow.ats.data.remote.StatusChangeRequest
import com.hireflow.ats.data.remote.UpdateInterviewRequest
import com.hireflow.ats.data.remote.WithdrawRequest
import com.hireflow.ats.data.remote.apiCall
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Every read and write goes to the shared backend. There is no separate Android store of
 * recruitment data: what the recruiter changes on the web is what this app reads next.
 */
@Singleton
class HireFlowRepository @Inject constructor(private val api: HireFlowApi, private val stream: ChangeStream) {

    /** Emits when the server reports a change to any of [resources], so screens can refetch. */
    fun changes(vararg resources: String): Flow<Unit> = stream.events.filter { it.resource in resources }.map { }

    // Candidate
    suspend fun jobs(q: String?, employmentType: String?, workplaceType: String?) = apiCall { api.jobs(q?.ifBlank { null }, employmentType, workplaceType).data }
    suspend fun job(id: String) = apiCall { api.job(id).data }
    suspend fun apply(jobId: String, resumeId: String?, coverLetter: String?) = apiCall { api.apply(ApplyRequest(jobId, resumeId, coverLetter?.ifBlank { null })).data }
    suspend fun myApplications(status: String? = null) = apiCall { api.myApplications(status).data }
    suspend fun myApplication(id: String) = apiCall { api.myApplication(id).data }
    suspend fun withdraw(id: String, reason: String?) = apiCall { api.withdraw(id, WithdrawRequest(reason?.ifBlank { null })).data }
    suspend fun profile() = apiCall { api.myProfile().data }
    suspend fun updateProfile(update: ProfileUpdate) = apiCall { api.updateProfile(update).data }
    suspend fun resumes() = apiCall { api.myResumes().data }
    suspend fun deleteResume(id: String) = apiCall { api.deleteResume(id) }
    suspend fun resumeLink(id: String) = apiCall { api.resumeDownload(id).data.url }

    suspend fun uploadResume(resolver: ContentResolver, uri: Uri) = apiCall {
        val name = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        } ?: "resume"
        val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: error("The file could not be read.")
        require(bytes.size <= 5 * 1024 * 1024) { "The file is larger than 5 MB." }
        val type = resolver.getType(uri) ?: "application/octet-stream"
        val part = MultipartBody.Part.createFormData("file", name, bytes.toRequestBody(type.toMediaType()))
        api.uploadResume(part, "true".toRequestBody("text/plain".toMediaType())).data
    }

    // Shared
    suspend fun interviews(status: String? = null, mine: Boolean = false, from: String? = null) = apiCall { api.interviews(status, if (mine) "true" else null, from).data }
    suspend fun notifications() = apiCall { api.notifications() }
    suspend fun markRead(id: String) = apiCall { api.markRead(id) }
    suspend fun markAllRead() = apiCall { api.markAllRead() }

    // Staff
    suspend fun overview() = apiCall { api.overview().data }
    suspend fun pipeline(jobId: String? = null) = apiCall { api.pipeline(jobId).data }
    suspend fun hiring(jobId: String? = null) = apiCall { api.hiring(jobId).data }
    suspend fun jobStats() = apiCall { api.jobStats().data }
    suspend fun staffJobs(q: String? = null, status: String? = null, employmentType: String? = null, sort: String? = null) =
        apiCall { api.jobs(q = q?.ifBlank { null }, status = status, employmentType = employmentType, sort = sort, pageSize = 100).data }
    /** Creates a vacancy (saved as a draft) when [id] is null, otherwise saves changes to it. */
    suspend fun saveJob(id: String?, input: JobInput) = apiCall { (if (id == null) api.createJob(input) else api.updateJob(id, input)).data }
    suspend fun setJobStatus(id: String, action: String) = apiCall { api.setJobStatus(id, action).data }
    suspend fun deleteJob(id: String) = apiCall { api.deleteJob(id).data }
    suspend fun hiringManagers() = apiCall { api.staff(role = "HIRING_MANAGER").data.filter { it.isActive } }
    suspend fun staffApplications(status: String? = null, q: String? = null, jobId: String? = null) = apiCall { api.staffApplications(status = status, jobId = jobId, q = q?.ifBlank { null }).data }
    /** Everyone who applied to one vacancy, best match first. The score orders the list; people decide. */
    suspend fun applicantsByMatch(jobId: String) = apiCall { api.staffApplications(jobId = jobId, sort = "match", pageSize = 200).data }
    suspend fun staffApplication(id: String) = apiCall { api.staffApplication(id).data }
    suspend fun changeStatus(id: String, status: String, reason: String?, version: Int) =
        apiCall { api.changeStatus(id, StatusChangeRequest(status, reason?.ifBlank { null }, version)).data }
    suspend fun revealIdentity(id: String, reason: String) = apiCall { api.revealIdentity(id, RevealRequest(reason.trim())).data }
    suspend fun recomputeScreening(id: String) = apiCall { api.recomputeScreening(id).data }
    suspend fun candidate(id: String) = apiCall { api.candidate(id).data }
    suspend fun staff() = apiCall { api.staff().data }
    suspend fun schedule(req: ScheduleInterviewRequest) = apiCall { api.scheduleInterview(req).data }
    suspend fun interview(id: String) = apiCall { api.interview(id).data }
    /** [status] is COMPLETED, NO_SHOW or CANCELLED. A reason for cancelling is shared with the candidate. */
    suspend fun setInterviewStatus(id: String, status: String, reason: String? = null) =
        apiCall { api.updateInterview(id, UpdateInterviewRequest(status = status, reason = reason?.ifBlank { null })).data }
    suspend fun rescheduleInterview(id: String, scheduledAt: String, duration: Int, reason: String?) =
        apiCall { api.updateInterview(id, UpdateInterviewRequest(scheduledAt = scheduledAt, duration = duration, reason = reason?.ifBlank { null })).data }
    suspend fun evaluations(interviewId: String) = apiCall { api.evaluations(interviewId).data.firstOrNull() }
    suspend fun saveEvaluation(interviewId: String, existingId: String?, scores: List<ScoreDto>, comments: String?, recommendation: String?, submit: Boolean) = apiCall {
        val body = EvaluationRequest(if (existingId == null) interviewId else null, scores, comments?.ifBlank { null }, recommendation, submit)
        if (existingId == null) api.createEvaluation(body).data else api.updateEvaluation(existingId, body).data
    }

    // Team, organization and audit log
    suspend fun team(includeInactive: Boolean) = apiCall { api.staff(includeInactive = if (includeInactive) "true" else null).data }
    suspend fun inviteStaff(name: String, email: String, role: String, title: String) =
        apiCall { api.inviteStaff(InviteStaffRequest(name.trim(), email.trim().lowercase(), role, title.trim().ifBlank { null })) }
    suspend fun updateUser(id: String, update: UpdateUserRequest) = apiCall { api.updateUser(id, update).data }
    suspend fun myOrganization() = apiCall { api.myOrganization().data }
    suspend fun updateOrganization(update: OrganizationUpdate) = apiCall { api.updateOrganization(update).data }
    suspend fun audit(action: String?, page: Int) = apiCall { api.audit(action?.ifBlank { null }, page) }

    // Platform administration
    suspend fun organizations(q: String? = null) = apiCall { api.organizations(q?.ifBlank { null }).data }
    suspend fun organization(id: String) = apiCall { api.organization(id).data }
    suspend fun createOrganization(name: String, timezone: String, blindScreening: Boolean, admin: HrAdminInviteRequest) =
        apiCall { api.createOrganization(CreateOrganizationRequest(name.trim(), timezone, blindScreening, admin.trimmed())).data }
    suspend fun inviteHrAdmin(orgId: String, admin: HrAdminInviteRequest) = apiCall { api.inviteHrAdmin(orgId, admin.trimmed()).data }
    suspend fun resendInvitation(id: String) = apiCall { api.resendInvitation(id).data }
    suspend fun revokeInvitation(id: String) = apiCall { api.revokeInvitation(id).data }
    suspend fun setHrAdminActive(userId: String, active: Boolean) = apiCall { api.setHrAdminActive(userId, SetActiveRequest(active)).data }

    private fun HrAdminInviteRequest.trimmed() = HrAdminInviteRequest(name.trim(), email.trim().lowercase(), title?.trim()?.ifBlank { null })
}
