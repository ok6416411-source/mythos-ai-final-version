// Aufträge aus dem Sprachmodus: Das Gespräch läuft sofort weiter, die Coding-KI arbeitet im Hintergrund.
// Ist Mythos Code am PC erreichbar, macht er es dort (mit echten Dateien), sonst ein unsichtbarer Chat in der App.
import SwiftUI

@MainActor
final class VoiceJobs: ObservableObject {
    static let shared = VoiceJobs()

    struct Job: Identifiable {
        let id: String
        let title: String
        let onPC: Bool
        var done = false
        var failed = false
    }
    @Published private(set) var jobs: [Job] = []
    /// Fertige Aufträge, die im Gespräch noch gesagt werden sollen.
    @Published private(set) var news: [String] = []
    var running: [Job] { jobs.filter { !$0.done } }

    private var stores: [String: ChatStore] = [:]

    func start(_ task: String, chat: ChatStore, remote: RemoteStore) {
        let title = String(task.prefix(60))
        if remote.paired, remote.online {
            let before = Set(remote.tasks.map(\.id))
            remote.send(task)
            if let id = remote.tasks.first(where: { !before.contains($0.id) })?.id {
                jobs.append(Job(id: id, title: title, onPC: true))
                Task { await watchPC(id, remote: remote) }
                return
            }
        }
        let worker = ChatStore(worker: true)
        worker.connectors = chat.connectors
        // Bauen soll ein gründliches Modell, nicht die Sofort-Stufe des Gesprächs.
        worker.model = chat.model.contains("instant") || chat.model.hasPrefix("pebble") ? "code11:normal" : chat.model
        let id = UUID().uuidString
        stores[id] = worker
        jobs.append(Job(id: id, title: title, onPC: false))
        worker.send(task)
        Task {
            while worker.busy { try? await Task.sleep(nanoseconds: 400_000_000) }
            let last = worker.messages.last { $0.role == .assistant }
            finish(id, answer: last?.content ?? "", ok: last != nil && last?.failed == false)
            await chat.loadConversations()
            stores[id] = nil
        }
    }

    private func watchPC(_ id: String, remote: RemoteStore) async {
        while let task = remote.tasks.first(where: { $0.id == id }) {
            if task.status == .done || task.status == .error {
                finish(id, answer: task.result ?? "", ok: task.status == .done)
                return
            }
            try? await Task.sleep(nanoseconds: 700_000_000)
        }
        finish(id, answer: "", ok: false)
    }

    private func finish(_ id: String, answer: String, ok: Bool) {
        guard let i = jobs.firstIndex(where: { $0.id == id }) else { return }
        jobs[i].done = true
        jobs[i].failed = !ok
        news.append(Kit.voiceDone(SmartUI.strip(answer), ok: ok))
        if ok { Haptics.success() }
    }

    /// Nächste Neuigkeit fürs Gespräch.
    func takeNews() -> String? { news.isEmpty ? nil : news.removeFirst() }
    func forgetNews() { news = []; jobs.removeAll(where: \.done) }
}
