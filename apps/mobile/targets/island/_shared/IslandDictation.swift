import AVFoundation
import Foundation
import Speech

/// Records a voice message for the island, turns it into text and asks the app to start a chat with it.
/// Runs in the app process, where the recording intents are performed.
@available(iOS 17.0, *)
@MainActor
final class IslandDictation {
  static let shared = IslandDictation()

  private static let maxDuration: TimeInterval = 120
  private static let sendTimeout: TimeInterval = 22
  private static let noticeDuration: TimeInterval = 4

  private var recorder: AVAudioRecorder?
  private var startedAt = Date()
  private var limitTask: Task<Void, Never>?
  private var clearTask: Task<Void, Never>?

  private init() {}

  func start() async {
    guard recorder == nil else { return }
    clearTask?.cancel()
    startedAt = Date()
    guard AVAudioApplication.shared.recordPermission == .granted else {
      await fail("Allow the microphone in Tesseract first")
      return
    }
    guard SFSpeechRecognizer.authorizationStatus() == .authorized else {
      await fail("Allow speech recognition in Tesseract first")
      return
    }
    do {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.record, mode: .default)
      try session.setActive(true)
      let url = FileManager.default.temporaryDirectory.appendingPathComponent("island-\(UUID().uuidString).m4a")
      let settings: [String: Any] = [
        AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
        AVSampleRateKey: 44_100,
        AVNumberOfChannelsKey: 1,
        AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
      ]
      let next = try AVAudioRecorder(url: url, settings: settings)
      guard next.record() else {
        releaseSession()
        await fail("The microphone is busy")
        return
      }
      recorder = next
    } catch {
      releaseSession()
      await fail("The microphone is busy")
      return
    }
    limitTask = Task { [weak self] in
      try? await Task.sleep(nanoseconds: UInt64(Self.maxDuration * 1_000_000_000))
      guard !Task.isCancelled else { return }
      // A task of its own: finishing cancels this one, which would cut its waits short.
      Task { await self?.finish() }
    }
    await show(.recording)
  }

  func finish() async {
    guard let url = stopRecorder() else {
      if IslandContract.dictation?.phase == .recording {
        await fail("The recording was lost")
      }
      return
    }
    defer { try? FileManager.default.removeItem(at: url) }
    IslandBackground.hold(seconds: 28)
    await show(.sending)
    guard let text = await Self.transcribe(url), !text.isEmpty else {
      await fail("Didn't catch that")
      return
    }
    guard let result = await IslandContract.performAction("ask", ["text": text], timeout: Self.sendTimeout) else {
      await fail("Open Tesseract to send it")
      return
    }
    if result.ok {
      await show(.sent, message: result.message)
      clearSoon()
    } else {
      await fail(result.message)
    }
  }

  func cancel() async {
    if let url = stopRecorder() {
      try? FileManager.default.removeItem(at: url)
    }
    await clear()
  }

  private func stopRecorder() -> URL? {
    limitTask?.cancel()
    limitTask = nil
    guard let current = recorder else { return nil }
    recorder = nil
    current.stop()
    releaseSession()
    return current.url
  }

  private func releaseSession() {
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func show(_ phase: IslandDictationState.Phase, message: String? = nil) async {
    IslandContract.setDictation(IslandDictationState(phase: phase, startedAt: startedAt, message: message))
    await IslandContract.refreshActivities()
  }

  private func fail(_ message: String) async {
    await show(.failed, message: message)
    clearSoon()
  }

  private func clear() async {
    IslandContract.setDictation(nil)
    await IslandContract.refreshActivities()
  }

  private func clearSoon() {
    IslandBackground.hold(seconds: Self.noticeDuration + 2)
    clearTask?.cancel()
    clearTask = Task { [weak self] in
      try? await Task.sleep(nanoseconds: UInt64(Self.noticeDuration * 1_000_000_000))
      guard !Task.isCancelled else { return }
      await self?.clear()
    }
  }

  private static func transcribe(_ url: URL) async -> String? {
    guard let recognizer = SFSpeechRecognizer() ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US")) else { return nil }
    if recognizer.supportsOnDeviceRecognition,
       let text = await recognize(url, with: recognizer, onDevice: true),
       !text.isEmpty {
      return text
    }
    guard recognizer.isAvailable else { return nil }
    return await recognize(url, with: recognizer, onDevice: false)
  }

  private static func recognize(_ url: URL, with recognizer: SFSpeechRecognizer, onDevice: Bool) async -> String? {
    let request = SFSpeechURLRecognitionRequest(url: url)
    request.shouldReportPartialResults = false
    request.requiresOnDeviceRecognition = onDevice
    request.addsPunctuation = true
    let text = await withCheckedContinuation { (continuation: CheckedContinuation<String?, Never>) in
      let once = ResumeOnce(continuation)
      recognizer.recognitionTask(with: request) { result, error in
        if let result, result.isFinal {
          once.resume(result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines))
        } else if error != nil {
          once.resume(nil)
        }
      }
    }
    withExtendedLifetime(recognizer) {}
    return text
  }
}

/// The recognizer may report an error after its final result; a continuation takes only one answer.
private final class ResumeOnce: @unchecked Sendable {
  private let lock = NSLock()
  private var continuation: CheckedContinuation<String?, Never>?

  init(_ continuation: CheckedContinuation<String?, Never>) {
    self.continuation = continuation
  }

  func resume(_ value: String?) {
    lock.lock()
    let pending = continuation
    continuation = nil
    lock.unlock()
    pending?.resume(returning: value)
  }
}
