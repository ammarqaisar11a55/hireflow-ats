package com.hireflow.ats.updater

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.AppPreferences
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.util.concurrent.TimeUnit
import javax.inject.Inject

enum class UpdatePhase { Idle, Checking, UpToDate, Available, Downloading, Verifying, ReadyToInstall, NeedsPermission, Installing, AwaitingConfirmation, Failed }

data class UpdateUiState(
    val phase: UpdatePhase = UpdatePhase.Idle,
    val info: UpdateInfo? = null,
    val progress: Int = 0,
    val error: String? = null,
    val showSheet: Boolean = false,
    val lastCheckedMs: Long = 0,
    val installedVersion: String = BuildConfig.VERSION_NAME,
    val file: String? = null,
)

@HiltViewModel
class UpdateViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val checker: UpdateChecker,
    private val prefs: AppPreferences,
) : ViewModel() {
    private val workManager = WorkManager.getInstance(context)
    private val _state = MutableStateFlow(UpdateUiState())
    val state: StateFlow<UpdateUiState> = _state

    init {
        viewModelScope.launch { prefs.lastUpdateCheckMs.collect { ms -> _state.update { it.copy(lastCheckedMs = ms) } } }
        viewModelScope.launch {
            workManager.getWorkInfosForUniqueWorkFlow(UpdateDownloadWorker.UNIQUE_NAME).collect { infos -> infos.lastOrNull()?.let(::onWork) }
        }
        viewModelScope.launch {
            UpdateEvents.events.collect { e ->
                when (e) {
                    InstallEvent.AwaitingConfirmation -> _state.update { it.copy(phase = UpdatePhase.AwaitingConfirmation) }
                    InstallEvent.Installed -> _state.update { it.copy(phase = UpdatePhase.UpToDate, showSheet = false) }
                    InstallEvent.Cancelled -> _state.update { it.copy(phase = UpdatePhase.ReadyToInstall, error = "Installation was cancelled. You can install whenever you are ready.") }
                    is InstallEvent.Failed -> _state.update { it.copy(phase = UpdatePhase.Failed, error = e.message) }
                }
            }
        }
    }

    /** Called on startup and whenever the app returns to the foreground; checks at most every few hours. */
    fun checkIfDue() = check(force = false)

    /** The manual "Check for updates" action. */
    fun checkNow() = check(force = true)

    private fun check(force: Boolean) {
        val busy = _state.value.phase in setOf(UpdatePhase.Checking, UpdatePhase.Downloading, UpdatePhase.Verifying, UpdatePhase.Installing)
        if (busy) return
        viewModelScope.launch {
            if (force) _state.update { it.copy(phase = UpdatePhase.Checking, error = null) }
            when (val r = checker.check(force)) {
                is UpdateCheckResult.Available -> _state.update { it.copy(phase = UpdatePhase.Available, info = r.info, showSheet = true, error = null) }
                UpdateCheckResult.UpToDate -> _state.update { it.copy(phase = UpdatePhase.UpToDate) }
                is UpdateCheckResult.Failed -> _state.update { if (force) it.copy(phase = UpdatePhase.Failed, error = r.message) else it.copy(phase = UpdatePhase.Idle) }
                UpdateCheckResult.NotDue, UpdateCheckResult.Snoozed -> if (force) _state.update { it.copy(phase = UpdatePhase.UpToDate) }
            }
        }
    }

    fun remindLater() {
        val info = _state.value.info ?: return
        if (info.mandatory) return
        viewModelScope.launch { prefs.remindLater(info.versionCode, System.currentTimeMillis() + VersionPolicy.REMIND_LATER_MS) }
        _state.update { it.copy(showSheet = false, phase = UpdatePhase.Idle) }
    }

    fun openSheet() = _state.update { it.copy(showSheet = it.info != null) }

    fun startDownload() {
        val info = _state.value.info ?: return
        val request = OneTimeWorkRequestBuilder<UpdateDownloadWorker>()
            .setInputData(
                workDataOf(
                    UpdateDownloadWorker.KEY_URL to info.apkUrl,
                    UpdateDownloadWorker.KEY_SHA256 to info.sha256,
                    UpdateDownloadWorker.KEY_VERSION_CODE to info.versionCode,
                    UpdateDownloadWorker.KEY_CERT to info.signingCertSha256,
                    UpdateDownloadWorker.KEY_SIZE to info.apkSize,
                ),
            )
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 10, TimeUnit.SECONDS)
            .build()
        workManager.enqueueUniqueWork(UpdateDownloadWorker.UNIQUE_NAME, ExistingWorkPolicy.REPLACE, request)
        _state.update { it.copy(phase = UpdatePhase.Downloading, progress = 0, error = null) }
    }

    private fun onWork(info: WorkInfo) {
        when (info.state) {
            WorkInfo.State.ENQUEUED, WorkInfo.State.RUNNING, WorkInfo.State.BLOCKED -> {
                val stage = info.progress.getString(UpdateDownloadWorker.KEY_STAGE)
                _state.update {
                    it.copy(
                        phase = if (stage == "verifying") UpdatePhase.Verifying else UpdatePhase.Downloading,
                        progress = info.progress.getInt(UpdateDownloadWorker.KEY_PROGRESS, it.progress),
                        error = if (info.runAttemptCount > 0 && info.state == WorkInfo.State.ENQUEUED) "Connection lost. Retrying the download." else null,
                    )
                }
            }
            WorkInfo.State.SUCCEEDED -> {
                val path = info.outputData.getString(UpdateDownloadWorker.KEY_FILE)
                if (path != null && File(path).exists() && _state.value.phase in setOf(UpdatePhase.Downloading, UpdatePhase.Verifying, UpdatePhase.Idle)) {
                    _state.update { it.copy(phase = UpdatePhase.ReadyToInstall, file = path, progress = 100) }
                }
            }
            WorkInfo.State.FAILED -> _state.update {
                it.copy(phase = UpdatePhase.Failed, error = info.outputData.getString(UpdateDownloadWorker.KEY_ERROR) ?: "The download failed.")
            }
            WorkInfo.State.CANCELLED -> _state.update { it.copy(phase = UpdatePhase.Available) }
        }
    }

    /** Installs the verified APK, asking for the "install unknown apps" permission first if needed. */
    fun install(activityContext: Context, openSettings: () -> Unit) {
        val path = _state.value.file ?: return
        if (!PackageInstallerHelper.canRequestInstalls(context)) {
            _state.update { it.copy(phase = UpdatePhase.NeedsPermission) }
            openSettings()
            return
        }
        _state.update { it.copy(phase = UpdatePhase.Installing, error = null) }
        viewModelScope.launch {
            runCatching { PackageInstallerHelper.install(activityContext.applicationContext, File(path)) }
                .onFailure { e -> _state.update { it.copy(phase = UpdatePhase.Failed, error = e.message ?: "The installer could not start.") } }
        }
    }

    /** Called when the user comes back from the Settings page: resume the install if allowed. */
    fun onReturnedFromSettings(activityContext: Context) {
        if (_state.value.phase != UpdatePhase.NeedsPermission) return
        if (PackageInstallerHelper.canRequestInstalls(context)) install(activityContext) {}
        else _state.update { it.copy(phase = UpdatePhase.ReadyToInstall, error = "HireFlow still needs permission to install updates. You can grant it in Settings, or update later.") }
    }

    fun retry() {
        when {
            _state.value.file != null && File(_state.value.file!!).exists() -> _state.update { it.copy(phase = UpdatePhase.ReadyToInstall, error = null) }
            _state.value.info != null -> startDownload()
            else -> checkNow()
        }
    }

    fun dismiss() = _state.update { it.copy(showSheet = false) }
}
