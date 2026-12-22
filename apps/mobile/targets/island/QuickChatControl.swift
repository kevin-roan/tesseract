import AppIntents
import SwiftUI
import WidgetKit

/// Control Center, Lock Screen and Action button entry to the floating chat.
@available(iOS 18.0, *)
struct QuickChatControl: ControlWidget {
  static let kind = "com.kevinroan.tesseract.quick-chat"

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: OpenChatIntent()) {
        Label("Quick chat", systemImage: "text.bubble")
      }
    }
    .displayName("Quick chat")
    .description("Opens the floating chat in Tesseract.")
  }
}
