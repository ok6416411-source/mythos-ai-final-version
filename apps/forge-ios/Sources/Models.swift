import SwiftUI

// MARK: - Grundbegriffe

/// Die fünf Säulen des Trainings.
enum Pillar: String, Codable, CaseIterable, Identifiable {
    case push, pull, core, legs, skill
    var id: String { rawValue }

    var title: String {
        switch self {
        case .push: return "Drücken"
        case .pull: return "Ziehen"
        case .core: return "Körperspannung"
        case .legs: return "Beine & Sprung"
        case .skill: return "Skills"
        }
    }

    var short: String {
        switch self {
        case .push: return "Brust · Trizeps · Schultern"
        case .pull: return "Rücken · Bizeps"
        case .core: return "Bauch · Sixpack · Stabilität"
        case .legs: return "Kraft · Sprungkraft · Speed"
        case .skill: return "Handstand · Kontrolle"
        }
    }

    var icon: String {
        switch self {
        case .push: return "figure.strengthtraining.functional"
        case .pull: return "figure.climbing"
        case .core: return "figure.core.training"
        case .legs: return "figure.run"
        case .skill: return "figure.gymnastics"
        }
    }

    var color: Color {
        switch self {
        case .push: return Color(red: 1.00, green: 0.42, blue: 0.10)
        case .pull: return Color(red: 0.20, green: 0.60, blue: 1.00)
        case .core: return Color(red: 0.98, green: 0.76, blue: 0.10)
        case .legs: return Color(red: 0.22, green: 0.80, blue: 0.45)
        case .skill: return Color(red: 0.70, green: 0.42, blue: 1.00)
        }
    }
}

enum Measure: String, Codable { case reps, seconds }

enum Equipment: String, Codable, CaseIterable, Identifiable {
    case bar, wallBars, dips, grip, band, parallettes, rope
    var id: String { rawValue }
    var title: String {
        switch self {
        case .bar: return "Klimmzugstange"
        case .wallBars: return "Sprossenwand"
        case .dips: return "Dip-Barren / 2 stabile Stühle"
        case .grip: return "Unterarmtrainer (zum Zusammendrücken)"
        case .band: return "Widerstandsband"
        case .parallettes: return "Liegestützgriffe / Parallettes"
        case .rope: return "Springseil"
        }
    }
    var detail: String? {
        switch self {
        case .wallBars: return "Oberste Sprosse oder Klimmzug-Ausleger zählt als Stange"
        case .band: return "Hilft beim ersten Klimmzug"
        case .grip: return "Für Unterarme und Griffkraft"
        default: return nil
        }
    }
    var icon: String {
        switch self {
        case .bar: return "figure.climbing"
        case .wallBars: return "ladder"
        case .dips: return "chair.fill"
        case .grip: return "hand.raised.fingers.spread.fill"
        case .band: return "point.3.connected.trianglepath.dotted"
        case .parallettes: return "dumbbell.fill"
        case .rope: return "figure.jumprope"
        }
    }

    /// Kann man mit dieser Ausrüstung die Übung machen? Eine Sprossenwand ersetzt die Stange.
    static func has(_ need: Equipment?, in set: Set<Equipment>) -> Bool {
        guard let need else { return true }
        if need == .bar { return set.contains(.bar) || set.contains(.wallBars) }
        return set.contains(need)
    }
}

/// Körperbereiche – damit kein Bereich zu kurz kommt.
enum Area: String, CaseIterable, Identifiable {
    case chest, back, arms, forearms, shoulders, core, legs, mobility
    var id: String { rawValue }
    var title: String {
        switch self {
        case .chest: return "Brust"
        case .back: return "Rücken"
        case .arms: return "Bizeps & Trizeps"
        case .forearms: return "Unterarme & Griff"
        case .shoulders: return "Schultern"
        case .core: return "Bauch & Core"
        case .legs: return "Beine & Po"
        case .mobility: return "Haltung & Beweglichkeit"
        }
    }
    var icon: String {
        switch self {
        case .chest: return "shield.lefthalf.filled"
        case .back: return "figure.climbing"
        case .arms: return "dumbbell.fill"
        case .forearms: return "hand.raised.fingers.spread.fill"
        case .shoulders: return "figure.arms.open"
        case .core: return "square.grid.2x2.fill"
        case .legs: return "figure.run"
        case .mobility: return "figure.flexibility"
        }
    }
    /// Sätze pro Woche, ab denen der Bereich gut versorgt ist.
    var weeklyTarget: Int {
        switch self {
        case .chest, .back, .core, .legs: return 9
        case .arms: return 8
        case .forearms, .shoulders: return 5
        case .mobility: return 6
        }
    }
}

