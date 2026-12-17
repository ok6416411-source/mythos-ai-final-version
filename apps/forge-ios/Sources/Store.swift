import SwiftUI
import Observation
import WidgetKit
import UserNotifications

/// Gespeicherter Zustand der App (alles lokal, kein Konto).
struct AppState: Codable {
    var onboarded = false
    var profile = Profile()
    var test = LevelTest()
    var levels: [String: Int] = [:]
    var levelSince: [String: Date] = [:]
    var factor: Double = 1.0
    var completed: [String: Date] = [:]
    var xp = 0
    var sparks = 30
    var freezes = 1
    var activeDays: Set<String> = []
    var frozenDays: Set<String> = []
    var lastStreakCheck: String = ""
    var bestStreak = 0
    var sessions: [SessionLog] = []
    var body: [BodyLog] = []
    var photos: [ProgressPhoto] = []
    var records: [String: Record] = [:]
    var habits: [String: [String]] = [:]
    var water: [String: Int] = [:]
    var questsClaimed: [String: [String]] = [:]
    var achievements: [String: Date] = [:]
    var totalReps = 0
    var levelUps = 0
    var testsPassed = 0
    var levelLog: [LevelEvent] = []
    /// Version der Einstufungsfragen – ist sie älter als `Store.questionsVersion`, wird neu gefragt.
    var questionsVersion = 0
    var lastReassess: Date? = nil
    var checkins: [String: CheckIn] = [:]
}

/// Ein Stufenaufstieg – für den Monatsrückblick.
struct LevelEvent: Codable, Identifiable {
    var id = UUID()
    var date: Date
    var pillar: String
    var level: Int
    var name: String
}

/// Tolerantes Laden: Neue Felder in späteren Versionen dürfen fehlen, ohne dass der Fortschritt verloren geht.
extension AppState {
    init(from decoder: Decoder) throws {
        self.init()
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func v<T: Decodable>(_ key: CodingKeys, _ fallback: T) -> T {
            ((try? c.decodeIfPresent(T.self, forKey: key)) ?? nil) ?? fallback
        }
        onboarded = v(.onboarded, onboarded)
        profile = v(.profile, profile)
        test = v(.test, test)
        levels = v(.levels, levels)
        levelSince = v(.levelSince, levelSince)
        factor = v(.factor, factor)
        completed = v(.completed, completed)
        xp = v(.xp, xp)
        sparks = v(.sparks, sparks)
        freezes = v(.freezes, freezes)
        activeDays = v(.activeDays, activeDays)
        frozenDays = v(.frozenDays, frozenDays)
        lastStreakCheck = v(.lastStreakCheck, lastStreakCheck)
        bestStreak = v(.bestStreak, bestStreak)
        sessions = v(.sessions, sessions)
        body = v(.body, body)
        photos = v(.photos, photos)
        records = v(.records, records)
        habits = v(.habits, habits)
        water = v(.water, water)
        questsClaimed = v(.questsClaimed, questsClaimed)
        achievements = v(.achievements, achievements)
        totalReps = v(.totalReps, totalReps)
        levelUps = v(.levelUps, levelUps)
        testsPassed = v(.testsPassed, testsPassed)
        levelLog = v(.levelLog, levelLog)
        questionsVersion = v(.questionsVersion, questionsVersion)
        lastReassess = v(.lastReassess, lastReassess)
        checkins = v(.checkins, checkins)
    }
}

struct Quest: Identifiable {
    let id: String
    let title: String
    let icon: String
    let goal: Int
    let progress: Int
    let reward: Int
    var done: Bool { progress >= goal }
}

struct Achievement: Identifiable {
    let id: String
    let title: String
    let detail: String
    let icon: String
}

