import SwiftUI
import WidgetKit

/// Claude plan usage, tokens and the computer's performance.
struct OverviewWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "com.kevinroan.tesseract.overview", provider: WidgetProvider()) { entry in
      OverviewWidgetView(entry: entry)
    }
    .configurationDisplayName("Overview")
    .description("Claude usage, tokens and performance at a glance.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular])
  }
}

struct OverviewWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: WidgetEntry

  var body: some View {
    WidgetCard(entry: entry, emptyTitle: "Usage and performance") { snapshot, palette in
      switch family {
      case .accessoryCircular:
        OverviewRing(snapshot: snapshot, now: entry.date)
      case .accessoryRectangular:
        OverviewLines(snapshot: snapshot, now: entry.date)
      case .systemSmall:
        OverviewFocus(snapshot: snapshot, palette: palette, now: entry.date)
      case .systemLarge:
        OverviewTiles(snapshot: snapshot, palette: palette, now: entry.date)
      default:
        OverviewColumns(snapshot: snapshot, palette: palette, now: entry.date)
      }
    }
  }
}

private struct OverviewRing: View {
  let snapshot: WidgetSnapshot
  let now: Date

  var body: some View {
    let limit = snapshot.limits.first
    let ratio = limit?.ratio(now) ?? snapshot.gauges.first?.ratio ?? 0
    SwiftUI.Gauge(value: min(1, ratio)) {
      Image(systemName: limit == nil ? "cpu" : "sparkle")
    } currentValueLabel: {
      Text("\(Int((ratio * 100).rounded()))")
    }
    .gaugeStyle(.accessoryCircular)
    .widgetAccentable()
    .accessibilityLabel(limit == nil ? "CPU" : "Claude session")
    .widgetURL(WidgetLinks.analytics)
  }
}

private struct OverviewLines: View {
  let snapshot: WidgetSnapshot
  let now: Date

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if snapshot.limits.isEmpty {
        Text("Tokens today")
          .font(IslandFont.regular(12))
        Text(snapshot.usage.tokensToday)
          .font(IslandFont.semibold(20))
          .widgetAccentable()
      }
      ForEach(snapshot.limits.prefix(2)) { limit in
        VStack(spacing: 2) {
          HStack {
            Text("Claude \(limit.label.lowercased())")
            Spacer(minLength: 4)
            Text(WidgetFormat.percent(limit.ratio(now)))
          }
          .font(IslandFont.medium(12))
          ProgressView(value: min(1, limit.ratio(now)))
            .widgetAccentable()
        }
      }
    }
    .lineLimit(1)
    .frame(maxWidth: .infinity, alignment: .leading)
    .widgetURL(WidgetLinks.analytics)
  }
}

private struct OverviewFocus: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette
  let now: Date

  var body: some View {
    let limit = snapshot.limits.first
    VStack(alignment: .leading, spacing: 0) {
      WidgetHeader(snapshot: snapshot, palette: palette, now: now, named: false)
      Spacer(minLength: 4)
      Text(limit.map { "Claude \($0.label.lowercased())" } ?? "Tokens today")
        .font(IslandFont.regular(12))
        .foregroundStyle(palette.secondary)
      Text(limit.map { WidgetFormat.percent($0.ratio(now)) } ?? snapshot.usage.tokensToday)
        .font(IslandFont.semibold(26))
        .monospacedDigit()
        .foregroundStyle(palette.text)
      if let limit {
        WidgetBar(ratio: limit.ratio(now), color: palette.tone(limit.tone(now)), track: palette.track, height: 8)
          .padding(.vertical, 6)
        Text(limit.resetLabel(now))
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.tertiary)
      } else {
        WidgetColumns(days: snapshot.usage.days, color: palette.accent)
          .frame(height: 28)
          .padding(.top, 6)
      }
    }
    .lineLimit(1)
    .widgetURL(WidgetLinks.analytics)
  }
}

private struct OverviewMeter: View {
  let label: String
  let ratio: Double
  let color: Color
  let palette: WidgetPalette
  var note: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .firstTextBaseline) {
        Text(label)
          .font(IslandFont.medium(12))
          .foregroundStyle(palette.secondary)
        Spacer(minLength: 4)
        Text(WidgetFormat.percent(ratio))
          .font(IslandFont.semibold(13))
          .monospacedDigit()
          .foregroundStyle(palette.text)
      }
      WidgetBar(ratio: ratio, color: color, track: palette.track)
      if let note {
        Text(note)
          .font(IslandFont.regular(11))
          .foregroundStyle(palette.tertiary)
      }
    }
    .lineLimit(1)
    .accessibilityElement(children: .combine)
  }
}

