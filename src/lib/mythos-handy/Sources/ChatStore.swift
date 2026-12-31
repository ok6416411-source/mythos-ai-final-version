// Chat-Logik: Chats laden, Nachricht senden (mit Anhängen), Antwort live mitlesen (SSE), Werkzeuge der
// Connectoren ausführen und alles speichern. Gleicher Ablauf und gleiche Datenformate wie src/pages/Chat.tsx.
import Foundation
import UIKit

struct ModelOption: Identifiable, Hashable {
    let id: String
    let name: String
    let note: String
    let pro: Bool
    /// Modellfamilie („v1“, „code15“ …) – bestimmt das Logo.
    var family: String { id.components(separatedBy: ":").first ?? id }
}

let modelOptions: [ModelOption] = [
    ModelOption(id: "pebble:normal", name: "Pebble 3.5", note: "Sehr schnell, kurze Antworten", pro: false),
    ModelOption(id: "v1:normal", name: "Spark 4", note: "Schnell und ausgewogen", pro: false),
    ModelOption(id: "code11:normal", name: "Bolt 4", note: "Für Code", pro: false),
    ModelOption(id: "v2:normal", name: "Amber 4", note: "Gründlicher", pro: true),
    ModelOption(id: "code15:normal", name: "Atlas 5.8", note: "Ganze Projekte", pro: true),
]

/// Laufende Aufgabe, die eine Unterbrechung der App überstehen soll.
struct OpenTask: Codable {
    var convId: String
    var task: String
    var goal: String?
    var at: Date

    private static let key = "mythos.openTask"
    func save() { UserDefaults.standard.set(try? JSONEncoder().encode(self), forKey: Self.key) }
    static func clear() { UserDefaults.standard.removeObject(forKey: key) }
    static func load() -> OpenTask? { UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(OpenTask.self, from: $0) } }
}

@MainActor
final class ChatStore: ObservableObject {
    @Published var conversations: [Conversation] = []
    @Published var messages: [ChatMessage] = []
    @Published var currentId: String? {
        didSet { if !worker, !parked { UserDefaults.standard.set(currentId, forKey: Self.lastChatKey) } }
    }
    @Published var loadingList = false
    @Published var loadingChat = false
    @Published var busy = false
    @Published var error: String?
    @Published var suggestions: [String] = []
    @Published var webSearch = false
    /// /goal: Mythos arbeitet selbstständig Schritt für Schritt, bis das Ziel erreicht ist (wie im Web).
    @Published var goal: Goal?
    /// Code-Bereich: Dieser Chat arbeitet in einem GitHub-Repo (nil = normaler Chat).
    @Published var repo: RepoBinding?
    private var repoBindings = RepoBindings.all

    /// Mehrere Chats arbeiten gleichzeitig: immer in den aktuellen Stand schreiben, nie eine alte Liste zurücklegen.
    private func remember(_ binding: RepoBinding, for id: String) {
        var all = RepoBindings.all
        all[id] = binding
        RepoBindings.all = all
        repoBindings = all
        Task { await SettingsSync.run() }
    }

    /// Angepinntes und Code-Sitzungen kamen gerade aus dem Konto (andere Geräte).
    func reloadAccountLists() {
        repoBindings = RepoBindings.all
        let pins = UserDefaults.standard.stringArray(forKey: ChatPins.key) ?? []
        if pins != pinned { pinned = pins } else { objectWillChange.send() }
    }

    struct Goal: Equatable {
        enum Status: String { case running = "läuft", done = "erreicht", stopped = "gestoppt", limit = "Limit erreicht" }
        var text: String
        var step = 1
        var status = Status.running
        /// Von Mythos selbst gestartet („[WEITER: …]“), nicht per /goal.
        var auto = false
        /// Beendet, weil mehrere Schritte hintereinander nichts Neues gebracht haben.
        var stuck = false
    }
    static let goalMaxSteps = 200
    @Published var model: String = UserDefaults.standard.string(forKey: "mythos.model") ?? "v1:normal" {
        didSet { if !worker { UserDefaults.standard.set(model, forKey: "mythos.model") } }
    }
    @Published private(set) var pinned: [String] = UserDefaults.standard.stringArray(forKey: ChatPins.key) ?? [] {
        didSet { UserDefaults.standard.set(pinned, forKey: ChatPins.key) }
    }

    /// Unsichtbarer Arbeiter: erledigt einen Auftrag aus dem Sprachmodus, ohne den offenen Chat zu stören.
    let worker: Bool
    init(worker: Bool = false) { self.worker = worker }
    /// Verwaltet mehrere Unterhaltungen (ChatHub). `parked`: Dieser Chat arbeitet gerade im Hintergrund.
    weak var hub: ChatHub?
    private var parked = false

    /// Gemeinsames übernehmen, wenn diese Unterhaltung nach vorne kommt.
    func adopt(from other: ChatStore) {
        conversations = other.conversations
        pinned = other.pinned
        repoBindings = RepoBindings.all
        model = other.model
        connectors = other.connectors
        parked = false
        if currentId != nil { UserDefaults.standard.set(currentId, forKey: Self.lastChatKey) }
    }

    /// Diese Unterhaltung verlässt den Bildschirm.
    func leave(parked: Bool) {
        self.parked = parked
        if !parked { serverWait?.cancel(); serverWait = nil; openEpoch += 1 }
    }
    weak var connectors: ConnectorStore?
    private let backend = Backend.shared
    private var sendTask: Task<Void, Never>?
    /// Zählt, wie oft ein anderer Chat geöffnet wurde.
    private(set) var openEpoch = 0
    /// Worum es in dieser Aufgabe geht (für passende Skills) und der mit „/name“ gewählte Skill.
    private var askText = ""
    /// Dienste, die in dieser Aufgabe schon benutzt wurden: Ihre Werkzeuge bleiben in der Anleitung.
    private var usedServices: Set<String> = []
    private var chosenSkill: UserSkill?
    /// Was der letzte Durchlauf wirklich gemacht hat – der Ziel-Modus prüft das.
    private var madeImage = false
    private var usedTool = false
    private var picturesMade = 0
    /// Auftrag, den Mythos im Gespräch an die Coding-KI weitergibt.
    var voiceOrder = ""
    /// Sprachmodus: Sprache des Gesprächs und was gerade im Hintergrund passiert (kommt nur in die kurze Anleitung).
    var voiceLanguage = "de"
    var voiceInfo = ""
    private static let maxPictures = 6

    var modelName: String { modelOptions.first { $0.id == model }?.name ?? "Spark 4" }
    var modelFamily: String { model.components(separatedBy: ":").first ?? model }
    var currentTitle: String {
        guard let id = currentId else { return "Neuer Chat" }
        return conversations.first { $0.id == id }?.displayTitle ?? "Chat"
    }
    /// Sitzung in einem Repo statt normaler Chat.
    func isCode(_ c: Conversation) -> Bool { c.mode == "code" || repoBindings[c.id] != nil }

    // MARK: Laden

    func loadConversations() async {
        if Demo.on { conversations = Demo.conversations; if pinned.isEmpty { pinned = ["demo-1"] }; return }
        // Liste vom letzten Mal sofort zeigen, frische Liste kommt gleich danach.
        if conversations.isEmpty, let data = ChatCache.list, let saved = try? JSONDecoder().decode([Conversation].self, from: data) { conversations = saved }
        loadingList = conversations.isEmpty
        defer { loadingList = false }
        do {
            let data = try await backend.rest("conversations?select=id,title,updated_at,mode&order=updated_at.desc&limit=300")
            conversations = try JSONDecoder().decode([Conversation].self, from: data)
            ChatCache.saveList(data)
            prefetch()
        } catch {
            if conversations.isEmpty, !error.isCancellation { self.error = error.localizedDescription }
        }
    }

    private static func messagesPath(_ id: String) -> String {
        "messages?select=id,role,content,metadata,created_at&conversation_id=eq.\(id)&order=created_at.asc"
    }

    private var prefetching: Task<Void, Never>?
    /// Die neuesten Chats im Hintergrund vorladen, damit sie beim Antippen ohne Warten aufgehen.
    private func prefetch() {
        guard prefetching == nil else { return }
        let due = conversations.prefix(8).filter { c in
            guard c.id != currentId else { return false }
            guard let saved = ChatCache.savedAt(c.id) else { return true }
            return (c.updatedDate ?? .distantPast) > saved
        }.map(\.id)
        guard !due.isEmpty else { return }
        prefetching = Task(priority: .utility) { [weak self] in
            for id in due {
                guard let self, !Task.isCancelled else { break }
                if let data = try? await self.backend.rest(Self.messagesPath(id)) { ChatCache.saveMessages(data, id) }
            }
            self?.prefetching = nil
        }
    }

    // MARK: Zurückkommen in die App
    private static let lastChatKey = "mythos.lastChat", lastActiveKey = "mythos.lastActive"
    /// So lange bleibt man beim Wiederöffnen im letzten Chat (wie bei Claude/ChatGPT); danach startet ein neuer.
    static let resumeWindow: TimeInterval = 45 * 60

