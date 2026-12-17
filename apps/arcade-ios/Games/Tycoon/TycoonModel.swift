import Foundation
import Observation

// MARK: - Stationen & Planeten

struct StationKind {
    let name: String
    let symbol: String
    let product: String
    let cycle: Double      // Sekunden pro Durchlauf
    let perLevel: Double   // Menge pro Durchlauf je Stufe
    let baseCost: Double

    static let all: [StationKind] = [
        StationKind(name: "Erzmine", symbol: "hammer.fill", product: "Erz", cycle: 2.0, perLevel: 1, baseCost: 5),
        StationKind(name: "Schmelze", symbol: "flame.fill", product: "Stahl", cycle: 2.5, perLevel: 1.5, baseCost: 20),
        StationKind(name: "Werkstatt", symbol: "gearshape.2.fill", product: "Bauteile", cycle: 2.5, perLevel: 2, baseCost: 80),
        StationKind(name: "Montagehalle", symbol: "wrench.and.screwdriver.fill", product: "Raketen", cycle: 3.0, perLevel: 3, baseCost: 320),
        StationKind(name: "Startrampe", symbol: "airplane.departure", product: "Starts", cycle: 4.0, perLevel: 6, baseCost: 1280),
    ]
}

struct Planet {
    let name: String
    let color: (Double, Double, Double)
    let ring: Bool
    let mult: Double
    let cost: Double
    let sky: (Double, Double, Double)

    private static let base: [Planet] = [
        Planet(name: "Mond", color: (0.85, 0.85, 0.9), ring: false, mult: 1, cost: 0, sky: (0.10, 0.12, 0.30)),
        Planet(name: "Mars", color: (0.95, 0.45, 0.3), ring: false, mult: 5, cost: 500, sky: (0.35, 0.10, 0.12)),
        Planet(name: "Jupiter", color: (0.95, 0.7, 0.45), ring: false, mult: 25, cost: 10_000, sky: (0.30, 0.18, 0.08)),
        Planet(name: "Saturn", color: (0.98, 0.85, 0.55), ring: true, mult: 120, cost: 250_000, sky: (0.25, 0.20, 0.10)),
        Planet(name: "Neptun", color: (0.35, 0.55, 1.0), ring: false, mult: 600, cost: 6e6, sky: (0.05, 0.12, 0.35)),
        Planet(name: "Proxima b", color: (0.35, 0.85, 0.6), ring: false, mult: 3_000, cost: 1.5e8, sky: (0.05, 0.22, 0.20)),
        Planet(name: "Andromeda", color: (0.85, 0.45, 1.0), ring: true, mult: 15_000, cost: 4e9, sky: (0.20, 0.05, 0.30)),
    ]

    private static func hsv(_ h: Double) -> (Double, Double, Double) {
        let i = Int(h * 6) % 6, f = h * 6 - Double(Int(h * 6)), v = 1.0, s = 0.55
        let p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s)
        switch i {
        case 0: return (v, t, p)
        case 1: return (q, v, p)
        case 2: return (p, v, t)
        case 3: return (p, q, v)
        case 4: return (t, p, v)
        default: return (v, p, q)
        }
    }

    /// Endlos: Nach Andromeda geht es in immer fernere Sektoren.
    static func at(_ i: Int) -> Planet {
        if i < base.count { return base[i] }
        let k = Double(i - base.count + 1)
        let last = base[base.count - 1]
        let hue = Double((i * 37) % 100) / 100
        let c = Self.hsv(hue)
        return Planet(name: "Sektor \(i - base.count + 1)", color: c, ring: i % 2 == 0,
                      mult: last.mult * pow(5, k), cost: last.cost * pow(25, k), sky: (0.08 + 0.03 * Double(i % 4), 0.04, 0.22))
    }
}

// MARK: - Spielstand

