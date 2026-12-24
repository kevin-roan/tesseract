package com.kevinroan.tesseract.island.widgets

import android.content.Context
import android.graphics.RectF
import com.kevinroan.tesseract.island.IslandLinks
import androidx.core.graphics.ColorUtils
import kotlin.math.roundToInt

/** A part of the card that opens a link of its own. */
internal class WidgetTarget(val rect: RectF, val link: String, val label: String)

internal class WidgetScene(
  val context: Context,
  val canvas: WidgetCanvas,
  val snapshot: WidgetSnapshot,
  val palette: WidgetPalette,
  val width: Float,
  val height: Float,
  val now: Long
) {
  val targets = mutableListOf<WidgetTarget>()
  val left = PADDING
  val right = width - PADDING
  val bottom = height - PADDING
  val wide = width >= WIDE

  /** Past days next to today's column. */
  val faded = ColorUtils.blendARGB(palette.surface, palette.accent, 0.35f)

  fun target(rect: RectF, link: String, label: String) {
    targets += WidgetTarget(rect, link, label)
  }

  fun toneColor(tone: String): Int = when (tone) {
    "danger" -> palette.danger
    "warning" -> palette.warning
    else -> palette.success
  }

  /** The cube, the computer and what it is up to. Returns where the content starts. */
  fun header(counted: Boolean = false): Float {
    val style = WidgetText.label
    val middle = PADDING + HEADER / 2
    canvas.icon(WidgetIcons.CUBE, RectF(left, middle - 8f, left + 16f, middle + 8f), palette.text)
    val top = middle - canvas.lineHeight(style) / 2
    val stale = snapshot.isStale(now)
    val (status, color) = when {
      stale -> "As of ${WidgetTime.stamp(context, snapshot.updatedAt, now)}" to palette.tertiary
      snapshot.waiting && !counted -> "Your turn" to palette.warning
      snapshot.taskCount > 0 -> "${snapshot.taskCount} running" to palette.info
      else -> "Idle" to palette.tertiary
    }
    val start = right - canvas.textWidth(status, style) - 1
    canvas.text(status, start, top, right + 1, style, if (stale || snapshot.taskCount == 0) color else palette.text)
    if (!stale && snapshot.taskCount > 0) canvas.dot(start - 9f, middle, 3.5f, color)
    if (wide) canvas.text(snapshot.machine, left + 24f, top, start - 20f, style, palette.secondary)
    return PADDING + HEADER + 10f
  }

  companion object {
    const val PADDING = 16f
    const val HEADER = 18f
    const val WIDE = 230f
    const val TILE_RADIUS = 14f
  }
}

internal enum class WidgetKind(val emptyTitle: String) {
  PROGRESS("See what is running") {
    override fun draw(scene: WidgetScene) = ProgressCard.draw(scene)
    override fun link(snapshot: WidgetSnapshot, wide: Boolean): String =
      snapshot.tasks.firstOrNull()?.link?.takeUnless { wide } ?: WidgetLinks.HOME
  },
  CHAT("Chat from here") {
    override fun draw(scene: WidgetScene) = ChatCard.draw(scene)
    override fun link(snapshot: WidgetSnapshot, wide: Boolean): String = if (wide) WidgetLinks.HOME else IslandLinks.CHAT
  },
  OVERVIEW("Usage and performance") {
    override fun draw(scene: WidgetScene) = OverviewCard.draw(scene)
    override fun link(snapshot: WidgetSnapshot, wide: Boolean): String = if (wide) WidgetLinks.HOME else WidgetLinks.ANALYTICS
  };

  abstract fun draw(scene: WidgetScene)

  /** Where a tap outside every target goes. */
  abstract fun link(snapshot: WidgetSnapshot, wide: Boolean): String
}

internal object WidgetLinks {
  const val HOME = "${IslandLinks.SCHEME}://"
  const val ANALYTICS = "${IslandLinks.SCHEME}://analytics"
  const val MACHINE = "${IslandLinks.SCHEME}://machine"