/// Ergebnis einer abgeschlossenen Lektion – für den Belohnungs-Bildschirm.
struct Reward: Identifiable {
    let id = UUID()
    let xp: Int
    let sparks: Int
    let streak: Int
    let streakGrew: Bool
    let levelUps: [(Pillar, String)]
    let newAchievements: [Achievement]
    let questsDone: [Quest]
    let testResults: [(String, Int, Int, Bool)]
}

@MainActor
@Observable
final class Store {
    var s: AppState
    @ObservationIgnored private let defaults = UserDefaults(suiteName: WidgetSnapshot.group) ?? .standard
    private static let key = "forge.state.v1"
    /// 2 = Sprossenwand, Unterarmtrainer, Haltungs-Test, Skills, Dips.
    static let questionsVersion = 2

    init(demo: Bool = false) {
        if demo {
            s = Demo.state()
            return
        }
        if let data = (UserDefaults(suiteName: WidgetSnapshot.group) ?? .standard).data(forKey: Self.key),
           let state = try? JSONDecoder().decode(AppState.self, from: data) {
            s = state
        } else {
            s = AppState()
        }
        checkStreak()
    }

    private var demoMode: Bool { Demo.on }

    func save() {
        guard !demoMode else { return }
        if let data = try? JSONEncoder().encode(s) { defaults.set(data, forKey: Self.key) }
        writeWidget()
    }

    // MARK: Datum

    nonisolated static func day(_ d: Date = .now) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    var today: String { Self.day() }

    // MARK: Einrichten

    func finishOnboarding(profile: Profile, test: LevelTest) {
        s.profile = profile
        s.profile.startDate = .now
        s.test = test
        let lv = Plan.levels(from: test, equipment: profile.equipment)
        s.levels = Dictionary(uniqueKeysWithValues: lv.map { ($0.key.rawValue, $0.value) })
        s.levelSince = Dictionary(uniqueKeysWithValues: Pillar.allCases.map { ($0.rawValue, Date.now) })
        s.body.append(BodyLog(date: .now, weight: profile.weightKg, waist: nil))
        s.questionsVersion = Self.questionsVersion
        s.lastReassess = .now
        s.onboarded = true
        save()
        Reminders.schedule(profile: profile, activeToday: false)
    }

    /// Neu einstufen: Ausrüstung, Haltung und Können neu abfragen. Bereits erreichte Stufen gehen nicht verloren,
    /// außer die Ausrüstung hat sich geändert (dann gilt die neue Leiter).
    @discardableResult
    func reassess(profile: Profile, test: LevelTest) -> [(Pillar, String)] {
        let gearChanged = profile.equipment != s.profile.equipment || s.questionsVersion < Self.questionsVersion
        var p = s.profile
        p.equipment = profile.equipment
        p.posture = profile.posture
        p.focus = profile.focus.isEmpty ? p.focus : profile.focus
        s.profile = p
        s.test = test
        let fresh = Plan.levels(from: test, equipment: p.equipment)
        var ups: [(Pillar, String)] = []
        for pillar in Pillar.allCases {
            let old = level(pillar)
            let new = gearChanged ? (fresh[pillar] ?? 0) : max(old, fresh[pillar] ?? 0)
            let ladder = Catalog.ladder(pillar, equipment: p.equipment)
            let clamped = min(ladder.count - 1, max(0, new))
            if clamped != old || gearChanged {
                s.levels[pillar.rawValue] = clamped
                s.levelSince[pillar.rawValue] = .now
                if clamped > old, !gearChanged {
                    s.levelLog.append(LevelEvent(date: .now, pillar: pillar.rawValue, level: clamped, name: ladder[clamped].name))
                    s.levelUps += 1
                }
                ups.append((pillar, ladder[clamped].name))
            }
        }
        s.questionsVersion = Self.questionsVersion
        s.lastReassess = .now
        checkAchievements()
        save()
        Reminders.schedule(profile: s.profile, activeToday: activeToday)
        return ups
    }

