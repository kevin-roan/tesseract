import ActivityKit
import SwiftUI
import WidgetKit

struct IslandLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: IslandAttributes.self) { context in
      IslandCardView(state: context.state)
        .activityBackgroundTint(IslandTheme.background)
        .activitySystemActionForegroundColor(IslandTheme.text)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          IslandHeader(name: context.state.sandboxName)
            .padding(.leading, 6)
        }
        DynamicIslandExpandedRegion(.trailing) {
          IslandStatus(state: context.state)
            .padding(.trailing, 6)
        }
        DynamicIslandExpandedRegion(.bottom) {
          IslandChat(state: context.state)
            .padding(.horizontal, 6)
            .padding(.top, 4)
        }
      } compactLeading: {
        IslandGlyph(size: 22)
      } compactTrailing: {
        IslandCompactTrailing(state: context.state)
      } minimal: {
        IslandMinimal(state: context.state)
      }
      .widgetURL(context.state.openURL)
      .keylineTint(IslandTheme.keyline)
    }
  }
}

struct IslandLiveItem: Identifiable {
  let id: String
  let title: String
  let startedAt: String?
  var waiting = false
  var reply: String?
  var question: IslandAttributes.IslandQuestion?
  var project: String?
  var steps: Int?
  var step: String?
}

extension IslandAttributes.ContentState {
  var liveItems: [IslandLiveItem] {
    let runs = runningRuns.map {
      IslandLiveItem(
        id: $0.id,
        title: $0.title,
        startedAt: $0.startedAt,
        waiting: $0.waiting == true,
        reply: $0.reply,
        question: $0.question,
        project: $0.project,
        steps: $0.steps,
        step: $0.step
      )
    }
    let running = commands
      .filter { $0.state == "running" }
      .map { IslandLiveItem(id: $0.id, title: $0.label, startedAt: nil, project: $0.project) }
    return runs + running
  }

  var isLive: Bool {
    !liveItems.isEmpty
  }

  /// Index of the task the previous / next buttons switched to, falling back to the newest one.
  var focusIndex: Int {
    let items = liveItems
    guard let id = focusId ?? IslandContract.focusId,
          let index = items.firstIndex(where: { $0.id == id }) else { return 0 }
    return index
  }

  var focused: IslandLiveItem? {
    let items = liveItems
    return items.isEmpty ? nil : items[focusIndex]
  }

  func neighbor(_ step: Int) -> IslandLiveItem? {
    let items = liveItems
    guard items.count > 1 else { return nil }
    return items[(focusIndex + step + items.count) % items.count]
  }

  var isWaiting: Bool {
    focused?.waiting == true
  }

  var timerStart: Date? {
    guard !isWaiting, let startedAt = focused?.startedAt else { return nil }
    return IslandFormat.date(startedAt)
  }

  var activeDictation: IslandDictationState? {
    guard let current = dictation ?? IslandContract.dictation, !current.isStale else { return nil }
    return current
  }

  var headline: String {
    focused?.title ?? "Nothing running"
  }

  var detail: String {
    if let item = focused {
      if let step = item.step, !item.waiting {
        return step
      }
      if let reply = item.reply, !reply.isEmpty {
        return reply
      }
      return item.waiting ? "Waiting for your answer" : "Working"
    }
    return usage.runsToday == 1 ? "1 run today" : "\(usage.runsToday) runs today"
  }

  /// With nothing running, tapping the island opens the chat.
  var openURL: URL {
    guard let item = focused else { return IslandLinks.chat }
    return runningRuns.contains(where: { $0.id == item.id }) ? IslandLinks.run(item.id) : IslandLinks.open
  }
}

/** The Projects tab's cube, so the island reads as Tesseract's work rather than a second app icon. */
struct IslandGlyph: View {
  let size: CGFloat

  var body: some View {
    Image(systemName: IslandTheme.glyph)
      .font(.system(size: size * 0.72, weight: .semibold))
      .foregroundStyle(IslandTheme.text)
      .frame(width: size, height: size)
  }
}

struct IslandHeader: View {
  let name: String

  var body: some View {
    HStack(spacing: 6) {
      IslandGlyph(size: 18)
      Text(name)
        .font(IslandFont.medium(12))
        .foregroundStyle(IslandTheme.secondary)
        .lineLimit(1)
    }
  }
}

struct IslandStatus: View {
  let state: IslandAttributes.ContentState

  var body: some View {
    Text(state.isWaiting ? "Your turn" : state.isLive ? "Live" : "Done")
      .font(IslandFont.semibold(12))
      .foregroundStyle(state.isLive ? IslandTheme.text : IslandTheme.secondary)
      .lineLimit(1)
      .frame(height: 18)
      .contentTransition(.interpolate)
  }
}

