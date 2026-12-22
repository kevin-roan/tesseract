package com.kevinroan.tesseract.island

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Outline
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * The floating chat over other apps: a card-sized activity on the app's own React host, so sheets, pickers and
 * permission prompts work as in the app. Touches outside the card reach the app underneath.
 * It is moved to the back instead of finished, which keeps the draft.
 */
class FloatingChatActivity : ReactActivity() {
  companion object {
    const val COMPONENT = "TesseractFloatingChat"
    private const val WIDTH_DP = 380
    private const val HEIGHT_DP = 560
    private const val MIN_WIDTH_DP = 280
    private const val MIN_HEIGHT_DP = 260
    private const val MARGIN_DP = 10
    private const val GRABBER_DP = 22
    private const val HANDLE_DP = 28
    private const val RADIUS_DP = 24

    fun intent(context: Context, runId: String? = null, attach: String? = null): Intent =
      Intent(context, FloatingChatActivity::class.java)
        .putExtra(FloatingEvents.EXTRA_RUN_ID, runId)
        .putExtra(FloatingEvents.EXTRA_ATTACH, attach)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)

    fun open(context: Context, runId: String? = null, attach: String? = null) {
      runCatching { context.startActivity(intent(context, runId, attach)) }
    }
  }

  var awaitingResult = false
    private set

  /** Where the user put the card; `applied` differs from it only while the keyboard is up. */
  private val bounds = Rect()
  private val applied = Rect()
  private var keyboardTop: Int? = null
  private lateinit var card: LinearLayout

  override fun getMainComponentName(): String = COMPONENT

  override fun createReactActivityDelegate(): ReactActivityDelegate {
    val base = object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle = FloatingEvents.props(
        intent?.getStringExtra(FloatingEvents.EXTRA_RUN_ID),
        intent?.getStringExtra(FloatingEvents.EXTRA_ATTACH)
      )

      /** React Native asserts that only its current activity pauses; with two of ours that may not be this one. */
      override fun onPause() {
        val current = reactHost?.currentReactContext?.currentActivity
        if (current == null || current === this@FloatingChatActivity) super.onPause()
      }
    }
    // The `expo` project depends on this module, so its delegate wrapper cannot be a compile-time dependency.
    return runCatching {
      Class.forName("expo.modules.ReactActivityDelegateWrapper")
        .getConstructor(ReactActivity::class.java, ReactActivityDelegate::class.java)
        .newInstance(this, base) as ReactActivityDelegate
    }.getOrDefault(base)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    window.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL)
    window.setSoftInputMode(
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING
      } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
      }
    )
    setFinishOnTouchOutside(false)
    bounds.set(OverlayPrefs(this).windowBounds ?: defaultBounds())
    clamp()
    apply()
  }

  /** React Native hands its root here; it goes into the card under the grabber. */
  override fun setContentView(view: View) {
    (view.parent as? ViewGroup)?.removeView(view)
    super.setContentView(buildCard(view))
    colorCard()
    trackKeyboard()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    val runId = intent.getStringExtra(FloatingEvents.EXTRA_RUN_ID)
    val attach = intent.getStringExtra(FloatingEvents.EXTRA_ATTACH)
    if (runId != null || attach != null) FloatingEvents.open(runId, attach)
  }

  override fun onResume() {
    super.onResume()
    awaitingResult = false
    AppWindows.changed()
  }

  @Suppress("DEPRECATION")
  override fun startActivityForResult(intent: Intent, requestCode: Int, options: Bundle?) {
    awaitingResult = requestCode >= 0
    super.startActivityForResult(intent, requestCode, options)
  }

  override fun invokeDefaultOnBackPressed() = minimize()

  fun minimize() {
    awaitingResult = false
    moveTaskToBack(true)
    AppWindows.changed()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    keyboardTop = null
    clamp()
    apply()
    if (::card.isInitialized) colorCard()
  }

  private fun buildCard(content: View): View {
    val radius = Screen.dp(this, RADIUS_DP).toFloat()
    card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      clipToOutline = true
      foreground = GradientDrawable().apply {
        cornerRadius = radius
        setStroke(Screen.dp(context, 1), getColor(R.color.overlay_card_stroke))
      }
      outlineProvider = object : ViewOutlineProvider() {
        override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(0, 0, view.width, view.height, radius)
      }
    }
    val grabber = FrameLayout(this).apply {
      contentDescription = getString(R.string.overlay_grabber_label)
      addView(
        View(context).apply { setBackgroundResource(R.drawable.overlay_grabber) },
        FrameLayout.LayoutParams(Screen.dp(context, 36), Screen.dp(context, 4), Gravity.CENTER)
      )
    }
    drag(grabber) { start, dx, dy -> bounds.set(start.left + dx, start.top + dy, start.right + dx, start.bottom + dy) }
    card.addView(grabber, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Screen.dp(this, GRABBER_DP)))
    card.addView(content, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

    val handle = ImageView(this).apply {
      setImageResource(R.drawable.overlay_resize)
      scaleType = ImageView.ScaleType.CENTER
      contentDescription = getString(R.string.overlay_resize_label)
    }
    drag(handle) { start, dx, dy -> bounds.set(start.left, start.top, start.right + dx, start.bottom + dy) }
    val side = Screen.dp(this, HANDLE_DP)
    return FrameLayout(this).apply {
      addView(card, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      addView(handle, FrameLayout.LayoutParams(side, side, Gravity.BOTTOM or Gravity.END))
    }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun drag(view: View, update: (start: Rect, dx: Int, dy: Int) -> Unit) {
    val start = Rect()
    var downX = 0f
    var downY = 0f
    view.setOnTouchListener { _, event ->
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          start.set(bounds)
          downX = event.rawX
          downY = event.rawY
        }
        MotionEvent.ACTION_MOVE -> {
          update(start, (event.rawX - downX).toInt(), (event.rawY - downY).toInt())
          clamp()
          apply()
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> OverlayPrefs(this).windowBounds = bounds
      }
      true
    }
  }

  private fun defaultBounds(): Rect {
    val area = Screen.usable(this)
    val margin = Screen.dp(this, MARGIN_DP)
    val width = minOf(Screen.dp(this, WIDTH_DP), area.width() - margin * 2)
    val height = minOf(Screen.dp(this, HEIGHT_DP), area.height() - margin * 2)
    val left = area.centerX() - width / 2
    val top = area.top + (area.height() - height) / 3
    return Rect(left, top, left + width, top + height)
  }

  /** Keeps the card on screen and big enough to use, also after a rotation. */
  private fun clamp() {
    val area = Screen.usable(this)
    val width = bounds.width().coerceIn(minOf(Screen.dp(this, MIN_WIDTH_DP), area.width()), area.width())
    val height = bounds.height().coerceIn(minOf(Screen.dp(this, MIN_HEIGHT_DP), area.height()), area.height())
    val left = bounds.left.coerceIn(area.left, area.right - width)
    val top = bounds.top.coerceIn(area.top, area.bottom - height)
    bounds.set(left, top, left + width, top + height)
  }

  /** With the keyboard up the card rises above it, and shrinks once it reaches the top. */
  private fun apply() {
    val next = Rect(bounds)
    keyboardTop?.let { limit ->
      val overlap = next.bottom - limit
      if (overlap > 0) {
        val top = (next.top - overlap).coerceAtLeast(Screen.usable(this).top)
        next.set(next.left, top, next.right, limit)
      }
    }
    if (next == applied) return
    applied.set(next)
    window.attributes = window.attributes.apply {
      gravity = Gravity.TOP or Gravity.START
      x = next.left
      y = next.top
      width = next.width()
      height = next.height()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) fitInsetsTypes = 0
      flags = flags or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
    }
  }

  /**
   * Insets are relative to the card, so the keyboard's edge is only known while it overlaps it; that edge is kept
   * until the keyboard goes away.
   */
  private fun trackKeyboard() {
    ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { view, insets ->
      val overlap = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      val next = when {
        !insets.isVisible(WindowInsetsCompat.Type.ime()) -> null
        overlap > 0 -> applied.bottom - overlap
        else -> keyboardTop
      }
      if (next != keyboardTop) {
        keyboardTop = next
        view.post { apply() }
      }
      ViewCompat.onApplyWindowInsets(view, insets)
    }
  }

  private fun colorCard() {
    val dark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    card.setBackgroundColor(getColor(if (dark) R.color.overlay_card_dark else R.color.overlay_card_light))
  }
}
