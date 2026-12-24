import SwiftUI
import WidgetKit

/// Mirrors `WidgetSnapshot` in `modules/tesseract-island/src/types.ts`.
struct WidgetSnapshot: Decodable {
  struct Palettes: Decodable {
    let light: WidgetPalette
    let dark: WidgetPalette
  }

  struct TaskItem: Decodable, Identifiable {
    let id: String
    let title: String
    let project: String?
    let detail: String
    let startedAt: String?
    let waiting: Bool
    let progress: Double?
    let link: String

    var startDate: Date? { startedAt.map(IslandFormat.date) }
    var caption: String { [project, detail].compactMap { $0 }.joined(separator: " · ") }
  }

  struct Chat: Decodable, Identifiable {
    let id: String
    let title: String
    let place: String?
    let state: String
    let updatedAt: String
    let link: String

    var stateLabel: String? {
      switch state {
      case "running": return "Working"
      case "attention": return "Your turn"
      case "succeeded": return "Done"
      case "failed": return "Failed"
      default: return nil
      }
    }

    var caption: String { [place, stateLabel].compactMap { $0 }.joined(separator: " · ") }
    var isLive: Bool { state == "running" || state == "attention" }
  }

  struct Limit: Decodable, Identifiable {
    let id: String
    let label: String
    private let used: Double
    private let level: String
    private let resetsAt: String?

    private enum CodingKeys: String, CodingKey {
      case id, label, resetsAt
      case used = "ratio"
      case level = "tone"
    }

    var resetDate: Date? { resetsAt.map(IslandFormat.date) }

    func hasReset(_ now: Date) -> Bool { resetDate.map { $0 <= now } ?? false }
    func ratio(_ now: Date) -> Double { hasReset(now) ? 0 : used }
    func tone(_ now: Date) -> String { hasReset(now) ? "ok" : level }

    func resetLabel(_ now: Date) -> String {
      guard let date = resetDate else { return "Starts with a message" }
      return hasReset(now) ? "Just reset" : "Resets \(WidgetFormat.reset(date, now))"
    }
  }

  struct Gauge: Decodable, Identifiable {
    let id: String
    let label: String
    let ratio: Double
    let detail: String
  }

  struct Day: Decodable {
    let label: String
    let ratio: Double
  }

  struct Usage: Decodable {
    let tokensToday: String
    let tokensWeek: String
    let sessionsToday: Int
    let messagesToday: Int
    let days: [Day]

    var sessionsLabel: String { sessionsToday == 1 ? "1 session today" : "\(sessionsToday) sessions today" }
  }

  let updatedAt: String
  let machine: String
  let palettes: Palettes
  let tasks: [TaskItem]
  let taskCount: Int
  let chats: [Chat]
  let limits: [Limit]
  let gauges: [Gauge]
  let cpuHistory: [Double]
  let usage: Usage

  static let staleAfter: TimeInterval = 15 * 60

  var updated: Date { IslandFormat.date(updatedAt) }
  var isWaiting: Bool { tasks.contains { $0.waiting } }

  /// The app has not reported for a while, so what was running then may be done by now.
  func isStale(_ now: Date) -> Bool { now.timeIntervalSince(updated) >= Self.staleAfter }

  static func load() -> WidgetSnapshot? {
    guard let raw = IslandContract.defaults?.string(forKey: IslandContract.widgetsKey) else { return nil }
    return try? JSONDecoder().decode(WidgetSnapshot.self, from: Data(raw.utf8))
  }
}

struct WidgetPalette: Decodable {
  let background: Color
  let surface: Color
  let border: Color
  let track: Color
  let text: Color
  let secondary: Color
  let tertiary: Color
  let accent: Color
  let onAccent: Color
  let success: Color
  let warning: Color
  let danger: Color
  let info: Color

  private enum Key: String, CodingKey {
    case background, surface, border, track, text, secondary, tertiary, accent, onAccent, success, warning, danger, info
  }

