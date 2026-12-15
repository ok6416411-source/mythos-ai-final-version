// Eigene Widgets, die Mythos im Chat entwirft: ein kleines JSON-Format (```mythos-widget), das App und
// Widget-Erweiterung gleich darstellen. Gespeichert wird in der gemeinsamen App-Gruppe, damit das Widget
// auf dem Home-Bildschirm dieselben Daten sieht wie die App.
import Foundation
import SwiftUI

// MARK: Datenformat

struct WidgetTheme: Codable, Hashable {
    var background: [String]?
    var text: String?
    var accent: String?
}

struct WidgetItem: Codable, Hashable {
    var type: String
    var text: String?
    var label: String?
    var value: String?
    var date: String?
    var start: String?
    var end: String?
    var items: [String]?
    var place: String?
    var lat: Double?
    var lon: Double?
    var author: String?
    var style: String?
    var symbol: String?
    var color: String?
    var every: String?

    enum CodingKeys: String, CodingKey {
        case type, text, label, value, date, start, end, items, place, lat, lon, author, style, symbol, color, every
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        type = (try? c.decode(String.self, forKey: .type))?.lowercased() ?? "text"
        text = try? c.decode(String.self, forKey: .text)
        label = try? c.decode(String.self, forKey: .label)
        // Zahlen dürfen als Zahl oder Text kommen.
        if let s = try? c.decode(String.self, forKey: .value) { value = s }
        else if let d = try? c.decode(Double.self, forKey: .value) {
            value = d == d.rounded() && abs(d) < 1e12 ? String(Int(d)) : String(d)
        }
        date = try? c.decode(String.self, forKey: .date)
        start = try? c.decode(String.self, forKey: .start)
        end = try? c.decode(String.self, forKey: .end)
        items = (try? c.decode([String].self, forKey: .items))
            ?? (try? c.decode([Double].self, forKey: .items))?.map { String($0) }
        place = try? c.decode(String.self, forKey: .place)
        lat = try? c.decode(Double.self, forKey: .lat)
        lon = try? c.decode(Double.self, forKey: .lon)
        author = try? c.decode(String.self, forKey: .author)
        style = try? c.decode(String.self, forKey: .style)
        symbol = try? c.decode(String.self, forKey: .symbol)
        color = try? c.decode(String.self, forKey: .color)
        every = try? c.decode(String.self, forKey: .every)
    }
}

struct WidgetSpec: Codable, Hashable, Identifiable {
    var id: String
    var name: String
    var symbol: String?
    var theme: WidgetTheme?
    var items: [WidgetItem]
    var created: Date?

    enum CodingKeys: String, CodingKey { case id, name, symbol, theme, items, created }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(String.self, forKey: .id)) ?? ""
        name = (try? c.decode(String.self, forKey: .name)) ?? "Mythos-Widget"
        symbol = try? c.decode(String.self, forKey: .symbol)
        theme = try? c.decode(WidgetTheme.self, forKey: .theme)
        items = (try? c.decode([WidgetItem].self, forKey: .items)) ?? []
        created = try? c.decode(Date.self, forKey: .created)
    }

    /// Aus dem Block im Chat lesen; die ID ergibt sich aus dem Inhalt (dasselbe Widget wird nicht doppelt gespeichert).
    static func parse(_ raw: String) -> WidgetSpec? {
        var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if let a = text.firstIndex(of: "{"), let b = text.lastIndex(of: "}"), a < b { text = String(text[a...b]) }
        guard let data = text.data(using: .utf8), var spec = try? JSONDecoder().decode(WidgetSpec.self, from: data),
              !spec.items.isEmpty else { return nil }
        spec.items = Array(spec.items.prefix(12))
        if spec.id.isEmpty { spec.id = stableId(text) }
        return spec
    }

    static func stableId(_ s: String) -> String {
        var h: UInt64 = 5381
        for b in s.utf8 { h = (h &* 33) ^ UInt64(b) }
        return String(h, radix: 36)
    }

    var accent: Color { Color(hex: theme?.accent) ?? Color(red: 0.61, green: 0.71, blue: 0.38) }
    var textColor: Color { Color(hex: theme?.text) ?? .white }
    var background: LinearGradient {
        let colors = (theme?.background ?? []).compactMap { Color(hex: $0) }
        let list = colors.isEmpty ? [Color(red: 0.09, green: 0.10, blue: 0.08), Color(red: 0.16, green: 0.19, blue: 0.12)] : colors.count == 1 ? [colors[0], colors[0]] : colors
        return LinearGradient(colors: list, startPoint: .topLeading, endPoint: .bottomTrailing)
    }
    var needsWeather: Bool { items.contains { $0.type == "weather" } }
    var needsMinutes: Bool { items.contains { $0.type == "clock" } }
}

