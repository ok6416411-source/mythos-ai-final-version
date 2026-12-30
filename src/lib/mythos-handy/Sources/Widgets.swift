// Widgets im Chat: „Erstelle mir ein Widget mit …“ → Mythos entwirft es (```mythos-widget), die App zeigt eine
// Vorschau in allen Größen, speichert es für den Home-Bildschirm und erklärt, wie man es hinzufügt.
import SwiftUI
import WidgetKit

extension WidgetSpec {
    static let language = "mythos-widget"

    /// Erwähnt eine Nachricht Widgets (und meint keinen Programmcode), bekommt Mythos das Widget-Format dazu.
    /// `/widget <wunsch>` erzwingt genau ein Widget; sonst entscheidet Mythos (Frage → kurz erklären, Wunsch/Änderung → Widget).
    static func prompt(for text: String, afterWidget: Bool = false) -> String? {
        if let r = text.range(of: "^/widgets?\\b\\s*", options: [.regularExpression, .caseInsensitive]) {
            let wish = String(text[r.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
            return """
            Entwirf ein iPhone-Widget für den Home-Bildschirm. Wunsch: \(wish.isEmpty ? "ein schönes, nützliches Widget deiner Wahl" : wish)

            Antworte mit höchstens einem kurzen Satz und GENAU EINEM Codeblock ```mythos-widget (kein HTML, kein anderer Code).
            \(guide)
            """
        }
        guard text.range(of: "widget", options: .caseInsensitive) != nil || (afterWidget && text.count < 400 && !text.hasPrefix("/")),
              !mentionsCode(text) else { return nil }
        return """
        \(text)

        ---
        (Hinweis der Mythos-App, nicht vom Nutzer: Mit „Widget“ ist ein echtes iPhone-Home-Bildschirm-Widget gemeint. Du baust es NUR als         Codeblock ```mythos-widget – die App zeigt daraus eine Live-Vorschau mit „Zum Home-Bildschirm hinzufügen“. Niemals HTML-Dateien,         mythos-ui oder Code für Widgets. Will der Nutzer ein Widget oder eine Änderung („bearbeite“, „mach es …“), antworte mit einem Satz und         dem KOMPLETTEN neuen Block; bei Änderungen übernimm das letzte Widget aus dem Verlauf mit gleichem "name" (dann ersetzt es das alte).         Hat er sich zwischen Ideen entschieden, baue das gewählte Widget sofort. Fragt er nur allgemein, erkläre in 2–3 Sätzen, was geht,         und schlage 3 konkrete Widgets als Auswahl vor – ohne Rückfragen zu Datenquellen oder APIs.)
        \(guide)
        """
    }

    private static func mentionsCode(_ text: String) -> Bool {
        text.range(of: "flutter|react|swiftui|kotlin|jetpack|android|html|css|javascript|wordpress|elementor|tkinter|\\bqt\\b|komponente|component|\\bcode\\b|programmier",
                   options: [.regularExpression, .caseInsensitive]) != nil
    }

    private static var guide: String {
        let today = Date().formatted(.iso8601.year().month().day())
        let place = WeatherPrefs.place.trimmingCharacters(in: .whitespaces)
        return """
        \(WidgetProgram.guide)

        FORMAT FÜR WEG A (JSON im Block):
        {"name": "kurzer Name", "symbol": "SF-Symbol-Name", "theme": {"background": ["#hex", "#hex"], "text": "#hex", "accent": "#hex"},
         "state": {"wasser": 0, "zuletzt": ""}, "items": [ … 1 bis 6 Elemente … ]}
        "state" (optional) = Werte, die Knöpfe ändern. In jedem Text zeigt {name} den Wert, {name|time} eine gespeicherte Zeit als Uhrzeit, {name|ago} als „vor 2 Std.“, {name|date} als Datum.
        Elemente (type):
        - {"type":"buttons","label":"…","buttons":[{"label":"+1","symbol":"plus","action":"add","key":"wasser","amount":1,"max":10}, …]} – bis zu 4 Knöpfe. action: add/subtract (amount, min, max), set (value), toggle, cycle (values), random (values oder min/max – Würfel, Zufallswahl), now (aktuelle Zeit speichern), reset (key oder alles). "stamp":"zuletzt" speichert bei jedem Knopf zusätzlich die Uhrzeit („Gefüttert“ zählt hoch und merkt sich wann)
        - {"type":"tictactoe"} – Tic-Tac-Toe gegen Mythos · {"type":"timer","label":"…"} – Stoppuhr mit Start/Pause
        - {"type":"image","url":"https://… (direkter Bild-Link, z. B. upload.wikimedia.org)","label":"…"} – oder Galerie {"type":"image","items":["https://…","https://…"],"every":"hour|day|minute"}
        Variablen überall: {key} geht auch in Bild-Links, SF-Symbolen und Farben. Beispiel Stimmungs-Widget: "state":{"stimmung":"😀","bild":"https://…/sonne.jpg"}, Knopf {"action":"cycle","key":"bild","values":["https://…/a.jpg","https://…/b.jpg"],"key2":"name","values2":["Sonne","Wolke"]} (key2/values2 wechselt einen zweiten Wert mit) und {"type":"image","url":"{bild}","label":"{name}"}; Symbol {"type":"symbol","symbol":"{icon}"} mit cycle über ["sun.max.fill","cloud.fill"]. Nur echte, direkt ladbare Bild-Links (Wikimedia upload.wikimedia.org/…/330px-… klappt zuverlässig), keine erfundenen URLs.
        - {"type":"chart","values":[3,5,2],"labels":["Mo","Di","Mi"],"label":"…"} – Balkendiagramm
        - {"type":"ask","label":"Frag Mythos","prompt":"…"} – öffnet die App mit dieser Frage (mittel/groß)
        - {"type":"title","text":"…"} – Überschrift (optional, sonst name)
        - {"type":"text","text":"…","style":"headline|body|caption"}
        - {"type":"value","value":"42","label":"…","color":"#hex"} – große Zahl
        - {"type":"counter","value":0,"label":"…"} – Zähler mit −/+ Knöpfen IM Widget (z. B. „Heute gefüttert“, Gläser Wasser, Liegestütze)
        - {"type":"checklist","items":["…","…"]} – im Widget abhakbar · {"type":"list","items":["…"]}
        - {"type":"game"} – spielbares 2048 mit Pfeil-Knöpfen (am besten als einziges Element; mittel/groß zum Spielen)
        - {"type":"countdown","date":"JJJJ-MM-TT oder JJJJ-MM-TTTHH:MM","label":"bis …"} – Tage bis zum Datum (heute ist \(today))
        - {"type":"progress","value":0.6,"label":"…"} oder {"type":"progress_date","start":"…","end":"…","label":"…"} (z. B. Jahresfortschritt)
        - {"type":"clock"} · {"type":"date"}
        - {"type":"weather","place":"\(place.isEmpty ? "Ort" : place)"} – Live-Wetter (Ort immer angeben)
        - {"type":"quote","text":"…","author":"…"}
        - {"type":"rotate","items":["…", …],"every":"hour|day","label":"…"} – wechselnde Tipps/Vokabeln/Fakten (mindestens 8 Einträge)
        - {"type":"symbol","symbol":"SF-Symbol","color":"#hex"}
        Kombiniere die Elemente frei – fast jeder Wunsch lässt sich so bauen (Tracker = state + buttons + value mit {key}, Gewohnheiten = toggle/now, Entscheidungshilfe = random, Lernkarten = rotate, Spiele = game/tictactoe/random). Nicht möglich sind nur Texteingabe, Wischgesten und Live-Daten fremder Server (außer Wetter und Bildern) – dann baue die beste Annäherung und sag in einem Satz, was anders ist.
        Regeln: Inhalte konkret und fertig (keine Platzhalter), passende, gut lesbare Farben (Kontrast!), echte SF-Symbol-Namen         (z. B. "book.fill", "dumbbell.fill", "gamecontroller.fill", "pawprint.fill", "calendar", "flame.fill"). Das Wichtigste nach vorn –         klein zeigt nur die ersten 2 Elemente, mittel teilt in zwei Spalten (ca. 4), groß ca. 6; was nicht passt, wird weggelassen. Ein Diagramm oder Spiel lieber mit wenig anderem kombinieren.
        """
    }

    /// Fehler im Widget einer Antwort (leer = in Ordnung oder kein Widget).
    static func problems(in answer: String) -> [String] {
        guard let start = answer.range(of: "```" + language) else { return [] }
        let rest = answer[start.upperBound...]
        let raw = String(rest[..<(rest.range(of: "\n```")?.lowerBound ?? rest.endIndex)])
        guard let spec = parse(raw) else { return ["Der Block ist nicht lesbar: Oben muss gültiges JSON stehen, darunter (nur bei Weg B) nach einer Zeile --- das Programm."] }
        return spec.program.map(WidgetProgram.check) ?? []
    }

    static func stripBlocks(_ text: String) -> String {
        text.replacingOccurrences(of: "```mythos-widget[\\s\\S]*?(```|$)", with: "", options: .regularExpression)
    }
}

/// Karte im Chat: Live-Vorschau (klein/mittel/groß), Hinzufügen, Anleitung.
struct WidgetCardView: View {
    let raw: String
    /// Wird noch geschrieben oder getestet: erst danach zeigen, sonst liefe ein halbes Programm.
    var live = false
    @State private var size: WidgetSize = .small
    @State private var saved = false
    @State private var guide = false
    @State private var weather: WidgetWeather?
    @State private var problem: String?

    var body: some View {
        if !live, let spec = WidgetSpec.parse(raw) {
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
                        problem = "Das Widget ließ sich nicht speichern. Tippe noch einmal."
                    }
                } label: {
                    Label(saved ? "Gespeichert – so fügst du es hinzu" : "Zum Home-Bildschirm hinzufügen",
                          systemImage: saved ? "checkmark.circle.fill" : "plus.rectangle.on.rectangle")
                        .font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 11)
                        .background(Theme.accent, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .foregroundStyle(Theme.onAccent)
                }
                .buttonStyle(PressStyle())

                if let problem {
                    Label(problem, systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange)
                }
            }
            .padding(14)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Theme.border, lineWidth: 0.5))
            .task(id: spec.id) {
                saved = SharedStore.contains(spec.id)
                SharedStore.pending[spec.id] = spec
                // Spiele brauchen Platz für Feld und Pfeile.
                if spec.program != nil || spec.items.contains(where: { $0.type == "game" || $0.type == "2048" }) { size = .large }
                if let item = spec.items.first(where: { $0.type == "weather" }) { weather = await WidgetWeather.load(for: item) }
            }
            .sheet(isPresented: $guide) { WidgetGuideSheet(name: spec.name, spec: spec) }
        } else {
            HStack(spacing: 10) {
                Image(systemName: "rectangle.3.group").foregroundStyle(.secondary)
                Text(live ? "Dein Widget entsteht gerade" : "Dieses Widget kam unvollständig an. Schreib „noch einmal“, dann baue ich es neu.")
                    .font(.subheadline).foregroundStyle(.secondary)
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
    /// Nach einer Aktion neu zeichnen (die Daten liegen im gemeinsamen Speicher).
    @State private var tick = 0

    private var dimensions: CGSize {
        switch size {
        // Echte Home-Bildschirm-Maße (iPhone 15/16/17), damit die Vorschau genau so aufteilt wie das Widget.
        case .small: return CGSize(width: 170, height: 170)
        case .medium: return CGSize(width: 338, height: 158)
        case .large, .rectangular: return CGSize(width: 338, height: 354)
        }
    }

    /// Mittel/groß verkleinert anzeigen, damit sie in die Chat-Spalte passen.
    private var scale: CGFloat { size == .small ? 1 : 0.9 }

    var body: some View {
        TimelineView(.everyMinute) { context in
            WidgetContentView(spec: spec, size: size, now: context.date, weather: weather) { action, label in
                // In der App direkt bedienbar (2048, Zähler, Checkliste) – das Widget zieht nach.
                Button {
                    SharedStore.apply(spec.id, action)
                    WidgetCenter.shared.reloadAllTimelines()
                    Haptics.tap()
                    tick += 1
                } label: { label }
                .buttonStyle(.plain)
            }
            .id(tick)
            .padding(16)
            .frame(width: dimensions.width, height: dimensions.height)
            .background(spec.background)
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .shadow(color: .black.opacity(0.18), radius: 12, y: 6)
            .scaleEffect(scale)
            .frame(width: dimensions.width * scale, height: dimensions.height * scale)
        }
    }
}

/// Kopiert ein Widget als Code – für Installer, die den gemeinsamen Speicher von App und Widget weglassen.
struct WidgetCodeButton: View {
    let spec: WidgetSpec
    @State private var copied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = SharedStore.code(for: spec)
            Haptics.success()
            copied = true
        } label: {
            Label(copied ? "Code kopiert" : "Code kopieren", systemImage: copied ? "checkmark" : "doc.on.doc")
        }
    }
}