enum Sex: String, Codable, CaseIterable, Identifiable {
    case male, female, other
    var id: String { rawValue }
    var title: String {
        switch self {
        case .male: return "Mann"
        case .female: return "Frau"
        case .other: return "Keine Angabe"
        }
    }
}

/// Schwerpunkt, den man sich beim Einrichten wünscht – bekommt etwas mehr Volumen.
enum Focus: String, Codable, CaseIterable, Identifiable {
    case abs, chest, arms, jump, posture
    var id: String { rawValue }
    var title: String {
        switch self {
        case .abs: return "Sixpack & Körperspannung"
        case .chest: return "Breite Brust"
        case .arms: return "Starke Arme"
        case .jump: return "Sprungkraft & Speed"
        case .posture: return "Gerade Haltung & flacher Bauch"
        }
    }
    var icon: String {
        switch self {
        case .abs: return "square.grid.2x2.fill"
        case .chest: return "shield.lefthalf.filled"
        case .arms: return "dumbbell.fill"
        case .jump: return "arrow.up.forward"
        case .posture: return "figure.stand"
        }
    }
    var pillar: Pillar {
        switch self {
        case .abs: return .core
        case .chest: return .push
        case .arms: return .pull
        case .jump: return .legs
        case .posture: return .core
        }
    }
}

// MARK: - Profil

struct Profile: Codable, Equatable {
    var name: String = ""
    var age: Int = 18
    var sex: Sex = .male
    var heightCm: Double = 178
    var weightKg: Double = 80
    var bodyFat: Double = 25
    var equipment: Set<Equipment> = []
    var daysPerWeek: Int = 4
    var minutes: Int = 15
    var focus: Set<Focus> = [.abs, .chest]
    var reminderHour: Int = 17
    var reminderMinute: Int = 0
    var startDate: Date = .now
    var goalDate: Date = Profile.defaultGoal()
    var voice: Bool = true
    var haptics: Bool = true
    /// Wand-Test: Hohlkreuz bzw. Bauch, der durch ein nach vorn gekipptes Becken größer wirkt.
    var posture: Bool = false

    /// Sommeranfang (21. Juni) – liegt er weniger als 8 Wochen entfernt, der im nächsten Jahr.
    static func defaultGoal(from now: Date = .now) -> Date {
        let cal = Calendar.current
        let year = cal.component(.year, from: now)
        var goal = cal.date(from: DateComponents(year: year, month: 6, day: 21)) ?? now
        if goal.timeIntervalSince(now) < 8 * 7 * 86400 {
            goal = cal.date(from: DateComponents(year: year + 1, month: 6, day: 21)) ?? now
        }
        return goal
    }

    var isMinor: Bool { age < 18 }
    var hasBar: Bool { Equipment.has(.bar, in: equipment) }
    var weeksTotal: Int { max(4, Int((goalDate.timeIntervalSince(startDate) / (7 * 86400)).rounded())) }
}

/// Ergebnis des Einstufungstests.
struct LevelTest: Codable, Equatable {
    var pushups: Int = 5
    var plankSeconds: Int = 30
    var squats60: Int = 25
    var pullups: Int = 0
    var dips: Int = 0
    var hangSeconds: Int = 20
    /// Was man schon kann (Skill.id).
    var skills: Set<String> = []
}

/// Dinge, die man vielleicht schon kann – wird beim Einrichten und bei jedem Neu-Einstufen gefragt.
struct Skill: Identifiable {
    let id: String
    let title: String
    let detail: String
    let icon: String
    var needs: Equipment? = nil

