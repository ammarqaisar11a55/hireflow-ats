package com.hireflow.ats.ui.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.PersonOff
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Videocam
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import com.hireflow.ats.data.remote.InterviewDetailDto
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.DropdownField
import com.hireflow.ats.ui.components.FormSheet
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.InfoRow
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.openLink
import com.hireflow.ats.ui.theme.Hf
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset

/** The moment a typed day ("2026-12-20") and time ("11:00") stand for in [zone], or null if they are not valid. */
internal fun startInstant(date: String, time: String, zone: ZoneId): Instant? =
    runCatching { LocalDate.parse(date).atTime(LocalTime.parse(time)).atZone(zone).toInstant() }.getOrNull()

internal fun startError(start: Instant?, now: Instant): String? = when {
    start == null -> "Choose a valid date and time"
    start.isBefore(now) -> "Choose a time in the future"
    else -> null
}

/** Two buttons showing the chosen day and time; each opens its picker. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun DateTimeButtons(date: String, time: String, onDate: (String) -> Unit, onTime: (String) -> Unit) {
    var pickDate by rememberSaveable { mutableStateOf(false) }
    var pickTime by rememberSaveable { mutableStateOf(false) }
    Row(horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceXs)) {
        HfButton(date, { pickDate = true }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.CalendarMonth)
        HfButton(time, { pickTime = true }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.Schedule)
    }
    if (pickDate) {
        val s = rememberDatePickerState(initialSelectedDateMillis = LocalDate.parse(date).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
        DatePickerDialog(onDismissRequest = { pickDate = false }, confirmButton = {
            TextButton(onClick = { s.selectedDateMillis?.let { onDate(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString()) }; pickDate = false }) { Text("OK") }
        }) { DatePicker(state = s) }
    }
    if (pickTime) {
        val parts = time.split(":")
        val s = rememberTimePickerState(initialHour = parts[0].toInt(), initialMinute = parts[1].toInt(), is24Hour = true)
        AlertDialog(onDismissRequest = { pickTime = false }, title = { Text("Time") }, text = { TimePicker(state = s) }, confirmButton = {
            TextButton(onClick = { onTime("%02d:%02d".format(java.util.Locale.ROOT, s.hour, s.minute)); pickTime = false }) { Text("OK") }
        })
    }
}

/** Where the interview happens and what has changed since it was booked. */
@Composable
internal fun InterviewDetails(i: InterviewDetailDto, onLinkFailed: () -> Unit) {
    val context = LocalContext.current
    StockCard {
        MetaText(
            when (i.status) {
                "SCHEDULED" -> "Scheduled"
                "COMPLETED" -> "Completed"
                "NO_SHOW" -> "The candidate did not attend"
                "CANCELLED" -> "Cancelled" + (i.cancellationReason?.takeIf { it.isNotBlank() }?.let { ": $it" } ?: "")
                else -> i.status
            } + (i.scheduledBy?.let { ". Arranged by $it" } ?: ""),
        )
        i.location?.takeIf { it.isNotBlank() }?.let { InfoRow(Icons.Outlined.LocationOn, it) }
        val link = i.meetingUrl?.takeIf { it.isNotBlank() }
        if (link != null && i.status == "SCHEDULED") {
            HfButton("Join meeting", { if (!openLink(context, link)) onLinkFailed() }, Modifier.fillMaxWidth(), icon = Icons.Outlined.Videocam)
            MetaText(link, maxLines = 1)
        } else if (link == null && i.location.isNullOrBlank()) {
            MetaText("No meeting link or location was added.")
        }
        i.notes?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
        i.rescheduleHistory.forEach { r ->
            MetaText("Moved from ${Dates.dateTime(r.from)} to ${Dates.dateTime(r.to)}${r.reason?.takeIf { it.isNotBlank() }?.let { ": $it" } ?: ""}")
        }
    }
}

/** What can be done with a scheduled interview. Interviewers record the outcome; those who schedule can also move or cancel it. */
@Composable
internal fun InterviewActions(i: InterviewDetailDto, started: Boolean, busy: String?, onStatus: (String) -> Unit, onReschedule: () -> Unit, onCancel: () -> Unit) {
    val t = Hf.tokens
    val idle = busy == null
    Column(verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
        if (started) {
            HfButton("Mark interview completed", { onStatus("COMPLETED") }, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, enabled = idle, loading = busy == "COMPLETED", icon = Icons.Outlined.EventAvailable)
            HfButton("Candidate did not attend", { onStatus("NO_SHOW") }, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet, enabled = idle, loading = busy == "NO_SHOW", icon = Icons.Outlined.PersonOff)
        }
        if (i.canManage) {
            HfButton("Reschedule", onReschedule, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, enabled = idle, icon = Icons.Outlined.CalendarMonth)
            HfButton("Cancel interview", onCancel, Modifier.fillMaxWidth(), kind = ButtonKind.Danger, enabled = idle, icon = Icons.Outlined.EventBusy)
        }
    }
}

@Composable
internal fun RescheduleSheet(i: InterviewDetailDto, busy: Boolean, error: String?, onDismiss: () -> Unit, onSubmit: (scheduledAt: String, duration: Int, reason: String) -> Unit) {
    val zone = ZoneId.systemDefault()
    val start = runCatching { Instant.parse(i.scheduledAt).atZone(zone) }.getOrElse { Instant.now().atZone(zone) }
    var date by rememberSaveable { mutableStateOf(start.toLocalDate().toString()) }
    var time by rememberSaveable { mutableStateOf("%02d:%02d".format(java.util.Locale.ROOT, start.hour, start.minute)) }
    var duration by rememberSaveable { mutableStateOf(i.duration.toString()) }
    var reason by rememberSaveable { mutableStateOf("") }
    var localError by rememberSaveable { mutableStateOf<String?>(null) }
    FormSheet(
        title = "Reschedule interview", body = "The candidate and the panel are notified. Times are in this phone's timezone (${zone.id}).",
        confirm = "Reschedule", busy = busy, error = localError ?: error, onDismiss = onDismiss,
        onConfirm = {
            val at = startInstant(date, time, zone)
            localError = startError(at, Instant.now())
            if (localError == null && at != null) onSubmit(at.toString(), duration.toInt(), reason)
        },
    ) {
        DateTimeButtons(date, time, onDate = { date = it; localError = null }, onTime = { time = it; localError = null })
        // The current length stays available even when it is not one of the usual ones.
        val lengths = (listOf(30, 45, 60, 90, 120) + i.duration).distinct().sorted()
        DropdownField("Duration", duration, lengths.map { it.toString() to "$it minutes" }, { duration = it }, Modifier.fillMaxWidth())
        HfTextField(reason, { reason = it }, "Reason (optional)", singleLine = false, minLines = 2)
    }
}
