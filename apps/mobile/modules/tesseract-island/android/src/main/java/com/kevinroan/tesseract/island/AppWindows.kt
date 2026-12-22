package com.kevinroan.tesseract.island

import android.app.Activity
import android.app.Application
import android.os.Bundle
import com.facebook.react.ReactActivity
import java.lang.ref.WeakReference

/** Which Tesseract windows exist and which are on screen, so the bubble only shows over other apps. */
object AppWindows : Application.ActivityLifecycleCallbacks {
  private val visible = mutableSetOf<Int>()
  private val mains = mutableSetOf<Int>()
  private var floatingRef: WeakReference<FloatingChatActivity>? = null
  private val listeners = mutableSetOf<() -> Unit>()

  /** Called when a React activity is gone while another one is still there. */
  var onReactActivityDestroyed: (() -> Unit)? = null

  val floating: FloatingChatActivity?
    get() = floatingRef?.get()?.takeIf { !it.isDestroyed && !it.isFinishing }

  val mainAlive: Boolean
    get() = mains.isNotEmpty()

  val anyVisible: Boolean
    get() = visible.isNotEmpty()

  val floatingVisible: Boolean
    get() = floating?.let { id(it) in visible } ?: false

  /** The chat window waits under a picker or camera it opened. */
  val floatingAwaitsResult: Boolean
    get() = floating?.awaitingResult ?: false

  fun install(application: Application) {
    application.registerActivityLifecycleCallbacks(this)
  }

  fun addListener(listener: () -> Unit) {
    listeners += listener
  }

  fun removeListener(listener: () -> Unit) {
    listeners -= listener
  }

  fun changed() = listeners.toList().forEach { it() }

  private fun id(activity: Activity) = System.identityHashCode(activity)

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
    when (activity) {
      is FloatingChatActivity -> floatingRef = WeakReference(activity)
      is ReactActivity -> {
        mains += id(activity)
        FloatingEvents.mainAlive(true)
      }
    }
  }

  override fun onActivityStarted(activity: Activity) {
    if (activity !is ReactActivity) return
    visible += id(activity)
    changed()
  }

  override fun onActivityStopped(activity: Activity) {
    if (visible.remove(id(activity))) changed()
  }

  override fun onActivityDestroyed(activity: Activity) {
    if (activity !is ReactActivity) return
    if (activity is FloatingChatActivity) {
      if (floatingRef?.get() === activity) floatingRef = null
    } else {
      mains -= id(activity)
      FloatingEvents.mainAlive(mainAlive)
    }
    if (floating != null || mainAlive) onReactActivityDestroyed?.invoke()
  }

  override fun onActivityResumed(activity: Activity) = Unit
  override fun onActivityPaused(activity: Activity) = Unit
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
}
