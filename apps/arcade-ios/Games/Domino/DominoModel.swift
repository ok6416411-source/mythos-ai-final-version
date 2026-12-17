import SceneKit
import UIKit
import Observation
import simd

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
    /// SF-Symbol für Auswahl und Shop.
    var symbol: String {
        switch self {
        case .normal: return "square.split.1x2.fill"
        case .giant: return "rectangle.portrait.fill"
        case .bomb: return "burst.fill"
        case .rocket: return "flame.fill"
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
    /// Breite, Höhe, Dicke in Metern.
    var dims: SIMD3<Float> {
        switch self {
        case .normal: return SIMD3(0.52, 1.0, 0.17)
        case .giant: return SIMD3(0.95, 1.9, 0.32)
        case .bomb: return SIMD3(0.56, 1.05, 0.24)
        case .rocket: return SIMD3(0.5, 1.1, 0.24)
        }
    }
    var spacing: Float {
        switch self {
        case .normal: return 0.52
        case .giant: return 0.98
        case .bomb, .rocket: return 0.56
        }
    }
    var mass: CGFloat {
        switch self {
        case .normal: return 1
        case .giant: return 5
        case .bomb, .rocket: return 1.3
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

/// Domino-Gesicht (Punkte + Trennstrich), einmal pro Farbe gezeichnet.
enum DominoFace {
    private static var cache: [String: UIImage] = [:]

    static func image(_ base: UIColor, key: String, pipsSeed: Int) -> UIImage {
        let k = "\(key)-\(pipsSeed % 7)"
        if let i = cache[k] { return i }
        let w: CGFloat = 104, h: CGFloat = 200
        let img = UIGraphicsImageRenderer(size: CGSize(width: w, height: h)).image { ctx in
            let c = ctx.cgContext
            base.setFill()
            c.fill(CGRect(x: 0, y: 0, width: w, height: h))
            let ink = base.brightness < 0.45 ? UIColor(white: 1, alpha: 0.9) : UIColor(red: 0.12, green: 0.1, blue: 0.2, alpha: 0.85)
            c.setFillColor(ink.cgColor)
            c.fill(CGRect(x: 14, y: h / 2 - 3, width: w - 28, height: 6))
            let r: CGFloat = 9
            for half in 0..<2 {
                let pips = (pipsSeed * (half + 3) + half) % 6 + 1
                let cy = half == 0 ? h * 0.25 : h * 0.75
                let spots: [CGPoint]
                switch pips {
                case 1: spots = [CGPoint(x: w / 2, y: cy)]
                case 2: spots = [CGPoint(x: w * 0.3, y: cy - 22), CGPoint(x: w * 0.7, y: cy + 22)]
                case 3: spots = [CGPoint(x: w * 0.28, y: cy - 24), CGPoint(x: w / 2, y: cy), CGPoint(x: w * 0.72, y: cy + 24)]
                case 4: spots = [CGPoint(x: w * 0.3, y: cy - 22), CGPoint(x: w * 0.7, y: cy - 22), CGPoint(x: w * 0.3, y: cy + 22), CGPoint(x: w * 0.7, y: cy + 22)]
                case 5: spots = [CGPoint(x: w * 0.28, y: cy - 24), CGPoint(x: w * 0.72, y: cy - 24), CGPoint(x: w / 2, y: cy), CGPoint(x: w * 0.28, y: cy + 24), CGPoint(x: w * 0.72, y: cy + 24)]
                default: spots = [CGPoint(x: w * 0.3, y: cy - 26), CGPoint(x: w * 0.7, y: cy - 26), CGPoint(x: w * 0.3, y: cy), CGPoint(x: w * 0.7, y: cy), CGPoint(x: w * 0.3, y: cy + 26), CGPoint(x: w * 0.7, y: cy + 26)]
                }
                for p in spots { c.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2)) }
            }
        }
        cache[k] = img
        return img
    }
}

extension UIColor {
    var brightness: CGFloat {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        return 0.299 * r + 0.587 * g + 0.114 * b
    }
}

// MARK: - Welten

typealias PropMaker = (inout SeededRNG) -> SCNNode

struct DominoWorld {
    let name: String
    let symbol: String
    let skyTop: UIColor
    let skyBottom: UIColor
    let ground: UIColor
    let side: UIColor
    let base: UIColor
    let accent: UIColor
    let gravity: Float
    let props: [PropMaker]
    let decor: [PropMaker]

    static func pick(_ colors: [UIColor], _ rng: inout SeededRNG) -> UIColor {
        colors[Int(rng.next() % UInt64(colors.count))]
    }

    static let all: [DominoWorld] = [
        DominoWorld(name: "Stadt", symbol: "building.2.fill",
                    skyTop: Toy.rgb(0.42, 0.68, 1.0), skyBottom: Toy.rgb(0.86, 0.94, 1.0),
                    ground: Toy.rgb(0.72, 0.74, 0.8), side: Toy.rgb(0.52, 0.55, 0.66), base: Toy.rgb(0.55, 0.78, 0.45),
                    accent: Toy.rgb(1.0, 0.82, 0.3), gravity: -9.8,
                    props: [
                        { r in Props.house(pick([Toy.rgb(1, 0.85, 0.7), Toy.rgb(0.75, 0.88, 1), Toy.rgb(1, 0.75, 0.75)], &r), pick([Toy.rgb(0.9, 0.35, 0.3), Toy.rgb(0.35, 0.45, 0.75)], &r)) },
                        { r in Props.car(pick([Toy.rgb(1, 0.35, 0.35), Toy.rgb(0.3, 0.6, 1), Toy.rgb(1, 0.8, 0.2), Toy.rgb(0.4, 0.85, 0.5)], &r)) },
                        { r in Props.bus(pick([Toy.rgb(1, 0.75, 0.2), Toy.rgb(0.95, 0.35, 0.35)], &r)) },
                        { r in Props.person(pick([Toy.rgb(0.35, 0.55, 1), Toy.rgb(1, 0.45, 0.55), Toy.rgb(0.4, 0.8, 0.5)], &r)) },
                        { _ in Props.tree() },
                    ],
                    decor: [
                        { r in Props.tower(CGFloat(2 + Int(r.next() % 4)), pick([Toy.rgb(0.95, 0.9, 0.85), Toy.rgb(0.8, 0.86, 0.95), Toy.rgb(1, 0.82, 0.75)], &r)) },
                        { _ in Props.tree() },
                    ]),
        DominoWorld(name: "Bauernhof", symbol: "leaf.fill",
                    skyTop: Toy.rgb(1.0, 0.72, 0.5), skyBottom: Toy.rgb(1.0, 0.93, 0.78),
                    ground: Toy.rgb(0.55, 0.82, 0.42), side: Toy.rgb(0.62, 0.43, 0.3), base: Toy.rgb(0.45, 0.72, 0.35),
                    accent: Toy.rgb(0.95, 0.35, 0.3), gravity: -9.8,
                    props: [
                        { _ in Props.cow() }, { _ in Props.sheep() }, { _ in Props.hay() }, { _ in Props.tractor() }, { _ in Props.barn() },
                    ],
                    decor: [{ _ in Props.pine() }, { _ in Props.tree(Toy.rgb(0.5, 0.82, 0.35)) }, { _ in Props.hay() }]),
        DominoWorld(name: "Wüste", symbol: "sun.max.fill",
                    skyTop: Toy.rgb(1.0, 0.6, 0.38), skyBottom: Toy.rgb(1.0, 0.88, 0.62),
                    ground: Toy.rgb(0.98, 0.84, 0.58), side: Toy.rgb(0.88, 0.62, 0.38), base: Toy.rgb(0.95, 0.76, 0.5),
                    accent: Toy.rgb(0.35, 0.72, 0.45), gravity: -9.8,
                    props: [
                        { _ in Props.cactus() }, { _ in Props.rock(Toy.rgb(0.85, 0.55, 0.4)) },
                        { r in Props.tent(pick([Toy.rgb(1, 0.45, 0.35), Toy.rgb(0.4, 0.6, 1)], &r)) },
                        { r in Props.car(pick([Toy.rgb(0.95, 0.95, 0.9), Toy.rgb(0.4, 0.7, 0.9)], &r)) },
                    ],
                    decor: [{ _ in Props.cactus() }, { _ in Props.rock(Toy.rgb(0.9, 0.6, 0.42), size: 0.9) }]),
        DominoWorld(name: "Mond", symbol: "moon.stars.fill",
                    skyTop: Toy.rgb(0.06, 0.05, 0.2), skyBottom: Toy.rgb(0.3, 0.2, 0.55),
                    ground: Toy.rgb(0.8, 0.8, 0.88), side: Toy.rgb(0.52, 0.52, 0.64), base: Toy.rgb(0.6, 0.6, 0.72),
                    accent: Toy.rgb(0.4, 1.0, 0.75), gravity: -5.5,
                    props: [
                        { _ in Props.ufo() }, { _ in Props.astronaut() }, { _ in Props.satellite() }, { _ in Props.robot() },
                        { _ in Props.rocket() },
                    ],
                    decor: [{ _ in Props.crystal(Toy.rgb(0.5, 0.9, 1)) }, { _ in Props.rock(Toy.rgb(0.7, 0.7, 0.8), size: 0.8) }]),
        DominoWorld(name: "Dino-Zeit", symbol: "tortoise.fill",
                    skyTop: Toy.rgb(1.0, 0.55, 0.4), skyBottom: Toy.rgb(1.0, 0.85, 0.6),
                    ground: Toy.rgb(0.6, 0.8, 0.42), side: Toy.rgb(0.55, 0.38, 0.26), base: Toy.rgb(0.45, 0.65, 0.35),
                    accent: Toy.rgb(1.0, 0.6, 0.2), gravity: -9.8,
                    props: [{ _ in Props.dino() }, { _ in Props.egg() }, { _ in Props.palm() }, { _ in Props.rock(Toy.rgb(0.6, 0.5, 0.45)) }],
                    decor: [{ _ in Props.palm() }, { _ in Props.rock(Toy.rgb(0.55, 0.45, 0.4), size: 1.0) }]),
        DominoWorld(name: "Süßigkeiten", symbol: "birthday.cake.fill",
                    skyTop: Toy.rgb(1.0, 0.62, 0.85), skyBottom: Toy.rgb(1.0, 0.9, 0.96),
                    ground: Toy.rgb(1.0, 0.8, 0.88), side: Toy.rgb(0.55, 0.33, 0.24), base: Toy.rgb(0.75, 0.9, 1.0),
                    accent: Toy.rgb(0.45, 0.85, 1.0), gravity: -9.8,
                    props: [
                        { r in Props.lollipop(pick([Toy.rgb(1, 0.4, 0.6), Toy.rgb(0.5, 0.8, 1), Toy.rgb(1, 0.85, 0.3)], &r)) },
                        { r in Props.cupcake(pick([Toy.rgb(1, 0.75, 0.85), Toy.rgb(0.8, 0.95, 0.85), Toy.rgb(0.85, 0.8, 1)], &r)) },
                        { r in Props.donut(pick([Toy.rgb(1, 0.55, 0.75), Toy.rgb(0.55, 0.35, 0.25)], &r)) },
                        { r in Props.crate(pick([Toy.rgb(1, 0.6, 0.75), Toy.rgb(0.6, 0.85, 1)], &r)) },
                    ],
                    decor: [{ r in Props.lollipop(pick([Toy.rgb(1, 0.4, 0.6), Toy.rgb(0.6, 0.9, 0.5)], &r)) }, { r in Props.cupcake(pick([Toy.rgb(1, 0.8, 0.9)], &r)) }]),
        DominoWorld(name: "Weltall", symbol: "sparkles",
                    skyTop: Toy.rgb(0.02, 0.02, 0.1), skyBottom: Toy.rgb(0.22, 0.08, 0.42),
                    ground: Toy.rgb(0.6, 0.45, 0.95), side: Toy.rgb(0.32, 0.2, 0.58), base: Toy.rgb(0.2, 0.12, 0.38),
                    accent: Toy.rgb(1.0, 0.55, 0.9), gravity: -4.5,
                    props: [
                        { r in Props.planet(pick([Toy.rgb(1, 0.6, 0.35), Toy.rgb(0.45, 0.75, 1), Toy.rgb(0.7, 1, 0.6)], &r)) },
                        { _ in Props.ufo() }, { r in Props.crystal(pick([Toy.rgb(1, 0.5, 0.9), Toy.rgb(0.5, 0.95, 1)], &r)) },
                        { _ in Props.satellite() }, { _ in Props.robot() },
                    ],
                    decor: [{ r in Props.crystal(pick([Toy.rgb(1, 0.5, 0.9), Toy.rgb(0.5, 0.95, 1)], &r)) }, { _ in Props.planet(Toy.rgb(1, 0.75, 0.4)) }]),
    ]
}

// MARK: - Level (läuft in -z-Richtung, Breite x ∈ -5 … 5)

struct DominoPlatform {
    var z0: Float   // vorne (näher an der Kamera)
    var z1: Float   // hinten
    var y: Float
}

struct DominoWall {
    var x0: Float
    var x1: Float
    var z: Float
    var y: Float
    var h: Float
}

enum DominoTargetKind { case prop(Int), crate, crown }

struct DominoTarget {
    var kind: DominoTargetKind
    var x: Float
    var z: Float
    var y: Float
    var scale: Float
    var yaw: Float
    var value: Int
    var seed: UInt64
}

struct DominoLevel {
    static let halfWidth: Float = 5

    let number: Int
    let world: DominoWorld
    let platforms: [DominoPlatform]
    let walls: [DominoWall]
    let targets: [DominoTarget]
    let budget: Int
    let length: Float

    var baseY: Float { (platforms.map(\.y).min() ?? 0) - 1.6 }
    var endZ: Float { platforms.last?.z1 ?? -40 }

    func groundY(_ x: Float, _ z: Float) -> Float? {
        guard abs(x) <= Self.halfWidth - 0.25 else { return nil }
        for p in platforms where z <= p.z0 && z >= p.z1 { return p.y }
        return nil
    }

    /// Endlos: jedes Level wird aus seiner Nummer erzeugt, gleiche Nummer = gleiche Welt.
    static func make(_ n: Int) -> DominoLevel {
        let n = max(1, n)
        var rng = SeededRNG(seed: UInt64(n) &* 7919 &+ 17)
        let world = DominoWorld.all[((n - 1) / 4) % DominoWorld.all.count]
        let length = min(150, 34 + Float(n) * 3)
        var plats = [DominoPlatform(z0: 7, z1: -7, y: 0)]
        var z: Float = -7, y: Float = 0
        let ups: [Float] = n < 3 ? [0] : n < 6 ? [0, 0, 0.35, -0.5] : [0, 0.35, -0.5, -0.9, 0.35, -0.5]
        while z > -length {
            let len = Float(8 + Int(rng.next() % 6))
            var dy = ups[Int(rng.next() % UInt64(ups.count))]
            if y + dy > 1.6 || y + dy < -2.4 { dy = -dy }
            y += dy
            let z1 = max(z - len, -length - 8)
            plats.append(DominoPlatform(z0: z, z1: z1, y: y))
            z = z1
        }

        var targets: [DominoTarget] = []
        var walls: [DominoWall] = []
        func rand(_ lo: Float, _ hi: Float) -> Float { lo + (hi - lo) * Float(rng.next() % 10_000) / 10_000 }

        for (i, p) in plats.enumerated() where i > 0 {
            var cz = p.z0 - 2
            // Ab Level 6 manchmal eine Mauer quer über die Bahn – mit Lücke auf einer Seite
            if n >= 6, rng.next() % 3 == 0, p.z0 - p.z1 > 9 {
                let gapLeft = rng.next() % 2 == 0
                let wz = p.z0 - 3
                walls.append(DominoWall(x0: gapLeft ? -1.6 : -5, x1: gapLeft ? 5 : 1.6, z: wz, y: p.y, h: 1.1))
                cz = wz - 2.2
            }
            let clusters = p.z0 - p.z1 > 11 ? 3 : 2
            for _ in 0..<clusters {
                guard cz > p.z1 + 1.5 else { break }
                let x = rand(-3.4, 3.4)
                switch rng.next() % 10 {
                case 0...4: // ein großes Ziel
                    let k = Int(rng.next() % UInt64(world.props.count))
                    let sc = rand(1.15, 1.6)
                    targets.append(DominoTarget(kind: .prop(k), x: x, z: cz, y: p.y, scale: sc, yaw: rand(-0.6, 0.6), value: Int(sc * 14), seed: rng.next()))
                case 5...7: // Kistenpyramide
                    let rows = n > 8 ? 3 : 2
                    for row in 0..<rows {
                        for k in 0..<(rows - row) {
                            let off = (Float(k) - Float(rows - row - 1) / 2) * 0.74
                            targets.append(DominoTarget(kind: .crate, x: x + off, z: cz, y: p.y + Float(row) * 0.71,
                                                        scale: 1, yaw: 0, value: 6, seed: rng.next()))
                        }
                    }
                default: // Reihe aus kleinen Figuren
                    let k = Int(rng.next() % UInt64(world.props.count))
                    for j in 0..<3 {
                        targets.append(DominoTarget(kind: .prop(k), x: max(-4, min(4, x + Float(j - 1) * 1.1)), z: cz - Float(j) * 0.4, y: p.y,
                                                    scale: 0.85, yaw: rand(-0.4, 0.4), value: 8, seed: rng.next()))
                    }
                }
                cz -= rand(3.2, 4.6)
            }
        }
        // Krone ganz hinten: 100 Bonuspunkte
        if let last = plats.last {
            targets.append(DominoTarget(kind: .crown, x: 0, z: (last.z0 + last.z1) / 2, y: last.y, scale: 1.3, yaw: 0, value: 100, seed: 1))
        }
        let budget = Int(length / 0.52 * 0.95) + 12
        return DominoLevel(number: n, world: world, platforms: plats, walls: walls, targets: targets, budget: budget, length: length)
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
