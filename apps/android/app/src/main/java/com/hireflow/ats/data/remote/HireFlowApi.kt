package com.hireflow.ats.data.remote

import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

/** The same REST API the web app uses: one backend, one database, both clients. */
interface HireFlowApi {
    // Auth (X-Client-Type: android is added by AuthInterceptor, so refresh tokens come back in the body)
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): Envelope<SessionDto>
    @POST("auth/register") suspend fun register(@Body body: RegisterRequest): Envelope<SessionDto>
    @POST("auth/forgot-password") suspend fun forgotPassword(@Body body: EmailRequest): Envelope<MessageDto>
    @POST("auth/logout") suspend fun logout(@Body body: RefreshRequest)
    @POST("auth/resend-verification") suspend fun resendVerification(): Envelope<MessageDto>
    @POST("auth/change-password") suspend fun changePassword(@Body body: ChangePasswordRequest): Envelope<MessageDto>
    @GET("users/me") suspend fun me(): Envelope<MeDto>

    // Team, organization and audit log (staff)
    @GET("users") suspend fun staff(
        @Query("pageSize") pageSize: Int = 200, @Query("role") role: String? = null, @Query("includeInactive") includeInactive: String? = null,
    ): Paged<UserDto>
    @POST("users/invitations") suspend fun inviteStaff(@Body body: InviteStaffRequest)
    @PATCH("users/{id}") suspend fun updateUser(@Path("id") id: String, @Body body: UpdateUserRequest): Envelope<UserDto>
    @GET("organization") suspend fun myOrganization(): Envelope<Organization>
    @PATCH("organization") suspend fun updateOrganization(@Body body: OrganizationUpdate): Envelope<Organization>
    @GET("audit") suspend fun audit(@Query("action") action: String? = null, @Query("page") page: Int = 1, @Query("pageSize") pageSize: Int = 50): Paged<AuditEntryDto>

    // Jobs
    @GET("jobs") suspend fun jobs(
        @Query("q") q: String? = null, @Query("employmentType") employmentType: String? = null,
        @Query("workplaceType") workplaceType: String? = null, @Query("status") status: String? = null,
        @Query("page") page: Int = 1, @Query("pageSize") pageSize: Int = 30, @Query("sort") sort: String? = null,
    ): Paged<JobDto>
    @GET("jobs/{id}") suspend fun job(@Path("id") id: String): Envelope<JobDto>
    @POST("jobs") suspend fun createJob(@Body body: JobInput): Envelope<JobDto>
    @PATCH("jobs/{id}") suspend fun updateJob(@Path("id") id: String, @Body body: JobInput): Envelope<JobDto>
    /** [action] is publish, unpublish or archive. */
    @POST("jobs/{id}/{action}") suspend fun setJobStatus(@Path("id") id: String, @Path("action") action: String): Envelope<JobDto>
    /** Deletes a draft with no applications; anything with history is archived instead. */
    @DELETE("jobs/{id}") suspend fun deleteJob(@Path("id") id: String): Envelope<JobDeleteResult>

    // Applications
    @POST("applications") suspend fun apply(@Body body: ApplyRequest): Envelope<MyApplicationDetailDto>
    @GET("applications") suspend fun myApplications(@Query("status") status: String? = null, @Query("pageSize") pageSize: Int = 50): Paged<MyApplicationDto>
    @GET("applications/{id}") suspend fun myApplication(@Path("id") id: String): Envelope<MyApplicationDetailDto>
    @POST("applications/{id}/withdraw") suspend fun withdraw(@Path("id") id: String, @Body body: WithdrawRequest): Envelope<MyApplicationDetailDto>
    @GET("applications") suspend fun staffApplications(
        @Query("status") status: String? = null, @Query("jobId") jobId: String? = null, @Query("q") q: String? = null,
        @Query("sort") sort: String = "updated", @Query("pageSize") pageSize: Int = 50,
    ): Paged<ApplicationListItemDto>
    @GET("applications/{id}") suspend fun staffApplication(@Path("id") id: String): Envelope<StaffApplicationDetailDto>
    @PATCH("applications/{id}/status") suspend fun changeStatus(@Path("id") id: String, @Body body: StatusChangeRequest): Envelope<StaffApplicationDetailDto>
    @POST("applications/{id}/reveal-identity") suspend fun revealIdentity(@Path("id") id: String, @Body body: RevealRequest): Envelope<StaffApplicationDetailDto>
    @POST("applications/{id}/screening/recompute") suspend fun recomputeScreening(@Path("id") id: String): Envelope<StaffApplicationDetailDto>

    // Candidate profile and resumes
    @GET("candidates/me") suspend fun myProfile(): Envelope<MyProfileDto>
    @PATCH("candidates/me") suspend fun updateProfile(@Body body: ProfileUpdate): Envelope<MyProfileDto>
    @DELETE("candidates/me") suspend fun deleteMyAccount()
    @GET("candidates/{id}") suspend fun candidate(@Path("id") id: String): Envelope<CandidateDetailDto>
    @GET("resumes/mine") suspend fun myResumes(): Envelope<List<ResumeDto>>
    @Multipart @POST("resumes/upload") suspend fun uploadResume(@Part file: MultipartBody.Part, @Part("makeDefault") makeDefault: RequestBody): Envelope<ResumeDto>
    @DELETE("resumes/{id}") suspend fun deleteResume(@Path("id") id: String)
    @GET("resumes/{id}/download") suspend fun resumeDownload(@Path("id") id: String): Envelope<DownloadDto>

    // Interviews and evaluations
    @GET("interviews") suspend fun interviews(
        @Query("status") status: String? = null, @Query("mine") mine: String? = null, @Query("from") from: String? = null,
        @Query("pageSize") pageSize: Int = 50,
    ): Paged<InterviewListItemDto>
    @GET("interviews/{id}") suspend fun interview(@Path("id") id: String): Envelope<InterviewDetailDto>
    @POST("interviews") suspend fun scheduleInterview(@Body body: ScheduleInterviewRequest): Envelope<InterviewDetailDto>
    @PATCH("interviews/{id}") suspend fun updateInterview(@Path("id") id: String, @Body body: UpdateInterviewRequest): Envelope<InterviewDetailDto>
    @GET("evaluations") suspend fun evaluations(@Query("interviewId") interviewId: String): Envelope<List<EvaluationGroupDto>>
    @POST("evaluations") suspend fun createEvaluation(@Body body: EvaluationRequest): Envelope<EvaluationDto>
    @PATCH("evaluations/{id}") suspend fun updateEvaluation(@Path("id") id: String, @Body body: EvaluationRequest): Envelope<EvaluationDto>

    // Notifications and analytics
    @GET("notifications") suspend fun notifications(@Query("pageSize") pageSize: Int = 30, @Query("unreadOnly") unreadOnly: String? = null): Paged<NotificationDto>
    @PATCH("notifications/{id}/read") suspend fun markRead(@Path("id") id: String)
    @POST("notifications/read-all") suspend fun markAllRead()
    @GET("analytics/overview") suspend fun overview(): Envelope<OverviewDto>
    @GET("analytics/recruitment-pipeline") suspend fun pipeline(@Query("jobId") jobId: String? = null): Envelope<PipelineDto>
    @GET("analytics/hiring") suspend fun hiring(@Query("jobId") jobId: String? = null): Envelope<HiringDto>
    @GET("analytics/jobs") suspend fun jobStats(): Envelope<List<JobStatsDto>>

    // Platform administration (PLATFORM_ADMIN): organizations and their HR admins
    @GET("platform/organizations") suspend fun organizations(@Query("q") q: String? = null, @Query("pageSize") pageSize: Int = 100): Paged<PlatformOrganizationDto>
    @GET("platform/organizations/{id}") suspend fun organization(@Path("id") id: String): Envelope<PlatformOrganizationDetailDto>
    @POST("platform/organizations") suspend fun createOrganization(@Body body: CreateOrganizationRequest): Envelope<PlatformOrganizationDetailDto>
    @POST("platform/organizations/{id}/hr-admins") suspend fun inviteHrAdmin(@Path("id") id: String, @Body body: HrAdminInviteRequest): Envelope<PlatformOrganizationDetailDto>
    @POST("platform/invitations/{id}/resend") suspend fun resendInvitation(@Path("id") id: String): Envelope<PlatformOrganizationDetailDto>
    @DELETE("platform/invitations/{id}") suspend fun revokeInvitation(@Path("id") id: String): Envelope<PlatformOrganizationDetailDto>
    @PATCH("platform/hr-admins/{id}") suspend fun setHrAdminActive(@Path("id") id: String, @Body body: SetActiveRequest): Envelope<PlatformOrganizationDetailDto>
}

/** Refresh calls go through a bare client so they never recurse through the authenticator. */
interface AuthRefreshApi {
    @POST("auth/refresh") suspend fun refresh(@Body body: RefreshRequest): Envelope<SessionDto>
}