    /// Alle 4 Wochen (oder nach einem Update mit neuen Fragen) wird neu gefragt.
    var needsReassess: Bool {
        guard s.onboarded else { return false }
        if s.questionsVersion < Self.questionsVersion { return true }
        let last = s.lastReassess ?? s.profile.startDate
        return Date.now.timeIntervalSince(last) > 28 * 86400
    }

    func snoozeReassess() {
        s.lastReassess = Calendar.current.date(byAdding: .day, value: -21, to: .now)
        if s.questionsVersion < Self.questionsVersion { s.questionsVersion = Self.questionsVersion }
        save()
    }

    // MARK: Tagesform

    var checkInToday: CheckIn? { s.checkins[today] }

    func setCheckIn(_ c: CheckIn) {
        s.checkins[today] = c
        // Alte Einträge nach 60 Tagen aufräumen.
        if s.checkins.count > 70 {
            let cutoff = Self.day(Calendar.current.date(byAdding: .day, value: -60, to: .now) ?? .now)
            s.checkins = s.checkins.filter { $0.key >= cutoff }
        }
        save()
    }

    // MARK: Balance

    /// Sätze pro Körperbereich in den letzten 14 Tagen (auf eine Woche gerechnet).
    var areaSets: [Area: Double] {
        let since = Calendar.current.date(byAdding: .day, value: -14, to: .now) ?? .now
        var out: [Area: Double] = [:]
        for log in s.sessions where log.date >= since {
            for (key, sets) in log.sets ?? [:] {
                if key.hasPrefix("cool:") { out[.mobility, default: 0] += Double(sets); continue }
                let e = Catalog.exercise(key)
                for (i, a) in e.areas.enumerated() { out[a, default: 0] += Double(sets) * (i == 0 ? 1 : 0.5) }
            }
        }
        for a in Area.allCases { out[a] = (out[a] ?? 0) / 2 }
        return out
    }

    /// Bereich, der gemessen am Wochenziel am meisten fehlt (erst ab ein paar Lektionen aussagekräftig).
    var weakArea: Area? {
        let recent = s.sessions.filter { $0.sets != nil && $0.date > Date.now.addingTimeInterval(-14 * 86400) }
        guard recent.count >= 3 else { return nil }
        let sets = areaSets
        return Area.allCases.min { (sets[$0] ?? 0) / Double($0.weeklyTarget) < (sets[$1] ?? 0) / Double($1.weeklyTarget) }
    }

    func updateProfile(_ p: Profile) {
        s.profile = p
        save()
        Reminders.schedule(profile: p, activeToday: activeToday)
    }

    func reset() {
        s = AppState()
        save()
        Reminders.clear()
    }

    // MARK: Stufen

    func level(_ p: Pillar) -> Int { s.levels[p.rawValue] ?? 0 }
    var levels: [Pillar: Int] { Dictionary(uniqueKeysWithValues: Pillar.allCases.map { ($0, level($0)) }) }

    func currentExercise(_ p: Pillar) -> Exercise {
        let ladder = Catalog.ladder(p, equipment: s.profile.equipment)
        return ladder[min(ladder.count - 1, level(p))]
    }

    func ladderCount(_ p: Pillar) -> Int { Catalog.ladder(p, equipment: s.profile.equipment).count }

    private var weeksAtLevel: [Pillar: Int] {
        Dictionary(uniqueKeysWithValues: Pillar.allCases.map { p in
            let since = s.levelSince[p.rawValue] ?? s.profile.startDate
            return (p, max(0, Int(Date.now.timeIntervalSince(since) / (7 * 86400))))
        })
    }

    // MARK: Pfad

    var units: [PathUnit] { Plan.units(profile: s.profile) }

    var nextNode: PathNode? {
        for u in units { for n in u.nodes where s.completed[n.id] == nil { return n } }
        return nil
    }

    func isDone(_ n: PathNode) -> Bool { s.completed[n.id] != nil }

