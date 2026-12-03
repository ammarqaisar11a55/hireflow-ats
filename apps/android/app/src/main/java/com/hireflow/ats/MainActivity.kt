package com.hireflow.ats

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import com.hireflow.ats.data.remote.ChangeStream
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.ui.navigation.HireFlowRoot
import com.hireflow.ats.ui.theme.HireFlowTheme
import com.hireflow.ats.updater.PackageInstallerHelper
import com.hireflow.ats.updater.UpdateSheet
import com.hireflow.ats.updater.UpdateViewModel
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var auth: AuthRepository
    @Inject lateinit var changeStream: ChangeStream
    private val updates: UpdateViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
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
            override fun onStop(owner: LifecycleOwner) = changeStream.stop()
        })

        setContent {
            HireFlowTheme {
                val notificationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
                LaunchedEffect(Unit) {
                    if (Build.VERSION.SDK_INT >= 33) notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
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
