import ActivityKit
import ExpoModulesCore
import Foundation
import WidgetKit

public class TesseractIslandModule: Module {
  private var activity: Activity<IslandAttributes>?
  private var hasActionListeners = false
  private var tokenTasks: [Task<Void, Never>] = []
  private var pushToStartTask: Task<Void, Never>?
  /// Latest token per kind: iOS hands them out at launch, before JS listens, and events without a listener are lost.
  private var pushTokens: [String: [String: Any?]] = [:]
  private let pushTokensLock = NSLock()

  public func definition() -> ModuleDefinition {
    Name("TesseractIsland")

    Events("onIslandAction", "onPushToken", "onSharedItems", "onOverlayChange")

    OnCreate {
      IslandContract.clearResults()
      self.startObservingDarwinNotifications()
      self.attachToExistingActivity()
      self.observePushToStartToken()
    }

    OnDestroy {
      self.stopObservingDarwinNotifications()
      self.tokenTasks.forEach { $0.cancel() }
      self.pushToStartTask?.cancel()
    }

    OnStartObserving("onIslandAction") {
      self.hasActionListeners = true
      self.flushActions()
    }

    OnStopObserving("onIslandAction") {
      self.hasActionListeners = false
    }

    OnStartObserving("onPushToken") {
      self.pushTokensLock.withLock { Array(self.pushTokens.values) }.forEach { self.sendEvent("onPushToken", $0) }
    }

    Function("isLiveActivitySupported") { () -> Bool in
      ActivityAuthorizationInfo().areActivitiesEnabled
    }

    Function("currentActivityId") { () -> String? in
      self.activity?.id
    }

    Function("canCaptureScreen") { (source: String) -> Bool in
      source == "app"
    }

    AsyncFunction("startActivity") { (state: [String: Any], promise: Promise) in
      let content: IslandAttributes.ContentState
      do {
        content = try IslandCoding.decodeState(state)
      } catch {
        promise.reject(error)
        return
      }
      Task {
        await self.endAllActivities()
        let attributes = IslandAttributes(sandboxId: content.sandboxId, sandboxName: content.sandboxName)
        do {
          let started = try Activity<IslandAttributes>.request(
            attributes: attributes,
            content: ActivityContent(state: content, staleDate: nil),
            pushType: .token
          )
          self.activity = started
          self.observe(started)
          promise.resolve(started.id)
        } catch {
          promise.reject(IslandException("Could not start the Live Activity: \(error.localizedDescription)"))
        }
      }
    }

    AsyncFunction("updateActivity") { (state: [String: Any], promise: Promise) in
      guard let activity = self.activity else {
        promise.reject(IslandException("No Live Activity is running"))
        return
      }
      let content: IslandAttributes.ContentState
      do {
        content = try IslandCoding.decodeState(state)
      } catch {
        promise.reject(error)
        return
      }
      Task {
        await activity.update(ActivityContent(state: content, staleDate: nil))
        promise.resolve()
      }
    }

    AsyncFunction("endActivity") { (promise: Promise) in
      Task {
        await self.endAllActivities()
        promise.resolve()
      }
    }

    AsyncFunction("drainActions") { () -> [[String: Any]] in
      IslandContract.drainActions()
    }

    AsyncFunction("completeAction") { (id: String, result: [String: Any]) in
      let ok = result["ok"] as? Bool ?? false
      let message = result["message"] as? String ?? ""
      IslandContract.setResult(IslandActionResult(ok: ok, message: message), for: id)
    }

    AsyncFunction("setWidgetSnapshot") { (snapshot: String?) in
      if let snapshot {
        IslandContract.defaults?.set(snapshot, forKey: IslandContract.widgetsKey)
      } else {
        IslandContract.defaults?.removeObject(forKey: IslandContract.widgetsKey)
      }
      WidgetCenter.shared.reloadAllTimelines()
    }

    AsyncFunction("captureScreen") { (source: String, promise: Promise) in
      guard source == "app" else {
        promise.reject(IslandException("iOS cannot capture other apps; only source \"app\" is supported"))
        return
      }
      do {
        promise.resolve(try IslandImaging.captureAppWindow().asDictionary)
      } catch {
        promise.reject(error)
      }
    }
    .runOnQueue(.main)

    AsyncFunction("cropImage") { (uri: String, rect: [String: Double]) throws -> [String: Any] in
      try IslandImaging.crop(uri: uri, rect: rect).asDictionary
    }

    AsyncFunction("recognizeText") { (uri: String) throws -> [String: Any] in
      try IslandImaging.recognizeText(uri: uri)
    }

    AsyncFunction("takeSharedItems") { () throws -> [[String: Any]] in
      try IslandInbox.take()
    }

    View(IslandDropView.self) {
      Events("onDropActive", "onDropItems")

      Prop("enabled") { (view: IslandDropView, enabled: Bool?) in
        view.isDropEnabled = enabled ?? true
      }
    }
  }

