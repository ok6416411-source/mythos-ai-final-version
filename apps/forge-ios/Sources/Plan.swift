import Foundation

/// Erzeugt Pfad und Lektionen aus Profil, Stufen und Rückmeldungen. Alles deterministisch und offline.
enum Plan {
    static let unitTitles = [
        "Fundament", "Erste Spannung", "Stabil werden", "Durchatmen",
        "Brett-Körper", "Explosiv", "Zug um Zug", "Erholung",
        "Kraftaufbau", "Sprungfeder", "Core aus Stahl", "Neu laden",
        "Definition", "Tempo", "Kontrolle", "Kurz durchatmen",
        "Schmiede", "Volle Power", "Sixpack-Modus", "Regeneration",
        "Feinschliff", "Athlet", "Grenzen testen", "Erholung",
        "Sommerform", "Endspurt", "Bereit"]

    // MARK: Pfad

    static func units(profile: Profile) -> [PathUnit] {
        let count = min(52, max(4, profile.weeksTotal))
        return (0..<count).map { u in
            let deload = u % 4 == 3
            let kinds = weekKinds(days: profile.daysPerWeek, unit: u)
            var nodes = kinds.enumerated().map { PathNode(unit: u, index: $0.offset, kind: $0.element) }
            nodes.append(PathNode(unit: u, index: nodes.count, kind: .test))
            let title = unitTitles[u % unitTitles.count]
            let focus = Set(kinds).map(\.title).sorted().prefix(3).joined(separator: " · ")
            return PathUnit(index: u, title: title,
                            subtitle: deload ? "Leichtere Woche – Muskeln wachsen in der Pause" : focus,
                            deload: deload, nodes: nodes)
        }
    }

    /// Lektionen einer Woche, passend zur Anzahl Trainingstage.
    static func weekKinds(days: Int, unit: Int) -> [NodeKind] {
        let skill = unit >= 6
        switch days {
        case ...2: return [.pushCore, unit % 2 == 0 ? .legsPower : .pullCore]
        case 3: return [.pushCore, .legsPower, .pullCore]
        case 4: return [.pushCore, .legsPower, .pullCore, .burn]
        case 5: return [.pushCore, .legsPower, .pullCore, .burn, skill ? .skillCore : .pushCore]
        default: return [.pushCore, .legsPower, .pullCore, .burn, skill ? .skillCore : .pushCore, .legsPower]
        }
    }

    /// Welche Säulen in der Prüfung am Ende der Einheit getestet werden.
    static func testPillars(unit: Int, profile: Profile) -> [Pillar] {
        let rotation: [[Pillar]] = [[.push, .core], [.legs, .pull], [.core, .push], [.pull, .legs]]
        var p = rotation[unit % rotation.count]
        if unit >= 6, unit % 3 == 2 { p.append(.skill) }
        return p
    }

    // MARK: Lektion bauen

    struct Context {
        var profile: Profile
        var levels: [Pillar: Int]
        var weeksAtLevel: [Pillar: Int]
        var factor: Double
    }