  fun attach(kind: String) = "${IslandLinks.CHAT}?attach=$kind"
}

private object ProgressCard {
  private const val ROW = 42f
  private const val ROW_GAP = 8f

  fun draw(scene: WidgetScene) {
    val top = scene.header(counted = scene.wide)
    if (scene.wide) list(scene, top) else focus(scene)
  }

  private fun focus(scene: WidgetScene) = with(scene) {
    val task = snapshot.tasks.firstOrNull()
    val title = task?.title ?: "Nothing running"
    val detail = task?.detail ?: sessionsLabel(snapshot.usage.sessionsToday)
    val footer = task?.startedAt?.let { "Since ${WidgetTime.stamp(context, it, now)}" } ?: task?.project
    val caption = canvas.lineHeight(WidgetText.caption)
    var y = bottom
    if (task?.progress != null) {
      canvas.bar(RectF(left, y - 6f, right, y), task.progress, palette.accent, palette.track)
      y -= 6f + 8f
    } else if (footer != null) {
      y -= caption
      canvas.text(footer, left, y, right, WidgetText.caption, palette.tertiary)
      y -= 3f
    }
    y -= caption
    canvas.text(detail, left, y, right, WidgetText.caption, if (task?.waiting == true) palette.warning else palette.secondary)
    val line = canvas.lineHeight(WidgetText.heading)
    val lines = if (canvas.textWidth(title, WidgetText.heading) > right - left && y - 3f - line * 2 > WidgetScene.PADDING + WidgetScene.HEADER) 2 else 1
    canvas.text(title, left, y - 3f - line * lines, right, WidgetText.heading, palette.text, maxLines = lines)
  }

  private fun list(scene: WidgetScene, start: Float) = with(scene) {
    var y = start
    if (snapshot.tasks.isEmpty()) {
      y += canvas.text("Nothing running", left, y, right, WidgetText.heading, palette.text) + 2f
      y += canvas.text(sessionsLabel(snapshot.usage.sessionsToday), left, y, right, WidgetText.caption, palette.secondary) + 10f
    } else {
      val fit = ((bottom - y + ROW_GAP) / (ROW + ROW_GAP)).toInt().coerceAtLeast(1)
      snapshot.tasks.take(fit).forEachIndexed { index, task ->
        if (index > 0) canvas.divider(left, right, y - ROW_GAP / 2, palette.border)
        row(scene, task, y)
        y += ROW + ROW_GAP
      }
    }
    val chats = snapshot.chats.filter { it.state != "running" && it.state != "attention" }
    if (bottom - y >= ChatRows.HEIGHT + 26f && chats.isNotEmpty()) {
      y += canvas.text("Recent chats", left, y + 4f, right, WidgetText.label, palette.tertiary) + 10f
      ChatRows.draw(scene, y, chats)
    }
  }

  private fun row(scene: WidgetScene, task: WidgetTask, top: Float) = with(scene) {
    val title = canvas.lineHeight(WidgetText.title)
    val color = if (task.waiting) palette.warning else palette.info
    canvas.dot(left + 4f, top + 3f + title / 2, 4f, color)
    val text = left + 18f
    val note = when {
      task.waiting -> "Your turn"
      task.progress != null -> percent(task.progress)
      else -> task.startedAt?.let { WidgetTime.stamp(context, it, now) }.orEmpty()
    }
    val noteStart = right - canvas.textWidth(note, WidgetText.value) - 1
    canvas.text(note, noteStart, top + 3f, right + 1, WidgetText.value, if (task.waiting) palette.warning else palette.secondary)
    canvas.text(task.title, text, top + 3f, noteStart - 10f, WidgetText.title, palette.text)
    val below = top + 3f + title + 3f
    if (task.progress != null) {
      canvas.bar(RectF(text, below + 5f, right, below + 11f), task.progress, palette.accent, palette.track)
    } else {
      canvas.text(listOfNotNull(task.project, task.detail).joinToString(" · "), text, below, right, WidgetText.caption, palette.secondary)
    }
    target(RectF(left - 8f, top - 2f, right + 8f, top + ROW + 2f), task.link, "${task.title}, ${task.detail}")
  }
}

