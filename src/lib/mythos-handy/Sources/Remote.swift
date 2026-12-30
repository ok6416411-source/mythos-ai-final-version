// Fernsteuerung der Mythos-Code-App am PC. Gleiches Verfahren wie src/lib/mythosRelay.ts:
// Verschlüsselt (AES-GCM) über ntfy.sh. Der Schlüssel kommt vom Konto (remote kind "account"), ersatzweise aus dem /koppeln-Link.
import CryptoKit
import Foundation
import SwiftUI
import UIKit

struct RelayKeys {
    let key: SymmetricKey
    let inbox: String   // Aufgaben an den PC
    let outbox: String  // Antworten ans Handy

    init?(_ encoded: String) {
        guard let raw = Data(base64URL: encoded), raw.count == 32 else { return nil }
        key = SymmetricKey(data: raw)
        let digest = SHA256.hash(data: Data(("mythos-relay:" + encoded).utf8))
        let h = String(digest.map { String(format: "%02x", $0) }.joined().prefix(40))
        inbox = "mythos-\(h)-pc"
        outbox = "mythos-\(h)-handy"
    }

    func seal(_ object: [String: Any]) throws -> String {
        let plain = try JSONSerialization.data(withJSONObject: object)
        // combined = IV (12) + Geheimtext + Tag, genau wie WebCrypto.
        guard let combined = try AES.GCM.seal(plain, using: key).combined else { throw APIError(message: "Verschlüsseln fehlgeschlagen.") }
        return combined.base64URL
    }

    func open(_ text: String) -> [String: Any]? {
        guard let data = Data(base64URL: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              let box = try? AES.GCM.SealedBox(combined: data),
              let plain = try? AES.GCM.open(box, using: key) else { return nil }
        return (try? JSONSerialization.jsonObject(with: plain)) as? [String: Any]
    }
}

extension Data {
    init?(base64URL s: String) {
        var b = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        b += String(repeating: "=", count: (4 - b.count % 4) % 4)
        self.init(base64Encoded: b)
    }

    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}

/// Projekt der Mythos-Code-App (kommt über das Konto, ohne Koppeln).
struct RemoteProject: Identifiable, Equatable {
    struct ChatRef: Identifiable, Equatable { let id: String; let title: String; let updated: Date }
    let path: String
    let name: String
    let active: Bool
    let chats: [ChatRef]
    var id: String { path }
}

struct RemoteTarget: Equatable { let project: String; let chat: String?; let label: String }

struct RemoteTask: Codable, Identifiable, Equatable {
    enum Status: String, Codable { case pending, running, done, error }
    let id: String
    let prompt: String
    var status: Status
    var result: String?
    var parts: [String?]?
    /// Sichere Arbeitsschritte vom PC (wie das Protokoll in Mythos Code), live mitgeschickt.
    var steps: [String]?
    var stepTotal: Int?
    var now: String?
    var started: Date?
}

@MainActor
final class RemoteStore: ObservableObject {
    @Published private(set) var paired = false
    @Published private(set) var online = false
    @Published private(set) var connected = false
    @Published var tasks: [RemoteTask] = []
    @Published var unread = 0
    @Published var notice: String?
    /// Zählt hoch, wenn ein Kopplungs-Link geöffnet wurde (MainView springt dann zum PC-Tab).
    @Published private(set) var pairRequestCount = 0
    /// PCs, die mit demselben Konto angemeldet sind (vom Server, für die Anzeige).
    @Published private(set) var devices: [String] = []
    @Published private(set) var searching = false
    @Published private(set) var projects: [RemoteProject] = []
    @Published private(set) var projectsDevice: String?
    @Published var target: RemoteTarget?
    /// true = Schlüssel kommt vom Konto (kein Link nötig).
    @Published private(set) var viaAccount = UserDefaults.standard.bool(forKey: "mythos.remoteAccount")

    private static let relay = "https://ntfy.sh/"
    private let keyName = "relayKey"
    private let tasksKey = "mythos.remoteTasks"
    private let sinceKey = "mythos.remoteSince"
    private var keys: RelayKeys?
    private var listener: Task<Void, Never>?
    private var seen = Set<String>()
    private var quietHello = true

    init() {
        if let data = UserDefaults.standard.data(forKey: tasksKey), let saved = try? JSONDecoder().decode([RemoteTask].self, from: data) {
            tasks = saved
        }
        if let raw = Keychain.get(keyName), let encoded = String(data: raw, encoding: .utf8), let k = RelayKeys(encoded) {
            keys = k
            paired = true
        }
    }

