package com.kevinroan.tesseract.island

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import java.io.File

data class CopiedFile(val file: File, val name: String, val mimeType: String, val sizeBytes: Long) {
  val kind: String
    get() = if (mimeType.startsWith("image/")) "image" else "file"
}

object ContentFiles {
  /** Copies a shared or dropped `content://` item to a file made by `target`, or returns null when it cannot be read. */
  fun copy(context: Context, uri: Uri, fallbackType: String?, target: (extension: String) -> File): CopiedFile? {
    val resolver = context.contentResolver
    val mimeType = resolver.getType(uri) ?: fallbackType?.takeIf { !it.endsWith("/*") } ?: "application/octet-stream"
    val name = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
      if (cursor.moveToFirst()) cursor.getString(0) else null
    }
    val extension = name?.substringAfterLast('.', "")?.takeIf { it.isNotEmpty() }
      ?: MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType)
      ?: "bin"
    val file = target(extension)
    resolver.openInputStream(uri)?.use { input -> file.outputStream().use { input.copyTo(it) } } ?: return null
    return CopiedFile(file, name ?: file.name, mimeType, file.length())
  }

  fun isLink(text: String): Boolean = text.trim().let { it.startsWith("http://") || it.startsWith("https://") }
}
