// Code-Bereich wie bei Claude: Mythos arbeitet entweder auf dem eigenen PC (Mythos Code, nur dort gibt es
// Fernsteuerung und Terminal) oder direkt in einem GitHub-Repo. Im Repo liest, sucht und schreibt Mythos selbst
// Dateien – Änderungen landen als Commits auf einem eigenen Branch (oder direkt, wenn gewünscht), dazu ein Pull Request.
import SwiftUI

// MARK: - Repo eines Chats

struct RepoBinding: Codable, Hashable {
    var owner: String
    var name: String
    var defaultBranch: String
    /// Branch, auf dem Mythos arbeitet (wird beim ersten Schreiben angelegt).
    var workBranch: String?
    /// Direkt auf den Standard-Branch committen statt auf einen eigenen Branch.
    var directPush = false

    var fullName: String { "\(owner)/\(name)" }
    /// Hier liest Mythos: der Arbeits-Branch, sobald es ihn gibt.
    var readBranch: String { directPush ? defaultBranch : (workBranch ?? defaultBranch) }
}

/// Welcher Chat in welchem Repo arbeitet. Liegt auf dem Gerät und wird mit dem Konto abgeglichen („repoChats“).
enum RepoBindings {
    static let key = "mythos.repoBindings"
    static var all: [String: RepoBinding] {
        get { UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode([String: RepoBinding].self, from: $0) } ?? [:] }
        set { UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: key) }
    }
    static var packed: String { pack(all) }
    static func pack(_ list: [String: RepoBinding]) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return (try? encoder.encode(list)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
    }
    static func decode(_ text: String) -> [String: RepoBinding]? { try? JSONDecoder().decode([String: RepoBinding].self, from: Data(text.utf8)) }
}

struct RepoSession: Identifiable {
    let conversation: Conversation
    let binding: RepoBinding
    var id: String { conversation.id }
}

struct GitHubRepo: Decodable, Identifiable, Hashable {
    let id: Int
    let full_name: String
    let name: String
    let owner: Owner
    let isPrivate: Bool
    let default_branch: String
    let description: String?
    let pushed_at: String?
    struct Owner: Decodable, Hashable { let login: String }
    enum CodingKeys: String, CodingKey {
        case id, full_name, name, owner, default_branch, description, pushed_at
        case isPrivate = "private"
    }
}

// MARK: - GitHub-API

enum GitHub {
    private static let key = "mythos.github.token"

    static var token: String? {
        Keychain.get(key).flatMap { String(data: $0, encoding: .utf8) }.flatMap { $0.isEmpty ? nil : $0 }
    }

    static func setToken(_ value: String?) {
        Keychain.set(value.map { Data($0.trimmingCharacters(in: .whitespacesAndNewlines).utf8) }, for: key)
    }

    /// Ist GitHub schon als Connector mit Token verbunden, denselben Zugang nutzen.
    @MainActor
    static func adopt(from connectors: ConnectorStore) {
        guard token == nil else { return }
        for c in connectors.items where c.host.contains("github") {
            if let auth = (c.config["headers"] as? [String: String])?.first(where: { $0.key.lowercased() == "authorization" })?.value {
                let t = auth.replacingOccurrences(of: "Bearer ", with: "").replacingOccurrences(of: "token ", with: "")
                if !t.isEmpty { setToken(t); return }
            }
        }
    }

    struct Failure: Error { let status: Int; let message: String }

