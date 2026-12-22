package com.kevinroan.tesseract.island

import android.os.Bundle

/** Talks to the `TesseractFloatingChat` root component; the module forwards these as device events. */
object FloatingEvents {
  const val EXTRA_RUN_ID = "runId"
  const val EXTRA_ATTACH = "attach"
  const val PROP_MAIN_ALIVE = "mainAlive"
  const val EVENT_OPEN = "tesseract.floatingChat.open"
  const val EVENT_MAIN = "tesseract.floatingChat.main"

  @Volatile var emit: ((String, Bundle) -> Unit)? = null

  fun open(runId: String?, attach: String?) {
    emit?.invoke(EVENT_OPEN, props(runId, attach))
  }

  fun mainAlive(alive: Boolean) {
    emit?.invoke(EVENT_MAIN, Bundle().apply { putBoolean(PROP_MAIN_ALIVE, alive) })
  }

  fun props(runId: String?, attach: String?) = Bundle().apply {
    putString(EXTRA_RUN_ID, runId)
    putString(EXTRA_ATTACH, attach)
    putBoolean(PROP_MAIN_ALIVE, AppWindows.mainAlive)
  }
}
