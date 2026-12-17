import SpriteKit
import UIKit
import Observation

// MARK: - Steine & Skins

enum DominoKind: String, CaseIterable, Codable, Identifiable {
    case normal, giant, bomb, rocket
    var id: String { rawValue }
    var title: String {
        switch self {
        case .normal: return "Domino"
        case .giant: return "Riese"
        case .bomb: return "Bombe"
        case .rocket: return "Rakete"
        }
    }
    var emoji: String {
        switch self {
        case .normal: return "🁢"
        case .giant: return "🗿"
        case .bomb: return "💣"
        case .rocket: return "🚀"
        }
    }
    var info: String {
        switch self {
        case .normal: return "Der Klassiker."
        case .giant: return "Doppelt so groß – reißt alles mit."
        case .bomb: return "Explodiert, sobald sie kippt."
        case .rocket: return "Zündet beim Kippen und fliegt los."
        }
    }
    var size: CGSize {
        switch self {
        case .normal: return CGSize(width: 12, height: 48)
        case .giant: return CGSize(width: 22, height: 92)
        case .bomb: return CGSize(width: 15, height: 50)
        case .rocket: return CGSize(width: 15, height: 52)
        }
    }
    var spacing: CGFloat {
        switch self {
        case .normal: return 20
        case .giant: return 38
        case .bomb, .rocket: return 22
        }
    }
    /// Wie viele Steine aus dem Vorrat ein Stück kostet.
    var cost: Int {
        switch self {
        case .normal: return 1
        case .giant: return 3
        case .bomb: return 4
        case .rocket: return 5
        }
    }
    var price: Int {
        switch self {
        case .normal: return 0
        case .giant: return 150
        case .bomb: return 350
        case .rocket: return 700
        }
    }
}

enum DominoSkin: String, CaseIterable, Codable, Identifiable {
    case wood, neon, candy, gold, rainbow
    var id: String { rawValue }
    var title: String {
        switch self {
        case .wood: return "Elfenbein"
        case .neon: return "Neon"
        case .candy: return "Bonbon"
        case .gold: return "Gold"
        case .rainbow: return "Regenbogen"
        }
    }
    var price: Int {
        switch self {
        case .wood: return 0
        case .neon: return 250
        case .candy: return 500
        case .gold: return 1200
        case .rainbow: return 2500
        }
    }
    func color(_ index: Int) -> UIColor {
        switch self {
        case .wood: return UIColor(red: 1.0, green: 0.97, blue: 0.90, alpha: 1)
        case .neon: return UIColor(red: 0.25, green: 1.0, blue: 0.85, alpha: 1)
        case .candy: return index % 2 == 0 ? UIColor(red: 1.0, green: 0.55, blue: 0.75, alpha: 1) : UIColor(red: 0.6, green: 0.85, blue: 1.0, alpha: 1)
        case .gold: return UIColor(red: 1.0, green: 0.80, blue: 0.25, alpha: 1)
        case .rainbow: return UIColor(hue: CGFloat(index % 12) / 12, saturation: 0.65, brightness: 1, alpha: 1)
        }
    }
    func key(_ index: Int) -> String {
        switch self {
        case .candy: return "\(rawValue)\(index % 2)"
        case .rainbow: return "\(rawValue)\(index % 12)"
        default: return rawValue
        }
    }
}

extension Tex {
    static func domino(_ kind: DominoKind, color: UIColor, key: String) -> SKTexture {
        let k = "d-\(kind.rawValue)-\(key)"
        if let t = cache[k] { return t }
        let size = kind.size
        let scale: CGFloat = 3
        let w = size.width * scale, h = size.height * scale
        let img = UIGraphicsImageRenderer(size: CGSize(width: w, height: h)).image { ctx in
            let c = ctx.cgContext
            let rect = CGRect(x: 2, y: 2, width: w - 4, height: h - 4)
            let fill: UIColor
            switch kind {
            case .bomb: fill = UIColor(red: 0.22, green: 0.18, blue: 0.24, alpha: 1)
            case .rocket: fill = UIColor(red: 0.93, green: 0.95, blue: 1.0, alpha: 1)
            default: fill = color
            }
            let path = UIBezierPath(roundedRect: rect, cornerRadius: w * 0.22)
            fill.setFill(); path.fill()
            UIColor(white: 0.08, alpha: 0.9).setStroke()
            path.lineWidth = 4; path.stroke()
            c.setFillColor(UIColor(white: 1, alpha: 0.35).cgColor)
            c.fill(CGRect(x: 7, y: 7, width: w * 0.2, height: h - 14))
            switch kind {
            case .bomb, .rocket:
                let e = kind == .bomb ? "💣" : "🚀"
                let s = NSAttributedString(string: e, attributes: [.font: UIFont.systemFont(ofSize: w * 0.78)])
                let b = s.size()
                s.draw(at: CGPoint(x: (w - b.width) / 2, y: h * 0.5 - b.height / 2))
            default:
                c.setFillColor(UIColor(white: 0.08, alpha: 0.85).cgColor)
                c.fill(CGRect(x: 6, y: h / 2 - 2, width: w - 12, height: 4))
                let r = w * 0.16
                for cy in [h * 0.25, h * 0.75] {
                    c.fillEllipse(in: CGRect(x: w / 2 - r, y: cy - r, width: r * 2, height: r * 2))
                }
            }
        }
        let t = SKTexture(image: img)
        cache[k] = t
        return t
    }
}