    // MARK: Konto-Verbindung (wie bei Claude)

    private let accountOffKey = "mythos.remoteAccountOff"

    /// Holt den Relay-Schlüssel des angemeldeten Kontos. Mythos Code am PC holt sich denselben,
    /// dadurch finden sich beide ohne Link oder Code.
    /// Projekte und Chats der Mythos-Code-App über das Konto laden.
    func loadProjects() async {
        if Demo.on { projects = Demo.pcProjects; return }
        guard Backend.shared.session != nil,
              let res = try? await Backend.shared.call("remote", ["kind": "state_get"], timeout: 20) else { return }
        let list = (res["projects"] as? [[String: Any]]) ?? []
        projects = list.compactMap { p in
            guard let path = p["path"] as? String else { return nil }
            let chats = ((p["chats"] as? [[String: Any]]) ?? []).compactMap { c -> RemoteProject.ChatRef? in
                guard let id = c["id"] as? String else { return nil }
                let ms = (c["updated"] as? Double) ?? 0
                return .init(id: id, title: (c["title"] as? String) ?? "Chat", updated: Date(timeIntervalSince1970: ms / 1000))
            }
            return RemoteProject(path: path, name: (p["name"] as? String) ?? path, active: (p["active"] as? Bool) ?? false, chats: chats)
        }
        projectsDevice = res["device"] as? String
    }

    func linkAccount(force: Bool = false) async {
        if !force, UserDefaults.standard.bool(forKey: accountOffKey) { return }
        guard Backend.shared.session != nil, !searching else { return }
        searching = true
        defer { searching = false }
        guard let res = try? await Backend.shared.call("remote", ["kind": "account"], timeout: 20),
              let encoded = res["relay_key"] as? String, let k = RelayKeys(encoded) else {
            if force { notice = "Verbinden über dein Konto hat nicht geklappt. Bitte gleich nochmal versuchen." }
            return
        }
        devices = ((res["devices"] as? [[String: Any]]) ?? []).compactMap { $0["name"] as? String }
        UserDefaults.standard.set(false, forKey: accountOffKey)
        UserDefaults.standard.set(true, forKey: "mythos.remoteAccount")
        viaAccount = true
        if k.inbox != keys?.inbox {
            Keychain.set(Data(encoded.utf8), for: keyName)
            UserDefaults.standard.removeObject(forKey: sinceKey)
            tasks = []
            persist()
            keys = k
            paired = true
            online = false
            restart()
        } else if listener == nil {
            restart()
        }
    }

    // MARK: Koppeln per Link (Ersatzweg ohne Anmeldung am PC)

    /// Nimmt einen /koppeln-Link (oder nur den Schlüssel) entgegen. true = gekoppelt.
    @discardableResult
    func pair(fromText text: String) -> Bool {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let range = t.range(of: "(?<=k=)[A-Za-z0-9_-]{40,46}", options: .regularExpression)
                ?? t.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression)
        else {
            if text.hasPrefix("mythosai:") { notice = "Der Link enthält keinen gültigen Kopplungs-Schlüssel." }
            return false
        }
        let encoded = String(t[range])
        guard let k = RelayKeys(encoded) else {
            notice = "Der Kopplungs-Link ist ungültig. Bitte am PC /koppeln neu eingeben."
            return false
        }
        if k.inbox != keys?.inbox {
            Keychain.set(Data(encoded.utf8), for: keyName)
            UserDefaults.standard.removeObject(forKey: sinceKey)
            tasks = []
            persist()
        }
        keys = k
        paired = true
        online = false
        quietHello = false
        pairRequestCount += 1
        restart()
        return true
    }

    func signedOut() {
        disconnect()
        UserDefaults.standard.set(false, forKey: accountOffKey)
        devices = []
    }

    func disconnect() {
        UserDefaults.standard.set(true, forKey: accountOffKey)
        UserDefaults.standard.set(false, forKey: "mythos.remoteAccount")
        viaAccount = false
        listener?.cancel()
        listener = nil
        Keychain.set(nil, for: keyName)
        UserDefaults.standard.removeObject(forKey: sinceKey)
        keys = nil
        paired = false
        online = false
        connected = false
        tasks = []
        persist()
    }

    // MARK: Verbindung

    func resume() {
        if paired, listener == nil { restart() }
        Task { await linkAccount() }
    }