    func workout(_ n: PathNode) -> Workout {
        Plan.workout(for: n, Plan.Context(profile: s.profile, levels: levels, weeksAtLevel: weeksAtLevel, factor: s.factor,
                                          today: checkInToday?.factor ?? 1, weakArea: weakArea))
    }

    var nextWorkout: Workout? { nextNode.map(workout) }

    // MARK: Streak

    var activeToday: Bool { s.activeDays.contains(today) }

    var streak: Int {
        let cal = Calendar.current
        var d = Date.now
        if !s.activeDays.contains(Self.day(d)) && !s.frozenDays.contains(Self.day(d)) {
            d = cal.date(byAdding: .day, value: -1, to: d) ?? d
        }
        var n = 0
        while s.activeDays.contains(Self.day(d)) || s.frozenDays.contains(Self.day(d)) {
            if s.activeDays.contains(Self.day(d)) { n += 1 }
            d = cal.date(byAdding: .day, value: -1, to: d) ?? d
            if n > 5000 { break }
        }
        return n
    }

    /// Verpasste Tage seit dem letzten Training: Streak-Schutz automatisch einsetzen.
    func checkStreak() {
        let cal = Calendar.current
        guard s.lastStreakCheck != today, let last = s.activeDays.max() else { s.lastStreakCheck = today; return }
        var d = cal.date(byAdding: .day, value: -1, to: .now) ?? .now
        var missing: [String] = []
        while Self.day(d) > last {
            if !s.frozenDays.contains(Self.day(d)) { missing.append(Self.day(d)) }
            d = cal.date(byAdding: .day, value: -1, to: d) ?? d
            if missing.count > 60 { break }
        }
        if !missing.isEmpty, missing.count <= s.freezes {
            s.freezes -= missing.count
            for m in missing { s.frozenDays.insert(m) }
        }
        s.lastStreakCheck = today
        save()
    }

    // MARK: XP & Level

    var userLevel: Int { 1 + Int((Double(s.xp) / 60).squareRoot()) }
    var levelProgress: Double {
        let lv = Double(userLevel - 1), next = Double(userLevel)
        let a = lv * lv * 60, b = next * next * 60
        return min(1, max(0, (Double(s.xp) - a) / (b - a)))
    }

    var xpToday: Int { s.sessions.filter { Self.day($0.date) == today }.reduce(0) { $0 + $1.xp } }
    var repsToday: Int { s.sessions.filter { Self.day($0.date) == today }.reduce(0) { $0 + $1.reps } }

    var weekDone: Int {
        let cal = Calendar.current
        guard let start = cal.dateInterval(of: .weekOfYear, for: .now)?.start else { return 0 }
        return Set(s.sessions.filter { $0.date >= start && $0.nodeId != Plan.miniNode.id }.map { Self.day($0.date) }).count
    }

    // MARK: Lektion abschließen

