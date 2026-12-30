// Eigene Widgets, die Mythos im Chat entwirft: ein kleines JSON-Format (```mythos-widget), das App und
// Widget-Erweiterung gleich darstellen. Gespeichert wird in der gemeinsamen App-Gruppe, damit das Widget
// auf dem Home-Bildschirm dieselben Daten sieht wie die App.
import Foundation
import SwiftUI
import Security
import UIKit

// MARK: Datenformat

struct WidgetTheme: Codable, Hashable {
    var background: [String]?
    var text: String?
    var accent: String?
}

/// Ein Wert aus JSON, egal ob Text, Zahl oder Wahrheitswert – intern immer Text.
struct WidgetScalar: Codable, Hashable {
    var text: String
    init(_ text: String) { self.text = text }
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let s = try? c.decode(String.self) { text = s }
        else if let b = try? c.decode(Bool.self) { text = b ? "true" : "false" }
        else if let d = try? c.decode(Double.self) { text = WidgetScalar.format(d) }
        else { text = "" }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        try c.encode(text)
    }
    static func format(_ d: Double) -> String {
        d == d.rounded() && abs(d) < 1e12 ? String(Int(d)) : String(format: "%.2f", d).replacingOccurrences(of: #"\.?0+$"#, with: "", options: .regularExpression)
    }
}

/// Knopf im Widget, der einen Zustandswert ändert (add, set, toggle, cycle, random, now, reset).
struct WidgetButton: Codable, Hashable {
    var label: String?
    var symbol: String?
    var action: String
    var key: String?
    var amount: Double?
    var value: String?
    var values: [String]?
    var min: Double?
    var max: Double?
    var color: String?
    /// Zusätzlich die aktuelle Zeit unter diesem Namen speichern („Gefüttert“ zählt hoch und merkt sich wann).
    var stamp: String?
    /// Bei cycle/random gleichzeitig einen zweiten Wert mitwechseln (z. B. Bild + Name): key2 bekommt values2 an gleicher Stelle.
    var key2: String?
    var values2: [String]?

