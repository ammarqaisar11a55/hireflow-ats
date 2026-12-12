package com.hireflow.ats.data.remote

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/* Wire models for the shared REST API (packages/contracts/openapi.yaml). Unknown fields are ignored. */

@Serializable data class Envelope<T>(val data: T)
@Serializable data class PageMeta(val page: Int = 1, val pageSize: Int = 20, val total: Int = 0, val totalPages: Int = 1, val unread: Int? = null)
@Serializable data class Paged<T>(val data: List<T> = emptyList(), val meta: PageMeta = PageMeta())
@Serializable data class ApiErrorBody(val error: ApiErrorDetail? = null)
@Serializable data class ApiErrorDetail(val code: String = "UNKNOWN", val message: String = "Something went wrong.", val details: JsonElement? = null)

@Serializable data class OrganizationSettings(val blindScreening: Boolean = false, val allowEvaluationVisibilityBeforeSubmit: Boolean = false)
@Serializable data class Organization(val id: String, val name: String, val timezone: String = "UTC", val settings: OrganizationSettings = OrganizationSettings())
@Serializable data class UserDto(
    val id: String, val name: String, val email: String, val role: String,
    val organizationId: String? = null, val title: String? = null, val isVerified: Boolean = false, val isActive: Boolean = true,
    val createdAt: String? = null, val lastLoginAt: String? = null,
)
@Serializable data class MeDto(
    val id: String, val name: String, val email: String, val role: String,
    val organizationId: String? = null, val title: String? = null, val isVerified: Boolean = false,
    val organization: Organization? = null,
)
@Serializable data class SessionDto(val user: UserDto, val accessToken: String, val accessTokenExpiresIn: Int = 900, val refreshToken: String? = null)
@Serializable data class LoginRequest(val email: String, val password: String)
@Serializable data class RegisterRequest(val name: String, val email: String, val password: String)
@Serializable data class RefreshRequest(val refreshToken: String)
@Serializable data class EmailRequest(val email: String)
@Serializable data class MessageDto(val message: String = "")
@Serializable data class ChangePasswordRequest(val currentPassword: String, val newPassword: String)

/* Team and organization settings (staff; only HR admins may change them). */
@Serializable data class InviteStaffRequest(val name: String, val email: String, val role: String, val title: String? = null)
/** Only the fields that are set are changed. */
@Serializable data class UpdateUserRequest(val name: String? = null, val title: String? = null, val role: String? = null, val isActive: Boolean? = null)
/** No defaults: switching a setting off must send `false`, which the app's JSON settings would leave out as a default. */
@Serializable data class OrganizationSettingsInput(val blindScreening: Boolean, val allowEvaluationVisibilityBeforeSubmit: Boolean)
@Serializable data class OrganizationUpdate(val name: String, val timezone: String, val settings: OrganizationSettingsInput)
@Serializable data class AuditActor(val id: String? = null, val name: String = "", val role: String? = null)
@Serializable data class AuditEntryDto(
    val id: String, val action: String, val resourceType: String = "", val resourceId: String? = null, val actor: AuditActor? = null,
    val actorRole: String? = null, val previousValues: JsonElement? = null, val newValues: JsonElement? = null, val timestamp: String,
)

@Serializable data class ExperienceReq(val minYears: Double = 0.0, val description: String? = null)
@Serializable data class EducationReq(val minLevel: String = "NONE", val fieldsOfStudy: List<String> = emptyList())
@Serializable data class MyApplicationRef(val id: String, val status: String)
@Serializable data class ManagerRef(val id: String, val name: String? = null)
@Serializable data class JobDto(
    val id: String, val title: String, val department: String? = null, val description: String = "",
    val requirements: List<String> = emptyList(), val requiredSkills: List<String> = emptyList(), val niceToHaveSkills: List<String> = emptyList(),
    val experienceRequirements: ExperienceReq = ExperienceReq(), val educationRequirements: EducationReq = EducationReq(),
    val location: String = "", val workplaceType: String = "ONSITE", val employmentType: String = "FULL_TIME",
    val openings: Int = 1, val deadline: String? = null, val status: String = "PUBLISHED", val isOpen: Boolean = true,
    val organizationName: String? = null, val applicationCount: Int? = null, val activeApplicationCount: Int? = null,
    val myApplication: MyApplicationRef? = null, val assignedHiringManagers: List<ManagerRef> = emptyList(),
    val pipeline: Map<String, Int> = emptyMap(),
    val allowReapplication: Boolean = false,
)