private object ChatRows {
  const val HEIGHT = 38f
  private const val GAP = 6f

  fun draw(scene: WidgetScene, start: Float, chats: List<WidgetChat> = scene.snapshot.chats) = with(scene) {
    val fit = ((bottom - start + GAP) / (HEIGHT + GAP)).toInt()
    chats.take(fit).forEachIndexed { index, chat ->
      val top = start + index * (HEIGHT + GAP)
      val title = canvas.lineHeight(WidgetText.title)
      canvas.dot(left + 4f, top + 1f + title / 2, 4f, color(palette, chat.state))
      val time = chat.updatedAt?.let { WidgetTime.stamp(context, it, now) }.orEmpty()
      val timeStart = right - canvas.textWidth(time, WidgetText.caption) - 1
      canvas.text(time, timeStart, top + 2f, right + 1, WidgetText.caption, palette.tertiary)
      canvas.text(chat.title, left + 18f, top + 1f, timeStart - 10f, WidgetText.title, palette.text)
      val note = listOfNotNull(chat.place, state(chat.state)).joinToString(" · ")
      canvas.text(note, left + 18f, top + title + 3f, right, WidgetText.caption, palette.secondary)
      target(RectF(left - 8f, top - 3f, right + 8f, top + HEIGHT + 3f), chat.link, "${chat.title}, $note")
    }
  }

  private fun color(palette: WidgetPalette, state: String): Int = when (state) {
    "running" -> palette.info
    "attention" -> palette.warning
    "succeeded" -> palette.success
    "failed" -> palette.danger
    else -> palette.track
  }

  private fun state(state: String): String? = when (state) {
    "running" -> "Working"
    "attention" -> "Your turn"
    "succeeded" -> "Done"
    "failed" -> "Failed"
    else -> null
  }
}

private object ChatCard {
  private const val BUTTON = 40f
  private const val PRIMARY = 112f
  private const val ROOMY = 148f
  private const val GAP = 8f

  private class Action(val icon: String, val link: String, val label: String)

  private val actions = listOf(
    Action(WidgetIcons.IMAGE, WidgetLinks.attach("photos"), "Chat about a photo"),
    Action(WidgetIcons.CAMERA, WidgetLinks.attach("camera"), "Take a photo to chat about"),
    Action(WidgetIcons.PAPERCLIP, WidgetLinks.attach("files"), "Chat about a file"),
    Action(WidgetIcons.MICROPHONE, WidgetLinks.attach("voice"), "Start a voice chat")
  )

  fun draw(scene: WidgetScene) {
    if (scene.wide) wide(scene) else small(scene)
  }

  private fun small(scene: WidgetScene) = with(scene) {
    val button = RectF(left, bottom - BUTTON, right, bottom)
    primary(scene, button)
    canvas.icon(WidgetIcons.CUBE, RectF(left, 20f, left + 24f, 44f), palette.text)
    if (height < ROOMY) return@with
    round(scene, actions.last(), right - BUTTON, WidgetScene.PADDING)
    val line = canvas.lineHeight(WidgetText.heading)
    val caption = canvas.lineHeight(WidgetText.caption)
    val top = button.top - 10f - caption - line
    if (top > WidgetScene.PADDING + BUTTON) canvas.text("Ask anything", left, top, right, WidgetText.heading, palette.text)
    canvas.text(snapshot.machine, left, button.top - 10f - caption, right, WidgetText.caption, palette.secondary)
  }

  private fun wide(scene: WidgetScene) = with(scene) {
    val top = WidgetScene.PADDING
    val shown = actions.takeLast(((right - left - PRIMARY) / (BUTTON + GAP)).toInt().coerceIn(1, actions.size))
    val first = right - shown.size * BUTTON - (shown.size - 1) * GAP
    primary(scene, RectF(left, top, first - GAP, top + BUTTON))
    shown.forEachIndexed { index, action -> round(scene, action, first + index * (BUTTON + GAP), top) }
    val start = top + BUTTON + 14f
    if (snapshot.chats.isEmpty()) canvas.text("Your chats show up here.", left, start, right, WidgetText.caption, palette.secondary)
    else ChatRows.draw(scene, start)
  }

