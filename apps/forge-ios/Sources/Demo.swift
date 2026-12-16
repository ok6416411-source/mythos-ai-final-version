import SwiftUI

/// Vorschau-Modus für Bildschirmfotos im Simulator (Startargumente -ForgeDemo -ForgeScreen <name>).
/// Speichert nichts und berührt keine echten Daten.
enum Demo {
    static let on = ProcessInfo.processInfo.arguments.contains("-ForgeDemo")
    static var screen: String {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-ForgeScreen"), i + 1 < args.count else { return "path" }
        return args[i + 1]
    }

    static var startTab: Int {
        guard on else { return 0 }
        switch screen {
        case "quests": return 1
        case "progress": return 2
        case "nutrition": return 3
        case "profile": return 4
        default: return 0
        }
    }

    /// Einrichten-Schritt für die Vorschau (Index in der Schrittliste ohne Klimmzug-Test).
    static var onboardingStep: Int {
        guard on else { return 0 }
        switch screen {
        case "ob-gear": return 5
        case "ob-fat": return 4
        case "ob-test": return 9
        case "ob-summary": return 13
        default: return 0
        }
    }

    static func state() -> AppState {
        var s = AppState()
        let cal = Calendar.current
        let now = Date.now
        s.onboarded = !screen.hasPrefix("ob-")
        s.profile.name = "Alex"
        s.profile.age = 19
        s.profile.weightKg = 84
        s.profile.heightCm = 181
        s.profile.bodyFat = 27
        s.profile.equipment = [.bar]
        s.profile.daysPerWeek = 4
        s.profile.minutes = 15
        s.profile.focus = [.abs, .chest]
        s.profile.startDate = cal.date(byAdding: .day, value: -16, to: now) ?? now
        s.levels = ["push": 3, "core": 2, "legs": 2, "pull": 2, "skill": 0]
        s.levelSince = Dictionary(uniqueKeysWithValues: Pillar.allCases.map { ($0.rawValue, s.profile.startDate) })
        let units = Plan.units(profile: s.profile)
        var when = s.profile.startDate
        var done: [PathNode] = units[0].nodes
        done += units[1].nodes.prefix(2)
        for n in done {
            s.completed[n.id] = when
            s.sessions.append(SessionLog(date: when, nodeId: n.id, title: n.kind.title, xp: 24, reps: 110, seconds: 900, rating: 0))
            when = cal.date(byAdding: .day, value: 2, to: when) ?? when
        }
        s.xp = 410
        s.sparks = 85
        s.freezes = 1
        for d in 1...9 { if let day = cal.date(byAdding: .day, value: -d, to: now) { s.activeDays.insert(Store.day(day)) } }
        if screen == "reward" || screen == "quests" { s.activeDays.insert(Store.day(now)) }
        s.bestStreak = 9
        s.totalReps = 860
        s.levelUps = 1
        s.levelLog = [LevelEvent(date: cal.date(byAdding: .day, value: -3, to: now) ?? now, pillar: "push", level: 3,
                                 name: Catalog.ladder(.push, equipment: s.profile.equipment)[min(3, Catalog.ladder(.push, equipment: s.profile.equipment).count - 1)].name)]
        s.testsPassed = 1
        let weights = [84.0, 83.4, 83.1, 82.5]
        for (i, w) in weights.enumerated() {
            s.body.append(BodyLog(date: cal.date(byAdding: .day, value: -16 + i * 5, to: now) ?? now, weight: w, waist: 94 - Double(i) * 0.8))
        }
        s.records = ["pushup": Record(exerciseId: "pushup", best: 14, date: now),
                     "plank": Record(exerciseId: "plank", best: 75, date: now),
                     "squat": Record(exerciseId: "squat", best: 32, date: now)]
        s.habits[Store.day(now)] = [Habit.protein.rawValue, Habit.sleep.rawValue, Habit.noSugar.rawValue]
        s.water[Store.day(now)] = 5
        for id in ["first", "streak3", "streak7", "levelup", "test", "weigh"] { s.achievements[id] = now }
        s.lastStreakCheck = Store.day(now)
        return s
    }

    @MainActor @ViewBuilder static func overlay() -> some View {
        if on {
            DemoOverlay()
        }
    }
}

private struct DemoOverlay: View {
    @Environment(Store.self) private var store
    @State private var lesson: PathNode?
    @State private var play: Workout?
    @State private var shown = false

    var body: some View {
        Color.clear
            .allowsHitTesting(false)
            .sheet(item: $lesson) { n in
                LessonSheet(node: n) { _ in }.presentationDetents([.large])
            }
            .fullScreenCover(item: $play) { w in
                if Demo.screen == "reward" {
                    RewardView(reward: Reward(xp: 27, sparks: 25, streak: 10, streakGrew: true,
                                              levelUps: [(.push, "Breite Liegestütze")],
                                              newAchievements: [Store.achievements[5]],
                                              questsDone: [], testResults: [("Liegestütze", 16, 15, true)])) {}
                } else {
                    PlayerView(workout: w)
                }
            }
            .onAppear {
                guard !shown else { return }
                shown = true
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                    switch Demo.screen {
                    case "lesson": lesson = store.nextNode
                    case "player", "reward":
                        if let n = store.nextNode {
                            var w = store.workout(n)
                            // Direkt mit der Hauptübung starten statt mit dem Aufwärmen.
                            w.blocks = w.blocks.filter { $0.stage == .main }
                            play = w
                        }
                    default: break
                    }
                }
            }
    }
}
