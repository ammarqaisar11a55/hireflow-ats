package com.hireflow.ats.updater

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import java.io.File

/** Receives PackageInstaller results: shows the system confirmation, then reports and cleans up. */
class InstallResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION) return
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val file = intent.getStringExtra(EXTRA_FILE)?.let(::File)
        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirm = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_INTENT)
                if (confirm != null) {
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(confirm)
                    UpdateEvents.emit(InstallEvent.AwaitingConfirmation)
                } else {
                    UpdateEvents.emit(InstallEvent.Failed("Android did not show the install confirmation."))
                }
            }
            PackageInstaller.STATUS_SUCCESS -> {
                file?.delete()
                UpdateEvents.emit(InstallEvent.Installed)
            }
            PackageInstaller.STATUS_FAILURE_ABORTED -> UpdateEvents.emit(InstallEvent.Cancelled)
            else -> {
                file?.delete()
                val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
                UpdateEvents.emit(InstallEvent.Failed(describe(status, message)))
            }
        }
    }

    private fun describe(status: Int, message: String?) = when (status) {
        PackageInstaller.STATUS_FAILURE_BLOCKED -> "Installation was blocked by the device."
        PackageInstaller.STATUS_FAILURE_CONFLICT -> "The update conflicts with the installed app (different signing key)."
        PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> "This update is not compatible with your device."
        PackageInstaller.STATUS_FAILURE_INVALID -> "The update package is invalid."
        PackageInstaller.STATUS_FAILURE_STORAGE -> "There is not enough storage to install the update."
        else -> message ?: "The update could not be installed."
    }

    companion object {
        const val ACTION = "com.hireflow.ats.INSTALL_RESULT"
        const val EXTRA_FILE = "file"
    }
}

sealed interface InstallEvent {
    data object AwaitingConfirmation : InstallEvent
    data object Installed : InstallEvent
    data object Cancelled : InstallEvent
    data class Failed(val message: String) : InstallEvent
}

object UpdateEvents {
    private val _events = kotlinx.coroutines.flow.MutableSharedFlow<InstallEvent>(extraBufferCapacity = 8)
    val events: kotlinx.coroutines.flow.SharedFlow<InstallEvent> = _events
    fun emit(e: InstallEvent) { _events.tryEmit(e) }
}
