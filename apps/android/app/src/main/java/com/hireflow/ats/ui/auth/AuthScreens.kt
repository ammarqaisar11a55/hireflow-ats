package com.hireflow.ats.ui.auth

import android.net.Uri
import android.util.Patterns
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.hireflow.ats.data.remote.appError
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.ui.components.ButtonKind
import com.hireflow.ats.ui.components.ErrorState
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.HfTextField
import com.hireflow.ats.ui.components.StockCard
import com.hireflow.ats.ui.theme.Hf
import kotlinx.coroutines.launch

object AuthValidation {
    fun email(v: String): String? = when {
        v.isBlank() -> "Enter your email address"
        !Patterns.EMAIL_ADDRESS.matcher(v.trim()).matches() -> "Enter a valid email address, like name@example.com"
        else -> null
    }
    fun newPassword(v: String): String? = when {
        v.length < 10 -> "Use at least 10 characters"
        !v.any(Char::isLowerCase) -> "Include a lowercase letter"
        !v.any(Char::isUpperCase) -> "Include an uppercase letter"
        !v.any(Char::isDigit) -> "Include a number"
        else -> null
    }
}

private const val LOGIN_ROUTE = "login?email={email}&notice={notice}"

/**
 * Sign-in screens. [adding] is true when another account is being added while one stays signed in:
 * the screens then offer Cancel, and back returns to the current account.
 */
@Composable
fun AuthNav(auth: AuthRepository, adding: Boolean = false) {
    val nav = rememberNavController()
    val hasSaved = remember { auth.accounts.value.isNotEmpty() }
    val cancel: (() -> Unit)? = if (adding) auth::cancelAddingAccount else null
    // The NavHost handles back while it has screens to pop; on its first screen, back cancels adding.
    if (adding) BackHandler { auth.cancelAddingAccount() }
    NavHost(nav, startDestination = if (!adding && hasSaved) "accounts" else LOGIN_ROUTE, modifier = Modifier.background(Hf.colors.paper)) {
        composable("accounts") {
            AccountsScreen(
                auth,
                onAnother = { nav.navigate("login") },
                onNoneLeft = { if (nav.currentDestination?.route == "accounts") nav.navigate("login") { popUpTo("accounts") { inclusive = true } } },
                onSessionEnded = { email, message -> nav.navigate("login?email=${Uri.encode(email)}&notice=${Uri.encode(message)}") },
            )
        }
        composable(
            LOGIN_ROUTE,
            arguments = listOf(
                navArgument("email") { type = NavType.StringType; defaultValue = "" },
                navArgument("notice") { type = NavType.StringType; nullable = true; defaultValue = null },
            ),
        ) { entry ->
            val savedAccounts by auth.accounts.collectAsStateWithLifecycle()
            LoginScreen(
                auth,
                onRegister = { nav.navigate("register") },
                onForgot = { nav.navigate("forgot") },
                initialEmail = entry.arguments?.getString("email").orEmpty(),
                notice = entry.arguments?.getString("notice"),
                adding = adding,
                onCancel = cancel,
                onSavedAccounts = if (!adding && hasSaved && savedAccounts.isNotEmpty()) ({ nav.popBackStack("accounts", inclusive = false); Unit }) else null,
            )
        }
        composable("register") { RegisterScreen(auth, onBack = nav::popBackStack) }
        composable("forgot") { ForgotScreen(auth, onBack = nav::popBackStack) }
    }
}

@Composable
private fun AccountsScreen(auth: AuthRepository, onAnother: () -> Unit, onNoneLeft: () -> Unit, onSessionEnded: (String, String) -> Unit) {
    val accounts by auth.accounts.collectAsStateWithLifecycle()
    // The last saved account was removed here: continue to the normal sign-in form.
    LaunchedEffect(accounts.isEmpty()) { if (accounts.isEmpty()) onNoneLeft() }
    AuthFrame("Choose an account", "These accounts are still signed in on this phone.") {
        SavedAccountsList(auth, onSessionEnded)
        HfButton("Use another account", onAnother, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary)
    }
}

@Composable
private fun AuthFrame(title: String, subtitle: String, content: @Composable ColumnScope.() -> Unit) {
    val t = Hf.tokens
    Column(
        Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surface).statusBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(t.spaceLg),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Column(Modifier.widthIn(max = 440.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(t.spaceLg)) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
                androidx.compose.foundation.layout.Box(
                    Modifier.size(72.dp).clip(androidx.compose.foundation.shape.RoundedCornerShape(22.dp)).background(if (MaterialTheme.colorScheme.surface.luminance() > 0.5f) com.hireflow.ats.ui.theme.Web.Board else MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center,
                ) {
                    androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.hireflow.ats.R.drawable.ic_launcher_foreground), contentDescription = null, modifier = Modifier.size(72.dp))
                }
                Text("HireFlow", style = MaterialTheme.typography.headlineSmall)
            }
            StockCard {
                Text(title, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
                Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(t.space2xs))
                content()
            }
        }
    }
}