  private func endAllActivities() async {
    for existing in Activity<IslandAttributes>.activities {
      await existing.end(nil, dismissalPolicy: .immediate)
    }
    tokenTasks.forEach { $0.cancel() }
    tokenTasks = []
    activity = nil
    forgetActivityToken()
  }

  /// Takes over the activity of an earlier launch; one with nothing running on it is removed.
  private func attachToExistingActivity() {
    let activities = Activity<IslandAttributes>.activities
    let idle = activities.filter { $0.content.state.runs.isEmpty && $0.content.state.commands.isEmpty }
    if !idle.isEmpty {
      Task {
        for activity in idle { await activity.end(nil, dismissalPolicy: .immediate) }
      }
    }
    guard let existing = activities.first(where: { activity in !idle.contains { $0.id == activity.id } }) else { return }
    activity = existing
    observe(existing)
  }

  private func observe(_ activity: Activity<IslandAttributes>) {
    let id = activity.id
    tokenTasks.append(Task { [weak self] in
      for await token in activity.pushTokenUpdates {
        self?.publishPushToken(kind: "activity", token: token, activityId: id)
      }
    })
    tokenTasks.append(Task { [weak self] in
      for await state in activity.activityStateUpdates {
        if state == .ended || state == .dismissed {
          if self?.activity?.id == id {
            self?.activity = nil
            self?.forgetActivityToken()
          }
        }
      }
    })
  }

  private func observePushToStartToken() {
    guard #available(iOS 17.2, *) else { return }
    pushToStartTask = Task { [weak self] in
      for await token in Activity<IslandAttributes>.pushToStartTokenUpdates {
        self?.publishPushToken(kind: "push-to-start", token: token, activityId: nil)
      }
    }
  }

  private func publishPushToken(kind: String, token: Data, activityId: String?) {
    let event: [String: Any?] = ["kind": kind, "token": IslandCoding.hex(token), "activityId": activityId]
    pushTokensLock.withLock { pushTokens[kind] = event }
    sendEvent("onPushToken", event)
  }

  private func forgetActivityToken() {
    pushTokensLock.withLock { pushTokens["activity"] = nil }
  }

  private func flushActions() {
    guard hasActionListeners else { return }
    for item in IslandContract.drainActions() {
      sendEvent("onIslandAction", item.mapValues { Optional($0) })
    }
  }

  private func startObservingDarwinNotifications() {
    let center = CFNotificationCenterGetDarwinNotifyCenter()
    let observer = Unmanaged.passUnretained(self).toOpaque()
    let callback: CFNotificationCallback = { _, observer, name, _, _ in
      guard let observer, let name else { return }
      let module = Unmanaged<TesseractIslandModule>.fromOpaque(observer).takeUnretainedValue()
      module.handleDarwinNotification(name.rawValue as String)
    }
    for name in [IslandContract.actionNotification, IslandContract.sharedNotification] {
      CFNotificationCenterAddObserver(center, observer, callback, name as CFString, nil, .deliverImmediately)
    }
  }

  private func stopObservingDarwinNotifications() {
    let center = CFNotificationCenterGetDarwinNotifyCenter()
    CFNotificationCenterRemoveEveryObserver(center, Unmanaged.passUnretained(self).toOpaque())
  }

  private func handleDarwinNotification(_ name: String) {
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      switch name {
      case IslandContract.actionNotification:
        self.flushActions()
      case IslandContract.sharedNotification:
        self.sendEvent("onSharedItems", ["count": IslandInbox.count()])
      default:
        break
      }
    }
  }
}

final class IslandException: Exception, @unchecked Sendable {
  private let message: String

  init(_ message: String, file: String = #fileID, line: UInt = #line, function: String = #function) {
    self.message = message
    super.init(file: file, line: line, function: function)
  }

  override var reason: String {
    message
  }
}

enum IslandCoding {
  static func decodeState(_ state: [String: Any]) throws -> IslandAttributes.ContentState {
    guard JSONSerialization.isValidJSONObject(state) else {
      throw IslandException("Island state is not JSON serializable")
    }
    let data = try JSONSerialization.data(withJSONObject: state)
    do {
      var content = try JSONDecoder().decode(IslandAttributes.ContentState.self, from: data)
      content.focusId = IslandContract.focusId
      content.dictation = IslandContract.dictation
      return content
    } catch {
      throw IslandException("Invalid island state: \(error.localizedDescription)")
    }
  }

  static func hex(_ data: Data) -> String {
    data.map { String(format: "%02x", $0) }.joined()
  }
}
