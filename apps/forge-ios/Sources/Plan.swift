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
        let skill = unit >= 2
        switch days {
        case ...2: return [.pushCore, unit % 2 == 0 ? .legsPower : .pullCore]
        case 3: return [.pushCore, .legsPower, .pullCore]
        case 4: return [.pushCore, .legsPower, .pullCore, .burn]
        case 5: return [.pushCore, .legsPower, .pullCore, .burn, skill ? .skillCore : .pushCore]
        default: return [.pushCore, .legsPower, .pullCore, .burn, skill ? .skillCore : .pushCore, .legsPower]
        }
    }

    /// Welche Säulen in der Prüfung am Ende der Einheit getestet werden.
    /// Ziehen wird jede Woche geprüft (wer will, schafft so die Klimmzüge viel schneller).
    static func testPillars(unit: Int, profile: Profile) -> [Pillar] {
        let rotation: [[Pillar]] = [[.push, .core], [.legs, .push], [.core, .legs], [.push, .core]]
        var p = rotation[unit % rotation.count]
        p.insert(.pull, at: 0)
        if unit >= 2, unit % 2 == 1 { p.append(.skill) }
        return p
    }

    // MARK: Lektion bauen

    struct Context {
        var profile: Profile
        var levels: [Pillar: Int]
        var weeksAtLevel: [Pillar: Int]
        var factor: Double
        /// Heutige Tagesform (Schlaf, Muskelkater, Energie).
        var today: Double = 1
        /// Bereich, der zuletzt zu kurz kam – bekommt einen Ausgleichs-Satz.
        var weakArea: Area? = nil
    }

    static func workout(for node: PathNode, _ c: Context) -> Workout {
        let deload = node.unit % 4 == 3
        let volume = (deload ? 0.7 : 1.0) * c.factor * c.today
        let eq = c.profile.equipment
        let long = c.profile.minutes >= 20
        let sets = c.profile.minutes >= 30 ? 5 : (long ? 4 : 3)
        let rest = long ? 75 : 60
        let armsFocus = c.profile.focus.contains(.arms)
        let postureFocus = c.profile.posture || c.profile.focus.contains(.posture)
        var blocks: [(Stage, Block)] = []

        func lvl(_ p: Pillar) -> Int { c.levels[p] ?? 0 }
        func ex(_ p: Pillar, offset: Int = 0) -> Exercise {
            let ladder = Catalog.ladder(p, equipment: eq)
            return ladder[min(ladder.count - 1, max(0, lvl(p) + offset))]
        }
        func has(_ id: String) -> Bool { Equipment.has(Catalog.exercise(id).needs, in: eq) }
        func amount(_ e: Exercise, _ p: Pillar?, extra: Double = 1) -> Int {
            let weeks = Double(p.flatMap { c.weeksAtLevel[$0] } ?? 0)
            // Jede Woche auf derselben Stufe: +10 % – bis zur nächsten Prüfung.
            let progress = min(1.7, 1 + 0.1 * weeks)
            let focusBoost = p.map { pillar in c.profile.focus.contains { $0.pillar == pillar } ? 1.15 : 1.0 } ?? 1
            let raw = Double(e.base) * progress * volume * extra * focusBoost
            return e.measure == .seconds ? max(10, Int((raw / 5).rounded()) * 5) : max(3, Int(raw.rounded()))
        }
        func add(_ stage: Stage, _ e: Exercise, sets s: Int, rest r: Int, pillar: Pillar?, extra: Double = 1, circuit: Bool = false) {
            var b = Block(exerciseId: e.id, sets: s, amount: amount(e, pillar, extra: extra), rest: r)
            b.circuit = circuit
            blocks.append((stage, b))
        }
        func fixed(_ stage: Stage, _ id: String, sets s: Int, amount n: Int, rest r: Int, circuit: Bool = false) {
            var b = Block(exerciseId: id, sets: s, amount: max(1, Int((Double(n) * max(0.75, volume)).rounded())), rest: r)
            b.circuit = circuit
            blocks.append((stage, b))
        }
        let calm = 1 / max(0.6, volume)
        func warmup(hands: Bool = false) {
            add(.warmup, eq.contains(.rope) ? Catalog.exercise("jump_rope") : Catalog.exercise("jumping_jack"), sets: 1, rest: 10, pillar: nil, extra: calm)
            add(.warmup, Catalog.exercise("arm_circles"), sets: 1, rest: 10, pillar: nil, extra: calm)
            if hands { add(.warmup, Catalog.exercise("wrist_prep"), sets: 1, rest: 10, pillar: nil, extra: calm) }
            else { add(.warmup, Catalog.exercise("slow_squat"), sets: 1, rest: 10, pillar: nil, extra: calm) }
        }
        func cooldown(_ ids: [String]) {
            var list = ids
            // Hohlkreuz / „Bauch nach außen“: Hüftbeuger dehnen + Glute Bridge gehören in jede Lektion.
            if postureFocus { list = ["hip_flexor", "glute_bridge_hold"] + list.filter { $0 != "hip_flexor" }.prefix(1) }
            for id in list { add(.cooldown, Catalog.exercise(id), sets: 1, rest: 5, pillar: nil, extra: calm) }
        }
        /// Arm-Zubehör: Bizeps/Trizeps/Unterarme – je nach Ausrüstung.
        func biceps() -> Exercise {
            if c.profile.hasBar { return Catalog.exercise(lvl(.pull) >= 5 ? "chin_hold" : "bar_curl") }
            return Catalog.exercise("towel_curl")
        }
        func triceps() -> Exercise {
            if eq.contains(.dips) { return Catalog.exercise(lvl(.push) >= 4 ? "bar_dip" : "neg_dip") }
            return Catalog.exercise(lvl(.push) >= 3 ? "diamond_pushup" : "tri_ext")
        }
        func gripWork() {
            if eq.contains(.grip) {
                add(.finisher, Catalog.exercise("grip_squeeze"), sets: 2, rest: 20, pillar: nil)
                add(.finisher, Catalog.exercise("finger_ext"), sets: 1, rest: 10, pillar: nil)
            } else if c.profile.hasBar {
                add(.finisher, Catalog.exercise("dead_hang"), sets: 2, rest: 30, pillar: nil, extra: 1.2)
            } else {
                add(.finisher, Catalog.exercise("fist_hold"), sets: 2, rest: 30, pillar: nil)
            }
        }
        /// Ausgleich: ein Satz für den Bereich, der zuletzt zu kurz kam.
        func balance() {
            guard let area = c.weakArea else { return }
            let id: String
            switch area {
            case .chest: id = ex(.push, offset: -1).id
            case .back: id = c.profile.hasBar ? "aus_row" : "superman"
            case .arms: id = biceps().id
            case .forearms: id = eq.contains(.grip) ? "grip_hold" : (c.profile.hasBar ? "dead_hang" : "fist_hold")
            case .shoulders: id = "pike_hold"
            case .core: id = ex(.core, offset: -1).id
            case .legs: id = "glute_bridge"
            case .mobility: id = "hip_flexor"
            }
            guard !blocks.contains(where: { $0.1.exerciseId == id }) else { return }
            add(.finisher, Catalog.exercise(id), sets: 2, rest: 30, pillar: nil)
        }

        switch node.kind {
        case .pushCore:
            warmup(hands: lvl(.push) >= 3)
            add(.main, ex(.push), sets: sets, rest: rest, pillar: .push)
            add(.main, triceps(), sets: sets, rest: rest, pillar: .push, extra: armsFocus ? 1.15 : 1)
            if lvl(.push) >= 3 { add(.main, ex(.skill), sets: 3, rest: rest, pillar: .skill) }
            add(.main, ex(.core), sets: sets, rest: 40, pillar: .core)
            if long { add(.main, ex(.push, offset: -2), sets: 2, rest: 45, pillar: .push, extra: 1.3) }
            // Bei nur 2 Tagen pro Woche: Beine nie weglassen.
            if c.profile.daysPerWeek <= 2 { add(.main, ex(.legs), sets: 3, rest: 45, pillar: .legs) }
            fixed(.finisher, "mc_reps", sets: 1, amount: 40, rest: 0)
            balance()
            cooldown(["stretch_chest", "cobra"])
        case .legsPower:
            warmup()
            add(.main, ex(.legs), sets: sets, rest: rest, pillar: .legs)
            add(.main, ex(.legs, offset: -1), sets: sets, rest: rest, pillar: .legs, extra: 1.25)
            add(.main, plyo(level: lvl(.legs)), sets: sets, rest: rest + 15, pillar: nil)
            add(.main, Catalog.exercise("calf_raise"), sets: long ? 3 : 2, rest: 30, pillar: nil, extra: 1.2)
            add(.finisher, Catalog.exercise(eq.contains(.rope) ? "jump_rope" : (lvl(.legs) >= 2 ? "sprint_place" : "high_knees")), sets: 3, rest: 30, pillar: nil)
            if c.profile.hasBar { add(.finisher, Catalog.exercise(lvl(.core) >= 4 ? "hang_leg" : "hang_knee"), sets: 2, rest: 40, pillar: nil) }
            balance()
            cooldown(["hip_flexor", "stretch_hams"])
        case .pullCore:
            warmup()
            // Klimmzug-Tag: Hauptübung, eine Stufe darunter für Volumen, dann Arme und Griff.
            add(.main, ex(.pull), sets: sets + (armsFocus ? 1 : 0), rest: rest + 15, pillar: .pull)
            add(.main, ex(.pull, offset: -1), sets: sets, rest: rest, pillar: .pull, extra: 1.2)
            if c.profile.hasBar, lvl(.pull) >= 3 { add(.main, Catalog.exercise("aus_row"), sets: 3, rest: 45, pillar: nil, extra: 1.2) }
            add(.main, biceps(), sets: armsFocus ? 4 : 3, rest: 45, pillar: nil)
            add(.main, c.profile.hasBar ? Catalog.exercise(lvl(.core) >= 4 ? "hang_leg" : "hang_knee") : ex(.core, offset: 1),
                sets: 3, rest: 40, pillar: .core, extra: 0.9)
            gripWork()
            balance()
            cooldown(["child_pose", "stretch_chest"])
        case .burn:
            warmup()
            // „Ohne Pause“-Zirkel: 3 Runden am Stück – 10 Liegestütze, 15 Crunches, 40 Bergsteiger, 20 Kniebeugen, 30 s Plank.
            let pushId = lvl(.push) >= 3 ? "pushup" : ex(.push).id
            let rounds = c.profile.minutes >= 30 ? 5 : (long ? 4 : 3)
            fixed(.main, pushId, sets: rounds, amount: 10, rest: 0, circuit: true)
            fixed(.main, "crunch", sets: rounds, amount: 15, rest: 0, circuit: true)
            fixed(.main, "mc_reps", sets: rounds, amount: 40, rest: 0, circuit: true)
            fixed(.main, lvl(.legs) >= 2 ? "squat_jump" : "squat", sets: rounds, amount: lvl(.legs) >= 2 ? 12 : 20, rest: 0, circuit: true)
            fixed(.main, "plank", sets: rounds, amount: 30, rest: 60, circuit: true)
            balance()
            cooldown(["child_pose", "stretch_hams"])
        case .skillCore:
            warmup(hands: true)
            add(.main, ex(.skill), sets: sets, rest: rest + 15, pillar: .skill)
            add(.main, ex(.skill, offset: -1), sets: 2, rest: rest, pillar: .skill, extra: 1.2)
            add(.main, ex(.core), sets: sets, rest: 40, pillar: .core)
            add(.main, ex(.push, offset: -1), sets: 2, rest: rest, pillar: .push)
            add(.finisher, Catalog.exercise("hollow_rock"), sets: 2, rest: 30, pillar: nil)
            balance()
            cooldown(["cobra", "child_pose"])
        case .test:
            warmup()
            for p in testPillars(unit: node.unit, profile: c.profile) {
                let ladder = Catalog.ladder(p, equipment: eq)
                let e = ladder[min(ladder.count - 1, lvl(p))]
                var b = Block(exerciseId: e.id, sets: 1, amount: e.testTarget, rest: 90)
                b.isTest = true; b.target = e.testTarget
                blocks.append((.main, b))
            }
            cooldown(["child_pose"])
        case .mini, .posture:
            // Ruhetag: Haltungsroutine gegen Hohlkreuz (Glute Bridge, Hüftbeuger, Beinheben, Knie zur Brust).
            for id in ["glute_bridge_hold", "hip_flexor", "leg_raise", "knee_chest"] {
                add(.cooldown, Catalog.exercise(id), sets: 1, rest: 5, pillar: nil, extra: id == "leg_raise" ? 1 : calm)
            }
            if c.profile.hasBar { add(.cooldown, Catalog.exercise("dead_hang"), sets: 1, rest: 5, pillar: nil) }
        }

        let title: String
        switch node.kind {
        case .test: title = "Prüfung · Einheit \(node.unit + 1)"
        case .mini: title = postureFocus ? "Haltung & Bauch flach" : "Ruhetag-Mini"
        default: title = node.kind.title
        }
        let sub = node.kind == .test ? "Schaffst du das Ziel, steigst du eine Stufe auf"
            : (deload ? "Leichtere Woche – Muskeln wachsen in der Pause" : "Einheit \(node.unit + 1) · Lektion \(node.index + 1)")
        return Workout(id: node.id, title: title, subtitle: sub, kind: node.kind, blocks: blocks.map { (stage: $0.0, block: $0.1) })
    }

    static func plyo(level: Int) -> Exercise {
        let ids = ["squat_jump", "squat_jump", "broad_jump", "lunge_jump", "tuck_jump", "tuck_jump"]
        return Catalog.exercise(ids[min(ids.count - 1, max(0, level))])
    }

    static let miniNode = PathNode(unit: -1, index: 0, kind: .mini)

    // MARK: Einstufung

    static func levels(from t: LevelTest, equipment: Set<Equipment>) -> [Pillar: Int] {
        func index(_ p: Pillar, _ id: String) -> Int {
            let ladder = Catalog.ladder(p, equipment: equipment)
            return ladder.firstIndex { $0.id == id } ?? 0
        }
        let sk = t.skills
        // Drücken
        var pushId: String
        switch t.pushups {
        case 0: pushId = "wall_pushup"
        case 1...4: pushId = "incline_pushup"
        case 5...9: pushId = "knee_pushup"
        case 10...19: pushId = "pushup"
        case 20...29: pushId = "diamond_pushup"
        case 30...39: pushId = "decline_pushup"
        default: pushId = "archer_pushup"
        }
        if sk.contains("pushups20"), t.pushups < 20 { pushId = "diamond_pushup" }
        if sk.contains("planche_lean"), index(.push, pushId) < index(.push, "decline_pushup") { pushId = "decline_pushup" }
        // Körperspannung
        var coreId: String
        switch t.plankSeconds {
        case ..<20: coreId = "knee_plank"
        case 20..<45: coreId = "plank"
        case 45..<75: coreId = "side_plank"
        case 75..<120: coreId = "hollow_tuck"
        default: coreId = "hollow"
        }
        if sk.contains("hang_leg"), equipment.contains(where: { $0 == .bar || $0 == .wallBars }) { coreId = "hang_leg" }
        if sk.contains("lsit") { coreId = index(.core, coreId) < index(.core, "tuck_lsit") ? "tuck_lsit" : coreId }
        // Beine
        var legId: String
        switch t.squats60 {
        case ..<20: legId = "chair_squat"
        case 20..<35: legId = "squat"
        case 35..<50: legId = "lunge"
        default: legId = "bulgarian"
        }
        if sk.contains("pistol") { legId = "shrimp" }
        // Ziehen
        var pullId: String
        if Equipment.has(.bar, in: equipment) {
            var n = t.pullups
            if sk.contains("pullups10") { n = max(n, 10) } else if sk.contains("pullups5") { n = max(n, 5) } else if sk.contains("pullup1") { n = max(n, 1) }
            switch n {
            case 0: pullId = t.hangSeconds >= 30 ? "aus_row" : (t.hangSeconds >= 15 ? "scap_pull" : "dead_hang")
            case 1...2: pullId = "neg_pullup"
            case 3...4: pullId = "chinup"
            case 5...7: pullId = "pullup"
            case 8...11: pullId = "pullup_volume"
            case 12...14: pullId = "pullup_wide"
            default: pullId = "lsit_pullup"
            }
            // Mit 0 Klimmzügen, aber gutem Hängen und Band: Band-Klimmzüge statt Negativen später.
        } else {
            pullId = t.pushups >= 10 ? "table_row" : (t.pushups >= 1 ? "table_row_bent" : "superman")
        }
        // Skills
        var skillId = t.pushups >= 15 ? "planche_lean" : "pike_hold"
        if sk.contains("planche_lean") { skillId = "frog_stand" }
        if sk.contains("frog_stand") { skillId = "elbow_lever_lean" }
        if sk.contains("elbow_lever") { skillId = "pike_pushup" }
        if sk.contains("handstand_wall") { skillId = "hs_shoulder_tap" }
        return [.push: index(.push, pushId), .core: index(.core, coreId), .legs: index(.legs, legId),
                .pull: index(.pull, pullId), .skill: index(.skill, skillId)]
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