    func pause() {
        listener?.cancel()
        listener = nil
        connected = false
    }

    private func restart() {
        listener?.cancel()
        guard let keys else { return }
        listener = Task { [weak self] in await self?.listen(keys) }
    }

    private func listen(_ keys: RelayKeys) async {
        var backoff: UInt64 = 1
        var greeted = false
        while !Task.isCancelled {
            let since = UserDefaults.standard.string(forKey: sinceKey) ?? "1h"
            guard let url = URL(string: Self.relay + keys.outbox + "/json?since=" + since) else { return }
            var req = URLRequest(url: url)
            req.timeoutInterval = 120 // ntfy schickt alle ~45 s ein Lebenszeichen
            do {
                let (bytes, response) = try await URLSession.shared.bytes(for: req)
                guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
                connected = true
                backoff = 1
                if !greeted {
                    greeted = true
                    // Ist der PC an? Er antwortet auf "hello" mit "online".
                    try? await post(["t": "hello", "quiet": quietHello], keys: keys)
                    quietHello = true
                }
                for try await line in bytes.lines {
                    guard let data = line.data(using: .utf8),
                          let event = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                          event["event"] as? String == "message",
                          let id = event["id"] as? String, !seen.contains(id),
                          let message = event["message"] as? String else { continue }
                    seen.insert(id)
                    guard let msg = keys.open(message) else { continue }
                    UserDefaults.standard.set(id, forKey: sinceKey)
                    handle(msg)
                }
            } catch {
                if Task.isCancelled { break }
            }
            connected = false
            try? await Task.sleep(nanoseconds: backoff * 1_000_000_000)
            backoff = min(backoff * 2, 30)
        }
    }

    private func handle(_ msg: [String: Any]) {
        let type = msg["t"] as? String
        if type == "online" { online = true; return }
        guard let id = msg["id"] as? String, let i = tasks.firstIndex(where: { $0.id == id }),
              tasks[i].status != .done, tasks[i].status != .error else { return }
        online = true
        if type == "progress" {
            tasks[i].status = .running
            if let s = msg["steps"] as? [String] { tasks[i].steps = s }
            tasks[i].stepTotal = msg["total"] as? Int
            let now = (msg["now"] as? String) ?? ""
            tasks[i].now = now.isEmpty ? nil : now
            if let ms = msg["started"] as? Double { tasks[i].started = Date(timeIntervalSince1970: ms / 1000) }
        } else if type == "ack" {
            tasks[i].status = .running
        } else if type == "result" {
            let of = max(1, (msg["of"] as? Int) ?? 1)
            let part = (msg["part"] as? Int) ?? 0
            var parts = tasks[i].parts ?? []
            if parts.count < of { parts += Array(repeating: nil, count: of - parts.count) }
            if part < parts.count { parts[part] = (msg["text"] as? String) ?? "" }
            if parts.allSatisfy({ $0 != nil }) {
                tasks[i].status = (msg["status"] as? String) == "error" ? .error : .done
                tasks[i].result = parts.compactMap { $0 }.joined()
                tasks[i].parts = nil
                tasks[i].now = nil
                unread += 1
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            } else {
                tasks[i].status = .running
                tasks[i].parts = parts
            }
        }
        persist()
    }

    // MARK: Senden

    func send(_ raw: String) {
        let text = Kit.keepToken(in: raw.trimmingCharacters(in: .whitespacesAndNewlines))
        guard let keys, !text.isEmpty else { return }
        let task = RemoteTask(id: UUID().uuidString.lowercased(), prompt: text, status: .pending)
        tasks.append(task)
        persist()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        Task {
            var msg: [String: Any] = ["t": "task", "id": task.id, "text": text]
            if let target { msg["project"] = target.project; if let chat = target.chat { msg["chat"] = chat } }
            do { try await post(msg, keys: keys) }
            catch {
                if let i = tasks.firstIndex(where: { $0.id == task.id }) {
                    tasks[i].status = .error
                    tasks[i].result = error.localizedDescription
                    persist()
                }
            }
        }
    }

    func clearHistory() {
        tasks.removeAll { $0.status == .done || $0.status == .error }
        persist()
    }

