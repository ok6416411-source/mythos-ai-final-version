// Mitteilungen für lange Antworten (über 30 s): wenn die App im Hintergrund ist oder ein anderer Chat offen ist.
// Antippen öffnet den Chat. Ohne Apple-Push (braucht ein bezahltes Entwicklerkonto) geht das nur, solange iOS die App
// noch laufen lässt (etwa 30 s nach dem Schließen) – danach kommt ein ehrlicher Hinweis „schreibt noch“.
import SwiftUI
import UIKit
import UserNotifications

@MainActor
final class Notifier: NSObject, ObservableObject, UNUserNotificationCenterDelegate {
    static let shared = Notifier()
    /// Chat, der über eine Mitteilung geöffnet werden soll.
    @Published var openChat: String?

    static let enabledKey = "mythos.notifyLong"
    static var enabled: Bool { UserDefaults.standard.object(forKey: enabledKey) as? Bool ?? true }

    func install() { UNUserNotificationCenter.current().delegate = self }

    /// Einmal um Erlaubnis fragen – erst, wenn eine Antwort wirklich lange dauert.
    static func askOnce() async {
        guard enabled, !Demo.on else { return }
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        guard settings.authorizationStatus == .notDetermined else { return }
        _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
    }

    static func answerReady(convId: String, title: String, preview: String, elapsed: TimeInterval, viewing: Bool) {
        guard enabled, !Demo.on else { return }
        // Schaut der Nutzer gerade genau diesen Chat an, reicht das Vibrieren.
        if viewing && UIApplication.shared.applicationState == .active { return }
        let text = SmartUI.strip(preview)
            .replacingOccurrences(of: "```[\\s\\S]*?(```|$)", with: "[Code]", options: .regularExpression)
            .replacingOccurrences(of: "[#*_>`|]", with: "", options: .regularExpression)
            .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
        post(id: "answer-\(convId)", title: "✓ \(title)", body: String(text.prefix(160)).isEmpty ? "Mythos ist fertig (nach \(Int(elapsed)) s)." : String(text.prefix(160)), convId: convId)
    }

    static func stillWorking(convId: String, title: String) {
        guard enabled, !Demo.on else { return }
        post(id: "answer-\(convId)", title: title, body: "Mythos schreibt deine Antwort im Hintergrund fertig. Tippe hier, um sie zu sehen.", convId: convId)
    }

    private static func post(id: String, title: String, body: String, convId: String) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.threadIdentifier = convId
        content.userInfo = ["conversation": convId]
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
    }

    // Auch im Vordergrund als Banner zeigen (z. B. wenn ein anderer Chat offen ist).
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound]
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard let id = response.notification.request.content.userInfo["conversation"] as? String else { return }
        await MainActor.run { Notifier.shared.openChat = id }
    }
}

/// Hält eine laufende Antwort am Leben, wenn die App in den Hintergrund geht (iOS gibt etwa 30 s).
@MainActor
final class BackgroundWork {
    private var id = UIBackgroundTaskIdentifier.invalid

    init(_ name: String, expired: @escaping @MainActor () -> Void) {
        id = UIApplication.shared.beginBackgroundTask(withName: name) { [weak self] in
            MainActor.assumeIsolated {
                expired()
                self?.end()
            }
        }
    }

    func end() {
        guard id != .invalid else { return }
        UIApplication.shared.endBackgroundTask(id)
        id = .invalid
    }
}