// MARK: - Welten

struct DominoWorld {
    let name: String
    let skyTop: UIColor
    let skyBottom: UIColor
    let ground: UIColor
    let groundEdge: UIColor
    let items: [String]
    let gravity: CGFloat

    static let all: [DominoWorld] = [
        DominoWorld(name: "Stadt", skyTop: UIColor(red: 0.35, green: 0.62, blue: 1.0, alpha: 1), skyBottom: UIColor(red: 0.75, green: 0.90, blue: 1.0, alpha: 1),
                    ground: UIColor(red: 0.35, green: 0.36, blue: 0.42, alpha: 1), groundEdge: UIColor(red: 0.2, green: 0.2, blue: 0.25, alpha: 1),
                    items: ["🏠", "🏢", "🚗", "🚕", "🚌", "🧍", "🌳", "🏪", "🛵"], gravity: -9.8),
        DominoWorld(name: "Bauernhof", skyTop: UIColor(red: 1.0, green: 0.75, blue: 0.45, alpha: 1), skyBottom: UIColor(red: 1.0, green: 0.92, blue: 0.70, alpha: 1),
                    ground: UIColor(red: 0.42, green: 0.70, blue: 0.30, alpha: 1), groundEdge: UIColor(red: 0.30, green: 0.50, blue: 0.20, alpha: 1),
                    items: ["🐄", "🐖", "🐑", "🚜", "🐔", "🏡", "🌻", "🐴"], gravity: -9.8),
        DominoWorld(name: "Wüste", skyTop: UIColor(red: 1.0, green: 0.55, blue: 0.30, alpha: 1), skyBottom: UIColor(red: 1.0, green: 0.85, blue: 0.55, alpha: 1),
                    ground: UIColor(red: 0.92, green: 0.72, blue: 0.40, alpha: 1), groundEdge: UIColor(red: 0.75, green: 0.52, blue: 0.25, alpha: 1),
                    items: ["🌵", "🐫", "🦂", "⛺", "🚙", "🏺", "🦎"], gravity: -9.8),
        DominoWorld(name: "Mond", skyTop: UIColor(red: 0.04, green: 0.03, blue: 0.15, alpha: 1), skyBottom: UIColor(red: 0.18, green: 0.12, blue: 0.40, alpha: 1),
                    ground: UIColor(red: 0.62, green: 0.62, blue: 0.70, alpha: 1), groundEdge: UIColor(red: 0.40, green: 0.40, blue: 0.48, alpha: 1),
                    items: ["🛸", "👽", "🚀", "🛰️", "🤖", "👾"], gravity: -4.5),
        DominoWorld(name: "Dino-Zeit", skyTop: UIColor(red: 0.95, green: 0.45, blue: 0.30, alpha: 1), skyBottom: UIColor(red: 1.0, green: 0.78, blue: 0.50, alpha: 1),
                    ground: UIColor(red: 0.45, green: 0.32, blue: 0.22, alpha: 1), groundEdge: UIColor(red: 0.30, green: 0.20, blue: 0.12, alpha: 1),
                    items: ["🦖", "🦕", "🌴", "🥚", "🦴", "🐊"], gravity: -9.8),
        DominoWorld(name: "Süßigkeiten", skyTop: UIColor(red: 1.0, green: 0.60, blue: 0.85, alpha: 1), skyBottom: UIColor(red: 1.0, green: 0.88, blue: 0.95, alpha: 1),
                    ground: UIColor(red: 0.55, green: 0.35, blue: 0.25, alpha: 1), groundEdge: UIColor(red: 0.95, green: 0.95, blue: 1.0, alpha: 1),
                    items: ["🍭", "🧁", "🍩", "🍬", "🎂", "🍫", "🍦"], gravity: -9.8),
        DominoWorld(name: "Weltall", skyTop: UIColor(red: 0.0, green: 0.0, blue: 0.05, alpha: 1), skyBottom: UIColor(red: 0.10, green: 0.02, blue: 0.25, alpha: 1),
                    ground: UIColor(red: 0.30, green: 0.18, blue: 0.55, alpha: 1), groundEdge: UIColor(red: 0.85, green: 0.45, blue: 1.0, alpha: 1),
                    items: ["🪐", "☄️", "🌍", "🛸", "👨‍🚀", "🌟"], gravity: -3.0),
    ]
}

