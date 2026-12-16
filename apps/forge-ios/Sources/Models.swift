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
    case bar, dips
    var id: String { rawValue }
    var title: String { self == .bar ? "Klimmzugstange" : "Dip-Barren / 2 stabile Stühle" }
    var icon: String { self == .bar ? "figure.climbing" : "chair.fill" }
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
    case abs, chest, arms, jump
    var id: String { rawValue }
    var title: String {
        switch self {
        case .abs: return "Sixpack & Körperspannung"
        case .chest: return "Breite Brust"
        case .arms: return "Starke Arme"
        case .jump: return "Sprungkraft & Speed"
        }
    }
    var icon: String {
        switch self {
        case .abs: return "square.grid.2x2.fill"
        case .chest: return "shield.lefthalf.filled"
        case .arms: return "dumbbell.fill"
        case .jump: return "arrow.up.forward"
        }
    }
    var pillar: Pillar {
        switch self {
        case .abs: return .core
        case .chest: return .push
        case .arms: return .pull
        case .jump: return .legs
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
    var weeksTotal: Int { max(4, Int((goalDate.timeIntervalSince(startDate) / (7 * 86400)).rounded())) }
}

/// Ergebnis des Einstufungstests.
struct LevelTest: Codable, Equatable {
    var pushups: Int = 5
    var plankSeconds: Int = 30
    var squats60: Int = 25
    var pullups: Int = 0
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

    init(_ id: String, _ name: String, _ pillar: Pillar, _ measure: Measure = .reps, base: Int, perSide: Bool = false,
         motion: Motion, needs: Equipment? = nil, test: Int? = nil, cues: [String]) {
        self.id = id; self.name = name; self.pillar = pillar; self.measure = measure; self.base = base
        self.perSide = perSide; self.motion = motion; self.needs = needs; self.cues = cues
        self.testTarget = test ?? (measure == .reps ? max(6, base + base / 2) : base * 2)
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
}

enum Stage: String, Codable { case warmup, main, finisher, cooldown
    var title: String {
        switch self {
        case .warmup: return "Aufwärmen"
        case .main: return "Training"
        case .finisher: return "Finisher"
        case .cooldown: return "Dehnen"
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
    case pushCore, legsPower, pullCore, burn, skillCore, test, mini

    var title: String {
        switch self {
        case .pushCore: return "Brust & Bauch"
        case .legsPower: return "Beine & Sprung"
        case .pullCore: return "Rücken & Arme"
        case .burn: return "Fettverbrenner"
        case .skillCore: return "Kontrolle & Core"
        case .test: return "Prüfung"
        case .mini: return "Ruhetag-Mini"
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
    case protein, water, sleep, veggies, noSugar, steps
    var id: String { rawValue }
    var title: String {
        switch self {
        case .protein: return "Proteinziel erreicht"
        case .water: return "8 Gläser Wasser"
        case .sleep: return "7–9 Stunden geschlafen"
        case .veggies: return "Gemüse oder Obst zu 2 Mahlzeiten"
        case .noSugar: return "Keine zuckrigen Getränke"
        case .steps: return "8.000 Schritte"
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
        }
    }
}