    static func workout(for node: PathNode, _ c: Context) -> Workout {
        let deload = node.unit % 4 == 3
        let volume = (deload ? 0.65 : 1.0) * c.factor
        let sets = c.profile.minutes >= 20 ? 3 : (c.profile.minutes >= 15 ? 3 : 2)
        let rest = c.profile.minutes >= 20 ? 60 : 45
        var blocks: [(Stage, Block)] = []

        func ex(_ p: Pillar, offset: Int = 0) -> Exercise {
            let ladder = Catalog.ladder(p, equipment: c.profile.equipment)
            let lvl = min(ladder.count - 1, max(0, (c.levels[p] ?? 0) + offset))
            return ladder[lvl]
        }
        func amount(_ e: Exercise, _ p: Pillar?, extra: Double = 1) -> Int {
            let weeks = Double(p.flatMap { c.weeksAtLevel[$0] } ?? 0)
            let progress = min(1.5, 1 + 0.06 * weeks)
            let focusBoost = p.map { pillar in c.profile.focus.contains { $0.pillar == pillar } ? 1.1 : 1.0 } ?? 1
            let raw = Double(e.base) * progress * volume * extra * focusBoost
            return e.measure == .seconds ? max(10, Int((raw / 5).rounded()) * 5) : max(3, Int(raw.rounded()))
        }
        func add(_ stage: Stage, _ e: Exercise, sets s: Int, rest r: Int, pillar: Pillar?, extra: Double = 1) {
            blocks.append((stage, Block(exerciseId: e.id, sets: s, amount: amount(e, pillar, extra: extra), rest: r)))
        }
        func warmup() {
            add(.warmup, Catalog.exercise("jumping_jack"), sets: 1, rest: 10, pillar: nil, extra: 1 / max(0.6, volume))
            add(.warmup, Catalog.exercise("arm_circles"), sets: 1, rest: 10, pillar: nil, extra: 1 / max(0.6, volume))
            add(.warmup, Catalog.exercise("slow_squat"), sets: 1, rest: 10, pillar: nil, extra: 1 / max(0.6, volume))
        }
        func cooldown(_ ids: [String]) {
            for id in ids { add(.cooldown, Catalog.exercise(id), sets: 1, rest: 5, pillar: nil, extra: 1 / max(0.6, volume)) }
        }
        let long = c.profile.minutes >= 20

        switch node.kind {
        case .pushCore:
            warmup()
            add(.main, ex(.push), sets: sets, rest: rest, pillar: .push)
            if c.profile.equipment.contains(.dips), (c.levels[.push] ?? 0) >= 3 {
                add(.main, Catalog.exercise("bar_dip"), sets: sets, rest: rest, pillar: .push)
            } else {
                add(.main, (c.levels[.push] ?? 0) >= 2 ? Catalog.exercise("chair_dip") : ex(.push, offset: -1), sets: sets, rest: rest, pillar: .push)
            }
            add(.main, ex(.core), sets: sets, rest: 40, pillar: .core)
            if long { add(.main, ex(.core, offset: -1), sets: 2, rest: 30, pillar: .core, extra: 1.2) }
            add(.finisher, Catalog.exercise("mountain_climber"), sets: 1, rest: 0, pillar: nil)
            cooldown(["stretch_chest", "cobra"])
        case .legsPower:
            warmup()
            add(.main, ex(.legs), sets: sets, rest: rest, pillar: .legs)
            add(.main, ex(.legs, offset: -1), sets: sets, rest: rest, pillar: .legs, extra: 1.2)
            add(.main, plyo(level: c.levels[.legs] ?? 0), sets: sets, rest: rest + 15, pillar: nil)
            if long { add(.main, Catalog.exercise("calf_raise"), sets: 2, rest: 30, pillar: nil) }
            add(.finisher, Catalog.exercise((c.levels[.legs] ?? 0) >= 2 ? "sprint_place" : "high_knees"), sets: 3, rest: 30, pillar: nil)
            cooldown(["hip_flexor", "stretch_hams"])
        case .pullCore:
            warmup()
            add(.main, ex(.pull), sets: sets, rest: rest, pillar: .pull)
            add(.main, ex(.pull, offset: -1), sets: sets, rest: rest, pillar: .pull, extra: 1.15)
            add(.main, ex(.core, offset: 1), sets: sets, rest: 40, pillar: .core, extra: 0.8)
            if long { add(.main, Catalog.exercise("glute_bridge"), sets: 2, rest: 30, pillar: nil) }
            add(.finisher, Catalog.exercise("crunch"), sets: 2, rest: 20, pillar: nil)
            cooldown(["child_pose", "stretch_chest"])
        case .burn:
            warmup()
            // Zirkel: wenig Pause, viel Bewegung – verbrennt am meisten.
            let circuit = [Catalog.exercise("burpee"), ex(.legs, offset: -1), ex(.push, offset: -1),
                           Catalog.exercise("mountain_climber"), Catalog.exercise("high_knees")]
            let rounds = long ? 4 : 3
            for e in circuit { add(.main, e, sets: rounds, rest: 20, pillar: nil) }
            add(.finisher, ex(.core), sets: 1, rest: 0, pillar: .core)
            cooldown(["child_pose", "stretch_hams"])
        case .skillCore:
            warmup()
            add(.main, ex(.skill), sets: sets, rest: rest + 15, pillar: .skill)
            add(.main, ex(.core), sets: sets, rest: 40, pillar: .core)
            add(.main, ex(.push, offset: -1), sets: 2, rest: rest, pillar: .push)
            add(.finisher, Catalog.exercise("hollow_rock"), sets: 2, rest: 30, pillar: nil)
            cooldown(["cobra", "child_pose"])
        case .test:
            warmup()
            for p in testPillars(unit: node.unit, profile: c.profile) {
                let ladder = Catalog.ladder(p, equipment: c.profile.equipment)
                let lvl = min(ladder.count - 1, (c.levels[p] ?? 0))
                let e = ladder[lvl]
                var b = Block(exerciseId: e.id, sets: 1, amount: e.testTarget, rest: 90)
                b.isTest = true; b.target = e.testTarget
                blocks.append((.main, b))
            }
            cooldown(["child_pose"])
        case .mini:
            for id in ["stretch_chest", "hip_flexor", "stretch_hams", "child_pose"] {
                add(.cooldown, Catalog.exercise(id), sets: 1, rest: 5, pillar: nil)
            }
        }

        let title: String
        switch node.kind {
        case .test: title = "Prüfung · Einheit \(node.unit + 1)"
        case .mini: title = "Ruhetag-Mini"
        default: title = node.kind.title
        }
        let sub = node.kind == .test ? "Schaffst du das Ziel, steigst du eine Stufe auf"
            : (deload ? "Leichtere Woche" : "Einheit \(node.unit + 1) · Lektion \(node.index + 1)")
        return Workout(id: node.id, title: title, subtitle: sub, kind: node.kind, blocks: blocks.map { (stage: $0.0, block: $0.1) })
    }

