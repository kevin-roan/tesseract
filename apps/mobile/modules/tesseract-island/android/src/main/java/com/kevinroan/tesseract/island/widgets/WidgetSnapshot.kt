package com.kevinroan.tesseract.island.widgets

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

/** Mirrors `WidgetSnapshot` in `src/types.ts`. */
internal class WidgetSnapshot(json: JSONObject) {
  val updatedAt: Long = json.time("updatedAt") ?: 0L
  val machine: String = json.optString("machine")
  val light = WidgetPalette(json.getJSONObject("palettes").getJSONObject("light"))
  val dark = WidgetPalette(json.getJSONObject("palettes").getJSONObject("dark"))
  val tasks = json.objects("tasks").map(::WidgetTask)
  val taskCount: Int = json.optInt("taskCount")
  val chats = json.objects("chats").map(::WidgetChat)
  val limits = json.objects("limits").map(::WidgetLimit)
  val gauges = json.objects("gauges").map(::WidgetGauge)
  val cpuHistory: List<Float> = json.optJSONArray("cpuHistory")?.let { list -> List(list.length()) { list.optDouble(it, 0.0).toFloat() } }.orEmpty()
  val usage = WidgetUsage(json.getJSONObject("usage"))

  val waiting: Boolean get() = tasks.any { it.waiting }

  /** The app has not reported for a while, so what was running then may be done by now. */
  fun isStale(now: Long): Boolean = now - updatedAt >= STALE_AFTER_MS

  /** When the picture changes by itself: it goes stale or a plan window resets. */
  fun nextChange(now: Long): Long? = (limits.mapNotNull { it.resetsAt } + (updatedAt + STALE_AFTER_MS)).filter { it > now }.minOrNull()

  companion object {
    const val STALE_AFTER_MS = 15 * 60_000L

    fun parse(raw: String?): WidgetSnapshot? = raw?.let { runCatching { WidgetSnapshot(JSONObject(it)) }.getOrNull() }
  }
}

internal class WidgetPalette(json: JSONObject) {
  val background = json.color("background")
  val surface = json.color("surface")
  val border = json.color("border")
  val track = json.color("track")
  val text = json.color("text")
  val secondary = json.color("secondary")
  val tertiary = json.color("tertiary")
  val accent = json.color("accent")
  val onAccent = json.color("onAccent")
  val success = json.color("success")
  val warning = json.color("warning")
  val danger = json.color("danger")
  val info = json.color("info")

  private fun JSONObject.color(key: String): Int = Color.parseColor(getString(key))
}

internal class WidgetTask(json: JSONObject) {
  val title: String = json.optString("title")
  val project: String? = json.text("project")
  val detail: String = json.optString("detail")
  val startedAt: Long? = json.time("startedAt")
  val waiting: Boolean = json.optBoolean("waiting")
  val progress: Float? = if (json.isNull("progress")) null else json.getDouble("progress").toFloat()
  val link: String = json.optString("link")
}

internal class WidgetChat(json: JSONObject) {
  val title: String = json.optString("title")
  val place: String? = json.text("place")
  val state: String = json.optString("state")
  val updatedAt: Long? = json.time("updatedAt")
  val link: String = json.optString("link")
}

internal class WidgetLimit(json: JSONObject) {
  val id: String = json.optString("id")
  val label: String = json.optString("label")
  val resetsAt: Long? = json.time("resetsAt")
  private val ratio = json.optDouble("ratio", 0.0).toFloat()
  private val tone = json.optString("tone")

  fun hasReset(now: Long): Boolean = resetsAt != null && resetsAt <= now

  fun ratio(now: Long): Float = if (hasReset(now)) 0f else ratio

  fun tone(now: Long): String = if (hasReset(now)) "ok" else tone
}

internal class WidgetGauge(json: JSONObject) {
  val id: String = json.optString("id")
  val label: String = json.optString("label")
  val ratio: Float = json.optDouble("ratio", 0.0).toFloat()
  val detail: String = json.optString("detail")
}

internal class WidgetUsage(json: JSONObject) {
  val tokensToday: String = json.optString("tokensToday", "0")
  val tokensWeek: String = json.optString("tokensWeek", "0")
  val sessionsToday: Int = json.optInt("sessionsToday")
  val messagesToday: Int = json.optInt("messagesToday")
  val days = json.objects("days").map { it.optString("label") to it.optDouble("ratio", 0.0).toFloat() }
}

private fun JSONObject.objects(key: String): List<JSONObject> {
  val list = optJSONArray(key) ?: JSONArray()
  return List(list.length()) { list.getJSONObject(it) }
}

private fun JSONObject.text(key: String): String? = if (isNull(key)) null else optString(key).ifEmpty { null }

private fun JSONObject.time(key: String): Long? = text(key)?.let(::parseTime)

private val FRACTION = Regex("\\.\\d+")

/** `java.time` needs API 26; older systems get whole seconds. */
private fun parseTime(iso: String): Long? = runCatching {
  if (android.os.Build.VERSION.SDK_INT >= 26) {
    java.time.OffsetDateTime.parse(iso).toInstant().toEpochMilli()
  } else {
    java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", java.util.Locale.US).parse(iso.replace(FRACTION, ""))?.time
  }
}.getOrNull()