/**
 * Body for creating or editing a vacancy. No field has a default, so every field is always sent:
 * an emptied list or note really clears the stored value on edit. [deadline] is an ISO instant or
 * JSON null (no deadline).
 */
@Serializable data class JobInput(
    val title: String, val department: String, val description: String,
    val requirements: List<String>, val requiredSkills: List<String>, val niceToHaveSkills: List<String>,
    val experienceRequirements: ExperienceInput, val educationRequirements: EducationInput,
    val location: String, val workplaceType: String, val employmentType: String, val openings: Int,
    val deadline: JsonElement, val allowReapplication: Boolean, val assignedHiringManagers: List<String>,
)
@Serializable data class ExperienceInput(val minYears: Double, val description: String)
@Serializable data class EducationInput(val minLevel: String, val fieldsOfStudy: List<String>)
@Serializable data class JobDeleteResult(val deleted: Boolean = false, val archived: Boolean = false)

@Serializable data class ApplyRequest(val jobId: String, val resumeId: String? = null, val coverLetter: String? = null)
@Serializable data class JobRef(val id: String, val title: String, val location: String? = null, val employmentType: String? = null, val workplaceType: String? = null, val organizationName: String? = null, val department: String? = null, val timezone: String? = null)
@Serializable data class InterviewRef(val id: String, val scheduledAt: String, val duration: Int = 60, val interviewType: String = "VIDEO")
@Serializable data class MyApplicationDto(
    val id: String, val status: String, val statusLabel: String = "", val appliedAt: String, val updatedAt: String,
    val canWithdraw: Boolean = false, val job: JobRef, val nextInterview: InterviewRef? = null,
)
@Serializable data class HistoryItem(val from: String? = null, val to: String, val at: String, val label: String? = null, val reason: String? = null, val automatic: Boolean = false)
@Serializable data class PersonRef(val id: String? = null, val name: String)
@Serializable data class InterviewBrief(
    val id: String, val round: Int = 1, val title: String? = null, val scheduledAt: String, val duration: Int = 60,
    val interviewType: String = "VIDEO", val location: String? = null, val meetingUrl: String? = null, val status: String = "SCHEDULED",
    val interviewers: List<PersonRef> = emptyList(), val submittedEvaluations: Int = 0,
)
@Serializable data class MyApplicationDetailDto(
    val id: String, val status: String, val statusLabel: String = "", val appliedAt: String, val updatedAt: String,
    val canWithdraw: Boolean = false, val coverLetter: String? = null, val job: JobRef,
    val statusHistory: List<HistoryItem> = emptyList(), val interviews: List<InterviewBrief> = emptyList(),
)
@Serializable data class WithdrawRequest(val reason: String? = null)

