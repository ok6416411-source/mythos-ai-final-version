// Mythos von außen benutzen: Dateien aus „Teilen → Mythos AI“ und der Kurzbefehl „Frag Mythos“ (Siri, Aktionstaste, Kurzbefehle).
// Bewusst ohne eigene Teilen-Erweiterung: die bräuchte bei kostenloser Apple-ID eine weitere App-ID.
import AppIntents
import MetricKit
import SwiftUI

/// Was von außen hereinkam und im Chat ankommen soll.
@MainActor
final class Inbox: ObservableObject {
    static let shared = Inbox()
    @Published var files: [URL] = []
    @Published var question: String?

    /// Geteilte Datei in einen eigenen Ordner kopieren: Die Eingangskopie räumt iOS irgendwann weg.
    func receive(_ url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let target = folder.appendingPathComponent(url.lastPathComponent)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try FileManager.default.copyItem(at: url, to: target)
            files.append(target)
        } catch { /* nicht lesbar: nichts anhängen */ }
    }
}

struct AskMythosIntent: AppIntent {
    static var title: LocalizedStringResource = "Frag Mythos"
    static var description = IntentDescription("Öffnet Mythos AI und stellt deine Frage in einem neuen Chat.")
    static var openAppWhenRun = true

    @Parameter(title: "Frage", requestValueDialog: "Was möchtest du Mythos fragen?")
    var question: String

    @MainActor
    func perform() async throws -> some IntentResult {
        Inbox.shared.question = question
        return .result()
    }
}

struct MythosShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AskMythosIntent(),
                    phrases: ["Frag \(.applicationName)", "Frage an \(.applicationName)"],
                    shortTitle: "Frag Mythos", systemImageName: "bubble.left.and.text.bubble.right")
    }
}

/// Abstürze an den Admin-Bereich melden (Admin → Fehlerberichte). iOS liefert sie beim nächsten Start;
/// gesendet werden nur Grund und Stelle im Programm, nie Chat-Inhalte.
final class CrashReports: NSObject, MXMetricManagerSubscriber {
    static let shared = CrashReports()
    func install() { if !Demo.on { MXMetricManager.shared.add(self) } }

    func didReceive(_ payloads: [MXDiagnosticPayload]) {
        for crash in payloads.flatMap({ $0.crashDiagnostics ?? [] }).prefix(5) {
            let signal = crash.signal.map { "Signal \($0)" } ?? "Absturz"
            let reason = crash.terminationReason ?? signal
            let stack = String(data: crash.callStackTree.jsonRepresentation(), encoding: .utf8) ?? ""
            let version = crash.applicationVersion
            Task { @MainActor in
                guard Backend.shared.session != nil else { return }
                _ = try? await Backend.shared.call("remote", ["kind": "error_report", "client": "ios", "version": version, "route": "",
                                                             "message": "Absturz: " + String(reason.prefix(250)), "stack": String(stack.prefix(1500))])
            }
        }
    }
}

extension Error {
    /// Abgebrochenes Laden (Chat gewechselt, App verlassen) ist kein Fehler für den Nutzer.
    var isCancellation: Bool { self is CancellationError || (self as? URLError)?.code == .cancelled }
}
