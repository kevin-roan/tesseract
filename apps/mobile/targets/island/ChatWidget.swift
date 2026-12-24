import SwiftUI
import WidgetKit

/// Starts a chat and picks up recent ones. Widgets cannot hold a text field, so nothing here looks like one.
struct ChatWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "com.kevinroan.tesseract.chat", provider: WidgetProvider()) { entry in
      ChatWidgetView(entry: entry)
    }
    .configurationDisplayName("Chat")
    .description("Start a chat and pick up recent ones.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular])
  }
}

struct ChatWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: WidgetEntry

  var body: some View {
    WidgetCard(entry: entry, emptyTitle: "Chat from here") { snapshot, palette in
      switch family {
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          Image(systemName: "plus.bubble")
            .font(.system(size: 22, weight: .medium))
            .widgetAccentable()
        }
        .accessibilityLabel("New chat")
        .widgetURL(IslandLinks.chat)
      case .systemSmall:
        ChatStart(snapshot: snapshot, palette: palette)
      default:
        WidgetFittingList(rows: family == .systemLarge ? 6 : 2) {
          ChatList(snapshot: snapshot, palette: palette, now: entry.date, limit: $0, spacing: family == .systemLarge ? 12 : 8)
        }
      }
    }
  }
}

private struct ChatAction: Identifiable {
  let id: String
  let symbol: String
  let label: String

  static let all = [
    ChatAction(id: "photos", symbol: "photo", label: "Chat about a photo"),
    ChatAction(id: "camera", symbol: "camera", label: "Take a photo to chat about"),
    ChatAction(id: "files", symbol: "paperclip", label: "Chat about a file"),
    ChatAction(id: "voice", symbol: "mic", label: "Start a voice chat"),
  ]
}

private struct NewChatLabel: View {
  let palette: WidgetPalette

  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: "plus")
        .font(.system(size: 13, weight: .bold))
      Text("New chat")
        .font(IslandFont.medium(14))
    }
    .foregroundStyle(palette.onAccent)
    .lineLimit(1)
    .frame(maxWidth: .infinity)
    .frame(height: 40)
    .background(palette.accent, in: Capsule())
  }
}

private struct ChatActionButton: View {
  let action: ChatAction
  let palette: WidgetPalette

  var body: some View {
    Link(destination: WidgetLinks.attach(action.id)) {
      Image(systemName: action.symbol)
        .font(.system(size: 16, weight: .medium))
        .foregroundStyle(palette.text)
        .frame(width: 40, height: 40)
        .background(palette.surface, in: Circle())
        .overlay(Circle().strokeBorder(palette.border, lineWidth: 1))
    }
    .accessibilityLabel(action.label)
  }
}

/// The small size has a single tap target, so it shows a single button.
private struct ChatStart: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Image(systemName: IslandTheme.glyph)
        .font(.system(size: 20, weight: .semibold))
        .foregroundStyle(palette.text)
      Spacer(minLength: 4)
      Text("Ask anything")
        .font(IslandFont.semibold(16))
        .foregroundStyle(palette.text)
      Text(snapshot.machine)
        .font(IslandFont.regular(12))
        .foregroundStyle(palette.secondary)
      NewChatLabel(palette: palette)
        .padding(.top, 8)
    }
    .lineLimit(1)
    .widgetURL(IslandLinks.chat)
  }
}

private struct ChatList: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette
  let now: Date
  let limit: Int
  let spacing: CGFloat

  var body: some View {
    VStack(alignment: .leading, spacing: spacing) {
      HStack(spacing: 8) {
        Link(destination: IslandLinks.chat) {
          NewChatLabel(palette: palette)
        }
        ForEach(ChatAction.all) { ChatActionButton(action: $0, palette: palette) }
      }
      if snapshot.chats.isEmpty {
        Text("Your chats show up here.")
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.secondary)
      }
      ForEach(snapshot.chats.prefix(limit)) { WidgetChatRow(chat: $0, palette: palette, now: now) }
      Spacer(minLength: 0)
    }
    .widgetURL(WidgetLinks.home)
  }
}