    private func post(_ object: [String: Any], keys: RelayKeys) async throws {
        var req = URLRequest(url: URL(string: Self.relay + keys.inbox)!)
        req.httpMethod = "POST"
        req.httpBody = Data(try keys.seal(object).utf8)
        req.timeoutInterval = 15
        let (_, response) = try await Backend.load(req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            throw APIError(message: status == 429 ? "Zu viele Nachrichten, bitte kurz warten." : "Senden fehlgeschlagen (\(status)).", status: status)
        }
    }

    private func persist() {
        let recent = Array(tasks.suffix(60))
        UserDefaults.standard.set(try? JSONEncoder().encode(recent), forKey: tasksKey)
    }
}

// MARK: Oberfläche

struct RemoteView: View {
    @EnvironmentObject private var remote: RemoteStore
    @EnvironmentObject private var nav: Navigator
    @State private var prompt = ""
    @State private var pasteText = ""
    @State private var confirmDisconnect = false
    @FocusState private var focused: Bool

    private struct Quick: Identifiable {
        let label: String, text: String, fill: Bool
        var id: String { label }
    }

    private let quick = [
        Quick(label: "Status", text: "status", fill: false), Quick(label: "Stopp", text: "stop", fill: false),
        Quick(label: "Weiter", text: "/weiter", fill: false), Quick(label: "Ziel setzen", text: "/goal ", fill: true),
    ]

