import AppIntents
import Foundation

// Compiled into the widget (which draws the buttons) and the app (whose process runs them).

/// Keeps the app awake for a moment after a button, so the request it triggered still goes out.
enum IslandBackground {
  static func hold(seconds: TimeInterval) {
    let done = DispatchSemaphore(value: 0)
    ProcessInfo.processInfo.performExpiringActivity(withReason: "Island action") { expired in
      if expired {
        done.signal()
      } else {
        _ = done.wait(timeout: .now() + seconds)
      }
    }
  }
}

@available(iOS 17.0, *)
struct StopRunIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Stop run"
  static let description = IntentDescription("Stops a running Tesseract run.")
  static let isDiscoverable: Bool = false

  @Parameter(title: "Run")
  var runId: String

  init() {}

  init(runId: String) {
    self.runId = runId
  }

  func perform() async throws -> some IntentResult {
    IslandContract.appendAction("stop", ["runId": runId])
    IslandBackground.hold(seconds: 8)
    return .result()
  }
}

@available(iOS 17.0, *)
struct ShowTaskIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Show task"
  static let description = IntentDescription("Switches the Live Activity to another running task.")
  static let isDiscoverable: Bool = false

  @Parameter(title: "Task")
  var taskId: String

  init() {}

  init(taskId: String) {
    self.taskId = taskId
  }

  func perform() async throws -> some IntentResult {
    IslandContract.setFocus(taskId)
    await IslandContract.refreshActivities()
    return .result()
  }
}

@available(iOS 17.0, *)
struct AnswerQuestionIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Answer question"
  static let description = IntentDescription("Answers the question a Tesseract run is waiting on.")
  static let isDiscoverable: Bool = false

  @Parameter(title: "Run")
  var runId: String

  @Parameter(title: "Question")
  var questionId: String

  @Parameter(title: "Answer")
  var answer: String

  init() {}

  init(runId: String, questionId: String, answer: String) {
    self.runId = runId
    self.questionId = questionId
    self.answer = answer
  }

  func perform() async throws -> some IntentResult {
    _ = await IslandContract.performAction(
      "answer",
      ["runId": runId, "questionId": questionId, "answer": answer],
      timeout: 24
    )
    return .result()
  }
}

/// Starts a voice message from the island without opening the app.
@available(iOS 18.0, *)
struct StartRecordingIntent: AudioRecordingIntent, LiveActivityIntent {
  static let title: LocalizedStringResource = "Record message"
  static let description = IntentDescription("Records a voice message for a new Tesseract chat.")
  static let isDiscoverable: Bool = false
  static let openAppWhenRun: Bool = false

  init() {}

  func perform() async throws -> some IntentResult {
    await IslandDictation.shared.start()
    return .result()
  }
}

@available(iOS 17.0, *)
struct FinishRecordingIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Send recording"
  static let description = IntentDescription("Transcribes the voice message and starts a chat with it.")
  static let isDiscoverable: Bool = false

  init() {}

  func perform() async throws -> some IntentResult {
    await IslandDictation.shared.finish()
    return .result()
  }
}

@available(iOS 17.0, *)
struct CancelRecordingIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Cancel recording"
  static let description = IntentDescription("Discards the voice message being recorded.")
  static let isDiscoverable: Bool = false

  init() {}

  func perform() async throws -> some IntentResult {
    await IslandDictation.shared.cancel()
    return .result()
  }
}

@available(iOS 17.0, *)
struct OpenChatIntent: AppIntent {
  static let title: LocalizedStringResource = "Open quick chat"
  static let description = IntentDescription("Opens Tesseract with the floating chat ready to type.")
  static let openAppWhenRun: Bool = true

  init() {}

  func perform() async throws -> some IntentResult {
    IslandContract.appendAction("chat")
    return .result()
  }
}

@available(iOS 17.0, *)
struct CaptureIntent: AppIntent {
  static let title: LocalizedStringResource = "Capture"
  static let description = IntentDescription("Opens Tesseract and captures the screen.")
  static let openAppWhenRun: Bool = true

  init() {}

  func perform() async throws -> some IntentResult {
    IslandContract.appendAction("capture")
    return .result()
  }
}
