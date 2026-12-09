// Datentypen der App: Chats, Nachrichten und die Wetterdaten, die der Server mitschickt.
import Foundation

struct Conversation: Codable, Identifiable, Equatable {
    let id: String
    var title: String?
    var updated_at: String?

    var displayTitle: String {
        let t = (title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? "Neuer Chat" : t
    }

    var updatedDate: Date? { updated_at.flatMap(ISODate.parse) }
}

struct MessageMeta: Decodable {
    var weather: WeatherData?
    var steps: [String]?
    var imageURL: String?

    private struct Image: Decodable { let url: String? }
    private enum Keys: String, CodingKey { case weather, steps, image }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        weather = try? c.decode(WeatherData.self, forKey: .weather)
        steps = try? c.decode([String].self, forKey: .steps)
        imageURL = (try? c.decode(Image.self, forKey: .image))?.url
    }
}

struct MessageRow: Decodable {
    let id: String
    let role: String
    let content: String?
    let metadata: MessageMeta?
}

struct ChatMessage: Identifiable, Equatable {
    enum Role: String { case user, assistant }

    let id: String
    let role: Role
    var content: String
    var weather: WeatherData?
    var steps: [String] = []
    var imageURL: String?
    /// Kurzer Arbeitsstatus während der Antwort, z. B. „Sucht im Web …“
    var status: String?
    var streaming = false
    var failed = false

    init(id: String = UUID().uuidString, role: Role, content: String, weather: WeatherData? = nil,
         steps: [String] = [], imageURL: String? = nil) {
        self.id = id
        self.role = role
        self.content = content
        self.weather = weather
        self.steps = steps
        self.imageURL = imageURL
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

    static func parse(_ s: String) -> Date? {
        withFraction.date(from: s) ?? plain.date(from: s)
    }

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