    var body: some View {
        NavigationStack {
            Group {
                if remote.paired { pairedView } else { pairingView }
            }
            .background(Theme.background.ignoresSafeArea())
            .navigationTitle("Mythos Code")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button { nav.show(.code) } label: { Image(systemName: "chevron.left") }
                        .accessibilityLabel("Zurück zu Code")
                }
                if remote.paired {
                    ToolbarItem(placement: .navigationBarTrailing) {
                        Menu {
                            Button { remote.clearHistory() } label: { Label("Verlauf leeren", systemImage: "trash") }
                            Button(role: .destructive) { confirmDisconnect = true } label: { Label("Trennen", systemImage: "xmark.circle") }
                        } label: { Image(systemName: "ellipsis.circle") }
                    }
                }
            }
            .confirmationDialog("Vom PC trennen?", isPresented: $confirmDisconnect, titleVisibility: .visible) {
                Button("Trennen", role: .destructive) { remote.disconnect() }
            } message: {
                Text("Du kannst dich jederzeit wieder über dein Konto verbinden.")
            }
            .alert("Hinweis", isPresented: Binding(get: { remote.notice != nil }, set: { if !$0 { remote.notice = nil } })) {
                Button("OK", role: .cancel) {}
            } message: { Text(remote.notice ?? "") }
        }
        .onAppear { remote.unread = 0; Task { await remote.linkAccount(); await remote.loadProjects() } }
    }

    private var pairingView: some View {
        ScrollView {
            VStack(spacing: 18) {
                Image(systemName: "desktopcomputer.and.arrow.down")
                    .font(.system(size: 44))
                    .foregroundStyle(Theme.accent)
                    .padding(.top, 40)
                Text("PC fernsteuern").font(.title2.bold())
                Text("Melde dich in **Mythos Code** auf deinem PC mit demselben Konto an. Dann verbindet sich die App von selbst, ohne Koppeln.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
                Button {
                    Task { await remote.linkAccount(force: true) }
                } label: {
                    HStack(spacing: 8) {
                        if remote.searching { ProgressView().tint(Theme.onAccent) }
                        Text(remote.searching ? "Verbinde …" : "Mit meinem Konto verbinden").bold()
                    }
                    .frame(maxWidth: .infinity, minHeight: 50)
                }
                .background(Theme.accent, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .foregroundStyle(Theme.onAccent)
                .disabled(remote.searching)

                DisclosureGroup("Ohne Anmeldung am PC: mit Link koppeln") {
                  VStack(spacing: 12) {
                Text("Am PC **/koppeln** eingeben, den Link kopieren und hier einfügen.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 8)
                Button {
                    if !remote.pair(fromText: UIPasteboard.general.string ?? "") {
                        remote.notice = "In der Zwischenablage ist kein Kopplungs-Link. Kopiere zuerst den Link von /koppeln."
                    }
                } label: {
                    Label("Link einfügen", systemImage: "doc.on.clipboard")
                        .bold()
                        .frame(maxWidth: .infinity, minHeight: 50)
                }
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
                .foregroundStyle(.primary)

                HStack {
                    TextField("oder Link hier eingeben", text: $pasteText)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .onSubmit { if remote.pair(fromText: pasteText) { pasteText = "" } }
                    Button("Koppeln") { if remote.pair(fromText: pasteText) { pasteText = "" } else { remote.notice = "Das ist kein gültiger Kopplungs-Link." } }
                        .disabled(pasteText.isEmpty)
                }
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
                  }
                }
                .font(.subheadline)
                .tint(.secondary)

                Label("Verschlüsselt übertragen. Nur Geräte mit deinem Konto können mitlesen.", systemImage: "lock.fill")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .padding(24)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    /// Projekte vom PC: antippen = neuer Chat in dem Projekt, Chat antippen = dort weiterschreiben.
    private var projectsSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("Projekte" + (remote.projectsDevice.map { " auf \($0)" } ?? "")).font(.subheadline.weight(.semibold))
                Spacer()
            }
            ForEach(remote.projects) { p in
                DisclosureGroup {
                    VStack(alignment: .leading, spacing: 2) {
                        Button {
                            remote.target = .init(project: p.path, chat: nil, label: p.name + " · neuer Chat")
                            UISelectionFeedbackGenerator().selectionChanged()
                        } label: {
                            Label("Neuer Chat", systemImage: "plus.bubble").font(.footnote)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 6)
                        }
                        ForEach(p.chats) { c in
                            Button {
                                remote.target = .init(project: p.path, chat: c.id, label: p.name + " · " + c.title)
                                UISelectionFeedbackGenerator().selectionChanged()
                            } label: {
                                HStack {
                                    Image(systemName: remote.target?.chat == c.id ? "checkmark.circle.fill" : "bubble.left")
                                        .foregroundStyle(remote.target?.chat == c.id ? Theme.accent : .secondary)
                                    Text(c.title).lineLimit(1)
                                    Spacer()
                                    Text(c.updated, format: .dateTime.day().month(.abbreviated)).foregroundStyle(.secondary)
                                }
                                .font(.footnote)
                                .padding(.vertical, 6)
                            }
                            .foregroundStyle(.primary)
                        }
                    }
                    .padding(.top, 4)
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "folder.fill").foregroundStyle(Theme.accent)
                        Text(p.name).font(.subheadline.weight(.medium)).lineLimit(1)
                        if p.active { Text("offen").font(.caption2).foregroundStyle(.green) }
                        if remote.target?.project == p.path && remote.target?.chat == nil {
                            Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.accent).font(.caption)
                        }
                    }
                }
                .tint(.secondary)
                .padding(12)
                .glass(RoundedRectangle(cornerRadius: 20, style: .continuous))
            }
        }
    }

    private var pairedView: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 8) {
                        Circle().fill(remote.online ? Color.green : Color.orange).frame(width: 8, height: 8)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(remote.online ? "\(remote.devices.first ?? "PC") ist online" : remote.connected ? "Warte auf den PC …" : "Verbinde …")
                                .font(.subheadline)
                            if !remote.online, remote.viaAccount {
                                Text("Starte Mythos Code am PC, angemeldet mit deinem Konto.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                    }
                    .padding(14)
                    .glass(RoundedRectangle(cornerRadius: 18, style: .continuous))

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(quick) { item in
                                Button(item.label) {
                                    if item.fill { prompt = item.text; focused = true } else { remote.send(item.text) }
                                }
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(.primary)
                                .padding(.horizontal, 14)
                                .padding(.vertical, 8)
                                .glass(Capsule(), interactive: true)
                            }
                        }
                    }

                    if let target = remote.target {
                        HStack(spacing: 8) {
                            Image(systemName: "folder.fill").foregroundStyle(Theme.accent)
                            Text(target.label).lineLimit(1)
                            Spacer(minLength: 0)
                            Button("Ändern") { nav.show(.code) }
                        }
                        .font(.footnote.weight(.medium))
                    } else if !remote.projects.isEmpty { projectsSection }

                    if remote.tasks.isEmpty {
                        Text(remote.target.map { "Nachrichten gehen an \($0.label)." } ?? "Schreib Mythos wie in einem Messenger. Ohne Auswahl laufen Aufgaben im gerade auf dem PC geöffneten Chat. Ist der PC aus, kommen sie an, sobald er wieder läuft.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .padding(.top, 8)
                    }

                    ForEach(remote.tasks) { task in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Spacer(minLength: 48)
                                Text(task.prompt)
                                    .textSelection(.enabled)
                                    .padding(.horizontal, 14).padding(.vertical, 10)
                                    .background(Theme.bubble, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                            }
                            if let steps = task.steps, !steps.isEmpty {
                                RemoteSteps(task: task)
                            }
                            switch task.status {
                            case .pending, .running:
                                if task.steps?.isEmpty ?? true {
                                    HStack(spacing: 8) {
                                        ProgressView().controlSize(.small)
                                        Text(task.status == .running ? (task.now ?? "Mythos arbeitet am PC …") : "Wartet auf den PC …")
                                            .font(.subheadline).foregroundStyle(.secondary)
                                    }
                                }
                            case .error:
                                Label(task.result ?? "Fehlgeschlagen", systemImage: "exclamationmark.triangle")
                                    .font(.subheadline).foregroundStyle(.red)
                            case .done:
                                MarkdownView(text: (task.result ?? "").isEmpty ? "(keine Antwort)" : task.result ?? "")
                                    .environment(\.smartSend) { remote.send($0) }
                            }
                        }
                        .id(task.id)
                    }
                    Color.clear.frame(height: 1).id("bottom")
                }
                .padding(16)
            }
            .scrollDismissesKeyboard(.interactively)
            .ownBottomEdge()
            .topFade()
            .onAppear { proxy.scrollTo("bottom", anchor: .bottom) }
            .onChange(of: remote.tasks) { _, _ in withAnimation { proxy.scrollTo("bottom", anchor: .bottom) } }
            .bottomBar {
                RemoteComposer(text: $prompt, focused: $focused) {
                    remote.send(prompt)
                    prompt = ""
                }
            }
        }
    }
}

