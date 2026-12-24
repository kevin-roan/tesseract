package com.kevinroan.tesseract.island.widgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.RectF
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.SizeF
import android.widget.RemoteViews
import com.kevinroan.tesseract.island.IslandLinks
import com.kevinroan.tesseract.island.R
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** Keeps the snapshot the app wrote last and draws every placed widget from it. */
internal object Widgets {
  private const val TAG = "TesseractWidgets"
  private const val PREFS = "widgets"
  private const val KEY_SNAPSHOT = "snapshot"
  private const val MAX_FONT_SCALE = 1.15f

  /** Share of the system's limit on the bitmaps of one widget (1.5 screens). */
  private const val SCREENS_OF_PIXELS = 1.2f

  private val providers = mapOf(
    WidgetKind.PROGRESS to ProgressWidget::class.java,
    WidgetKind.CHAT to ChatWidget::class.java,
    WidgetKind.OVERVIEW to OverviewWidget::class.java
  )

  private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun store(context: Context, raw: String?) {
    prefs(context).edit().apply { if (raw == null) remove(KEY_SNAPSHOT) else putString(KEY_SNAPSHOT, raw) }.apply()
    redrawAll(context)
  }

  fun redrawAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context) ?: return
    for ((kind, provider) in providers) {
      redraw(context, kind, manager, manager.getAppWidgetIds(ComponentName(context, provider)))
    }
  }

  @Synchronized
  fun redraw(context: Context, kind: WidgetKind, manager: AppWidgetManager, ids: IntArray) {
    if (ids.isEmpty()) return
    val snapshot = WidgetSnapshot.parse(prefs(context).getString(KEY_SNAPSHOT, null))
    val now = System.currentTimeMillis()
    for (id in ids) {
      try {
        manager.updateAppWidget(id, views(context, kind, snapshot, manager.getAppWidgetOptions(id), now))
      } catch (error: RuntimeException) {
        Log.w(TAG, "Could not draw ${kind.name}", error)
      }
    }
    snapshot?.nextChange(now)?.let { redrawAt(context, it) }
  }

  private fun redrawAt(context: Context, at: Long) {
    val intent = PendingIntent.getBroadcast(
      context, 0, Intent(context, WidgetRedrawReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    context.getSystemService(AlarmManager::class.java)?.set(AlarmManager.RTC, at, intent)
  }

  private fun views(context: Context, kind: WidgetKind, snapshot: WidgetSnapshot?, options: Bundle, now: Long): RemoteViews {
    if (snapshot == null) return emptyViews(context, kind)
    val sizes = sizes(options)
    val palettes = if (Build.VERSION.SDK_INT >= 31) listOf(snapshot.light, snapshot.dark) else listOf(if (isNight(context)) snapshot.dark else snapshot.light)
    val scale = scale(context, sizes, palettes.size)
    val drawn = sizes.map { size -> drawnViews(context, kind, snapshot, size, palettes, scale, now) }
    return when {
      drawn.size == 1 -> drawn.first()
      Build.VERSION.SDK_INT >= 31 -> RemoteViews(sizes.zip(drawn).toMap())
      else -> RemoteViews(drawn.last(), drawn.first())
    }
  }

  /** The sizes the launcher may show: exact ones on Android 12+, else portrait first and landscape second. */
  @Suppress("DEPRECATION")
  private fun sizes(options: Bundle): List<SizeF> {
    if (Build.VERSION.SDK_INT >= 31) {
      val exact = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES).orEmpty().distinct().filter { it.width > 0 && it.height > 0 }
      if (exact.isNotEmpty()) return exact.take(4)
    }
    fun size(width: String, height: String) =
      SizeF(options.getInt(width).coerceAtLeast(110).toFloat(), options.getInt(height).coerceAtLeast(110).toFloat())
    val portrait = size(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
    val landscape = size(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
    return listOf(portrait, landscape).distinct()
  }

  private fun scale(context: Context, sizes: List<SizeF>, palettes: Int): Float {
    val metrics = context.resources.displayMetrics
    val wanted = sizes.sumOf { (it.width * it.height).toDouble() } * palettes * metrics.density * metrics.density
    val allowed = metrics.widthPixels.toDouble() * metrics.heightPixels * SCREENS_OF_PIXELS
    return metrics.density * min(1.0, sqrt(allowed / wanted)).toFloat()
  }

  private fun drawnViews(
    context: Context, kind: WidgetKind, snapshot: WidgetSnapshot, size: SizeF, palettes: List<WidgetPalette>, scale: Float, now: Long
  ): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.widget_card)
    val scenes = palettes.map { draw(context, kind, snapshot, it, size.width, size.height, scale, now) }
    if (Build.VERSION.SDK_INT >= 31) {
      views.setIcon(R.id.widget_picture, "setImageIcon", Icon.createWithBitmap(scenes.first().first), Icon.createWithBitmap(scenes.last().first))
    } else {
      views.setImageViewBitmap(R.id.widget_picture, scenes.first().first)
    }
    val scene = scenes.first().second
    views.setOnClickPendingIntent(android.R.id.background, open(context, kind.link(snapshot, scene.wide)))
    views.setContentDescription(R.id.widget_picture, "Tesseract, ${snapshot.machine}")
    val density = context.resources.displayMetrics.density
    fun px(dp: Float) = (dp * density).roundToInt().coerceAtLeast(0)
    for (target in scene.targets) {
      val area = RemoteViews(context.packageName, R.layout.widget_target)
      val rect = target.rect
      area.setViewPadding(R.id.widget_target_area, px(rect.left), px(rect.top), px(size.width - rect.right), px(size.height - rect.bottom))
      area.setOnClickPendingIntent(R.id.widget_target, open(context, target.link))
      area.setContentDescription(R.id.widget_target, target.label)
      views.addView(android.R.id.background, area)
    }
    return views
  }

  fun draw(
    context: Context, kind: WidgetKind, snapshot: WidgetSnapshot, palette: WidgetPalette, width: Float, height: Float, scale: Float, now: Long
  ): Pair<Bitmap, WidgetScene> {
    val bitmap = Bitmap.createBitmap((width * scale).roundToInt().coerceAtLeast(1), (height * scale).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    bitmap.eraseColor(Color.TRANSPARENT)
    val canvas = WidgetCanvas(context, Canvas(bitmap), scale, context.resources.configuration.fontScale.coerceIn(0.9f, MAX_FONT_SCALE))
    canvas.panel(RectF(0f, 0f, width, height), cornerRadius(context), palette.background, palette.border)
    val scene = WidgetScene(context, canvas, snapshot, palette, width, height, now)
    kind.draw(scene)
    return bitmap to scene
  }

  private fun cornerRadius(context: Context): Float {
    if (Build.VERSION.SDK_INT < 31) return 22f
    return context.resources.getDimension(android.R.dimen.system_app_widget_background_radius) / context.resources.displayMetrics.density
  }

  private fun emptyViews(context: Context, kind: WidgetKind) = RemoteViews(context.packageName, R.layout.widget_empty).apply {
    setTextViewText(R.id.widget_empty_title, kind.emptyTitle)
    setOnClickPendingIntent(android.R.id.background, open(context, WidgetLinks.HOME))
  }

  private fun open(context: Context, link: String): PendingIntent = PendingIntent.getActivity(
    context, 0, IslandLinks.intent(context, link), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )

  private fun isNight(context: Context): Boolean =
    context.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK == android.content.res.Configuration.UI_MODE_NIGHT_YES
}

/** Drawing takes a moment, so it leaves the main thread while the broadcast is kept open. */
private fun BroadcastReceiver.inBackground(work: () -> Unit) {
  val pending = goAsync()
  Thread {
    try {
      work()
    } finally {
      pending.finish()
    }
  }.start()
}

abstract class TesseractWidget internal constructor(private val kind: WidgetKind) : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = inBackground { Widgets.redraw(context, kind, manager, ids) }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
    inBackground { Widgets.redraw(context, kind, manager, intArrayOf(id)) }
}

class ProgressWidget : TesseractWidget(WidgetKind.PROGRESS)

class ChatWidget : TesseractWidget(WidgetKind.CHAT)

class OverviewWidget : TesseractWidget(WidgetKind.OVERVIEW)

class WidgetRedrawReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = inBackground { Widgets.redrawAll(context) }
}
