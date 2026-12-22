package com.kevinroan.tesseract.island

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.widget.ImageView
import kotlin.math.abs
import kotlin.math.hypot

/** The chat button over other apps: drag it anywhere, it settles on a side; drop it on the cross to turn it off. */
class OverlayBubble(
  private val context: Context,
  private val onTap: () -> Unit,
  private val onDismiss: () -> Unit
) {
  private companion object {
    const val SIZE_DP = 56
    const val PADDING_DP = 15
    const val MARGIN_DP = 6
    const val TARGET_DP = 64
    const val TARGET_MARGIN_DP = 40
    const val CATCH_DP = 72
    const val SETTLE_MS = 220L
    const val PRESSED_SCALE = 0.94f
    const val CAUGHT_SCALE = 1.2f
  }

  private val manager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  private val prefs = OverlayPrefs(context)
  private val size = Screen.dp(context, SIZE_DP)
  private val margin = Screen.dp(context, MARGIN_DP)
  private val targetSize = Screen.dp(context, TARGET_DP)

  private val bubble = circle(R.drawable.ic_overlay_chat, PADDING_DP, R.color.overlay_bubble).apply {
    contentDescription = context.getString(R.string.overlay_bubble_label)
  }
  private val target = circle(R.drawable.ic_overlay_close, PADDING_DP + 4, R.color.overlay_target)
  private val params = layout(size, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
  private val targetParams = layout(
    targetSize,
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
  )
  private var shown = false
  private var targetShown = false
  private var settle: ValueAnimator? = null

  init {
    attachTouch()
  }

  fun show() {
    if (shown) return
    place()
    shown = runCatching { manager.addView(bubble, params) }.isSuccess
  }

  fun hide() {
    settle?.cancel()
    hideTarget()
    if (!shown) return
    shown = false
    runCatching { manager.removeView(bubble) }
  }

  /** Puts the bubble back on its side after a rotation. */
  fun reposition() {
    place()
    move()
  }

  private fun place() {
    val area = Screen.usable(context)
    val free = (area.height() - size).coerceAtLeast(0)
    params.x = if (prefs.bubbleOnRight) area.right - size - margin else area.left + margin
    params.y = area.top + (free * prefs.bubbleOffset.coerceIn(0f, 1f)).toInt()
  }

  private fun move() {
    if (shown) runCatching { manager.updateViewLayout(bubble, params) }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun attachTouch() {
    val slop = ViewConfiguration.get(context).scaledTouchSlop
    var downX = 0f
    var downY = 0f
    var startX = 0
    var startY = 0
    var dragging = false
    var caught = false
    bubble.setOnClickListener { onTap() }
    bubble.setOnTouchListener { view, event ->
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          settle?.cancel()
          downX = event.rawX
          downY = event.rawY
          startX = params.x
          startY = params.y
          dragging = false
          caught = false
          scale(view, PRESSED_SCALE)
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = event.rawX - downX
          val dy = event.rawY - downY
          if (!dragging && hypot(dx, dy) > slop) {
            dragging = true
            showTarget()
          }
          if (dragging) {
            params.x = startX + dx.toInt()
            params.y = startY + dy.toInt()
            val over = overTarget()
            if (over != caught) {
              caught = over
              scale(target, if (over) CAUGHT_SCALE else 1f)
              if (over) view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
            }
            move()
          }
        }
        MotionEvent.ACTION_UP -> {
          scale(view, 1f)
          hideTarget()
          when {
            !dragging -> view.performClick()
            caught -> onDismiss()
            else -> dock()
          }
        }
        MotionEvent.ACTION_CANCEL -> {
          scale(view, 1f)
          hideTarget()
          if (dragging) dock()
        }
      }
      true
    }
  }

  private fun dock() {
    val area = Screen.usable(context)
    val free = (area.height() - size).coerceAtLeast(1)
    prefs.bubbleOnRight = params.x + size / 2 > area.centerX()
    prefs.bubbleOffset = ((params.y - area.top).toFloat() / free).coerceIn(0f, 1f)
    val fromX = params.x
    val fromY = params.y
    place()
    val toX = params.x
    val toY = params.y
    settle = ValueAnimator.ofFloat(0f, 1f).apply {
      duration = SETTLE_MS
      interpolator = DecelerateInterpolator()
      addUpdateListener { animator ->
        val t = animator.animatedValue as Float
        params.x = (fromX + (toX - fromX) * t).toInt()
        params.y = (fromY + (toY - fromY) * t).toInt()
        move()
      }
      start()
    }
  }

  private fun overTarget(): Boolean {
    val reach = Screen.dp(context, CATCH_DP)
    val dx = (params.x + size / 2) - (targetParams.x + targetSize / 2)
    val dy = (params.y + size / 2) - (targetParams.y + targetSize / 2)
    return abs(dx) < reach && abs(dy) < reach
  }

  private fun showTarget() {
    if (targetShown) return
    val area = Screen.usable(context)
    targetParams.x = area.centerX() - targetSize / 2
    targetParams.y = area.bottom - targetSize - Screen.dp(context, TARGET_MARGIN_DP)
    target.scaleX = 1f
    target.scaleY = 1f
    targetShown = runCatching { manager.addView(target, targetParams) }.isSuccess
  }

  private fun hideTarget() {
    if (!targetShown) return
    targetShown = false
    runCatching { manager.removeView(target) }
  }

  private fun scale(view: View, to: Float) {
    view.animate().scaleX(to).scaleY(to).setDuration(120).start()
  }

  private fun circle(icon: Int, paddingDp: Int, color: Int) = ImageView(context).apply {
    val padding = Screen.dp(context, paddingDp)
    setPadding(padding, padding, padding, padding)
    setImageResource(icon)
    background = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(context.getColor(color))
      setStroke(Screen.dp(context, 1), context.getColor(R.color.overlay_hairline))
    }
  }

  private fun layout(side: Int, flags: Int): WindowManager.LayoutParams {
    @Suppress("DEPRECATION")
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      WindowManager.LayoutParams.TYPE_PHONE
    }
    return WindowManager.LayoutParams(
      side,
      side,
      type,
      flags or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) fitInsetsTypes = 0
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }
  }
}
