import SwiftUI
import WidgetKit

/// Picks the palette for the device's mode and stands in until the app has written a snapshot.
struct WidgetCard<Content: View>: View {
  @Environment(\.colorScheme) private var colorScheme
  let entry: WidgetEntry
  let emptyTitle: String
  @ViewBuilder let content: (WidgetSnapshot, WidgetPalette) -> Content

  var body: some View {
    if let snapshot = entry.snapshot {
      let palette = colorScheme == .dark ? snapshot.palettes.dark : snapshot.palettes.light
      content(snapshot, palette)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .containerBackground(for: .widget) { palette.background }
    } else {
      VStack(spacing: 4) {
        Text(emptyTitle)
          .font(IslandFont.semibold(15))
          .foregroundStyle(IslandTheme.text)
        Text("Open Tesseract to fill this widget")
          .font(IslandFont.regular(12))
          .foregroundStyle(IslandTheme.secondary)
      }
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .containerBackground(for: .widget) { IslandTheme.background }
      .widgetURL(WidgetLinks.home)
    }
  }
}

struct WidgetHeader: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette
  let now: Date
  var named = true
  /// Shows how many run even when one waits for an answer.
  var counted = false

  private var stale: Bool { snapshot.isStale(now) }
  private var live: Bool { !stale && snapshot.taskCount > 0 }

  private var status: String {
    if stale { return "As of \(WidgetFormat.stamp(snapshot.updated, now))" }
    if snapshot.isWaiting && !counted { return "Your turn" }
    return snapshot.taskCount > 0 ? "\(snapshot.taskCount) running" : "Idle"
  }

  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: IslandTheme.glyph)
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(palette.text)
      if named {
        Text(snapshot.machine)
          .foregroundStyle(palette.secondary)
      }
      Spacer(minLength: 4)
      HStack(spacing: 6) {
        if live {
          WidgetDot(color: snapshot.isWaiting && !counted ? palette.warning : palette.info, size: 7)
        }
        Text(status)
          .foregroundStyle(live ? palette.text : palette.tertiary)
      }
      .layoutPriority(1)
    }
    .font(IslandFont.medium(12))
    .lineLimit(1)
    .frame(height: 18)
  }
}

/// The list with as many rows as the widget has room for; iPhones differ by a row at the same size.
struct WidgetFittingList<Content: View>: View {
  let rows: Int
  @ViewBuilder let content: (Int) -> Content

  var body: some View {
    ViewThatFits(in: .vertical) {
      content(rows)
      content(max(1, rows - 1))
      content(max(1, rows - 2))
    }
  }
}

struct WidgetDot: View {
  let color: Color
  var size: CGFloat = 8

  var body: some View {
    Circle().fill(color).frame(width: size, height: size)
  }
}

struct WidgetBar: View {
  let ratio: Double
  let color: Color
  let track: Color
  var height: CGFloat = 6

  var body: some View {
    GeometryReader { area in
      ZStack(alignment: .leading) {
        Capsule().fill(track)
        if ratio > 0 {
          Capsule()
            .fill(color)
            .frame(width: max(height, area.size.width * min(1, ratio)))
            .widgetAccentable()
        }
      }
    }
    .frame(height: height)
  }
}

/// One column per day; quiet days keep a stub so the week always reads as seven.
struct WidgetColumns: View {
  let days: [WidgetSnapshot.Day]
  let color: Color

  var body: some View {
    GeometryReader { area in
      HStack(alignment: .bottom, spacing: 4) {
        ForEach(days.indices, id: \.self) { index in
          RoundedRectangle(cornerRadius: 3, style: .continuous)
            .fill(color.opacity(index == days.count - 1 ? 1 : 0.35))
            .frame(height: max(3, area.size.height * min(1, days[index].ratio)))
        }
      }
      .frame(maxHeight: .infinity, alignment: .bottom)
    }
    .widgetAccentable()
    .accessibilityHidden(true)
  }
}

struct WidgetLine: Shape {
  let values: [Double]
  var closed = false

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard values.count > 1 else { return path }
    let step = rect.width / CGFloat(values.count - 1)
    let points = values.enumerated().map { index, value in
      CGPoint(x: rect.minX + CGFloat(index) * step, y: rect.maxY - rect.height * CGFloat(min(1, max(0, value))))
    }
    path.addLines(points)
    if closed {
      path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
      path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
      path.closeSubpath()
    }
    return path
  }
}

struct WidgetSparkline: View {
  let values: [Double]
  let color: Color

  var body: some View {
    ZStack {
      WidgetLine(values: values, closed: true)
        .fill(LinearGradient(colors: [color.opacity(0.28), color.opacity(0)], startPoint: .top, endPoint: .bottom))
      WidgetLine(values: values)
        .stroke(color, style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
    }
    .widgetAccentable()
    .accessibilityHidden(true)
  }
}

/// A dot, a title with a note at its end, and one line below.
struct WidgetRow<Note: View, Below: View>: View {
  let palette: WidgetPalette
  let color: Color
  let title: String
  @ViewBuilder let note: Note
  @ViewBuilder let below: Below

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      WidgetDot(color: color)
        .alignmentGuide(.firstTextBaseline) { $0[.bottom] + 1 }
      VStack(alignment: .leading, spacing: 3) {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
          Text(title)
            .font(IslandFont.medium(14))
            .foregroundStyle(palette.text)
            .privacySensitive()
          Spacer(minLength: 0)
          note.layoutPriority(1)
        }
        below
      }
    }
    .lineLimit(1)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}

struct WidgetChatRow: View {
  let chat: WidgetSnapshot.Chat
  let palette: WidgetPalette
  let now: Date

  var body: some View {
    Link(destination: WidgetLinks.item(chat.link)) {
      WidgetRow(palette: palette, color: palette.chat(chat.state), title: chat.title) {
        Text(WidgetFormat.stamp(IslandFormat.date(chat.updatedAt), now))
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.tertiary)
      } below: {
        Text(chat.caption)
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.secondary)
          .privacySensitive()
      }
    }
  }
}
