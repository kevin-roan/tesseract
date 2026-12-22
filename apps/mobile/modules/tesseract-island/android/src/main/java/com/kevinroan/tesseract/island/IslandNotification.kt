package com.kevinroan.tesseract.island

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.RemoteInput
import androidx.core.content.ContextCompat
import java.util.Locale

object IslandNotification {
  private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

  const val CHANNEL_ID = "island"
  const val NOTIFICATION_ID = 4101
  const val CAPTURE_CHANNEL_ID = "island-capture"
  const val CAPTURE_NOTIFICATION_ID = 4102

  const val OVERLAY_CHANNEL_ID = "island-overlay"
  const val OVERLAY_NOTIFICATION_ID = 4103

  private const val REQUEST_OPEN = 1
  private const val REQUEST_STOP = 2
  private const val REQUEST_CAPTURE = 3
  private const val REQUEST_CHAT = 4
  private const val REQUEST_REPLY = 5
  private const val REQUEST_ANSWER = 6
  private const val MAX_ACTIONS = 3
  private const val RESULT_SHOWN_MS = 4_000L
  private const val SEND_TIMEOUT_MS = 25_000L

  private data class Question(val id: String, val text: String, val options: List<String>)

  private data class Item(
    val id: String,
    val title: String,
    val project: String?,
    val state: String,
    val isRun: Boolean,
    val waiting: Boolean = false,
    val reply: String? = null,
    val question: Question? = null
  )

  /** What was typed or tapped in the notification, shown until the app says how it went. */
  private data class Sent(val id: String, val text: String, val status: String)

  private val handler = Handler(Looper.getMainLooper())
  private var state: Map<String, Any?>? = null
  private var sent: Sent? = null

