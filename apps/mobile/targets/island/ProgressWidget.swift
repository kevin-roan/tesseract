import SwiftUI
import WidgetKit

/// Agents, builds and commands that run on the computer.
struct ProgressWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "com.kevinroan.tesseract.progress", provider: WidgetProvider()) { entry in
      ProgressWidgetView(entry: entry)
    }
    .configurationDisplayName("Progress")
    .description("Agents, builds and commands running on your computer.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
  }
}

struct ProgressWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: WidgetEntry

  var body: some View {
    WidgetCard(entry: entry, emptyTitle: "See what is running", tint: { $1.brand }) { snapshot, palette in
      switch family {
      case .accessoryRectangular:
        ProgressAccessory(snapshot: snapshot, now: entry.date)
      case .accessoryInline:
        Label(snapshot.tasks.first?.title ?? "Nothing running", systemImage: IslandTheme.glyph)
          .privacySensitive()
      case .systemSmall:
        ProgressFocus(snapshot: snapshot, palette: palette, now: entry.date)
      default:
        WidgetFittingList(rows: family == .systemLarge ? 6 : 2) {
          ProgressList(snapshot: snapshot, palette: palette, now: entry.date, limit: $0, titled: family == .systemLarge)
        }
      }
    }
  }
}

/// A running clock while the app reports, the start time once it has gone quiet.
private struct ElapsedTime: View {
  let start: Date
  let stale: Bool
  let now: Date

  var body: some View {
    if stale {
      Text("Since \(WidgetFormat.stamp(start, now))")
    } else {
      Text(start, style: .timer)
        .monospacedDigit()
    }
  }
}

private struct ProgressAccessory: View {
  let snapshot: WidgetSnapshot
  let now: Date

  var body: some View {
    let task = snapshot.tasks.first
    VStack(alignment: .leading, spacing: 2) {
      Text(task?.title ?? "Nothing running")
        .font(IslandFont.semibold(14))
        .widgetAccentable()
      Text(task?.detail ?? snapshot.usage.sessionsLabel)
        .font(IslandFont.regular(12))
      if let progress = task?.progress {
        ProgressView(value: progress)
      } else if let start = task?.startDate {
        ElapsedTime(start: start, stale: snapshot.isStale(now), now: now)
          .font(IslandFont.medium(12))
      }
    }
    .lineLimit(1)
    .privacySensitive()
    .frame(maxWidth: .infinity, alignment: .leading)
    .widgetURL(WidgetLinks.item(task?.link ?? ""))
  }
}

private struct ProgressFocus: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette
  let now: Date

  var body: some View {
    let task = snapshot.tasks.first
    VStack(alignment: .leading, spacing: 3) {
      WidgetHeader(snapshot: snapshot, palette: palette, now: now, named: false, task: task)
      Spacer(minLength: 4)
      Text(task?.title ?? "Nothing running")
        .font(IslandFont.semibold(16))
        .foregroundStyle(palette.text)
        .lineLimit(2)
        .privacySensitive()
      Text(task?.detail ?? snapshot.usage.sessionsLabel)
        .font(IslandFont.regular(12))
        .foregroundStyle(task?.waiting == true ? palette.warning : palette.secondary)
        .lineLimit(1)
        .privacySensitive()
      if let progress = task?.progress {
        WidgetBar(ratio: progress, tint: task.map(palette.task) ?? palette.working)
          .padding(.top, 5)
      } else if let start = task?.startDate {
        ElapsedTime(start: start, stale: snapshot.isStale(now), now: now)
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.secondary)
      } else if let project = task?.project {
        Text(project)
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.secondary)
          .lineLimit(1)
      }
    }
    .widgetURL(WidgetLinks.item(task?.link ?? ""))
  }
}

private struct ProgressList: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette
  let now: Date
  let limit: Int
  let titled: Bool

  /// Rows left for chats: the heading takes about half a row.
  private var chats: [WidgetSnapshot.Chat] {
    let room = limit - max(1, min(limit, snapshot.tasks.count))
    return Array(snapshot.chats.filter { !$0.isLive }.prefix(room))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      WidgetHeader(snapshot: snapshot, palette: palette, now: now, counted: true)
      if snapshot.tasks.isEmpty {
        VStack(alignment: .leading, spacing: 2) {
          Text("Nothing running")
            .font(IslandFont.semibold(16))
            .foregroundStyle(palette.text)
          Text(snapshot.usage.sessionsLabel)
            .font(IslandFont.regular(12))
            .foregroundStyle(palette.secondary)
        }
      }
      ForEach(Array(snapshot.tasks.prefix(limit).enumerated()), id: \.element.id) { index, task in
        if index > 0 {
          palette.border.frame(height: 0.5)
        }
        ProgressRow(task: task, palette: palette, stale: snapshot.isStale(now), now: now)
      }
      if !chats.isEmpty {
        if titled {
          Text("Recent chats")
            .font(IslandFont.medium(12))
            .foregroundStyle(palette.secondary)
            .padding(.top, 4)
        }
        ForEach(chats) { WidgetChatRow(chat: $0, palette: palette, now: now) }
      }
      Spacer(minLength: 0)
    }
    .widgetURL(WidgetLinks.home)
  }
}

private struct ProgressRow: View {
  let task: WidgetSnapshot.TaskItem
  let palette: WidgetPalette
  let stale: Bool
  let now: Date

  var body: some View {
    Link(destination: WidgetLinks.item(task.link)) {
      WidgetRow(palette: palette, symbol: task.symbol, tint: palette.task(task), title: task.title) {
        Group {
          if task.waiting {
            Text("Your turn").foregroundStyle(palette.warning)
          } else if let progress = task.progress {
            Text(WidgetFormat.percent(progress))
          } else if let start = task.startDate {
            // A timer takes all the width it is offered, so it gets just enough for h:mm:ss.
            ElapsedTime(start: start, stale: stale, now: now)
              .multilineTextAlignment(.trailing)
              .frame(width: stale ? nil : 58, alignment: .trailing)
          }
        }
        .font(IslandFont.semibold(13))
        .foregroundStyle(palette.secondary)
      } below: {
        if let progress = task.progress {
          WidgetBar(ratio: progress, tint: palette.task(task))
            .padding(.vertical, 4)
        } else {
          Text(task.caption)
            .font(IslandFont.regular(12))
            .foregroundStyle(palette.secondary)
            .privacySensitive()
        }
      }
    }
  }
}
