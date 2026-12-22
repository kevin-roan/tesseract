package com.kevinroan.tesseract.island

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.RemoteInput
import java.util.UUID

class IslandActionReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_STOP = "com.kevinroan.tesseract.island.STOP"
    /** Text typed into the notification: a new chat, or the answer when the intent carries a question. */
    const val ACTION_REPLY = "com.kevinroan.tesseract.island.REPLY"
    /** One of the question's options. */
    const val ACTION_ANSWER = "com.kevinroan.tesseract.island.ANSWER"
    const val EXTRA_RUN_ID = "runId"
    const val EXTRA_QUESTION_ID = "questionId"
    const val EXTRA_ANSWER = "answer"
    const val KEY_TEXT = "text"
  }

  override fun onReceive(context: Context, intent: Intent) {
    val runId = intent.getStringExtra(EXTRA_RUN_ID)
    when (intent.action) {
      ACTION_STOP -> IslandStore.dispatchAction(context, "stop", mapOf("runId" to runId))
      ACTION_ANSWER -> intent.getStringExtra(EXTRA_ANSWER)?.let { send(context, it, runId, intent.getStringExtra(EXTRA_QUESTION_ID)) }
      ACTION_REPLY -> {
        val text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(KEY_TEXT)?.toString()?.trim()
        if (text.isNullOrEmpty()) IslandNotification.refresh(context)
        else send(context, text, runId, intent.getStringExtra(EXTRA_QUESTION_ID))
      }
    }
  }

  private fun send(context: Context, text: String, runId: String?, questionId: String?) {
    val id = UUID.randomUUID().toString()
    val delivered = if (runId != null && questionId != null) {
      IslandStore.dispatchAction(context, "answer", mapOf("id" to id, "runId" to runId, "questionId" to questionId, "answer" to text))
    } else {
      IslandStore.dispatchAction(context, "ask", mapOf("id" to id, "text" to text))
    }
    IslandNotification.sending(context, id, text, delivered)
  }
}