    func complete(workout w: Workout, reps: Int, seconds: Int, rating: Int, results: [String: Int]) -> Reward {
        let streakBefore = streak
        let wasActive = activeToday
        let questsBefore = Set(quests.filter(\.done).map(\.id))
        let achievementsBefore = Set(s.achievements.keys)
        let firstTime = s.completed[w.id] == nil

        // Prüfungen auswerten
        var levelUps: [(Pillar, String)] = []
        var testResults: [(String, Int, Int, Bool)] = []
        for (_, b) in w.blocks where b.isTest {
            let e = Catalog.exercise(b.exerciseId)
            let got = results[b.id.uuidString] ?? 0
            let passed = got >= b.target
            testResults.append((e.name, got, b.target, passed))
            updateRecord(e.id, got)
            if passed, firstTime || w.kind == .test {
                s.testsPassed += 1
                let p = e.pillar
                if level(p) < ladderCount(p) - 1, currentExercise(p).id == e.id {
                    s.levels[p.rawValue] = level(p) + 1
                    s.levelSince[p.rawValue] = .now
                    s.levelUps += 1
                    s.levelLog.append(LevelEvent(date: .now, pillar: p.rawValue, level: level(p) + 1, name: currentExercise(p).name))
                    levelUps.append((p, currentExercise(p).name))
                }
            }
        }
        for (k, v) in results where !w.blocks.contains(where: { $0.block.id.uuidString == k && $0.block.isTest }) {
            if let b = w.blocks.first(where: { $0.block.id.uuidString == k })?.block { updateRecord(b.exerciseId, v) }
        }

        // Schwierigkeit anpassen
        if w.kind != .test && w.kind != .mini {
            s.factor = min(1.5, max(0.6, s.factor + (rating < 0 ? 0.08 : (rating > 0 ? -0.08 : 0.01))))
        }

        let base: Int
        switch w.kind {
        case .test: base = 40
        case .mini: base = 8
        default: base = 15 + w.blocks.filter { $0.stage == .main }.count * 3
        }
        let xp = firstTime ? base : max(5, base / 3)
        s.xp += xp
        var sparks = firstTime ? 5 : 2
        if w.id != Plan.miniNode.id { s.completed[w.id] = s.completed[w.id] ?? .now }
        s.totalReps += reps
        s.activeDays.insert(today)
        var setMap: [String: Int] = [:]
        for (stage, b) in w.blocks where stage != .warmup {
            setMap[stage == .cooldown ? "cool:\(b.exerciseId)" : b.exerciseId, default: 0] += b.sets
        }
        s.sessions.append(SessionLog(date: .now, nodeId: w.id, title: w.title, xp: xp, reps: reps, seconds: seconds, rating: rating, sets: setMap))

        let newStreak = streak
        s.bestStreak = max(s.bestStreak, newStreak)
        if !wasActive, [3, 7, 14, 30, 50, 100].contains(newStreak) { sparks += 20 }

        // Quests
        var questsDone: [Quest] = []
        for q in quests where q.done && !questsBefore.contains(q.id) && !(s.questsClaimed[today] ?? []).contains(q.id) {
            s.questsClaimed[today, default: []].append(q.id)
            sparks += q.reward
            questsDone.append(q)
        }
        s.sparks += sparks
        checkAchievements()
        let newAch = Self.achievements.filter { s.achievements[$0.id] != nil && !achievementsBefore.contains($0.id) }
        save()
        Reminders.schedule(profile: s.profile, activeToday: true)
        return Reward(xp: xp, sparks: sparks, streak: newStreak, streakGrew: newStreak > streakBefore,
                      levelUps: levelUps, newAchievements: newAch, questsDone: questsDone, testResults: testResults)
    }

    private func updateRecord(_ id: String, _ value: Int) {
        guard value > 0 else { return }
        if (s.records[id]?.best ?? 0) < value { s.records[id] = Record(exerciseId: id, best: value, date: .now) }
    }

    // MARK: Gewohnheiten

    func habitsToday() -> Set<Habit> { Set((s.habits[today] ?? []).compactMap(Habit.init(rawValue:))) }

    func toggle(_ h: Habit) {
        var list = s.habits[today] ?? []
        if let i = list.firstIndex(of: h.rawValue) { list.remove(at: i) } else { list.append(h.rawValue) }
        s.habits[today] = list
        claimQuests()
        checkAchievements()
        save()
    }

    var waterToday: Int { s.water[today] ?? 0 }

    func addWater(_ delta: Int) {
        s.water[today] = min(16, max(0, waterToday + delta))
        if waterToday >= 8, !habitsToday().contains(.water) { s.habits[today, default: []].append(Habit.water.rawValue) }
        claimQuests()
        save()
    }

    /// Ruhetag-Check-in: Gewohnheiten zählen ebenfalls für die Streak, wenn mindestens 4 erledigt sind.
    var habitsCountToday: Int { habitsToday().count }

