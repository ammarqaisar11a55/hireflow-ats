package com.hireflow.ats.updater

import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.ForegroundInfo
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.hireflow.ats.HireFlowApp
import com.hireflow.ats.R
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import javax.inject.Named

/**
 * Downloads the release APK in the background (WorkManager survives process death), resuming a
 * partial file with an HTTP Range request, reporting progress, retrying network failures with
 * backoff, and refusing any file that fails verification.
 */
@HiltWorker
class UpdateDownloadWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    @Named("github") private val client: OkHttpClient,
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val url = inputData.getString(KEY_URL) ?: return@withContext failure("No download address.")
        val sha = inputData.getString(KEY_SHA256) ?: return@withContext failure("No checksum to verify against.")
        val versionCode = inputData.getInt(KEY_VERSION_CODE, -1)
        val cert = inputData.getString(KEY_CERT)
        val expectedSize = inputData.getLong(KEY_SIZE, 0L)
        val dir = File(applicationContext.cacheDir, "updates").apply { mkdirs() }
        // Remove leftovers from other versions.
        dir.listFiles()?.filter { !it.name.startsWith("hireflow-$versionCode") }?.forEach { it.delete() }
        val part = File(dir, "hireflow-$versionCode.apk.part")
        val apk = File(dir, "hireflow-$versionCode.apk")

        runCatching { setForeground(foregroundInfo(0)) }
        try {
            if (!apk.exists()) {
                val already = if (part.exists()) part.length() else 0L
                val request = Request.Builder().url(url).header("User-Agent", "HireFlow-Android-Updater").apply {
                    if (already > 0) header("Range", "bytes=$already-")
                }.build()
                client.newCall(request).execute().use { response ->
                    if (response.code == 416) part.delete()
                    if (!response.isSuccessful) throw IOException("HTTP ${response.code}")
                    val append = response.code == 206 && already > 0
                    val body = response.body ?: throw IOException("Empty response")
                    val total = if (append) already + body.contentLength() else body.contentLength().takeIf { it > 0 } ?: expectedSize
                    var done = if (append) already else 0L
                    var lastReported = -1
                    FileOutputStream(part, append).use { out ->
                        body.byteStream().use { input ->
                            val buffer = ByteArray(64 * 1024)
                            while (true) {
                                if (isStopped) return@withContext Result.retry()
                                val n = input.read(buffer)
                                if (n < 0) break
                                out.write(buffer, 0, n)
                                done += n
                                val pct = if (total > 0) ((done * 100) / total).toInt() else 0
                                if (pct != lastReported) {
                                    lastReported = pct
                                    setProgress(workDataOf(KEY_PROGRESS to pct, KEY_BYTES to done, KEY_TOTAL to total))
                                    if (pct % 5 == 0) runCatching { setForeground(foregroundInfo(pct)) }
                                }
                            }
                        }
                        out.fd.sync()
                    }
                }
                if (!part.renameTo(apk)) throw IOException("Could not finalise the download.")
            }
            setProgress(workDataOf(KEY_PROGRESS to 100, KEY_STAGE to "verifying"))
            when (val v = ApkVerifier(applicationContext).verify(apk, sha, versionCode, cert)) {
                VerificationResult.Valid -> Result.success(workDataOf(KEY_FILE to apk.absolutePath))
                is VerificationResult.Invalid -> {
                    apk.delete()
                    part.delete()
                    failure(v.reason, code = "VERIFICATION")
                }
            }
        } catch (e: IOException) {
            if (runAttemptCount < MAX_ATTEMPTS) Result.retry() else failure("The download kept failing. Check your connection and try again.", code = "NETWORK")
        } finally {
            (applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
        }
    }

    private fun failure(message: String, code: String = "ERROR") = Result.failure(workDataOf(KEY_ERROR to message, KEY_ERROR_CODE to code))

    private fun foregroundInfo(progress: Int): ForegroundInfo {
        val notification = NotificationCompat.Builder(applicationContext, HireFlowApp.CHANNEL_APP_UPDATE)
            .setSmallIcon(R.drawable.ic_stat_hireflow)
            .setContentTitle("Downloading HireFlow update")
            .setProgress(100, progress, progress == 0)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build()
        return if (Build.VERSION.SDK_INT >= 29) ForegroundInfo(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        else ForegroundInfo(NOTIFICATION_ID, notification)
    }

    companion object {
        const val UNIQUE_NAME = "hireflow-apk-download"
        const val KEY_URL = "url"
        const val KEY_SHA256 = "sha256"
        const val KEY_VERSION_CODE = "versionCode"
        const val KEY_CERT = "cert"
        const val KEY_SIZE = "size"
        const val KEY_PROGRESS = "progress"
        const val KEY_BYTES = "bytes"
        const val KEY_TOTAL = "total"
        const val KEY_STAGE = "stage"
        const val KEY_FILE = "file"
        const val KEY_ERROR = "error"
        const val KEY_ERROR_CODE = "errorCode"
        private const val MAX_ATTEMPTS = 5
        private const val NOTIFICATION_ID = 4201
    }
}
