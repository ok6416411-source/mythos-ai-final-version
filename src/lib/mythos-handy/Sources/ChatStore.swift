// Chat-Logik: Chats laden, Nachricht senden, Antwort live mitlesen (SSE) und speichern.
// Gleicher Ablauf wie src/pages/Chat.tsx, nur ohne alles, was man auf dem Handy nicht braucht.
import Foundation
import UIKit

struct ModelOption: Identifiable, Hashable {
    let id: String
    let name: String
    let note: String
    let pro: Bool
}

let modelOptions: [ModelOption] = [
    ModelOption(id: "v1:normal", name: "Spark", note: "Schnell und ausgewogen", pro: false),
    ModelOption(id: "pebble:normal", name: "Pebble", note: "Sehr schnell, kurze Antworten", pro: false),
    ModelOption(id: "code11:normal", name: "Bolt", note: "Für Code", pro: false),
    ModelOption(id: "v2:normal", name: "Amber", note: "Gründlicher (Pro)", pro: true),
    ModelOption(id: "code15:normal", name: "Atlas", note: "Starker Code (Pro)", pro: true),
]

@MainActor
final class ChatStore: ObservableObject {
    @Published var conversations: [Conversation] = []
    @Published var messages: [ChatMessage] = []
    @Published var currentId: String?
    @Published var loadingList = false
    @Published var loadingChat = false
    @Published var busy = false
    @Published var error: String?
    @Published var model: String = UserDefaults.standard.string(forKey: "mythos.model") ?? "v1:normal" {
        didSet { UserDefaults.standard.set(model, forKey: "mythos.model") }
    }

    private let backend = Backend.shared
    private var sendTask: Task<Void, Never>?
    private var openEpoch = 0

    var modelName: String { modelOptions.first { $0.id == model }?.name ?? "Spark" }
    var currentTitle: String {
        guard let id = currentId else { return "Neuer Chat" }
        return conversations.first { $0.id == id }?.displayTitle ?? "Chat"
    }

    // MARK: Laden

    func loadConversations() async {
        loadingList = conversations.isEmpty
        defer { loadingList = false }
        do {
            let data = try await backend.rest("conversations?select=id,title,updated_at&order=updated_at.desc&limit=200")
            conversations = try JSONDecoder().decode([Conversation].self, from: data)
        } catch {
            if conversations.isEmpty { self.error = error.localizedDescription }
        }
    }

    func open(_ id: String) async {
        guard !busy else { return }
        openEpoch += 1
        let epoch = openEpoch
        currentId = id
        messages = []
        loadingChat = true
        defer { if epoch == openEpoch { loadingChat = false } }
        await reload(id: id, epoch: epoch)
    }

    /// Verlauf neu holen, z. B. wenn der Server eine unterbrochene Antwort fertig gespeichert hat.
    func refreshCurrent() async {
        guard let id = currentId, !busy else { return }
        await reload(id: id, epoch: openEpoch)
    }

    private func reload(id: String, epoch: Int) async {
        do {
            let data = try await backend.rest("messages?select=id,role,content,metadata&conversation_id=eq.\(id)&order=created_at.asc")
            let rows = try JSONDecoder().decode([MessageRow].self, from: data)
            guard epoch == openEpoch, currentId == id, !busy else { return }
            messages = rows.compactMap { row in
                guard let role = ChatMessage.Role(rawValue: row.role) else { return nil }
                return ChatMessage(id: row.id, role: role, content: cleanAnswer(row.content ?? ""),
                                   weather: row.metadata?.weather, steps: row.metadata?.steps ?? [],
                                   imageURL: row.metadata?.imageURL)
            }
        } catch {
            if epoch == openEpoch { self.error = error.localizedDescription }
        }
    }

    func newChat() {
        guard !busy else { return }
        openEpoch += 1
        currentId = nil
        messages = []
    }

    func delete(_ conversation: Conversation) async {
        let before = conversations
        conversations.removeAll { $0.id == conversation.id }
        if currentId == conversation.id { newChat() }
        do { _ = try await backend.rest("conversations?id=eq.\(conversation.id)", method: "DELETE") }
        catch {
            conversations = before
            self.error = "Chat konnte nicht gelöscht werden."
        }
    }

    // MARK: Senden

    func stop() { sendTask?.cancel() }

    func send(_ raw: String) {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !busy, let userId = backend.session?.userId else { return }
        busy = true
        error = nil
        let history = messages.filter { !$0.content.isEmpty && !$0.failed }.suffix(29)
            .map { ["role": $0.role.rawValue, "content": $0.content] } + [["role": "user", "content": text]]
        messages.append(ChatMessage(role: .user, content: text))
        var reply = ChatMessage(role: .assistant, content: "")
        reply.streaming = true
        reply.status = "Denkt nach …"
        messages.append(reply)
        let replyId = reply.id
        UIImpactFeedbackGenerator(style: .light).impactOccurred()

        sendTask = Task { [weak self] in
            guard let self else { return }
            // Kurz im Hintergrund weiterlaufen dürfen, falls man die App während der Antwort verlässt.
            let bg = UIApplication.shared.beginBackgroundTask(withName: "mythos.answer")
            defer {
                if bg != .invalid { UIApplication.shared.endBackgroundTask(bg) }
                self.busy = false
                self.sendTask = nil
            }
            await self.run(text: text, history: Array(history), userId: userId, replyId: replyId)
        }
    }