extension Color {
    init?(hex: String?) {
        guard var s = hex?.trimmingCharacters(in: .whitespaces), !s.isEmpty else { return nil }
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        guard s.count == 6 || s.count == 8, let v = UInt64(s, radix: 16) else { return nil }
        let a = s.count == 8 ? Double(v & 0xFF) / 255 : 1
        let rgb = s.count == 8 ? v >> 8 : v
        self.init(.sRGB, red: Double((rgb >> 16) & 0xFF) / 255, green: Double((rgb >> 8) & 0xFF) / 255, blue: Double(rgb & 0xFF) / 255, opacity: a)
    }
}

enum WidgetDates {
    /// „2026-12-24“, „2026-12-24T18:00“, mit oder ohne Sekunden/Zeitzone.
    static func parse(_ s: String?) -> Date? {
        guard let s = s?.trimmingCharacters(in: .whitespaces), !s.isEmpty else { return nil }
        let iso = ISO8601DateFormatter()
        for options: ISO8601DateFormatter.Options in [[.withInternetDateTime], [.withInternetDateTime, .withFractionalSeconds]] {
            iso.formatOptions = options
            if let d = iso.date(from: s) { return d }
        }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = .current
        for format in ["yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd HH:mm", "yyyy-MM-dd", "dd.MM.yyyy HH:mm", "dd.MM.yyyy"] {
            f.dateFormat = format
            if let d = f.date(from: s) { return d }
        }
        return nil
    }
}

// MARK: Speicher (App-Gruppe)

enum SharedStore {
    /// AltStore/SideStore benennen App-Gruppen beim Signieren um und schreiben den echten Namen in „ALTAppGroups“.
    static var groupID: String {
        if let groups = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String], let g = groups.first { return g }
        return "group.com.mythoscraft.mythos"
    }

    static var defaults: UserDefaults? {
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupID) != nil else { return nil }
        return UserDefaults(suiteName: groupID)
    }

    static var available: Bool { defaults != nil }

    private static let key = "mythos.widgets"

    static func all() -> [WidgetSpec] {
        guard let data = defaults?.data(forKey: key) else { return [] }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return ((try? decoder.decode([WidgetSpec].self, from: data)) ?? [])
            .sorted { ($0.created ?? .distantPast) > ($1.created ?? .distantPast) }
    }

    @discardableResult
    static func save(_ spec: WidgetSpec) -> Bool {
        guard let defaults else { return false }
        var list = all().filter { $0.id != spec.id }
        var s = spec
        s.created = s.created ?? Date()
        list.insert(s, at: 0)
        return write(Array(list.prefix(40)), to: defaults)
    }

    static func delete(_ id: String) {
        guard let defaults else { return }
        _ = write(all().filter { $0.id != id }, to: defaults)
        defaults.removeObject(forKey: "mythos.widget.checks." + id)
    }

    static func contains(_ id: String) -> Bool { all().contains { $0.id == id } }

    private static func write(_ list: [WidgetSpec], to defaults: UserDefaults) -> Bool {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(list) else { return false }
        defaults.set(data, forKey: key)
        return true
    }

    static func checks(_ id: String) -> Set<Int> {
        Set(defaults?.array(forKey: "mythos.widget.checks." + id) as? [Int] ?? [])
    }

    static func toggle(_ id: String, _ index: Int) {
        var set = checks(id)
        if set.contains(index) { set.remove(index) } else { set.insert(index) }
        defaults?.set(Array(set), forKey: "mythos.widget.checks." + id)
    }
}