@Serializable data class CandidateBrief(
    val id: String, val referenceId: String? = null, val displayName: String = "Candidate", val name: String? = null,
    val email: String? = null, val headline: String? = null, val skills: List<String> = emptyList(), val blind: Boolean = false,
)
@Serializable data class ApplicationListItemDto(
    val id: String, val status: String, val version: Int = 0, val appliedAt: String, val updatedAt: String,
    val job: JobRef, val candidate: CandidateBrief? = null, val matchScore: Int? = null, val nextInterviewAt: String? = null, val blind: Boolean = false,
)
@Serializable data class SkillsBreakdown(val score: Int = 0, val matched: List<String> = emptyList(), val missing: List<String> = emptyList(), val niceToHaveMatched: List<String> = emptyList())
@Serializable data class ExperienceBreakdown(val score: Int = 0, val candidateYears: Double = 0.0, val requiredYears: Double = 0.0)
@Serializable data class EducationBreakdown(val score: Int = 0, val candidateLevel: String = "NONE", val requiredLevel: String = "NONE")
@Serializable data class Breakdown(val skills: SkillsBreakdown = SkillsBreakdown(), val experience: ExperienceBreakdown = ExperienceBreakdown(), val education: EducationBreakdown = EducationBreakdown())
@Serializable data class MatchDto(val score: Int = 0, val breakdown: Breakdown = Breakdown(), val explanation: List<String> = emptyList(), val disclaimer: String = "")
@Serializable data class ExperienceDto(val id: String? = null, val company: String = "", val title: String = "", val location: String? = null, val startDate: String? = null, val endDate: String? = null, val current: Boolean = false, val description: String? = null)
@Serializable data class EducationDto(val id: String? = null, val institution: String = "", val degree: String? = null, val fieldOfStudy: String? = null, val level: String = "BACHELOR", val startYear: Int? = null, val endYear: Int? = null)
@Serializable data class ContactDto(val phone: String? = null, val location: String? = null, val linkedinUrl: String? = null, val portfolioUrl: String? = null)
@Serializable data class CandidateDto(
    val id: String, val referenceId: String? = null, val blind: Boolean = false, val displayName: String = "Candidate",
    val name: String? = null, val email: String? = null, val headline: String? = null, val summary: String? = null,
    val skills: List<String> = emptyList(), val experience: List<ExperienceDto> = emptyList(), val education: List<EducationDto> = emptyList(),
    val contactInformation: ContactDto? = null, val resumeId: String? = null,
)
/** A candidate across all their applications to this organization, as on the website's candidate page. */
@Serializable data class CandidateApplicationRef(val id: String, val job: JobRef, val status: String, val appliedAt: String, val matchScore: Int? = null)
@Serializable data class CandidateDetailDto(
    val id: String, val referenceId: String? = null, val blind: Boolean = false, val displayName: String = "Candidate",
    val email: String? = null, val headline: String? = null, val summary: String? = null,
    val skills: List<String> = emptyList(), val experience: List<ExperienceDto> = emptyList(), val education: List<EducationDto> = emptyList(),
    val contactInformation: ContactDto? = null, val resume: ResumeDto? = null,
    val applications: List<CandidateApplicationRef> = emptyList(), val interviews: List<InterviewBrief> = emptyList(),
)
@Serializable data class IdentityReveal(val revealed: Boolean = false, val revealedAt: String? = null, val revealedBy: String? = null, val reason: String? = null)
@Serializable data class RevealRequest(val reason: String)
@Serializable data class ApplicationAnswer(val question: String = "", val answer: String = "")
@Serializable data class DecisionDto(val outcome: String, val decidedAt: String? = null, val decidedBy: String? = null, val justification: String? = null)
@Serializable data class StaffApplicationDetailDto(
    val id: String, val status: String, val statusLabel: String = "", val version: Int = 0, val appliedAt: String, val updatedAt: String,
    val blind: Boolean = false, val job: JobRef, val candidate: CandidateDto? = null, val screening: MatchDto? = null,
    val statusHistory: List<HistoryItem> = emptyList(), val decision: DecisionDto? = null, val interviews: List<InterviewBrief> = emptyList(),
    val allowedTransitions: List<String> = emptyList(), val coverLetter: String? = null, val answers: List<ApplicationAnswer> = emptyList(),
    val resumeId: String? = null, val resumeHidden: Boolean = false, val identityReveal: IdentityReveal = IdentityReveal(),
)
@Serializable data class StatusChangeRequest(val status: String, val reason: String? = null, val expectedVersion: Int? = null)