@Composable
fun LoginScreen(
    auth: AuthRepository,
    onRegister: () -> Unit,
    onForgot: () -> Unit,
    initialEmail: String = "",
    notice: String? = null,
    adding: Boolean = false,
    onCancel: (() -> Unit)? = null,
    onSavedAccounts: (() -> Unit)? = null,
) {
    val scope = rememberCoroutineScope()
    var email by rememberSaveable { mutableStateOf(initialEmail) }
    var password by rememberSaveable { mutableStateOf("") }
    var errors by rememberSaveable { mutableStateOf<Map<String, String>>(emptyMap()) }
    var busy by rememberSaveable { mutableStateOf(false) }
    var failure by rememberSaveable { mutableStateOf<String?>(null) }
    AuthFrame(
        if (adding) "Add an account" else "Sign in",
        if (adding) "Sign in to another HireFlow account. You stay signed in to this one and can switch between them." else "One account for HireFlow on the web and on Android.",
    ) {
        notice?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) }
        HfTextField(email, { email = it }, "Email", keyboardType = KeyboardType.Email, error = errors["email"])
        HfTextField(password, { password = it }, "Password", password = true, error = errors["password"])
        failure?.let { ErrorState(it, onRetry = null) }
        HfButton("Sign in", {
            val e = buildMap { AuthValidation.email(email)?.let { put("email", it) }; if (password.isBlank()) put("password", "Enter your password") }
            errors = e
            if (e.isEmpty()) scope.launch {
                busy = true; failure = null
                auth.login(email, password).onFailure { failure = it.appError().message }
                busy = false
            }
        }, Modifier.fillMaxWidth(), loading = busy)
        TextButton(onClick = onForgot, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Forgot your password?") }
        HfButton("Create a candidate account", onRegister, Modifier.fillMaxWidth(), kind = ButtonKind.Secondary)
        Text("HR staff join by invitation from their administrator.", style = MaterialTheme.typography.bodySmall, color = Hf.colors.muted)
        onSavedAccounts?.let { HfButton("Back to saved accounts", it, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet) }
        onCancel?.let { HfButton("Cancel", it, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet) }
        // The server address belongs to the phone, not one account: change it only when no one is signed in.
        if (!adding) ServerSetting()
    }
}

@Composable
fun RegisterScreen(auth: AuthRepository, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var errors by rememberSaveable { mutableStateOf<Map<String, String>>(emptyMap()) }
    var busy by rememberSaveable { mutableStateOf(false) }
    var failure by rememberSaveable { mutableStateOf<String?>(null) }
    AuthFrame("Create your account", "Apply for vacancies and follow each application from your phone.") {
        HfTextField(name, { name = it }, "Full name", error = errors["name"])
        HfTextField(email, { email = it }, "Email", keyboardType = KeyboardType.Email, error = errors["email"])
        HfTextField(password, { password = it }, "Password", password = true, error = errors["password"], help = "At least 10 characters with upper and lower case letters and a number.")
        failure?.let { ErrorState(it, onRetry = null) }
        HfButton("Create account", {
            val e = buildMap {
                if (name.trim().length < 2) put("name", "Enter your full name")
                AuthValidation.email(email)?.let { put("email", it) }
                AuthValidation.newPassword(password)?.let { put("password", it) }
            }
            errors = e
            if (e.isEmpty()) scope.launch {
                busy = true; failure = null
                auth.register(name, email, password).onFailure { failure = it.appError().message }
                busy = false
            }
        }, Modifier.fillMaxWidth(), loading = busy)
        HfButton("Back to sign in", onBack, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet)
    }
}

@Composable
fun ForgotScreen(auth: AuthRepository, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var email by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf<String?>(null) }
    var busy by rememberSaveable { mutableStateOf(false) }
    var done by rememberSaveable { mutableStateOf<String?>(null) }
    AuthFrame("Reset your password", "We email a link that works for one hour. Open it on any device to choose a new password.") {
        if (done != null) {
            Text(done!!, style = MaterialTheme.typography.bodyMedium, color = Hf.colors.success)
        } else {
            HfTextField(email, { email = it }, "Email", keyboardType = KeyboardType.Email, error = error)
            HfButton("Send reset link", {
                error = AuthValidation.email(email)
                if (error == null) scope.launch {
                    busy = true
                    auth.forgotPassword(email).onSuccess { done = it }.onFailure { error = it.appError().message }
                    busy = false
                }
            }, Modifier.fillMaxWidth(), loading = busy)
        }
        HfButton("Back to sign in", onBack, Modifier.fillMaxWidth(), kind = ButtonKind.Quiet)
    }
}