// MARK: Wetter (Open-Meteo, ohne Schlüssel)

struct WidgetWeather: Codable, Hashable {
    var place: String
    var temp: Double
    var code: Int
    var high: Double?
    var low: Double?

    var symbol: String {
        switch code {
        case 0: return "sun.max.fill"
        case 1, 2: return "cloud.sun.fill"
        case 3: return "cloud.fill"
        case 45, 48: return "cloud.fog.fill"
        case 51...57: return "cloud.drizzle.fill"
        case 61...67, 80...82: return "cloud.rain.fill"
        case 71...77, 85, 86: return "cloud.snow.fill"
        case 95...99: return "cloud.bolt.rain.fill"
        default: return "cloud.sun.fill"
        }
    }

    static func load(for item: WidgetItem) async -> WidgetWeather? {
        var lat = item.lat, lon = item.lon
        var place = item.place ?? "Wetter"
        if lat == nil || lon == nil, let name = item.place, !name.isEmpty,
           let q = name.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
           let url = URL(string: "https://geocoding-api.open-meteo.com/v1/search?name=\(q)&count=1&language=de"),
           let (data, _) = try? await URLSession.shared.data(from: url),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let first = (json["results"] as? [[String: Any]])?.first {
            lat = first["latitude"] as? Double
            lon = first["longitude"] as? Double
            place = first["name"] as? String ?? name
        }
        guard let lat, let lon,
              let url = URL(string: "https://api.open-meteo.com/v1/forecast?latitude=\(lat)&longitude=\(lon)&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto"),
              let (data, _) = try? await URLSession.shared.data(from: url),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let current = json["current"] as? [String: Any],
              let temp = current["temperature_2m"] as? Double else { return nil }
        let daily = json["daily"] as? [String: Any]
        return WidgetWeather(place: place, temp: temp, code: current["weather_code"] as? Int ?? 0,
                             high: (daily?["temperature_2m_max"] as? [Double])?.first,
                             low: (daily?["temperature_2m_min"] as? [Double])?.first)
    }
}

// MARK: Darstellung (App-Vorschau und Widget)

enum WidgetSize { case small, medium, large, rectangular }

struct WidgetContentView<Check: View>: View {
    let spec: WidgetSpec
    let size: WidgetSize
    let now: Date
    var weather: WidgetWeather?
    var checks: Set<Int> = []
    /// Checklisten-Knopf: im Widget ein App-Intent (zum Abhaken), in der App-Vorschau nur das Symbol.
    var checkButton: (Int, Bool, String) -> Check

    private var limit: Int {
        switch size {
        case .small: return 3
        case .medium: return 4
        case .large: return 9
        case .rectangular: return 2
        }
    }

