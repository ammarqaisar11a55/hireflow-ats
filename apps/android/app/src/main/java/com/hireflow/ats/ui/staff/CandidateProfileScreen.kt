package com.hireflow.ats.ui.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hireflow.ats.data.remote.CandidateDetailDto
import com.hireflow.ats.domain.Labels
import com.hireflow.ats.ui.common.Dates
import com.hireflow.ats.ui.common.Load
import com.hireflow.ats.ui.components.Avatar
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.DateTile
import com.hireflow.ats.ui.components.ErrorState
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfScreen
import com.hireflow.ats.ui.components.InfoRow
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.NO_APP_FOR_LINK
import com.hireflow.ats.ui.components.SectionTitle
import com.hireflow.ats.ui.components.SkillChips
import com.hireflow.ats.ui.components.StatusChip
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.components.loadContent
import com.hireflow.ats.ui.components.openLink
import com.hireflow.ats.ui.theme.Hf
import com.hireflow.ats.updater.formatBytes
import kotlinx.coroutines.launch

/** Everything a candidate has shared with this organization: profile, resume, every application and interview. */
@Composable
fun CandidateProfileScreen(onBack: () -> Unit, onOpenApplication: (String) -> Unit, onOpenInterview: (String) -> Unit, vm: CandidateProfileViewModel = hiltViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val opening by vm.openingResume.collectAsStateWithLifecycle()
    val resumeError by vm.resumeError.collectAsStateWithLifecycle()
    val transient by vm.transientError.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val t = Hf.tokens
    LaunchedEffect(transient) { transient?.let { vm.clearError(); snackbar.showSnackbar(it) } }
    val open: (String) -> Unit = { url -> if (!openLink(context, url)) scope.launch { snackbar.showSnackbar(NO_APP_FOR_LINK) } }
    HfScreen("Candidate profile", onBack = onBack, refreshing = (state as? Load.Ready)?.refreshing == true, onRefresh = vm::refresh, snackbar = snackbar) {
        loadContent(state, vm::refresh) { c ->
            item {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceMd)) {
                    Avatar(c.displayName, size = 56.dp, hidden = c.blind)
                    Column(Modifier.weight(1f)) {
                        Text(c.displayName, style = MaterialTheme.typography.titleLarge)
                        c.headline?.takeIf { it.isNotBlank() }?.let { MetaText(it) }
                        c.referenceId?.let { MetaText("Reference $it") }
                    }
                }
            }
            if (c.blind) item { StockCard { InfoRow(Icons.Outlined.VisibilityOff, "Identity hidden: every application from this person is in blind screening. Open an application to reveal it, with a reason.") } }
            resumeError?.let { item { ErrorState(it, onRetry = null) } }
            if (!c.blind) item { ContactCard(c, open) }
            c.resume?.let { r ->
                item {
                    StockCard {
                        InfoRow(Icons.Outlined.Description, "${r.originalFilename}, ${formatBytes(r.fileSize)}")
                        HfButton("Open resume", { vm.openResume(r.id, open) }, small = true, kind = ButtonKind.Secondary, loading = opening)
                        MetaText("Opens through a private link that expires after a few minutes. Each opening is recorded.")
                    }
                }
            }
            item { SectionTitle("Applications") }
            items(c.applications, key = { "application-${it.id}" }) { a ->
                StockCard(onClick = { onOpenApplication(a.id) }) {
                    Text(a.job.title, style = MaterialTheme.typography.titleMedium)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                        StatusChip(a.status)
                        MetaText("Applied ${Dates.date(a.appliedAt)}" + (a.matchScore?.let { ", match $it" } ?: ""))
                    }
                }
            }
            item { SectionTitle("Interviews") }
            if (c.interviews.isEmpty()) item { MetaText("No interviews yet.") }
            items(c.interviews, key = { "interview-${it.id}" }) { i ->
                StockCard(onClick = { onOpenInterview(i.id) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(t.spaceMd), verticalAlignment = Alignment.CenterVertically) {
                        DateTile(i.scheduledAt)
                        Column(Modifier.weight(1f)) {
                            Text("Round ${i.round}: ${i.title ?: Labels.interviewType(i.interviewType)}", style = MaterialTheme.typography.titleMedium)
                            InfoRow(Icons.Outlined.Schedule, Dates.weekdayTime(i.scheduledAt))
                            MetaText("With ${i.interviewers.joinToString { it.name }}", maxLines = 2)
                        }
                    }
                }
            }
            item { SectionTitle("Profile") }
            item {
                StockCard {
                    c.summary?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                    Text("Skills", style = MaterialTheme.typography.titleSmall)
                    SkillChips(c.skills)
                    Text("Experience", style = MaterialTheme.typography.titleSmall)
                    if (c.experience.isEmpty()) MetaText("None listed.")
                    c.experience.forEach { e ->
                        Text("${e.title}, ${e.company}", style = MaterialTheme.typography.bodyLarge)
                        MetaText("${Dates.date(e.startDate)} to ${if (e.current) "present" else Dates.date(e.endDate)}")
                        e.description?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                    }
                    Text("Education", style = MaterialTheme.typography.titleSmall)
                    if (c.education.isEmpty()) MetaText("None listed.")
                    c.education.forEach { e ->
                        Text(e.degree?.ifBlank { null } ?: Labels.education(e.level), style = MaterialTheme.typography.bodyLarge)
                        MetaText(listOfNotNull(e.fieldOfStudy?.ifBlank { null }, e.institution.ifBlank { null }, e.endYear?.toString()).joinToString(", "))
                    }
                }
            }
        }
    }
}

@Composable
private fun ContactCard(c: CandidateDetailDto, open: (String) -> Unit) {
    val contact = c.contactInformation
    StockCard {
        c.email?.let { InfoRow(Icons.Outlined.Email, it) }
        contact?.phone?.takeIf { it.isNotBlank() }?.let { InfoRow(Icons.Outlined.Phone, it) }
        contact?.location?.takeIf { it.isNotBlank() }?.let { InfoRow(Icons.Outlined.LocationOn, it) }
        contact?.linkedinUrl?.takeIf { it.isNotBlank() }?.let { url -> HfButton("LinkedIn", { open(url) }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.Link) }
        contact?.portfolioUrl?.takeIf { it.isNotBlank() }?.let { url -> HfButton("Portfolio", { open(url) }, small = true, kind = ButtonKind.Secondary, icon = Icons.Outlined.Language) }
    }
}