@Serializable data class InterviewListItemDto(
    val id: String, val applicationId: String, val job: JobRef, val candidateName: String? = null, val round: Int = 1, val title: String? = null,
    val scheduledAt: String, val duration: Int = 60, val interviewType: String = "VIDEO", val location: String? = null, val meetingUrl: String? = null,
    val status: String = "SCHEDULED", val interviewers: List<PersonRef> = emptyList(), val isInterviewer: Boolean = false,
    val myEvaluationStatus: String? = null, val submittedEvaluations: Int = 0,
)
@Serializable data class Criterion(val key: String, val label: String, val description: String? = null)
@Serializable data class MyEvaluationRef(val id: String, val status: String)
@Serializable data class InterviewDetailDto(
    val id: String, val applicationId: String, val job: JobRef, val round: Int = 1, val title: String? = null, val scheduledAt: String,
    val duration: Int = 60, val interviewType: String = "VIDEO", val location: String? = null, val meetingUrl: String? = null, val status: String = "SCHEDULED",
    val interviewers: List<PersonRef> = emptyList(), val questions: List<String> = emptyList(), val criteria: List<Criterion> = emptyList(),
    val candidate: CandidateDto? = null, val isInterviewer: Boolean = false, val canManage: Boolean = false, val myEvaluation: MyEvaluationRef? = null,
    val notes: String? = null, val cancellationReason: String? = null, val scheduledBy: String? = null, val rescheduleHistory: List<RescheduleDto> = emptyList(),
)
@Serializable data class RescheduleDto(val from: String, val to: String, val reason: String? = null)
@Serializable data class ScheduleInterviewRequest(
    val applicationId: String, val interviewers: List<String>, val scheduledAt: String, val duration: Int, val interviewType: String,
    val meetingUrl: String? = null, val location: String? = null, val questions: List<String> = emptyList(),
)
@Serializable data class UpdateInterviewRequest(val status: String? = null, val reason: String? = null, val scheduledAt: String? = null, val duration: Int? = null)
@Serializable data class ScoreDto(val criterionKey: String, val score: Int, val comment: String? = null)
@Serializable data class EvaluationDto(
    val id: String, val interviewId: String, val interviewer: PersonRef, val scores: List<ScoreDto> = emptyList(), val comments: String? = null,
    val recommendation: String? = null, val status: String = "DRAFT", val overallScore: Double? = null,
)
@Serializable data class EvaluationGroupDto(
    val interviewId: String, val round: Int = 1, val canViewOthers: Boolean = false, val hiddenCount: Int = 0,
    val mine: EvaluationDto? = null, val evaluations: List<EvaluationDto> = emptyList(), val criteria: List<Criterion> = emptyList(),
)
@Serializable data class EvaluationRequest(val interviewId: String? = null, val scores: List<ScoreDto>, val comments: String? = null, val recommendation: String? = null, val submit: Boolean)

@Serializable data class ResumeDto(val id: String, val originalFilename: String, val fileSize: Long = 0, val uploadedAt: String? = null, val parseStatus: String = "PARSED", val isDefault: Boolean = false, val parsedData: ParsedResumeDto = ParsedResumeDto())
@Serializable data class ParsedResumeDto(val skills: List<String> = emptyList(), val phone: String? = null, val warnings: List<String> = emptyList())
@Serializable data class CompletenessCheck(val key: String, val label: String, val done: Boolean)
@Serializable data class Completeness(val percent: Int = 0, val checks: List<CompletenessCheck> = emptyList())
@Serializable data class MyProfileDto(
    val id: String, val referenceId: String? = null, val name: String? = null, val email: String? = null, val headline: String? = null, val summary: String? = null,
    val skills: List<String> = emptyList(), val experience: List<ExperienceDto> = emptyList(), val education: List<EducationDto> = emptyList(),
    val contactInformation: ContactDto? = null, val resume: ResumeDto? = null, val completeness: Completeness = Completeness(), val isVerified: Boolean? = null,
)
@Serializable data class ProfileUpdate(
    val name: String? = null, val headline: String? = null, val summary: String? = null, val skills: List<String>? = null,
    val experience: List<ExperienceDto>? = null, val education: List<EducationDto>? = null, val contactInformation: ContactDto? = null, val resumeId: String? = null,
)
@Serializable data class DownloadDto(val url: String, val expiresIn: Int = 300, val filename: String = "resume")

