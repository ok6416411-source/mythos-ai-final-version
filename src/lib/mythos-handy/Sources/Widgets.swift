// Widgets im Chat: „Erstelle mir ein Widget mit …“ → Mythos entwirft es (```mythos-widget), die App zeigt eine
// Vorschau in allen Größen, speichert es für den Home-Bildschirm und erklärt, wie man es hinzufügt.
import SwiftUI
import WidgetKit

extension WidgetSpec {
    static let language = "mythos-widget"

    /// `/widget <wunsch>` → Auftrag an die KI (genau ein mythos-widget-Block). Sonst nil.
    static func prompt(for text: String) -> String? {
        guard let r = text.range(of: "^/widgets?\\b\\s*", options: [.regularExpression, .caseInsensitive]) else { return nil }
        let wish = String(text[r.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
        let today = Date().formatted(.iso8601.year().month().day())
        let place = WeatherPrefs.place.trimmingCharacters(in: .whitespaces)
        return """
        Entwirf ein iPhone-Widget für den Home-Bildschirm. Wunsch: \(wish.isEmpty ? "ein schönes, nützliches Widget deiner Wahl" : wish)

        Antworte mit höchstens einem kurzen Satz und GENAU EINEM Codeblock ```mythos-widget mit JSON (kein anderer Code):
        {"name": "kurzer Name", "symbol": "SF-Symbol-Name", "theme": {"background": ["#hex", "#hex"], "text": "#hex", "accent": "#hex"},
         "items": [ … 2 bis 6 Elemente … ]}

        Elemente (type):
        - {"type":"title","text":"…"} – Überschrift (optional, sonst name)
        - {"type":"text","text":"…","style":"headline|body|caption"}
        - {"type":"value","value":"42","label":"…","color":"#hex"} – große Zahl
        - {"type":"countdown","date":"JJJJ-MM-TT oder JJJJ-MM-TTTHH:MM","label":"bis …"} – Tage bis zum Datum (heute ist \(today))
        - {"type":"progress","value":0.6,"label":"…"} oder {"type":"progress_date","start":"…","end":"…","label":"…"} (z. B. Jahresfortschritt)
        - {"type":"clock"} · {"type":"date"}
        - {"type":"weather","place":"\(place.isEmpty ? "Ort" : place)"} – Live-Wetter (Ort immer angeben)
        - {"type":"list","items":["…","…"]} · {"type":"checklist","items":["…","…"]} – zum Abhaken im Widget
        - {"type":"quote","text":"…","author":"…"}
        - {"type":"rotate","items":["…","…", …],"every":"hour|day","label":"…"} – wechselnde Tipps/Vokabeln/Fakten (mindestens 8 Einträge)
        - {"type":"symbol","symbol":"SF-Symbol","color":"#hex"}

        Regeln: Inhalte konkret und fertig (keine Platzhalter), zum Wunsch passende, gut lesbare Farben (Kontrast!),
        echte SF-Symbol-Namen (z. B. "book.fill", "dumbbell.fill", "graduationcap.fill", "calendar", "flame.fill").
        Das Widget soll in klein (2–3 Elemente) gut aussehen; das Wichtigste nach vorn.
        """
    }

    static func stripBlocks(_ text: String) -> String {
        text.replacingOccurrences(of: "```mythos-widget[\\s\\S]*?(```|$)", with: "", options: .regularExpression)
    }
}

/// Karte im Chat: Live-Vorschau (klein/mittel/groß), Hinzufügen, Anleitung.
struct WidgetCardView: View {
    let raw: String
    @State private var size: WidgetSize = .small
    @State private var saved = false
    @State private var guide = false
    @State private var weather: WidgetWeather?
    @State private var problem: String?

    var body: some View {
        if let spec = WidgetSpec.parse(raw) {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 8) {
                    Image(systemName: "rectangle.3.group.fill").foregroundStyle(Theme.accent)
                    Text("Widget · \(spec.name)").font(.subheadline.weight(.semibold))
                    Spacer()
                }
                Picker("Größe", selection: $size) {
                    Text("Klein").tag(WidgetSize.small)
                    Text("Mittel").tag(WidgetSize.medium)
                    Text("Groß").tag(WidgetSize.large)
                }
                .pickerStyle(.segmented)

                WidgetPreview(spec: spec, size: size, weather: weather)
                    .frame(maxWidth: .infinity)
                    .animation(.snappy, value: size)

                Button {
                    if SharedStore.save(spec) {
                        WidgetCenter.shared.reloadAllTimelines()
                        Haptics.success()
                        saved = true
                        guide = true
                    } else {
                        problem = "Widgets brauchen die App-Gruppe von Mythos. Installiere die App über AltStore (oder SideStore) neu, dann klappt das Speichern."
                    }
                } label: {
                    Label(saved ? "Gespeichert – so fügst du es hinzu" : "Zum Home-Bildschirm hinzufügen",
                          systemImage: saved ? "checkmark.circle.fill" : "plus.rectangle.on.rectangle")
                        .font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 11)
                        .background(Theme.accent, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .foregroundStyle(Theme.onAccent)
                }
                .buttonStyle(PressStyle())

                if let problem {
                    Label(problem, systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange)
                }
            }
            .padding(14)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Theme.border))
            .task(id: spec.id) {
                saved = SharedStore.contains(spec.id)
                if let item = spec.items.first(where: { $0.type == "weather" }) { weather = await WidgetWeather.load(for: item) }
            }
            .sheet(isPresented: $guide) { WidgetGuideSheet(name: spec.name) }
        } else {
            HStack(spacing: 10) {
                ProgressView().controlSize(.small)
                Text("Mythos entwirft dein Widget …").font(.subheadline).foregroundStyle(.secondary)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
    }
}