    /// Anfrage an api.github.com. Gibt JSON (oder nil bei leerer Antwort) und Status zurück.
    static func request(_ path: String, method: String = "GET", json: Any? = nil, accept: String = "application/vnd.github+json") async throws -> Any? {
        guard let token else { throw Failure(status: 401, message: "Kein GitHub-Zugang. Verbinde GitHub im Code-Bereich.") }
        guard let url = URL(string: path.hasPrefix("https://") ? path : "https://api.github.com" + path) else {
            throw Failure(status: 0, message: "Ungültige Adresse: \(path)")
        }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.timeoutInterval = 30
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue(accept, forHTTPHeaderField: "Accept")
        req.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        req.setValue("Mythos-iOS", forHTTPHeaderField: "User-Agent")
        if let json {
            req.httpBody = try JSONSerialization.data(withJSONObject: json)
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let body = data.isEmpty ? nil : try? JSONSerialization.jsonObject(with: data)
        guard (200..<300).contains(status) else {
            let msg = ((body as? [String: Any])?["message"] as? String) ?? String(data: data.prefix(300), encoding: .utf8) ?? "Fehler"
            let hint: String
            switch status {
            case 401: hint = " – der GitHub-Token ist ungültig oder abgelaufen."
            case 403: hint = " – dem Token fehlen Rechte (Repo-Zugriff „Contents: Read and write“) oder das Limit ist erreicht."
            case 404: hint = " – nicht gefunden (oder kein Zugriff)."
            case 409, 422: hint = ""
            default: hint = ""
            }
            throw Failure(status: status, message: "GitHub \(status): \(msg)\(hint)")
        }
        return body
    }

    static func path(_ p: String) -> String {
        p.split(separator: "/").map { String($0).addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/?#"))) ?? String($0) }
            .joined(separator: "/")
    }

    static func repos() async throws -> [GitHubRepo] {
        guard let list = try await request("/user/repos?sort=pushed&per_page=100&affiliation=owner,collaborator,organization_member") as? [Any] else { return [] }
        let data = try JSONSerialization.data(withJSONObject: list)
        return try JSONDecoder().decode([GitHubRepo].self, from: data)
    }

    static func login() async -> String? {
        (try? await request("/user") as? [String: Any])?["login"] as? String
    }
}

// MARK: - Anmeldung bei GitHub (Kurz-Code, ohne Token zum Kopieren)

@MainActor
final class GitHubLogin: ObservableObject {
    @Published private(set) var code: String?
    @Published private(set) var busy = false
    @Published private(set) var error: String?
    private var page: URL?
    private var poll: Task<Void, Never>?

    /// Kurz-Code holen, in die Zwischenablage legen, GitHub öffnen und auf die Bestätigung warten.
    func start(client: String, done: @escaping () -> Void) {
        poll?.cancel()
        error = nil; code = nil; busy = true
        poll = Task {
            do {
                let d = try await Self.post("https://github.com/login/device/code", ["client_id": client, "scope": "repo workflow"])
                guard let device = d["device_code"] as? String, let short = d["user_code"] as? String,
                      let url = URL(string: d["verification_uri"] as? String ?? ""), url.host == "github.com" else {
                    throw APIError(message: "GitHub antwortet gerade nicht. Bitte versuch es noch einmal.")
                }
                code = short; page = url
                openPage()
                var gap = (d["interval"] as? Double) ?? 5
                let end = Date().addingTimeInterval((d["expires_in"] as? Double) ?? 900)
                while Date() < end {
                    try await Task.sleep(nanoseconds: UInt64(gap * 1_000_000_000))
                    guard let t = try? await Self.post("https://github.com/login/oauth/access_token",
                        ["client_id": client, "device_code": device, "grant_type": "urn:ietf:params:oauth:grant-type:device_code"]) else { continue }
                    if let token = t["access_token"] as? String {
                        GitHub.setToken(token)
                        WebLogin.shared.close()
                        code = nil; busy = false
                        Haptics.success()
                        return done()
                    }
                    switch t["error"] as? String {
                    case "authorization_pending": continue
                    case "slow_down": gap += 5
                    case "access_denied": throw APIError(message: "Du hast die Anmeldung bei GitHub abgelehnt.")
                    default: throw APIError(message: "Der Code ist abgelaufen. Bitte versuch es noch einmal.")
                    }
                }
                throw APIError(message: "Der Code ist abgelaufen. Bitte versuch es noch einmal.")
            } catch is CancellationError {
                return
            } catch {
                if Task.isCancelled { return }
                self.error = (error as? APIError)?.message ?? "Keine Verbindung zu GitHub. Bitte versuch es noch einmal."
                code = nil; busy = false
            }
        }
    }

    /// Der Code liegt beim Öffnen in der Zwischenablage: auf der Seite nur noch einsetzen und erlauben.
    func openPage() {
        guard let page, let code else { return }
        UIPasteboard.general.string = code
        Task { _ = try? await WebLogin.shared.open(page) }
    }

    func stop() { poll?.cancel(); code = nil; busy = false }

    private static func post(_ url: String, _ body: [String: String]) async throws -> [String: Any] {
        var req = URLRequest(url: URL(string: url)!)
        req.httpMethod = "POST"
        req.timeoutInterval = 20
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, _) = try await URLSession.shared.data(for: req)
        return (try JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }
}

// MARK: - Werkzeuge für die KI

enum RepoTools {
    static let prefix = "repo__"

    static let toolLines: [String] = [
        "- repo__baum: Alle Dateien des Repos (oder eines Unterordners).\n  Parameter: pfad (string): Unterordner, leer = ganzes Repo",
        "- repo__lesen: Eine Datei lesen, mit Zeilennummern.\n  Parameter: pfad* (string); von (integer): erste Zeile; bis (integer): letzte Zeile; stand (string): „github“ = Fassung auf GitHub statt deiner",
        "- repo__suchen: Text in allen Dateien suchen, auch in deinen Änderungen (Datei:Zeile).\n  Parameter: text* (string)",
        "- repo__schreiben: Datei anlegen oder komplett ersetzen.\n  Parameter: pfad* (string); inhalt* (string): VOLLSTÄNDIGER neuer Inhalt",
        "- repo__ersetzen: Eine Stelle in einer Datei ersetzen (für große Dateien).\n  Parameter: pfad* (string); alt* (string): exakter bisheriger Text, kommt genau einmal vor; neu* (string)",
        "- repo__loeschen: Datei löschen.\n  Parameter: pfad* (string)",
        "- repo__aenderungen: Deine Änderungen mit +/- Zeilen ansehen.\n  Parameter: keine",
        "- repo__hochladen: ALLE Änderungen als einen Commit auf GitHub laden.\n  Parameter: nachricht* (string): was und warum; zusammengefuehrt (boolean): nur nach einem gemeldeten Konflikt",
        "- repo__verwerfen: Alle Änderungen, die noch nicht hochgeladen sind, wegwerfen.\n  Parameter: keine",
        "- repo__ci: Letzte GitHub-Actions-Läufe des Arbeits-Branches mit Ergebnis.\n  Parameter: keine",
        "- repo__pull_request: Pull Request vom Arbeits-Branch in den Standard-Branch öffnen (lädt offene Änderungen vorher hoch).\n  Parameter: titel* (string); beschreibung (string)",
    ]

    static func prompt(_ repo: RepoBinding) -> String {
        let target = repo.directPush
            ? "Hochgeladen wird direkt auf \(repo.defaultBranch)."
            : "Hochgeladen wird auf den eigenen Branch \(repo.workBranch ?? "mythos/… (wird beim ersten Hochladen angelegt)"); \(repo.defaultBranch) bleibt unberührt, bis ein Pull Request gemergt wird."
        return """
        ## Code-Sitzung im GitHub-Repo \(repo.fullName)
        Das Repo ist auf dieses Gerät geklont. Du liest, suchst und änderst in dieser Kopie, erst repo__hochladen bringt alles als einen Commit auf GitHub (Standard-Branch \(repo.defaultBranch)). \(target)
        Vorgehen:
        - Verschaff dir zuerst einen Überblick (repo__baum, dann README und die relevanten Dateien mit repo__lesen). Rate keine Dateiinhalte.
        - Arbeite selbstständig in mehreren Schritten, bis die Aufgabe erledigt ist: lesen → ändern → geänderte Stellen noch einmal lesen und prüfen.
        - Kleine Änderungen in großen Dateien mit repo__ersetzen, neue oder kurze Dateien mit repo__schreiben (immer vollständiger Inhalt, nie „…“ oder Platzhalter).
        - Sieh dir am Ende mit repo__aenderungen alles noch einmal an und lade dann mit repo__hochladen hoch, ohne nachzufragen. Prüfe danach mit repo__ci, ob vorhandene Tests/Builds durchlaufen, wenn das Repo GitHub Actions hat.
        - Code ausführen kannst du hier nicht; dafür gibt es den eigenen PC (Mythos Code). Sag das, wenn es nötig ist.
        - Zeige zwischendurch kurz, was du tust. Am Ende: Zusammenfassung mit geänderten Dateien und biete einen Pull Request an (oder öffne ihn, wenn der Nutzer das will).
        """
    }

    static func call(_ name: String, arguments args: [String: Any], repo: RepoBinding,
                     update: @escaping @MainActor (RepoBinding) -> Void) async -> String {
        let tool = String(name.dropFirst(prefix.count)).lowercased()
        func str(_ k: String) -> String? { (args[k] as? String) ?? (args[k] as? NSNumber)?.stringValue }
        func int(_ k: String) -> Int? { (args[k] as? Int) ?? Int(str(k) ?? "") }
        let base = "/repos/\(repo.owner)/\(repo.name)"
        do {
            switch tool {
            case "baum", "tree", "liste", "list":
                return try await space.tree(repo, under: str("pfad") ?? str("path") ?? "")
            case "lesen", "read":
                guard let p = str("pfad") ?? str("path") else { return "Fehler: pfad fehlt." }
                let remote = (str("stand") ?? "").lowercased() == "github"
                let text = remote ? try await rawFile(base: base, branch: repo.readBranch, path: p) : try await space.text(repo, path: p)
                return numbered(text, path: p, from: int("von"), to: int("bis"))
            case "suchen", "search":
                guard let q = str("text") ?? str("query"), !q.isEmpty else { return "Fehler: text fehlt." }
                return try await space.search(repo, text: q)
            case "schreiben", "write":
                guard let p = str("pfad") ?? str("path"), let content = str("inhalt") ?? str("content") else { return "Fehler: pfad und inhalt sind Pflicht." }
                return try await space.write(repo, path: p, content: content)
            case "ersetzen", "replace", "edit":
                guard let p = str("pfad") ?? str("path"), let old = str("alt") ?? str("old"), let new = str("neu") ?? str("new") else {
                    return "Fehler: pfad, alt und neu sind Pflicht."
                }
                guard let current = try await space.text(repo, path: p) else { return "Fehler: \(p) gibt es nicht." }
                let count = old.isEmpty ? 0 : current.components(separatedBy: old).count - 1
                if count == 0 { return "Fehler: Der Text aus „alt“ kommt in \(p) nicht vor. Lies die Datei mit repo__lesen und übernimm die Stelle exakt." }
                if count > 1 { return "Fehler: Der Text aus „alt“ kommt \(count)-mal vor. Nimm mehr Kontext dazu, damit er eindeutig ist." }
                return try await space.write(repo, path: p, content: current.replacingOccurrences(of: old, with: new))
            case "loeschen", "löschen", "delete":
                guard let p = str("pfad") ?? str("path") else { return "Fehler: pfad fehlt." }
                return try await space.delete(repo, path: p)
            case "aenderungen", "änderungen", "changes", "diff":
                let local = try await space.changes(repo)
                let online = try await changes(repo: repo)
                return local + "\n\nSchon auf GitHub: " + online
            case "verwerfen", "reset", "discard":
                return try await space.reset(repo)
            case "hochladen", "push", "commit":
                return try await upload(repo, message: str("nachricht") ?? str("message") ?? "Änderungen von Mythos", merged: (args["zusammengefuehrt"] as? Bool) ?? false, update: update).text
            case "ci", "actions", "checks":
                let branch = repo.readBranch
                guard let runs = (try await GitHub.request("\(base)/actions/runs?branch=\(branch)&per_page=6") as? [String: Any])?["workflow_runs"] as? [[String: Any]],
                      !runs.isEmpty else { return "Keine GitHub-Actions-Läufe auf \(branch)." }
                return runs.map { r in
                    let state = (r["conclusion"] as? String) ?? (r["status"] as? String) ?? "?"
                    let sha = ((r["head_sha"] as? String) ?? "").prefix(7)
                    return "- \(r["name"] as? String ?? "Workflow"): \(state) · \(sha) · \(r["html_url"] as? String ?? "")"
                }.joined(separator: "\n")
            case "pull_request", "pr", "pullrequest":
                var repo = repo
                if await space.openChanges(repo) > 0 {
                    repo = try await upload(repo, message: str("titel") ?? str("title") ?? "Änderungen von Mythos", merged: false, update: update).repo
                }
                guard !repo.directPush, let head = repo.workBranch else {
                    return repo.directPush ? "Änderungen gehen direkt auf \(repo.defaultBranch) – ein Pull Request ist nicht nötig." : "Es gibt noch keine Änderungen (kein Arbeits-Branch)."
                }
                let pr = try await GitHub.request("\(base)/pulls", method: "POST", json: [
                    "title": str("titel") ?? str("title") ?? "Änderungen von Mythos",
                    "body": (str("beschreibung") ?? str("body") ?? "") + "\n\n_Erstellt mit Mythos AI_",
                    "head": head, "base": repo.defaultBranch,
                ]) as? [String: Any]
                return "Pull Request #\(pr?["number"] as? Int ?? 0) geöffnet: \(pr?["html_url"] as? String ?? "")"
            default:
                return "Fehler: Das Repo-Werkzeug „\(name)“ gibt es nicht. Verfügbar: " + toolLines.compactMap { $0.split(separator: ":").first.map { String($0.dropFirst(2)) } }.joined(separator: ", ")
            }
        } catch let e as GitHub.Failure {
            return "Fehler: " + e.message
        } catch let e as RepoWorkspace.Failure {
            return "Fehler: " + e.message
        } catch {
            return "Fehler: " + error.localizedDescription
        }
    }

    // MARK: Einzelne Schritte

    private static var space: RepoWorkspace { RepoWorkspace.shared }

    /// Offene Änderungen als ein Commit hochladen, bei Bedarf vorher den Arbeits-Branch anlegen.
    static func upload(_ repo: RepoBinding, message: String, merged: Bool, update: @escaping @MainActor (RepoBinding) -> Void) async throws -> (repo: RepoBinding, text: String) {
        guard await space.openChanges(repo) > 0 else { return (repo, "Es gibt nichts hochzuladen.") }
        let (r, branch) = try await ensureBranch(repo, update: update)
        return (r, try await space.push(r, branch: branch, message: message, overwrite: merged))
    }

    static func rawFile(base: String, branch: String, path: String) async throws -> String? {
        do {
            guard let meta = try await GitHub.request("\(base)/contents/\(GitHub.path(path))?ref=\(GitHub.path(branch))") as? [String: Any] else { return nil }
            if let b64 = meta["content"] as? String, !b64.isEmpty,
               let data = Data(base64Encoded: b64.replacingOccurrences(of: "\n", with: "")) {
                return String(decoding: data, as: UTF8.self)
            }
            // Große Dateien (> 1 MB): über die Blob-Adresse laden.
            if let sha = meta["sha"] as? String,
               let blob = try await GitHub.request("\(base)/git/blobs/\(sha)") as? [String: Any],
               let b64 = blob["content"] as? String, let data = Data(base64Encoded: b64.replacingOccurrences(of: "\n", with: "")) {
                return String(decoding: data, as: UTF8.self)
            }
            return nil
        } catch let e as GitHub.Failure where e.status == 404 {
            return nil
        }
    }

    private static func numbered(_ text: String?, path: String, from: Int?, to: Int?) -> String {
        guard let text else { return "Fehler: \(path) gibt es nicht (oder es ist ein Ordner – nimm repo__baum)." }
        let lines = text.components(separatedBy: "\n")
        let start = max(1, from ?? 1)
        let end = min(lines.count, to ?? lines.count)
        guard start <= end else { return "\(path): \(lines.count) Zeilen – Bereich \(start)–\(end) ist leer." }
        var out = "\(path) (\(lines.count) Zeilen):\n"
        var used = 0
        for n in start...end {
            let row = "\(n)\t\(lines[n - 1])\n"
            if used + row.count > 18000 {
                out += "… gekürzt bei Zeile \(n - 1) – lies den Rest mit von=\(n)."
                return out
            }
            out += row; used += row.count
        }
        return out
    }

    /// Branch zum Schreiben: Standard-Branch (direkt) oder eigener Arbeits-Branch, beim ersten Mal angelegt.
    private static func ensureBranch(_ repo: RepoBinding, update: @escaping @MainActor (RepoBinding) -> Void) async throws -> (RepoBinding, String) {
        if repo.directPush { return (repo, repo.defaultBranch) }
        if let b = repo.workBranch { return (repo, b) }
        let base = "/repos/\(repo.owner)/\(repo.name)"
        let refObj: Any?
        do {
            refObj = try await GitHub.request("\(base)/git/ref/heads/\(GitHub.path(repo.defaultBranch))")
        } catch let e as GitHub.Failure where e.status == 409 || e.status == 404 {
            // Leeres Repo: es gibt noch keinen Branch – der erste Commit geht direkt auf den Standard-Branch.
            return (repo, repo.defaultBranch)
        }
        guard let ref = refObj as? [String: Any], let sha = (ref["object"] as? [String: Any])?["sha"] as? String else {
            throw GitHub.Failure(status: 0, message: "Standard-Branch \(repo.defaultBranch) nicht gefunden.")
        }
        let f = DateFormatter()
        f.dateFormat = "yyyyMMdd-HHmmss"
        let name = "mythos/" + f.string(from: Date())
        _ = try await GitHub.request("\(base)/git/refs", method: "POST", json: ["ref": "refs/heads/\(name)", "sha": sha])
        var updated = repo
        updated.workBranch = name
        await update(updated)
        return (updated, name)
    }

    private static func changes(repo: RepoBinding) async throws -> String {
        guard !repo.directPush, let head = repo.workBranch else {
            return repo.directPush ? "Direkt-Modus: Änderungen stehen in den Commits auf \(repo.defaultBranch)." : "Noch keine Änderungen in dieser Sitzung."
        }
        guard let cmp = try await GitHub.request("/repos/\(repo.owner)/\(repo.name)/compare/\(GitHub.path(repo.defaultBranch))...\(GitHub.path(head))") as? [String: Any] else {
            return "Fehler: Vergleich nicht möglich."
        }
        let files = (cmp["files"] as? [[String: Any]]) ?? []
        let list = files.map { f in "- \(f["filename"] as? String ?? "?") (\(f["status"] as? String ?? "")) +\(f["additions"] as? Int ?? 0) −\(f["deletions"] as? Int ?? 0)" }
        return "\(cmp["total_commits"] as? Int ?? 0) Commits auf \(head), \(files.count) Dateien:\n" + list.joined(separator: "\n")
    }
}

// MARK: - Bildschirm „Code“

/// Startseite wie bei Claude Code: Aufgabe eintippen, wählen wo gearbeitet wird (PC oder Repo), darüber alle Sitzungen.
struct CodeView: View {
    @EnvironmentObject private var hub: ChatHub
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @EnvironmentObject private var remote: RemoteStore
    @EnvironmentObject private var connectors: ConnectorStore
    @AppStorage("mythos.codePlace") private var place = "pc"
    @AppStorage("mythos.codeRepo") private var savedRepo = ""
    @State private var prompt = ""
    @State private var pickRepo = false
    @State private var hasToken = GitHub.token != nil
    @State private var filter = Filter.all
    @State private var notice: String?
    @FocusState private var focused: Bool

    enum Filter: String, CaseIterable { case all = "Alle", pc = "PC", repo = "GitHub" }

    private var onPC: Bool { place != "repo" }
    private var repo: RepoBinding? { try? JSONDecoder().decode(RepoBinding.self, from: Data(savedRepo.utf8)) }

    /// Eine Zeile der Liste: Chat am PC oder Sitzung in einem Repo.
    private struct Session: Identifiable {
        let id: String, title: String, detail: String, date: Date, onPC: Bool, working: Bool
        let open: () -> Void
    }

    private var sessions: [Session] {
        var out: [Session] = []
        if filter != .repo {
            for p in remote.projects {
                for c in p.chats {
                    out.append(Session(id: "pc-" + p.path + c.id, title: c.title, detail: p.name, date: c.updated, onPC: true, working: false) {
                        remote.target = .init(project: p.path, chat: c.id, label: p.name + " · " + c.title)
                        nav.show(.remote)
                    })
                }
            }
        }
        if filter != .pc {
            for s in chat.repoSessions {
                out.append(Session(id: s.id, title: s.conversation.displayTitle, detail: s.binding.fullName, date: s.conversation.updatedDate ?? .distantPast,
                                   onPC: false, working: hub.isWorking(s.id)) {
                    nav.show(.chat)
                    Task { await chat.open(s.id) }
                })
            }
        }
        return Array(out.sorted { $0.date > $1.date }.prefix(30))
    }

    private var runningTask: RemoteTask? { remote.tasks.last { $0.status == .running || $0.status == .pending } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 12) {
                        MythosMark(active: false).frame(width: 34, height: 34)
                        Text("Was soll Mythos bauen?").font(Theme.hero(31)).tracking(-0.4)
                    }
                    .padding(.top, 12)

                    HStack(spacing: 10) {
                        placeCard("Mein PC", "desktopcomputer", pcStatus, dot: remote.paired ? (remote.online ? .green : .orange) : nil, selected: onPC) { place = "pc" }
                        placeCard("GitHub", "arrow.triangle.branch", hasToken ? (repo?.name ?? "Repo auswählen") : "Verbinden", dot: nil, selected: !onPC) {
                            place = "repo"
                            if repo == nil || !hasToken { pickRepo = true }
                        }
                    }

                    if let t = runningTask, filter != .repo { runningCard(t) }

                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("Sitzungen").font(.headline)
                            Spacer()
                            Picker("Zeigen", selection: $filter) {
                                ForEach(Filter.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                            }
                            .pickerStyle(.segmented)
                            .frame(width: 190)
                        }
                        let list = sessions
                        if list.isEmpty {
                            Text(emptyHint).font(.subheadline).foregroundStyle(.secondary).padding(.vertical, 8)
                        } else {
                            VStack(spacing: 0) {
                                ForEach(list) { s in
                                    Button(action: s.open) { row(s) }.buttonStyle(.plain)
                                    if s.id != list.last?.id { Divider().padding(.leading, 58) }
                                }
                            }
                            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Theme.background.ignoresSafeArea())
            .ownBottomEdge()
            .topFade()
            .navigationTitle("Code")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button { nav.toggleDrawer() } label: { Image(systemName: "line.3.horizontal") }
                        .accessibilityLabel("Seitenleiste")
                }
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button { nav.show(.remote) } label: { Image(systemName: "desktopcomputer") }
                        .accessibilityLabel("PC fernsteuern")
                }
            }
            .refreshable { await reload() }
            .alert("Hinweis", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } })) {
                Button("OK", role: .cancel) {}
            } message: { Text(notice ?? "") }
            .bottomBar {
                VStack(alignment: .leading, spacing: 0) {
                    workplace.padding(.horizontal, 16)
                    RemoteComposer(text: $prompt, focused: $focused, placeholder: onPC ? "Aufgabe für deinen PC" : "Aufgabe im Repo", onSend: start)
                }
            }
            .sheet(isPresented: $pickRepo, onDismiss: { hasToken = GitHub.token != nil }) {
                RepoPickerView(current: repo) { binding in
                    savedRepo = (try? JSONEncoder().encode(binding)).flatMap { String(data: $0, encoding: .utf8) } ?? ""
                    place = "repo"
                    pickRepo = false
                    focused = true
                }
            }
        }
        .task {
            GitHub.adopt(from: connectors)
            hasToken = GitHub.token != nil
            await reload()
        }
    }

    private var pcStatus: String {
        guard remote.paired else { return "Noch nicht verbunden" }
        return remote.online ? "\(remote.devices.first ?? "PC") ist online" : "Gerade offline"
    }

    private var emptyHint: String {
        switch filter {
        case .repo: return "Noch keine Sitzung in einem Repo. Wähl oben GitHub und schreib unten, was Mythos tun soll."
        default: return "Öffne Mythos Code am PC und melde dich mit demselben Konto an. Dann stehen deine Projekte und Chats hier."
        }
    }

    private func reload() async {
        await remote.linkAccount()
        await remote.loadProjects()
    }

    private func start() {
        let text = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        if onPC {
            guard remote.paired else { nav.show(.remote); return }
            remote.send(text)
            prompt = ""
            focused = false
            nav.show(.remote)
        } else {
            guard hasToken, let repo else { pickRepo = true; return }
            prompt = ""
            focused = false
            chat.startRepoSession(repo).send(text)
            nav.show(.chat)
        }
    }

    /// Über dem Eingabefeld: in welchem Projekt oder Repo gearbeitet wird.
    @ViewBuilder private var workplace: some View {
        if onPC {
            Menu {
                Button { remote.target = nil } label: { Label("Offener Chat am PC", systemImage: remote.target == nil ? "checkmark" : "macwindow") }
                ForEach(remote.projects) { p in
                    Button { remote.target = .init(project: p.path, chat: nil, label: p.name + " · neuer Chat") } label: {
                        Label("Neuer Chat in " + p.name, systemImage: remote.target?.project == p.path ? "checkmark" : "folder")
                    }
                }
            } label: { chip("folder", remote.target?.label ?? "Offener Chat am PC") }
        } else {
            HStack(spacing: 8) {
                Button { pickRepo = true } label: { chip("arrow.triangle.branch", repo?.fullName ?? "Repo auswählen") }
                if let repo { Text(repo.directPush ? "direkt auf " + repo.defaultBranch : "eigener Branch").font(.caption).foregroundStyle(.secondary) }
            }
        }
    }

    private func chip(_ symbol: String, _ text: String) -> some View {
        HStack(spacing: 6) {
            Image(systemName: symbol).foregroundStyle(Theme.accent)
            Text(text).lineLimit(1)
            Image(systemName: "chevron.up.chevron.down").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
        }
        .font(.footnote.weight(.medium))
        .foregroundStyle(.primary)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .glass(Capsule(), interactive: true)
    }

    private func placeCard(_ title: String, _ symbol: String, _ detail: String, dot: Color?, selected: Bool, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.select()
            withAnimation(.snappy) { action() }
        } label: {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Image(systemName: symbol).font(.title3).foregroundStyle(selected ? Theme.accent : .secondary)
                    Spacer()
                    if selected { Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.accent) }
                }
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.body.weight(.semibold))
                    HStack(spacing: 5) {
                        if let dot { Circle().fill(dot).frame(width: 7, height: 7) }
                        Text(detail).lineLimit(1)
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(selected ? Theme.accent : Theme.border, lineWidth: selected ? 1.5 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func runningCard(_ t: RemoteTask) -> some View {
        Button { nav.show(.remote) } label: {
            HStack(spacing: 12) {
                MythosMark(active: true).frame(width: 24, height: 24)
                VStack(alignment: .leading, spacing: 2) {
                    Text(t.prompt).font(.subheadline.weight(.semibold)).lineLimit(1)
                    Text(t.now ?? (t.status == .running ? "Mythos arbeitet am PC …" : "Wartet auf den PC …")).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(.tertiary)
            }
            .padding(14)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func row(_ s: Session) -> some View {
        HStack(spacing: 12) {
            Group {
                if s.working { MythosMark(active: true).frame(width: 18, height: 18) } else { Image(systemName: s.onPC ? "desktopcomputer" : "arrow.triangle.branch") }
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(.secondary)
            .frame(width: 32, height: 32)
            .background(Theme.bubble, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(s.title).font(.body).lineLimit(1)
                Text(s.detail).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer(minLength: 8)
            if s.date != .distantPast { Text(ISODate.relative(s.date)).font(.caption).foregroundStyle(.secondary) }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 11)
        .contentShape(Rectangle())
    }
}

/// GitHub verbinden und das Repo wählen, in dem Mythos arbeitet.
struct RepoPickerView: View {
    let current: RepoBinding?
    let choose: (RepoBinding) -> Void
    @Environment(\.dismiss) private var dismiss
    @AppStorage("mythos.codeDirect") private var direct = false
    @State private var repos: [GitHubRepo] = []
    @State private var loading = false
    @State private var error: String?
    @State private var query = ""
    @State private var tokenInput = ""
    @State private var hasToken = GitHub.token != nil
    @StateObject private var login = GitHubLogin()
    @ObservedObject private var backend = Backend.shared
    @State private var byToken = false

    private var filtered: [GitHubRepo] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return q.isEmpty ? repos : repos.filter { $0.full_name.lowercased().contains(q) || ($0.description ?? "").lowercased().contains(q) }
    }

    var body: some View {
        NavigationStack {
            MatteList {
                if hasToken {
                    Section {
                        Toggle("Direkt auf den Haupt-Branch", isOn: $direct)
                    } footer: {
                        Text(direct ? "Mythos ändert den Haupt-Branch sofort. Nur für eigene, unkritische Repos."
                                    : "Mythos arbeitet auf einem eigenen Branch mythos/…. Der Haupt-Branch bleibt unverändert, bis du den Pull Request annimmst.")
                    }
                    Section("Repos") {
                        if loading && repos.isEmpty { HStack { ProgressView(); Text("Lädt deine Repos …").foregroundStyle(.secondary) } }
                        ForEach(filtered) { r in
                            Button {
                                Haptics.select()
                                choose(RepoBinding(owner: r.owner.login, name: r.name, defaultBranch: r.default_branch, directPush: direct))
                            } label: { repoRow(r) }
                                .buttonStyle(.plain)
                        }
                        if let error { Text(error).font(.footnote).foregroundStyle(.red) }
                    }
                    Section {
                        Button(role: .destructive) { GitHub.setToken(nil); hasToken = false; repos = [] } label: { Label("GitHub trennen", systemImage: "xmark.circle") }
                    }
                } else if let client = backend.githubClient, !byToken {
                    Section {
                        if let code = login.code {
                            VStack(spacing: 6) {
                                Text(code).font(.system(.largeTitle, design: .monospaced).weight(.semibold)).textSelection(.enabled)
                                Text("Der Code ist schon kopiert. Setz ihn bei GitHub ein und tippe auf Erlauben.")
                                    .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                            }
                            .frame(maxWidth: .infinity).padding(.vertical, 8)
                            Button { login.openPage() } label: { Label("GitHub noch einmal öffnen", systemImage: "safari") }
                            HStack { ProgressView(); Text("Wartet auf deine Bestätigung …").foregroundStyle(.secondary) }
                        } else {
                            Button {
                                login.start(client: client) { hasToken = true; Task { await loadRepos() } }
                            } label: {
                                HStack {
                                    Label("Mit GitHub anmelden", systemImage: "person.crop.circle.badge.checkmark")
                                    if login.busy { Spacer(); ProgressView() }
                                }
                            }
                            .disabled(login.busy)
                        }
                        if let error = login.error { Text(error).font(.footnote).foregroundStyle(.red) }
                    } footer: {
                        Text("Mythos darf danach in deinen Repos lesen und schreiben, wenn du es darum bittest. Der Zugang bleibt nur auf diesem iPhone.")
                    }
                    Section { Button("Lieber mit einem Token verbinden") { login.stop(); byToken = true }.font(.footnote) }
                } else {
                    Section {
                        Link(destination: URL(string: "https://github.com/settings/tokens/new?scopes=repo,workflow&description=Mythos%20AI")!) {
                            Label("Token bei GitHub erstellen", systemImage: "arrow.up.right.square")
                        }
                        SecureField("GitHub-Token einfügen", text: $tokenInput)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button {
                            GitHub.setToken(tokenInput)
                            tokenInput = ""
                            hasToken = true
                            Task { await loadRepos() }
                        } label: { Label("Verbinden", systemImage: "link") }
                            .disabled(tokenInput.trimmingCharacters(in: .whitespaces).count < 20)
                    } footer: {
                        Text("Mit einem Token (Berechtigung „repo“) arbeitet Mythos direkt in deinen Repos: Dateien lesen und schreiben, Commits, Pull Requests, GitHub Actions. Der Token bleibt nur auf diesem iPhone.")
                    }
                }
            }
            .matteList()
            .modifier(RepoSearch(active: hasToken, text: $query))
            .navigationTitle(hasToken ? "Repo auswählen" : "GitHub verbinden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } } }
            .refreshable { await loadRepos() }
        }
        .task { if hasToken { await loadRepos() } else { await backend.loadLoginConfig() } }
        .onDisappear { login.stop() }
    }

    private func repoRow(_ r: GitHubRepo) -> some View {
        HStack(spacing: 12) {
            Image(systemName: r.isPrivate ? "lock.fill" : "book.closed")
                .foregroundStyle(.secondary)
                .frame(width: 26)
            VStack(alignment: .leading, spacing: 2) {
                Text(r.full_name).font(.body.weight(.medium)).lineLimit(1)
                if let d = r.description, !d.isEmpty { Text(d).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
            }
            Spacer()
            if current?.fullName == r.full_name { Image(systemName: "checkmark").foregroundStyle(Theme.accent) }
        }
        .contentShape(Rectangle())
    }

    private func loadRepos() async {
        guard hasToken else { return }
        loading = true
        defer { loading = false }
        do {
            repos = try await GitHub.repos()
            error = repos.isEmpty ? "Keine Repos gefunden – hat der Token die Berechtigung „repo“?" : nil
        } catch let e as GitHub.Failure {
            error = e.message
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Dateien des Repos ansehen

struct RepoFilesView: View {
    let repo: RepoBinding
    var path = ""
    @Environment(\.dismiss) private var dismiss
    @State private var items: [[String: Any]] = []
    @State private var loading = true
    @State private var error: String?

    var body: some View {
        MatteList {
            if loading { HStack { ProgressView(); Text("Lädt …").foregroundStyle(.secondary) } }
            if let error { Text(error).foregroundStyle(.red).font(.footnote) }
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                let name = item["name"] as? String ?? "?"
                let p = item["path"] as? String ?? name
                if (item["type"] as? String) == "dir" {
                    NavigationLink { RepoFilesView(repo: repo, path: p) } label: { Label(name, systemImage: "folder.fill") }
                } else {
                    NavigationLink { RepoFileView(repo: repo, path: p) } label: {
                        HStack {
                            Label(name, systemImage: "doc.text")
                            Spacer()
                            if let size = item["size"] as? Int {
                                Text(ByteCountFormatter.string(fromByteCount: Int64(size), countStyle: .file)).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
        }
        .matteList()
        .navigationTitle(path.isEmpty ? repo.name : (path as NSString).lastPathComponent)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if path.isEmpty {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text(repo.name).font(.headline)
                        Text(repo.readBranch).font(.caption2).foregroundStyle(.secondary)
                    }
                }
            }
        }
        .task {
            do {
                let list = try await GitHub.request("/repos/\(repo.owner)/\(repo.name)/contents/\(GitHub.path(path))?ref=\(GitHub.path(repo.readBranch))") as? [[String: Any]] ?? []
                items = list.sorted {
                    let a = ($0["type"] as? String) == "dir", b = ($1["type"] as? String) == "dir"
                    return a != b ? a : (($0["name"] as? String ?? "").lowercased() < ($1["name"] as? String ?? "").lowercased())
                }
            } catch let e as GitHub.Failure { error = e.message } catch { self.error = error.localizedDescription }
            loading = false
        }
    }
}

struct RepoFileView: View {
    let repo: RepoBinding
    let path: String
    @State private var text: String?
    @State private var error: String?

    private var ext: String { (path as NSString).pathExtension.lowercased() }

    var body: some View {
        ScrollView {
            if let text {
                CodeBlockView(language: ext, code: text).padding(12)
            } else if let error {
                Text(error).foregroundStyle(.red).padding()
            } else {
                ProgressView().padding(40)
            }
        }
        .background(Theme.background)
        .navigationTitle((path as NSString).lastPathComponent)
        .navigationBarTitleDisplayMode(.inline)
        .task {
            do {
                // Zuerst die Kopie auf dem iPhone: dort stehen auch Änderungen, die noch nicht hochgeladen sind.
                if let local = try? await RepoWorkspace.shared.text(repo, path: path) { text = local; return }
                text = try await RepoTools.rawFile(base: "/repos/\(repo.owner)/\(repo.name)", branch: repo.readBranch, path: path) ?? ""
            } catch let e as GitHub.Failure { error = e.message } catch { self.error = error.localizedDescription }
        }
    }
}

/// Suchfeld nur zeigen, wenn GitHub verbunden ist.
private struct RepoSearch: ViewModifier {
    let active: Bool
    @Binding var text: String
    func body(content: Content) -> some View {
        if active { content.searchable(text: $text, prompt: "Repo suchen") } else { content }
    }
}
