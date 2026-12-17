import Foundation
import Observation

// MARK: - Level

enum LTile: Equatable {
    case floor, wall, treasure
    case door(Int)
    case plate(Int)
    case laser(Int)
}

struct LoopGuard {
    var col: Int
    var rowA: Int
    var rowB: Int
    var period: Double // Sekunden für eine Strecke
    var offset: Double
}

struct LoopLevel {
    static let cols = 19
    static let rows = 9

    let number: Int
    var tiles: [[LTile]]
    let start: (c: Int, r: Int)
    let guards: [LoopGuard]
    let duration: Double
    let par: Int
    let maxClones: Int

    func tile(_ c: Int, _ r: Int) -> LTile {
        guard r >= 0, r < Self.rows, c >= 0, c < Self.cols else { return .wall }
        return tiles[r][c]
    }

    /// Endlos, lösbar gebaut: jede Tür hat ihre Platte im Raum davor, Laser ihre Platte vor dem Strahl.
    static func make(_ n: Int) -> LoopLevel {
        var rng = SeededRNG(seed: UInt64(max(1, n)) &* 104_729 &+ 3)
        let cols = Self.cols, rows = Self.rows
        var t = Array(repeating: Array(repeating: LTile.floor, count: cols), count: rows)
        for r in 0..<rows { t[r][0] = .wall; t[r][cols - 1] = .wall }
        for c in 0..<cols { t[0][c] = .wall; t[rows - 1][c] = .wall }

        let k = min(4, 1 + (max(1, n) - 1) / 2)
        var wallCols: [Int] = []
        for i in 1...k { wallCols.append(Int((Double(i) * Double(cols - 1) / Double(k + 1)).rounded())) }
        for (i, wc) in wallCols.enumerated() {
            for r in 1..<(rows - 1) { t[r][wc] = .wall }
            t[Int.random(in: 1...(rows - 2), using: &rng)][wc] = .door(i)
        }
        func chamber(_ i: Int) -> ClosedRange<Int> {
            let lo = i == 0 ? 1 : wallCols[i - 1] + 1
            let hi = i == k ? cols - 2 : wallCols[i] - 1
            return lo...max(lo, hi)
        }
        let start = (c: 1, r: rows / 2)

        // Kleine Säulen für Abwechslung – nur, wenn der Weg frei bleibt
        if n >= 3 {
            for _ in 0..<Int.random(in: 1...4, using: &rng) {
                let c = Int.random(in: 2...(cols - 3), using: &rng), r = Int.random(in: 2...(rows - 3), using: &rng)
                guard t[r][c] == .floor, !wallCols.contains(c - 1), !wallCols.contains(c + 1), !(c == start.c && r == start.r) else { continue }
                t[r][c] = .wall
                if !connected(t, from: start) { t[r][c] = .floor }
            }
        }

        // Laser ab Level 4: senkrechter Strahl mitten im Raum, Platte links davor
        var lasers = 0
        if n >= 4 {
            let want = n >= 9 ? 2 : 1
            var options = Array(1...k).filter { chamber($0).count >= 3 }
            options.shuffle(using: &rng)
            for j in options.prefix(want) {
                let ch = chamber(j)
                let lc = ch.lowerBound + 1
                let id = 10 + lasers
                for r in 1..<(rows - 1) where t[r][lc] == .floor { t[r][lc] = .laser(id) }
                let free = (1..<(rows - 1)).filter { t[$0][ch.lowerBound] == .floor }
                if let pr = free.randomElement(using: &rng) {
                    t[pr][ch.lowerBound] = .plate(id)
                    lasers += 1
                } else {
                    for r in 1..<(rows - 1) where t[r][lc] == .laser(id) { t[r][lc] = .floor }
                }
            }
        }

        // Türplatten: Platte i liegt im Raum i (vor Tür i)
        for i in 0..<k {
            let ch = chamber(i)
            var spots: [(Int, Int)] = []
            for c in ch { for r in 1..<(rows - 1) where t[r][c] == .floor && !(c == start.c && r == start.r) { spots.append((c, r)) } }
            if let s = spots.randomElement(using: &rng) { t[s.1][s.0] = .plate(i) }
        }

        // Schatz ganz hinten
        let last = chamber(k)
        let tr = (1..<(rows - 1)).filter { t[$0][last.upperBound] == .floor }.randomElement(using: &rng) ?? rows / 2
        t[tr][last.upperBound] = .treasure

        // Wachen ab Level 6: laufen auf einer Spalte auf und ab – nur auf Spalten ohne Platte/Schatz
        var guards: [LoopGuard] = []
        if n >= 6 {
            let want = n >= 10 ? 2 : 1
            var cand: [Int] = []
            for i in 1...k {
                for c in chamber(i) {
                    let col = (1..<(rows - 1)).map { t[$0][c] }
                    if !col.contains(where: { if case .plate = $0 { return true }; if case .laser = $0 { return true }; return $0 == .treasure }) {
                        cand.append(c)
                    }
                }
            }
            cand.shuffle(using: &rng)
            for c in cand.prefix(want) {
                let rowsFree = (1..<(rows - 1)).filter { t[$0][c] == .floor }
                guard let a = rowsFree.min(), let b = rowsFree.max(), b - a >= 3 else { continue }
                guards.append(LoopGuard(col: c, rowA: a, rowB: b, period: Double.random(in: 1.4...2.2, using: &rng),
                                        offset: Double.random(in: 0...2, using: &rng)))
            }
        }

        let par = k + lasers + 1
        let duration = min(18, 7 + Double(k) * 1.8 + Double(lasers) * 1.5 + Double(guards.count))
        return LoopLevel(number: n, tiles: t, start: start, guards: guards, duration: duration, par: par, maxClones: par + 2)
    }