/// Widget in Originalgröße (iPhone-Maße), mit Verlauf und abgerundeten Ecken wie auf dem Home-Bildschirm.
struct WidgetPreview: View {
    let spec: WidgetSpec
    let size: WidgetSize
    var weather: WidgetWeather?

    private var dimensions: CGSize {
        switch size {
        case .small: return CGSize(width: 170, height: 170)
        // Etwas kleiner als auf dem Home-Bildschirm, damit es auch auf schmalen iPhones in die Chat-Spalte passt.
        case .medium: return CGSize(width: 310, height: 146)
        case .large, .rectangular: return CGSize(width: 310, height: 322)
        }
    }

    var body: some View {
        TimelineView(.everyMinute) { context in
            WidgetContentView(spec: spec, size: size, now: context.date, weather: weather, checks: SharedStore.checks(spec.id)) { _, done, _ in
                Image(systemName: done ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(spec.accent)
            }
            .padding(16)
            .frame(width: dimensions.width, height: dimensions.height)
            .background(spec.background)
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .shadow(color: .black.opacity(0.18), radius: 12, y: 6)
        }
    }
}

/// Schritt-für-Schritt-Anleitung zum Hinzufügen.
struct WidgetGuideSheet: View {
    let name: String
    @Environment(\.dismiss) private var dismiss

    private let steps: [(String, String)] = [
        ("hand.tap", "Halte auf dem Home-Bildschirm einen freien Platz gedrückt, bis die Apps wackeln."),
        ("plus.circle", "Tippe oben links auf „Bearbeiten“ und dann auf „Widget hinzufügen“."),
        ("magnifyingglass", "Suche nach „Mythos AI“ und tippe darauf."),
        ("rectangle.3.group", "Wische zur gewünschten Größe (klein, mittel, groß) und tippe auf „Widget hinzufügen“."),
        ("slider.horizontal.3", "Mehrere Mythos-Widgets? Halte das Widget gedrückt → „Widget bearbeiten“ → wähle das richtige aus."),
        ("lock", "Für den Sperrbildschirm: Sperrbildschirm gedrückt halten → „Anpassen“ → Widgets → „Mythos AI“."),
    ]

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("„\(name)“ ist gespeichert und steht jetzt in der Widget-Auswahl.", systemImage: "checkmark.seal.fill")
                        .foregroundStyle(Theme.accent)
                }
                Section("So fügst du es hinzu") {
                    ForEach(Array(steps.enumerated()), id: \.offset) { i, step in
                        HStack(alignment: .top, spacing: 12) {
                            ZStack {
                                Circle().fill(Theme.accent.opacity(0.15)).frame(width: 30, height: 30)
                                Text("\(i + 1)").font(.subheadline.weight(.bold)).foregroundStyle(Theme.accent)
                            }
                            VStack(alignment: .leading, spacing: 4) {
                                Image(systemName: step.0).foregroundStyle(.secondary)
                                Text(step.1).font(.subheadline)
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
                Section {
                    Text("Checklisten hakst du direkt im Widget ab. Wetter, Countdowns und Uhrzeit aktualisieren sich von selbst. Ändern: einfach im Chat sagen, was anders sein soll.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Widget hinzufügen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

/// Einstellungen → Meine Widgets.
struct WidgetsListView: View {
    @State private var specs: [WidgetSpec] = []
    @State private var guide = false

    var body: some View {
        List {
            if !SharedStore.available {
                Section {
                    Label("Widgets brauchen die App-Gruppe von Mythos. Installiere die App über AltStore oder SideStore neu.", systemImage: "exclamationmark.triangle")
                        .font(.footnote).foregroundStyle(.orange)
                }
            } else if specs.isEmpty {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Noch keine Widgets").font(.headline)
                        Text("Sag im Chat zum Beispiel „Erstelle mir ein Widget mit einem Countdown bis zu den Sommerferien“ oder „Mach ein Widget mit Wetter in Chemnitz und meinen Aufgaben“.")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)
                }
            }
            ForEach(specs) { spec in
                Section {
                    WidgetPreview(spec: spec, size: .medium)
                        .frame(maxWidth: .infinity)
                        .listRowBackground(Color.clear)
                } header: {
                    Text(spec.name)
                } footer: {
                    Button(role: .destructive) {
                        SharedStore.delete(spec.id)
                        WidgetCenter.shared.reloadAllTimelines()
                        specs = SharedStore.all()
                    } label: { Label("Löschen", systemImage: "trash").font(.footnote) }
                }
            }
        }
        .navigationTitle("Meine Widgets")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { guide = true } label: { Image(systemName: "questionmark.circle") }
                    .accessibilityLabel("Anleitung")
            }
        }
        .sheet(isPresented: $guide) { WidgetGuideSheet(name: specs.first?.name ?? "Dein Widget") }
        .onAppear { specs = SharedStore.all() }
    }
}
