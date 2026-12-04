package com.hireflow.ats.domain

/** Labels and guidance mirroring the server's pipeline. The server enforces every transition. */
object Pipeline {
    val stages = listOf("APPLIED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW_SCHEDULED", "INTERVIEW_COMPLETED", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN")
    val decisions = setOf("OFFERED", "HIRED", "REJECTED")
    private val labels = mapOf(
        "APPLIED" to "Applied", "UNDER_REVIEW" to "Under review", "SHORTLISTED" to "Shortlisted",
        "INTERVIEW_SCHEDULED" to "Interview scheduled", "INTERVIEW_COMPLETED" to "Interview completed",
        "OFFERED" to "Offered", "HIRED" to "Hired", "REJECTED" to "Rejected", "WITHDRAWN" to "Withdrawn",
    )
    fun label(status: String) = labels[status] ?: status.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
    fun isClosed(status: String) = status in setOf("HIRED", "REJECTED", "WITHDRAWN")
    val activeFilter = "APPLIED,UNDER_REVIEW,SHORTLISTED,INTERVIEW_SCHEDULED,INTERVIEW_COMPLETED,OFFERED"
}

object Labels {
    fun employment(v: String) = mapOf("FULL_TIME" to "Full time", "PART_TIME" to "Part time", "CONTRACT" to "Contract", "INTERNSHIP" to "Internship", "TEMPORARY" to "Temporary")[v] ?: v
    fun workplace(v: String) = mapOf("ONSITE" to "On site", "HYBRID" to "Hybrid", "REMOTE" to "Remote")[v] ?: v
    fun interviewType(v: String) = mapOf("PHONE_SCREEN" to "Phone screen", "VIDEO" to "Video", "ONSITE" to "On site", "TECHNICAL" to "Technical", "PANEL" to "Panel", "HR" to "HR / competency")[v] ?: v
    fun role(v: String) = mapOf("PLATFORM_ADMIN" to "Platform admin", "HR_ADMIN" to "HR admin", "RECRUITER" to "Recruiter", "HIRING_MANAGER" to "Hiring manager", "CANDIDATE" to "Candidate")[v] ?: v
    fun education(v: String) = mapOf("NONE" to "No minimum", "HIGH_SCHOOL" to "High school", "DIPLOMA" to "Diploma", "BACHELOR" to "Bachelor's", "MASTER" to "Master's", "DOCTORATE" to "Doctorate")[v] ?: v
    val recommendations = listOf("ADVANCE" to "Advance to next stage", "HOLD" to "Hold for comparison", "DO_NOT_ADVANCE" to "Do not advance")
}
