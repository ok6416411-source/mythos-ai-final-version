import SwiftUI

/// Ein Blatt des Mythos-Logos (gleiche Form wie in Mythos Code und auf der Website, siehe mythos-code-shared/steps.js).
/// Punkte liegen im Einheitskreis: Startpunkt, danach je drei Punkte pro Bézier-Bogen.
struct LogoPetal: Shape {
    /// 0–11 im Uhrzeigersinn; jedes dritte Blatt ist eines der vier hinteren.
    let index: Int
    var isBack: Bool { index % 3 == 0 }

    private static let back: [(CGFloat, CGFloat)] = [
        (0.000, -1.002), (-0.030, -0.893), (-0.085, -0.818), (-0.119, -0.769), (-0.159, -0.714),
        (-0.179, -0.669), (-0.167, -0.629), (-0.144, -0.604), (-0.030, -0.560), (-0.025, -0.425),
        (-0.020, -0.301), (-0.010, -0.201), (0.000, -0.087), (0.010, -0.201), (0.020, -0.301),
        (0.025, -0.425), (0.030, -0.560), (0.144, -0.604), (0.167, -0.629), (0.179, -0.669),
        (0.159, -0.714), (0.119, -0.769), (0.085, -0.818), (0.030, -0.893), (-0.000, -1.002),
    ]
    private static let front: [(CGFloat, CGFloat)] = [
        (-0.343, -0.694), (-0.284, -0.669), (-0.224, -0.629), (-0.159, -0.590), (-0.095, -0.550),
        (-0.057, -0.490), (-0.055, -0.415), (-0.050, -0.301), (-0.035, -0.167), (-0.005, -0.037),
        (-0.100, -0.142), (-0.199, -0.241), (-0.294, -0.336), (-0.348, -0.391), (-0.378, -0.450),
        (-0.378, -0.525), (-0.378, -0.590), (-0.363, -0.639), (-0.343, -0.694),
    ]

    func path(in rect: CGRect) -> Path {
        let r = min(rect.width, rect.height) / 2
        // Vorderes Blatt links neben einer Achse; das rechte ist sein Spiegelbild.
        let mirrored = index % 3 == 1
        let quarter = CGFloat(index % 3 == 2 ? index / 3 + 1 : index / 3) * .pi / 2
        let source: [(CGFloat, CGFloat)] = isBack ? Self.back : Self.front
        let points: [CGPoint] = source.map { point in
            let x = mirrored ? -point.0 : point.0
            let y = point.1
            return CGPoint(x: rect.midX + (x * cos(quarter) - y * sin(quarter)) * r,
                           y: rect.midY + (x * sin(quarter) + y * cos(quarter)) * r)
        }
        var path = Path()
        path.move(to: points[0])
        for i in stride(from: 1, to: points.count - 2, by: 3) {
            path.addCurve(to: points[i + 2], control1: points[i], control2: points[i + 1])
        }
        path.closeSubpath()
        return path
    }
}

/// Mythos-Logo einfarbig in der Akzentfarbe. Solange gearbeitet wird, leuchten die Blätter nacheinander auf,
/// das Logo atmet leicht; danach steht es ruhig.
struct MythosMark: View {
    let active: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !active || reduceMotion)) { ctx in
            let moving = active && !reduceMotion
            let now = moving ? ctx.date.timeIntervalSinceReferenceDate : 0
            let breath: Double = 0.5 - 0.5 * cos(now / 2.4 * 2 * Double.pi)
            ZStack {
                ZStack {
                    ForEach(0..<12, id: \.self) { i in
                        LogoPetal(index: i)
                            .fill(Theme.accent)
                            .opacity((i % 3 == 0 ? 0.6 : 1) * (moving ? Self.wave(now, i) : 1))
                    }
                }
                .frame(width: 26, height: 26)
                .scaleEffect(moving ? 0.94 + 0.11 * breath : 1)
            }
        }
        .frame(width: 28, height: 28)
        .accessibilityHidden(true)
    }

    /// Helligkeit eines Blatts: leuchtet auf und klingt ab, das nächste folgt 0,15 s später.
    private static func wave(_ now: Double, _ index: Int) -> Double {
        let turn = now / 1.8 - Double(index) / 12
        let phase = turn - floor(turn)
        if phase < 0.7 { return 1 - 0.72 * phase / 0.7 }
        if phase < 0.92 { return 0.28 }
        return 0.28 + 0.72 * (phase - 0.92) / 0.08
    }
}

