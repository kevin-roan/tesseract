package com.kevinroan.tesseract.island

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Keeps the chat button over other apps, and opens the chat when the phone is shaken. */
class OverlayService : Service() {
  companion object {
    private const val ACTION_STOP = "com.kevinroan.tesseract.island.OVERLAY_STOP"
    private const val REQUEST_OPEN = 21
    private const val REQUEST_STOP = 22
    private const val REQUEST_CAPTURE = 23

    @Volatile
    var running = false
      private set

    @Volatile var onRunningChange: ((Boolean) -> Unit)? = null

    fun allowed(context: Context): Boolean = Settings.canDrawOverlays(context)

    fun start(context: Context, shake: Boolean) {
      OverlayPrefs(context).shake = shake
      ContextCompat.startForegroundService(context, Intent(context, OverlayService::class.java))
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, OverlayService::class.java))
    }
  }

  private val bubble by lazy { OverlayBubble(this, onTap = { FloatingChatActivity.open(this) }, onDismiss = { stopSelf() }) }
  private val shake by lazy { ShakeDetector(this, ::onShake) }
  private val refresh: () -> Unit = { updateBubble() }
  private var foreground = false
  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = updateShake(intent.action != Intent.ACTION_SCREEN_OFF)
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!enterForeground() || intent?.action == ACTION_STOP || !allowed(this)) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (!running) {
      running = true
      AppWindows.addListener(refresh)
      ContextCompat.registerReceiver(
        this,
        screenReceiver,
        IntentFilter(Intent.ACTION_SCREEN_ON).apply { addAction(Intent.ACTION_SCREEN_OFF) },
        ContextCompat.RECEIVER_NOT_EXPORTED
      )
      onRunningChange?.invoke(true)
    }
    updateBubble()
    updateShake((getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive)
    return START_STICKY
  }

  /** False when the system refuses, e.g. a restart it does not allow from the background. */
  private fun enterForeground(): Boolean {
    if (foreground) return true
    IslandNotification.ensureChannels(this)
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    foreground = runCatching {
      ServiceCompat.startForeground(this, IslandNotification.OVERLAY_NOTIFICATION_ID, notification(), type)
    }.isSuccess
    return foreground
  }

  private fun updateBubble() {
    if (AppWindows.anyVisible || AppWindows.floatingAwaitsResult) bubble.hide() else bubble.show()
  }

  private fun updateShake(screenOn: Boolean) {
    if (screenOn && OverlayPrefs(this).shake) shake.start() else shake.stop()
  }

  /** Inside the app the in-app chat listens for shakes itself. */
  private fun onShake() {
    when {
      AppWindows.floatingVisible -> AppWindows.floating?.minimize()
      AppWindows.anyVisible || AppWindows.floatingAwaitsResult -> Unit
      else -> FloatingChatActivity.open(this)
    }
  }

  private fun notification(): Notification {
    val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    val open = PendingIntent.getActivity(this, REQUEST_OPEN, FloatingChatActivity.intent(this), flags)
    val capture = PendingIntent.getActivity(
      this,
      REQUEST_CAPTURE,
      CaptureActivity.intent(this, CaptureActivity.SOURCE_NOTIFICATION),
      flags
    )
    val stop = PendingIntent.getService(this, REQUEST_STOP, Intent(this, OverlayService::class.java).setAction(ACTION_STOP), flags)
    return NotificationCompat.Builder(this, IslandNotification.OVERLAY_CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_island_status)
      .setContentTitle(getString(R.string.overlay_notification_title))
      .setContentText(getString(R.string.overlay_notification_text))
      .setOngoing(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setContentIntent(open)
      .addAction(0, "Capture", capture)
      .addAction(0, "Turn off", stop)
      .build()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    bubble.reposition()
  }

  override fun onDestroy() {
    if (running) {
      running = false
      AppWindows.removeListener(refresh)
      unregisterReceiver(screenReceiver)
      shake.stop()
      bubble.hide()
      onRunningChange?.invoke(false)
    }
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }
}