    private func run(text: String, history: [[String: String]], userId: String, replyId: String) async {
        // 1. Chat anlegen (falls neu) und die Frage speichern.
        let convId: String
        do {
            if let id = currentId {
                convId = id
            } else {
                let data = try await backend.rest("conversations", method: "POST",
                                                  json: ["user_id": userId, "title": fallbackTitle(text), "mode": "general"],
                                                  prefer: "return=representation")
                guard let created = try JSONDecoder().decode([Conversation].self, from: data).first else { throw APIError(message: "Chat konnte nicht angelegt werden.") }
                convId = created.id
                currentId = created.id
                conversations.insert(created, at: 0)
            }
        } catch {
            fail(replyId, error.localizedDescription)
            return
        }
        let savedQuestion = Task { try? await self.backend.rest("messages", method: "POST", json: ["conversation_id": convId, "role": "user", "content": text]) }

        // 2. Antwort streamen.
        var body: [String: Any] = [
            "conversationId": convId, "taskId": UUID().uuidString, "userId": userId,
            "mythos": model, "messages": history, "mode": "general",
        ]
        if let hint = await WeatherPrefs.hint(for: text) { body["weather"] = hint }

        var full = ""
        var steps: [String] = []
        var weatherRaw: Any?
        var imageURL: String?
        var lastPaint = Date.distantPast

        do {
            let (bytes, response) = try await openStream(body: body)
            if response.statusCode != 200 {
                _ = await savedQuestion.value
                let reason = await errorText(bytes: bytes, response: response)
                fail(replyId, reason)
                return
            }
            for try await line in bytes.lines {
                guard line.hasPrefix("data:") else { continue }
                let payload = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                if payload == "[DONE]" { break }
                guard let data = payload.data(using: .utf8),
                      let event = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { continue }

                if let tool = event["tool"] as? String {
                    let step = tool.replacingOccurrences(of: "^\\p{Extended_Pictographic}\\s*", with: "", options: .regularExpression)
                    steps.append(step)
                    update(replyId) { $0.steps = steps; $0.status = step }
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
                    full += piece
                    // Höchstens ~20 Mal pro Sekunde neu zeichnen: flüssig und sparsam.
                    if Date().timeIntervalSince(lastPaint) > 0.05 {
                        lastPaint = Date()
                        let shown = cleanAnswer(full)
                        update(replyId) { $0.content = shown; $0.status = nil }
                    }
                }
            }
        } catch {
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
                Task { [weak self] in
                    try? await Task.sleep(nanoseconds: 4_000_000_000)
                    await self?.refreshCurrent()
                }
            }
            await touch(convId)
            return
        }

        // 3. Fertige Antwort speichern.
        let answer = cleanAnswer(full)
        update(replyId) { $0.content = answer; $0.streaming = false; $0.status = nil }
        _ = await savedQuestion.value
        if !answer.isEmpty || weatherRaw != nil || imageURL != nil {
            var meta: [String: Any] = [:]
            if let weatherRaw { meta["weather"] = weatherRaw }
            if !steps.isEmpty { meta["steps"] = steps }
            if let imageURL { meta["image"] = ["url": imageURL, "prompt": text] }
            meta["client"] = "ios"
            _ = try? await backend.rest("messages", method: "POST",
                                        json: ["conversation_id": convId, "role": "assistant", "content": answer, "metadata": meta])
        }
        await touch(convId)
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
            } catch let error as URLError where error.code != .cancelled {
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
        case 401: return "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an."
        case 500...: return "Der Server hat gerade ein Problem. Bitte versuch es gleich noch einmal."
        default: return server ?? "Unerwartete Antwort (HTTP \(response.statusCode))."
        }
    }

    private func touch(_ convId: String) async {
        let now = ISODate.now()
        _ = try? await backend.rest("conversations?id=eq.\(convId)", method: "PATCH", json: ["updated_at": now])
        if let i = conversations.firstIndex(where: { $0.id == convId }) {
            var c = conversations.remove(at: i)
            c.updated_at = now
            conversations.insert(c, at: 0)
        }
    }

    private func update(_ id: String, _ change: (inout ChatMessage) -> Void) {
        guard let i = messages.firstIndex(where: { $0.id == id }) else { return }
        change(&messages[i])
    }

    private func fail(_ id: String, _ text: String) {
        update(id) { $0.content = text; $0.failed = true; $0.streaming = false; $0.status = nil }
    }
}

/// Interne Werkzeug-Blöcke nie anzeigen.
func cleanAnswer(_ text: String) -> String {
    var t = text.replacingOccurrences(of: "<tool_call>[\\s\\S]*?(</tool_call>|$)", with: "", options: .regularExpression)
    t = t.replacingOccurrences(of: "<think>[\\s\\S]*?(</think>|$)", with: "", options: .regularExpression)
    return t
}
