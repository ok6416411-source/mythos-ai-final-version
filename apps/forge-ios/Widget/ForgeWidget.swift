import WidgetKit
import SwiftUI
import UIKit

private let ember = Color(red: 1.00, green: 0.42, blue: 0.10)
private let gold = Color(red: 1.00, green: 0.78, blue: 0.12)
private let good = Color(red: 0.24, green: 0.80, blue: 0.42)

struct ForgeEntry: TimelineEntry {
    let date: Date
    let snap: WidgetSnapshot
}

struct ForgeProvider: TimelineProvider {
    func placeholder(in context: Context) -> ForgeEntry {
        ForgeEntry(date: .now, snap: WidgetSnapshot(streak: 12, activeToday: false, nextTitle: "Brust & Bauch", nextMinutes: 14,
                                                     nextIcon: "figure.strengthtraining.functional", weekDone: 2, weekGoal: 4, level: 5))
    }

    func getSnapshot(in context: Context, completion: @escaping (ForgeEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : ForgeEntry(date: .now, snap: WidgetSnapshot.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ForgeEntry>) -> Void) {
        let snap = WidgetSnapshot.load()
        // Um Mitternacht neu zeichnen, damit „heute erledigt“ und die Streak stimmen.
        let midnight = Calendar.current.startOfDay(for: .now.addingTimeInterval(86400))
        let entries = [ForgeEntry(date: .now, snap: snap), ForgeEntry(date: midnight.addingTimeInterval(5), snap: snap)]
        completion(Timeline(entries: entries, policy: .after(midnight.addingTimeInterval(3600))))
    }
}

struct ForgeWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ForgeEntry

    private var streak: Int {
        // Nach Mitternacht: Die Streak zählt noch, wenn gestern trainiert wurde.
        let s = entry.snap
        let cal = Calendar.current
        if cal.isDate(s.updated, inSameDayAs: entry.date) { return s.streak }
        if let y = cal.date(byAdding: .day, value: -1, to: entry.date), cal.isDate(s.updated, inSameDayAs: y) { return s.activeToday ? s.streak : 0 }
        return 0
    }

    private var doneToday: Bool { entry.snap.activeToday && Calendar.current.isDate(entry.snap.updated, inSameDayAs: entry.date) }

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Image(systemName: "flame.fill").font(.body.weight(.bold))
                    Text("\(streak)").font(.headline.weight(.heavy)).monospacedDigit()
                }
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Label("\(streak) Tage Streak", systemImage: "flame.fill").font(.headline)
                Text(doneToday ? "Heute erledigt ✓" : "\(entry.snap.nextTitle) · \(entry.snap.nextMinutes) Min").font(.caption)
                Text("Woche \(entry.snap.weekDone)/\(entry.snap.weekGoal)").font(.caption2)
            }
        case .accessoryInline:
            Label(doneToday ? "\(streak) 🔥 erledigt" : "\(streak) 🔥 · \(entry.snap.nextMinutes) Min", systemImage: "flame.fill")
        case .systemMedium:
            HStack(spacing: 14) {
                streakBlock
                VStack(alignment: .leading, spacing: 8) {
                    Text(doneToday ? "HEUTE ERLEDIGT" : "NÄCHSTE LEKTION").font(.caption2.weight(.heavy)).foregroundStyle(.secondary)
                    HStack(spacing: 8) {
                        Image(systemName: doneToday ? "checkmark.seal.fill" : entry.snap.nextIcon)
                            .font(.title3).foregroundStyle(doneToday ? good : ember)
                        Text(doneToday ? "Stark! Bis morgen." : entry.snap.nextTitle).font(.headline.weight(.bold)).lineLimit(2)
                    }
                    if !doneToday { Text("\(entry.snap.nextMinutes) Minuten").font(.caption).foregroundStyle(.secondary) }
                    weekDots
                }
                Spacer(minLength: 0)
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                streakBlock
                Spacer(minLength: 0)
                Text(doneToday ? "Heute erledigt ✓" : entry.snap.nextTitle)
                    .font(.caption.weight(.bold)).lineLimit(2)
                    .foregroundStyle(doneToday ? good : .primary)
                weekDots
            }
        }
    }

    private var streakBlock: some View {
        HStack(spacing: 6) {
            Image(systemName: "flame.fill")
                .font(.system(size: 30, weight: .bold))
                .foregroundStyle(streak > 0 ? AnyShapeStyle(LinearGradient(colors: [gold, ember], startPoint: .top, endPoint: .bottom)) : AnyShapeStyle(Color.secondary))
            VStack(alignment: .leading, spacing: -2) {
                Text("\(streak)").font(.system(size: 30, weight: .black, design: .rounded)).monospacedDigit()
                Text(streak == 1 ? "Tag" : "Tage").font(.caption2.weight(.bold)).foregroundStyle(.secondary)
            }
        }
    }

    private var weekDots: some View {
        HStack(spacing: 4) {
            ForEach(0..<max(1, entry.snap.weekGoal), id: \.self) { i in
                Capsule().fill(i < entry.snap.weekDone ? ember : Color.primary.opacity(0.15)).frame(height: 6)
            }
        }
    }
}

struct ForgeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ForgeStreak", provider: ForgeProvider()) { entry in
            ForgeWidgetView(entry: entry)
                .containerBackground(for: .widget) { Color(uiColor: .systemBackground) }
        }
        .configurationDisplayName("Forge")
        .description("Streak, Wochenziel und deine nächste Lektion.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

@main
struct ForgeWidgets: WidgetBundle {
    var body: some Widget { ForgeWidget() }
}