/// Under the header: the task and its progress, or its question. Live Activities cannot hold a text field, so nothing here may look like one.
struct IslandChat: View {
  let state: IslandAttributes.ContentState

  var body: some View {
    if state.activeDictation == nil, let item = state.focused, let question = item.question, !question.options.isEmpty {
      IslandQuestionView(runId: item.id, question: question, state: state)
    } else {
      VStack(spacing: 10) {
        IslandHero(state: state)
        if let dictation = state.activeDictation {
          IslandDictationRow(dictation: dictation)
        } else if let item = state.focused {
          IslandProgressRow(item: item)
        }
      }
    }
  }
}

struct IslandHero: View {
  let state: IslandAttributes.ContentState

  var body: some View {
    HStack(spacing: 12) {
      Link(destination: state.openURL) {
        VStack(alignment: .leading, spacing: 2) {
          Text(state.headline)
            .font(IslandFont.semibold(15))
            .foregroundStyle(IslandTheme.text)
          Text(state.detail)
            .font(IslandFont.regular(12))
            .foregroundStyle(IslandTheme.secondary)
            .contentTransition(.interpolate)
        }
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      IslandPager(state: state)
    }
  }
}

struct IslandPager: View {
  let state: IslandAttributes.ContentState

  var body: some View {
    if let previous = state.neighbor(-1), let next = state.neighbor(1) {
      HStack(spacing: 6) {
        IslandStepButton(symbol: "chevron.left", label: "Previous task", taskId: previous.id)
        Text("\(state.focusIndex + 1)/\(state.liveItems.count)")
          .font(IslandFont.semibold(12))
          .monospacedDigit()
          .foregroundStyle(IslandTheme.secondary)
          .contentTransition(.numericText(value: Double(state.focusIndex)))
          .fixedSize()
        IslandStepButton(symbol: "chevron.right", label: "Next task", taskId: next.id)
      }
    }
  }
}

struct IslandStepButton: View {
  let symbol: String
  let label: String
  let taskId: String

  var body: some View {
    Button(intent: ShowTaskIntent(taskId: taskId)) {
      IslandRoundIcon(symbol: symbol, size: 28)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(label)
  }
}

struct IslandRoundIcon: View {
  let symbol: String
  var size: CGFloat = 36
  var filled = false

  var body: some View {
    Image(systemName: symbol)
      .font(.system(size: size * 0.4, weight: .semibold))
      .foregroundStyle(filled ? IslandTheme.background : IslandTheme.text)
      .frame(width: size, height: size)
      .background(filled ? IslandTheme.text : IslandTheme.button, in: Circle())
      .overlay(Circle().strokeBorder(IslandTheme.hairline, lineWidth: filled ? 0 : 0.5))
  }
}

/// How far the task is, and the button to stop it.
struct IslandProgressRow: View {
  let item: IslandLiveItem

  var body: some View {
    HStack(spacing: 20) {
      if let startedAt = item.startedAt {
        IslandStat(label: "Time") {
          // A timer takes all the width it is offered, so it gets just enough for h:mm:ss.
          Text(IslandFormat.date(startedAt), style: .timer)
            .frame(width: 56, alignment: .leading)
        }
      }
      if let steps = item.steps {
        IslandStat(label: steps == 1 ? "Step" : "Steps") {
          Text("\(steps)")
            .contentTransition(.numericText(value: Double(steps)))
        }
        .fixedSize()
      }
      if let project = item.project {
        IslandStat(label: "Project") {
          Text(project)
        }
      }
      Spacer(minLength: 0)
      Button(intent: StopRunIntent(runId: item.id)) {
        IslandRoundIcon(symbol: "stop.fill")
      }
      .buttonStyle(.plain)
      .accessibilityLabel("Stop \(item.title)")
    }
    .frame(height: 36)
  }
}

struct IslandStat<Value: View>: View {
  let label: String
  @ViewBuilder let value: Value

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(label)
        .font(IslandFont.regular(11))
        .foregroundStyle(IslandTheme.secondary)
      value
        .font(IslandFont.semibold(13))
        .monospacedDigit()
        .foregroundStyle(IslandTheme.text)
    }
    .lineLimit(1)
    .accessibilityElement(children: .combine)
  }
}

struct IslandDictationRow: View {
  let dictation: IslandDictationState

  private var recording: Bool {
    dictation.phase == .recording
  }

  private var symbol: String {
    switch dictation.phase {
    case .recording: return "waveform"
    case .sending: return "ellipsis"
    case .sent: return "checkmark"
    case .failed: return "exclamationmark.triangle.fill"
    }
  }