    private func claimQuests() {
        for q in quests where q.done && !(s.questsClaimed[today] ?? []).contains(q.id) {
            s.questsClaimed[today, default: []].append(q.id)
            s.sparks += q.reward
        }
    }

    // MARK: Körper

    func logBody(weight: Double?, waist: Double?) {
        s.body.append(BodyLog(date: .now, weight: weight, waist: waist))
        if let w = weight { s.profile.weightKg = w }
        checkAchievements()
        save()
    }

    func addPhoto(_ data: Data) {
        let name = "photo-\(Int(Date.now.timeIntervalSince1970)).jpg"
        let url = Self.photoDir.appendingPathComponent(name)
        try? FileManager.default.createDirectory(at: Self.photoDir, withIntermediateDirectories: true)
        guard (try? data.write(to: url, options: .completeFileProtection)) != nil else { return }
        s.photos.append(ProgressPhoto(date: .now, file: name))
        checkAchievements()
        save()
    }

    func deletePhoto(_ p: ProgressPhoto) {
        try? FileManager.default.removeItem(at: Self.photoDir.appendingPathComponent(p.file))
        s.photos.removeAll { $0.id == p.id }
        save()
    }

    static var photoDir: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("photos")
    }

    // MARK: Shop

    func buyFreeze() -> Bool {
        guard s.sparks >= 50, s.freezes < 2 else { return false }
        s.sparks -= 50
        s.freezes += 1
        save()
        return true
    }

    // MARK: Quests

    var quests: [Quest] {
        let doneToday = s.sessions.filter { Self.day($0.date) == today }
        let pool: [Quest] = [
            Quest(id: "lesson", title: "Schließe eine Lektion ab", icon: "checkmark.seal.fill", goal: 1,
                  progress: doneToday.filter { $0.nodeId != Plan.miniNode.id }.count, reward: 10),
            Quest(id: "xp", title: "Sammle 40 XP", icon: "star.fill", goal: 40, progress: xpToday, reward: 10),
            Quest(id: "habits", title: "Hake 4 Gewohnheiten ab", icon: "checklist", goal: 4, progress: habitsCountToday, reward: 10),
            Quest(id: "reps", title: "Schaffe 80 Wiederholungen", icon: "repeat", goal: 80, progress: repsToday, reward: 15),
            Quest(id: "water", title: "Trinke 8 Gläser Wasser", icon: "drop.fill", goal: 8, progress: waterToday, reward: 10),
            Quest(id: "two", title: "Mach 2 Lektionen", icon: "flame.fill", goal: 2, progress: doneToday.count, reward: 20),
        ]
        // Jeden Tag andere Quests, aber immer die Lektion.
        let rest = Array(pool.dropFirst())
        let dayNumber = Int(Date.now.timeIntervalSince1970 / 86400)
        let a = rest[dayNumber % rest.count]
        let b = rest[(dayNumber + 2) % rest.count]
        return [pool[0], a, b]
    }

    // MARK: Erfolge

    static let achievements: [Achievement] = [
        Achievement(id: "first", title: "Erster Funke", detail: "Erste Lektion geschafft", icon: "sparkles"),
        Achievement(id: "streak3", title: "Warmgelaufen", detail: "3 Tage Streak", icon: "flame"),
        Achievement(id: "streak7", title: "Eine Woche Feuer", detail: "7 Tage Streak", icon: "flame.fill"),
        Achievement(id: "streak30", title: "Unaufhaltsam", detail: "30 Tage Streak", icon: "bolt.heart.fill"),
        Achievement(id: "streak100", title: "Legende", detail: "100 Tage Streak", icon: "crown.fill"),
        Achievement(id: "lessons10", title: "Zehn Runden", detail: "10 Lektionen abgeschlossen", icon: "10.circle.fill"),
        Achievement(id: "lessons50", title: "Halbe Hundert", detail: "50 Lektionen abgeschlossen", icon: "50.circle.fill"),
        Achievement(id: "levelup", title: "Aufgestiegen", detail: "Erste Stufe aufgestiegen", icon: "arrow.up.circle.fill"),
        Achievement(id: "test", title: "Bestanden", detail: "Erste Prüfung bestanden", icon: "rosette"),
        Achievement(id: "reps1000", title: "Tausender", detail: "1.000 Wiederholungen gesamt", icon: "figure.strengthtraining.functional"),
        Achievement(id: "habits", title: "Saubere Basis", detail: "An einem Tag alle Gewohnheiten", icon: "leaf.fill"),
        Achievement(id: "weigh", title: "Ehrlicher Blick", detail: "Gewicht eingetragen", icon: "scalemass.fill"),
        Achievement(id: "photo", title: "Vorher", detail: "Erstes Fortschrittsfoto", icon: "camera.fill"),
        Achievement(id: "pushup", title: "Echter Liegestütz", detail: "Liegestütz-Stufe erreicht", icon: "figure.strengthtraining.functional"),
        Achievement(id: "pullup", title: "Über der Stange", detail: "Klimmzug-Stufe erreicht", icon: "figure.climbing"),
        Achievement(id: "hollow", title: "Bauch aus Stahl", detail: "Hollow-Hold-Stufe erreicht", icon: "square.grid.2x2.fill"),
        Achievement(id: "pullup10", title: "Zweistellig", detail: "10 Klimmzüge am Stück", icon: "10.square.fill"),
        Achievement(id: "basics5", title: "Calisthenics-Basis", detail: "Alle 5 Basis-Ziele geschafft", icon: "star.circle.fill"),
    ]

    // MARK: Basis-5 (die Grundlagen, bevor es an die großen Skills geht)

    struct Basic: Identifiable {
        let id: String
        let title: String
        let target: Int
        let unit: String
        let best: Int
        var done: Bool { best >= target }
    }

    var basics: [Basic] {
        func best(_ ids: [String]) -> Int { ids.map { s.records[$0]?.best ?? 0 }.max() ?? 0 }
        let sk = s.test.skills
        var pull = max(best(["pullup", "pullup_volume", "pullup_wide"]), s.test.pullups)
        if sk.contains("pullups10") { pull = max(pull, 10) }
        var dips = max(best(["bar_dip"]), s.test.dips)
        if sk.contains("dips15") { dips = max(dips, 15) }
        let push = max(best(["pushup", "wide_pushup"]), s.test.pushups)
        let lean = sk.contains("planche_lean") ? 10 : best(["planche_lean"])
        let frog = sk.contains("frog_stand") ? 10 : best(["frog_stand"])
        return [
            Basic(id: "push", title: "Liegestütze", target: 20, unit: "Wdh.", best: push),
            Basic(id: "pull", title: "Klimmzüge", target: 10, unit: "Wdh.", best: pull),
            Basic(id: "dips", title: "Dips", target: 15, unit: "Wdh.", best: dips),
            Basic(id: "lean", title: "Planche Lean", target: 10, unit: "s", best: lean),
            Basic(id: "frog", title: "Frog Stand", target: 10, unit: "s", best: frog),
        ]
    }

    private func checkAchievements() {
        func unlock(_ id: String, _ cond: Bool) { if cond, s.achievements[id] == nil { s.achievements[id] = .now } }
        let lessons = s.sessions.filter { $0.nodeId != Plan.miniNode.id }.count
        unlock("first", lessons >= 1)
        unlock("streak3", streak >= 3)
        unlock("streak7", streak >= 7)
        unlock("streak30", streak >= 30)
        unlock("streak100", streak >= 100)
        unlock("lessons10", lessons >= 10)
        unlock("lessons50", lessons >= 50)
        unlock("levelup", s.levelUps >= 1)
        unlock("test", s.testsPassed >= 1)
        unlock("reps1000", s.totalReps >= 1000)
        unlock("habits", habitsCountToday >= Habit.list(for: s.profile).count)
        unlock("weigh", s.body.count >= 2)
        unlock("photo", !s.photos.isEmpty)
        unlock("pushup", level(.push) >= 3)
        let pullLadder = Catalog.ladder(.pull, equipment: s.profile.equipment)
        let pullupIndex = pullLadder.firstIndex { $0.id == "pullup" } ?? Int.max
        unlock("pullup", level(.pull) >= pullupIndex || (s.records["pullup"]?.best ?? 0) >= 1)
        unlock("pullup10", (s.records["pullup"]?.best ?? 0) >= 10 || (s.records["pullup_volume"]?.best ?? 0) >= 10 || s.test.skills.contains("pullups10"))
        unlock("basics5", basics.allSatisfy(\.done))
        unlock("hollow", level(.core) >= 6)
    }

    // MARK: Widget

    func writeWidget() {
        let next = nextWorkout
        WidgetSnapshot(streak: streak, activeToday: activeToday, nextTitle: next?.title ?? "Alles geschafft!",
                       nextMinutes: next?.minutes ?? 0, nextIcon: next?.kind.icon ?? "trophy.fill",
                       weekDone: weekDone, weekGoal: s.profile.daysPerWeek, level: userLevel, xpToday: xpToday,
                       freezes: s.freezes, updated: .now).save()
        WidgetCenter.shared.reloadAllTimelines()
    }
}