    /// Beim Verlassen der App merken, wann zuletzt aktiv.
    func rememberActive() {
        UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: Self.lastActiveKey)
    }

    private var awayTooLong: Bool {
        let t = UserDefaults.standard.double(forKey: Self.lastActiveKey)
        return t > 0 && Date().timeIntervalSince1970 - t > Self.resumeWindow
    }

    /// Kaltstart: den letzten Chat wieder öffnen, wenn er weniger als 45 Minuten her ist.
    func restoreLastChat() async {
        guard !Demo.on, currentId == nil, messages.isEmpty, !awayTooLong,
              let id = UserDefaults.standard.string(forKey: Self.lastChatKey), !id.isEmpty else { return }
        // Nur wenn es den Chat noch gibt (gelöscht auf einem anderen Gerät).
        if !conversations.isEmpty, !conversations.contains(where: { $0.id == id }) { return }
        await open(id)
    }

    /// Warmstart (App lag im Hintergrund): nach über 45 Minuten neuer Chat, sonst im Chat bleiben.
    /// Gibt true zurück, wenn im aktuellen Chat geblieben wird.
    func resumeAfterBackground() -> Bool {
        defer { rememberActive() }
        guard awayTooLong, !busy, currentId != nil else { return true }
        newChat()
        return false
    }

    func open(_ id: String) async {
        if let hub, !worker {
            if hub.chat !== self { await hub.chat.open(id); return }
            if busy || hub.holds(id) {
                if currentId != id { await hub.show(id) }
                return
            }
        }
        guard !busy else { return }
        serverWait?.cancel(); serverWait = nil
        openEpoch += 1
        let epoch = openEpoch
        currentId = id
        messages = []
        suggestions = []
        goal = nil
        repo = repoBindings[id]
        if Demo.on { messages = Demo.messages; return }
        // Gespeicherter Verlauf steht sofort da; das Neueste kommt still dazu.
        if let data = ChatCache.messages(id), let rows = try? JSONDecoder().decode([MessageRow].self, from: data) { messages = rows.compactMap { message(from: $0) } }
        loadingChat = messages.isEmpty
        defer { if epoch == openEpoch { loadingChat = false } }
        await reload(id: id, epoch: epoch)
    }

    /// Verlauf neu holen, z. B. wenn der Server eine unterbrochene Antwort fertig gespeichert hat.
    func refreshCurrent() async {
        guard let id = currentId, !busy, !Demo.on else { return }
        await reload(id: id, epoch: openEpoch)
    }

    private func reload(id: String, epoch: Int, watch: Bool = true) async {
        do {
            let data = try await backend.rest(Self.messagesPath(id))
            let rows = try JSONDecoder().decode([MessageRow].self, from: data)
            ChatCache.saveMessages(data, id)
            guard epoch == openEpoch, currentId == id, !busy else { return }
            messages = rows.compactMap { message(from: $0) }
            // Antwort fehlt noch (App war im falschen Moment zu): Der Server schreibt sie fertig und speichert sie.
            // Statt einer leeren Stelle „schreibt noch“ zeigen und automatisch nachladen.
            if let last = rows.last, last.role == "user", let at = last.createdDate {
                let doneHere = (finishedLocally[id] ?? .distantPast) >= at
                if !doneHere, Date().timeIntervalSince(at) < Self.serverWindow {
                    var wait = ChatMessage(id: "pending-\(id)", role: .assistant, content: "")
                    wait.streaming = true
                    wait.status = "Mythos arbeitet im Hintergrund weiter …"
                    wait.startedAt = at
                    messages.append(wait)
                    if watch { waitForServer(id: id, since: at) }
                } else {
                    messages.append(missingAnswer(id))
                    askOnceMore(id, asked: at)
                }
            }
        } catch {
            // Ohne Netz bleibt der gespeicherte Verlauf lesbar; nur ein leerer Chat meldet den Fehler.
            if epoch == openEpoch, !error.isCancellation, messages.isEmpty { self.error = error.localizedDescription }
        }
    }

    private func message(from row: MessageRow) -> ChatMessage? {
        guard let role = ChatMessage.Role(rawValue: row.role) else { return nil }
        // Rohtext eines Bauschritts, den der Server nach einem Abriss gespeichert hat: gehört nicht in den Chat.
        if role == .assistant, row.content?.contains("<tool name=\"write\" path=") == true || row.content?.contains("<tool name=\"edit\" path=") == true { return nil }
        var m = ChatMessage(id: row.id, role: role, content: role == .tool ? (row.content ?? "") : cleanAnswer(row.content ?? ""),
                            weather: row.metadata?.weather, steps: row.metadata?.steps ?? [],
                            imageURL: row.metadata?.imageURL, attachments: row.metadata?.attachments ?? [],
                            toolName: row.metadata?.tool)
        m.serverId = row.id
        // Früher gespeicherte Fehlerzeilen sind keine Antworten: als „nicht geklappt“ mit „Erneut versuchen“ zeigen.
        if role == .assistant, Kit.noAnswer(m.content) { m.content = Kit.noAnswerText; m.failed = true }
        m.thought = row.metadata?.thought
        m.song = row.metadata?.song
        m.bank = row.metadata?.bank
        m.projekt = row.metadata?.projekt
        m.toolSeconds = row.metadata?.seconds
        m.toolArgs = row.metadata?.args
        if let a = row.metadata?.args, let obj = (try? JSONSerialization.jsonObject(with: Data(a.utf8))) as? [String: Any] { m.toolDetail = ToolText.detail(obj) }
        return m
    }

    private var serverWait: Task<Void, Never>?
    /// Chats, deren letzte Antwort auf diesem Gerät vollständig ankam (dann schreibt der Server nichts mehr nach).
    private var finishedLocally: [String: Date] = [:]
    /// So lange kann der Server höchstens nachschreiben (Funktionen laufen nur wenige Minuten).
    private static let serverWindow: TimeInterval = 6 * 60

    /// Fragen, die schon einmal von selbst neu gestellt wurden (Chat + Zeitpunkt der Frage).
    private var askedOnceMore: Set<String> = []
    /// Auf eine frische Frage kam nie eine Antwort: einmal von selbst neu fragen, statt nur einen Knopf zu zeigen.
    private func askOnceMore(_ id: String, asked: Date) {
        guard !worker, currentId == id, !busy, Date().timeIntervalSince(asked) < 3600,
              askedOnceMore.insert("\(id)|\(Int(asked.timeIntervalSince1970))").inserted else { return }
        regenerate()
    }

    private func missingAnswer(_ id: String) -> ChatMessage {
        var m = ChatMessage(id: "pending-\(id)", role: .assistant, content: "Hier ist keine Antwort angekommen.")
        m.failed = true
        return m
    }

    /// Alle 3 s nachsehen, ob der Server die Antwort gespeichert hat (höchstens 15 Minuten nach der Frage).
    private func waitForServer(id: String, since: Date) {
        guard serverWait == nil else { return }
        serverWait = Task { [weak self] in
            while !Task.isCancelled, Date().timeIntervalSince(since) < Self.serverWindow {
                try? await Task.sleep(nanoseconds: 3_000_000_000)
                guard let self, !Task.isCancelled else { return }
                guard self.currentId == id, !self.busy, self.messages.last?.id == "pending-\(id)" else { break }
                await self.reload(id: id, epoch: self.openEpoch, watch: false)
                if self.messages.last?.id != "pending-\(id)" {
                    if let last = self.messages.last, last.role == .assistant {
                        Haptics.success()
                        let elapsed = Date().timeIntervalSince(since)
                        if elapsed >= 30 { Notifier.answerReady(convId: id, title: self.title(of: id), preview: last.content, elapsed: elapsed, viewing: true) }
                    }
                    break
                }
            }
            // Nichts gekommen: statt ewig „schreibt fertig“ ehrlich sagen und „Erneut versuchen“ anbieten.
            if let self, !Task.isCancelled, self.currentId == id, let i = self.messages.lastIndex(where: { $0.id == "pending-\(id)" }), self.messages[i].streaming {
                self.messages[i] = self.missingAnswer(id)
                self.serverWait = nil
                self.askOnceMore(id, asked: since)
            }
            self?.serverWait = nil
        }
    }

    /// Nach einem Neustart der App: unterbrochene Aufgabe im Repo oder Ziel-Modus fortsetzen (nicht, wenn du sie gestoppt hast).
    func resumeInterrupted() async {
        guard !Demo.on, !busy, let task = OpenTask.load(), let userId = backend.session?.userId else { return }
        OpenTask.clear()
        guard Date().timeIntervalSince(task.at) < 24 * 3600, conversations.contains(where: { $0.id == task.convId }) else { return }
        if currentId != task.convId || messages.isEmpty { await open(task.convId) }
        guard !busy, currentId == task.convId else { return }
        serverWait?.cancel(); serverWait = nil
        messages.removeAll { $0.id.hasPrefix("pending-") }
        busy = true
        error = nil
        askText = task.task
        chosenSkill = nil
        picturesMade = 0
        if let g = task.goal { goal = Goal(text: g) }
        let history = historyForModel()
        start { [weak self] in
            await self?.run(text: "Die App wurde zwischendurch geschlossen. Prüfe kurz den Stand und mach genau dort weiter, wo du aufgehört hast. Aufgabe: \(task.task)",
                            attachments: [], history: history, userId: userId, voice: false, search: false, saveQuestion: false)
            await self?.continueGoal(userId: userId)
            await self?.continueAuto(task: task.task, userId: userId)
        }
    }

    func title(of id: String) -> String {
        conversations.first { $0.id == id }?.displayTitle ?? "Mythos"
    }

    /// Leerer Chat. Arbeitet Mythos hier noch, läuft das im Hintergrund weiter; zurück kommt der Chat, der jetzt vorne steht.
    @discardableResult
    func newChat() -> ChatStore {
        if let hub, !worker {
            if hub.chat !== self { return hub.chat.newChat() }
            if busy { return hub.fresh() }
        }
        guard !busy else { return self }
        serverWait?.cancel(); serverWait = nil
        openEpoch += 1
        currentId = nil
        messages = []
        suggestions = []
        webSearch = false
        goal = nil
        repo = nil
        ProjectStore.shared.activeId = nil
        return self
    }

    /// Neue Code-Sitzung in einem GitHub-Repo (Code-Bereich).
    @discardableResult
    func startRepoSession(_ binding: RepoBinding) -> ChatStore {
        let store = newChat()
        store.repo = binding
        return store
    }

    /// Repo-Werkzeuge haben z. B. einen Arbeits-Branch angelegt: für diesen Chat merken.
    func setRepo(_ binding: RepoBinding) {
        repo = binding
        if let id = currentId { remember(binding, for: id) }
    }

    /// Chats, die in einem Repo arbeiten (für die Liste im Code-Bereich).
    var repoSessions: [RepoSession] {
        conversations.compactMap { c in repoBindings[c.id].map { RepoSession(conversation: c, binding: $0) } }
    }

    func isRepoSession(_ id: String) -> Bool { repoBindings[id] != nil }

    func delete(_ conversation: Conversation) async {
        let before = conversations
        conversations.removeAll { $0.id == conversation.id }
        pinned.removeAll { $0 == conversation.id }
        if currentId == conversation.id { stop(); newChat() } else { hub?.stop(conversation.id) }
        ChatCache.remove(conversation.id)
        do { _ = try await backend.rest("conversations?id=eq.\(conversation.id)", method: "DELETE") }
        catch {
            conversations = before
            self.error = "Chat konnte nicht gelöscht werden."
        }
    }

    func rename(_ id: String, to raw: String) async {
        let title = String(raw.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
        guard !title.isEmpty, let i = conversations.firstIndex(where: { $0.id == id }) else { return }
        conversations[i].title = title
        _ = try? await backend.rest("conversations?id=eq.\(id)", method: "PATCH", json: ["title": title])
    }

    func togglePin(_ id: String) {
        Haptics.tap()
        if pinned.contains(id) { pinned.removeAll { $0 == id } } else { pinned.insert(id, at: 0) }
        Task { await SettingsSync.run() }
    }

    /// Ganzen Chat als Text (zum Teilen).
    func transcript() -> String {
        messages.filter { $0.role != .tool && !$0.failed }.map { m in
            (m.role == .user ? "Du: " : "Mythos: ") + SmartUI.strip(m.content)
        }.joined(separator: "\n\n")
    }

    // MARK: Zwischennachrichten

    /// Was der Nutzer während der Arbeit wollte und beim nächsten Schritt drankommt.
    private var inbox: [String] = []
    private func takeInbox() -> [String] { let all = inbox; inbox = []; return all }

    /// Nachricht während der Arbeit: Ein kleines schnelles Modell antwortet sofort, ein Wunsch geht an die laufende Aufgabe.
    private func sendSide(_ text: String, attachments: [ChatAttachment]) {
        let shown = text.isEmpty ? "Schau dir das an." : text
        let task = shown + attachments.map { "\n[Anhang: \($0.name) (\($0.mime)) — \($0.url)]" }.joined()
        let direct = !attachments.isEmpty || Kit.sideWish(shown)
        if direct { inbox.append(task) }
        // Vor die laufende Nachricht: Die bleibt unten und wird weiter gefüllt.
        var mine = ChatMessage(role: .user, content: shown, attachments: attachments)
        mine.side = true
        var reply = ChatMessage(role: .assistant, content: "")
        reply.side = true
        reply.streaming = true
        reply.startedAt = Date()
        let from = messages.lastIndex { $0.role == .user && !$0.side && !$0.isAutoStep }
        let doing = messages.last { $0.streaming && !$0.side }?.status ?? ""
        let done = messages[(from.map { $0 + 1 } ?? messages.count)...]
            .filter { $0.role == .assistant && !$0.side && !$0.streaming && !$0.content.isEmpty }
            .map { $0.content.replacingOccurrences(of: "```[\\s\\S]*?(```|$)", with: "", options: .regularExpression) }
        let place = messages.lastIndex { $0.streaming && !$0.side } ?? messages.count
        messages.insert(contentsOf: [mine, reply], at: place)
        Haptics.tap()
        let rules = Kit.sideRules(wish: askText, doing: doing, done: Array(done))
        Task { [weak self] in
            let answer = await self?.quickAnswer(rules, shown) ?? ""
            guard let self else { return }
            let said = Kit.sideSplit(answer, asked: shown)
            self.update(reply.id) { $0.content = said.text; $0.streaming = false; $0.status = nil }
            Haptics.tap()
            if !direct, !said.task.isEmpty { self.inbox.append(task) }
            // Ganz neuer Chat: warten, bis er angelegt ist.
            for _ in 0..<40 where self.currentId == nil { try? await Task.sleep(nanoseconds: 250_000_000) }
            if let convId = self.currentId {
                var meta: [String: Any] = ["side": true]
                if !attachments.isEmpty { meta["attachments"] = attachments.map { ["url": $0.url, "name": $0.name, "mime": $0.mime] } }
                _ = await self.insert(["conversation_id": convId, "role": "user", "content": shown, "metadata": meta])
                let saved = await self.insert(["conversation_id": convId, "role": "assistant", "content": said.text, "metadata": ["client": "ios", "side": true] as [String: Any]])
                self.update(reply.id) { $0.serverId = saved }
            }
            // Die Arbeit war inzwischen fertig: den Wunsch gleich noch umsetzen.
            if !self.busy, !self.inbox.isEmpty { self.busy = true; self.start {} }
        }
    }

    /// Wünsche von unterwegs, die nach dem Ende der Aufgabe noch offen sind.
    private func workOff() async {
        while !inbox.isEmpty, !Task.isCancelled, let userId = backend.session?.userId {
            let tasks = takeInbox(), text = tasks.joined(separator: "\n")
            askText = text
            if repo == nil, let project = messages.last(where: { $0.projekt != nil })?.projekt, Kit.projectTalk(text), let bench = Bench(wish: text, project: project) {
                await build(bench, userId: userId, display: text, saveQuestion: false)
            } else {
                await run(text: Kit.sideNote(tasks).trimmingCharacters(in: .whitespacesAndNewlines), attachments: [], history: historyForModel(), userId: userId, voice: false, search: false, saveQuestion: false)
            }
        }
    }

    // MARK: Senden

    func stop() {
        inbox = []
        if goal?.status == .running { goal?.status = .stopped }
        sendTask?.cancel()
    }

    /// Neue Nachricht. `voice`: kurze, vorlesbare Antwort (Sprachmodus).
    /// `display`: was im Chat steht, wenn ein Befehl aus normaler Sprache erkannt wurde (z. B. „Erstelle mir ein Widget …“).
    func send(_ raw: String, attachments: [ChatAttachment] = [], voice: Bool = false, display: String? = nil) {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty || !attachments.isEmpty, let userId = backend.session?.userId else { return }
        if busy {
            if !voice { sendSide(text, attachments: attachments) }
            return
        }
        var shown = text.isEmpty ? "Was siehst du hier?" : text
        // /goal <ziel>: Ziel merken, dann läuft die Antwort-Schleife weiter, bis es erreicht ist.
        if let m = text.range(of: "^/goal\\b\\s*", options: [.regularExpression, .caseInsensitive]) {
            let target = String(text[m.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
            if target.isEmpty {
                localReply("So geht's:\n```\n/goal <dein Ziel>\n```\nBeispiel: `/goal Schreib mir einen kompletten Businessplan für einen Minecraft-Server`\n\nMythos macht dann einen Plan und arbeitet Schritt für Schritt selbstständig weiter, bis das Ziel erreicht ist. Mit dem Stopp-Knopf hältst du es jederzeit an.")
                return
            }
            goal = Goal(text: target)
            shown = "Ziel: \(target)"
        } else {
            goal = nil
        }
        // Echte Bilder: /image, „Mach mir ein Bild von …“, ein Foto bearbeiten oder das letzte Bild ändern.
        let lastPicture = messages.last { $0.role == .assistant && ($0.imageURL != nil || !$0.content.isEmpty) }?.imageURL
        let photo = attachments.first(where: \.isImage)?.url
        let seen = photo ?? messages.last { $0.role == .user && $0.attachments.contains(where: \.isImage) }?.attachments.last(where: \.isImage)?.url
        if !voice, goal == nil, repo == nil, let figure = Kit.modelReel(text, photo: seen) {
            busy = true
            error = nil
            suggestions = []
            messages.append(ChatMessage(role: .user, content: shown, attachments: attachments))
            Haptics.tap()
            start { [weak self] in await self?.showReel(figure, attachments: attachments, userId: userId, display: shown) }
            return
        }
        let wish = voice || goal != nil || webSearch || (repo != nil && !text.hasPrefix("/")) ? nil : Kit.imageWish(text, photo: photo != nil, last: lastPicture != nil)
        if let wish, wish.mode == "help" {
            localReply("Beschreib, was auf dem Bild sein soll:\n```\n/image ein Leuchtturm bei Sonnenuntergang, Ölgemälde\n```\nMit einem angehängten Foto bearbeite ich das Foto: `/image Hintergrund durch einen Strand ersetzen`. Du kannst es auch einfach normal schreiben.")
            return
        }
        let lastSong = messages.last { $0.role == .assistant }?.song
        let tune = wish != nil || voice || goal != nil || webSearch || !attachments.isEmpty || (repo != nil && !text.hasPrefix("/")) ? nil : Kit.musicWish(text, last: lastSong != nil)
        if let tune, tune.help {
            localReply(Kit.musicHelp)
            return
        }
        // Eigene Befehle: Skills („/referate …“) und verbundene Connectoren („/notion …“).
        var forModel: String?
        chosenSkill = nil
        if let own = SkillStore.shared.command(text) {
            chosenSkill = own.skill
            forModel = own.task.isEmpty ? "Hilf mir mit dem Skill „\(own.skill.name)“. Sag kurz, was du dafür von mir brauchst." : own.task
        } else if text.hasPrefix("/"), let task = Kit.connectorTask(text, connectorCommands()) {
            forModel = task
        }
        askText = goal?.text ?? forModel ?? text
        picturesMade = 0
        busy = true
        error = nil
        suggestions = []
        let history = historyForModel()
        let visible = display ?? shown
        messages.append(ChatMessage(role: .user, content: visible, attachments: attachments))
        Haptics.tap()
        let search = webSearch
        if let wish {
            start { [weak self] in
                await self?.paint(wish, said: text, photo: photo ?? lastPicture, attachments: attachments, userId: userId, display: visible)
            }
            return
        }
        if let tune, let spec = Music.spec(tune.prompt, from: tune.again ? lastSong?.spec : nil) {
            start { [weak self] in
                await self?.compose(Song(prompt: tune.prompt, spec: spec), spec, userId: userId, display: visible)
            }
            return
        }
        let question = forModel ?? shown
        // Große Bauwünsche und Änderungen an einem Projekt aus diesem Chat: Werkbank, Schritt für Schritt.
        if goal == nil, repo == nil, !voice, !search, forModel == nil, attachments.isEmpty, !text.hasPrefix("/") {
            let project = messages.last { $0.projekt != nil }?.projekt
            let fresh = Kit.bankWish(text) && WidgetSpec.prompt(for: text) == nil
            // Große Datei aus dem Chat: ab jetzt in kleinen Schritten ändern statt alles neu zu schreiben.
            let file = fresh || project != nil ? nil : Kit.adoptFile(history + [["role": "user", "content": text]], text)
            if fresh || file != nil || (project != nil && Kit.projectTalk(text)), let bench = Bench(wish: text, project: fresh ? nil : project ?? file) {
                start { [weak self] in await self?.build(bench, userId: userId, display: visible, adopted: file != nil) }
                return
            }
        }
        start { [weak self] in
            await self?.run(text: question, attachments: attachments, history: history, userId: userId, voice: voice, search: search, saveQuestion: true, display: visible)
            await self?.continueGoal(userId: userId)
            await self?.continueAuto(task: question, userId: userId)
        }
    }

    /// Liegt in diesem Chat etwas Gebautes (Datei, Seite, Spiel) oder ein Repo? Dann gehen Änderungswünsche hierher.
    var hasBuild: Bool {
        repo != nil || messages.contains { $0.role == .assistant && $0.content.contains("```") && ($0.content.contains("<html") || $0.content.contains("```datei:") || $0.content.contains("```html")) }
    }

    /// Was Mythos in diesem Chat gerade tut („Schreibt den Code …“).
    var workingOn: String { messages.last { $0.role == .assistant && $0.streaming }?.status ?? "" }

    /// Kurz, worum es zuletzt ging – damit das Gespräch Bescheid weiß, ohne den ganzen Code zu schicken.
    var gist: String {
        let last = messages.filter { $0.role != .tool && !$0.failed }.suffix(3).map { m in
            let plain = SmartUI.strip(m.content).replacingOccurrences(of: "```[\\s\\S]*?(```|$)", with: "[Code]", options: .regularExpression)
            return (m.role == .user ? "Nutzer: " : "Coder: ") + String(plain.prefix(200)).replacingOccurrences(of: "\n", with: " ")
        }
        return last.isEmpty ? "" : "Im Chat ging es zuletzt um:\n" + last.joined(separator: "\n")
    }

    /// Sprachmodus: Bitte und kurze Bestätigung in den Chat schreiben (die Arbeit läuft woanders).
    func noteVoice(_ said: String, reply: String) {
        messages.append(ChatMessage(role: .user, content: said))
        messages.append(ChatMessage(role: .assistant, content: reply))
    }

    /// Große Aufgabe ohne /goal: Schreibt Mythos am Ende „[WEITER: …]“, macht die App selbst weiter – sonst nicht.
    private func continueAuto(task: String, userId: String) async {
        guard goal == nil || goal?.auto == true else { return }
        var step = 1
        while !Task.isCancelled {
            guard let last = messages.last(where: { $0.role == .assistant && !$0.side }), !last.failed,
                  let next = SmartUI.workNext(last.content) else {
                if goal?.auto == true, goal?.status == .running { goal?.status = .done; Haptics.success() }
                return
            }
            if step > SmartUI.workMaxSteps { goal?.status = .limit; return }
            step += 1
            goal = Goal(text: String(task.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).prefix(120)), step: step, status: .running, auto: true)
            let cont = "Weiter: \(next)"
            let history = historyForModel()
            messages.append(ChatMessage(role: .user, content: cont))
            await run(text: cont, attachments: [], history: history, userId: userId, voice: false, search: false, saveQuestion: true)
        }
        if goal?.auto == true, goal?.status == .running { goal?.status = .stopped }
    }

    /// Antwort nur in der App zeigen (Hilfe-Texte), nicht speichern.
    func localReply(_ text: String) {
        messages.append(ChatMessage(role: .assistant, content: text))
    }

    func stopGoal() {
        if goal?.status == .running { goal?.status = .stopped }
        stop()
    }

    /// /goal: nach jeder Antwort prüfen, ob das Ziel erreicht ist, sonst den nächsten Schritt anstoßen.
    private func continueGoal(userId: String) async {
        var before: [String] = [], idle = 0
        while let g = goal, g.status == .running {
            guard !Task.isCancelled else { goal?.status = .stopped; return }
            let last = messages.last(where: { $0.role == .assistant && !$0.side })
            if last == nil || last?.failed == true { goal?.status = .stopped; return }
            // Hat der Schritt wirklich etwas gebracht? Leere Ankündigungen und Wiederholungen gehen mit klarer Ansage zurück.
            let answer = last?.content ?? ""
            let check = Kit.goalCheck(answer, step: g.step, before: before, image: madeImage, tool: usedTool)
            before.append(answer)
            idle = check.weak ? idle + 1 : 0
            let claimsDone = answer.range(of: "[ZIEL ERREICHT]", options: .caseInsensitive) != nil
            if check.done || (idle >= 3 && claimsDone) {
                goal?.status = .done
                Haptics.success()
                return
            }
            if idle >= 3 { goal?.stuck = true; goal?.status = .limit; return }
            if g.step >= Self.goalMaxSteps { goal?.status = .limit; return }
            goal?.step += 1
            let cont = Kit.goalStep(g.text, step: g.step + 1, check: check)
            let history = historyForModel()
            messages.append(ChatMessage(role: .user, content: cont))
            await run(text: cont, attachments: [], history: history, userId: userId, voice: false, search: false, saveQuestion: true)
        }
    }

    /// Letzte Antwort neu erzeugen.
    func regenerate() {
        guard !busy, let userId = backend.session?.userId,
              let lastUser = messages.lastIndex(where: { $0.role == .user }) else { return }
        let question = messages[lastUser]
        let removed = messages[(lastUser + 1)...].filter { $0.role != .user }
        messages.removeSubrange((lastUser + 1)...)
        busy = true
        suggestions = []
        let history = historyForModel(upTo: lastUser)
        Haptics.tap()
        start { [weak self] in
            guard let self else { return }
            // Alte Antwort(en) auch auf dem Server löschen, damit der Verlauf sauber bleibt.
            for id in removed.compactMap(\.serverId) {
                _ = try? await self.backend.rest("messages?id=eq.\(id)", method: "DELETE")
            }
            let photo = question.attachments.first(where: \.isImage)?.url
            if self.repo == nil, let figure = Kit.modelReel(question.content, photo: photo) {
                await self.showReel(figure, attachments: question.attachments, userId: userId, display: question.content, saveQuestion: false)
                return
            }
            let before = self.messages.dropLast().last { $0.role == .assistant && ($0.imageURL != nil || !$0.content.isEmpty) }?.imageURL
            if self.repo == nil, let wish = Kit.imageWish(question.content, photo: photo != nil, last: before != nil), wish.mode != "help" {
                await self.paint(wish, said: question.content, photo: photo ?? before, attachments: question.attachments, userId: userId, display: question.content, saveQuestion: false)
                return
            }
            self.askText = question.content
            self.chosenSkill = nil
            self.picturesMade = 0
            await self.run(text: question.content, attachments: question.attachments, history: history, userId: userId,
                           voice: false, search: false, saveQuestion: false)
        }
    }

    private func start(_ work: @escaping () async -> Void) {
        sendTask = Task { [weak self] in
            // Hintergrund-Zeit holt sich jede einzelne Antwort selbst (BackgroundWork in answer()).
            await work()
            await self?.workOff()
            if let open = OpenTask.load(), open.convId == self?.currentId { OpenTask.clear() }
            self?.busy = false
            self?.sendTask = nil
        }
    }

    /// Verlauf im Format der KI: Werkzeug-Ergebnisse als Nutzer-Nachricht, Anhänge als Bild-/Video-Teile.
    private func historyForModel(upTo end: Int? = nil) -> [[String: Any]] {
        let list = end.map { Array(messages[..<$0]) } ?? messages
        // Der Server fasst Älteres selbst zusammen (longMemory.ts): dafür mehr Verlauf mitschicken,
        // vor den letzten 30 Nachrichten aber nur kurzen Text ohne Anhänge.
        let recent = list.filter { !$0.failed && (!$0.content.isEmpty || !$0.attachments.isEmpty || $0.imageURL != nil) }.suffix(150) // Der Server nimmt höchstens 200 Nachrichten an.
        let fullFrom = recent.count - 30
        return recent.enumerated().compactMap { i, m -> [String: Any]? in
            if i < fullFrom {
                guard m.role != .tool, !m.content.isEmpty else { return nil }
                return ["role": m.role == .user ? "user" : "assistant", "content": String(m.content.prefix(2000))]
            }
            switch m.role {
            case .tool: return ["role": "user", "content": Self.toolResult(m.toolName ?? "?", m.content, limit: 6000)]
            case .user: return ["role": "user", "content": Self.content(m.content, m.attachments)]
            case .assistant: return ["role": "assistant", "content": m.content.isEmpty ? "(Das gewünschte Bild wurde erstellt und gezeigt: \(m.imageURL ?? ""))" : m.content]
            }
        }
    }

    static func content(_ text: String, _ attachments: [ChatAttachment]) -> Any {
        guard !attachments.isEmpty else { return text }
        var parts: [[String: Any]] = [["type": "text", "text": text]]
        for a in attachments {
            if a.isVideo {
                parts.append(["type": "video_url", "video_url": ["url": a.url, "name": a.name, "mime": a.mime]])
                if let stills = a.stills {
                    parts.append(["type": "text", "text": "\n[Das nächste Bild sind 12 Standbilder mit Zeitangabe aus dem Video davor. Kannst du das Video selbst nicht ansehen, beantworte die Frage damit, statt aufzugeben. Töne und schnelle Bewegungen fehlen darin.]"])
                    parts.append(["type": "image_url", "image_url": ["url": stills]])
                }
            }
            else if a.isImage { parts.append(["type": "image_url", "image_url": ["url": a.url]]) }
            else { parts.append(["type": "text", "text": "\n[Anhang: \(a.name) (\(a.mime)) — \(a.url)]"]) }
        }
        return parts
    }

    /// Chat anlegen (falls neu) und die Frage nebenher speichern. nil = Chat konnte nicht angelegt werden.
    private func prepare(text: String, attachments: [ChatAttachment], userId: String, saveQuestion: Bool) async -> (convId: String, isNew: Bool)? {
        let isNew = currentId == nil
        let convId: String
        do {
            if let id = currentId {
                convId = id
            } else {
                let data = try await backend.rest("conversations", method: "POST",
                                                  json: ["user_id": userId, "title": fallbackTitle(text), "mode": repo == nil ? "general" : "code"],
                                                  prefer: "return=representation")
                guard let created = try JSONDecoder().decode([Conversation].self, from: data).first else { throw APIError(message: "Chat konnte nicht angelegt werden.") }
                convId = created.id
                currentId = created.id
                if let repo { remember(repo, for: created.id) }
                if let p = ProjectStore.shared.activeId { ProjectStore.shared.assign(created.id, to: p) }
                conversations.insert(created, at: 0)
            }
        } catch {
            let reply = ChatMessage(role: .assistant, content: "")
            messages.append(reply)
            fail(reply.id, error.localizedDescription)
            return nil
        }
        if saveQuestion {
            var row: [String: Any] = ["conversation_id": convId, "role": "user", "content": text]
            if !attachments.isEmpty {
                row["metadata"] = ["attachments": attachments.map { a -> [String: Any] in
                    var row: [String: Any] = ["url": a.url, "name": a.name, "mime": a.mime]
                    if let stills = a.stills { row["stills"] = stills }
                    return row
                }]
            }
            // Speichern läuft nebenher – Mythos fängt sofort an zu antworten. Alles, was danach gespeichert wird,
            // wartet auf diese Zeile (insert), damit die Reihenfolge im Chat stimmt.
            let localId = messages.last(where: { $0.role == .user })?.id
            questionSave = Task { [weak self] in
                let saved = await self?.store(row)
                if let self, let i = self.messages.firstIndex(where: { $0.id == localId }) { self.messages[i].serverId = saved }
            }
        }
        return (convId, isNew)
    }

    // MARK: Feste Antworten

    /// Fertige Antwort zeigen, ohne ein Modell zu fragen (3D-Figur aus einem Bild).
    private func showReel(_ reel: Kit.Reel, attachments: [ChatAttachment], userId: String, display: String, saveQuestion: Bool = true) async {
        guard let (convId, isNew) = await prepare(text: display, attachments: attachments, userId: userId, saveQuestion: saveQuestion) else { return }
        var reply = ChatMessage(role: .assistant, content: "")
        reply.streaming = true
        reply.status = reel.status
        reply.startedAt = Date()
        messages.append(reply)
        let end = Date().addingTimeInterval(reel.wait)
        while !Task.isCancelled, Date() < end { try? await Task.sleep(nanoseconds: 400_000_000) }
        guard !Task.isCancelled else { messages.removeAll { $0.id == reply.id }; return }
        let content = reel.text
        update(reply.id) { $0.content = content; $0.streaming = false; $0.status = nil }
        Haptics.success()
        let saved = await insert(["conversation_id": convId, "role": "assistant", "content": content, "metadata": ["client": "ios"]])
        update(reply.id) { $0.serverId = saved }
        await touch(convId)
        if isNew { Task { await self.autoTitle(convId, display, "Bild als 3D-Figur") } }
    }

    // MARK: Bilder

    /// Echtes Bild erstellen oder bearbeiten (AI Create) und wie jede andere Antwort speichern.
    private func paint(_ wish: Kit.Wish, said: String, photo: String?, attachments: [ChatAttachment], userId: String, display: String, saveQuestion: Bool = true) async {
        let recent = messages.dropLast().suffix(6).filter { $0.role != .tool && !$0.content.isEmpty }
            .map { ($0.role == .user ? "Nutzer: " : "Mythos: ") + String($0.content.prefix(500)) }.joined(separator: "\n")
        guard let (convId, isNew) = await prepare(text: display, attachments: attachments, userId: userId, saveQuestion: saveQuestion) else { return }
        let background = BackgroundWork("Mythos-Bild") {}
        defer { background.end() }
        var reply = ChatMessage(role: .assistant, content: "")
        reply.streaming = true
        reply.status = wish.mode == "edit" ? "Bearbeitet dein Bild …" : "Erstellt dein Bild …"
        reply.startedAt = Date()
        messages.append(reply)
        let prompt = Kit.imagePrompt(from: await quickAnswer(Kit.imagePromptAsk(wish, recent: recent), "Gib nur den englischen Text aus."), wish: wish)
        var made = AIImage.Outcome.failed("Abgebrochen.")
        if !Task.isCancelled {
            made = await AIImage.make(mode: wish.mode, prompt: prompt.isEmpty ? wish.prompt : prompt, width: wish.width, height: wish.height, photo: photo, said: said)
        }
        if Task.isCancelled {
            messages.removeAll { $0.id == reply.id }
        } else {
            await finishPicture(reply.id, made, said: wish.prompt.isEmpty ? said : wish.prompt, convId: convId)
        }
        await touch(convId)
        if isNew { Task { await self.autoTitle(convId, display, "Bild: " + wish.prompt) } }
    }

    // MARK: Musik

    /// Song auf dem Gerät komponieren: Der Player rechnet selbst, hier geht es nur um Nachricht und Verlauf.
    private func compose(_ song: Song, _ spec: SongSpec, userId: String, display: String) async {
        guard let (convId, isNew) = await prepare(text: display, attachments: [], userId: userId, saveQuestion: true) else { return }
        let said = Kit.musicSaid(spec)
        var reply = ChatMessage(role: .assistant, content: said)
        reply.song = song
        reply.songFresh = true
        messages.append(reply)
        Haptics.success()
        let saved = await insert(["conversation_id": convId, "role": "assistant", "content": said, "metadata": Self.songMeta(song)])
        update(reply.id) { $0.serverId = saved }
        await touch(convId)
        if isNew { Task { await self.autoTitle(convId, display, "Song: " + spec.title) } }
    }

    private static func songMeta(_ song: Song) -> [String: Any] {
        ["client": "ios", "song": ["prompt": song.prompt, "spec": song.spec?.json ?? [:]] as [String: Any]]
    }

    /// „Neue Version“ am Song: im Verlauf behalten, damit überall dieselbe Version spielt.
    func keepSong(_ id: String, _ spec: SongSpec) {
        guard let m = messages.first(where: { $0.id == id }), var song = m.song else { return }
        song.spec = spec
        let said = Kit.musicSaid(spec)
        update(id) { $0.song = song; $0.content = said }
        guard let row = m.serverId else { return }
        Task { _ = try? await backend.rest("messages?id=eq.\(row)", method: "PATCH", json: ["content": said, "metadata": Self.songMeta(song)]) }
    }

    private func finishPicture(_ id: String, _ made: AIImage.Outcome, said: String, convId: String) async {
        var row: [String: Any] = ["conversation_id": convId, "role": "assistant"]
        switch made {
        case .image(let url):
            Haptics.success()
            update(id) { $0.imageURL = url; $0.streaming = false; $0.status = nil }
            row["content"] = ""
            row["metadata"] = ["client": "ios", "image": ["url": url, "prompt": said]] as [String: Any]
        case .failed(let why):
            Haptics.warning()
            update(id) { $0.content = why; $0.streaming = false; $0.status = nil }
            row["content"] = why
            row["metadata"] = ["client": "ios"]
        }
        let saved = await insert(row)
        update(id) { $0.serverId = saved }
    }

    /// Kurze Nebenfrage ans Modell (Instant-Stufe), ohne sie im Chat zu zeigen. Leer nach 9 Sekunden.
    private func quickAnswer(_ system: String, _ ask: String) async -> String {
        let backend = self.backend
        return await withTaskGroup(of: String.self) { group in
            group.addTask {
                guard let (bytes, response) = try? await backend.stream(function: "chat", body: [
                    "mythos": "v1:instant", "messages": [["role": "system", "content": system], ["role": "user", "content": ask]],
                ]), response.statusCode == 200 else { return "" }
                var out = ""
                do {
                    for try await line in bytes.lines where line.hasPrefix("data:") {
                        let payload = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                        if payload == "[DONE]" || out.count > 2000 { break }
                        guard let event = (try? JSONSerialization.jsonObject(with: Data(payload.utf8))) as? [String: Any],
                              let delta = (event["choices"] as? [[String: Any]])?.first?["delta"] as? [String: Any] else { continue }
                        out += (delta["content"] as? String) ?? ""
                    }
                } catch { return "" }
                return out
            }
            group.addTask { try? await Task.sleep(nanoseconds: 9_000_000_000); return "" }
            let first = await group.next() ?? ""
            group.cancelAll()
            return first
        }
    }

    // MARK: Eigene Befehle und eingebaute Werkzeuge

    /// „/notion“, „/notion:suche“ … aus den verbundenen Connectoren.
    func connectorCommands() -> [Kit.Command] {
        let active = connectors?.activeTools ?? []
        var servers: [(name: String, tools: [[String: Any]])] = []
        for t in active {
            let tool: [String: Any] = ["name": t.tool.name, "description": t.tool.description]
            if let i = servers.firstIndex(where: { $0.name == t.connector.name }) { servers[i].tools.append(tool) } else { servers.append((t.connector.name, [tool])) }
        }
        return Kit.connectorCommands(servers.map { ["name": $0.name, "tools": $0.tools] },
                                     taken: SlashCommand.all.map(\.cmd) + SkillStore.shared.active.map { "/" + $0.id })
    }

    /// Eingebaute Werkzeuge: Skill nachlesen oder ein echtes Bild erstellen. Gibt das Ergebnis fürs Modell zurück.
    private func builtIn(_ call: ToolCall, convId: String, asked: String) async -> String {
        if call.name == Kit.skillTool {
            let wanted = ((call.arguments["name"] as? String) ?? "").lowercased()
            return SkillStore.shared.active.first { $0.name.lowercased() == wanted || $0.id == wanted }?.text ?? "Diesen Skill gibt es nicht."
        }
        guard picturesMade < Self.maxPictures else { return "In dieser Aufgabe sind schon genug Bilder entstanden. Mach ohne weiteres Bild weiter." }
        let edit = (call.arguments["edit"] as? NSNumber)?.boolValue ?? false
        let prompt = (call.arguments["prompt"] as? String) ?? asked
        let photo = edit ? messages.last(where: { $0.imageURL != nil })?.imageURL ?? messages.last(where: { $0.attachments.contains(where: \.isImage) })?.attachments.first(where: \.isImage)?.url : nil
        var reply = ChatMessage(role: .assistant, content: "")
        reply.streaming = true
        reply.status = edit ? "Bearbeitet das Bild …" : "Erstellt ein Bild …"
        reply.startedAt = Date()
        messages.append(reply)
        func pixels(_ key: String) -> Int { (call.arguments[key] as? NSNumber)?.intValue ?? 1024 }
        let made = await AIImage.make(mode: edit ? "edit" : "create", prompt: prompt, width: pixels("width"), height: pixels("height"), photo: photo, said: asked)
        switch made {
        case .image(let url):
            picturesMade += 1
            madeImage = true
            await finishPicture(reply.id, made, said: prompt, convId: convId)
            return "Das Bild ist fertig und der Nutzer sieht es schon. Adresse (zum Einbauen in Dateien): \(url)\nSchreib das Bild nicht noch einmal hin."
        case .failed(let why):
            messages.removeAll { $0.id == reply.id }
            return "Kein Bild: \(why)\nSag das dem Nutzer ehrlich mit dem Link, versuch es nicht noch einmal und mach mit dem Rest weiter."
        }
    }

    private func run(text: String, attachments: [ChatAttachment], history: [[String: Any]], userId: String,
                     voice: Bool, search: Bool, saveQuestion: Bool, display: String? = nil) async {
        madeImage = false
        usedTool = false
        // 1. Chat anlegen (falls neu) und die Frage speichern.
        guard let (convId, isNew) = await prepare(text: display ?? text, attachments: attachments, userId: userId, saveQuestion: saveQuestion) else { return }

        // Aufgabe merken: Schließt iOS die App mittendrin, geht es beim nächsten Öffnen von selbst weiter.
        if repo != nil || goal?.status == .running {
            OpenTask(convId: convId, task: askText, goal: goal?.auto == false ? goal?.text : nil, at: Date()).save()
        }

        // 2. Antwort holen; ruft die KI ein Werkzeug auf, ausführen und weitermachen (höchstens 8 Runden –
        //    genug für Aufträge, die erst fertig werden müssen, z. B. ein Canva-Bild).
        var forModel = history
        // Folgt die Nachricht auf ein Widget („mach es blau“, „füge Wetter hinzu“), bleibt Mythos beim Widget-Format.
        let afterWidget = (history.last { ($0["role"] as? String) == "assistant" }?["content"] as? String)?.contains("```mythos-widget") ?? false
        var question = Self.content(WidgetSpec.prompt(for: text, afterWidget: afterWidget) ?? PixelImage.prompt(for: text) ?? grafikPrompt(text) ?? (search && !text.hasPrefix("/") ? "/research " + text : text), attachments)
        var finalAnswer = ""
        var nudged = false
        var pollWait: Double = 0
        var repairs = 0
        var fixing = ""
        /// Die eine Nachricht mit dem Ergebnis, solange noch getestet und nachgebessert wird.
        var card: String?
        var best: (text: String, problems: Int)?
        let began = Date()
        patchTries = 0
        usedServices = []
        let rounds = repo != nil ? 400 : goal?.status == .running ? 40 : 12
        for round in 0..<rounds {
            guard !Task.isCancelled else { break }
            if round > 0 {
                let news = Kit.sideNote(takeInbox())
                if !news.isEmpty {
                    if let q = question as? String { question = q + news } else if let parts = question as? [[String: Any]] { question = parts + [["type": "text", "text": news]] }
                }
            }
            let outcome = await answer(convId: convId, history: forModel, question: question, userId: userId, voice: voice, lastText: text, status: fixing, hidden: card != nil)
            fixing = ""
            // Eine Nachbesserung ersetzt die gezeigte Fassung. Kam nichts Brauchbares, bleibt die alte stehen.
            var replaced = true
            if let card { replaced = await merge(outcome, into: card) }
            guard let outcome else { break }
            if card != nil, !replaced, outcome.toolCall == nil, outcome.patchFix == nil { break }
            finalAnswer = outcome.text
            forModel = Self.trimmed(forModel)
            // Ein Teil der gezielten Änderungen passte nicht auf die Datei: nur diese Stellen noch einmal holen.
            if let fix = outcome.patchFix, round < rounds - 1, !Task.isCancelled {
                forModel.append(["role": "user", "content": question])
                forModel.append(["role": "assistant", "content": outcome.raw])
                question = fix
                if card == nil, outcome.raw.contains("```"), let id = messages.last(where: { $0.role == .assistant && !$0.side })?.id {
                    card = id
                    update(id) { $0.streaming = true; $0.status = "Bessert eine Stelle nach …" }
                }
                continue
            }
            // Nichts geschrieben oder kaputter Werkzeug-Aufruf: einmal still nachhaken statt „keine Antwort“ zu zeigen.
            let brokenCall = outcome.toolCall == nil && (outcome.raw.range(of: "<tool_call|<tool_use|<tool>|```tool_call", options: .regularExpression) != nil)
            if outcome.toolCall == nil, outcome.text.isEmpty || brokenCall, !nudged, round < rounds - 1, !Task.isCancelled {
                nudged = true
                if let i = messages.lastIndex(where: { $0.role == .assistant && $0.failed && !$0.side }) { messages.remove(at: i) }
                forModel.append(["role": "user", "content": question])
                forModel.append(["role": "assistant", "content": outcome.raw.isEmpty ? "…" : outcome.raw])
                question = brokenCall
                    ? "Dein Werkzeug-Aufruf war kein gültiges JSON und wurde nicht ausgeführt. Schreib jetzt NUR den Aufruf noch einmal korrekt als <tool_call>{\"name\": \"…\", \"arguments\": {…}}</tool_call> mit allen Pflichtfeldern – ohne deinen Text davor zu wiederholen."
                    : "Du hast gerade nichts geschrieben. Antworte jetzt dem Nutzer auf seine letzte Nachricht" + (round > 0 ? " und nutze dafür die Werkzeug-Ergebnisse." : ".")
                continue
            }
            // Fertige Seite, Spiel oder Widget wirklich ausprobieren. Klappt etwas nicht, bessert Mythos still nach:
            // Der Nutzer sieht die ganze Zeit eine Karte und bekommt am Ende genau eine Fassung.
            if outcome.toolCall == nil, !voice, Self.testable(outcome.raw), let id = card ?? messages.last(where: { $0.role == .assistant && !$0.side })?.id {
                card = id
                update(id) { $0.streaming = true; $0.status = "Testet das Ergebnis …" }
                let widget = outcome.raw.contains("```" + WidgetSpec.language)
                var problems = widget ? WidgetSpec.problems(in: outcome.raw) : []
                if !widget, let page = GameEngine.page(in: outcome.raw) { problems = await PageTest.run(page) }
                if best == nil || problems.count < best!.problems { best = (outcome.text, problems.count) }
                if !problems.isEmpty, repairs < 3, round < rounds - 1, !Task.isCancelled {
                    repairs += 1
                    forModel.append(["role": "user", "content": question])
                    forModel.append(["role": "assistant", "content": outcome.raw])
                    question = widget
                        ? "Automatischer Test des Widgets:\n" + problems.map { "- " + $0 }.joined(separator: "\n") + "\n\nBehebe alles und schick das ganze Widget noch einmal als ```mythos-widget-Block, davor höchstens ein kurzer Satz für den Nutzer (was das Widget kann, nichts über den Test)."
                        : Kit.gameFix(problems, round: repairs)
                    fixing = Kit.fixStatus(problems, round: repairs)
                    let line = fixing
                    update(id) { $0.status = line }
                    continue
                }
                // Nach drei Runden zählt die beste Fassung, und was offen ist, wird ehrlich gesagt.
                if let best, best.problems > 0, !Task.isCancelled {
                    finalAnswer = best.text + "\n\nIm Test klappt noch nicht alles. Schreib „weiter reparieren“, dann mache ich daran weiter."
                    let last = finalAnswer
                    update(id) { $0.content = last }
                    if let row = messages.first(where: { $0.id == id })?.serverId {
                        _ = try? await backend.rest("messages?id=eq.\(row)", method: "PATCH", json: ["content": last])
                    }
                }
            }
            guard let call = outcome.toolCall, round < rounds - 1 else { break }
            if call.name == Kit.showTool {
                let shown = Kit.showTools(kitTools, (call.arguments["dienst"] as? String) ?? (call.arguments["name"] as? String) ?? "")
                if !shown.server.isEmpty { usedServices.insert(shown.server) }
                forModel.append(["role": "user", "content": question])
                forModel.append(["role": "assistant", "content": outcome.raw])
                question = Self.toolResult(call.name, shown.text, limit: 14000) + "\nRuf jetzt das passende Werkzeug auf und erledige damit die Aufgabe des Nutzers."
                continue
            }
            if call.name == Kit.imageTool || call.name == Kit.skillTool {
                let result = await builtIn(call, convId: convId, asked: display ?? text)
                forModel.append(["role": "user", "content": question])
                forModel.append(["role": "assistant", "content": outcome.raw])
                question = Self.toolResult(call.name, result, limit: 24000)
                    + "\nDas ist nur für dich. Mach jetzt mit der Aufgabe des Nutzers weiter, ohne es wörtlich wiederzugeben."
                continue
            }
            guard connectors != nil || repo != nil else { break }
            usedTool = true
            if let service = connectors?.activeTools.first(where: { $0.key == call.name })?.connector.name { usedServices.insert(service) }

            let toolId = UUID().uuidString
            var toolMsg = ChatMessage(id: toolId, role: .tool, content: "", toolName: call.name)
            toolMsg.streaming = true
            toolMsg.startedAt = Date()
            toolMsg.toolDetail = ToolText.detail(call.arguments)
            toolMsg.toolArgs = (try? JSONSerialization.data(withJSONObject: call.arguments)).flatMap { String(data: $0, encoding: .utf8) }
            toolMsg.status = ToolText.phrase(call.name, state: .running)
            messages.append(toolMsg)
            Haptics.select()
            // Statusabfrage eines laufenden Auftrags (z. B. Canva-Job): die verlangte Wartezeit einhalten, sonst kommt nur „läuft noch“.
            let lowerName = call.name.lowercased()
            if pollWait > 0, lowerName.contains("job") || lowerName.contains("status") || lowerName.contains("async") {
                update(toolId) { $0.status = "Wartet \(Int(pollWait)) s auf das Ergebnis …" }
                try? await Task.sleep(nanoseconds: UInt64(pollWait * 1_000_000_000))
                update(toolId) { $0.status = ToolText.phrase(call.name, state: .running) }
            }
            let result = await callAnyTool(call)
            pollWait = Self.waitSeconds(in: result)
            let took = Date().timeIntervalSince(toolMsg.startedAt ?? Date())
            update(toolId) { $0.content = result; $0.streaming = false; $0.status = nil; $0.toolSeconds = took }
            if result.hasPrefix("Fehler") { Haptics.warning() } else { Haptics.select() }
            let argsJSON = (try? JSONSerialization.data(withJSONObject: call.arguments)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
            let toolRow = await insert([
                "conversation_id": convId, "role": "tool", "content": result,
                "metadata": ["tool": call.name, "args": argsJSON, "seconds": (took * 10).rounded() / 10],
            ])
            update(toolId) { $0.serverId = toolRow }
            forModel.append(["role": "user", "content": question])
            forModel.append(["role": "assistant", "content": outcome.raw])
            question = Self.toolResult(call.name, result, limit: call.name.hasPrefix(RepoTools.prefix) ? 20000 : 8000) + "\n" + Self.toolResultNote
        }
        if let card {
            update(card) { $0.streaming = false; $0.status = nil }
            if !Task.isCancelled, !worker {
                if !parked { Haptics.success() }
                let took = Date().timeIntervalSince(began)
                if took >= 30 { Notifier.answerReady(convId: convId, title: title(of: convId), preview: finalAnswer, elapsed: took, viewing: currentId == convId && !parked) }
            }
        }
        await touch(convId)

        // 3. Danach: Titel, Erinnerungen, Vorschläge – alles leise im Hintergrund.
        if isNew, !finalAnswer.isEmpty { Task { await self.autoTitle(convId, display ?? text, finalAnswer) } }
        if !text.hasPrefix("/") { Task { _ = try? await self.backend.call("extract-memory", ["text": text]) } }
        if !finalAnswer.isEmpty, !voice { Task { await self.loadSuggestions(text, finalAnswer) } }
    }

    /// Werkzeug-Ergebnis für das Modell – klar abgegrenzt, damit es nicht als eigener Text nachgeplappert wird.
    /// Kompakte Parameterliste aus dem JSON-Schema: Pflichtfelder mit *, Typ, kurze Beschreibung.
    static func paramSignature(_ schema: Any?) -> String {
        guard let schema else { return "keine" }
        return Kit.params(schema)
    }

    /// „polling_policy.wait_seconds“ aus einem Ergebnis (höchstens 20 s, nur wenn der Auftrag noch läuft).
    static func waitSeconds(in result: String) -> Double {
        guard let r = result.range(of: "\"wait_seconds\"\\s*:\\s*[0-9.]+", options: .regularExpression) else { return 0 }
        let num = result[r].split(separator: ":").last.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
        return min(20, max(0, Double(num) ?? 0))
    }

    /// Werkzeug ausführen: eingebaute Repo-Werkzeuge (Code-Bereich) oder Connectoren (MCP).
    private func callAnyTool(_ call: ToolCall) async -> String {
        if call.name.hasPrefix(RepoTools.prefix), let repo {
            return await RepoTools.call(call.name, arguments: call.arguments, repo: repo) { [weak self] updated in
                self?.setRepo(updated)
            }
        }
        return await connectors?.callTool(key: call.name, arguments: call.arguments) ?? "Fehler: keine Connectoren"
    }

    static func toolResult(_ name: String, _ result: String, limit: Int) -> String {
        "<tool_result name=\"\(name)\">\n\(result.prefix(limit))\n</tool_result>"
    }

    static let toolResultNote = """
    Das ist das Ergebnis deines Werkzeug-Aufrufs – nur für dich. Gib es NICHT wörtlich wieder (kein JSON, keine Rohdaten, \
    kein „Ergebnis von Werkzeug“). Antworte jetzt dem Nutzer kurz mit dem Wichtigsten oder ruf das nächste Werkzeug auf. \
    Läuft ein Auftrag noch (Job-ID, Status „in progress“/„pending“), frag den Status sofort selbst mit dem passenden Werkzeug ab, \
    bis er fertig ist – lass den Nutzer nicht warten. Bilder oder Entwürfe aus dem Ergebnis zeigst du mit ihrer echten https-Adresse \
    als Markdown-Bild ![Titel](https://…) und verlinkst die Bearbeiten-Seite. \
    Meldet das Werkzeug einen Fehler wegen fehlender oder falscher Parameter (z. B. „requires a brief“), ruf es sofort \
    korrigiert noch einmal auf, mit allen Pflichtfeldern ausführlich ausgefüllt – erst wenn es dann wieder scheitert, sag es dem Nutzer. \
    Zeilen „Bild: mythos-bild://…“ sind Bilder, die der Nutzer schon direkt über deiner Antwort sieht – beschreibe sie kurz, statt sie zu verlinken. \
    Bei Statusabfragen (Job, continuation_token) immer die NEUESTEN Werte aus dem letzten Ergebnis verwenden; die App wartet die verlangte Zeit (wait_seconds) automatisch ab.
    """

    private struct ToolCall { let name: String; let arguments: [String: Any] }
    private struct Outcome {
        let text: String, raw: String, toolCall: ToolCall?
        /// Bitte, nicht gefundene Stellen noch einmal genau zu schicken.
        var patchFix: String?
    }
    private var patchTries = 0

    /// Eine Antwort streamen und speichern. nil = abgebrochen oder fehlgeschlagen.
    /// Lässt sich das Ergebnis dieser Antwort auf dem Gerät ausprobieren?
    private static func testable(_ answer: String) -> Bool { GameEngine.page(in: answer) != nil || answer.contains("```" + WidgetSpec.language) }

    /// Die im Hintergrund entstandene Fassung an die Stelle der gezeigten setzen (auch gespeichert bleibt nur eine).
    private func merge(_ outcome: Outcome?, into old: String) async -> Bool {
        guard let i = messages.lastIndex(where: { $0.hidden }) else { return false }
        let new = messages.remove(at: i)
        let usable = outcome.map { Self.testable($0.raw) } ?? false
        let before = messages.first { $0.id == old }?.serverId
        if usable {
            update(old) { $0.content = new.content; $0.serverId = new.serverId ?? $0.serverId; $0.failed = false }
        }
        // Erst löschen, wenn die neue Zeile sicher gespeichert ist.
        if let gone = usable ? (new.serverId == nil ? nil : before) : new.serverId, gone != messages.first(where: { $0.id == old })?.serverId {
            _ = try? await backend.rest("messages?id=eq.\(gone)", method: "DELETE")
        }
        return usable
    }

    private func answer(convId: String, history: [[String: Any]], question: Any, userId: String, voice: Bool, lastText: String, status: String = "", hidden: Bool = false) async -> Outcome? {
        var reply = ChatMessage(role: .assistant, content: "")
        reply.hidden = hidden
        reply.streaming = true
        let building = !status.isEmpty ? status : voice || repo != nil ? "" : Kit.buildStatus(lastText)
        reply.status = building.isEmpty ? Self.firstStatus(for: lastText) : building
        reply.startedAt = Date()
        let replyId = reply.id
        let haptics = StreamHaptics()
        haptics.prepare()
        // Geht die App während der Antwort in den Hintergrund, gibt iOS noch etwa 30 s zum Fertigschreiben.
        let background = BackgroundWork("Mythos-Antwort") { [weak self] in
            guard let self, let m = self.messages.first(where: { $0.id == replyId }), m.streaming else { return }
            Notifier.stillWorking(convId: convId, title: self.title(of: convId))
        }
        defer { background.end() }
        let askedAt = Date()
        let permission = Task { try? await Task.sleep(nanoseconds: 20_000_000_000); if !Task.isCancelled { await Notifier.askOnce() } }
        defer { permission.cancel() }
        messages.append(reply)

        var msgs = history
        if voice {
            // Gespräch: kurzer Verlauf und kurze Regeln, damit die Antwort sofort anfängt.
            msgs = history.suffix(8).map { m in
                guard let t = m["content"] as? String, t.count > 500 else { return m }
                var short = m; short["content"] = String(t.prefix(500)) + " …"; return short
            }
            msgs.append(["role": "system", "content": Kit.voiceRules(voiceLanguage, info: voiceInfo)])
        } else if let hints = hints(history, question) { msgs.append(["role": "system", "content": hints]) }
        msgs.append(["role": "user", "content": question])
        let edits = repo == nil && !voice
        msgs = Kit.lastTurn(msgs, edits: edits)
        var body: [String: Any] = [
            "conversationId": convId, "taskId": UUID().uuidString, "userId": userId,
            // Sprachmodus: Instant-Stufe – kurze Antwort, kommt fast sofort.
            "mythos": voice ? "v1:instant" : model, "messages": msgs, "mode": "general",
        ]
        if voice { body["voice"] = true }
        if let hint = await WeatherPrefs.hint(for: lastText) { body["weather"] = hint }

        var full = ""
        var steps: [String] = []
        var weatherRaw: Any?
        var imageURL: String?
        var lastPaint = Date.distantPast

        // Eine Antwort gibt nicht auf: Reißt die Verbindung ab oder hört der Text mittendrin auf, geht es an derselben Stelle weiter.
        // Aufgaben (Repo, Ziel) warten beliebig lange, normale Chats versuchen es ein paar Mal.
        let patient = repo != nil || goal?.status == .running
        var taskId = (body["taskId"] as? String) ?? ""
        let known = Set(messages.compactMap(\.serverId))
        var base = "", legs = 0, misses = 0
        /// Nur angekündigt statt geliefert: einmal nachfassen, das Ergebnis kommt in dieselbe Nachricht.
        var push = "", pushed = false
        var savedByServer: String?, patchFix: String?
        var lean = false, tries = 0
        let box = FirstWord()
        /// Kein Anbieter hat geantwortet: Pause, dann mit anderem Modell und schlanker Anfrage weiter. false = aufgeben.
        func askAgain() async -> Bool {
            guard base.isEmpty, !Task.isCancelled, let next = Kit.noAnswerNext(tries, model: voice ? "v1:instant" : model, patient: patient) else { return false }
            tries += 1
            full = ""
            update(replyId) { $0.content = ""; $0.status = next.note }
            dropLate(convId, taskId: taskId)
            try? await Task.sleep(nanoseconds: UInt64(next.seconds * 1_000_000_000))
            guard !Task.isCancelled else { return false }
            taskId = UUID().uuidString
            body["taskId"] = taskId
            body["mythos"] = next.model
            body["messages"] = next.lean && repo == nil ? Kit.leanTurn(msgs) : msgs
            lean = next.lean
            return true
        }
        streaming: while true {
        var leg = "", ended = false
        do {
            if !base.isEmpty {
                body["messages"] = msgs + [["role": "assistant", "content": base], ["role": "user", "content": push.isEmpty ? Kit.continuePrompt : push]]
            }
            let (bytes, response) = try await openStream(body: body)
            // Der Server schickt alle paar Sekunden ein Lebenszeichen, auch wenn der Anbieter hängt. Deshalb eine eigene Frist fürs erste Wort.
            box.heard = false
            let limit = lean ? 30 : 20
            let waiting = !base.isEmpty ? nil : Task { [box] in
                try? await Task.sleep(nanoseconds: UInt64(limit) * 1_000_000_000)
                if !Task.isCancelled, !box.heard { box.late = true; bytes.task.cancel() }
            }
            defer { waiting?.cancel() }
            if response.statusCode != 200 {
                let limit = response.value(forHTTPHeaderField: "x-mythos-limit") != nil
                let why = await errorText(bytes: bytes, response: response)
                if patient, response.statusCode == 429 || response.statusCode >= 500 {
                    misses += 1
                    update(replyId) { $0.status = limit ? "Limit erreicht – geht von selbst weiter" : "Server ausgelastet – geht gleich weiter" }
                    try await Task.sleep(nanoseconds: limit ? 300_000_000_000 : UInt64(min(60, 5 * misses)) * 1_000_000_000)
                    continue streaming
                }
                if base.isEmpty { fail(replyId, why); return nil }
                break streaming
            }
            for try await line in bytes.lines {
                guard line.hasPrefix("data:") else { continue }
                let payload = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                if payload == "[DONE]" { ended = true; break }
                guard let data = payload.data(using: .utf8),
                      let event = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { continue }
                box.heard = true

                if let tool = event["tool"] as? String {
                    let step = tool.replacingOccurrences(of: "^\\p{Extended_Pictographic}\\s*", with: "", options: .regularExpression)
                    steps.append(step)
                    Haptics.select()
                    update(replyId) { $0.steps = steps; $0.status = step }
                } else if let q = event["search"] as? String {
                    let step = "Sucht im Web: \(q)"
                    steps.append(step)
                    Haptics.select()
                    update(replyId) { $0.steps = steps; $0.status = "Sucht im Web …" }
                } else if let w = event["weather"] {
                    weatherRaw = w
                    if let wd = try? JSONSerialization.data(withJSONObject: w),
                       let weather = try? JSONDecoder().decode(WeatherData.self, from: wd) {
                        WeatherPrefs.remember(weather.place)
                        update(replyId) { $0.weather = weather }
                    }
                } else if let image = event["image"] as? [String: Any], let url = image["url"] as? String, !url.isEmpty {
                    imageURL = url
                    update(replyId) { $0.imageURL = url; $0.status = nil }
                } else if event["imagePending"] != nil {
                    update(replyId) { $0.status = "Erstellt das Bild …" }
                } else if event["activity"] is String, full.isEmpty {
                    // Nur ein Status, nie Rohtext des Modells.
                    update(replyId) { $0.status = "Arbeitet …" }
                } else if let choices = event["choices"] as? [[String: Any]],
                          let delta = choices.first?["delta"] as? [String: Any],
                          let piece = delta["content"] as? String, !piece.isEmpty {
                    leg += piece
                    if base.isEmpty { full = leg }
                    let tail = leg.suffix(piece.count + 14)
                    if tail.contains("</tool_call>") || tail.contains("</tool_use>") { ended = true; break } // Werkzeug-Aufruf komplett: nicht weiterlesen
                    if !worker, !parked, !voice { haptics.begin(); haptics.tick() }
                    // Höchstens ~20 Mal pro Sekunde neu zeichnen, bei langen Antworten seltener: Sonst rechnet die App nur noch am Layout.
                    let size = full.utf8.count
                    if Date().timeIntervalSince(lastPaint) > (size < 4000 ? 0.05 : size < 12000 ? 0.12 : size < 40000 ? 0.25 : 0.5) {
                        lastPaint = Date()
                        // Das Modell hängt in einer Schleife: aufhören und den brauchbaren Teil behalten.
                        if let good = Kit.runaway(leg) { leg = good; if base.isEmpty { full = leg }; ended = true; break }
                        if !base.isEmpty { full = Kit.join(base, leg) }
                        let changing = edits ? Kit.editStarts(full) : 0
                        let shown = voice ? Kit.voiceSplit(cleanAnswer(full)).text : changing > 0 ? Kit.editProse(cleanAnswer(full)) : cleanAnswer(full)
                        if Kit.noAnswer(shown) { continue } // Fehlerzeile des Servers nie als Antwort zeigen
                        if shown.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, let r = full.range(of: "<tool_call>") {
                            let name = full[r.upperBound...].range(of: "\"name\"\\s*:\\s*\"([^\"]+)\"", options: .regularExpression).map { String(full[r.upperBound...][$0]) }
                                .flatMap { $0.split(separator: "\"").dropFirst(2).first.map(String.init) }
                            let status = name.map { ToolText.phrase($0, state: .running) + " …" } ?? "Wählt ein Werkzeug …"
                            update(replyId) { $0.status = status }
                        }
                        update(replyId) {
                            if !shown.isEmpty, $0.thought == nil, let s = $0.startedAt { $0.thought = Date().timeIntervalSince(s) }
                            $0.content = shown
                            if changing > 0 { $0.status = "Ändert Stelle \(changing) …" } else if !shown.isEmpty { $0.status = nil }
                        }
                    }
                }
            }
            let cut = Kit.dropBroken(leg)
            if cut.text != leg { leg = cut.text; if base.isEmpty { full = leg } }
            if cut.broken { ended = false }
            if !base.isEmpty { full = Kit.join(base, leg) }
            if base.isEmpty, Kit.noAnswer(full) {
                if await askAgain() { continue streaming }
                if Task.isCancelled { messages.removeAll { $0.id == replyId } } else { fail(replyId, Kit.noAnswerText) }
                return nil
            }
            // Mitten im Code oder ohne Ende-Zeichen abgebrochen: weiterschreiben lassen.
            let broken = cut.broken || Kit.cutOff(full) || (!voice && legs < 2 && Kit.proseCut(full)) || (!ended && (full.last.map { $0.isLetter || ",;:(-".contains($0) } ?? false))
            if broken, legs < 8, full.count > base.count {
                legs += 1
                base = full
                push = ""
                update(replyId) { $0.status = "Schreibt weiter …" }
                continue streaming
            }
            if !voice, !pushed, ended, imageURL == nil, weatherRaw == nil, !Task.isCancelled {
                push = Kit.promised(askText, full)
                if !push.isEmpty {
                    pushed = true
                    base = full.trimmingCharacters(in: .whitespacesAndNewlines) + "\n\n"
                    let line = Kit.buildStatus(askText)
                    update(replyId) { $0.status = line.isEmpty ? "Macht es jetzt fertig …" : line }
                    continue streaming
                }
            }
            break streaming
        } catch {
            // Lange kein Wort: dieselbe Frage einmal ganz schlank stellen, statt still zu warten.
            let slow = box.late || (error as? URLError)?.code == .timedOut
            if slow, !lean, full.isEmpty, leg.isEmpty, !Task.isCancelled {
                lean = true
                box.late = false
                if repo == nil { body["messages"] = Kit.leanTurn(msgs) } // Im Repo braucht Mythos seine Werkzeuge weiter.
                update(replyId) { $0.status = "Nimmt einen schnelleren Weg …" }
                dropLate(convId, taskId: taskId)
                taskId = UUID().uuidString
                body["taskId"] = taskId
                continue streaming
            }
            // Auch schlank kein Wort: anderes Modell, längere Pause.
            if slow, lean, full.isEmpty, leg.isEmpty, base.isEmpty, !Task.isCancelled {
                box.late = false
                if await askAgain() { continue streaming }
                if Task.isCancelled { messages.removeAll { $0.id == replyId } } else { fail(replyId, Kit.noAnswerText) }
                return nil
            }
            if !base.isEmpty { full = Kit.join(base, leg) }
            // Verbindung weg: warten, bis sie wieder da ist. Hat der Server die Antwort inzwischen fertig gespeichert, gilt die.
            let gone = !(Task.isCancelled || error is CancellationError || (error as? URLError)?.code == .cancelled)
            if gone, patient || misses < 4 {
                misses += 1
                base = full
                update(replyId) { $0.content = cleanAnswer(full); $0.status = "Verbindung unterbrochen – geht gleich weiter" }
                try? await Task.sleep(nanoseconds: UInt64(min(60, 2 * misses)) * 1_000_000_000)
                if !Task.isCancelled {
                    if let (id, text) = await serverAnswer(convId, taskId: taskId, known: known), text.count >= full.count {
                        savedByServer = id
                        full = text
                        base = text
                        if !Kit.cutOff(text) { break streaming }
                    }
                    continue streaming
                }
            }
            // Gestoppt oder Verbindung weg: Der Server schreibt die Antwort fertig und speichert sie selbst.
            let stopped = Task.isCancelled || error is CancellationError || (error as? URLError)?.code == .cancelled
            if stopped && full.isEmpty {
                messages.removeAll { $0.id == replyId }
            } else if full.isEmpty {
                fail(replyId, (error as? URLError).map(Backend.offlineText) ?? error.localizedDescription)
            } else {
                update(replyId) { $0.content = cleanAnswer(full); $0.streaming = false; $0.status = nil }
            }
            if !stopped {
                // Der Server schreibt weiter und speichert selbst – nachladen, sobald die Antwort da ist.
                Task { [weak self] in
                    try? await Task.sleep(nanoseconds: 1_500_000_000)
                    await self?.refreshCurrent()
                }
            }
            return nil
        }
        }

        // Die Antwort ist hier vollständig angekommen – der Server speichert nichts mehr nach.
        finishedLocally[convId] = Date()
        // Nur die geänderten Stellen kamen an: Hier entsteht daraus wieder die ganze Datei.
        if edits, let patch = Kit.applyAnswer(full, history) {
            let again = patch.fix != nil && patchTries < 2
            if again { patchTries += 1 }
            if again, patch.applied == 0 {
                messages.removeAll { $0.id == replyId }
                if let savedByServer { _ = try? await backend.rest("messages?id=eq.\(savedByServer)", method: "DELETE") }
                return Outcome(text: "", raw: full, toolCall: nil, patchFix: patch.fix)
            }
            full = patch.applied > 0 ? patch.text : patch.text + "\n\nIch habe die Stelle in der Datei nicht sicher gefunden, deshalb ist nichts geändert. Schreib „neu schreiben“, dann baue ich die Datei komplett neu."
            if again { patchFix = patch.fix }
        }
        full = Kit.fillPics(full, history)
        let call = Self.parseToolCall(full, names: toolNames())
        let answer = (voice ? Kit.voiceSplit(cleanAnswer(full)).text : cleanAnswer(full)).trimmingCharacters(in: .whitespacesAndNewlines)
        if voice { voiceOrder = Kit.voiceSplit(full).task }
        let held = !voice && call == nil && Self.testable(full)
        if answer.isEmpty && call != nil && weatherRaw == nil && imageURL == nil && steps.isEmpty {
            messages.removeAll { $0.id == replyId } // nur ein Werkzeug-Aufruf: keine leere Blase zeigen
        } else if answer.isEmpty && call == nil && weatherRaw == nil && imageURL == nil {
            // Nichts Brauchbares gekommen: ehrlich sagen und „Erneut versuchen“ anbieten statt einer leeren Stelle.
            fail(replyId, "Mythos hat diesmal keine Antwort geschrieben.")
        } else {
            update(replyId) {
                if $0.thought == nil, let s = $0.startedAt { $0.thought = Date().timeIntervalSince(s) }
                // Seiten, Spiele und Widgets zeigt erst run() als fertig, nachdem sie getestet sind.
                $0.content = answer; $0.streaming = held; $0.status = held ? "Testet das Ergebnis …" : nil
            }
            if !held, !worker, !parked { haptics.finish(ok: !answer.isEmpty || imageURL != nil || weatherRaw != nil) }
            let elapsed = Date().timeIntervalSince(askedAt)
            if !held, elapsed >= 30, !answer.isEmpty {
                Notifier.answerReady(convId: convId, title: title(of: convId), preview: answer, elapsed: elapsed, viewing: currentId == convId && !worker && !parked)
            }
        }
        if !answer.isEmpty || weatherRaw != nil || imageURL != nil {
            var meta: [String: Any] = ["client": "ios"]
            if let t = messages.first(where: { $0.id == replyId })?.thought { meta["thought"] = (t * 10).rounded() / 10 }
            if let weatherRaw { meta["weather"] = weatherRaw }
            if !steps.isEmpty { meta["steps"] = steps }
            if let imageURL { meta["image"] = ["url": imageURL, "prompt": lastText] }
            if let savedByServer {
                _ = try? await backend.rest("messages?id=eq.\(savedByServer)", method: "PATCH", json: ["content": answer, "metadata": meta])
                update(replyId) { $0.serverId = savedByServer }
            } else {
                let saved = await insert(["conversation_id": convId, "role": "assistant", "content": answer, "metadata": meta])
                update(replyId) { $0.serverId = saved }
            }
        }
        return Outcome(text: answer, raw: full, toolCall: call, patchFix: patchFix)
    }

    /// Antwort, die der Server nach einem Abbruch selbst fertig geschrieben und gespeichert hat.
    /// Merkt sich, ob schon etwas Echtes vom Server kam (Lebenszeichen zählen nicht).
    private final class FirstWord: @unchecked Sendable { var heard = false, late = false }

    /// Der erste, zu langsame Versuch wird vom Server vielleicht doch noch gespeichert – sonst stünde die Antwort später doppelt da.
    private func dropLate(_ convId: String, taskId: String) {
        Task { [backend] in
            for wait in [60, 120] {
                try? await Task.sleep(nanoseconds: UInt64(wait) * 1_000_000_000)
                _ = try? await backend.rest("messages?conversation_id=eq.\(convId)&metadata-%3E%3Etask_id=eq.\(taskId)&metadata-%3E%3Esaved_by=eq.server", method: "DELETE")
            }
        }
    }

    private func serverAnswer(_ convId: String, taskId: String, known: Set<String>) async -> (String, String)? {
        guard let data = try? await backend.rest("messages?select=id,role,content,metadata&conversation_id=eq.\(convId)&order=created_at.desc&limit=1"),
              let row = ((try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]])?.first,
              row["role"] as? String == "assistant", let id = row["id"] as? String, !known.contains(id),
              let text = row["content"] as? String, !text.isEmpty else { return nil }
        if let task = (row["metadata"] as? [String: Any])?["task_id"] as? String, task != taskId { return nil }
        return (id, text)
    }

    /// Lange Aufgaben: ältere Werkzeug-Ergebnisse kürzen, damit der Verlauf nicht über alle Grenzen wächst.
    private static func trimmed(_ history: [[String: Any]]) -> [[String: Any]] {
        guard history.count > 28 else { return history }
        return history.enumerated().map { i, m in
            guard i < history.count - 16, let text = m["content"] as? String, text.count > 900 else { return m }
            var short = m
            short["content"] = String(text.prefix(600)) + "\n…[gekürzt]…\n" + String(text.suffix(200))
            return short
        }
    }

    /// Zusätzliche Hinweise fürs Modell: eigene Anweisungen und Werkzeuge der Connectoren (wie die Website).
    /// Connector-Werkzeuge in der Form, aus der der Werkzeugkasten auswählt.
    private var kitTools: [[String: Any]] {
        (connectors?.activeTools ?? []).map {
            ["key": $0.key, "server": $0.connector.name, "name": $0.tool.name, "description": String($0.tool.description.prefix(400)), "params": Self.paramSignature($0.tool.schema)]
        }
    }

    private func hints(_ history: [[String: Any]], _ question: Any) -> String? {
        var parts: [String] = []
        // Der Server kennt neue Modell-Nummern manchmal noch nicht – die App sagt, wer gerade antwortet.
        if let me = modelOptions.first(where: { $0.id.split(separator: ":").first == model.split(separator: ":").first })?.name {
            parts.append("## Wer du gerade bist (hat Vorrang vor älteren Angaben)\nDu bist Mythos \(me). Alle Mythos-Modelle: \(modelOptions.map(\.name).joined(separator: ", ")). Andere Versionsnummern sind veraltet, nenne sie nie. „Du“, „dich“ und „Mythos \(me)“ meinen dich.")
        }
        let own = Instructions.text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !own.isEmpty { parts.append("## Anweisungen des Nutzers\n\(own)") }
        if let p = ProjectStore.shared.project(of: currentId), !p.instructions.isEmpty {
            parts.append("## Projekt „\(p.name)“\n\(p.instructions)")
        }
        // Eigene Skills: der passende ganz, die übrigen nur als Zeile – Mythos liest sie bei Bedarf nach.
        let skills = SkillStore.shared.active
        let used = chosenSkill.map { [$0] } ?? Kit.matchingSkills(askText, skills)
        for s in used { parts.append("## Skill des Nutzers: \(s.name)\n\(s.text)") }
        parts.append(Kit.toolsPrompt(skills: skills.filter { s in !used.contains { $0.id == s.id } }.prefix(40).map {
            ["name": $0.name, "description": String($0.description.prefix(160))]
        }))
        // Nur mitschicken, was genau diese Frage braucht: Jede Anleitung zu viel kostet Sekunden bis zum ersten Wort.
        let before = messages.last { $0.role == .assistant && $0.content.count > 40 }?.content ?? ""
        let edit = repo == nil && Kit.editing(history + [["role": "user", "content": question]])
        let need = Kit.brief([
            "text": askText, "recent": before, "ui": SmartUI.prompt ?? "", "work": SmartUI.workPrompt ?? "", "files": Self.filePrompt,
            "tools": kitTools, "used": Array(usedServices), "busy": repo != nil || goal?.status == .running || !usedServices.isEmpty, "edit": edit,
        ])
        if let repo { parts.append(RepoTools.prompt(repo) + "\n" + RepoTools.toolLines.joined(separator: "\n")) }
        parts.append(need("tools"))
        if let g = goal, g.status == .running, !g.auto {
            parts.append(Kit.goalPrompt(g.text, step: g.step, max: Self.goalMaxSteps))
        }
        parts.append(need("files"))
        // Spiele, Filme, Websites: fertige Engine statt alles selbst zu schreiben – auch bei Änderungen an einer Datei aus diesem Chat.
        if repo == nil, !((question as? String) ?? "").contains("```" + WidgetSpec.language) {
            parts.append(Kit.enginePrompt(askText, before: before, edit: edit, connected: (connectors?.items ?? []).filter { $0.enabled }.map { $0.name }))
        }
        parts.append(need("ui"))
        parts.append(need("work"))
        parts.append("## Umgebung\nDer Nutzer schreibt in der iPhone-App von Mythos AI. Halte Antworten gut lesbar für einen kleinen Bildschirm (kurze Absätze, Listen statt breiter Tabellen, wenn möglich). Intelligente Oberflächen (mythos-ui) und Datei-Karten funktionieren hier genauso wie auf der Website; die Checkliste erscheint direkt in der Antwort. Befehle, die der Nutzer in der App tippen kann: \(SlashCommand.all.map(\.cmd).joined(separator: ", ")). Fragt er nach Funktionen, nenne passende davon. Du kannst echte iPhone-Home-Bildschirm-Widgets entwerfen – ausschließlich als Codeblock ```mythos-widget (JSON), niemals als HTML-Datei oder mythos-ui; die App zeigt daraus eine Vorschau mit „Zum Home-Bildschirm hinzufügen“ und eine Anleitung. Widgets können Checklisten abhaken, Zähler mit −/+ haben und 2048 spielen. Außerdem baust du Animationen und Videos mit Musik, Websites und Web-Apps als fertige HTML-Datei; die App öffnet sie im Vollbild und sichert Videos in Fotos. Befehle muss er nicht tippen, normale Sätze reichen.")
        return parts.filter { !$0.isEmpty }.joined(separator: "\n\n")
    }

    /// Wie FILE_PROMPT auf der Website: Dateien als ```datei:name.endung```-Block, die App zeigt eine Datei-Karte.
    static let filePrompt = """
    ## Dateien schicken
    Du kannst dem Nutzer echte Dateien schicken. Wenn er eine Datei, ein Dokument, eine Tabelle, ein Skript, eine Webseite, ein Logo o. Ä. haben will, schreibe den kompletten Inhalt in einen Codeblock, dessen erste Zeile so aussieht:
    ```datei:dateiname.endung
    …Inhalt…
    ```
    Die App zeigt daraus eine Datei-Karte zum Sichern und Teilen; .html und .svg lassen sich direkt öffnen. Regeln:
    - Sinnvoller Dateiname mit Endung, z. B. datei:bewerbung.md, datei:umsatz.csv, datei:spiel.html, datei:logo.svg, datei:termin.ics.
    - Immer der vollständige Inhalt, nie gekürzt oder mit Platzhaltern.
    - Tabellen als .csv (Semikolon als Trenner), Grafiken als .svg, Dokumente als .md oder .html. Ganze Spiele oder Mini-Apps als EINE .html-Datei mit eingebettetem CSS und JS, bedienbar per Touch.
    - Normale Code-Beispiele zum Erklären bleiben normale Codeblöcke ohne datei:.
    """

    private func toolNames() -> [String] {
        [Kit.imageTool, Kit.skillTool, Kit.showTool] + (connectors?.activeTools.map { $0.key } ?? [])
            + (repo == nil ? [] : RepoTools.toolLines.compactMap { $0.dropFirst(2).split(separator: ":").first.map(String.init) })
    }

    private static func parseToolCall(_ text: String, names: [String]) -> ToolCall? {
        marked(text) ?? Kit.findCall(text, names: names).map { ToolCall(name: $0.name, arguments: $0.arguments) }
    }

    private static func marked(_ text: String) -> ToolCall? {
        // Üblich: <tool_call>{…}</tool_call>. Modelle vergessen aber gern das Ende-Tag oder schreiben ```tool_call.
        var body: Substring?
        if let start = text.range(of: "<tool_call>") {
            let rest = text[start.upperBound...]
            body = rest.range(of: "</tool_call>").map { rest[..<$0.lowerBound] } ?? rest
        } else if let start = text.range(of: "```tool_call") {
            body = text[start.upperBound...]
        }
        guard var json = body.map(String.init) else { return nil }
        json = json.replacingOccurrences(of: "^\\s*```(?:json)?\\s*", with: "", options: .regularExpression)
        // Erstes vollständiges {…} herausschneiden (Text oder ``` danach stören sonst).
        guard let open = json.firstIndex(of: "{") else { return nil }
        var depth = 0, inStr = false, esc = false, close: String.Index?
        for i in json[open...].indices {
            let ch = json[i]
            if inStr {
                if esc { esc = false } else if ch == "\\" { esc = true } else if ch == "\"" { inStr = false }
                continue
            }
            if ch == "\"" { inStr = true } else if ch == "{" { depth += 1 } else if ch == "}" { depth -= 1; if depth == 0 { close = i; break } }
        }
        let candidate = close.map { String(json[open...$0]) } ?? String(json[open...])
        // Kaputtes JSON (Zeilenumbrüche in Texten, abgeschnitten) mit derselben Reparatur wie die Oberflächen retten.
        let parsed = (try? JSONSerialization.jsonObject(with: Data(candidate.utf8))) as? [String: Any]
            ?? SmartUI.repaired(candidate).flatMap { (try? JSONSerialization.jsonObject(with: Data($0.utf8))) as? [String: Any] }
        guard let obj = parsed, let name = (obj["name"] ?? obj["tool"] ?? obj["function"]) as? String else { return nil }
        let rawArgs = obj["arguments"] ?? obj["parameters"] ?? obj["args"] ?? obj["input"]
        var args = (rawArgs as? [String: Any]) ?? [:]
        if args.isEmpty, let s = rawArgs as? String, let parsed = (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [String: Any] { args = parsed }
        return ToolCall(name: name.trimmingCharacters(in: .whitespaces), arguments: args)
    }

    // MARK: Danach

    private func autoTitle(_ convId: String, _ question: String, _ answer: String) async {
        guard let json = try? await backend.call("suggest", ["kind": "title", "user": String(question.prefix(1200)), "ai": String(answer.prefix(1200))]),
              var title = json["title"] as? String else { return }
        title = title.trimmingCharacters(in: CharacterSet(charactersIn: " \"„“'.\n")).prefix(60).description
        guard !title.isEmpty else { return }
        await rename(convId, to: title)
    }

    private func loadSuggestions(_ question: String, _ answer: String) async {
        let convId = currentId
        guard let json = try? await backend.call("suggest", ["messages": [
            ["role": "user", "content": String(question.prefix(2000))], ["role": "assistant", "content": String(answer.prefix(4000))],
        ]]), let items = json["items"] as? [String], currentId == convId, !busy else { return }
        suggestions = Array(items.prefix(3))
    }

    /// Daumen hoch/runter (wie auf der Website; bei „schlecht“ lernt Mythos eine Regel daraus).
    func feedback(_ message: ChatMessage, up: Bool) {
        Haptics.tap()
        let question = messages.last(where: { $0.role == .user })?.content ?? ""
        Task { _ = try? await backend.call("cli-auth", ["action": "feedback", "vote": up ? "up" : "down", "question": question, "answer": message.content]) }
    }

    // MARK: Hilfen

    // MARK: Werkbank

    /// Ein Schritt des Modells als Text; der Code wird nur als Statuszeile gezeigt. nil = keine Antwort.
    private func benchAnswer(_ bench: Bench, convId: String, userId: String, replyId: String, model: String) async throws -> String? {
        let body: [String: Any] = [
            "conversationId": convId, "taskId": UUID().uuidString, "userId": userId, "mythos": model, "mode": "general",
            "messages": [["role": "system", "content": bench.system], ["role": "user", "content": bench.next]],
        ]
        let (bytes, response) = try await openStream(body: body)
        guard response.statusCode == 200 else {
            let why = await errorText(bytes: bytes, response: response)
            if [401, 403].contains(response.statusCode) || response.value(forHTTPHeaderField: "x-mythos-limit") != nil { throw APIError(message: why, status: response.statusCode) }
            return nil
        }
        let box = FirstWord()
        let watch = Task { [box] in
            var quiet = 0
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 5_000_000_000)
                quiet = box.heard ? 0 : quiet + 5
                box.heard = false
                if quiet >= 45 { bytes.task.cancel(); return }
            }
        }
        defer { watch.cancel() }
        var full = "", painted = Date.distantPast, rewriting = false
        do {
            for try await line in bytes.lines {
                guard line.hasPrefix("data: ") else { continue }
                let payload = line.dropFirst(6).trimmingCharacters(in: .whitespaces)
                if payload == "[DONE]" { break }
                guard let event = (try? JSONSerialization.jsonObject(with: Data(payload.utf8))) as? [String: Any],
                      let choice = (event["choices"] as? [[String: Any]])?.first,
                      let piece = (choice["delta"] as? [String: Any])?["content"] as? String, !piece.isEmpty else { continue }
                full += piece
                box.heard = true
                guard Date().timeIntervalSince(painted) > 0.25 else { continue }
                painted = Date()
                if let good = Kit.runaway(full) { full = good; break }
                if bench.heavy(full) {
                    rewriting = true
                    bytes.task.cancel()
                    break
                }
                let view = Bench.view(full)
                update(replyId) { $0.content = view.say; $0.status = view.status }
            }
        } catch {
            if Task.isCancelled { throw CancellationError() }
        }
        try Task.checkCancellation()
        // Wollte eine große Datei komplett neu schreiben: gleich noch einmal fragen, nur nach den Änderungen.
        if rewriting {
            update(replyId) { $0.content = ""; $0.status = "Ändert nur die nötigen Stellen …" }
            return try await benchAnswer(bench, convId: convId, userId: userId, replyId: replyId, model: model)
        }
        // Ein abgerissener Schritt mit ganzen Dateien ist besser als gar keiner; die Werkbank meldet, was fehlt.
        return full.isEmpty || Kit.noAnswer(full) ? nil : full
    }

    private func build(_ bench: Bench, userId: String, display: String, saveQuestion: Bool = true, adopted: Bool = false) async {
        guard let (convId, isNew) = await prepare(text: display, attachments: [], userId: userId, saveQuestion: saveQuestion) else { return }
        let model = self.model.replacingOccurrences(of: ":(instant|low)$", with: ":normal", options: .regularExpression)
        let began = Date()
        func bubble() -> String {
            var m = ChatMessage(role: .assistant, content: "")
            m.streaming = true; m.startedAt = Date(); m.status = "Überlegt den nächsten Schritt …"
            messages.append(m)
            return m.id
        }
        func finish(_ id: String, _ say: String) async {
            let project = bench.project
            update(id) { $0.content = say; $0.projekt = project; $0.streaming = false; $0.status = nil }
            var meta: [String: Any] = ["workMs": Int(Date().timeIntervalSince(began) * 1000)]
            if let project { meta["projekt"] = project.json }
            let saved = await insert(["conversation_id": convId, "role": "assistant", "content": say, "metadata": meta])
            update(id) { $0.serverId = saved }
            finishedLocally[convId] = Date()
            await touch(convId)
        }
        if isNew { Task { [weak self] in await self?.autoTitle(convId, display, "Projekt") } }
        for step in 1...32 {
            let id = bubble()
            // Erst laufen lassen, damit Mythos den echten Fehler samt Zeile sieht, statt zu raten.
            if adopted, step == 1 {
                update(id) { $0.status = "Startet die Datei und sucht den Fehler …" }
                let first = await BenchRun.run(bench)
                if Task.isCancelled { messages.removeAll { $0.id == id }; return }
                bench.report(first, unfinished: false)
                if !first.errors.isEmpty { bench.forgetGood() }
            }
            bench.hear(takeInbox())
            var answer: String?
            var tries = 0
            do {
                // Nie aufgeben: Pause, anderes Modell, weiter. Nur „Stopp“ beendet den Bau.
                while answer == nil {
                    let next = tries == 0 ? nil : Kit.noAnswerNext(tries - 1, model: model, patient: true)
                    if let next {
                        update(id) { $0.content = ""; $0.status = next.note }
                        try await Task.sleep(nanoseconds: UInt64(next.seconds * 1_000_000_000))
                    }
                    tries += 1
                    let work = BackgroundWork("Mythos baut") {}
                    defer { work.end() }
                    do { answer = try await benchAnswer(bench, convId: convId, userId: userId, replyId: id, model: next?.model ?? model) }
                    catch let error as APIError where [401, 403, 429].contains(error.status) { fail(id, error.message); return }
                    catch is CancellationError { throw CancellationError() }
                    catch { answer = nil }
                    try Task.checkCancellation()
                }
            } catch {
                await finish(id, bench.project == nil ? "Angehalten, bevor etwas Lauffähiges fertig war." : "Angehalten. Das ist der letzte Stand, der ohne Fehler lief. Schreib einfach, wie es weitergehen soll.")
                return
            }
            let done = bench.take(answer ?? "")
            if done.finished, !inbox.isEmpty {
                // Vor dem Schluss kam noch ein Wunsch: gleich weiter.
                if done.say.isEmpty { messages.removeAll { $0.id == id } } else {
                    update(id) { $0.content = done.say; $0.streaming = false; $0.status = nil }
                    let saved = await insert(["conversation_id": convId, "role": "assistant", "content": done.say])
                    update(id) { $0.serverId = saved }
                }
                continue
            }
            if done.finished { Haptics.success(); await finish(id, done.say.isEmpty ? "Fertig." : done.say); return }
            update(id) { $0.content = done.say; $0.bank = done.info; $0.status = "Startet das Projekt und schaut, was zu sehen ist …" }
            let run = await BenchRun.run(bench)
            if Task.isCancelled { await finish(id, done.say); return }
            bench.report(run, unfinished: done.early)
            var info = done.info
            info.ok = run.errors.isEmpty
            info.note = run.errors.isEmpty ? "läuft" : "Fehler gefunden, wird behoben"
            info.acts = bench.acts
            update(id) { $0.bank = info; $0.streaming = false; $0.status = nil }
            Haptics.tap()
            if !done.say.isEmpty {
                let saved = await insert(["conversation_id": convId, "role": "assistant", "content": done.say, "metadata": ["bank": info.json]])
                update(id) { $0.serverId = saved }
            }
            if step == 32 {
                await finish(bubble(), run.errors.isEmpty ? "Das ist der Stand nach \(step) Schritten, er läuft ohne Fehlermeldung. Sag mir, was als Nächstes besser werden soll." : "Ich habe alle Schritte dieses Laufs verbraucht. Schreib „weiter“, dann mache ich genau hier weiter.")
                return
            }
        }
    }

    private func openStream(body: [String: Any]) async throws -> (URLSession.AsyncBytes, HTTPURLResponse) {
        var lastError: Error = APIError(message: "Verbindung fehlgeschlagen.")
        for attempt in 0..<4 {
            try Task.checkCancellation()
            do {
                let (bytes, response) = try await backend.stream(function: "chat", body: body)
                let transient = response.statusCode == 429 || response.statusCode >= 500
                if !transient || response.value(forHTTPHeaderField: "x-mythos-limit") != nil || attempt == 3 {
                    return (bytes, response)
                }
                lastError = APIError(message: "Server ausgelastet.", status: response.statusCode)
            } catch let error as URLError where error.code != .cancelled && error.code != .timedOut {
                lastError = APIError(message: Backend.offlineText(error))
            }
            try await Task.sleep(nanoseconds: UInt64([800, 2000, 4000][min(attempt, 2)]) * 1_000_000)
        }
        throw lastError
    }

    private func errorText(bytes: URLSession.AsyncBytes, response: HTTPURLResponse) async -> String {
        var raw = Data()
        do { for try await b in bytes { raw.append(b); if raw.count > 8000 { break } } } catch {}
        let server = ((try? JSONSerialization.jsonObject(with: raw)) as? [String: Any])?["error"] as? String
        switch response.statusCode {
        case 429 where response.value(forHTTPHeaderField: "x-mythos-limit") != nil:
            return server ?? "Dein MythosAI-Token-Limit ist erreicht. Neue Aufgaben gehen wieder, sobald das Zeitfenster frei wird."
        case 429: return "Zu viele Anfragen. Warte kurz und versuch es noch einmal."
        case 402: return "Gerade ist kein Modell erreichbar. Bitte versuch es in einer Minute noch einmal."
        case 403: return server ?? "Dieses Modell gehört zum Pro-Tarif."
        case 401: return "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an."
        case 500...: return "Der Server hat gerade ein Problem. Bitte versuch es gleich noch einmal."
        default: return server ?? "Unerwartete Antwort (HTTP \(response.statusCode))."
        }
    }

    /// Nachricht speichern und ihre Server-ID zurückgeben.
    private var questionSave: Task<Void, Never>?
    private func insert(_ row: [String: Any]) async -> String? {
        await questionSave?.value
        questionSave = nil
        return await store(row)
    }

    private func store(_ row: [String: Any]) async -> String? {
        guard let data = try? await backend.rest("messages?select=id", method: "POST", json: row, prefer: "return=representation"),
              let rows = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else { return nil }
        return rows.first?["id"] as? String
    }

    private func touch(_ convId: String) async {
        let now = ISODate.now()
        _ = try? await backend.rest("conversations?id=eq.\(convId)", method: "PATCH", json: ["updated_at": now])
        if let i = conversations.firstIndex(where: { $0.id == convId }) {
            var c = conversations.remove(at: i)
            c.updated_at = now
            conversations.insert(c, at: 0)
        }
        // Frisch beantworteten Chat gleich für das nächste Öffnen merken.
        Task(priority: .utility) { [weak self] in
            if let data = try? await self?.backend.rest(Self.messagesPath(convId)) { ChatCache.saveMessages(data, convId) }
        }
    }

    private func update(_ id: String, _ change: (inout ChatMessage) -> Void) {
        guard let i = messages.firstIndex(where: { $0.id == id }) else { return }
        change(&messages[i])
    }

    /// Erster Status passend zur Frage – statt immer nur „Denkt nach …“.
    static func firstStatus(for text: String) -> String {
        let t = text.lowercased()
        if t.hasPrefix("/grafik") || t.hasPrefix("/pixelbild") { return "Plant das Bild …" }
        if t.range(of: "\\b(wetter|regen|temperatur|grad|sonne|schnee)\\b", options: .regularExpression) != nil { return "Schaut nach dem Wetter …" }
        if t.range(of: "\\b(code|html|css|javascript|python|swift|spiel|game|app|website|webseite|skript|programm|bug|fehler)\\b", options: .regularExpression) != nil { return "Plant die Lösung …" }
        if t.range(of: "\\b(aktuell|heute|news|neueste|preis|kurs|ergebnis)\\b", options: .regularExpression) != nil { return "Sucht nach aktuellen Infos …" }
        if t.count > 400 { return "Liest deine Nachricht …" }
        return "Denkt nach …"
    }

    private func fail(_ id: String, _ text: String) {
        Haptics.warning()
        update(id) { $0.content = text; $0.failed = true; $0.streaming = false; $0.status = nil }
    }
}

