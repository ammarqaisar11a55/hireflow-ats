package com.hireflow.ats.ui.security

import android.content.Context
import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Fingerprint
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.hireflow.ats.ui.components.HfButton
import com.hireflow.ats.ui.components.IconBadge
import com.hireflow.ats.ui.theme.Hf

/**
 * Optional app lock: the system biometric prompt (fingerprint or face), with the phone's PIN, pattern or
 * password as the fallback. Nothing is stored by HireFlow; Android does the check.
 */
object AppLock {
    /** Android 11+ can offer biometrics and the device credential in one prompt. */
    private val authenticators: Int get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) BIOMETRIC_WEAK or DEVICE_CREDENTIAL else BIOMETRIC_WEAK

    fun isAvailable(context: Context): Boolean =
        BiometricManager.from(context).canAuthenticate(authenticators) == BiometricManager.BIOMETRIC_SUCCESS

    fun prompt(activity: FragmentActivity, onSuccess: () -> Unit, onError: (String) -> Unit = {}) {
        val callback = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = onSuccess()
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) = onError(errString.toString())
        }
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock HireFlow")
            .setSubtitle("Confirm it's you to see your recruitment data")
            .setAllowedAuthenticators(authenticators)
            .apply { if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) setNegativeButtonText("Cancel") }
            .build()
        BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), callback).authenticate(info)
    }
}

/** Shown over the app while it is locked; asks for the system prompt at once and again on request. */
@Composable
fun LockScreen(onUnlock: () -> Unit) {
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    LaunchedEffect(Unit) { onUnlock() }
    Surface(Modifier.fillMaxSize(), color = s.surface) {
        Column(Modifier.fillMaxSize().padding(t.spaceXl), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(t.spaceMd, Alignment.CenterVertically)) {
            IconBadge(Icons.Outlined.Fingerprint, s.primaryContainer, s.onPrimaryContainer, size = t.avatarLg + t.spaceLg)
            Text("HireFlow is locked", style = MaterialTheme.typography.headlineSmall)
            Text("Use your fingerprint, face or screen lock to continue.", style = MaterialTheme.typography.bodyLarge, color = s.onSurfaceVariant, textAlign = TextAlign.Center)
            HfButton("Unlock", onUnlock)
        }
    }
}
