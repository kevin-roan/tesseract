package com.kevinroan.tesseract.island

import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.util.DisplayMetrics
import android.view.WindowInsets
import android.view.WindowManager

/** The part of the display that system bars and cutouts leave free, in screen coordinates. */
object Screen {
  fun usable(context: Context): Rect {
    val manager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val metrics = manager.maximumWindowMetrics
      val insets = metrics.windowInsets.getInsetsIgnoringVisibility(
        WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
      )
      return Rect(metrics.bounds).apply {
        left += insets.left
        top += insets.top
        right -= insets.right
        bottom -= insets.bottom
      }
    }
    val metrics = DisplayMetrics()
    @Suppress("DEPRECATION")
    manager.defaultDisplay.getMetrics(metrics)
    val statusBar = context.resources.getIdentifier("status_bar_height", "dimen", "android")
      .takeIf { it > 0 }
      ?.let(context.resources::getDimensionPixelSize) ?: 0
    return Rect(0, statusBar, metrics.widthPixels, metrics.heightPixels)
  }

  fun dp(context: Context, value: Int): Int = (value * context.resources.displayMetrics.density).toInt()
}