    private static func connected(_ t: [[LTile]], from s: (c: Int, r: Int)) -> Bool {
        var seen = Set<Int>()
        var queue = [(s.c, s.r)]
        var floorCount = 0
        for r in 0..<rows { for c in 0..<cols where t[r][c] != .wall { floorCount += 1 } }
        while let p = queue.popLast() {
            let (c, r) = p
            let key = r * cols + c
            guard !seen.contains(key), r >= 0, r < rows, c >= 0, c < cols, t[r][c] != .wall else { continue }
            seen.insert(key)
            queue += [(c + 1, r), (c - 1, r), (c, r + 1), (c, r - 1)]
        }
        return seen.count == floorCount
    }
}

// MARK: - Zustand für die Oberfläche

enum LoopPhase { case waiting, running, caught, won }

struct LoopResult {
    let level: Int
    let loops: Int
    let par: Int
    let stars: Int
}

@MainActor
@Observable
final class LoopGame {
    var phase: LoopPhase = .waiting
    var loop = 1
    var maxLoops = 3
    var par = 2
    var timeLeft: Double = 10
    var duration: Double = 10
    var message: String?
    var result: LoopResult?
    /// Kurzer Bildschirm-Blitz: Zurückspulen (cyan) oder erwischt (rot).
    var flash: LoopFlash?
    var flashID = 0
}

enum LoopFlash { case rewind, caught }

// MARK: - Spielstand

struct LoopSave: Codable {
    var level = 1
    var stars: [String: Int] = [:]
    var heists = 0
    var clonesUsed = 0

    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func v<T: Decodable>(_ k: CodingKeys, _ d: T) -> T { ((try? c.decodeIfPresent(T.self, forKey: k)) ?? nil) ?? d }
        let b = LoopSave()
        level = v(.level, b.level)
        stars = v(.stars, b.stars)
        heists = v(.heists, b.heists)
        clonesUsed = v(.clonesUsed, b.clonesUsed)
    }
}

@MainActor
@Observable
final class LoopStore {
    var s: LoopSave
    private static let key = "loop.save.v1"

    init() {
        s = UserDefaults.standard.data(forKey: Self.key).flatMap { try? JSONDecoder().decode(LoopSave.self, from: $0) } ?? LoopSave()
    }

    func save() {
        if let d = try? JSONEncoder().encode(s) { UserDefaults.standard.set(d, forKey: Self.key) }
    }

    var totalStars: Int { s.stars.values.reduce(0, +) }
    func stars(_ n: Int) -> Int { s.stars[String(n)] ?? 0 }

    func record(_ r: LoopResult) {
        s.stars[String(r.level)] = max(stars(r.level), r.stars)
        s.heists += 1
        s.clonesUsed += r.loops - 1
        if r.level >= s.level { s.level = r.level + 1 }
        save()
    }
}