// MARK: - Level

struct DominoItem {
    var emoji: String
    var x: CGFloat
    var baseY: CGFloat
    var size: CGFloat
    var value: Int
    var gold = false
}

struct DominoLevel {
    let number: Int
    let world: DominoWorld
    let width: CGFloat
    let ground: [CGPoint]
    let walls: [CGRect]
    let items: [DominoItem]
    let budget: Int
    let maxHeight: CGFloat

    /// Endlos: jedes Level wird aus seiner Nummer erzeugt, gleiche Nummer = gleiche Welt.
    static func make(_ n: Int) -> DominoLevel {
        var rng = SeededRNG(seed: UInt64(max(1, n)) &* 7919 &+ 17)
        let world = DominoWorld.all[((max(1, n) - 1) / 4) % DominoWorld.all.count]
        let width = min(2800, 1000 + CGFloat(n) * 55)
        var pts: [CGPoint] = [CGPoint(x: -400, y: 0), CGPoint(x: 280, y: 0)]
        var flats: [(x0: CGFloat, x1: CGFloat, y: CGFloat)] = []
        var walls: [CGRect] = []
        var x: CGFloat = 280, y: CGFloat = 0, top: CGFloat = 0
        let steps: [CGFloat] = n < 3 ? [0] : n < 6 ? [0, 0, 40, -40] : [0, 40, -40, 70, -70, 110]
        while x < width {
            let len = CGFloat(Int.random(in: 240...420, using: &rng))
            var dy = steps.randomElement(using: &rng) ?? 0
            if y + dy > 220 || y + dy < -140 { dy = -dy }
            if dy != 0 { y += dy; pts.append(CGPoint(x: x, y: y)) }
            let x1 = min(x + len, width + 200)
            pts.append(CGPoint(x: x1, y: y))
            flats.append((x + 30, x1 - 30, y))
            top = max(top, y)
            x = x1
        }
        pts.append(CGPoint(x: width + 400, y: y))

        var items: [DominoItem] = []
        let emojis = world.items
        for (i, f) in flats.enumerated() {
            var cx = f.x0 + 20
            // Ab Level 6 manchmal eine Mauer, über die man drüber bauen muss
            if n >= 6, i > 0, Int.random(in: 0..<4, using: &rng) == 0, f.x1 - f.x0 > 220 {
                let h = CGFloat(Int.random(in: 70...130, using: &rng))
                let wx = f.x0 + (f.x1 - f.x0) * 0.35
                walls.append(CGRect(x: wx, y: f.y, width: 34, height: h))
                top = max(top, f.y + h)
                cx = wx + 70
            }
            let clusters = f.x1 - f.x0 > 320 ? 3 : 2
            for _ in 0..<clusters {
                guard cx < f.x1 - 40 else { break }
                cx += CGFloat(Int.random(in: 40...110, using: &rng))
                guard cx < f.x1 - 30 else { break }
                let e = emojis.randomElement(using: &rng) ?? "📦"
                switch Int.random(in: 0..<10, using: &rng) {
                case 0...4: // einzelnes, großes Ziel
                    let s = CGFloat(Int.random(in: 50...78, using: &rng))
                    items.append(DominoItem(emoji: e, x: cx, baseY: f.y, size: s, value: Int(s / 3)))
                    cx += s
                case 5...7: // Turm
                    let s = CGFloat(Int.random(in: 38...48, using: &rng))
                    let count = Int.random(in: 2...(n > 8 ? 5 : 3), using: &rng)
                    for k in 0..<count {
                        items.append(DominoItem(emoji: e, x: cx, baseY: f.y + CGFloat(k) * s * 0.92, size: s, value: 12))
                    }
                    top = max(top, f.y + CGFloat(count) * s)
                    cx += s
                default: // Reihe
                    let s: CGFloat = 40
                    for k in 0..<3 {
                        items.append(DominoItem(emoji: e, x: cx + CGFloat(k) * 34, baseY: f.y, size: s, value: 8))
                    }
                    cx += 110
                }
            }
        }
        // Krone ganz hinten: 100 Bonuspunkte
        if let last = flats.last {
            items.append(DominoItem(emoji: "👑", x: (last.x0 + last.x1) / 2, baseY: last.y, size: 44, value: 100, gold: true))
        }
        let budget = Int(width / 20 * 0.78) + 8
        return DominoLevel(number: n, world: world, width: width, ground: pts, walls: walls, items: items, budget: budget, maxHeight: top + 160)
    }
}