    static func plyo(level: Int) -> Exercise {
        let ids = ["squat_jump", "squat_jump", "broad_jump", "lunge_jump", "tuck_jump", "tuck_jump"]
        return Catalog.exercise(ids[min(ids.count - 1, max(0, level))])
    }

    static let miniNode = PathNode(unit: -1, index: 0, kind: .mini)

    // MARK: Einstufung

    static func levels(from t: LevelTest, equipment: Set<Equipment>) -> [Pillar: Int] {
        let push: Int
        switch t.pushups {
        case 0: push = 0
        case 1...4: push = 1
        case 5...9: push = 2
        case 10...19: push = 3
        case 20...29: push = 4
        default: push = 5
        }
        let core: Int
        switch t.plankSeconds {
        case ..<20: core = 0
        case 20..<45: core = 1
        case 45..<75: core = 2
        case 75..<120: core = 4
        default: core = 5
        }
        let legs: Int
        switch t.squats60 {
        case ..<20: legs = 0
        case 20..<35: legs = 1
        case 35..<50: legs = 2
        default: legs = 3
        }
        let pull: Int
        if equipment.contains(.bar) {
            switch t.pullups {
            case 0: pull = 1
            case 1...2: pull = 3
            case 3...5: pull = 4
            case 6...9: pull = 5
            default: pull = 6
            }
        } else {
            pull = push >= 3 ? 2 : (push >= 1 ? 1 : 0)
        }
        return [.push: push, .core: core, .legs: legs, .pull: pull, .skill: push >= 4 ? 1 : 0]
    }

    // MARK: Prognose & Ernährung

    struct Projection {
        var weeks: Int
        var startFat: Double
        var endFat: Double
        var fatLossKg: Double
        var endWeight: Double
        var verdict: String
    }

    static func projection(_ p: Profile) -> Projection {
        let weeks = Double(p.weeksTotal)
        let fatMass = p.weightKg * p.bodyFat / 100
        // Gesundes Tempo: ca. 0,5–0,7 % des Körpergewichts pro Woche, bei Jugendlichen deutlich weniger.
        let rate = p.isMinor ? 0.0025 : (p.bodyFat >= 25 ? 0.0065 : (p.bodyFat >= 18 ? 0.005 : 0.003))
        let essential = p.weightKg * (p.sex == .female ? 0.16 : 0.09)
        let loss = min(weeks * p.weightKg * rate * 0.85, max(0, fatMass - essential))
        let muscle = weeks * (p.isMinor ? 0.12 : 0.08)
        let endWeight = p.weightKg - loss + muscle
        let endFat = max(p.sex == .female ? 16 : 8, (fatMass - loss) / endWeight * 100)
        let abs = p.sex == .female ? 19.0 : 13.0
        let verdict: String
        if endFat <= abs {
            verdict = "Sixpack sichtbar – wenn du Training UND Ernährung durchziehst."
        } else if endFat <= abs + 5 {
            verdict = "Flacher, sichtbar trainierter Bauch, deutlich mehr Definition. Fürs volle Sixpack: einfach weitermachen."
        } else {
            verdict = "Riesiger Schritt: viel weniger Bauch, mehr Kraft und Form. Das Sixpack kommt in der nächsten Phase."
        }
        return Projection(weeks: Int(weeks), startFat: p.bodyFat, endFat: endFat, fatLossKg: loss, endWeight: endWeight, verdict: verdict)
    }

    struct Nutrition {
        var kcal: Int
        var protein: Int
        var waterLiters: Double
        var deficit: Int
    }

    static func nutrition(_ p: Profile) -> Nutrition {
        let sexTerm: Double = p.sex == .male ? 5 : (p.sex == .female ? -161 : -78)
        let bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * Double(p.age) + sexTerm
        let factor = 1.35 + 0.05 * Double(min(6, p.daysPerWeek))
        let tdee = bmr * factor
        let deficit = p.isMinor ? 0 : (p.bodyFat >= 25 ? 500 : (p.bodyFat >= 18 ? 400 : 250))
        let lean = p.weightKg * (1 - p.bodyFat / 100)
        let protein = Int((max(1.6 * p.weightKg, 2.2 * lean)).rounded() / 5) * 5
        return Nutrition(kcal: Int(((tdee - Double(deficit)) / 10).rounded()) * 10,
                         protein: protein, waterLiters: (p.weightKg * 0.035 * 10).rounded() / 10, deficit: deficit)
    }
}