/// Schritt-für-Schritt-Anleitung zum Hinzufügen.
struct WidgetGuideSheet: View {
    let name: String
    var spec: WidgetSpec?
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
            MatteList {
                Section {
                    Label(SharedStore.available ? "„\(name)“ ist gespeichert und steht jetzt in der Widget-Auswahl." : "„\(name)“ ist gespeichert. Dein Installer trennt App und Widget, deshalb braucht das Widget einmal den Code.",
                          systemImage: "checkmark.seal.fill")
                        .foregroundStyle(Theme.accent)
                    if !SharedStore.available, let spec {
                        WidgetCodeButton(spec: spec)
                        Text("Füge das Mythos-Widget wie unten beschrieben hinzu. Halte es danach gedrückt → „Widget bearbeiten“ → Code einfügen.")
                            .font(.subheadline)
                    }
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
            .matteList()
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
        MatteList {
            if !SharedStore.available, !specs.isEmpty {
                Section {
                    Text("Dein Installer trennt App und Widget. So klappt es trotzdem: Code kopieren, Mythos-Widget gedrückt halten → „Widget bearbeiten“ → Code einfügen. Steht „Mythos AI“ gar nicht in der Widget-Liste, hat der Installer die Erweiterung entfernt. Schalte dort das Entfernen von „App-Erweiterungen“ oder „PlugIns“ aus.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            if specs.isEmpty {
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
                    HStack(spacing: 18) {
                    if !SharedStore.available { WidgetCodeButton(spec: spec).font(.footnote) }
                    Button(role: .destructive) {
                        SharedStore.delete(spec.id)
                        WidgetCenter.shared.reloadAllTimelines()
                        specs = SharedStore.all()
                    } label: { Label("Löschen", systemImage: "trash").font(.footnote) }
                    }
                }
            }
        }
        .matteList()
        .navigationTitle("Meine Widgets")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { guide = true } label: { Image(systemName: "questionmark.circle") }
                    .accessibilityLabel("Anleitung")
            }
        }
        .sheet(isPresented: $guide) { WidgetGuideSheet(name: specs.first?.name ?? "Dein Widget", spec: specs.first) }
        .onAppear { specs = SharedStore.all() }
    }
}