/// Claude on the left, the computer on the right.
private struct OverviewColumns: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette
  let now: Date

  var body: some View {
    VStack(spacing: 6) {
      WidgetHeader(snapshot: snapshot, palette: palette, now: now)
      HStack(alignment: .top, spacing: 20) {
        Link(destination: WidgetLinks.analytics) {
          VStack(alignment: .leading, spacing: 6) {
            if snapshot.limits.isEmpty {
              Text("Tokens today")
                .font(IslandFont.medium(12))
                .foregroundStyle(palette.secondary)
              Text(snapshot.usage.tokensToday)
                .font(IslandFont.semibold(22))
                .foregroundStyle(palette.text)
              WidgetColumns(days: snapshot.usage.days, color: palette.accent)
            }
            ForEach(snapshot.limits.prefix(2)) { limit in
              OverviewMeter(
                label: limit.label, ratio: limit.ratio(now), color: palette.tone(limit.tone(now)), palette: palette, note: limit.resetLabel(now)
              )
            }
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        Link(destination: WidgetLinks.machine) {
          VStack(spacing: 6) {
            ForEach(snapshot.gauges) { gauge in
              OverviewMeter(label: gauge.label, ratio: gauge.ratio, color: palette.accent, palette: palette)
            }
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        }
      }
    }
    .widgetURL(WidgetLinks.home)
  }
}

private struct OverviewTile<Content: View>: View {
  let label: String
  let value: String
  let link: URL
  let palette: WidgetPalette
  @ViewBuilder let content: Content

  var body: some View {
    Link(destination: link) {
      VStack(alignment: .leading, spacing: 6) {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(label)
            .font(IslandFont.medium(12))
            .foregroundStyle(palette.secondary)
          Spacer(minLength: 0)
          Text(value)
            .font(IslandFont.semibold(16))
            .monospacedDigit()
            .foregroundStyle(palette.text)
            .layoutPriority(1)
        }
        VStack(alignment: .leading, spacing: 6) { content }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
      }
      .lineLimit(1)
      .padding(.horizontal, 12)
      .padding(.vertical, 10)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(palette.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
      .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(palette.border, lineWidth: 1))
      .accessibilityElement(children: .combine)
    }
  }
}

private struct OverviewTiles: View {
  let snapshot: WidgetSnapshot
  let palette: WidgetPalette
  let now: Date

  private func gauge(_ id: String) -> WidgetSnapshot.Gauge? { snapshot.gauges.first { $0.id == id } }

  var body: some View {
    VStack(spacing: 8) {
      WidgetHeader(snapshot: snapshot, palette: palette, now: now)
      HStack(spacing: 8) {
        if snapshot.limits.isEmpty {
          OverviewTile(label: "Sessions today", value: "\(snapshot.usage.sessionsToday)", link: WidgetLinks.analytics, palette: palette) {
            note("\(snapshot.usage.messagesToday) messages")
          }
          OverviewTile(label: "This week", value: snapshot.usage.tokensWeek, link: WidgetLinks.analytics, palette: palette) {
            note("tokens")
          }
        }
        ForEach(snapshot.limits.prefix(2)) { limit in
          OverviewTile(
            label: "Claude \(limit.label.lowercased())", value: WidgetFormat.percent(limit.ratio(now)), link: WidgetLinks.analytics, palette: palette
          ) {
            WidgetBar(ratio: limit.ratio(now), color: palette.tone(limit.tone(now)), track: palette.track, height: 8)
            note(limit.resetLabel(now))
          }
        }
      }
      HStack(spacing: 8) {
        OverviewTile(label: "Tokens today", value: snapshot.usage.tokensToday, link: WidgetLinks.analytics, palette: palette) {
          WidgetColumns(days: snapshot.usage.days, color: palette.accent)
        }
        if let cpu = gauge("cpu") {
          OverviewTile(label: cpu.label, value: WidgetFormat.percent(cpu.ratio), link: WidgetLinks.machine, palette: palette) {
            if snapshot.cpuHistory.count > 1 {
              WidgetSparkline(values: snapshot.cpuHistory, color: palette.accent)
            } else {
              level(cpu)
            }
          }
        }
      }
      if snapshot.gauges.contains(where: { $0.id != "cpu" }) {
        HStack(spacing: 8) {
          ForEach(snapshot.gauges.filter { $0.id != "cpu" }) { gauge in
            OverviewTile(label: gauge.label, value: WidgetFormat.percent(gauge.ratio), link: WidgetLinks.machine, palette: palette) {
              level(gauge)
            }
          }
        }
      }
    }
    .widgetURL(WidgetLinks.home)
  }

  private func note(_ text: String) -> some View {
    Text(text)
      .font(IslandFont.regular(11))
      .foregroundStyle(palette.tertiary)
  }

  @ViewBuilder
  private func level(_ gauge: WidgetSnapshot.Gauge) -> some View {
    WidgetBar(ratio: gauge.ratio, color: palette.accent, track: palette.track, height: 8)
    note(gauge.detail)
  }
}