  init(from decoder: Decoder) throws {
    let values = try decoder.container(keyedBy: Key.self)
    func color(_ key: Key) throws -> Color {
      let raw = try values.decode(String.self, forKey: key)
      guard let hex = UInt32(raw.dropFirst(), radix: 16) else {
        throw DecodingError.dataCorruptedError(forKey: key, in: values, debugDescription: "Not a #RRGGBB color: \(raw)")
      }
      return Color(
        red: Double((hex >> 16) & 0xFF) / 255,
        green: Double((hex >> 8) & 0xFF) / 255,
        blue: Double(hex & 0xFF) / 255
      )
    }
    background = try color(.background)
    surface = try color(.surface)
    border = try color(.border)
    track = try color(.track)
    text = try color(.text)
    secondary = try color(.secondary)
    tertiary = try color(.tertiary)
    accent = try color(.accent)
    onAccent = try color(.onAccent)
    success = try color(.success)
    warning = try color(.warning)
    danger = try color(.danger)
    info = try color(.info)
  }

  func tone(_ tone: String) -> Color {
    switch tone {
    case "danger": return danger
    case "warning": return warning
    default: return success
    }
  }

  func chat(_ state: String) -> Color {
    switch state {
    case "running": return info
    case "attention": return warning
    case "succeeded": return success
    case "failed": return danger
    default: return track
    }
  }
}

/// Clock times instead of "5 min ago": they stay true between redraws.
enum WidgetFormat {
  static func percent(_ ratio: Double) -> String { "\(Int((ratio * 100).rounded()))%" }

  static func stamp(_ date: Date, _ now: Date) -> String {
    if Calendar.current.isDate(date, inSameDayAs: now) { return clock(date) }
    return abs(now.timeIntervalSince(date)) < 6 * 86_400 ? weekday(date) : day(date)
  }

  static func reset(_ date: Date, _ now: Date) -> String {
    let left = date.timeIntervalSince(now)
    if left < 12 * 3_600 { return clock(date) }
    return left < 6 * 86_400 ? "\(weekday(date)) \(clock(date))" : day(date)
  }

  private static func clock(_ date: Date) -> String { date.formatted(date: .omitted, time: .shortened) }
  private static func weekday(_ date: Date) -> String { date.formatted(.dateTime.weekday(.abbreviated)) }
  private static func day(_ date: Date) -> String { date.formatted(.dateTime.month(.abbreviated).day()) }
}

enum WidgetLinks {
  static let home = URL(string: "tesseract://")!
  static let analytics = URL(string: "tesseract://analytics")!
  static let machine = URL(string: "tesseract://machine")!

  static func attach(_ kind: String) -> URL { URL(string: "tesseract://island/chat?attach=\(kind)") ?? IslandLinks.chat }
  static func item(_ link: String) -> URL { URL(string: link) ?? home }
}

struct WidgetEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetSnapshot?
}

/// The app reloads the timelines when its data changes; the entries only cover what changes by itself.
struct WidgetProvider: TimelineProvider {
  func placeholder(in context: Context) -> WidgetEntry { WidgetEntry(date: Date(), snapshot: WidgetSnapshot.load()) }

  func getSnapshot(in context: Context, completion: @escaping (WidgetEntry) -> Void) {
    completion(WidgetEntry(date: Date(), snapshot: WidgetSnapshot.load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WidgetEntry>) -> Void) {
    let now = Date()
    let snapshot = WidgetSnapshot.load()
    var changes = snapshot?.limits.compactMap { $0.resetDate } ?? []
    if let snapshot { changes.append(snapshot.updated.addingTimeInterval(WidgetSnapshot.staleAfter)) }
    let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86_400))
    let dates = [now] + (changes + [midnight]).filter { $0 > now && $0 <= midnight }.sorted()
    completion(Timeline(entries: dates.map { WidgetEntry(date: $0, snapshot: snapshot) }, policy: .after(midnight)))
  }
}
