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
    WidgetCard(entry: entry, emptyTitle: "Usage and performance", tint: { $1.brand }) { snapshot, palette in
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
      if let limit {
        OverviewDial(ratio: limit.ratio(now), tint: palette.limit(limit.id, tone: limit.tone(now)), palette: palette)
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .padding(.bottom, 8)
        Text("Claude \(limit.label.lowercased())")
          .font(IslandFont.semibold(13))
          .foregroundStyle(palette.text)
        Text(limit.resetLabel(now))
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.secondary)
      } else {
        WidgetHeader(snapshot: snapshot, palette: palette, now: now, named: false)
        Spacer(minLength: 4)
        Text("Tokens today")
          .font(IslandFont.regular(12))
          .foregroundStyle(palette.secondary)
        Text(snapshot.usage.tokensToday)
          .font(IslandFont.semibold(26))
          .monospacedDigit()
          .foregroundStyle(palette.text)
        WidgetColumns(days: snapshot.usage.days, tint: palette.tokens)
          .frame(height: 36)
          .padding(.top, 6)
      }
    }
    .lineLimit(1)
    .widgetURL(WidgetLinks.analytics)
  }
}

private struct OverviewDial: View {
  let ratio: Double
  let tint: WidgetTint
  let palette: WidgetPalette

  var body: some View {
    ZStack {
      Circle().stroke(tint.from.opacity(0.2), lineWidth: 10)
      Circle()
        .trim(from: 0, to: min(1, ratio))
        .stroke(tint.gradient, style: StrokeStyle(lineWidth: 10, lineCap: .round))
        .rotationEffect(.degrees(-90))
        .widgetAccentable()
      Text(WidgetFormat.percent(ratio))
        .font(IslandFont.bold(20))
        .monospacedDigit()
        .foregroundStyle(palette.text)
    }
    .padding(5)
    .aspectRatio(1, contentMode: .fit)
  }
}

private struct OverviewMeter: View {
  let label: String
  let ratio: Double
  let tint: WidgetTint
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
      WidgetBar(ratio: ratio, tint: tint)
      if let note {
        Text(note)
          .font(IslandFont.regular(11))
          .foregroundStyle(palette.secondary)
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
              WidgetColumns(days: snapshot.usage.days, tint: palette.tokens)
            }
            ForEach(snapshot.limits.prefix(2)) { limit in
              OverviewMeter(
                label: limit.label, ratio: limit.ratio(now), tint: palette.limit(limit.id, tone: limit.tone(now)), palette: palette, note: limit.resetLabel(now)
              )
            }
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        Link(destination: WidgetLinks.machine) {
          VStack(spacing: 6) {
            ForEach(snapshot.gauges) { gauge in
              OverviewMeter(label: gauge.label, ratio: gauge.ratio, tint: palette.gauge(gauge.id), palette: palette)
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
  let symbol: String
  let tint: WidgetTint
  let link: URL
  let palette: WidgetPalette
  @ViewBuilder let content: Content

  var body: some View {
    Link(destination: link) {
      VStack(alignment: .leading, spacing: 6) {
        HStack(spacing: 6) {
          WidgetBadge(symbol: symbol, tint: tint, palette: palette, size: 20)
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
      .background(tint.from.opacity(0.14), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
      .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(tint.from.opacity(0.22), lineWidth: 1))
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
          OverviewTile(label: "Sessions", value: "\(snapshot.usage.sessionsToday)", symbol: "bubble.left.fill", tint: palette.brand, link: WidgetLinks.analytics, palette: palette) {
            note("\(snapshot.usage.messagesToday) messages today")
          }
          OverviewTile(label: "Week", value: snapshot.usage.tokensWeek, symbol: "calendar", tint: palette.working, link: WidgetLinks.analytics, palette: palette) {
            note("tokens")
          }
        }
        ForEach(snapshot.limits.prefix(2)) { limit in
          OverviewTile(
            label: limit.label, value: WidgetFormat.percent(limit.ratio(now)),
            symbol: limit.id == "session" ? "sparkles" : "calendar", tint: palette.limit(limit.id, tone: limit.tone(now)),
            link: WidgetLinks.analytics, palette: palette
          ) {
            WidgetBar(ratio: limit.ratio(now), tint: palette.limit(limit.id, tone: limit.tone(now)), height: 8)
            note(limit.resetLabel(now))
          }
        }
      }
      HStack(spacing: 8) {
        OverviewTile(label: "Tokens", value: snapshot.usage.tokensToday, symbol: "bolt.fill", tint: palette.tokens, link: WidgetLinks.analytics, palette: palette) {
          WidgetColumns(days: snapshot.usage.days, tint: palette.tokens)
        }
        if let cpu = gauge("cpu") {
          OverviewTile(label: cpu.label, value: WidgetFormat.percent(cpu.ratio), symbol: cpu.symbol, tint: palette.gauge(cpu.id), link: WidgetLinks.machine, palette: palette) {
            if snapshot.cpuHistory.count > 1 {
              WidgetSparkline(values: snapshot.cpuHistory, tint: palette.gauge(cpu.id))
            } else {
              level(cpu)
            }
          }
        }
      }
      if snapshot.gauges.contains(where: { $0.id != "cpu" }) {
        HStack(spacing: 8) {
          ForEach(snapshot.gauges.filter { $0.id != "cpu" }) { gauge in
            OverviewTile(label: gauge.label, value: WidgetFormat.percent(gauge.ratio), symbol: gauge.symbol, tint: palette.gauge(gauge.id), link: WidgetLinks.machine, palette: palette) {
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
      .foregroundStyle(palette.secondary)
  }

  @ViewBuilder
  private func level(_ gauge: WidgetSnapshot.Gauge) -> some View {
    WidgetBar(ratio: gauge.ratio, tint: palette.gauge(gauge.id), height: 8)
    note(gauge.detail)
  }
}
