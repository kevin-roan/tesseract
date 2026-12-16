package com.kevinroan.tesseract.tailnet

object TailnetLibrary {
  const val linked = false

  private const val MISSING =
    "This build has no tailnet library. Run native/tailnet/scripts/build-android.sh and rebuild the app."

  fun start(stateDir: String, controlUrl: String, authKey: String, hostname: String): Unit =
    throw UnsupportedOperationException(MISSING)

  fun stop() = Unit

  fun login(): Unit = throw UnsupportedOperationException(MISSING)

  fun logout() = Unit

  fun statusJson(): String = ""

  fun forward(host: String, port: Long): Long = throw UnsupportedOperationException(MISSING)

  fun closeForward(host: String, port: Long) = Unit

  fun claim(host: String, port: Long): String = throw UnsupportedOperationException(MISSING)

  fun fileTargets(): String = throw UnsupportedOperationException(MISSING)

  fun sendFile(peerId: String, name: String, path: String): Unit = throw UnsupportedOperationException(MISSING)

  fun waitingFiles(): String = throw UnsupportedOperationException(MISSING)

  fun receiveFile(name: String, destDir: String): String = throw UnsupportedOperationException(MISSING)

  fun deleteWaitingFile(name: String): Unit = throw UnsupportedOperationException(MISSING)
}
