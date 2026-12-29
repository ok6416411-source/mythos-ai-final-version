// Der „Coder“ hinter dem Gespräch: Aufträge gehen als Nachricht in den Chat, aus dem man spricht (dort liegt der Code),
// oder an Mythos Code am PC. Das Gespräch selbst läuft in einem eigenen kleinen Verlauf und stört ihn nicht.
import SwiftUI

@MainActor
final class VoiceJobs: ObservableObject {
    static let shared = VoiceJobs()

    struct Job: Identifiable {
        let id: String
        let title: String
        let onPC: Bool
        var since = Date()
        /// Wartet noch, bis der Coder mit der Aufgabe davor fertig ist.
        var queued = false
        var done = false
        var failed = false
    }
    @Published private(set) var jobs: [Job] = []
    /// Fertige Aufträge, die im Gespräch noch gesagt werden sollen.
    @Published private(set) var news: [String] = []
    var running: [Job] { jobs.filter { !$0.done } }

    private var stores: [String: ChatStore] = [:]
    private var pcStep: [String: String] = [:]
    /// Aufträge für denselben Chat laufen nacheinander.
    private var line: Task<Void, Never>?

    func start(_ task: String, chat: ChatStore, remote: RemoteStore) {
        let title = String(task.prefix(60))
        // Gibt es im Chat schon etwas Gebautes, geht die Nachricht dorthin – sonst zuerst an den PC, wenn er da ist.
        if !chat.hasBuild, remote.paired, remote.online {
            let before = Set(remote.tasks.map(\.id))
            remote.send(task)
            if let id = remote.tasks.first(where: { !before.contains($0.id) })?.id {
                jobs.append(Job(id: id, title: title, onPC: true))
                Task { await watchPC(id, remote: remote) }
                return
            }
        }
        let id = UUID().uuidString, place = chat.openEpoch, before = line
        jobs.append(Job(id: id, title: title, onPC: false, queued: chat.busy || before != nil))
        line = Task {
            await before?.value
            while chat.busy { try? await Task.sleep(nanoseconds: 300_000_000) }
            guard jobs.contains(where: { $0.id == id && !$0.done }) else { return }
            // Ist inzwischen ein anderer Chat offen, arbeitet Mythos in einem eigenen weiter statt im falschen.
            let store: ChatStore
            if chat.openEpoch == place { store = chat } else {
                store = ChatStore(worker: true)
                store.connectors = chat.connectors
                store.model = chat.model
            }
            stores[id] = store
            if let i = jobs.firstIndex(where: { $0.id == id }) { jobs[i].queued = false; jobs[i].since = Date() }
            store.send(task)
            while store.busy { try? await Task.sleep(nanoseconds: 300_000_000) }
            let last = store.messages.last { $0.role == .assistant }
            finish(id, answer: last?.content ?? "", ok: last != nil && last?.failed == false)
            stores[id] = nil
            await chat.loadConversations()
        }
    }

    /// „Wie lange noch?“ – ehrlicher Stand, ohne die KI zu fragen.
    func status(chat: ChatStore, lang: String) -> String {
        if let job = running.first(where: { !$0.queued }) ?? running.first {
            let step = job.onPC ? (pcStep[job.id] ?? "") : (stores[job.id]?.workingOn ?? "")
            return Kit.voiceStatus(active: true, queued: job.queued, seconds: Date().timeIntervalSince(job.since), step: step, lang: lang)
        }
        if chat.busy {
            let since = chat.messages.last { $0.role == .assistant }?.startedAt ?? Date()
            return Kit.voiceStatus(active: true, seconds: Date().timeIntervalSince(since), step: chat.workingOn, lang: lang)
        }
        return Kit.voiceStatus(active: false, lang: lang)
    }

    /// Kurzer Stand für die Gesprächs-KI.
    var summary: String {
        jobs.suffix(4).map { "- „\($0.title)“: " + ($0.failed ? "hat nicht geklappt" : $0.done ? "fertig" : $0.queued ? "kommt als Nächstes dran" : "wird gerade gemacht") }.joined(separator: "\n")
    }

    func cancel(chat: ChatStore) {
        for job in running where !job.onPC {
            stores[job.id]?.stop()
            if let i = jobs.firstIndex(where: { $0.id == job.id }) { jobs[i].done = true; jobs[i].failed = true }
        }
        if chat.busy { chat.stop() }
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
        guard let i = jobs.firstIndex(where: { $0.id == id }), !jobs[i].done else { return }
        jobs[i].done = true
        jobs[i].failed = !ok
        news.append(Kit.voiceDone(SmartUI.strip(answer), ok: ok))
        if ok { Haptics.success() }
    }

    /// Nächste Neuigkeit fürs Gespräch.
    func takeNews() -> String? { news.isEmpty ? nil : news.removeFirst() }
    func forgetNews() { news = []; jobs.removeAll(where: \.done) }
}
