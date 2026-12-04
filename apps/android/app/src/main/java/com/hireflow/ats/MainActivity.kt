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
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.DefaultLifecycleObserver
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
            val mode by prefs.themeMode.collectAsStateWithLifecycle("SYSTEM")
            val dynamic by prefs.dynamicColor.collectAsStateWithLifecycle(false)
            val lockOn by prefs.appLock.collectAsStateWithLifecycle(false)
            val session by auth.state.collectAsStateWithLifecycle()
            val dark = when (mode) { "LIGHT" -> false; "DARK" -> true; else -> isSystemInDarkTheme() }
            // Status and navigation bar icons follow the app's theme, not only the phone's.
            LaunchedEffect(dark) {
                enableEdgeToEdge(
                    statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { dark },
                    navigationBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { dark },
                )
            }
            HireFlowTheme(dark = dark, dynamic = dynamic) {
                val notificationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
                LaunchedEffect(Unit) {
                    if (Build.VERSION.SDK_INT >= 33) notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
                val mustUnlock = lockOn && locked && session is SessionState.SignedIn && AppLock.isAvailable(this)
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
