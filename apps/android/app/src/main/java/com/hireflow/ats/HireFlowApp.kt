package com.hireflow.ats

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import androidx.hilt.work.HiltWorkerFactory
import androidx.work.Configuration
import com.hireflow.ats.notifications.NotificationSyncWorker
import dagger.hilt.android.HiltAndroidApp
import javax.inject.Inject

@HiltAndroidApp
class HireFlowApp : Application(), Configuration.Provider {
    @Inject lateinit var workerFactory: HiltWorkerFactory

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder().setWorkerFactory(workerFactory).build()

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_UPDATES, getString(R.string.notification_channel_updates), NotificationManager.IMPORTANCE_DEFAULT)
                .apply { description = getString(R.string.notification_channel_updates_desc) },
        )
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_APP_UPDATE, getString(R.string.notification_channel_app_update), NotificationManager.IMPORTANCE_LOW)
                .apply { description = getString(R.string.notification_channel_app_update_desc) },
        )
        NotificationSyncWorker.schedule(this)
    }

    companion object {
        const val CHANNEL_UPDATES = "application_updates"
        const val CHANNEL_APP_UPDATE = "app_update"
    }
}
