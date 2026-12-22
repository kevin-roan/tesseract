import AppIntents
import Foundation
import UniformTypeIdentifiers

// Copied into the app target by plugins/with-island: an app has one shortcuts provider, and it must not be in the widget.

/// Asks for a message in a system prompt over whatever app is in front, and starts a chat without opening Tesseract.
@available(iOS 17.0, *)
struct AskTesseractIntent: AppIntent {
  static let title: LocalizedStringResource = "Ask Tesseract"
  static let description = IntentDescription("Starts a new chat on your computer without opening Tesseract.")
  static let openAppWhenRun: Bool = false

  @Parameter(title: "Message", requestValueDialog: "What should Tesseract do?")
  var message: String

  @Parameter(title: "Attachments")
  var attachments: [IntentFile]?

  static var parameterSummary: some ParameterSummary {
    Summary("Ask Tesseract \(\.$message)") {
      \.$attachments
    }
  }

  init() {}

  func perform() async throws -> some IntentResult & ProvidesDialog {
    var fields: [String: Any] = ["text": message]
    let uris = (attachments ?? []).compactMap(Self.store)
    if !uris.isEmpty {
      fields["uris"] = uris
    }
    let result = await IslandContract.performAction("ask", fields, timeout: 25)
    let reply = result?.message ?? "Tesseract has your message and sends it once it reaches your computer."
    return .result(dialog: IntentDialog(stringLiteral: reply))
  }

  private static func store(_ file: IntentFile) -> String? {
    guard let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { return nil }
    let directory = caches
      .appendingPathComponent("shared", isDirectory: true)
      .appendingPathComponent(UUID().uuidString, isDirectory: true)
    let base = (file.filename as NSString).lastPathComponent
    var name = base.isEmpty ? "attachment" : base
    if (name as NSString).pathExtension.isEmpty, let ext = file.type?.preferredFilenameExtension {
      name += ".\(ext)"
    }
    let url = directory.appendingPathComponent(name)
    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      try file.data.write(to: url, options: .atomic)
      return url.absoluteString
    } catch {
      return nil
    }
  }
}

@available(iOS 17.0, *)
struct IslandShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AskTesseractIntent(),
      phrases: ["Ask \(.applicationName)", "New \(.applicationName) chat"],
      shortTitle: "Ask Tesseract",
      systemImageName: "text.bubble"
    )
    AppShortcut(
      intent: OpenChatIntent(),
      phrases: ["Open \(.applicationName) quick chat"],
      shortTitle: "Quick chat",
      systemImageName: "bubble.left.and.bubble.right"
    )
  }
}
