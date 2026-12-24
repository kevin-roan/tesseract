// Single source of truth: this file must stay byte-identical in modules/tesseract-island/ios/ and targets/island/_shared/.
import ActivityKit
import Foundation

struct IslandAttributes: ActivityAttributes {
  struct IslandQuestion: Codable, Hashable {
    let id: String
    let text: String
    let options: [String]
  }

  struct IslandRun: Codable, Hashable {
    let id: String
    let title: String
    let project: String?
    let state: String
    let startedAt: String
    let tokens: Int?
    /// The run waits for the user to answer a question; absent in states from older controllers.
    let waiting: Bool?
    /// Start of the latest reply, one line; absent in states from older controllers.
    let reply: String?
    /// The pending question when one tap can answer it.
    let question: IslandQuestion?
    /// Tool calls so far; absent before the first one and in states from older controllers.
    let steps: Int?
    /// What the agent is doing now, e.g. "Editing index.ts".
    let step: String?
  }

  struct IslandCommand: Codable, Hashable {
    let id: String
    let label: String
    let project: String?
    let state: String
  }

  struct IslandUsage: Codable, Hashable {
    let todayTokens: Int
    let weekTokens: Int
    let runsToday: Int
    let messagesToday: Int
  }

  struct ContentState: Codable, Hashable {
    let sandboxId: String
    let sandboxName: String
    let runs: [IslandRun]
    let commands: [IslandCommand]
    let usage: IslandUsage
    let updatedAt: String
    /// Task the activity was switched to; the app fills it from the app group, so pushes may leave it out.
    var focusId: String?
    /// Voice message being recorded or sent from the island; filled like `focusId`.
    var dictation: IslandDictationState?

    var runningRuns: [IslandRun] {
      runs.filter { $0.state == "running" }
    }
  }

  let sandboxId: String
  let sandboxName: String
}

struct IslandDictationState: Codable, Hashable {
  enum Phase: String, Codable {
    case recording
    case sending
    case sent
    case failed
  }

  let phase: Phase
  let startedAt: Date
  let message: String?

  /// Recordings stop by themselves well before this, so anything older was left by an app that was killed.
  var isStale: Bool {
    Date().timeIntervalSince(startedAt) > 240
  }
}

struct IslandActionResult: Codable {
  let ok: Bool
  let message: String
}

enum IslandContract {
  static let appGroup = "group.com.kevinroan.tesseract"
  static let actionsKey = "island.actions"
  static let focusKey = "island.focus"
  static let dictationKey = "island.dictation"
  static let widgetsKey = "widgets.snapshot"
  static let resultKeyPrefix = "island.result."
  static let actionNotification = "com.kevinroan.tesseract.island.action"
  static let sharedNotification = "com.kevinroan.tesseract.island.shared"
  static let inboxDirectory = "shared-inbox"
  static let manifestFile = "manifest.json"

  static var defaults: UserDefaults? {
    UserDefaults(suiteName: appGroup)
  }

  static var containerURL: URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
  }

  static var inboxURL: URL? {
    containerURL?.appendingPathComponent(inboxDirectory, isDirectory: true)
  }

  static func postDarwinNotification(_ name: String) {
    CFNotificationCenterPostNotification(
      CFNotificationCenterGetDarwinNotifyCenter(),
      CFNotificationName(name as CFString),
      nil,
      nil,
      true
    )
  }

  static var focusId: String? {
    defaults?.string(forKey: focusKey)
  }

  static func setFocus(_ id: String) {
    defaults?.set(id, forKey: focusKey)
  }

  static var dictation: IslandDictationState? {
    guard let data = defaults?.data(forKey: dictationKey),
          let state = try? JSONDecoder().decode(IslandDictationState.self, from: data),
          !state.isStale else { return nil }
    return state
  }

  static func setDictation(_ state: IslandDictationState?) {
    guard let state, let data = try? JSONEncoder().encode(state) else {
      defaults?.removeObject(forKey: dictationKey)
      return
    }
    defaults?.set(data, forKey: dictationKey)
  }

  /// Re-renders the running activity with the focus and dictation kept in the app group. Only the app process may call it.
  static func refreshActivities() async {
    for activity in Activity<IslandAttributes>.activities {
      var state = activity.content.state
      state.focusId = focusId
      state.dictation = dictation
      await activity.update(ActivityContent(state: state, staleDate: nil))
    }
  }

  /// Queues one `IslandAction` for the app; `fields` uses the key names of the TypeScript type.
  static func appendAction(_ action: String, _ fields: [String: Any] = [:]) {
    guard let defaults else { return }
    var queue = queuedActions(defaults)
    var item = fields
    item["action"] = action
    queue.append(item)
    if let data = try? JSONSerialization.data(withJSONObject: queue),
       let raw = String(data: data, encoding: .utf8) {
      defaults.set(raw, forKey: actionsKey)
    }
    postDarwinNotification(actionNotification)
  }

  static func drainActions() -> [[String: Any]] {
    guard let defaults else { return [] }
    defer { defaults.removeObject(forKey: actionsKey) }
    return queuedActions(defaults)
  }

  static func setResult(_ result: IslandActionResult, for id: String) {
    guard let data = try? JSONEncoder().encode(result) else { return }
    defaults?.set(data, forKey: resultKeyPrefix + id)
  }

  static func takeResult(for id: String) -> IslandActionResult? {
    let key = resultKeyPrefix + id
    guard let data = defaults?.data(forKey: key) else { return nil }
    defaults?.removeObject(forKey: key)
    return try? JSONDecoder().decode(IslandActionResult.self, from: data)
  }

  /// Results that arrived after their intent gave up waiting.
  static func clearResults() {
    guard let defaults else { return }
    for key in defaults.dictionaryRepresentation().keys where key.hasPrefix(resultKeyPrefix) {
      defaults.removeObject(forKey: key)
    }
  }

  /// Queues an action and waits for `completeAction`; `nil` when the app did not answer in time.
  static func performAction(_ action: String, _ fields: [String: Any], timeout: TimeInterval) async -> IslandActionResult? {
    let id = UUID().uuidString
    var item = fields
    item["id"] = id
    appendAction(action, item)
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
      if let result = takeResult(for: id) {
        return result
      }
      try? await Task.sleep(nanoseconds: 200_000_000)
    }
    return takeResult(for: id)
  }

  private static func queuedActions(_ defaults: UserDefaults) -> [[String: Any]] {
    guard let raw = defaults.string(forKey: actionsKey),
          let data = raw.data(using: .utf8),
          let parsed = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
      return []
    }
    return parsed
  }
}
