package com.hireflow.ats.ui.auth

import android.util.Patterns
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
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

@Composable
fun AuthNav(auth: AuthRepository) {
    val nav = rememberNavController()
    NavHost(nav, startDestination = "login", modifier = Modifier.background(Hf.colors.paper)) {
        composable("login") { LoginScreen(auth, onRegister = { nav.navigate("register") }, onForgot = { nav.navigate("forgot") }) }
        composable("register") { RegisterScreen(auth, onBack = nav::popBackStack) }
        composable("forgot") { ForgotScreen(auth, onBack = nav::popBackStack) }
    }
}

@Composable
private fun AuthFrame(title: String, subtitle: String, content: @Composable ColumnScope.() -> Unit) {
    val t = Hf.tokens
    Column(
        Modifier.fillMaxSize().background(Hf.colors.paper).statusBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(t.spaceLg),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Column(Modifier.widthIn(max = 440.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(t.spaceLg)) {
            Text("HireFlow", style = MaterialTheme.typography.titleLarge)
            StockCard {
                Text(title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
                Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = Hf.colors.muted)
                content()
            }
        }
    }
}

@Composable
fun LoginScreen(auth: AuthRepository, onRegister: () -> Unit, onForgot: () -> Unit) {
    val scope = rememberCoroutineScope()
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var errors by rememberSaveable { mutableStateOf<Map<String, String>>(emptyMap()) }
    var busy by rememberSaveable { mutableStateOf(false) }
    var failure by rememberSaveable { mutableStateOf<String?>(null) }
    AuthFrame("Sign in", "One account for HireFlow on the web and on Android.") {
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
