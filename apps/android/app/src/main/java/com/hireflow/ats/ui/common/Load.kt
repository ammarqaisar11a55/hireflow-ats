package com.hireflow.ats.ui.common

import com.hireflow.ats.data.remote.AppError
import com.hireflow.ats.data.remote.appError
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The four states of every data region: loading, error, empty (decided by the screen) and ready. */
sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Ready<T>(val data: T, val refreshing: Boolean = false) : Load<T>
    data class Failed(val error: AppError) : Load<Nothing>
}

fun <T> Result<T>.toLoad(): Load<T> = fold({ Load.Ready(it) }, { Load.Failed(it.appError()) })

object Dates {
    private val zone get() = ZoneId.systemDefault()
    private val date = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.UK)
    private val dateTime = DateTimeFormatter.ofPattern("EEE d MMM, HH:mm", Locale.UK)
    fun date(iso: String?): String = iso?.let { runCatching { date.format(Instant.parse(it).atZone(zone)) }.getOrNull() } ?: "Not set"
    fun dateTime(iso: String?): String = iso?.let { runCatching { dateTime.format(Instant.parse(it).atZone(zone)) + " " + zone.id }.getOrNull() } ?: "Not set"
    private val weekdayTime = DateTimeFormatter.ofPattern("EEEE, HH:mm", Locale.UK)
    /** "Saturday, 11:00": the day and time beside a calendar tile that already shows the date. */
    fun weekdayTime(iso: String?): String = iso?.let { runCatching { weekdayTime.format(Instant.parse(it).atZone(zone)) }.getOrNull() } ?: "Not set"
    fun relative(iso: String?): String {
        val t = iso?.let { runCatching { Instant.parse(it) }.getOrNull() } ?: return ""
        val mins = (System.currentTimeMillis() - t.toEpochMilli()) / 60000
        return when {
            mins < 1 -> "just now"
            mins < 60 -> "$mins min ago"
            mins < 60 * 24 -> "${mins / 60} h ago"
            else -> "${mins / (60 * 24)} days ago"
        }
    }
}
