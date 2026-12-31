// Datentypen der App: Chats, Nachrichten und die Wetterdaten, die der Server mitschickt.
import Foundation

struct Conversation: Codable, Identifiable, Equatable {
    let id: String
    var title: String?
    var updated_at: String?
    /// „code“: Sitzung in einem Repo – bekommt in den Listen das Code-Zeichen (auch auf der Website).
    var mode: String?

    var displayTitle: String {
        let t = (title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? "Neuer Chat" : t
    }

    var updatedDate: Date? { updated_at.flatMap(ISODate.parse) }
}

/// Ein Anhang einer Nachricht (gleiches Format wie die Website: metadata.attachments).
struct ChatAttachment: Codable, Equatable, Hashable, Identifiable {
    var url: String
    var name: String
    var mime: String
    /// Standbilder eines Videos als ein Bild: hilft, wenn der Server das Video selbst nicht ansehen kann.
    var stills: String?
    var id: String { url }
    var isImage: Bool { mime.hasPrefix("image/") }
    var isVideo: Bool { mime.hasPrefix("video/") }
}

struct MessageMeta: Decodable {
    var weather: WeatherData?
    var steps: [String]?
    var imageURL: String?
    var attachments: [ChatAttachment]?
    var tool: String?
    var thought: Double?
    var args: String?
    var seconds: Double?
    var song: Song?
    var bank: BankStepInfo?
    var projekt: BankProject?

    private struct Image: Decodable { let url: String? }
    private enum Keys: String, CodingKey { case weather, steps, image, attachments, tool, thought, args, seconds, song, bank, projekt }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        weather = try? c.decode(WeatherData.self, forKey: .weather)
        steps = try? c.decode([String].self, forKey: .steps)
        imageURL = (try? c.decode(Image.self, forKey: .image))?.url
        attachments = try? c.decode([ChatAttachment].self, forKey: .attachments)
        tool = try? c.decode(String.self, forKey: .tool)
        thought = try? c.decode(Double.self, forKey: .thought)
        args = try? c.decode(String.self, forKey: .args)
        seconds = try? c.decode(Double.self, forKey: .seconds)
        song = try? c.decode(Song.self, forKey: .song)
        bank = try? c.decode(BankStepInfo.self, forKey: .bank)
        projekt = try? c.decode(BankProject.self, forKey: .projekt)
    }
}

struct MessageRow: Decodable {
    let id: String
    let role: String
    let content: String?
    let metadata: MessageMeta?
    var created_at: String?

    /// Zeitpunkt der Zeile (Supabase liefert z. B. 2026-12-11T15:55:01.123456+00:00).
    var createdDate: Date? {
        guard let s = created_at else { return nil }
        let plain = s.replacingOccurrences(of: "\\.\\d+", with: "", options: .regularExpression)
        return ISO8601DateFormatter().date(from: plain)
    }
}

struct ChatMessage: Identifiable, Equatable {
    enum Role: String { case user, assistant, tool }

    /// Automatisch angestoßener Arbeitsschritt („Weiter: …“) – wird schlicht als Zwischenzeile gezeigt, nicht als Sprechblase.
    var isAutoStep: Bool {
        role == .user && (content.hasPrefix("Weiter: ") || content.hasPrefix("Weiter mit Schritt "))
    }

    /// Was in diesem Schritt dran ist – ohne die Anweisungen, die nur für Mythos sind.
    var stepTitle: String {
        if content.hasPrefix("Weiter: ") { return String(content.dropFirst(8)) }
        let lines = content.components(separatedBy: "\n")
        let next = lines.first { $0.hasPrefix("Jetzt dran: ") }.map { String($0.dropFirst(12)) }
        guard let next, !next.hasPrefix("Prüf, was zum Ziel") else { return lines.first ?? content }
        return next
    }

    let id: String
    let role: Role
    var content: String
    var weather: WeatherData?
    var steps: [String] = []
    var imageURL: String?
    /// Auf dem Gerät komponierter Song; songFresh = gerade erst gewünscht, startet von selbst.
    var song: Song?
    var songFresh = false
    /// Werkbank: Dateien eines Bauschritts, und am Ende das ganze Projekt.
    var bank: BankStepInfo?
    var projekt: BankProject?
    var attachments: [ChatAttachment] = []
    /// Bei Werkzeug-Ergebnissen (Connectoren): Name des Werkzeugs.
    var toolName: String?
    /// ID der gespeicherten Zeile (zum Löschen beim Neu-Erzeugen).
    var serverId: String?
    /// Kurzer Arbeitsstatus während der Antwort, z. B. „Sucht im Web …“
    var status: String?
    /// Beginn der Antwort und wie lange Mythos nachgedacht hat, bevor das erste Wort kam (Sekunden).
    var startedAt: Date?
    var thought: Double?
    /// Werkzeug: was genau gemacht wird (z. B. „„Projektplan““) und wie lange es gedauert hat.
    var toolDetail: String?
    var toolSeconds: Double?
    /// Eingabe des Werkzeugs als JSON (für die Detailansicht).
    var toolArgs: String?
    var streaming = false
    var failed = false
    /// Nachbesserung, die noch im Hintergrund entsteht: Sie ersetzt danach die gezeigte Fassung.
    var hidden = false
    /// Zwischennachricht und ihre schnelle Antwort, während Mythos an etwas anderem arbeitet.
    var side = false

