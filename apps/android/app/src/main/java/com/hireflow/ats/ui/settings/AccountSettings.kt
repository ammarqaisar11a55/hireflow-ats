package com.hireflow.ats.ui.settings

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.DeleteForever
import androidx.compose.material.icons.outlined.Password
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.ui.auth.AuthValidation
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.FormSheet
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.MetaText
import com.hireflow.ats.ui.components.StockCard
import kotlinx.coroutines.launch

/** What must be typed before an account is deleted, as on the website. */
const val DELETE_WORD = "DELETE"

/** Staff edit their name and job title here; candidates do that in Profile, platform admins have no such page. */
fun canEditOwnDetails(role: String) = role == "HR_ADMIN" || role == "RECRUITER" || role == "HIRING_MANAGER"

@Composable
fun AccountSettings(me: MeDto, auth: AuthRepository, onMessage: (String) -> Unit) {
    var sheet by rememberSaveable { mutableStateOf<String?>(null) } // "details" or "password"
    StockCard {
        if (canEditOwnDetails(me.role)) HfButton("Edit name and job title", { sheet = "details" }, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, icon = Icons.Outlined.Badge)
        HfButton("Change password", { sheet = "password" }, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary, icon = Icons.Outlined.Password)
    }
    when (sheet) {
        "details" -> DetailsSheet(me, auth, onDismiss = { sheet = null }, onDone = { sheet = null; onMessage("Your details were saved.") })
        "password" -> PasswordSheet(auth, onDismiss = { sheet = null }, onDone = { sheet = null; onMessage(it) })
    }
}

@Composable
private fun DetailsSheet(me: MeDto, auth: AuthRepository, onDismiss: () -> Unit, onDone: () -> Unit) {
    val scope = rememberCoroutineScope()
    var name by rememberSaveable { mutableStateOf(me.name) }
    var title by rememberSaveable { mutableStateOf(me.title.orEmpty()) }
    var nameError by rememberSaveable { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var failure by rememberSaveable { mutableStateOf<String?>(null) }
    FormSheet(
        title = "Your details", body = "Colleagues and candidates see your name on interviews and decisions.",
        confirm = "Save", busy = busy, error = failure, onDismiss = onDismiss,
        onConfirm = {
            nameError = if (name.trim().length < 2) "Enter your full name" else null
            if (nameError == null) scope.launch {
                busy = true; failure = null
                auth.updateOwnDetails(name, title).onSuccess { onDone() }.onFailure { failure = it.appError().message }
                busy = false
            }
        },
    ) {
        HfTextField(name, { name = it }, "Name", error = nameError)
        HfTextField(title, { title = it }, "Job title")
    }
}

@Composable
private fun PasswordSheet(auth: AuthRepository, onDismiss: () -> Unit, onDone: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    // Plain remember: a password is never written to saved instance state.
    var current by remember { mutableStateOf("") }
    var new by remember { mutableStateOf("") }
    var currentError by remember { mutableStateOf<String?>(null) }
    var newError by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var failure by remember { mutableStateOf<String?>(null) }
    FormSheet(
        title = "Change password", body = "This signs you out on the website and on every other device. You stay signed in here.",
        confirm = "Change password", busy = busy, error = failure, onDismiss = onDismiss,
        onConfirm = {
            currentError = if (current.isEmpty()) "Enter your current password" else null
            newError = AuthValidation.newPassword(new)
            if (currentError == null && newError == null) scope.launch {
                busy = true; failure = null
                auth.changePassword(current, new).onSuccess(onDone).onFailure {
                    val e = it.appError()
                    val wrongPassword = e.code == "INVALID_CREDENTIALS"
                    currentError = e.message.takeIf { wrongPassword }
                    failure = e.message.takeIf { !wrongPassword }
                }
                busy = false
            }
        },
    ) {
        HfTextField(current, { current = it; currentError = null }, "Current password", password = true, error = currentError)
        HfTextField(new, { new = it; newError = null }, "New password", password = true, error = newError, help = "At least 10 characters with upper and lower case letters and a number.")
    }
}

/** Candidates can close their account for good. It asks for a typed word, so a stray tap cannot do it. */
@Composable
fun DeleteAccountCard(auth: AuthRepository) {
    val scope = rememberCoroutineScope()
    var open by rememberSaveable { mutableStateOf(false) }
    var word by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var failure by rememberSaveable { mutableStateOf<String?>(null) }
    StockCard {
        MetaText("Removes your resumes and profile, withdraws open applications and closes the account. Hiring decisions already made stay in employers' records without your details.")
        HfButton("Delete my account", { word = ""; failure = null; open = true }, Modifier.fillMaxWidth(), kind = ButtonKind.Danger, icon = Icons.Outlined.DeleteForever)
    }
    if (open) FormSheet(
        title = "Delete your account permanently?", body = "This cannot be undone. Type $DELETE_WORD to confirm.",
        confirm = "Delete account", kind = ButtonKind.Danger, confirmEnabled = word == DELETE_WORD, busy = busy, error = failure, onDismiss = { open = false },
        onConfirm = {
            scope.launch {
                busy = true; failure = null
                auth.deleteAccount().onFailure { failure = it.appError().message }
                busy = false
            }
        },
    ) { HfTextField(word, { word = it }, "Confirmation") }
}
