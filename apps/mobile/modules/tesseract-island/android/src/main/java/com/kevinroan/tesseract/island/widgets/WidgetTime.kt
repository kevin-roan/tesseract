package com.kevinroan.tesseract.island.widgets

import android.content.Context
import android.text.format.DateFormat
import android.text.format.DateUtils
import java.util.Calendar
import java.util.Date
import kotlin.math.abs

/** Clock times instead of "5 min ago": a widget is redrawn rarely, and these stay true in between. */
internal object WidgetTime {
  private const val WEEK_MS = 6 * DateUtils.DAY_IN_MILLIS

  private fun clock(context: Context, at: Long): String = DateFormat.getTimeFormat(context).format(Date(at))

  private fun weekday(context: Context, at: Long): String =
    DateUtils.formatDateTime(context, at, DateUtils.FORMAT_SHOW_WEEKDAY or DateUtils.FORMAT_ABBREV_WEEKDAY)

  private fun date(context: Context, at: Long): String =
    DateUtils.formatDateTime(context, at, DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_ABBREV_MONTH or DateUtils.FORMAT_NO_YEAR)

  private fun isSameDay(a: Long, b: Long): Boolean {
    val first = Calendar.getInstance().apply { timeInMillis = a }
    val second = Calendar.getInstance().apply { timeInMillis = b }
    return first[Calendar.YEAR] == second[Calendar.YEAR] && first[Calendar.DAY_OF_YEAR] == second[Calendar.DAY_OF_YEAR]
  }

  fun stamp(context: Context, at: Long, now: Long): String = when {
    isSameDay(at, now) -> clock(context, at)
    abs(now - at) < WEEK_MS -> weekday(context, at)
    else -> date(context, at)
  }

  fun reset(context: Context, limit: WidgetLimit, now: Long): String {
    val at = limit.resetsAt ?: return "Starts with a message"
    return when {
      limit.hasReset(now) -> "Just reset"
      isSameDay(at, now) || at - now < 12 * DateUtils.HOUR_IN_MILLIS -> "Resets ${clock(context, at)}"
      at - now < WEEK_MS -> "Resets ${weekday(context, at)} ${clock(context, at)}"
      else -> "Resets ${date(context, at)}"
    }
  }
}