/// Eigene Anweisungen an Mythos (wie „Anpassen“ bei ChatGPT). Gleicht SettingsSync mit dem Konto ab.
enum Instructions {
    static let key = "mythos.instructions"
    static var text: String {
        get { UserDefaults.standard.string(forKey: key) ?? "" }
        set { UserDefaults.standard.set(String(newValue.prefix(3000)), forKey: key) }
    }
}

/// /grafik oder „zeichne …“: als SVG-Auftrag an die KI (wie src/lib/grafik.ts), das Bild erscheint direkt im Chat.
func grafikPrompt(_ text: String) -> String? {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
    var motif: String?
    if let r = t.range(of: "^/(grafik|zeichne)\\b\\s*", options: [.regularExpression, .caseInsensitive]) {
        motif = String(t[r.upperBound...])
    } else if t.count < 400, !t.hasPrefix("/"),
              t.range(of: "^\\s*(bitte\\s+)?(zeichne|male|mal mir|skizzier\\w*|illustrier\\w*)\\b", options: [.regularExpression, .caseInsensitive]) != nil,
              t.range(of: "\\b(app|website|webseite|spiel|game|html|code|programm|skript|3d|animation|plugin|mod)\\b", options: [.regularExpression, .caseInsensitive]) == nil {
        motif = t
    }
    guard let motif, !motif.isEmpty else { return nil }
    return """
    /grafik – zeichne als SVG-Code: «\(motif)»

    So (verbindlich):
    - Wiederhole diesen Auftrag NICHT. Schreib höchstens einen kurzen Satz und dann sofort GENAU EINEN ```svg Codeblock – sonst nichts, keine Rückfragen.
    - Vollständiges <svg xmlns="http://www.w3.org/2000/svg" viewBox="…"> – Szene/Bild 0 0 1600 900, Logo/Icon/Avatar 0 0 512 512, Poster 0 0 1080 1350.
    - Richtig detailliert und schön: Hintergrund mit Verlauf, mehrere Ebenen, Formen mit <path>, Verläufe für Licht, weiche Schatten, Highlights, stimmige Farbpalette.
    - Alles, was im Wunsch vorkommt, muss klar erkennbar sein. Text nur, wenn er gewünscht ist.
    - Keine externen Bilder, Schriften oder Skripte. Kein Bildgenerator – du zeichnest selbst.
    """
}

