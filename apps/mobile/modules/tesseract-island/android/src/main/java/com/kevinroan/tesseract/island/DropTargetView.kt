package com.kevinroan.tesseract.island

import android.content.ClipData
import android.content.ClipDescription
import android.content.Context
import android.net.Uri
import android.os.Build
import android.view.DragAndDropPermissions
import android.view.DragEvent
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.util.UUID
import kotlin.concurrent.thread

/** Takes drags from any app over its whole area, before text fields inside it do; touches are left alone. */
class DropTargetView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onDropActive by EventDispatcher()
  private val onDropItems by EventDispatcher()

  var dropEnabled = true

  override fun dispatchDragEvent(event: DragEvent): Boolean = when (event.action) {
    DragEvent.ACTION_DRAG_STARTED -> dropEnabled && event.localState == null
    DragEvent.ACTION_DRAG_ENTERED -> {
      onDropActive(mapOf("active" to true))
      true
    }
    DragEvent.ACTION_DRAG_EXITED, DragEvent.ACTION_DRAG_ENDED -> {
      onDropActive(mapOf("active" to false))
      true
    }
    DragEvent.ACTION_DROP -> take(event)
    else -> true
  }

  private fun take(event: DragEvent): Boolean {
    onDropActive(mapOf("active" to false))
    val clip = event.clipData ?: return false
    val permissions = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      appContext.currentActivity?.requestDragAndDropPermissions(event)
    } else {
      null
    }
    collect(clip, event.clipDescription, permissions)
    return true
  }

  private fun collect(clip: ClipData, description: ClipDescription?, permissions: DragAndDropPermissions?) {
    val fallbackType = description?.takeIf { it.mimeTypeCount > 0 }?.getMimeType(0)
    thread(name = "island-drop") {
      val items = (0 until clip.itemCount).mapNotNull { index -> read(clip.getItemAt(index), fallbackType) }
      post {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) permissions?.release()
        if (items.isNotEmpty()) onDropItems(mapOf("items" to items))
      }
    }
  }

  private fun read(item: ClipData.Item, fallbackType: String?): Map<String, Any?>? {
    val uri = item.uri
    if (uri != null && uri.scheme == "content") {
      val copied = runCatching {
        ContentFiles.copy(context, uri, fallbackType) { extension ->
          File(IslandStore.cacheDir(context), "${UUID.randomUUID()}.$extension")
        }
      }.getOrNull() ?: return null
      return shared(copied.kind, Uri.fromFile(copied.file).toString(), null, copied.name, copied.mimeType, copied.sizeBytes)
    }
    val text = item.text?.toString() ?: uri?.toString()
    if (text.isNullOrBlank()) return null
    val link = ContentFiles.isLink(text)
    return shared(if (link) "url" else "text", null, text, if (link) "Link" else "Text", "text/plain", text.toByteArray().size.toLong())
  }

  private fun shared(kind: String, uri: String?, text: String?, name: String, mimeType: String, size: Long) = mapOf(
    "id" to UUID.randomUUID().toString(),
    "kind" to kind,
    "uri" to uri,
    "text" to text,
    "name" to name,
    "mimeType" to mimeType,
    "sizeBytes" to size,
    "createdAt" to IslandStore.isoNow()
  )
}