    static let all: [Skill] = [
        Skill(id: "pushups20", title: "20 Liegestütze am Stück", detail: "sauber, Brust fast am Boden", icon: "figure.strengthtraining.functional"),
        Skill(id: "pullup1", title: "1 sauberer Klimmzug", detail: "Kinn über die Stange, ganz runter", icon: "figure.climbing", needs: .bar),
        Skill(id: "pullups5", title: "5 Klimmzüge", detail: "ohne Schwung", icon: "figure.climbing", needs: .bar),
        Skill(id: "pullups10", title: "10 Klimmzüge", detail: "ohne Schwung", icon: "figure.climbing", needs: .bar),
        Skill(id: "dips15", title: "15 Dips", detail: "bis 90° runter", icon: "chair.fill", needs: .dips),
        Skill(id: "hang_leg", title: "10 hängende Knieheber", detail: "an Stange oder Sprossenwand", icon: "figure.core.training", needs: .bar),
        Skill(id: "lsit", title: "L-Sit 10 Sekunden", detail: "Beine gestreckt", icon: "figure.gymnastics"),
        Skill(id: "planche_lean", title: "Planche Lean 10 Sekunden", detail: "Schultern weit vor die Hände", icon: "figure.strengthtraining.functional"),
        Skill(id: "frog_stand", title: "Frog Stand 10 Sekunden", detail: "Knie auf den Ellbogen balancieren", icon: "figure.gymnastics"),
        Skill(id: "elbow_lever", title: "Elbow Lever 5 Sekunden", detail: "Ellbogen im Bauch, Körper waagerecht", icon: "figure.gymnastics"),
        Skill(id: "handstand_wall", title: "Handstand an der Wand 30 Sekunden", detail: "Arme durchgestreckt", icon: "figure.handball"),
        Skill(id: "pistol", title: "Pistol Squat", detail: "auf einem Bein ganz runter und hoch", icon: "figure.run"),
    ]

    static func available(_ eq: Set<Equipment>) -> [Skill] { all.filter { Equipment.has($0.needs, in: eq) } }
}

// MARK: - Übungen und Lektionen

struct Exercise: Identifiable, Hashable {
    let id: String
    let name: String
    let pillar: Pillar
    let measure: Measure
    /// Menge zum Einstieg in diese Stufe (Wiederholungen oder Sekunden je Satz).
    let base: Int
    let perSide: Bool
    let motion: Motion
    let needs: Equipment?
    let cues: [String]
    /// Ziel, um in der Prüfung die nächste Stufe freizuschalten.
    let testTarget: Int
    /// Trainierte Körperbereiche (erster = Hauptbereich).
    let areas: [Area]

    init(_ id: String, _ name: String, _ pillar: Pillar, _ measure: Measure = .reps, base: Int, perSide: Bool = false,
         motion: Motion, needs: Equipment? = nil, test: Int? = nil, areas: [Area]? = nil, cues: [String]) {
        self.id = id; self.name = name; self.pillar = pillar; self.measure = measure; self.base = base
        self.perSide = perSide; self.motion = motion; self.needs = needs; self.cues = cues
        self.testTarget = test ?? (measure == .reps ? max(6, base + base / 2) : base * 2)
        self.areas = areas ?? {
            switch pillar {
            case .push: return [.chest, .arms, .shoulders]
            case .pull: return [.back, .arms, .forearms]
            case .core: return [.core]
            case .legs: return [.legs]
            case .skill: return [.shoulders, .core]
            }
        }()
    }

    func amountText(_ n: Int) -> String {
        let side = perSide ? " je Seite" : ""
        return measure == .reps ? "\(n) Wdh.\(side)" : "\(n) s\(side)"
    }
}

struct Block: Codable, Hashable, Identifiable {
    var id = UUID()
    var exerciseId: String
    var sets: Int
    var amount: Int
    var rest: Int
    /// Prüfung: so viele wie möglich, Ergebnis wird eingetragen.
    var isTest: Bool = false
    var target: Int = 0
    /// Zirkel: aufeinanderfolgende Zirkel-Blöcke laufen Runde für Runde ohne Pause.
    var circuit: Bool = false
}

enum Stage: String, Codable { case warmup, main, finisher, cooldown
    var title: String {
        switch self {
        case .warmup: return "Aufwärmen"
        case .main: return "Training"
        case .finisher: return "Finisher"
        case .cooldown: return "Dehnen & Haltung"
        }
    }
}

struct Workout: Identifiable, Hashable {
    let id: String
    let title: String
    let subtitle: String
    let kind: NodeKind
    var blocks: [(stage: Stage, block: Block)]

    static func == (a: Workout, b: Workout) -> Bool { a.id == b.id }
    func hash(into h: inout Hasher) { h.combine(id) }

    var minutes: Int {
        var secs = 0
        for (_, b) in blocks {
            let ex = Catalog.exercise(b.exerciseId)
            let per = ex.measure == .seconds ? b.amount : b.amount * 3
            secs += b.sets * (per * (ex.perSide ? 2 : 1) + b.rest) + 15
        }
        return max(3, Int((Double(secs) / 60).rounded()))
    }
}

/// Art eines Knotens auf dem Pfad.
enum NodeKind: String, Codable, Hashable {
    case pushCore, legsPower, pullCore, burn, skillCore, test, mini, posture

