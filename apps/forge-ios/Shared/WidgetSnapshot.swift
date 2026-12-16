import Foundation

/// Was das Home-Bildschirm-Widget anzeigt. Die App schreibt es nach jeder Lektion in die gemeinsame App-Gruppe.
struct WidgetSnapshot: Codable {
    var streak: Int = 0
    var activeToday: Bool = false
    var nextTitle: String = "Erste Lektion"
    var nextMinutes: Int = 10
    var nextIcon: String = "figure.strengthtraining.functional"
    var weekDone: Int = 0
    var weekGoal: Int = 3
    var level: Int = 1
    var xpToday: Int = 0
    var freezes: Int = 0
    var updated: Date = .now

    static let group = "group.com.mythoscraft.forge"
    static let key = "forge.widget"

    static func load() -> WidgetSnapshot {
        guard let data = UserDefaults(suiteName: group)?.data(forKey: key),
              let snap = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else { return WidgetSnapshot() }
        return snap
    }

    func save() {
        guard let data = try? JSONEncoder().encode(self) else { return }
        UserDefaults(suiteName: Self.group)?.set(data, forKey: Self.key)
    }

    /// Streak zählt nur, wenn gestern oder heute trainiert wurde – sonst zeigt das Widget 0.
    var liveStreak: Int {
        let cal = Calendar.current
        if cal.isDateInToday(updated) { return streak }
        // Gestern aktualisiert: Die Streak lebt noch, wenn gestern trainiert wurde.
        if cal.isDateInYesterday(updated) { return activeToday ? streak : 0 }
        return 0
    }

    var liveActiveToday: Bool { activeToday && Calendar.current.isDateInToday(updated) }
}