@Serializable data class NotificationDto(val id: String, val title: String, val message: String, val type: String = "SYSTEM", val link: String? = null, val isRead: Boolean = false, val createdAt: String)
@Serializable data class OverviewDto(
    val activeJobs: Int = 0, val totalApplications: Int = 0, val awaitingReview: Int = 0, val shortlisted: Int = 0,
    val scheduledInterviews: Int = 0, val completedInterviews: Int = 0, val offers: Int = 0, val hired: Int = 0,
)
@Serializable data class StageCount(val status: String, val label: String, val count: Int, val share: Double = 0.0)
@Serializable data class PipelineDto(val total: Int = 0, val stages: List<StageCount> = emptyList())
/* A rate or duration is null when there is nothing to calculate it from; that is shown as "No data", never as 0. */
@Serializable data class HiringTotals(val applications: Int = 0, val reachedShortlist: Int = 0, val reachedOffer: Int = 0, val hired: Int = 0)
@Serializable data class HiringRates(val shortlistingRate: Double? = null, val offerAcceptanceRate: Double? = null, val interviewCompletionRate: Double? = null)
@Serializable data class InterviewTotals(val completed: Int = 0, val noShow: Int = 0)
@Serializable data class StageDuration(val label: String, val averageDays: Double? = null, val sample: Int = 0)
@Serializable data class TimeToHire(val medianDays: Double? = null, val sample: Int = 0)
@Serializable data class WeekCount(val week: String, val count: Int)
@Serializable data class HiringDto(
    val totals: HiringTotals = HiringTotals(), val rates: HiringRates = HiringRates(), val interviews: InterviewTotals = InterviewTotals(),
    val stageDurations: List<StageDuration> = emptyList(), val timeToHire: TimeToHire = TimeToHire(), val applicationsPerWeek: List<WeekCount> = emptyList(),
)
@Serializable data class JobStatsDto(
    val jobId: String, val title: String, val department: String? = null, val status: String = "PUBLISHED", val openings: Int = 1,
    val applications: Int = 0, val inProgress: Int = 0, val hired: Int = 0, val shortlistingRate: Double? = null, val byStatus: Map<String, Int> = emptyMap(),
)

/* Platform administration (PLATFORM_ADMIN only): organizations and their HR admins. Counts only, never recruitment data. */
@Serializable data class HrAdminHealth(val active: Int = 0, val inactive: Int = 0, val pendingInvitations: Int = 0)
@Serializable data class PlatformOrganizationDto(
    val id: String, val name: String, val slug: String = "", val timezone: String = "UTC", val blindScreening: Boolean = false,
    val createdAt: String? = null, val hrAdmins: HrAdminHealth = HrAdminHealth(), val otherStaff: Int = 0, val openVacancies: Int = 0, val applications: Int = 0,
)
@Serializable data class HrAdminDto(
    val id: String, val name: String, val email: String, val role: String = "HR_ADMIN", val title: String? = null,
    val isVerified: Boolean = false, val isActive: Boolean = true, val createdAt: String? = null, val lastLoginAt: String? = null,
)
@Serializable data class HrInvitationDto(
    val id: String, val email: String = "", val name: String? = null, val invitedAt: String? = null, val expiresAt: String? = null,
    val status: String = "PENDING", val invitedBy: String? = null,
)
@Serializable data class OrganizationCounts(val otherStaff: Int = 0, val openVacancies: Int = 0, val applications: Int = 0)
@Serializable data class PlatformOrganizationDetailDto(
    val id: String, val name: String, val slug: String = "", val timezone: String = "UTC", val blindScreening: Boolean = false,
    val createdAt: String? = null, val hrAdmins: List<HrAdminDto> = emptyList(), val invitations: List<HrInvitationDto> = emptyList(),
    val counts: OrganizationCounts = OrganizationCounts(),
)
@Serializable data class HrAdminInviteRequest(val name: String, val email: String, val title: String? = null)
@Serializable data class CreateOrganizationRequest(val name: String, val timezone: String, val blindScreening: Boolean, val firstAdmin: HrAdminInviteRequest)
@Serializable data class SetActiveRequest(val isActive: Boolean)
