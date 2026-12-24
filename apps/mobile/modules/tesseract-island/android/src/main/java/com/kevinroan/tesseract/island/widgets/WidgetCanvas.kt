package com.kevinroan.tesseract.island.widgets

import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import androidx.core.graphics.ColorUtils
import androidx.core.graphics.PathParser
import kotlin.math.ceil
import kotlin.math.max

internal enum class WidgetFont(val file: String) {
  REGULAR("Inter_400Regular.ttf"),
  MEDIUM("Inter_500Medium.ttf"),
  SEMIBOLD("Inter_600SemiBold.ttf");

  private var face: Typeface? = null

  fun typeface(context: Context): Typeface =
    face ?: (runCatching { Typeface.createFromAsset(context.assets, file) }.getOrNull() ?: Typeface.DEFAULT).also { face = it }
}

internal data class TextStyle(val size: Float, val font: WidgetFont, val tabular: Boolean = false)

/** The app's text scale, as far as the widgets need it. */
internal object WidgetText {
  val metric = TextStyle(26f, WidgetFont.SEMIBOLD, tabular = true)
  val heading = TextStyle(16f, WidgetFont.SEMIBOLD)
  val title = TextStyle(14f, WidgetFont.MEDIUM)
  val value = TextStyle(13f, WidgetFont.SEMIBOLD, tabular = true)
  val label = TextStyle(12f, WidgetFont.MEDIUM)
  val caption = TextStyle(12f, WidgetFont.REGULAR)
  val small = TextStyle(11f, WidgetFont.REGULAR)
}

/** Draws in dp on a bitmap of `width` x `height` dp. */
internal class WidgetCanvas(
  private val context: Context,
  private val canvas: Canvas,
  private val scale: Float,
  private val fontScale: Float
) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

  private fun fill(color: Int) = paint.apply {
    reset()
    isAntiAlias = true
    this.color = color
  }

  private fun px(rect: RectF) = RectF(rect.left * scale, rect.top * scale, rect.right * scale, rect.bottom * scale)

  fun panel(rect: RectF, radius: Float, color: Int, border: Int? = null) {
    canvas.drawRoundRect(px(rect), radius * scale, radius * scale, fill(color))
    if (border == null) return
    val inset = 0.5f
    val line = RectF(rect).apply { inset(inset, inset) }
    fill(border).apply {
      style = Paint.Style.STROKE
      strokeWidth = scale
    }
    canvas.drawRoundRect(px(line), (radius - inset) * scale, (radius - inset) * scale, paint)
  }

  fun dot(cx: Float, cy: Float, radius: Float, color: Int) = canvas.drawCircle(cx * scale, cy * scale, radius * scale, fill(color))

  fun divider(left: Float, right: Float, y: Float, color: Int) =
    canvas.drawRect(left * scale, y * scale, right * scale, y * scale + max(1f, scale / 2), fill(color))

  fun icon(data: String, rect: RectF, color: Int) {
    val path = PathParser.createPathFromPathData(data)
    val size = rect.width() * scale / WidgetIcons.SIZE
    path.transform(Matrix().apply {
      setScale(size, size)
      postTranslate(rect.left * scale, rect.top * scale)
    })
    canvas.drawPath(path, fill(color))
  }

  fun iconAt(data: String, cx: Float, cy: Float, size: Float, color: Int) =
    icon(data, RectF(cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2), color)

  private fun textPaint(style: TextStyle, color: Int) = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
    typeface = style.font.typeface(context)
    textSize = style.size * fontScale * scale
    this.color = color
    if (style.tabular) fontFeatureSettings = "tnum"
  }

  fun textWidth(text: String, style: TextStyle): Float = ceil(textPaint(style, 0).measureText(text)) / scale

  fun lineHeight(style: TextStyle): Float = textPaint(style, 0).fontMetrics.let { (it.descent - it.ascent) / scale }

  /** Returns the height it took. */
  fun text(text: String, left: Float, top: Float, right: Float, style: TextStyle, color: Int, maxLines: Int = 1, alignEnd: Boolean = false): Float {
    val width = ((right - left) * scale).toInt()
    if (width <= 0 || text.isEmpty()) return 0f
    val layout = StaticLayout.Builder.obtain(text, 0, text.length, textPaint(style, color), width)
      .setAlignment(if (alignEnd) Layout.Alignment.ALIGN_OPPOSITE else Layout.Alignment.ALIGN_NORMAL)
      .setIncludePad(false)
      .setMaxLines(maxLines)
      .setEllipsize(TextUtils.TruncateAt.END)
      .build()
    canvas.save()
    canvas.translate(left * scale, top * scale)
    layout.draw(canvas)
    canvas.restore()
    return layout.height / scale
  }

  fun textCentered(text: String, rect: RectF, style: TextStyle, color: Int) {
    val width = minOf(textWidth(text, style) + 1, rect.width())
    text(text, rect.centerX() - width / 2, rect.centerY() - lineHeight(style) / 2, rect.centerX() + width / 2, style, color)
  }

  fun bar(rect: RectF, ratio: Float, color: Int, track: Int) {
    val radius = rect.height() / 2
    panel(rect, radius, track)
    if (ratio <= 0f) return
    val end = rect.left + max(rect.height(), rect.width() * ratio.coerceAtMost(1f))
    panel(RectF(rect.left, rect.top, end, rect.bottom), radius, color)
  }

  /** One column per day; quiet days keep a stub so the week always reads as seven. */
  fun columns(rect: RectF, values: List<Float>, color: Int, muted: Int, gap: Float = 4f) {
    if (values.isEmpty()) return
    val width = (rect.width() - gap * (values.size - 1)) / values.size
    values.forEachIndexed { index, value ->
      val left = rect.left + index * (width + gap)
      val height = max(3f, rect.height() * value.coerceIn(0f, 1f))
      panel(RectF(left, rect.bottom - height, left + width, rect.bottom), minOf(3f, width / 2), if (index == values.lastIndex) color else muted)
    }
  }

  fun sparkline(rect: RectF, values: List<Float>, color: Int) {
    if (values.size < 2) return
    val step = rect.width() / (values.size - 1)
    val line = Path()
    values.forEachIndexed { index, value ->
      val x = (rect.left + index * step) * scale
      val y = (rect.bottom - rect.height() * value.coerceIn(0f, 1f)) * scale
      if (index == 0) line.moveTo(x, y) else line.lineTo(x, y)
    }
    val area = Path(line).apply {
      lineTo(rect.right * scale, rect.bottom * scale)
      lineTo(rect.left * scale, rect.bottom * scale)
      close()
    }
    fill(color).shader = LinearGradient(
      0f, rect.top * scale, 0f, rect.bottom * scale,
      ColorUtils.setAlphaComponent(color, 70), ColorUtils.setAlphaComponent(color, 0), Shader.TileMode.CLAMP
    )
    canvas.drawPath(area, paint)
    fill(color).apply {
      style = Paint.Style.STROKE
      strokeWidth = 1.5f * scale
      strokeJoin = Paint.Join.ROUND
      strokeCap = Paint.Cap.ROUND
    }
    canvas.drawPath(line, paint)
  }
}