    init(id: String = UUID().uuidString, role: Role, content: String, weather: WeatherData? = nil,
         steps: [String] = [], imageURL: String? = nil, attachments: [ChatAttachment] = [], toolName: String? = nil) {
        self.id = id
        self.role = role
        self.content = content
        self.weather = weather
        self.steps = steps
        self.imageURL = imageURL
        self.attachments = attachments
        self.toolName = toolName
    }
}

// MARK: Wetter (gleiches Format wie supabase/functions/_shared/weather.ts)

struct WeatherData: Codable, Equatable {
    struct Current: Codable, Equatable {
        var temp: Double
        var feels: Double?
        var humidity: Double?
        var wind: Double?
        var gusts: Double?
        var precip: Double?
        var code: Double
        var label: String?
        var isDay: Bool?
    }

    struct Hour: Codable, Equatable {
        var time: String
        var temp: Double
        var code: Double
        var rainChance: Double?
        var isDay: Bool?
    }

    struct Day: Codable, Equatable {
        var date: String
        var code: Double
        var label: String?
        var max: Double
        var min: Double
        var rainChance: Double?
        var rainMm: Double?
        var windMax: Double?
        var uv: Double?
        var sunrise: String?
        var sunset: String?
    }

    var place: String
    var region: String?
    var country: String?
    var localTime: String?
    var current: Current
    var hours: [Hour]
    var days: [Day]
    var focusDay: Int?

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        place = try c.decode(String.self, forKey: .place)
        region = try? c.decode(String.self, forKey: .region)
        country = try? c.decode(String.self, forKey: .country)
        localTime = try? c.decode(String.self, forKey: .localTime)
        current = try c.decode(Current.self, forKey: .current)
        hours = (try? c.decode([Hour].self, forKey: .hours)) ?? []
        days = (try? c.decode([Day].self, forKey: .days)) ?? []
        focusDay = try? c.decode(Int.self, forKey: .focusDay)
    }
}

enum ISODate {
    private static let withFraction: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
    private static let plain = ISO8601DateFormatter()

    /// Verträgt auch Postgres-Zeiten mit Mikrosekunden („.123456+00:00“) und ohne Zeitzone.
    static func parse(_ raw: String) -> Date? {
        var s = raw.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: " ", with: "T")
        if let r = s.range(of: "\\.(\\d+)", options: .regularExpression) {
            let digits = s[r].dropFirst()
            s.replaceSubrange(r, with: "." + String((digits + "000").prefix(3)))
        }
        if s.range(of: "(Z|[+-]\\d{2}:?\\d{2})$", options: .regularExpression) == nil { s += "Z" }
        return withFraction.date(from: s) ?? plain.date(from: s)
    }

    /// „gerade eben“, „vor 5 Min.“, „gestern“ … auf Deutsch; Zeiten in der Zukunft (falsche Uhr am anderen Gerät) gelten als jetzt.
    static func relative(_ date: Date) -> String {
        let seconds = Date().timeIntervalSince(date)
        if seconds < 60 { return "gerade eben" }
        if seconds < 3600 { return "vor \(Int(seconds / 60)) Min." }
        let cal = Calendar.current
        if cal.isDateInToday(date) { return "heute, " + date.formatted(.dateTime.hour().minute().locale(de)) }
        if cal.isDateInYesterday(date) { return "gestern" }
        if seconds < 7 * 86400 { return date.formatted(.dateTime.weekday(.wide).locale(de)) }
        return date.formatted(.dateTime.day().month(.abbreviated).locale(de))
    }

    static let de = Locale(identifier: "de_DE")

    static func now() -> String { withFraction.string(from: Date()) }
}

/// Wie src/lib/chatTitle.ts fallbackTitle: erste Nachricht ohne Befehl und Füllwörter, auf ganze Wörter gekürzt.
func fallbackTitle(_ text: String) -> String {
    var t = text.replacingOccurrences(of: "^/\\w+\\s*", with: "", options: .regularExpression)
    t = t.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
    t = t.replacingOccurrences(of: "^(hey|hi|hallo|moin|servus|bitte|kannst du( mir)?|könntest du( mir)?)[,!\\s]+",
                               with: "", options: [.regularExpression, .caseInsensitive])
    t = t.trimmingCharacters(in: .whitespacesAndNewlines)
    if t.isEmpty { return "Neuer Chat" }
    if t.count > 40 {
        t = String(t.prefix(40)).replacingOccurrences(of: "\\s+\\S*$", with: "", options: .regularExpression) + "…"
    }
    return t.prefix(1).uppercased() + t.dropFirst()
}