struct TycoonSave: Codable {
    var money: Double = 15
    var earnedRun: Double = 0
    var earnedAll: Double = 0
    var levels: [Int] = [1, 1, 1, 1, 1]
    var buffers: [Double] = [0, 0, 0, 0]
    var planet = 0
    var unlocked = 0
    var dust = 0
    var launches = 0
    var lastSeen = Date()
    var boostUntil = Date.distantPast
    var boostReady = Date.distantPast

    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func v<T: Decodable>(_ k: CodingKeys, _ d: T) -> T { ((try? c.decodeIfPresent(T.self, forKey: k)) ?? nil) ?? d }
        let b = TycoonSave()
        money = v(.money, b.money)
        earnedRun = v(.earnedRun, b.earnedRun)
        earnedAll = v(.earnedAll, b.earnedAll)
        levels = v(.levels, b.levels)
        buffers = v(.buffers, b.buffers)
        planet = v(.planet, b.planet)
        unlocked = v(.unlocked, b.unlocked)
        dust = v(.dust, b.dust)
        launches = v(.launches, b.launches)
        lastSeen = v(.lastSeen, b.lastSeen)
        boostUntil = v(.boostUntil, b.boostUntil)
        boostReady = v(.boostReady, b.boostReady)
        if levels.count < 5 { levels += Array(repeating: 1, count: 5 - levels.count) }
        if buffers.count < 4 { buffers += Array(repeating: 0, count: 4 - buffers.count) }
    }
}

struct Meteor: Identifiable, Equatable {
    let id = UUID()
    let y: Double
    let reward: Double
}

struct LaunchEvent: Identifiable, Equatable {
    let id = UUID()
    let rockets: Int
    let value: Double
}

enum BuyAmount: String, CaseIterable, Identifiable {
    case one = "×1", ten = "×10", max = "Max"
    var id: String { rawValue }
}

// MARK: - Spiel

@MainActor
@Observable
final class TycoonGame {
    var s: TycoonSave
    var progress: [Double] = [0, 0, 0, 0, 0]
    var waiting: [Bool] = [false, false, false, false, false]
    var launchesShown: [LaunchEvent] = []
    var meteor: Meteor?
    var offlineGain: Double?
    var toast: String?
    var buy: BuyAmount = .one

    private static let key = "tycoon.save.v1"
    private var nextMeteor = Date().addingTimeInterval(40)
    private var saveTimer: Double = 0

    init() {
        s = UserDefaults.standard.data(forKey: Self.key).flatMap { try? JSONDecoder().decode(TycoonSave.self, from: $0) } ?? TycoonSave()
        applyOffline()
    }

    func save() {
        s.lastSeen = Date()
        if let d = try? JSONEncoder().encode(s) { UserDefaults.standard.set(d, forKey: Self.key) }
    }

    // MARK: Werte

    var planet: Planet { Planet.at(s.planet) }
    var nextPlanet: Planet { Planet.at(s.unlocked + 1) }
    var boosting: Bool { s.boostUntil > Date() }
    var boostReady: Bool { s.boostReady <= Date() }

    func speedMult(_ i: Int) -> Double {
        let l = s.levels[i]
        var m = 1.0
        for step in [25, 50, 100, 200, 400, 800] where l >= step { m *= 2 }
        return m
    }

    func nextMilestone(_ i: Int) -> Int? { [25, 50, 100, 200, 400, 800].first { $0 > s.levels[i] } }

    func cycle(_ i: Int) -> Double { StationKind.all[i].cycle / speedMult(i) }
    func batch(_ i: Int) -> Double { StationKind.all[i].perLevel * Double(s.levels[i]) }
    func throughput(_ i: Int) -> Double { batch(i) / cycle(i) }

    var rocketValue: Double { 2 * planet.mult * (1 + 0.1 * Double(s.dust)) * (boosting ? 2 : 1) }

    /// Langsamste Station – dort lohnt sich das Ausbauen am meisten.
    var bottleneck: Int {
        (0..<5).min { throughput($0) < throughput($1) } ?? 0
    }

    var incomeRate: Double { ((0..<5).map(throughput).min() ?? 0) * rocketValue }

    func cost(_ i: Int, levels n: Int) -> Double {
        let base = StationKind.all[i].baseCost
        let l = Double(s.levels[i])
        // Geometrische Summe für n Stufen
        let r = 1.15
        return base * pow(r, l - 1) * (pow(r, Double(n)) - 1) / (r - 1)
    }

    func buyCount(_ i: Int) -> Int {
        switch buy {
        case .one: return 1
        case .ten: return 10
        case .max:
            var n = 0
            while n < 1000 && cost(i, levels: n + 1) <= s.money { n += 1 }
            return max(1, n)
        }
    }