  private fun primary(scene: WidgetScene, rect: RectF) = with(scene) {
    canvas.panel(rect, rect.height() / 2, palette.accent)
    val label = "New chat"
    val content = 16f + 6f + canvas.textWidth(label, WidgetText.title)
    val start = rect.centerX() - content / 2
    canvas.iconAt(WidgetIcons.PLUS, start + 8f, rect.centerY(), 16f, palette.onAccent)
    canvas.textCentered(label, RectF(start + 22f, rect.top, start + content, rect.bottom), WidgetText.title, palette.onAccent)
    target(rect, IslandLinks.CHAT, label)
  }

  private fun round(scene: WidgetScene, action: Action, x: Float, y: Float) = with(scene) {
    val rect = RectF(x, y, x + BUTTON, y + BUTTON)
    canvas.panel(rect, BUTTON / 2, palette.surface, palette.border)
    canvas.iconAt(action.icon, rect.centerX(), rect.centerY(), 20f, palette.text)
    target(rect, action.link, action.label)
  }
}

private object OverviewCard {
  private const val GAP = 8f
  private const val TILE = 82f
  private const val ROOMY = 148f
  private const val METER = 30f

  fun draw(scene: WidgetScene) {
    val top = if (scene.wide || scene.height >= ROOMY) scene.header() else WidgetScene.PADDING
    when {
      !scene.wide -> small(scene)
      scene.bottom - top >= TILE * 2 + GAP -> tiles(scene, top)
      else -> columns(scene, top)
    }
  }

  private fun small(scene: WidgetScene) = with(scene) {
    val limit = snapshot.limits.firstOrNull()
    val caption = canvas.lineHeight(WidgetText.caption)
    val metric = canvas.lineHeight(WidgetText.metric)
    if (limit == null) {
      var y = bottom - 28f
      canvas.columns(RectF(left, y, right, bottom), snapshot.usage.days.map { it.second }, palette.accent, faded)
      y -= 6f + metric
      canvas.text(snapshot.usage.tokensToday, left, y, right, WidgetText.metric, palette.text)
      canvas.text("Tokens today", left, y - caption, right, WidgetText.caption, palette.secondary)
      return@with
    }
    var y = bottom - caption
    canvas.text(WidgetTime.reset(context, limit, now), left, y, right, WidgetText.caption, palette.tertiary)
    y -= 6f + 8f
    canvas.bar(RectF(left, y, right, y + 8f), limit.ratio(now), toneColor(limit.tone(now)), palette.track)
    y -= 6f + metric
    canvas.text(percent(limit.ratio(now)), left, y, right, WidgetText.metric, palette.text)
    canvas.text("Claude ${limit.label.lowercase()}", left, y - caption, right, WidgetText.caption, palette.secondary)
  }

  /** Two rows of cells: Claude on the left, the computer on the right. */
  private fun columns(scene: WidgetScene, top: Float) = with(scene) {
    val middle = width / 2
    val limits = snapshot.limits.take(2)
    val inline = (bottom - top) / 3 < METER
    if (limits.isEmpty() && inline) {
      stat(scene, "Tokens today", snapshot.usage.tokensToday, left, top, middle - 10f)
      stat(scene, "This week", snapshot.usage.tokensWeek, left, top + (bottom - top) / 2, middle - 10f)
    } else if (limits.isEmpty()) {
      tokens(scene, RectF(left, top, middle - 10f, bottom))
    } else {
      val row = (bottom - top) / 2
      limits.forEachIndexed { index, limit ->
        meter(
          scene, limit.label, limit.ratio(now), toneColor(limit.tone(now)), WidgetTime.reset(context, limit, now),
          RectF(left, top + index * row, middle - 10f, top + (index + 1) * row)
        )
      }
    }
    target(RectF(left - 8f, top - 4f, middle - 4f, bottom + 8f), WidgetLinks.ANALYTICS, "Claude usage")
    val row = (bottom - top) / 3
    snapshot.gauges.forEachIndexed { index, gauge ->
      meter(scene, gauge.label, gauge.ratio, palette.accent, null, RectF(middle + 10f, top + index * row, right, top + (index + 1) * row))
    }
    target(RectF(middle + 4f, top - 4f, right + 8f, bottom + 8f), WidgetLinks.MACHINE, "Performance")
  }