/// Eingabe für Aufgaben an den PC (gleiche Glas-Kapsel wie im Chat).
struct RemoteComposer: View {
    @Binding var text: String
    var focused: FocusState<Bool>.Binding
    var placeholder = "Aufgabe für Mythos Code"
    let onSend: () -> Void

    private var canSend: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        HStack(alignment: .bottom, spacing: 8) {
            TextField(placeholder, text: $text, axis: .vertical)
                .lineLimit(1...6)
                .focused(focused)
                .padding(.vertical, 13)
                .padding(.leading, 14)
            Button {
                Haptics.tap()
                onSend()
            } label: {
                Image(systemName: "arrow.up")
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(canSend ? Theme.onAccent : .secondary)
                    .frame(width: 42, height: 42)
                    .background(Circle().fill(canSend ? Theme.accent : Theme.selected))
            }
            .buttonStyle(PressStyle())
            .disabled(!canSend)
            .padding(.bottom, 4)
            .padding(.trailing, 4)
            .accessibilityLabel("Senden")
        }
        .glass(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
    }
}

/// Arbeitsschritte einer Aufgabe am PC: eine ruhige graue Zeile zum Aufklappen, darunter Logo und Laufzeit – wie in Mythos Code.
struct RemoteSteps: View {
    let task: RemoteTask
    @State private var open = false

    private var working: Bool { task.status == .pending || task.status == .running }
    private var count: Int { task.stepTotal ?? task.steps?.count ?? 0 }
    /// Was gerade passiert, in verständlichen Worten.
    private var headline: String { (task.now ?? task.steps?.last).map { StepInfo.describe($0).title } ?? "Arbeitet …" }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button { Haptics.select(); withAnimation(.snappy) { open.toggle() } } label: {
                HStack(spacing: 6) {
                    Text(working ? headline : "\(count) \(count == 1 ? "Schritt" : "Schritte") erledigt")
                        .font(.subheadline)
                        .lineLimit(1)
                        .foregroundStyle(.secondary)
                        .modifier(ShimmerIf(active: working))
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .rotationEffect(.degrees(open ? 90 : 0))
                    Spacer(minLength: 0)
                }
                .padding(.vertical, 4)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if open, let steps = task.steps {
                VStack(alignment: .leading, spacing: 7) {
                    if count > steps.count {
                        Text("… \(count - steps.count) frühere Schritte").font(.caption).foregroundStyle(.tertiary)
                    }
                    StepList(steps: steps, live: working)
                }
                .transition(.opacity)
            }
            if working {
                HStack(spacing: 9) {
                    MythosMark(active: true)
                    if let started = task.started {
                        Text(started, style: .timer).font(.footnote.monospacedDigit()).foregroundStyle(.secondary).fixedSize()
                    }
                    Text("1 Aufgabe läuft").font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
        .onChange(of: task.status) { _, status in
            if status == .done { withAnimation(.snappy) { open = false } }
        }
    }
}
