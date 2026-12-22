package com.kevinroan.tesseract.island

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import kotlin.concurrent.thread

class ShareReceiverActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val incoming = intent
    thread(name = "island-share") {
      val count = runCatching { ingest(incoming) }.getOrDefault(0)
      runOnUiThread {
        if (count > 0) {
          IslandStore.notifySharedItems(count)
          IslandLinks.open(this, IslandLinks.SHARE)
        }
        finish()
      }
    }
  }

  private fun ingest(intent: Intent): Int {
    val streams = when (intent.action) {
      Intent.ACTION_SEND -> listOfNotNull(intent.parcelable<Uri>(Intent.EXTRA_STREAM))
      Intent.ACTION_SEND_MULTIPLE -> intent.parcelableList<Uri>(Intent.EXTRA_STREAM)
      else -> emptyList()
    }
    var total = 0
    streams.forEach { uri -> total = copyStream(uri, intent.type) }
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)
    if (streams.isEmpty() && !text.isNullOrBlank()) {
      val isUrl = ContentFiles.isLink(text)
      total = IslandStore.addInboxItem(
        this,
        kind = if (isUrl) "url" else "text",
        file = null,
        text = text,
        name = intent.getStringExtra(Intent.EXTRA_SUBJECT) ?: if (isUrl) "Link" else "Text",
        mimeType = "text/plain",
        sizeBytes = text.toByteArray().size.toLong()
      )
    }
    return total
  }

  private fun copyStream(uri: Uri, intentType: String?): Int {
    val copied = ContentFiles.copy(this, uri, intentType) { IslandStore.newInboxFile(this, it) } ?: return 0
    return IslandStore.addInboxItem(
      this,
      kind = copied.kind,
      file = copied.file,
      text = null,
      name = copied.name,
      mimeType = copied.mimeType,
      sizeBytes = copied.sizeBytes
    )
  }

  @Suppress("DEPRECATION")
  private inline fun <reified T : android.os.Parcelable> Intent.parcelable(key: String): T? =
    if (android.os.Build.VERSION.SDK_INT >= 33) getParcelableExtra(key, T::class.java) else getParcelableExtra(key) as? T

  @Suppress("DEPRECATION")
  private inline fun <reified T : android.os.Parcelable> Intent.parcelableList(key: String): List<T> =
    (if (android.os.Build.VERSION.SDK_INT >= 33) getParcelableArrayListExtra(key, T::class.java) else getParcelableArrayListExtra<T>(key))
      ?.filterNotNull().orEmpty()
}