    var title: String {
        switch self {
        case .pushCore: return "Brust & Bauch"
        case .legsPower: return "Beine & Sprung"
        case .pullCore: return "Rücken & Arme"
        case .burn: return "Fettverbrenner"
        case .skillCore: return "Kontrolle & Core"
        case .test: return "Prüfung"
        case .mini: return "Ruhetag-Mini"
        case .posture: return "Haltung & Bauch flach"
        }
    }

    var icon: String {
        switch self {
        case .pushCore: return "figure.strengthtraining.functional"
        case .legsPower: return "figure.run"
        case .pullCore: return "figure.climbing"
        case .burn: return "flame.fill"
        case .skillCore: return "figure.core.training"
        case .test: return "crown.fill"
        case .mini: return "leaf.fill"
        case .posture: return "figure.stand"
        }
    }

    var color: Color {
        switch self {
        case .pushCore: return Pillar.push.color
        case .legsPower: return Pillar.legs.color
        case .pullCore: return Pillar.pull.color
        case .burn: return Color(red: 1, green: 0.30, blue: 0.25)
        case .skillCore: return Pillar.skill.color
        case .test: return Color(red: 1, green: 0.78, blue: 0.12)
        case .mini: return Color(red: 0.35, green: 0.78, blue: 0.62)
        case .posture: return Color(red: 0.25, green: 0.72, blue: 0.85)
        }
    }
}

struct PathNode: Identifiable, Hashable {
    let unit: Int
    let index: Int
    let kind: NodeKind
    var id: String { "u\(unit)-l\(index)" }
}

struct PathUnit: Identifiable {
    let index: Int
    let title: String
    let subtitle: String
    let deload: Bool
    let nodes: [PathNode]
    var id: Int { index }
}

// MARK: - Verlauf

struct SessionLog: Codable, Identifiable {
    var id = UUID()
    var date: Date
    var nodeId: String
    var title: String
    var xp: Int
    var reps: Int
    var seconds: Int
    var rating: Int // -1 zu leicht, 0 passt, 1 zu schwer
    /// Übung → Sätze (für die Balance-Übersicht). Fehlt bei älteren Einträgen.
    var sets: [String: Int]? = nil
}

/// Täglicher Kurz-Check: wie geht's dir heute?
struct CheckIn: Codable, Equatable {
    var sleep: Int = 1     // 0 schlecht, 1 okay, 2 gut
    var sore: Int = 0      // 0 kein, 1 etwas, 2 stark Muskelkater
    var energy: Int = 1    // 0 platt, 1 normal, 2 voller Energie

    /// Volumen-Anpassung für heute.
    var factor: Double {
        var f = 1.0
        if sleep == 0 { f -= 0.12 }
        if sore == 2 { f -= 0.15 } else if sore == 1 { f -= 0.05 }
        if energy == 0 { f -= 0.08 } else if energy == 2 { f += 0.08 }
        return max(0.7, min(1.1, f))
    }

    var advice: String {
        if sore == 2 { return "Starker Muskelkater: heute etwas leichter und viel Dehnen. Muskeln wachsen in der Erholung." }
        if sleep == 0 { return "Wenig Schlaf: heute ein bisschen weniger Volumen. Heute Abend früher ins Bett – Schlaf ist dein bestes Fatburner-Tool." }
        if energy == 2 { return "Voller Energie – heute gibt's etwas mehr. Lass es krachen!" }
        if energy == 0 { return "Etwas platt: Mach die Lektion trotzdem – danach fühlst du dich besser. Ich nehme etwas raus." }
        return "Alles im grünen Bereich – volle Lektion."
    }
}

struct BodyLog: Codable, Identifiable {
    var id = UUID()
    var date: Date
    var weight: Double?
    var waist: Double?
}

struct ProgressPhoto: Codable, Identifiable {
    var id = UUID()
    var date: Date
    var file: String
}

struct Record: Codable {
    var exerciseId: String
    var best: Int
    var date: Date
}

// MARK: - Gewohnheiten