  fun canPost(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      return false
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled()
  }

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL_ID, "Activity", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "Running agents and commands"
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      }
    )
    manager.createNotificationChannel(
      NotificationChannel(OVERLAY_CHANNEL_ID, "Chat button", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Shown while the chat button floats over other apps"
        setShowBadge(false)
      }
    )
    manager.createNotificationChannel(
      NotificationChannel(CAPTURE_CHANNEL_ID, "Screen capture", NotificationManager.IMPORTANCE_LOW).apply {
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      }
    )
  }

  @Synchronized
  fun post(context: Context, state: Map<String, Any?>): Boolean {
    this.state = state
    return show(context)
  }

  @Synchronized
  fun cancel(context: Context) {
    state = null
    if (sent == null) NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
  }

  /** Posts the notification again as it is, which also ends the reply field's spinner. */
  @Synchronized
  fun refresh(context: Context) {
    show(context)
  }

  /** `delivered` is false when the app is not running and the message waits for it. */
  @Synchronized
  fun sending(context: Context, id: String, text: String, delivered: Boolean) {
    sent = Sent(id, text, if (delivered) "Sending…" else "Sends when Tesseract opens")
    show(context)
    clearLater(context, id, if (delivered) SEND_TIMEOUT_MS else RESULT_SHOWN_MS)
  }

  @Synchronized
  fun complete(context: Context, id: String, message: String?) {
    val current = sent?.takeIf { it.id == id } ?: return
    sent = current.copy(status = message ?: "Sent")
    show(context)
    clearLater(context, id, RESULT_SHOWN_MS)
  }

  private fun clearLater(context: Context, id: String, delayMs: Long) {
    val app = context.applicationContext
    handler.postDelayed({ clearSent(app, id, delayMs) }, delayMs)
  }

  @Synchronized
  private fun clearSent(context: Context, id: String, delayMs: Long) {
    val current = sent?.takeIf { it.id == id } ?: return
    // The answer arrived since; its own timer clears it.
    if (delayMs == SEND_TIMEOUT_MS && current.status != "Sending…") return
    sent = null
    if (state == null) NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID) else show(context)
  }

  @SuppressLint("MissingPermission")
  private fun show(context: Context): Boolean {
    if (!canPost(context)) return false
    ensureChannels(context)
    NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, build(context, state.orEmpty()))
    return true
  }

  private fun build(context: Context, state: Map<String, Any?>): Notification {
    val items = items(state)
    val running = items.filter { it.state == "running" }
    val lead = running.firstOrNull()
    val question = lead?.question
    val sandboxName = state["sandboxName"] as? String
    val usage = state["usage"] as? Map<*, *>
    val todayTokens = (usage?.get("todayTokens") as? Number)?.toLong()
    val others = (running.size - 1).coerceAtLeast(0)

    val status = when {
      lead == null -> "Ask anything"
      lead.waiting -> "Waiting for you"
      others == 0 -> "Running"
      others == 1 -> "1 more running"
      else -> "$others more running"
    }
    val text = sent?.status ?: listOfNotNull(lead?.project ?: sandboxName, status).joinToString(" · ")

    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_island_status)
      .setContentTitle(lead?.title ?: "Tesseract")
      .setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(bigText(running, lead, text)))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(link(context, REQUEST_OPEN, IslandLinks.OPEN))

    sent?.let { builder.setRemoteInputHistory(arrayOf(it.text)) }

    if (todayTokens != null && todayTokens > 0) {
      val tokensLabel = "${formatTokens(todayTokens)} tok"
      builder.setSubText(tokensLabel)
      if (Build.VERSION.SDK_INT >= 36) builder.setShortCriticalText(tokensLabel)
    }
    if (Build.VERSION.SDK_INT >= 36) builder.setRequestPromotedOngoing(true)

    actions(context, lead, question).take(MAX_ACTIONS).forEach(builder::addAction)
    return builder.build()
  }

  private fun bigText(running: List<Item>, lead: Item?, text: String): String {
    val rest = running.drop(1).take(2).map { item ->
      listOfNotNull("●", item.title, item.project?.let { "— $it" }).joinToString(" ")
    }
    return (listOfNotNull(text, lead?.question?.text ?: lead?.reply) + rest).joinToString("\n")
  }

  /** Android shows three buttons at most: a question gets its options, everything else a text field, the chat and Stop. */
  private fun actions(context: Context, lead: Item?, question: Question?): List<NotificationCompat.Action> {
    if (lead != null && question != null) {
      val options = question.options.take(MAX_ACTIONS - 1).mapIndexed { index, option -> answer(context, index, lead.id, question.id, option) }
      return options + reply(context, "Answer", lead.id, question)
    }
    val last = if (lead != null) {
      val stop = Intent(context, IslandActionReceiver::class.java)
        .setAction(IslandActionReceiver.ACTION_STOP)
        .putExtra(IslandActionReceiver.EXTRA_RUN_ID, lead.id)
      action("Stop", PendingIntent.getBroadcast(context, REQUEST_STOP, stop, FLAGS))
    } else {
      val capture = CaptureActivity.intent(context, CaptureActivity.SOURCE_NOTIFICATION)
      action("Capture", PendingIntent.getActivity(context, REQUEST_CAPTURE, capture, FLAGS))
    }
    // A question too rich for buttons is answered in its chat, so the field would start an unrelated one.
    if (lead?.waiting == true) return listOf(chat(context, lead.id), last)
    return listOf(reply(context, "Ask", null, null), chat(context, null), last)
  }

  private fun answer(context: Context, index: Int, runId: String, questionId: String, option: String): NotificationCompat.Action {
    val intent = Intent(context, IslandActionReceiver::class.java)
      .setAction(IslandActionReceiver.ACTION_ANSWER)
      .putExtra(IslandActionReceiver.EXTRA_RUN_ID, runId)
      .putExtra(IslandActionReceiver.EXTRA_QUESTION_ID, questionId)
      .putExtra(IslandActionReceiver.EXTRA_ANSWER, option)
    return action(option, PendingIntent.getBroadcast(context, REQUEST_ANSWER + index, intent, FLAGS))
  }

  private fun reply(context: Context, label: String, runId: String?, question: Question?): NotificationCompat.Action {
    val intent = Intent(context, IslandActionReceiver::class.java).setAction(IslandActionReceiver.ACTION_REPLY)
    if (runId != null && question != null) {
      intent.putExtra(IslandActionReceiver.EXTRA_RUN_ID, runId).putExtra(IslandActionReceiver.EXTRA_QUESTION_ID, question.id)
    }
    // The system writes the typed text into the intent, so it has to be mutable.
    val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    val pending = PendingIntent.getBroadcast(context, REQUEST_REPLY, intent, PendingIntent.FLAG_UPDATE_CURRENT or mutable)
    val input = RemoteInput.Builder(IslandActionReceiver.KEY_TEXT).setLabel(question?.text ?: "Ask anything")
    if (question != null) input.setChoices(question.options.toTypedArray())
    return NotificationCompat.Action.Builder(0, label, pending)
      .addRemoteInput(input.build())
      .setAllowGeneratedReplies(false)
      .build()
  }

  private fun chat(context: Context, runId: String?): NotificationCompat.Action {
    val pending = if (OverlayService.allowed(context)) {
      PendingIntent.getActivity(context, REQUEST_CHAT, FloatingChatActivity.intent(context, runId), FLAGS)
    } else {
      link(context, REQUEST_CHAT, if (runId != null) IslandLinks.run(runId) else IslandLinks.CHAT)
    }
    return action("Chat", pending)
  }

  private fun action(label: String, intent: PendingIntent) = NotificationCompat.Action.Builder(0, label, intent).build()

  private fun link(context: Context, request: Int, link: String): PendingIntent =
    PendingIntent.getActivity(context, request, IslandLinks.intent(context, link), FLAGS)

  private fun items(state: Map<String, Any?>): List<Item> {
    val runs = (state["runs"] as? List<*>).orEmpty().mapNotNull { raw ->
      val run = raw as? Map<*, *> ?: return@mapNotNull null
      Item(
        id = run["id"]?.toString() ?: return@mapNotNull null,
        title = run["title"]?.toString() ?: "Run",
        project = run["project"]?.toString(),
        state = run["state"]?.toString() ?: "running",
        isRun = true,
        waiting = run["waiting"] == true,
        reply = run["reply"]?.toString()?.takeIf { it.isNotBlank() },
        question = question(run["question"])
      )
    }
    val commands = (state["commands"] as? List<*>).orEmpty().mapNotNull { raw ->
      val command = raw as? Map<*, *> ?: return@mapNotNull null
      Item(
        id = command["id"]?.toString() ?: return@mapNotNull null,
        title = command["label"]?.toString() ?: "Command",
        project = command["project"]?.toString(),
        state = command["state"]?.toString() ?: "running",
        isRun = false
      )
    }
    return runs + commands
  }

  private fun question(raw: Any?): Question? {
    val question = raw as? Map<*, *> ?: return null
    val options = (question["options"] as? List<*>).orEmpty().mapNotNull { it?.toString() }
    if (options.isEmpty()) return null
    return Question(question["id"]?.toString() ?: return null, question["text"]?.toString().orEmpty(), options)
  }

  private fun formatTokens(value: Long): String = when {
    value >= 1_000_000 -> String.format(Locale.US, "%.1fM", value / 1_000_000.0)
    value >= 1_000 -> String.format(Locale.US, "%.1fk", value / 1_000.0)
    else -> value.toString()
  }
}