  private fun stat(scene: WidgetScene, label: String, value: String, start: Float, top: Float, end: Float) = with(scene) {
    canvas.text(label, start, top + 0.5f, end - 50f, WidgetText.label, palette.secondary)
    canvas.text(value, end - 50f, top, end, WidgetText.value, palette.text, alignEnd = true)
  }

  private fun meter(scene: WidgetScene, label: String, ratio: Float, color: Int, note: String?, rect: RectF) = with(scene) {
    val line = canvas.lineHeight(WidgetText.value)
    if (rect.height() < METER) {
      // Too short for a bar under the label, so it sits between label and value.
      val middle = rect.top + line / 2
      canvas.text(label, rect.left, rect.top + 0.5f, rect.left + 54f, WidgetText.label, palette.secondary)
      canvas.text(percent(ratio), rect.right - 36f, rect.top, rect.right, WidgetText.value, palette.text, alignEnd = true)
      canvas.bar(RectF(rect.left + 56f, middle - 3f, rect.right - 38f, middle + 3f), ratio, color, palette.track)
      return@with
    }
    val small = canvas.lineHeight(WidgetText.small)
    canvas.text(label, rect.left, rect.top + 0.5f, rect.right - 40f, WidgetText.label, palette.secondary)
    canvas.text(percent(ratio), rect.right - 44f, rect.top, rect.right, WidgetText.value, palette.text, alignEnd = true)
    val top = rect.top + line + 4f
    canvas.bar(RectF(rect.left, top, rect.right, top + 6f), ratio, color, palette.track)
    if (note != null && top + 9f + small <= rect.bottom + 2f) canvas.text(note, rect.left, top + 9f, rect.right, WidgetText.small, palette.tertiary)
  }

  private fun tokens(scene: WidgetScene, rect: RectF) = with(scene) {
    var y = rect.top + canvas.text("Tokens today", rect.left, rect.top, rect.right, WidgetText.label, palette.secondary)
    y += canvas.text(snapshot.usage.tokensToday, rect.left, y, rect.right, WidgetText.metric, palette.text) + 6f
    canvas.columns(RectF(rect.left, y, rect.right, rect.bottom), snapshot.usage.days.map { it.second }, palette.accent, faded)
  }

  private fun tiles(scene: WidgetScene, top: Float) = with(scene) {
    val gauges = snapshot.gauges.associateBy { it.id }
    val claude: List<(RectF) -> Unit> = snapshot.limits.take(2).map { limit ->
      { rect: RectF -> limitTile(scene, limit, rect) }
    }.ifEmpty {
      listOf(
        { rect: RectF -> statTile(scene, "Sessions today", snapshot.usage.sessionsToday.toString(), "${snapshot.usage.messagesToday} messages", rect) },
        { rect: RectF -> statTile(scene, "This week", snapshot.usage.tokensWeek, "tokens", rect) }
      )
    }
    val tiles: List<(RectF) -> Unit> = claude +
      listOf({ rect: RectF -> tokensTile(scene, rect) }) +
      listOfNotNull(
        gauges["cpu"]?.let { gauge -> { rect: RectF -> cpuTile(scene, gauge, rect) } },
        gauges["memory"]?.let { gauge -> { rect: RectF -> gaugeTile(scene, gauge, rect) } },
        gauges["disk"]?.let { gauge -> { rect: RectF -> gaugeTile(scene, gauge, rect) } }
      )
    val rows = minOf(((bottom - top + GAP) / (TILE + GAP)).toInt(), (tiles.size + 1) / 2)
    val tileHeight = minOf((bottom - top - GAP * (rows - 1)) / rows, TILE * 1.45f)
    val tileWidth = (right - left - GAP) / 2
    tiles.take(rows * 2).forEachIndexed { index, tile ->
      val alone = index == tiles.lastIndex && index % 2 == 0
      val x = left + (index % 2) * (tileWidth + GAP)
      val y = top + (index / 2) * (tileHeight + GAP)
      tile(RectF(x, y, if (alone) right else x + tileWidth, y + tileHeight))
    }
  }

