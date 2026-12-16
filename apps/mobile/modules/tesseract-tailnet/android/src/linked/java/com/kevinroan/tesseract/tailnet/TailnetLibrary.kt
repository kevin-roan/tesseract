package com.kevinroan.tesseract.tailnet

import tailnet.Tailnet

object TailnetLibrary {
  const val linked = true

  fun start(stateDir: String, controlUrl: String, authKey: String, hostname: String) =
    Tailnet.start(stateDir, controlUrl, authKey, hostname)

  fun stop() = Tailnet.stop()

  fun login() = Tailnet.login()

  fun logout() = Tailnet.logout()

  fun statusJson(): String = Tailnet.statusJSON()

  fun forward(host: String, port: Long): Long = Tailnet.forward(host, port)

  fun closeForward(host: String, port: Long) = Tailnet.closeForward(host, port)

  fun claim(host: String, port: Long): String = Tailnet.claim(host, port)

  fun fileTargets(): String = Tailnet.fileTargets()

  fun sendFile(peerId: String, name: String, path: String) = Tailnet.sendFile(peerId, name, path)

  fun waitingFiles(): String = Tailnet.waitingFiles()

  fun receiveFile(name: String, destDir: String): String = Tailnet.receiveFile(name, destDir)

  fun deleteWaitingFile(name: String) = Tailnet.deleteWaitingFile(name)
}
