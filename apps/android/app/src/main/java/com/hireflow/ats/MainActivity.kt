package com.hireflow.ats

import android.Manifest
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import com.hireflow.ats.data.local.AppPreferences
import com.hireflow.ats.data.remote.ChangeStream
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.data.repo.SessionState
import com.hireflow.ats.ui.navigation.HireFlowRoot
import com.hireflow.ats.ui.security.AppLock
import com.hireflow.ats.ui.security.LockScreen
import com.hireflow.ats.ui.theme.HireFlowTheme
import com.hireflow.ats.updater.PackageInstallerHelper
import com.hireflow.ats.updater.UpdateSheet
import com.hireflow.ats.updater.UpdateViewModel
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import javax.inject.Inject

/** FragmentActivity (a ComponentActivity) so the system biometric prompt can attach for the app lock. */
@AndroidEntryPoint
class MainActivity : FragmentActivity() {
    @Inject lateinit var auth: AuthRepository
    @Inject lateinit var changeStream: ChangeStream
    @Inject lateinit var prefs: AppPreferences
    private val updates: UpdateViewModel by viewModels()

    /** True until the app lock is passed; set again whenever the app leaves the foreground. */
    private var locked by mutableStateOf(true)

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        // Keep the splash until the saved session has been checked, so the first frame is the right screen.
        splash.setKeepOnScreenCondition { auth.state.value is SessionState.Restoring }
        lifecycleScope.launch { auth.restore() }
        lifecycleScope.launch { auth.sessionEvents.expired.collect { auth.onSessionExpired() } }
        // After an account switch the live-update stream must reconnect with the new account's token.
        lifecycleScope.launch {
            auth.state
                .map { (it as? SessionState.SignedIn)?.me?.id }
                .distinctUntilChanged()
                .drop(1)
                .collect { if (lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) changeStream.restart(lifecycleScope) }
        }

        lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onStart(owner: LifecycleOwner) {
                // Foreground: live sync on, and check for a stable release when one is due.
                changeStream.start(lifecycleScope)
                updates.checkIfDue()
            }
            override fun onResume(owner: LifecycleOwner) {
                // Back from "Install unknown apps" settings: continue the install if now allowed.
                updates.onReturnedFromSettings(this@MainActivity)
            }
            override fun onStop(owner: LifecycleOwner) {
                changeStream.stop()
                // Re-lock in the background, but not while the biometric prompt itself is showing.
                if (!isChangingConfigurations) locked = true
            }
        })

        setContent {
            val lockOn by prefs.appLock.collectAsStateWithLifecycle(false)
            val session by auth.state.collectAsStateWithLifecycle()
            // One light theme: dark status and navigation bar icons, whatever the phone's dark mode is.
            LaunchedEffect(Unit) {
                enableEdgeToEdge(
                    statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                    navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                )
            }
            HireFlowTheme {
                val notificationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
                LaunchedEffect(Unit) {
                    if (Build.VERSION.SDK_INT >= 33) notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
                val mustUnlock = lockOn && locked && (session is SessionState.SignedIn || session is SessionState.AddingAccount) && AppLock.isAvailable(this)
                if (mustUnlock) {
                    LockScreen(onUnlock = { AppLock.prompt(this, onSuccess = { locked = false }) })
                } else {
                    HireFlowRoot(auth = auth, updates = updates, syncState = changeStream.state)
                    val update by updates.state.collectAsStateWithLifecycle()
                    if (update.showSheet) {
                        UpdateSheet(
                            state = update,
                            onUpdate = updates::startDownload,
                            onInstall = { updates.install(this) { startActivity(PackageInstallerHelper.installPermissionIntent(this)) } },
                            onLater = updates::remindLater,
                            onRetry = updates::retry,
                            onDismiss = updates::dismiss,
                        )
                    }
                }
            }
        }
    }
}