  private fun tile(scene: WidgetScene, label: String, value: String, rect: RectF, link: String, description: String): RectF = with(scene) {
    canvas.panel(rect, WidgetScene.TILE_RADIUS, palette.surface, palette.border)
    val inner = RectF(rect).apply { inset(12f, 11f) }
    val valueStart = inner.right - canvas.textWidth(value, WidgetText.heading) - 1
    canvas.text(value, valueStart, inner.top, inner.right + 1, WidgetText.heading, palette.text)
    canvas.text(label, inner.left, inner.top + 2f, valueStart - 6f, WidgetText.label, palette.secondary)
    target(rect, link, "$label, $value, $description")
    RectF(inner.left, inner.top + canvas.lineHeight(WidgetText.heading) + 8f, inner.right, inner.bottom)
  }

  private fun note(scene: WidgetScene, text: String, rect: RectF): Float = with(scene) {
    val top = rect.bottom - canvas.lineHeight(WidgetText.small)
    canvas.text(text, rect.left, top, rect.right, WidgetText.small, palette.tertiary)
    top
  }

  private fun barTile(scene: WidgetScene, label: String, ratio: Float, color: Int, detail: String, link: String, rect: RectF) = with(scene) {
    val inner = tile(scene, label, percent(ratio), rect, link, detail)
    val end = note(scene, detail, inner)
    canvas.bar(RectF(inner.left, end - 14f, inner.right, end - 6f), ratio, color, palette.track)
  }

  private fun limitTile(scene: WidgetScene, limit: WidgetLimit, rect: RectF) = with(scene) {
    barTile(scene, "Claude ${limit.label.lowercase()}", limit.ratio(now), toneColor(limit.tone(now)), WidgetTime.reset(context, limit, now), WidgetLinks.ANALYTICS, rect)
  }

  private fun gaugeTile(scene: WidgetScene, gauge: WidgetGauge, rect: RectF) =
    barTile(scene, gauge.label, gauge.ratio, scene.palette.accent, gauge.detail, WidgetLinks.MACHINE, rect)

  private fun statTile(scene: WidgetScene, label: String, value: String, detail: String, rect: RectF) {
    note(scene, detail, tile(scene, label, value, rect, WidgetLinks.ANALYTICS, detail))
  }

  private fun tokensTile(scene: WidgetScene, rect: RectF) = with(scene) {
    val inner = tile(scene, "Tokens today", snapshot.usage.tokensToday, rect, WidgetLinks.ANALYTICS, "${snapshot.usage.tokensWeek} this week")
    canvas.columns(inner, snapshot.usage.days.map { it.second }, palette.accent, faded)
  }

  private fun cpuTile(scene: WidgetScene, gauge: WidgetGauge, rect: RectF) = with(scene) {
    if (snapshot.cpuHistory.size < 2) {
      gaugeTile(scene, gauge, rect)
      return@with
    }
    canvas.sparkline(tile(scene, gauge.label, percent(gauge.ratio), rect, WidgetLinks.MACHINE, gauge.detail), snapshot.cpuHistory, palette.accent)
  }
}

private fun percent(ratio: Float): String = "${(ratio * 100).roundToInt()}%"

private fun sessionsLabel(count: Int): String = if (count == 1) "1 session today" else "$count sessions today"