    var body: some View {
        if size == .rectangular {
            VStack(alignment: .leading, spacing: 1) {
                Label(spec.name, systemImage: spec.symbol ?? "sparkles").font(.caption.weight(.semibold)).lineLimit(1)
                ForEach(Array(spec.items.prefix(2).enumerated()), id: \.offset) { _, item in
                    Text(summary(item)).font(.caption2).lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: size == .small ? 5 : 7) {
                header
                ForEach(Array(spec.items.filter { $0.type != "title" }.prefix(limit).enumerated()), id: \.offset) { _, item in
                    itemView(item, index: spec.items.firstIndex(of: item) ?? 0)
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(spec.textColor)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private var title: String { spec.items.first { $0.type == "title" }?.text ?? spec.name }

    private var header: some View {
        HStack(spacing: 6) {
            Image(systemName: spec.symbol ?? "sparkles")
                .font(.system(size: size == .small ? 13 : 14, weight: .semibold))
                .foregroundStyle(spec.accent)
            Text(title)
                .font(.system(size: size == .small ? 13 : 15, weight: .bold, design: .rounded))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }

    @ViewBuilder
    private func itemView(_ item: WidgetItem, index: Int) -> some View {
        switch item.type {
        case "value", "number", "stat":
            VStack(alignment: .leading, spacing: 0) {
                Text(item.value ?? item.text ?? "–")
                    .font(.system(size: size == .small ? 30 : 34, weight: .bold, design: .rounded))
                    .foregroundStyle(Color(hex: item.color) ?? spec.textColor)
                    .minimumScaleFactor(0.5).lineLimit(1)
                if let label = item.label { Text(label).font(.caption).opacity(0.75).lineLimit(1) }
            }
        case "countdown":
            countdown(item)
        case "clock":
            Text(now, format: .dateTime.hour().minute())
                .font(.system(size: size == .small ? 34 : 40, weight: .semibold, design: .rounded))
                .monospacedDigit()
        case "date":
            VStack(alignment: .leading, spacing: 0) {
                Text(now.formatted(.dateTime.weekday(.wide).locale(Locale(identifier: "de_DE")))).font(.caption.weight(.semibold)).foregroundStyle(spec.accent)
                Text(now.formatted(.dateTime.day().month(.wide).locale(Locale(identifier: "de_DE")))).font(.title3.weight(.bold))
            }
        case "progress", "progress_date":
            progress(item)
        case "list":
            VStack(alignment: .leading, spacing: 3) {
                ForEach(Array((item.items ?? []).prefix(size == .large ? 8 : 3).enumerated()), id: \.offset) { _, line in
                    HStack(alignment: .firstTextBaseline, spacing: 5) {
                        Circle().fill(spec.accent).frame(width: 4, height: 4).offset(y: -2)
                        Text(line).font(.caption).lineLimit(1)
                    }
                }
            }
        case "checklist", "todo":
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array((item.items ?? []).prefix(size == .large ? 8 : 3).enumerated()), id: \.offset) { i, line in
                    let key = index * 100 + i
                    let done = checks.contains(key)
                    HStack(spacing: 6) {
                        checkButton(key, done, spec.id)
                        Text(line).font(.caption).strikethrough(done).opacity(done ? 0.55 : 1).lineLimit(1)
                    }
                }
            }
        case "weather":
            weatherView(item)
        case "quote":
            VStack(alignment: .leading, spacing: 2) {
                Text("„\(item.text ?? "")“").font(.system(size: size == .small ? 13 : 15, weight: .medium, design: .serif)).italic().lineLimit(size == .small ? 4 : 5).minimumScaleFactor(0.8)
                if let author = item.author { Text("– " + author).font(.caption2).opacity(0.7) }
            }
        case "rotate", "tip", "vocab":
            let list = item.items ?? []
            if !list.isEmpty {
                let step = item.every == "day" ? 86_400.0 : item.every == "minute" ? 60.0 : 3_600.0
                Text(list[Int(now.timeIntervalSince1970 / step) % list.count])
                    .font(.system(size: size == .small ? 14 : 16, weight: .semibold, design: .rounded))
                    .lineLimit(size == .small ? 4 : 5).minimumScaleFactor(0.7)
                if let label = item.label { Text(label).font(.caption2).opacity(0.7) }
            }
        case "symbol", "icon", "emoji":
            if let s = item.symbol {
                Image(systemName: s).font(.system(size: 30, weight: .semibold)).foregroundStyle(Color(hex: item.color) ?? spec.accent)
            } else {
                Text(item.text ?? "✨").font(.system(size: 30))
            }
        default:
            Text(item.text ?? item.value ?? "")
                .font(textFont(item.style))
                .opacity(item.style == "caption" ? 0.75 : 1)
                .lineLimit(size == .large ? 6 : 3)
                .minimumScaleFactor(0.85)
        }
    }

    private func textFont(_ style: String?) -> Font {
        switch style {
        case "headline": return .headline
        case "caption": return .caption
        default: return .system(size: size == .small ? 13 : 14)
        }
    }

    private func countdown(_ item: WidgetItem) -> some View {
        let target = WidgetDates.parse(item.date) ?? now
        let cal = Calendar.current
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: target)).day ?? 0
        return VStack(alignment: .leading, spacing: 0) {
            if target <= now {
                Text("🎉 Heute").font(.system(size: size == .small ? 26 : 30, weight: .bold, design: .rounded))
            } else if days >= 1 {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text("\(days)").font(.system(size: size == .small ? 34 : 40, weight: .bold, design: .rounded)).foregroundStyle(spec.accent)
                    Text(days == 1 ? "Tag" : "Tage").font(.headline).opacity(0.8)
                }
            } else {
                Text(target, style: .timer).font(.system(size: 26, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(spec.accent)
            }
            Text(item.label ?? "bis \(target.formatted(.dateTime.day().month(.wide).locale(Locale(identifier: "de_DE"))))")
                .font(.caption).opacity(0.75).lineLimit(1)
        }
    }

    private func progress(_ item: WidgetItem) -> some View {
        var fraction = Double(item.value?.replacingOccurrences(of: ",", with: ".").replacingOccurrences(of: "%", with: "") ?? "") ?? 0
        if item.type == "progress_date", let s = WidgetDates.parse(item.start), let e = WidgetDates.parse(item.end), e > s {
            fraction = now.timeIntervalSince(s) / e.timeIntervalSince(s)
        } else if fraction > 1 {
            fraction /= 100
        }
        fraction = min(1, max(0, fraction))
        return VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(item.label ?? "Fortschritt").font(.caption).lineLimit(1)
                Spacer(minLength: 4)
                Text("\(Int((fraction * 100).rounded())) %").font(.caption.weight(.bold)).monospacedDigit()
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(spec.textColor.opacity(0.15))
                    Capsule().fill(Color(hex: item.color) ?? spec.accent).frame(width: max(6, geo.size.width * fraction))
                }
            }
            .frame(height: 7)
        }
    }