  private var label: String {
    switch dictation.phase {
    case .recording: return "Listening"
    case .sending: return "Sending"
    case .sent: return dictation.message ?? "Sent"
    case .failed: return dictation.message ?? "Couldn't send it"
    }
  }

  var body: some View {
    HStack(spacing: 8) {
      if recording {
        Button(intent: CancelRecordingIntent()) {
          IslandRoundIcon(symbol: "xmark")
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Cancel recording")
      }
      Link(destination: IslandLinks.chat) {
        HStack(spacing: 8) {
          Image(systemName: symbol)
            .font(.system(size: 13, weight: .semibold))
          Text(label)
            .font(IslandFont.medium(14))
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
          if recording {
            Text(dictation.startedAt, style: .timer)
              .font(IslandFont.semibold(13))
              .monospacedDigit()
              .multilineTextAlignment(.trailing)
              .frame(width: 48, alignment: .trailing)
          }
        }
        .foregroundStyle(IslandTheme.text)
        .padding(.horizontal, 14)
        .frame(height: 36)
        .background(IslandTheme.button, in: Capsule())
        .overlay(Capsule().strokeBorder(IslandTheme.hairline, lineWidth: 0.5))
      }
      if recording {
        Button(intent: FinishRecordingIntent()) {
          IslandRoundIcon(symbol: "arrow.up", filled: true)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Send recording")
      }
    }
    .frame(height: 36)
  }
}

struct IslandQuestionView: View {
  let runId: String
  let question: IslandAttributes.IslandQuestion
  let state: IslandAttributes.ContentState

  private var rows: [[String]] {
    let options = Array(question.options.prefix(4))
    return stride(from: 0, to: options.count, by: 2).map { Array(options[$0..<min($0 + 2, options.count)]) }
  }

  var body: some View {
    VStack(spacing: 8) {
      HStack(alignment: .top, spacing: 12) {
        Link(destination: IslandLinks.run(runId)) {
          Text(question.text)
            .font(IslandFont.medium(13))
            .foregroundStyle(IslandTheme.text)
            .lineLimit(rows.count > 1 ? 1 : 2)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        IslandPager(state: state)
      }
      VStack(spacing: 6) {
        ForEach(rows, id: \.self) { row in
          HStack(spacing: 6) {
            ForEach(row, id: \.self) { option in
              IslandOptionButton(runId: runId, questionId: question.id, option: option)
            }
          }
        }
      }
    }
  }
}

struct IslandOptionButton: View {
  let runId: String
  let questionId: String
  let option: String

  var body: some View {
    Button(intent: AnswerQuestionIntent(runId: runId, questionId: questionId, answer: option)) {
      Text(option)
        .font(IslandFont.semibold(13))
        .foregroundStyle(IslandTheme.text)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity)
        .frame(height: 30)
        .background(IslandTheme.button, in: Capsule())
        .overlay(Capsule().strokeBorder(IslandTheme.hairline, lineWidth: 0.5))
    }
    .buttonStyle(.plain)
  }
}

struct IslandCompactTrailing: View {
  let state: IslandAttributes.ContentState

  var body: some View {
    if let dictation = state.activeDictation {
      IslandCompactIcon(symbol: dictation.phase == .recording ? "waveform" : dictation.phase == .failed ? "exclamationmark.triangle.fill" : "arrow.up")
    } else if let start = state.timerStart {
      Text(start, style: .timer)
        .font(IslandFont.semibold(12))
        .monospacedDigit()
        .foregroundStyle(IslandTheme.text)
        .multilineTextAlignment(.trailing)
        .frame(width: 46, alignment: .trailing)
    } else if state.isWaiting {
      IslandCompactIcon(symbol: "questionmark.bubble.fill")
    } else if state.isLive {
      Text("\(state.liveItems.count)")
        .font(IslandFont.semibold(12))
        .foregroundStyle(IslandTheme.text)
        .contentTransition(.numericText(value: Double(state.liveItems.count)))
    } else {
      EmptyView()
    }
  }
}

struct IslandCompactIcon: View {
  let symbol: String

  var body: some View {
    Image(systemName: symbol)
      .font(.system(size: 14, weight: .semibold))
      .foregroundStyle(IslandTheme.text)
  }
}

struct IslandMinimal: View {
  let state: IslandAttributes.ContentState

  var body: some View {
    if state.activeDictation?.phase == .recording {
      IslandCompactIcon(symbol: "waveform")
    } else {
      IslandGlyph(size: 22)
    }
  }
}

struct IslandCardView: View {
  let state: IslandAttributes.ContentState

  var body: some View {
    VStack(spacing: 8) {
      HStack(spacing: 8) {
        IslandHeader(name: state.sandboxName)
        Spacer(minLength: 0)
        IslandStatus(state: state)
      }
      IslandChat(state: state)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
  }
}
