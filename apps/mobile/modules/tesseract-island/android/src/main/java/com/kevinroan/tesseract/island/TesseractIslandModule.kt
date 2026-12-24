package com.kevinroan.tesseract.island

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.kevinroan.tesseract.island.widgets.Widgets
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class TesseractIslandModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var overlayRequest: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("TesseractIsland")

    Events("onIslandAction", "onPushToken", "onSharedItems", "onOverlayChange")

    OnCreate {
      IslandStore.onSharedItems = { count -> if (appContext.hasActiveReactInstance) sendEvent("onSharedItems", mapOf("count" to count)) }
      OverlayService.onRunningChange = { running -> if (appContext.hasActiveReactInstance) sendEvent("onOverlayChange", mapOf("running" to running)) }
      FloatingEvents.emit = { name, props -> emitDeviceEvent(name, props) }
      AppWindows.onReactActivityDestroyed = { Handler(Looper.getMainLooper()).post(::restoreActivityContracts) }
    }

    OnDestroy {
      IslandStore.onAction = null
      IslandStore.onSharedItems = null
      OverlayService.onRunningChange = null
      FloatingEvents.emit = null
      AppWindows.onReactActivityDestroyed = null
    }

    // Only while JS listens; otherwise actions wait in the queue for `drainActions`.
    OnStartObserving("onIslandAction") {
      IslandStore.onAction = { payload -> if (appContext.hasActiveReactInstance) sendEvent("onIslandAction", payload) }
    }

    OnStopObserving("onIslandAction") {
      IslandStore.onAction = null
    }

    OnActivityEntersForeground {
      overlayRequest?.resolve(OverlayService.allowed(context))
      overlayRequest = null
    }

    Function("isLiveActivitySupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.O }

    AsyncFunction("startActivity") { state: Map<String, Any?> -> postActivity(state) }

    AsyncFunction("updateActivity") { state: Map<String, Any?> ->
      postActivity(state)
      Unit
    }

    AsyncFunction("endActivity") {
      IslandNotification.cancel(context)
      IslandStore.setActivityId(context, null)
    }

    Function("currentActivityId") { IslandStore.activityId(context) }

    AsyncFunction("drainActions") { IslandStore.drainActions(context) }

    Function("canCaptureScreen") { source: String ->
      when (source) {
        "screen" -> Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
        else -> true
      }
    }

    AsyncFunction("captureScreen") { source: String, promise: Promise ->
      when (source) {
        "screen" -> captureWholeScreen(promise)
        else -> captureAppWindow(promise)
      }
    }

    AsyncFunction("cropImage") { uri: String, rect: Map<String, Any?> ->
      val source = ImageFiles.decode(context, uri)
      val cropped = ImageFiles.crop(
        source,
        rect.int("x"),
        rect.int("y"),
        rect.int("width"),
        rect.int("height")
      )
      val result = ImageFiles.writePng(cropped, ImageFiles.newPng(context))
      if (cropped !== source) cropped.recycle()
      source.recycle()
      result
    }

    AsyncFunction("recognizeText") { uri: String, promise: Promise ->
      val image = InputImage.fromFilePath(context, android.net.Uri.parse(uri))
      TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        .process(image)
        .addOnSuccessListener { result ->
          val blocks = result.textBlocks
            .sortedWith(compareBy({ it.boundingBox?.top ?: 0 }, { it.boundingBox?.left ?: 0 }))
            .map { block ->
              val box = block.boundingBox
              mapOf(
                "text" to block.text,
                "x" to (box?.left ?: 0),
                "y" to (box?.top ?: 0),
                "width" to (box?.width() ?: 0),
                "height" to (box?.height() ?: 0)
              )
            }
          val lines = result.textBlocks
            .flatMap { it.lines }
            .sortedWith(compareBy({ it.boundingBox?.top ?: 0 }, { it.boundingBox?.left ?: 0 }))
            .joinToString("\n") { it.text }
          promise.resolve(mapOf("text" to lines, "blocks" to blocks))
        }
        .addOnFailureListener { error -> promise.reject("E_RECOGNIZE", error.message, error) }
    }

    AsyncFunction("takeSharedItems") { IslandStore.takeInbox(context) }

    AsyncFunction("completeAction") { id: String, result: Map<String, Any?> ->
      IslandNotification.complete(context, id, result["message"] as? String)
    }

    AsyncFunction("setWidgetSnapshot") { snapshot: String? -> Widgets.store(context, snapshot) }

    Function("canDrawOverlays") { OverlayService.allowed(context) }

    AsyncFunction("requestOverlayPermission") { promise: Promise ->
      if (OverlayService.allowed(context)) {
        promise.resolve(true)
        return@AsyncFunction
      }
      overlayRequest?.resolve(false)
      overlayRequest = promise
      val request = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
      try {
        val activity = appContext.currentActivity
        if (activity != null) activity.startActivity(request) else context.startActivity(request.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (error: ActivityNotFoundException) {
        overlayRequest = null
        promise.resolve(false)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("startOverlay") { options: Map<String, Any?> ->
      if (!OverlayService.allowed(context)) throw OverlayNotAllowedException()
      OverlayService.start(context, options["shake"] != false)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopOverlay") { OverlayService.stop(context) }.runOnQueue(Queues.MAIN)

    Function("isOverlayRunning") { OverlayService.running }

    AsyncFunction("minimizeFloatingWindow") {
      AppWindows.floating?.minimize()
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openMainApp") { link: String ->
      IslandLinks.open(AppWindows.floating ?: context, link)
      AppWindows.floating?.minimize()
      Unit
    }.runOnQueue(Queues.MAIN)

    View(DropTargetView::class) {
      Events("onDropActive", "onDropItems")

      Prop("enabled") { view: DropTargetView, enabled: Boolean? -> view.dropEnabled = enabled != false }
    }
  }

  private fun emitDeviceEvent(name: String, props: Bundle) {
    (appContext.reactContext as? ReactContext)
      ?.takeIf { it.hasActiveReactInstance() }
      ?.emitDeviceEvent(name, Arguments.fromBundle(props))
  }

  /**
   * Expo ties the pickers' result contracts to the activity they were first registered with. When that one goes away
   * while our other one stays, they have to be registered again or every picker fails.
   */
  private fun restoreActivityContracts() {
    runCatching {
      val registry = appContext.registry
      registry.javaClass.declaredMethods
        .first { it.name.startsWith("registerActivityContracts") }
        .apply { isAccessible = true }
        .invoke(registry)
    }
  }

  private fun postActivity(state: Map<String, Any?>): String? {
    if (!IslandNotification.post(context, state)) return null
    val id = IslandNotification.NOTIFICATION_ID.toString()
    IslandStore.setActivityId(context, id)
    return id
  }

  private fun captureAppWindow(promise: Promise) {
    val activity = appContext.currentActivity
    if (activity == null) {
      promise.reject("E_NO_ACTIVITY", "No foreground activity to capture", null)
      return
    }
    Handler(Looper.getMainLooper()).post {
      ImageFiles.snapshotWindow(activity) { outcome ->
        outcome.fold(
          onSuccess = { bitmap ->
            Thread {
              try {
                val result = ImageFiles.writePng(bitmap, ImageFiles.newPng(context))
                bitmap.recycle()
                promise.resolve(result)
              } catch (error: Throwable) {
                promise.reject("E_CAPTURE", error.message, error)
              }
            }.start()
          },
          onFailure = { error -> promise.reject("E_CAPTURE", error.message, error) }
        )
      }
    }
  }

  private fun captureWholeScreen(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      promise.reject("E_UNSUPPORTED", "Screen capture needs Android 10 or newer", null)
      return
    }
    CaptureRequests.begin(promise)
    val launcher = appContext.currentActivity ?: context
    launcher.startActivity(CaptureActivity.intent(context, CaptureActivity.SOURCE_JS))
  }

  private fun Map<String, Any?>.int(key: String): Int = (this[key] as? Number)?.toInt() ?: 0
}

class OverlayNotAllowedException : CodedException("Tesseract may not display over other apps yet")