    @ViewBuilder
    private func weatherView(_ item: WidgetItem) -> some View {
        if let w = weather {
            HStack(spacing: 8) {
                Image(systemName: w.symbol).symbolRenderingMode(.multicolor).font(.system(size: size == .small ? 26 : 30))
                VStack(alignment: .leading, spacing: 0) {
                    Text("\(Int(w.temp.rounded()))°").font(.system(size: size == .small ? 26 : 30, weight: .bold, design: .rounded))
                    Text(w.place + (w.high.map { " · ↑\(Int($0.rounded()))°" } ?? "") + (w.low.map { " ↓\(Int($0.rounded()))°" } ?? ""))
                        .font(.caption2).opacity(0.75).lineLimit(1)
                }
            }
        } else {
            Label(item.place ?? "Wetter", systemImage: "cloud.sun").font(.caption).opacity(0.75)
        }
    }

    private func summary(_ item: WidgetItem) -> String {
        switch item.type {
        case "countdown":
            let target = WidgetDates.parse(item.date) ?? now
            let days = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: now), to: Calendar.current.startOfDay(for: target)).day ?? 0
            return days > 0 ? "Noch \(days) \(days == 1 ? "Tag" : "Tage")" + (item.label.map { " " + $0 } ?? "") : "Heute"
        case "weather":
            return weather.map { "\($0.place) \(Int($0.temp.rounded()))°" } ?? (item.place ?? "Wetter")
        case "list", "checklist", "todo", "rotate", "tip", "vocab":
            return item.items?.first ?? ""
        case "value", "number", "stat":
            return [item.value, item.label].compactMap { $0 }.joined(separator: " ")
        default:
            return item.text ?? item.value ?? ""
        }
    }
}