enum Habit: String, Codable, CaseIterable, Identifiable {
    case protein, water, sleep, veggies, noSugar, steps, pullSnacks, grip, posture, outside
    var id: String { rawValue }
    var title: String {
        switch self {
        case .protein: return "Proteinziel erreicht"
        case .water: return "8 Gläser Wasser"
        case .sleep: return "7–9 Stunden geschlafen"
        case .veggies: return "Gemüse oder Obst zu 2 Mahlzeiten"
        case .noSugar: return "Keine zuckrigen Getränke"
        case .steps: return "8.000 Schritte"
        case .pullSnacks: return "3 Klimmzug-Snacks über den Tag"
        case .grip: return "Unterarmtrainer 3 × 30"
        case .posture: return "5 Min Haltung: Glute Bridge & Hüfte dehnen"
        case .outside: return "20 Min draußen bei Tageslicht"
        }
    }
    var icon: String {
        switch self {
        case .protein: return "fork.knife"
        case .water: return "drop.fill"
        case .sleep: return "moon.zzz.fill"
        case .veggies: return "carrot.fill"
        case .noSugar: return "xmark.bin.fill"
        case .steps: return "figure.walk"
        case .pullSnacks: return "figure.climbing"
        case .grip: return "hand.raised.fingers.spread.fill"
        case .posture: return "figure.stand"
        case .outside: return "sun.max.fill"
        }
    }
    var color: Color {
        switch self {
        case .protein: return .orange
        case .water: return .cyan
        case .sleep: return .indigo
        case .veggies: return .green
        case .noSugar: return .pink
        case .steps: return .teal
        case .pullSnacks: return Pillar.pull.color
        case .grip: return .brown
        case .posture: return NodeKind.posture.color
        case .outside: return .yellow
        }
    }
}

extension Habit {
    /// Kurzer Tipp, warum die Gewohnheit zählt.
    var hint: String? {
        switch self {
        case .pullSnacks: return "Jedes Mal, wenn du an der Stange vorbeigehst: ca. die Hälfte deiner Maximal-Klimmzüge (oder 2 Negative). Nie bis zum Versagen – so lernt dein Körper den Klimmzug am schnellsten."
        case .grip: return "Griffkraft ist der heimliche Klimmzug-Booster. Danach die Finger gegen ein Gummiband öffnen – als Ausgleich."
        case .posture: return "Gegen Hohlkreuz: Po anspannen, Hüfte nach vorn schieben, Bauch einziehen. Macht den Bauch sofort flacher."
        case .outside: return "Tageslicht verbessert Schlaf und Laune – und Schlaf ist halber Fortschritt."
        default: return nil
        }
    }

    /// Welche Gewohnheiten zu diesem Profil passen.
    static func list(for p: Profile) -> [Habit] {
        allCases.filter { h in
            switch h {
            case .pullSnacks: return p.hasBar
            case .grip: return p.equipment.contains(.grip)
            case .posture: return p.posture || p.focus.contains(.posture)
            default: return true
            }
        }
    }
}

// MARK: - Tolerantes Laden (neue Felder dürfen in alten Ständen fehlen)

private struct AnyKey: CodingKey {
    var stringValue: String
    var intValue: Int? { nil }
    init(_ s: String) { stringValue = s }
    init?(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { nil }
}

private extension KeyedDecodingContainer where K == AnyKey {
    func get<T: Decodable>(_ key: String, _ fallback: T) -> T {
        ((try? decodeIfPresent(T.self, forKey: AnyKey(key))) ?? nil) ?? fallback
    }
}

extension Profile {
    init(from decoder: Decoder) throws {
        self.init()
        let c = try decoder.container(keyedBy: AnyKey.self)
        name = c.get("name", name); age = c.get("age", age); sex = c.get("sex", sex)
        heightCm = c.get("heightCm", heightCm); weightKg = c.get("weightKg", weightKg); bodyFat = c.get("bodyFat", bodyFat)
        let rawEquipment: [String] = c.get("equipment", [])
        equipment = Set(rawEquipment.compactMap(Equipment.init(rawValue:)))
        daysPerWeek = c.get("daysPerWeek", daysPerWeek); minutes = c.get("minutes", minutes)
        let rawFocus: [String] = c.get("focus", focus.map(\.rawValue))
        focus = Set(rawFocus.compactMap(Focus.init(rawValue:)))
        reminderHour = c.get("reminderHour", reminderHour); reminderMinute = c.get("reminderMinute", reminderMinute)
        startDate = c.get("startDate", startDate); goalDate = c.get("goalDate", goalDate)
        voice = c.get("voice", voice); haptics = c.get("haptics", haptics); posture = c.get("posture", posture)
    }
}

extension LevelTest {
    init(from decoder: Decoder) throws {
        self.init()
        let c = try decoder.container(keyedBy: AnyKey.self)
        pushups = c.get("pushups", pushups); plankSeconds = c.get("plankSeconds", plankSeconds)
        squats60 = c.get("squats60", squats60); pullups = c.get("pullups", pullups)
        dips = c.get("dips", dips); hangSeconds = c.get("hangSeconds", hangSeconds); skills = c.get("skills", skills)
    }
}