// MARK: - Erinnerungen

enum Reminders {
    static func requestPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    /// Die nächsten 7 Tage einzeln planen: Erinnerung zur Wunschzeit und abends ein Streak-Retter,
    /// heute nur, wenn noch nichts gemacht wurde.
    static func schedule(profile: Profile, activeToday: Bool) {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        let cal = Calendar.current
        for offset in 0..<7 {
            guard let day = cal.date(byAdding: .day, value: offset, to: .now) else { continue }
            if offset == 0 && activeToday { continue }
            var c = cal.dateComponents([.year, .month, .day], from: day)
            c.hour = profile.reminderHour; c.minute = profile.reminderMinute
            if let at = cal.date(from: c), at > .now {
                add(center, id: "daily-\(offset)", at: c,
                    title: "Funke wartet auf dich 🦊",
                    body: offset % 2 == 0 ? "Deine nächste Lektion dauert nur ein paar Minuten." : "Ein paar Minuten heute = sichtbarer Unterschied im Sommer.")
            }
            var e = cal.dateComponents([.year, .month, .day], from: day)
            e.hour = 20; e.minute = 30
            if let at = cal.date(from: e), at > .now, profile.reminderHour < 20 {
                add(center, id: "streak-\(offset)", at: e, title: "Deine Streak ist in Gefahr 🔥",
                    body: "Noch keine Lektion heute. Das 3-Minuten-Mini rettet sie.")
            }
        }
        scheduleMonthly()
    }

    /// Am 1. jedes Monats: Rückblick ansehen und Monatscheck machen.
    static func scheduleMonthly() {
        let content = UNMutableNotificationContent()
        content.title = "Dein Monatsrückblick ist da 📈"
        content.body = "Schau, was du letzten Monat geschafft hast – und mach deinen Monatscheck: wiegen, Taille messen, Foto."
        content.sound = .default
        var at = DateComponents(); at.day = 1; at.hour = 18; at.minute = 0
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "monthly", content: content,
            trigger: UNCalendarNotificationTrigger(dateMatching: at, repeats: true)))
    }

    private static func add(_ center: UNUserNotificationCenter, id: String, at: DateComponents, title: String, body: String) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        center.add(UNNotificationRequest(identifier: id, content: content,
                                         trigger: UNCalendarNotificationTrigger(dateMatching: at, repeats: false)))
    }

    static func clear() { UNUserNotificationCenter.current().removeAllPendingNotificationRequests() }
}
