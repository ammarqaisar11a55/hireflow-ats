package com.hireflow.ats.notifications

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.hilt.work.HiltWorker
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.hireflow.ats.HireFlowApp
import com.hireflow.ats.MainActivity
import com.hireflow.ats.R
import com.hireflow.ats.data.local.AppPreferences
import com.hireflow.ats.data.local.TokenStore
import com.hireflow.ats.data.remote.AuthRefreshApi
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.RefreshRequest
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import java.util.concurrent.TimeUnit

/**
 * Background refresh for important events while the app is closed: every 15 minutes (the
 * shortest WorkManager period) it fetches unread notifications from the shared backend and
 * posts new ones. This is polling, not push; in the foreground the SSE stream is live.
 */
@HiltWorker
class NotificationSyncWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val api: HireFlowApi,
    private val refreshApi: AuthRefreshApi,
    private val tokens: TokenStore,
    private val prefs: AppPreferences,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        if (tokens.accessToken == null) {
            val refresh = tokens.refreshToken() ?: return Result.success()
            val session = runCatching { refreshApi.refresh(RefreshRequest(refresh)).data }.getOrElse { return Result.success() }
            tokens.setAccessToken(session.accessToken)
            session.refreshToken?.let { tokens.saveRefreshToken(it) }
        }
        val unread = runCatching { api.notifications(pageSize = 10, unreadOnly = "true").data }.getOrElse { return Result.retry() }
        val lastSeen = prefs.lastNotificationSeen()
        val fresh = unread.filter { lastSeen == null || it.createdAt > lastSeen }.sortedBy { it.createdAt }
        if (fresh.isEmpty()) return Result.success()
        val allowed = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        if (allowed) {
            val open = PendingIntent.getActivity(applicationContext, 0, Intent(applicationContext, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
            fresh.takeLast(5).forEach { n ->
                val notification = NotificationCompat.Builder(applicationContext, HireFlowApp.CHANNEL_UPDATES)
                    .setSmallIcon(R.drawable.ic_stat_hireflow)
                    .setContentTitle(n.title)
                    .setContentText(n.message)
                    .setStyle(NotificationCompat.BigTextStyle().bigText(n.message))
                    .setContentIntent(open)
                    .setAutoCancel(true)
                    .build()
                @Suppress("MissingPermission")
                NotificationManagerCompat.from(applicationContext).notify(n.id.hashCode(), notification)
            }
        }
        prefs.setLastNotificationSeen(fresh.last().createdAt)
        return Result.success()
    }

    companion object {
        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<NotificationSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork("hireflow-notification-sync", ExistingPeriodicWorkPolicy.KEEP, request)
        }
    }
}