/// Arbeitsschritt als Symbol, verständlicher Satz und Detail – gleiche Regeln wie in Mythos Code.
struct StepInfo {
    let symbol: String
    let color: Color
    let title: String
    let detail: String

    private static let rules: [(String, String, Color, String)] = [ // Muster, Symbol, Farbe, Satz
        ("^run\\s+([\\s\\S]+)$", "terminal", .green, "Befehl ausgeführt"),
        ("^PC öffnet\\s*(.*)$", "play", .green, "Programm geöffnet"),
        ("^PC klickt\\s*(.*)$", "cursorarrow", .orange, "Geklickt"),
        ("^PC schreibt\\s*(.*)$", "pencil", .orange, "Eingegeben"),
        ("^PC\\s*(.*)$", "cursorarrow", .orange, "Am PC gearbeitet"),
        ("^startet im Hintergrund:\\s*([\\s\\S]*)$", "play", .green, "Im Hintergrund gestartet"),
        ("^Webserver für\\s*(.*)$", "globe", .teal, "Webserver gestartet"),
        ("^prüft Seite\\s*(.*)$", "eye", .purple, "Seite angesehen"),
        ("^prüft Projekt\\s*(.*)$", "checkmark.seal", .purple, "Projekt geprüft"),
        ("^Tests:\\s*(.*)$", "checkmark.seal", .purple, "Tests ausgeführt"),
        ("^Logs\\s*(.*)$", "doc.text", .blue, "Protokoll gelesen"),
        ("^stoppt\\s*(.*)$", "stop", .red, "Gestoppt"),
        ("^Dateien finden:\\s*(.*)$", "folder", .blue, "Dateien gesucht"),
        ("^liest \\d+ Dateien:\\s*(.*)$", "doc.text", .blue, "Dateien gelesen"),
        ("^read\\s+(.*)$", "doc.text", .blue, "Gelesen"),
        ("^ls\\s*(.*)$", "folder", .blue, "Ordner angesehen"),
        ("^search\\s+([\\s\\S]*)$", "magnifyingglass", .blue, "Im Code gesucht"),
        ("^edit\\s+(.*)$", "pencil", .orange, "Geändert"),
        ("^write\\s+(.*)$", "pencil", .orange, "Geschrieben"),
        ("^websearch\\s+(.*)$", "globe", .teal, "Im Internet gesucht"),
        ("^fetch\\s+(.*)$", "link", .teal, "Webseite gelesen"),
        ("^browser\\s*(.*)$", "globe", .teal, "Im Browser gearbeitet"),
        ("^publish\\s*(.*)$", "paperplane", .teal, "Veröffentlicht"),
        ("^github clone\\s*(.*)$", "arrow.down.circle", .teal, "Repo geklont"),
        ("^github push\\s*(.*)$", "arrow.up.circle", .teal, "Auf GitHub hochgeladen"),
        ("^github pr\\s*(.*)$", "arrow.triangle.pull", .teal, "Pull Request geöffnet"),
        ("^github \\w+\\s*(.*)$", "magnifyingglass", .teal, "Auf GitHub nachgesehen"),
        ("^team\\s*(.*)$", "person.2", .secondary, "Helfer gestartet"),
        ("^Aufgabenliste\\s*(.*)$", "checklist", .secondary, "Aufgabenliste aktualisiert"),
        ("^Mythos Cloud verbinden:\\s*(.*)$", "cloud", .teal, "Mythos Cloud verbunden"),
        ("^Skill\\s+(.+)$", "book.closed", .purple, "Skill gelesen"),
    ]
    /// Freie Texte vom Server: der Text bleibt, nur das Symbol wird passend gewählt.
    private static let guesses: [(String, String, Color)] = [
        ("wetter|regen|temperatur", "sun.max", .orange), ("video|film|animation", "film", .pink),
        ("bild|foto|grafik|image", "photo", .pink), ("musik|song|audio|stimme", "music.note", .pink),
        ("agent|helfer|team", "person.2", .secondary), ("prüf|test|kontroll", "checkmark.seal", .purple),
        ("internet|web|aktuell|news", "globe", .teal), ("such|find", "magnifyingglass", .blue),
        ("lies|lese|datei|dokument|zusammen", "doc.text", .blue), ("schreib|ändert|bearbeit", "pencil", .orange),
        ("befehl|terminal|code", "terminal", .green), ("plan|aufgabe|schritt|anforderung", "checklist", .secondary),
        ("cloud|server", "cloud", .teal),
    ]