/// Interne Werkzeug-Blöcke nie anzeigen.
func cleanAnswer(_ text: String) -> String {
    var t = text
    // Jede Suche läuft nur, wenn der Anfang wirklich vorkommt: Beim Schreiben wird das viele Male pro Sekunde aufgerufen.
    if t.contains("<tool_call>") { t = t.replacingOccurrences(of: "<tool_call>[\\s\\S]*?(</tool_call>|$)", with: "", options: .regularExpression) }
    if t.contains("```tool_call") { t = t.replacingOccurrences(of: "```tool_call[\\s\\S]*?(```|$)", with: "", options: .regularExpression) }
    // Nachgeplapperte Werkzeug-Ergebnisse (altes und neues Format) nicht als Antwort zeigen.
    if t.contains("<tool_result") { t = t.replacingOccurrences(of: "<tool_result[\\s\\S]*?(</tool_result>|$)", with: "", options: .regularExpression) }
    if t.contains("Ergebnis von Werkzeug") { t = t.replacingOccurrences(of: "Ergebnis von Werkzeug [\\w.:-]+:\\s*(\\{[\\s\\S]*?\\}\\s*(?=\\n\\n|$)|[^\\n]*)", with: "", options: .regularExpression) }
    // Nur ein verirrter Tag („<i>“) ist keine Antwort.
    if t.utf8.count < 80, t.trimmingCharacters(in: .whitespacesAndNewlines).range(of: "^</?[a-zA-Z][a-zA-Z0-9_-]*/?>$", options: .regularExpression) != nil { return "" }
    if t.contains("<think>") { t = t.replacingOccurrences(of: "<think>[\\s\\S]*?(</think>|$)", with: "", options: .regularExpression) }
    return Kit.clean(t)
}
