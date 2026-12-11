package com.hireflow.ats.ui.staff

import com.hireflow.ats.data.remote.EducationInput
import com.hireflow.ats.data.remote.ExperienceInput
import com.hireflow.ats.data.remote.JobDto
import com.hireflow.ats.data.remote.JobInput
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * The vacancy form as typed, the same fields as the website's form. Lists are typed as text:
 * requirements one per line, skills and fields of study separated by commas or new lines.
 * The deadline is a calendar day; applications close at the end of it in the phone's timezone.
 */
data class VacancyForm(
    val title: String = "",
    val department: String = "",
    val location: String = "",
    val employmentType: String = "FULL_TIME",
    val workplaceType: String = "ONSITE",
    val openings: String = "1",
    val deadline: LocalDate? = null,
    val description: String = "",
    val requirements: String = "",
    val requiredSkills: String = "",
    val niceToHaveSkills: String = "",
    val minYears: String = "0",
    val experienceNotes: String = "",
    val minEducation: String = "NONE",
    val fieldsOfStudy: String = "",
    val allowReapplication: Boolean = false,
    val hiringManagers: Set<String> = emptySet(),
) {
    /** Field key to message, for the checks the API would otherwise reject. Empty when valid. */
    fun validate(today: LocalDate): Map<String, String> = buildMap {
        val t = title.trim()
        if (t.length < 3) put(TITLE, "Enter a job title of at least 3 characters")
        else if (t.length > 160) put(TITLE, "Keep the title under 160 characters")
        if (department.trim().length > 120) put(DEPARTMENT, "Keep the department under 120 characters")
        if (location.trim().length < 2) put(LOCATION, "Enter a location")
        val n = openings.trim().toIntOrNull()
        if (n == null || n < 1 || n > 500) put(OPENINGS, "Enter a whole number from 1 to 500")
        if (deadline != null && deadline.isBefore(today)) put(DEADLINE, "Choose today or a later day")
        val d = description.trim()
        if (d.length < 20) put(DESCRIPTION, "Describe the role in at least 20 characters")
        else if (d.length > 20_000) put(DESCRIPTION, "Keep the description under 20,000 characters")
        val reqs = lines(requirements)
        if (reqs.size > 40) put(REQUIREMENTS, "List at most 40 requirements")
        else if (reqs.any { it.length > 500 }) put(REQUIREMENTS, "Keep each requirement under 500 characters")
        skillsError(requiredSkills)?.let { put(REQUIRED_SKILLS, it) }
        skillsError(niceToHaveSkills)?.let { put(NICE_SKILLS, it) }
        val years = minYears.trim().ifEmpty { "0" }.toDoubleOrNull()
        if (years == null || years < 0 || years > 50) put(MIN_YEARS, "Enter years from 0 to 50")
        if (experienceNotes.trim().length > 1000) put(EXPERIENCE_NOTES, "Keep the notes under 1,000 characters")
        val fields = items(fieldsOfStudy)
        if (fields.size > 20 || fields.any { it.length > 120 }) put(FIELDS_OF_STUDY, "Up to 20 fields, each under 120 characters")
    }

    fun toInput(zone: ZoneId): JobInput = JobInput(
        title = title.trim(),
        department = department.trim(),
        description = description.trim(),
        requirements = lines(requirements),
        requiredSkills = items(requiredSkills),
        niceToHaveSkills = items(niceToHaveSkills),
        experienceRequirements = ExperienceInput(minYears.trim().ifEmpty { "0" }.toDouble(), experienceNotes.trim()),
        educationRequirements = EducationInput(minEducation, items(fieldsOfStudy)),
        location = location.trim(),
        workplaceType = workplaceType,
        employmentType = employmentType,
        openings = openings.trim().toInt(),
        // End of the chosen day in the phone's timezone, as on the website.
        deadline = deadline?.let { JsonPrimitive(it.atTime(23, 59, 59).atZone(zone).toInstant().toString()) } ?: JsonNull,
        allowReapplication = allowReapplication,
        assignedHiringManagers = hiringManagers.toList(),
    )

    companion object {
        const val TITLE = "title"
        const val DEPARTMENT = "department"
        const val LOCATION = "location"
        const val OPENINGS = "openings"
        const val DEADLINE = "deadline"
        const val DESCRIPTION = "description"
        const val REQUIREMENTS = "requirements"
        const val REQUIRED_SKILLS = "requiredSkills"
        const val NICE_SKILLS = "niceToHaveSkills"
        const val MIN_YEARS = "minYears"
        const val EXPERIENCE_NOTES = "experienceNotes"
        const val FIELDS_OF_STUDY = "fieldsOfStudy"

        val employmentTypes = listOf("FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "TEMPORARY")
        val workplaceTypes = listOf("ONSITE", "HYBRID", "REMOTE")
        val educationLevels = listOf("NONE", "HIGH_SCHOOL", "DIPLOMA", "BACHELOR", "MASTER", "DOCTORATE")

        fun from(job: JobDto, zone: ZoneId) = VacancyForm(
            title = job.title,
            department = job.department.orEmpty(),
            location = job.location,
            employmentType = job.employmentType,
            workplaceType = job.workplaceType,
            openings = job.openings.toString(),
            deadline = job.deadline?.let { runCatching { Instant.parse(it).atZone(zone).toLocalDate() }.getOrNull() },
            description = job.description,
            requirements = job.requirements.joinToString("\n"),
            requiredSkills = job.requiredSkills.joinToString(", "),
            niceToHaveSkills = job.niceToHaveSkills.joinToString(", "),
            minYears = job.experienceRequirements.minYears.let { if (it % 1.0 == 0.0) it.toInt().toString() else it.toString() },
            experienceNotes = job.experienceRequirements.description.orEmpty(),
            minEducation = job.educationRequirements.minLevel,
            fieldsOfStudy = job.educationRequirements.fieldsOfStudy.joinToString(", "),
            allowReapplication = job.allowReapplication,
            hiringManagers = job.assignedHiringManagers.map { it.id }.toSet(),
        )

        /** One entry per non-blank line. */
        fun lines(text: String): List<String> = text.lines().map { it.trim() }.filter { it.isNotEmpty() }

        /** Entries separated by commas or new lines, without repeats (ignoring case), as the API stores them. */
        fun items(text: String): List<String> =
            text.split(',', '\n').map { it.trim() }.filter { it.isNotEmpty() }.distinctBy { it.lowercase() }

        private fun skillsError(text: String): String? {
            val skills = items(text)
            return when {
                skills.size > 80 -> "List at most 80 skills"
                skills.any { it.length > 60 } -> "Keep each skill under 60 characters"
                else -> null
            }
        }
    }
}