    static func describe(_ raw: String) -> StepInfo {
        let text = raw.replacingOccurrences(of: "^[^\\p{L}\\p{N}/]+", with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        for (pattern, symbol, color, title) in rules {
            if let hit = groups(pattern, text) { return StepInfo(symbol: symbol, color: color, title: title, detail: hit[0]) }
        }
        if let hit = groups("^([^/\\n]{1,40}) / ([\\w.-]+)$", text) {
            return StepInfo(symbol: "powerplug", color: .secondary, title: ToolText.phrase(hit[0] + "__" + hit[1], state: .done),
                            detail: hit[1].replacingOccurrences(of: "_", with: " "))
        }
        for (pattern, symbol, color) in guesses where text.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil {
            return StepInfo(symbol: symbol, color: color, title: text, detail: "")
        }
        return StepInfo(symbol: "wrench.and.screwdriver", color: .secondary, title: text, detail: "")
    }

    private static func groups(_ pattern: String, _ text: String) -> [String]? {
        guard let re = try? NSRegularExpression(pattern: pattern),
              let m = re.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { return nil }
        return (1..<m.numberOfRanges).map { i in
            Range(m.range(at: i), in: text).map { String(text[$0]).trimmingCharacters(in: .whitespacesAndNewlines) } ?? ""
        }
    }
}

/// Schritte untereinander mit Symbol-Kachel; gleiche Schritte direkt hintereinander werden zu „3×“.
struct StepList: View {
    let steps: [String]
    /// Der letzte Schritt läuft gerade.
    var live = false

    private var grouped: [(text: String, count: Int)] {
        steps.reduce(into: [(text: String, count: Int)]()) { out, step in
            if let last = out.last, last.text == step { out[out.count - 1].count += 1 } else { out.append((text: step, count: 1)) }
        }
    }

    var body: some View {
        let items = grouped
        VStack(alignment: .leading, spacing: 9) {
            ForEach(Array(items.enumerated()), id: \.offset) { index, item in
                row(StepInfo.describe(item.text), count: item.count, current: live && index == items.count - 1)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }

    private func row(_ info: StepInfo, count: Int, current: Bool) -> some View {
        HStack(alignment: .center, spacing: 10) {
            Image(systemName: info.symbol)
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(info.color)
                .frame(width: 26, height: 26)
                .background(info.color.opacity(0.14), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(info.color.opacity(0.25)))
                .symbolEffect(.pulse, options: .repeating, isActive: current)
            VStack(alignment: .leading, spacing: 1) {
                Text(info.title)
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(current ? .primary : .secondary)
                    .fixedSize(horizontal: false, vertical: true)
                if !info.detail.isEmpty {
                    Text(info.detail)
                        .font(.caption2.monospaced())
                        .foregroundStyle(.tertiary)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            }
            if count > 1 {
                Text("\(count)×").font(.caption2.weight(.semibold).monospacedDigit()).foregroundStyle(.secondary)
                    .padding(.horizontal, 6).padding(.vertical, 2)
                    .background(Theme.selected, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            }
        }
    }
}
