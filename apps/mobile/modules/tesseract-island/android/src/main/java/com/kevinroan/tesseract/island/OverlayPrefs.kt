package com.kevinroan.tesseract.island

import android.content.Context
import android.graphics.Rect

/** Where the bubble and the chat window were left, and whether shaking opens the chat. */
class OverlayPrefs(context: Context) {
  private val prefs = context.applicationContext.getSharedPreferences("overlay", Context.MODE_PRIVATE)

  var shake: Boolean
    get() = prefs.getBoolean("shake", true)
    set(value) = prefs.edit().putBoolean("shake", value).apply()

  var bubbleOnRight: Boolean
    get() = prefs.getBoolean("bubbleRight", true)
    set(value) = prefs.edit().putBoolean("bubbleRight", value).apply()

  /** Share of the free height above the bubble. */
  var bubbleOffset: Float
    get() = prefs.getFloat("bubbleOffset", 0.35f)
    set(value) = prefs.edit().putFloat("bubbleOffset", value).apply()

  var windowBounds: Rect?
    get() = prefs.getString("window", null)?.let(Rect::unflattenFromString)
    set(value) = prefs.edit().putString("window", value?.flattenToString()).apply()
}