// MARK: - Spielzustand für die Oberfläche

enum DominoPhase { case build, running, done }

struct DominoResult {
    let level: Int
    let score: Int
    let toppled: Int
    let total: Int
    let stars: Int
    let coins: Int
    var percent: Int { total == 0 ? 0 : Int((Double(toppled) / Double(total) * 100).rounded()) }
}

@MainActor
@Observable
final class DominoGame {
    var phase: DominoPhase = .build
    var left = 0
    var budget = 0
    var placed = 0
    var score = 0
    var combo = 1
    var toppled = 0
    var total = 0
    var kind: DominoKind = .normal
    var result: DominoResult?
    var hint: String?
    var flash: String?
}

// MARK: - Spielstand (eigener Speicher, damit das Spiel später einzeln erscheinen kann)

struct DominoSave: Codable {
    var level = 1
    var coins = 0
    var stars: [String: Int] = [:]
    var best: [String: Int] = [:]
    var owned: [String] = [DominoKind.normal.rawValue]
    var skins: [String] = [DominoSkin.wood.rawValue]
    var skin = DominoSkin.wood.rawValue
    var toppledTotal = 0
    var runs = 0

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func v<T: Decodable>(_ k: CodingKeys, _ d: T) -> T { ((try? c.decodeIfPresent(T.self, forKey: k)) ?? nil) ?? d }
        let b = DominoSave()
        level = v(.level, b.level)
        coins = v(.coins, b.coins)
        stars = v(.stars, b.stars)
        best = v(.best, b.best)
        owned = v(.owned, b.owned)
        skins = v(.skins, b.skins)
        skin = v(.skin, b.skin)
        toppledTotal = v(.toppledTotal, b.toppledTotal)
        runs = v(.runs, b.runs)
    }
}

@MainActor
@Observable
final class DominoStore {
    var s: DominoSave
    private static let key = "domino.save.v1"

    init() {
        s = UserDefaults.standard.data(forKey: Self.key).flatMap { try? JSONDecoder().decode(DominoSave.self, from: $0) } ?? DominoSave()
    }

    func save() {
        if let d = try? JSONEncoder().encode(s) { UserDefaults.standard.set(d, forKey: Self.key) }
    }

    var totalStars: Int { s.stars.values.reduce(0, +) }
    func stars(_ level: Int) -> Int { s.stars[String(level)] ?? 0 }
    func best(_ level: Int) -> Int { s.best[String(level)] ?? 0 }
    func owns(_ k: DominoKind) -> Bool { s.owned.contains(k.rawValue) }
    func owns(_ k: DominoSkin) -> Bool { s.skins.contains(k.rawValue) }
    var skin: DominoSkin { DominoSkin(rawValue: s.skin) ?? .wood }
    var ownedKinds: [DominoKind] { DominoKind.allCases.filter { owns($0) } }

    @discardableResult
    func buy(_ k: DominoKind) -> Bool {
        guard !owns(k), s.coins >= k.price else { return false }
        s.coins -= k.price
        s.owned.append(k.rawValue)
        save()
        return true
    }

    @discardableResult
    func choose(_ k: DominoSkin) -> Bool {
        if !owns(k) {
            guard s.coins >= k.price else { return false }
            s.coins -= k.price
            s.skins.append(k.rawValue)
        }
        s.skin = k.rawValue
        save()
        return true
    }

    func record(_ r: DominoResult) {
        let key = String(r.level)
        s.coins += r.coins
        s.toppledTotal += r.toppled
        s.runs += 1
        s.stars[key] = max(s.stars[key] ?? 0, r.stars)
        s.best[key] = max(s.best[key] ?? 0, r.score)
        if r.stars > 0 && r.level >= s.level { s.level = r.level + 1 }
        save()
    }
}
