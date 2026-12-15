// Widget-Erweiterung: zeigt die Widgets, die Mythos im Chat entworfen hat (Home- und Sperrbildschirm).
// Welches Widget erscheint, wählt man über „Widget bearbeiten“; ohne Wahl das neueste.
import AppIntents
import SwiftUI
import WidgetKit

struct MythosWidgetEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Mythos-Widget"
    static var defaultQuery = MythosWidgetQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct MythosWidgetQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [MythosWidgetEntity] {
        SharedStore.all().filter { identifiers.contains($0.id) }.map { MythosWidgetEntity(id: $0.id, name: $0.name) }
    }

    func suggestedEntities() async throws -> [MythosWidgetEntity] {
        SharedStore.all().map { MythosWidgetEntity(id: $0.id, name: $0.name) }
    }

    func defaultResult() async -> MythosWidgetEntity? {
        SharedStore.all().first.map { MythosWidgetEntity(id: $0.id, name: $0.name) }
    }
}

struct SelectWidgetIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Widget wählen"
    static var description = IntentDescription("Welches deiner Mythos-Widgets hier erscheint.")

    @Parameter(title: "Widget")
    var widget: MythosWidgetEntity?

    init() {}
}

/// Punkt einer Checkliste direkt im Widget abhaken.
struct ToggleCheckIntent: AppIntent {
    static var title: LocalizedStringResource = "Punkt abhaken"
    static var isDiscoverable = false

    @Parameter(title: "Widget") var widgetId: String
    @Parameter(title: "Punkt") var index: Int

    init() {}
    init(widgetId: String, index: Int) {
        self.widgetId = widgetId
        self.index = index
    }

    func perform() async throws -> some IntentResult {
        SharedStore.toggle(widgetId, index)
        return .result()
    }
}

struct MythosEntry: TimelineEntry {
    let date: Date
    let spec: WidgetSpec?
    var weather: WidgetWeather?
    var checks: Set<Int> = []
    var storeMissing = false
}

struct MythosProvider: AppIntentTimelineProvider {
    private static let sample: WidgetSpec? = WidgetSpec.parse("""
    {"name":"Mythos","symbol":"sparkles","theme":{"background":["#14170F","#2B3320"],"accent":"#9BB561"},
     "items":[{"type":"title","text":"Mythos-Widget"},{"type":"text","text":"Sag im Chat: „Erstelle mir ein Widget mit …“"}]}
    """)

    func placeholder(in context: Context) -> MythosEntry {
        MythosEntry(date: Date(), spec: Self.sample)
    }

    func snapshot(for configuration: SelectWidgetIntent, in context: Context) async -> MythosEntry {
        await entry(for: configuration, at: Date(), fetchWeather: !context.isPreview)
    }

    func timeline(for configuration: SelectWidgetIntent, in context: Context) async -> Timeline<MythosEntry> {
        let now = Date()
        let first = await entry(for: configuration, at: now, fetchWeather: true)
        guard let spec = first.spec else {
            return Timeline(entries: [first], policy: .after(now.addingTimeInterval(1800)))
        }
        var entries = [first]
        let cal = Calendar.current
        let midnight = cal.startOfDay(for: now.addingTimeInterval(86_400))
        if spec.needsMinutes {
            // Uhr: ein Eintrag pro Minute für die nächste Stunde.
            let start = cal.dateInterval(of: .minute, for: now)?.start ?? now
            for m in 1...60 {
                entries.append(MythosEntry(date: start.addingTimeInterval(Double(m) * 60), spec: spec, weather: first.weather, checks: first.checks))
            }
            return Timeline(entries: entries, policy: .atEnd)
        }
        if spec.items.contains(where: { ["rotate", "tip", "vocab"].contains($0.type) && $0.every != "day" }) {
            let hour = cal.dateInterval(of: .hour, for: now)?.end ?? now.addingTimeInterval(3600)
            for h in 0..<12 {
                entries.append(MythosEntry(date: hour.addingTimeInterval(Double(h) * 3600), spec: spec, weather: first.weather, checks: first.checks))
            }
        }
        // Countdown/Datum springen um Mitternacht, Wetter alle 30 Minuten neu.
        let next = spec.needsWeather ? min(midnight, now.addingTimeInterval(1800)) : midnight
        entries.append(MythosEntry(date: midnight, spec: spec, weather: first.weather, checks: first.checks))
        return Timeline(entries: entries.sorted { $0.date < $1.date }, policy: .after(next))
    }

    private func entry(for configuration: SelectWidgetIntent, at date: Date, fetchWeather: Bool) async -> MythosEntry {
        guard SharedStore.available else { return MythosEntry(date: date, spec: nil, storeMissing: true) }
        let all = SharedStore.all()
        let spec = configuration.widget.flatMap { chosen in all.first { $0.id == chosen.id } } ?? all.first
        guard let spec else { return MythosEntry(date: date, spec: nil) }
        var weather: WidgetWeather?
        if fetchWeather, let item = spec.items.first(where: { $0.type == "weather" }) {
            weather = await WidgetWeather.load(for: item)
        }
        return MythosEntry(date: date, spec: spec, weather: weather, checks: SharedStore.checks(spec.id))
    }
}

struct MythosWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: MythosEntry

    private var size: WidgetSize {
        switch family {
        case .systemSmall: return .small
        case .systemMedium: return .medium
        case .accessoryRectangular, .accessoryInline, .accessoryCircular: return .rectangular
        default: return .large
        }
    }

    var body: some View {
        Group {
            if let spec = entry.spec {
                WidgetContentView(spec: spec, size: size, now: entry.date, weather: entry.weather, checks: entry.checks) { key, done, id in
                    Button(intent: ToggleCheckIntent(widgetId: id, index: key)) {
                        Image(systemName: done ? "checkmark.circle.fill" : "circle")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(spec.accent)
                    }
                    .buttonStyle(.plain)
                }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Label("Mythos", systemImage: "sparkles").font(.caption.weight(.bold))
                    Text(entry.storeMissing
                         ? "Widgets brauchen die App-Gruppe. Installiere Mythos über AltStore neu und öffne die App einmal."
                         : "Noch kein Widget. Sag im Chat: „Erstelle mir ein Widget mit …“")
                        .font(.caption)
                        .opacity(0.8)
                    Spacer(minLength: 0)
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
        }
        .containerBackground(for: .widget) {
            if let spec = entry.spec { spec.background } else {
                LinearGradient(colors: [Color(red: 0.08, green: 0.09, blue: 0.06), Color(red: 0.17, green: 0.2, blue: 0.13)], startPoint: .topLeading, endPoint: .bottomTrailing)
            }
        }
        .widgetURL(URL(string: "mythosai://widgets"))
    }
}

struct MythosWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "MythosWidget", intent: SelectWidgetIntent.self, provider: MythosProvider()) { entry in
            MythosWidgetView(entry: entry)
        }
        .configurationDisplayName("Mythos-Widget")
        .description("Widgets, die Mythos für dich entworfen hat. Lange drücken → „Widget bearbeiten“, um ein anderes zu wählen.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    }
}

@main
struct MythosWidgetBundle: WidgetBundle {
    var body: some Widget {
        MythosWidget()
    }
}