    // MARK: Aktionen

    func upgrade(_ i: Int) {
        let n = buyCount(i)
        let c = cost(i, levels: n)
        guard c <= s.money else { Haptic.fail(); return }
        let before = speedMult(i)
        s.money -= c
        s.levels[i] += n
        if speedMult(i) > before { toast = "Meilenstein! \(StationKind.all[i].name) ist doppelt so schnell" }
        Haptic.place()
        save()
    }

    /// Antippen: Station schließt ihren Durchlauf sofort ab.
    func turbo(_ i: Int) {
        if progress[i] < 1 { progress[i] = 1 }
        Haptic.tick()
    }

    func unlockNext() {
        let p = nextPlanet
        guard s.money >= p.cost else { Haptic.fail(); return }
        s.money -= p.cost
        s.unlocked += 1
        s.planet = s.unlocked
        toast = "\(p.name) freigeschaltet – Raketen bringen jetzt ×\(Num.short(p.mult))!"
        Haptic.success()
        save()
    }

    func choosePlanet(_ i: Int) {
        guard i <= s.unlocked else { return }
        s.planet = i
    }

    func startBoost() {
        guard boostReady else { return }
        s.boostUntil = Date().addingTimeInterval(180)
        s.boostReady = Date().addingTimeInterval(600)
        toast = "3 Minuten doppeltes Geld!"
        Haptic.success()
        save()
    }

    var dustOnPrestige: Int { Int(pow(s.earnedRun / 1e6, 0.5)) }

    func prestige() {
        let gain = dustOnPrestige
        guard gain > 0 else { return }
        let keepAll = s.earnedAll, dust = s.dust + gain, launches = s.launches
        s = TycoonSave()
        s.earnedAll = keepAll
        s.dust = dust
        s.launches = launches
        progress = [0, 0, 0, 0, 0]
        toast = "Neue Galaxie! +\(gain) Sternenstaub = +\(gain * 10) % auf alles"
        Haptic.success()
        save()
    }

    func catchMeteor() {
        guard let m = meteor else { return }
        earn(m.reward)
        toast = "Meteor gefangen: +\(Num.short(m.reward))"
        meteor = nil
        Haptic.success()
    }

    func missMeteor(_ id: UUID) {
        if meteor?.id == id { meteor = nil }
    }

    private func earn(_ v: Double) {
        s.money += v
        s.earnedRun += v
        s.earnedAll += v
    }

    // MARK: Takt

    func tick(_ dt: Double) {
        for i in 0..<5 {
            if progress[i] < 1 { progress[i] = min(1, progress[i] + dt / cycle(i)) }
            guard progress[i] >= 1 else { waiting[i] = false; continue }
            let amount = batch(i)
            if i == 0 {
                s.buffers[0] += amount
            } else {
                guard s.buffers[i - 1] >= 1 else { waiting[i] = true; continue }
                let take = min(amount, s.buffers[i - 1])
                s.buffers[i - 1] -= take
                if i < 4 { s.buffers[i] += take } else { launch(take) }
            }
            waiting[i] = false
            progress[i] = 0
        }
        if Date() >= nextMeteor && meteor == nil {
            meteor = Meteor(y: Double.random(in: 0.15...0.7), reward: max(50, incomeRate * 40))
            nextMeteor = Date().addingTimeInterval(Double.random(in: 45...90))
        }
        saveTimer += dt
        if saveTimer > 5 { saveTimer = 0; save() }
    }

    private func launch(_ rockets: Double) {
        let n = Int(rockets.rounded(.down))
        guard n > 0 else { return }
        s.buffers[3] += rockets - Double(n)
        let value = Double(n) * rocketValue
        earn(value)
        s.launches += n
        launchesShown.append(LaunchEvent(rockets: n, value: value))
        if launchesShown.count > 4 { launchesShown.removeFirst() }
    }

    private func applyOffline() {
        let away = min(3 * 3600, Date().timeIntervalSince(s.lastSeen))
        guard away > 60 else { return }
        let rate = ((0..<5).map(throughput).min() ?? 0) * 2 * planet.mult * (1 + 0.1 * Double(s.dust))
        let gain = rate * away
        guard gain > 0 else { return }
        earn(gain)
        offlineGain = gain
    }
}