    enum CodingKeys: String, CodingKey { case label, symbol, action, key, amount, value, values, min, max, color, stamp, key2, values2 }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        label = try? c.decode(String.self, forKey: .label)
        symbol = try? c.decode(String.self, forKey: .symbol)
        action = ((try? c.decode(String.self, forKey: .action)) ?? "add").lowercased()
        key = try? c.decode(String.self, forKey: .key)
        amount = (try? c.decode(Double.self, forKey: .amount)) ?? (try? c.decode(String.self, forKey: .amount)).flatMap(Double.init)
        value = (try? c.decode(WidgetScalar.self, forKey: .value))?.text
        values = (try? c.decode([WidgetScalar].self, forKey: .values))?.map(\.text)
        min = try? c.decode(Double.self, forKey: .min)
        max = try? c.decode(Double.self, forKey: .max)
        color = try? c.decode(String.self, forKey: .color)
        stamp = try? c.decode(String.self, forKey: .stamp)
        key2 = try? c.decode(String.self, forKey: .key2)
        values2 = (try? c.decode([WidgetScalar].self, forKey: .values2))?.map(\.text)
    }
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
    var buttons: [WidgetButton]?
    var values: [Double]?
    var labels: [String]?
    var url: String?
    var prompt: String?

    enum CodingKeys: String, CodingKey {
        case type, text, label, value, date, start, end, items, place, lat, lon, author, style, symbol, color, every
        case buttons, values, labels, url, prompt
    }

    /// Bild-Element zum Anzeigen eines wechselnden Bild-Links.
    static func image(_ url: String, label: String?) -> WidgetItem {
        var item = try! JSONDecoder().decode(WidgetItem.self, from: Data(#"{"type":"image"}"#.utf8))
        item.url = url
        item.label = label
        return item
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
        buttons = try? c.decode([WidgetButton].self, forKey: .buttons)
        values = (try? c.decode([Double].self, forKey: .values))
            ?? (try? c.decode([String].self, forKey: .values))?.compactMap { Double($0.replacingOccurrences(of: ",", with: ".")) }
        labels = try? c.decode([String].self, forKey: .labels)
        url = try? c.decode(String.self, forKey: .url)
        prompt = try? c.decode(String.self, forKey: .prompt)
    }
}

struct WidgetSpec: Codable, Hashable, Identifiable {
    var id: String
    var name: String
    var symbol: String?
    var theme: WidgetTheme?
    var items: [WidgetItem]
    var created: Date?
    /// Startwerte für Knöpfe und Platzhalter wie „{wasser}“.
    var state: [String: WidgetScalar]?
    /// Eigenes Programm (JavaScript) statt Bausteinen, siehe WidgetProgram.
    var program: String?

    enum CodingKeys: String, CodingKey { case id, name, symbol, theme, items, created, state, program }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(String.self, forKey: .id)) ?? ""
        name = (try? c.decode(String.self, forKey: .name)) ?? "Mythos-Widget"
        symbol = try? c.decode(String.self, forKey: .symbol)
        theme = try? c.decode(WidgetTheme.self, forKey: .theme)
        items = (try? c.decode([WidgetItem].self, forKey: .items)) ?? []
        created = try? c.decode(Date.self, forKey: .created)
        state = try? c.decode([String: WidgetScalar].self, forKey: .state)
        program = try? c.decode(String.self, forKey: .program)
    }

    /// Aus dem Block im Chat lesen; die ID ergibt sich aus dem Inhalt (dasselbe Widget wird nicht doppelt gespeichert).
    static func parse(_ raw: String) -> WidgetSpec? {
        var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        // Kopf als JSON, darunter nach einer Zeile „---“ das Programm.
        var program: String?
        if let cut = text.range(of: "\n[ \t]*-{3,}[ \t]*\n", options: .regularExpression) {
            program = String(text[cut.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
            text = String(text[..<cut.lowerBound])
        }
        if let a = text.firstIndex(of: "{"), let b = text.lastIndex(of: "}"), a < b { text = String(text[a...b]) }
        guard let data = text.data(using: .utf8), var spec = try? JSONDecoder().decode(WidgetSpec.self, from: data),
              !spec.items.isEmpty || program?.isEmpty == false || spec.program?.isEmpty == false else { return nil }
        if let program, !program.isEmpty { spec.program = program }
        spec.items = Array(spec.items.prefix(12))
        // ID aus dem Namen: „Bearbeite das Widget …“ ersetzt das gespeicherte Widget, statt ein zweites anzulegen.
        if spec.id.isEmpty { spec.id = stableId(spec.name.lowercased().trimmingCharacters(in: .whitespaces)) }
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
    /// Zustand, „vor x Std“-Angaben oder Zufall: stündlich neu zeichnen.
    var needsHourly: Bool { state != nil || program != nil || items.contains { ["rotate", "tip", "vocab", "buttons"].contains($0.type) && $0.every != "day" } }
    /// Alle Bild-Links, die gerade oder nach einem Knopfdruck gezeigt werden können (zum Vorladen im Widget).
    func imageURLs(now: Date) -> [String] {
        var urls: [String] = []
        func add(_ s: String?) {
            guard let s = fill(s, now: now)?.trimmingCharacters(in: .whitespaces), s.hasPrefix("http"), !urls.contains(s) else { return }
            urls.append(s)
        }
        for item in items {
            add(item.url)
            if let list = item.items, let current = WidgetSpec.rotating(list, item.every, now: now) { add(current) }
            for b in item.buttons ?? [] { add(b.value); b.values?.forEach { add($0) } }
        }
        state?.values.forEach { add($0.text) }
        return Array(urls.prefix(8))
    }

    /// Wechselnder Eintrag einer Liste (stündlich, täglich oder minütlich).
    static func rotating(_ list: [String], _ every: String?, now: Date) -> String? {
        guard !list.isEmpty else { return nil }
        let step = every == "day" ? 86_400.0 : every == "minute" ? 60.0 : 3_600.0
        return list[Int(now.timeIntervalSince1970 / step) % list.count]
    }

    /// „{wasser}“ → Zustandswert; „{zeit|time}“ → Uhrzeit, „{zeit|ago}“ → „vor 2 Std.“, „{zeit|date}“ → Datum.
    /// Geht überall: Texte, Bild-Links („https://…/{stimmung}.png“), SF-Symbole („{icon}“), Farben.
    func fill(_ s: String?, now: Date) -> String? {
        guard let s, s.contains("{"), let re = try? NSRegularExpression(pattern: #"\{([\w.\-äöüß]+)(?:\|(\w+))?\}"#) else { return s }
        let st = SharedStore.state(self)
        var out = s
        for m in re.matches(in: s, range: NSRange(s.startIndex..., in: s)).reversed() {
            guard let whole = Range(m.range, in: out), let keyRange = Range(m.range(at: 1), in: s) else { continue }
            let key = String(s[keyRange])
            let mode = Range(m.range(at: 2), in: s).map { String(s[$0]) }
            var value = st[key] ?? (mode == nil ? "0" : "")
            if let mode, let date = ISO8601DateFormatter().date(from: value) {
                switch mode {
                case "time": value = date.formatted(.dateTime.hour().minute())
                case "date": value = date.formatted(.dateTime.day().month(.abbreviated).locale(Locale(identifier: "de_DE")))
                default:
                    let f = RelativeDateTimeFormatter()
                    f.locale = Locale(identifier: "de_DE")
                    f.unitsStyle = .short
                    value = f.localizedString(for: date, relativeTo: now)
                }
            } else if mode != nil, value.isEmpty {
                value = "noch nie"
            }
            out.replaceSubrange(whole, with: value)
        }
        return out
    }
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

// MARK: Bedienung im Widget (iOS 17: Knöpfe laufen als App-Intent, ohne die App zu öffnen)

/// Aktion als Text, damit ein einziger App-Intent alles abdeckt: „toggle:5“, „count:3:1“, „move:left“, „new“.
enum WidgetControl {
    static func toggle(_ key: Int) -> String { "toggle:\(key)" }
    static func count(_ key: Int, _ delta: Int) -> String { "count:\(key):\(delta)" }
    static func move(_ dir: String) -> String { "move:\(dir)" }
    static let newGame = "new"
}

/// 2048 auf 4×4 Feldern – spielbar mit den Pfeil-Knöpfen im Widget.
struct Game2048: Codable, Hashable {
    var tiles: [Int]
    var score: Int
    var best: Int
    var over: Bool

    static func fresh(best: Int = 0) -> Game2048 {
        var g = Game2048(tiles: Array(repeating: 0, count: 16), score: 0, best: best, over: false)
        g.spawn()
        g.spawn()
        return g
    }

    mutating func spawn() {
        let empty = tiles.indices.filter { tiles[$0] == 0 }
        guard let i = empty.randomElement() else { return }
        tiles[i] = Int.random(in: 0..<10) == 0 ? 4 : 2
    }

    private static func cell(_ dir: String, _ line: Int, _ k: Int) -> Int {
        switch dir {
        case "left": return line * 4 + k
        case "right": return line * 4 + (3 - k)
        case "up": return k * 4 + line
        default: return (3 - k) * 4 + line
        }
    }

    mutating func move(_ dir: String) {
        guard !over else { return }
        var moved = false
        for line in 0..<4 {
            let idx = (0..<4).map { Self.cell(dir, line, $0) }
            let values = idx.map { tiles[$0] }.filter { $0 != 0 }
            var out: [Int] = []
            var i = 0
            while i < values.count {
                if i + 1 < values.count, values[i] == values[i + 1] {
                    out.append(values[i] * 2)
                    score += values[i] * 2
                    i += 2
                } else {
                    out.append(values[i])
                    i += 1
                }
            }
            while out.count < 4 { out.append(0) }
            for (k, p) in idx.enumerated() where tiles[p] != out[k] {
                tiles[p] = out[k]
                moved = true
            }
        }
        if moved { spawn() }
        best = max(best, score)
        over = !canMove
    }

    var canMove: Bool {
        if tiles.contains(0) { return true }
        for r in 0..<4 {
            for c in 0..<4 {
                let v = tiles[r * 4 + c]
                if c < 3, tiles[r * 4 + c + 1] == v { return true }
                if r < 3, tiles[(r + 1) * 4 + c] == v { return true }
            }
        }
        return false
    }

    var won: Bool { tiles.contains { $0 >= 2048 } }
}

enum TicTacToe {
    static let lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]

    static func winner(_ b: [Character]) -> Character? {
        for l in lines where b[l[0]] != "-" && b[l[0]] == b[l[1]] && b[l[1]] == b[l[2]] { return b[l[0]] }
        return b.contains("-") ? nil : "="
    }

    /// Gegenzug: gewinnen, sonst blocken, sonst Mitte, Ecke, Rand.
    static func reply(_ b: [Character]) -> Int? {
        for mark in ["O", "X"] as [Character] {
            for l in lines {
                let cells = l.map { b[$0] }
                if cells.filter({ $0 == mark }).count == 2, let free = l.first(where: { b[$0] == "-" }) { return free }
            }
        }
        for i in [4, 0, 2, 6, 8, 1, 3, 5, 7] where b[i] == "-" { return i }
        return nil
    }
}

// MARK: Speicher (App-Gruppe)

/// Gemeinsamer Schlüsselbund von App und Widget. Installer ohne App-Gruppen lassen ihn meist zu, weil beide Teile
/// mit demselben Team signiert sind. nil = auch das ist gesperrt.
final class KeychainBox {
    static let shared = KeychainBox()
    private let group: String
    private let service = "com.mythoscraft.mythos.widgets"

    private init?() {
        // Das Kürzel des Teams steht vor der Gruppe, in die iOS einen Eintrag von sich aus legt.
        let probe: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.mythoscraft.mythos.probe", kSecAttrAccount as String: "team"]
        var ask = probe
        ask[kSecReturnAttributes as String] = true
        ask[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        ask[kSecValueData as String] = Data([1])
        var out: AnyObject?
        SecItemDelete(probe as CFDictionary)
        guard SecItemAdd(ask as CFDictionary, &out) == errSecSuccess,
              let own = (out as? [String: Any])?[kSecAttrAccessGroup as String] as? String,
              let team = own.split(separator: ".").first else { return nil }
        SecItemDelete(probe as CFDictionary)
        group = "\(team).com.mythoscraft.mythos.shared"
        guard set(Data([1]), "probe") else { return nil }
    }

    private func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
         kSecAttrAccount as String: key, kSecAttrAccessGroup as String: group]
    }

    @discardableResult
    func set(_ data: Data?, _ key: String) -> Bool {
        guard let data else { return SecItemDelete(query(key) as CFDictionary) == errSecSuccess }
        let status = SecItemUpdate(query(key) as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecSuccess { return true }
        guard status == errSecItemNotFound else { return false }
        var add = query(key)
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
    }

    func get(_ key: String) -> Data? {
        var ask = query(key)
        ask[kSecReturnData as String] = true
        ask[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(ask as CFDictionary, &out) == errSecSuccess else { return nil }
        return out as? Data
    }
}

/// Speicher der Widgets: App-Gruppe oder gemeinsamer Schlüsselbund, für den Rest des Codes gleich.
struct WidgetStore {
    enum Place { case group(UserDefaults), keychain(KeychainBox) }
    private let place: Place
    init(_ place: Place) { self.place = place }

    func object(forKey key: String) -> Any? {
        switch place {
        case .group(let d): return d.object(forKey: key)
        case .keychain(let box):
            guard let raw = box.get(key), let list = try? PropertyListSerialization.propertyList(from: raw, format: nil) as? [Any] else { return nil }
            return list.first
        }
    }

    func set(_ value: Any, forKey key: String) {
        switch place {
        case .group(let d): d.set(value, forKey: key)
        case .keychain(let box): box.set(try? PropertyListSerialization.data(fromPropertyList: [value], format: .binary, options: 0), key)
        }
    }

    func removeObject(forKey key: String) {
        switch place {
        case .group(let d): d.removeObject(forKey: key)
        case .keychain(let box): box.set(nil, key)
        }
    }

    func data(forKey key: String) -> Data? { object(forKey: key) as? Data }
    func string(forKey key: String) -> String? { object(forKey: key) as? String }
    func array(forKey key: String) -> [Any]? { object(forKey: key) as? [Any] }
    func dictionary(forKey key: String) -> [String: Any]? { object(forKey: key) as? [String: Any] }
    func double(forKey key: String) -> Double { (object(forKey: key) as? NSNumber)?.doubleValue ?? 0 }
}

enum SharedStore {
    /// Installer benennen App-Gruppen beim Signieren oft um. Der echte Name steht in „ALTAppGroups“ (AltStore, SideStore)
    /// oder im Signierprofil der App. nil = der Installer hat die Gruppe weggelassen.
    private static let groupID: String? = {
        var names = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String]) ?? []
        if let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let raw = try? Data(contentsOf: url),
           let from = raw.range(of: Data("<plist".utf8)), let to = raw.range(of: Data("</plist>".utf8), in: from.lowerBound..<raw.endIndex),
           let plist = try? PropertyListSerialization.propertyList(from: raw[from.lowerBound..<to.upperBound], format: nil) as? [String: Any],
           let rights = plist["Entitlements"] as? [String: Any] {
            names += (rights["com.apple.security.application-groups"] as? [String]) ?? []
        }
        names.append("group.com.mythoscraft.mythos")
        return names.first { !$0.hasSuffix("*") && FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) != nil }
    }()

    /// Mit Gruppe teilen sich App und Widget den Speicher. Ohne Gruppe hat jeder seinen eigenen, das Widget bekommt seinen Inhalt dann als Code.
    static let defaults: WidgetStore? = groupID.flatMap { UserDefaults(suiteName: $0) }.map { WidgetStore(.group($0)) } ?? WidgetStore(KeychainBox.shared.map { .keychain($0) } ?? .group(.standard))

    /// Teilen sich App und Widget wirklich einen Speicher? Beim Schlüsselbund erst sicher, wenn sich das Widget dort gemeldet hat.
    static var available: Bool { groupID != nil || (KeychainBox.shared?.get("mythos.widget.hello") != nil) }

    /// Vom Widget aufgerufen: „Ich kann hier lesen und schreiben.“
    static func hello() {
        guard groupID == nil, let box = KeychainBox.shared, box.get("mythos.widget.hello") == nil else { return }
        box.set(Data([1]), "mythos.widget.hello")
    }

    /// Widget als Text zum Einfügen unter „Widget bearbeiten“.
    static func code(for spec: WidgetSpec) -> String {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let json = try? encoder.encode(spec), let small = try? (json as NSData).compressed(using: .zlib) as Data else { return "" }
        return "mythos1:" + small.base64EncodedString()
    }

    static func spec(from code: String) -> WidgetSpec? {
        let text = code.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.hasPrefix("mythos1:"), let small = Data(base64Encoded: String(text.dropFirst(8)), options: .ignoreUnknownCharacters),
              let json = try? (small as NSData).decompressed(using: .zlib) as Data else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try? decoder.decode(WidgetSpec.self, from: json)
    }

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

    private static func write(_ list: [WidgetSpec], to defaults: WidgetStore) -> Bool {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(list) else { return false }
        defaults.set(data, forKey: key)
        return true
    }

    /// Zustand eines Widget-Programms. Beim ersten Mal wird er angelegt, damit alle Größen dasselbe zeigen.
    /// Der Schlüssel hängt am Programm: Nach einer Änderung beginnt es frisch, statt an alten Werten zu scheitern.
    private static func programKey(_ spec: WidgetSpec) -> String { "mythos.widget.prog.\(spec.id).\(WidgetSpec.stableId(spec.program ?? ""))" }

    static func programState(_ spec: WidgetSpec, now: Date) -> String? {
        guard let code = spec.program else { return nil }
        let key = programKey(spec)
        if let known = defaults?.string(forKey: key) { return known }
        let first = WidgetProgram.frame(code, state: nil, size: .large, area: CGSize(width: 306, height: 322), now: now, theme: spec.theme).state
        if let first { defaults?.set(first, forKey: key) }
        return first
    }

    static func checks(_ id: String) -> Set<Int> {
        Set(defaults?.array(forKey: "mythos.widget.checks." + id) as? [Int] ?? [])
    }

    static func counter(_ id: String, _ key: Int, start: Int) -> Int {
        (defaults?.object(forKey: "mythos.widget.counter.\(id).\(key)") as? Int) ?? start
    }

    static func game(_ id: String) -> Game2048 {
        if let data = defaults?.data(forKey: "mythos.widget.game." + id),
           let game = try? JSONDecoder().decode(Game2048.self, from: data) { return game }
        return .fresh()
    }

    private static func saveGame(_ id: String, _ game: Game2048) {
        if let data = try? JSONEncoder().encode(game) { defaults?.set(data, forKey: "mythos.widget.game." + id) }
    }

    static func state(_ spec: WidgetSpec) -> [String: String] {
        var result = (spec.state ?? [:]).mapValues(\.text)
        for (k, v) in (defaults?.dictionary(forKey: "mythos.widget.state." + spec.id) as? [String: String]) ?? [:] { result[k] = v }
        return result
    }

    private static func setState(_ id: String, _ values: [String: String]) {
        defaults?.set(values, forKey: "mythos.widget.state." + id)
    }

    /// Knopf „btn:<element>:<knopf>“ ausführen.
    private static func press(_ spec: WidgetSpec, item: Int, button: Int) {
        guard spec.items.indices.contains(item), let b = spec.items[item].buttons, b.indices.contains(button) else { return }
        let btn = b[button]
        var st = (defaults?.dictionary(forKey: "mythos.widget.state." + spec.id) as? [String: String]) ?? [:]
        let current = state(spec)
        let key = btn.key ?? "wert"
        func number(_ k: String) -> Double { Double((current[k] ?? "0").replacingOccurrences(of: ",", with: ".")) ?? 0 }
        func clamp(_ d: Double) -> Double { Swift.min(btn.max ?? .infinity, Swift.max(btn.min ?? -.infinity, d)) }
        switch btn.action {
        case "add", "plus", "increment":
            st[key] = WidgetScalar.format(clamp(number(key) + (btn.amount ?? 1)))
        case "subtract", "minus", "decrement":
            st[key] = WidgetScalar.format(clamp(number(key) - (btn.amount ?? 1)))
        case "set":
            st[key] = btn.value ?? ""
        case "toggle":
            st[key] = current[key] == "true" ? "false" : "true"
        case "cycle":
            let list = btn.values ?? []
            guard !list.isEmpty else { return }
            let i = ((list.firstIndex(of: current[key] ?? "") ?? -1) + 1) % list.count
            st[key] = list[i]
            if let k2 = btn.key2, let v2 = btn.values2, v2.indices.contains(i) { st[k2] = v2[i] }
        case "random", "dice", "zufall":
            if let list = btn.values, !list.isEmpty {
                let i = Int.random(in: 0..<list.count)
                st[key] = list[i]
                if let k2 = btn.key2, let v2 = btn.values2, v2.indices.contains(i) { st[k2] = v2[i] }
            } else {
                st[key] = String(Int.random(in: Int(btn.min ?? 1)...Int(Swift.max(btn.min ?? 1, btn.max ?? 6))))
            }
        case "now", "stamp":
            st[key] = ISO8601DateFormatter().string(from: Date())
        case "reset":
            if let k = btn.key { st[k] = nil } else { st = [:] }
        default:
            return
        }
        if let stamp = btn.stamp { st[stamp] = ISO8601DateFormatter().string(from: Date()) }
        setState(spec.id, st)
    }

    static func ticTacToe(_ id: String, _ item: Int) -> String {
        (defaults?.string(forKey: "mythos.widget.ttt.\(id).\(item)")).flatMap { $0.count == 9 ? $0 : nil } ?? "---------"
    }

    static func timer(_ id: String, _ item: Int) -> (start: Date?, total: Double) {
        let start = (defaults?.object(forKey: "mythos.widget.timer.\(id).\(item).start") as? Double).map { Date(timeIntervalSince1970: $0) }
        return (start, defaults?.double(forKey: "mythos.widget.timer.\(id).\(item).total") ?? 0)
    }

    /// Führt eine Widget-Aktion aus (aus dem Widget per App-Intent oder in der App-Vorschau).
    static func apply(_ id: String, _ action: String) {
        let parts = action.split(separator: ":").map(String.init)
        switch parts.first {
        case "prog":
            guard let spec = pending[id] ?? all().first(where: { $0.id == id }), let code = spec.program else { return }
            if let next = WidgetProgram.press(code, state: programState(spec, now: Date()), id: String(action.dropFirst(5)), now: Date()) {
                defaults?.set(next, forKey: programKey(spec))
            }
        case "btn":
            guard parts.count > 2, let item = Int(parts[1]), let button = Int(parts[2]),
                  let spec = all().first(where: { $0.id == id }) ?? pending[id] else { return }
            press(spec, item: item, button: button)
        case "ttt":
            guard parts.count > 2, let item = Int(parts[1]) else { return }
            let key = "mythos.widget.ttt.\(id).\(item)"
            if parts[2] == "new" { defaults?.removeObject(forKey: key); return }
            guard let cell = Int(parts[2]) else { return }
            var board = Array(ticTacToe(id, item))
            guard (0..<9).contains(cell), board[cell] == "-", TicTacToe.winner(board) == nil else { return }
            board[cell] = "X"
            if TicTacToe.winner(board) == nil, let reply = TicTacToe.reply(board) { board[reply] = "O" }
            defaults?.set(String(board), forKey: key)
        case "timer":
            guard parts.count > 1, let item = Int(parts[1]) else { return }
            let base = "mythos.widget.timer.\(id).\(item)"
            let t = timer(id, item)
            if parts.count > 2, parts[2] == "reset" {
                defaults?.removeObject(forKey: base + ".start")
                defaults?.removeObject(forKey: base + ".total")
            } else if let start = t.start {
                defaults?.set(t.total + Date().timeIntervalSince(start), forKey: base + ".total")
                defaults?.removeObject(forKey: base + ".start")
            } else {
                defaults?.set(Date().timeIntervalSince1970, forKey: base + ".start")
            }
        case "toggle":
            if parts.count > 1, let key = Int(parts[1]) { toggle(id, key) }
        case "count":
            guard parts.count > 2, let key = Int(parts[1]), let delta = Int(parts[2]) else { return }
            let start = all().first { $0.id == id }.flatMap { spec in
                spec.items.indices.contains(key) ? Int(spec.items[key].value ?? "") : nil
            } ?? 0
            defaults?.set(counter(id, key, start: start) + delta, forKey: "mythos.widget.counter.\(id).\(key)")
        case "move":
            guard parts.count > 1 else { return }
            var game = game(id)
            game.move(parts[1])
            saveGame(id, game)
        case "new":
            saveGame(id, .fresh(best: game(id).best))
        default:
            break
        }
    }

    /// Widgets, die erst in der Chat-Vorschau stehen (noch nicht gespeichert) – damit ihre Knöpfe dort schon gehen.
    static var pending: [String: WidgetSpec] = [:]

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
    /// Vom Widget vorab geladene Bilder (Widgets können selbst nichts nachladen).
    var images: [String: Data] = [:]
    /// Knopf im Widget: dort ein App-Intent (Aktion als Text, siehe WidgetControl), in der App ein normaler Knopf.
    var control: (String, AnyView) -> Check

    private var checks: Set<Int> { SharedStore.checks(spec.id) }

    private var gap: CGFloat { size == .small ? 5 : 7 }

    /// Platz unter der Kopfzeile (Widget-Innenmaße ohne Rand, etwas Reserve).
    private var budget: CGFloat {
        switch size {
        case .small: return 106
        case .medium: return 96
        case .large: return 286
        case .rectangular: return 30
        }
    }

    /// Geschätzte Höhe eines Elements – damit nur so viel ins Widget kommt, wie hineinpasst.
    private func estimate(_ item: WidgetItem) -> CGFloat {
        let small = size == .small, large = size == .large
        let rows = CGFloat(min((item.items ?? []).count, large ? 8 : 3))
        switch item.type {
        case "value", "number", "stat", "countdown": return item.label == nil ? 36 : 52
        case "clock": return 42
        case "date": return 40
        case "progress", "progress_date": return 28
        case "list": return max(1, rows) * 17
        case "checklist", "todo": return max(1, rows) * 19
        case "weather": return 40
        case "quote": return small ? 70 : 60
        case "rotate", "tip", "vocab": return (small ? 58 : 48) + (item.label == nil ? 0 : 14)
        case "symbol", "icon", "emoji": return 36
        case "counter", "zaehler", "zähler": return 40
        case "game", "2048": return small ? 112 : large ? 210 : 96
        case "buttons", "actions": return 30 + (item.label == nil ? 0 : 16)
        case "tictactoe", "tic-tac-toe", "ttt": return small ? 110 : large ? 176 : 96
        case "timer", "stopwatch", "stoppuhr": return 44
        case "image", "photo": return imageHeight + (item.label == nil ? 0 : 16)
        case "chart", "bars": return chartHeight + 14 + (item.label == nil ? 0 : 16)
        case "ask", "link", "frage": return small ? 0 : 30
        default: return (item.style == "headline" ? 22 : 18) * (large ? 2 : 1.6)
        }
    }

    private var imageHeight: CGFloat { size == .small ? 60 : size == .medium ? 64 : 130 }
    private var chartHeight: CGFloat { size == .small ? 34 : size == .medium ? 38 : 90 }

    /// Elemente auf Spalten verteilen: mittel nutzt bei Bedarf zwei Spalten, sonst eine; was nicht passt, fällt weg.
    private var packed: [[Int]] {
        let indices = spec.items.indices.filter { spec.items[$0].type != "title" && !(size == .small && ["ask", "link", "frage"].contains(spec.items[$0].type)) }
        let wide = indices.contains { ["game", "2048", "tictactoe", "tic-tac-toe", "ttt"].contains(spec.items[$0].type) }
        let columnCount = size == .medium && !wide ? 2 : 1
        var columns: [[Int]] = [[]]
        var used: CGFloat = 0
        for i in indices {
            let fit = estimate(spec.items[i])
            var cost = (columns[columns.count - 1].isEmpty ? 0 : gap) + fit
            if used + cost > budget, !columns[columns.count - 1].isEmpty, columns.count < columnCount {
                columns.append([])
                used = 0
                cost = fit
            }
            // Passt es nicht mehr, wird es weggelassen; ein einzelnes zu großes Element bekommt trotzdem seine Spalte.
            if used + cost <= budget || columns[columns.count - 1].isEmpty {
                columns[columns.count - 1].append(i)
                used += cost
            }
        }
        return columns.filter { !$0.isEmpty }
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
        } else if let program = spec.program {
            WidgetProgramView(spec: spec, code: program, size: size, now: now, control: control)
        } else {
            let columns = packed
            VStack(alignment: .leading, spacing: gap) {
                header
                HStack(alignment: .top, spacing: 12) {
                    ForEach(Array(columns.enumerated()), id: \.offset) { _, column in
                        VStack(alignment: .leading, spacing: gap) {
                            ForEach(column, id: \.self) { i in itemView(spec.items[i], index: i) }
                        }
                        .frame(maxWidth: .infinity, alignment: .topLeading)
                    }
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .foregroundStyle(spec.textColor)
            // Oben ausrichten und unten abschneiden – nie den Kopf verlieren.
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .clipped()
        }
    }

    private var title: String { fill(spec.items.first { $0.type == "title" }?.text) ?? spec.name }

    private var header: some View {
        HStack(spacing: 6) {
            Image(systemName: fill(spec.symbol) ?? "sparkles")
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
                Text(fill(item.value ?? item.text) ?? "–")
                    .font(.system(size: size == .small ? 30 : 34, weight: .bold, design: .rounded))
                    .foregroundStyle(Color(hex: item.color) ?? spec.textColor)
                    .minimumScaleFactor(0.5).lineLimit(1)
                if let label = fill(item.label) { Text(label).font(.caption).opacity(0.75).lineLimit(1) }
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
                        control(WidgetControl.toggle(key), AnyView(
                            Image(systemName: done ? "checkmark.circle.fill" : "circle")
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(spec.accent)
                        ))
                        Text(line).font(.caption).strikethrough(done).opacity(done ? 0.55 : 1).lineLimit(1)
                    }
                }
            }
        case "weather":
            weatherView(item)
        case "counter", "zaehler", "zähler":
            counterView(item, index: index)
        case "game", "2048":
            gameView
        case "buttons", "actions":
            buttonsView(item, index: index)
        case "tictactoe", "tic-tac-toe", "ttt":
            ticTacToeView(index: index)
        case "timer", "stopwatch", "stoppuhr":
            timerView(item, index: index)
        case "image", "photo":
            imageView(item)
        case "chart", "bars":
            chartView(item)
        case "ask", "link", "frage":
            askView(item)
        case "quote":
            VStack(alignment: .leading, spacing: 2) {
                Text("„\(item.text ?? "")“").font(.system(size: size == .small ? 13 : 15, weight: .medium, design: .serif)).italic().lineLimit(size == .small ? 4 : 5).minimumScaleFactor(0.8)
                if let author = item.author { Text("– " + author).font(.caption2).opacity(0.7) }
            }
        case "rotate", "tip", "vocab":
            if let current = WidgetSpec.rotating(item.items ?? [], item.every, now: now) {
                if current.hasPrefix("http") {
                    imageView(WidgetItem.image(current, label: item.label))
                } else {
                    Text(fill(current) ?? current)
                        .font(.system(size: size == .small ? 14 : 16, weight: .semibold, design: .rounded))
                        .lineLimit(size == .small ? 4 : 5).minimumScaleFactor(0.7)
                    if let label = fill(item.label) { Text(label).font(.caption2).opacity(0.7) }
                }
            }
        case "symbol", "icon", "emoji":
            if let s = fill(item.symbol) {
                Image(systemName: s).font(.system(size: 30, weight: .semibold)).foregroundStyle(Color(hex: fill(item.color)) ?? spec.accent)
            } else {
                Text(fill(item.text) ?? "✨").font(.system(size: 30))
            }
            if let label = fill(item.label) { Text(label).font(.caption).opacity(0.75).lineLimit(1) }
        default:
            Text(fill(item.text ?? item.value) ?? "")
                .font(textFont(item.style))
                .opacity(item.style == "caption" ? 0.75 : 1)
                .lineLimit(size == .large ? 6 : 3)
                .minimumScaleFactor(0.85)
        }
    }

    private func fill(_ s: String?) -> String? { spec.fill(s, now: now) }

    private func buttonsView(_ item: WidgetItem, index: Int) -> some View {
        let list = Array((item.buttons ?? []).prefix(size == .small ? 2 : 4).enumerated())
        return VStack(alignment: .leading, spacing: 4) {
            if let label = fill(item.label) { Text(label).font(.caption).opacity(0.75).lineLimit(1) }
            HStack(spacing: 6) {
                ForEach(list, id: \.offset) { j, b in
                    control("btn:\(index):\(j)", AnyView(
                        HStack(spacing: 4) {
                            if let symbol = b.symbol { Image(systemName: symbol) }
                            if let text = b.label, size != .small || b.symbol == nil { Text(text).lineLimit(1).minimumScaleFactor(0.7) }
                        }
                        .font(.system(size: 12, weight: .bold))
                        .padding(.horizontal, 9).padding(.vertical, 7)
                        .frame(maxWidth: .infinity)
                        .background(Color(hex: b.color) ?? spec.accent, in: Capsule())
                        .foregroundStyle(.black.opacity(0.78))
                    ))
                }
            }
        }
    }

    private func ticTacToeView(index: Int) -> some View {
        let board = Array(SharedStore.ticTacToe(spec.id, index))
        let result = TicTacToe.winner(board)
        let side: CGFloat = size == .small ? 34 : size == .medium ? 30 : 56
        return HStack(alignment: .center, spacing: 12) {
            VStack(spacing: 4) {
                ForEach(0..<3, id: \.self) { r in
                    HStack(spacing: 4) {
                        ForEach(0..<3, id: \.self) { c in
                            let i = r * 3 + c
                            control("ttt:\(index):\(i)", AnyView(
                                RoundedRectangle(cornerRadius: side * 0.2, style: .continuous)
                                    .fill(spec.textColor.opacity(0.12))
                                    .frame(width: side, height: side)
                                    .overlay {
                                        if board[i] != "-" {
                                            Image(systemName: board[i] == "X" ? "xmark" : "circle")
                                                .font(.system(size: side * 0.5, weight: .heavy))
                                                .foregroundStyle(board[i] == "X" ? spec.accent : spec.textColor)
                                        }
                                    }
                            ))
                        }
                    }
                }
            }
            if size != .small {
                VStack(alignment: .leading, spacing: 6) {
                    Text(result == "X" ? "Gewonnen! 🎉" : result == "O" ? "Verloren" : result == "=" ? "Unentschieden" : "Du bist ✕")
                        .font(.caption.weight(.bold))
                    control("ttt:\(index):new", AnyView(
                        Label("Neu", systemImage: "arrow.counterclockwise").font(.caption.weight(.bold))
                            .padding(.horizontal, 9).padding(.vertical, 5)
                            .background(spec.accent, in: Capsule()).foregroundStyle(.black.opacity(0.78))
                    ))
                }
            }
        }
    }

    private func timerView(_ item: WidgetItem, index: Int) -> some View {
        let t = SharedStore.timer(spec.id, index)
        return HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 0) {
                Group {
                    if let start = t.start {
                        // Läuft: iOS zählt im Widget selbst sekundengenau weiter.
                        Text(start.addingTimeInterval(-t.total), style: .timer)
                    } else {
                        Text(Duration.seconds(t.total).formatted(.time(pattern: t.total >= 3600 ? .hourMinuteSecond : .minuteSecond)))
                    }
                }
                .font(.system(size: size == .small ? 26 : 30, weight: .bold, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(t.start != nil ? spec.accent : spec.textColor)
                if let label = fill(item.label) { Text(label).font(.caption2).opacity(0.75).lineLimit(1) }
            }
            Spacer(minLength: 0)
            control("timer:\(index)", AnyView(roundIcon(t.start != nil ? "pause.fill" : "play.fill", side: 30)))
            if size != .small {
                control("timer:\(index):reset", AnyView(roundIcon("arrow.counterclockwise", side: 30)))
            }
        }
    }

    @ViewBuilder
    private func imageView(_ item: WidgetItem) -> some View {
        let height = imageHeight
        let link = item.items.flatMap { WidgetSpec.rotating($0, item.every, now: now) } ?? fill(item.url)
        Group {
            if let link, let data = images[link], let img = UIImage(data: data) {
                Image(uiImage: img).resizable().scaledToFill()
            } else if let url = link.flatMap(URL.init(string:)) {
                AsyncImage(url: url) { $0.resizable().scaledToFill() } placeholder: { spec.textColor.opacity(0.1) }
            } else {
                spec.textColor.opacity(0.1)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: height)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        if let label = fill(item.label) { Text(label).font(.caption).opacity(0.8).lineLimit(1) }
    }

    private func chartView(_ item: WidgetItem) -> some View {
        let values = Array((item.values ?? []).prefix(12))
        let top = max(values.max() ?? 1, 0.0001)
        let height = chartHeight
        return VStack(alignment: .leading, spacing: 4) {
            if let label = fill(item.label) { Text(label).font(.caption).opacity(0.75).lineLimit(1) }
            HStack(alignment: .bottom, spacing: 4) {
                ForEach(Array(values.enumerated()), id: \.offset) { i, v in
                    VStack(spacing: 2) {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .fill(i == values.count - 1 ? spec.accent : spec.accent.opacity(0.55))
                            .frame(height: max(4, height * v / top))
                        if let labels = item.labels, labels.indices.contains(i) {
                            Text(labels[i]).font(.system(size: 8, weight: .semibold)).opacity(0.7).lineLimit(1)
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
            }
            .frame(height: height + 12, alignment: .bottom)
        }
    }

    @ViewBuilder
    private func askView(_ item: WidgetItem) -> some View {
        let q = (item.prompt ?? item.text ?? "").addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
        if let url = URL(string: "mythosai://ask?q=" + q) {
            Link(destination: url) {
                Label(item.label ?? item.text ?? "Frag Mythos", systemImage: item.symbol ?? "sparkles")
                    .font(.system(size: 12, weight: .bold))
                    .lineLimit(1)
                    .padding(.horizontal, 10).padding(.vertical, 7)
                    .frame(maxWidth: .infinity)
                    .background(spec.textColor.opacity(0.14), in: Capsule())
            }
        }
    }

    private func counterView(_ item: WidgetItem, index: Int) -> some View {
        let value = SharedStore.counter(spec.id, index, start: Int(item.value ?? "") ?? 0)
        return HStack(spacing: 10) {
            control(WidgetControl.count(index, -1), AnyView(roundIcon("minus")))
            VStack(alignment: .leading, spacing: 0) {
                Text("\(value)").font(.system(size: size == .small ? 26 : 30, weight: .bold, design: .rounded))
                    .monospacedDigit().contentTransition(.numericText())
                if let label = item.label { Text(label).font(.caption2).opacity(0.75).lineLimit(1) }
            }
            .frame(minWidth: 40)
            control(WidgetControl.count(index, 1), AnyView(roundIcon("plus")))
        }
    }

    private func roundIcon(_ name: String, side: CGFloat = 28) -> some View {
        Image(systemName: name)
            .font(.system(size: side * 0.45, weight: .bold))
            .frame(width: side, height: side)
            .background(spec.accent.opacity(0.9), in: Circle())
            .foregroundStyle(.black.opacity(0.75))
    }

    private static func tileColor(_ v: Int) -> Color {
        switch v {
        case 0: return Color.white.opacity(0.08)
        case 2: return Color(red: 0.93, green: 0.89, blue: 0.85)
        case 4: return Color(red: 0.93, green: 0.88, blue: 0.78)
        case 8: return Color(red: 0.95, green: 0.69, blue: 0.47)
        case 16: return Color(red: 0.96, green: 0.58, blue: 0.39)
        case 32: return Color(red: 0.96, green: 0.49, blue: 0.37)
        case 64: return Color(red: 0.96, green: 0.37, blue: 0.23)
        case 128, 256: return Color(red: 0.93, green: 0.81, blue: 0.45)
        case 512, 1024: return Color(red: 0.93, green: 0.78, blue: 0.31)
        default: return Color(red: 0.93, green: 0.76, blue: 0.18)
        }
    }

    private func board(side: CGFloat, game: Game2048) -> some View {
        let gap: CGFloat = side * 0.03
        let cell = (side - gap * 5) / 4
        return VStack(spacing: gap) {
            ForEach(0..<4, id: \.self) { r in
                HStack(spacing: gap) {
                    ForEach(0..<4, id: \.self) { c in
                        let v = game.tiles[r * 4 + c]
                        RoundedRectangle(cornerRadius: cell * 0.14, style: .continuous)
                            .fill(Self.tileColor(v))
                            .frame(width: cell, height: cell)
                            .overlay {
                                if v > 0 {
                                    Text("\(v)")
                                        .font(.system(size: cell * (v >= 1000 ? 0.3 : v >= 100 ? 0.36 : 0.46), weight: .heavy, design: .rounded))
                                        .foregroundStyle(v <= 4 ? Color(red: 0.47, green: 0.43, blue: 0.4) : .white)
                                        .minimumScaleFactor(0.5)
                                }
                            }
                    }
                }
            }
        }
        .padding(gap)
        .background(Color.black.opacity(0.25), in: RoundedRectangle(cornerRadius: side * 0.05, style: .continuous))
        .overlay {
            if game.over {
                VStack(spacing: 6) {
                    Text("Game Over").font(.system(size: side * 0.1, weight: .heavy, design: .rounded))
                    control(WidgetControl.newGame, AnyView(
                        Text("Neues Spiel").font(.caption.weight(.bold)).padding(.horizontal, 10).padding(.vertical, 5)
                            .background(spec.accent, in: Capsule()).foregroundStyle(.black.opacity(0.8))
                    ))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(.black.opacity(0.55), in: RoundedRectangle(cornerRadius: side * 0.05, style: .continuous))
                .foregroundStyle(.white)
            }
        }
    }

    private func arrows(_ side: CGFloat) -> some View {
        VStack(spacing: 4) {
            control(WidgetControl.move("up"), AnyView(roundIcon("arrowtriangle.up.fill", side: side)))
            HStack(spacing: 4) {
                control(WidgetControl.move("left"), AnyView(roundIcon("arrowtriangle.left.fill", side: side)))
                control(WidgetControl.newGame, AnyView(
                    Image(systemName: "arrow.counterclockwise").font(.system(size: side * 0.4, weight: .bold))
                        .frame(width: side, height: side).opacity(0.7)
                ))
                control(WidgetControl.move("right"), AnyView(roundIcon("arrowtriangle.right.fill", side: side)))
            }
            control(WidgetControl.move("down"), AnyView(roundIcon("arrowtriangle.down.fill", side: side)))
        }
    }

    private func scoreItem(_ title: String, _ value: Int) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.system(size: 9, weight: .bold)).opacity(0.6)
            Text("\(value)").font(.system(size: 15, weight: .bold, design: .rounded)).monospacedDigit()
        }
    }

    @ViewBuilder
    private var gameView: some View {
        let game = SharedStore.game(spec.id)
        switch size {
        case .small:
            board(side: 112, game: game)
        case .medium:
            HStack(alignment: .center, spacing: 10) {
                board(side: 104, game: game)
                VStack(alignment: .leading, spacing: 6) {
                    scoreItem("PUNKTE", game.score)
                    scoreItem("REKORD", game.best)
                }
                Spacer(minLength: 0)
                arrows(28)
            }
        default:
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 14) {
                    scoreItem("PUNKTE", game.score)
                    scoreItem("REKORD", game.best)
                    if game.won { Text("2048! 🎉").font(.caption.weight(.bold)).foregroundStyle(spec.accent) }
                }
                HStack(alignment: .center, spacing: 8) {
                    board(side: 172, game: game)
                    arrows(30)
                }
            }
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
