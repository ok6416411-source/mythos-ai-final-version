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

// MARK: - Werkzeuge für die KI

enum RepoTools {
    static let prefix = "repo__"

    static let toolLines: [String] = [
        "- repo__baum: Alle Dateien und Ordner des Repos (oder eines Unterordners).\n  Parameter: pfad (string): Unterordner, leer = ganzes Repo",
        "- repo__lesen: Eine Datei lesen, mit Zeilennummern.\n  Parameter: pfad* (string); von (integer): erste Zeile; bis (integer): letzte Zeile",
        "- repo__suchen: Text im Code suchen (Standard-Branch).\n  Parameter: text* (string)",
        "- repo__schreiben: Datei anlegen oder komplett ersetzen und committen.\n  Parameter: pfad* (string); inhalt* (string): VOLLSTÄNDIGER neuer Inhalt; nachricht (string): Commit-Nachricht",
        "- repo__ersetzen: Eine Stelle in einer Datei ersetzen und committen (für große Dateien).\n  Parameter: pfad* (string); alt* (string): exakter bisheriger Text, kommt genau einmal vor; neu* (string); nachricht (string)",
        "- repo__loeschen: Datei löschen und committen.\n  Parameter: pfad* (string); nachricht (string)",
        "- repo__aenderungen: Alle bisherigen Änderungen dieser Sitzung (Dateien, +/- Zeilen).\n  Parameter: keine",
        "- repo__ci: Letzte GitHub-Actions-Läufe des Arbeits-Branches mit Ergebnis.\n  Parameter: keine",
        "- repo__pull_request: Pull Request vom Arbeits-Branch in den Standard-Branch öffnen.\n  Parameter: titel* (string); beschreibung (string)",
    ]

    static func prompt(_ repo: RepoBinding) -> String {
        let target = repo.directPush
            ? "Änderungen werden direkt auf \(repo.defaultBranch) committet."
            : "Änderungen landen als Commits auf dem eigenen Branch \(repo.workBranch ?? "mythos/… (wird beim ersten Schreiben angelegt)"); \(repo.defaultBranch) bleibt unberührt, bis ein Pull Request gemergt wird."
        return """
        ## Code-Sitzung im GitHub-Repo \(repo.fullName)
        Du arbeitest wie ein Software-Agent direkt in diesem Repo (Standard-Branch \(repo.defaultBranch)). \(target)
        Vorgehen:
        - Verschaff dir zuerst einen Überblick (repo__baum, dann README und die relevanten Dateien mit repo__lesen). Rate keine Dateiinhalte.
        - Arbeite selbstständig in mehreren Schritten, bis die Aufgabe erledigt ist: lesen → ändern → geänderte Stellen noch einmal lesen und prüfen.
        - Kleine Änderungen in großen Dateien mit repo__ersetzen, neue oder kurze Dateien mit repo__schreiben (immer vollständiger Inhalt, nie „…“ oder Platzhalter).
        - Aussagekräftige Commit-Nachrichten. Prüfe danach mit repo__ci, ob vorhandene Tests/Builds durchlaufen, wenn das Repo GitHub Actions hat.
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
                return try await tree(base: base, branch: repo.readBranch, under: str("pfad") ?? str("path") ?? "")
            case "lesen", "read":
                guard let p = str("pfad") ?? str("path") else { return "Fehler: pfad fehlt." }
                return try await read(base: base, branch: repo.readBranch, path: p, from: int("von"), to: int("bis"))
            case "suchen", "search":
                guard let q = str("text") ?? str("query") else { return "Fehler: text fehlt." }
                return try await search(repo: repo, text: q)
            case "schreiben", "write":
                guard let p = str("pfad") ?? str("path"), let content = str("inhalt") ?? str("content") else { return "Fehler: pfad und inhalt sind Pflicht." }
                let (r, branch) = try await ensureBranch(repo, update: update)
                return try await write(base: base, branch: branch, path: p, content: content,
                                       message: str("nachricht") ?? "Mythos: \(p) aktualisiert", repo: r)
            case "ersetzen", "replace", "edit":
                guard let p = str("pfad") ?? str("path"), let old = str("alt") ?? str("old"), let new = str("neu") ?? str("new") else {
                    return "Fehler: pfad, alt und neu sind Pflicht."
                }
                let (r, branch) = try await ensureBranch(repo, update: update)
                guard let current = try await rawFile(base: base, branch: branch, path: p) else { return "Fehler: \(p) gibt es nicht." }
                let count = current.components(separatedBy: old).count - 1
                if count == 0 { return "Fehler: Der Text aus „alt“ kommt in \(p) nicht vor. Lies die Datei mit repo__lesen und übernimm die Stelle exakt." }
                if count > 1 { return "Fehler: Der Text aus „alt“ kommt \(count)-mal vor. Nimm mehr Kontext dazu, damit er eindeutig ist." }
                return try await write(base: base, branch: branch, path: p, content: current.replacingOccurrences(of: old, with: new),
                                       message: str("nachricht") ?? "Mythos: \(p) geändert", repo: r)
            case "loeschen", "löschen", "delete":
                guard let p = str("pfad") ?? str("path") else { return "Fehler: pfad fehlt." }
                let (_, branch) = try await ensureBranch(repo, update: update)
                guard let meta = try await GitHub.request("\(base)/contents/\(GitHub.path(p))?ref=\(branch)") as? [String: Any],
                      let sha = meta["sha"] as? String else { return "Fehler: \(p) gibt es nicht." }
                _ = try await GitHub.request("\(base)/contents/\(GitHub.path(p))", method: "DELETE",
                                             json: ["message": str("nachricht") ?? "Mythos: \(p) gelöscht", "sha": sha, "branch": branch])
                return "Gelöscht: \(p) (Branch \(branch))"
            case "aenderungen", "änderungen", "changes", "diff":
                return try await changes(repo: repo)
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
        } catch {
            return "Fehler: " + error.localizedDescription
        }
    }

    // MARK: Einzelne Schritte

    private static func tree(base: String, branch: String, under: String) async throws -> String {
        let obj: [String: Any]
        do {
            guard let o = try await GitHub.request("\(base)/git/trees/\(GitHub.path(branch))?recursive=1") as? [String: Any] else {
                return try await listing(base: base, branch: branch, under: under)
            }
            obj = o
        } catch let e as GitHub.Failure where e.status == 409 {
            return "Das Repo ist noch leer (noch kein Commit). Lege mit repo__schreiben die ersten Dateien an – sie landen direkt auf dem Standard-Branch."
        } catch let e as GitHub.Failure where e.status == 404 || e.status == 422 {
            // Branch-Name passt nicht (z. B. gelöschter Arbeits-Branch) → Ordnerinhalt über die Contents-API.
            if let list = try? await listing(base: base, branch: nil, under: under) { return list }
            throw e
        }
        guard let items = obj["tree"] as? [[String: Any]] else { return try await listing(base: base, branch: branch, under: under) }
        let prefix = under.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        let skip = ["node_modules/", ".git/", "dist/", "build/", ".next/", "vendor/", "Pods/"]
        let lines = items.compactMap { i -> String? in
            guard let p = i["path"] as? String else { return nil }
            if !prefix.isEmpty, !(p == prefix || p.hasPrefix(prefix + "/")) { return nil }
            if skip.contains(where: { p.hasPrefix($0) || p.contains("/" + $0) }) { return nil }
            if (i["type"] as? String) == "tree" { return p + "/" }
            let size = (i["size"] as? Int).map { $0 > 1024 ? " (\($0 / 1024) KB)" : "" } ?? ""
            return p + size
        }
        let shown = lines.prefix(700)
        var out = "Branch \(branch) – \(lines.count) Einträge\(prefix.isEmpty ? "" : " unter \(prefix)/"):\n" + shown.joined(separator: "\n")
        if lines.count > shown.count || (obj["truncated"] as? Bool) == true {
            out += "\n… (gekürzt – gib einen Unterordner als pfad an)"
        }
        return out
    }

    /// Ersatz, wenn der rekursive Baum nicht geht: eine Ordnerebene über die Contents-API.
    private static func listing(base: String, branch: String?, under: String) async throws -> String {
        let dir = under.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        let ref = branch.map { "?ref=" + GitHub.path($0) } ?? ""
        guard let items = try await GitHub.request("\(base)/contents/\(GitHub.path(dir))\(ref)") as? [[String: Any]] else {
            return "Fehler: \(dir.isEmpty ? "Das Repo" : dir) ist kein Ordner oder nicht lesbar."
        }
        let lines = items.compactMap { i -> String? in
            guard let p = i["path"] as? String else { return nil }
            return (i["type"] as? String) == "dir" ? p + "/" : p
        }
        return "\(dir.isEmpty ? "Hauptordner" : dir + "/") – \(lines.count) Einträge (eine Ebene; Unterordner mit pfad öffnen):\n" + lines.joined(separator: "\n")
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

    private static func read(base: String, branch: String, path: String, from: Int?, to: Int?) async throws -> String {
        guard let text = try await rawFile(base: base, branch: branch, path: path) else {
            return "Fehler: \(path) gibt es auf \(branch) nicht (oder es ist ein Ordner – nimm repo__baum)."
        }
        let lines = text.components(separatedBy: "\n")
        let start = max(1, from ?? 1)
        let end = min(lines.count, to ?? lines.count)
        guard start <= end else { return "\(path): \(lines.count) Zeilen – Bereich \(start)–\(end) ist leer." }
        var out = "\(path) (\(lines.count) Zeilen, Branch \(branch)):\n"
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

    private static func search(repo: RepoBinding, text: String) async throws -> String {
        let q = "\(text) repo:\(repo.fullName)".addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? text
        guard let obj = try await GitHub.request("/search/code?q=\(q)&per_page=20", accept: "application/vnd.github.text-match+json") as? [String: Any],
              let items = obj["items"] as? [[String: Any]] else { return "Keine Treffer." }
        if items.isEmpty { return "Keine Treffer für „\(text)“ (die Suche kennt nur den Standard-Branch \(repo.defaultBranch))." }
        return items.map { i in
            let path = i["path"] as? String ?? "?"
            let frags = (i["text_matches"] as? [[String: Any]] ?? []).compactMap { $0["fragment"] as? String }
                .prefix(2).map { "    " + $0.replacingOccurrences(of: "\n", with: " ⏎ ").prefix(160) }
            return ([path] + frags).joined(separator: "\n")
        }.joined(separator: "\n")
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

    private static func write(base: String, branch: String, path: String, content: String, message: String, repo: RepoBinding) async throws -> String {
        var body: [String: Any] = ["message": message, "content": Data(content.utf8).base64EncodedString(), "branch": branch]
        do {
            if let meta = try await GitHub.request("\(base)/contents/\(GitHub.path(path))?ref=\(GitHub.path(branch))") as? [String: Any],
               let sha = meta["sha"] as? String { body["sha"] = sha }
        } catch let e as GitHub.Failure where e.status == 404 || e.status == 409 {}
        let isNew = body["sha"] == nil
        var res: [String: Any]?
        do {
            res = try await GitHub.request("\(base)/contents/\(GitHub.path(path))", method: "PUT", json: body) as? [String: Any]
        } catch let e as GitHub.Failure where isNew && branch == repo.defaultBranch && [404, 409, 422].contains(e.status) {
            // Leeres Repo: erster Commit ohne Branch-Angabe legt den Standard-Branch an.
            body["branch"] = nil
            res = try await GitHub.request("\(base)/contents/\(GitHub.path(path))", method: "PUT", json: body) as? [String: Any]
        }
        let commit = (res?["commit"] as? [String: Any])
        let sha = ((commit?["sha"] as? String) ?? "").prefix(7)
        let lines = content.components(separatedBy: "\n").count
        return "\(isNew ? "Neu angelegt" : "Geschrieben"): \(path) (\(lines) Zeilen) · Commit \(sha) auf \(branch)"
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

struct CodeView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @EnvironmentObject private var remote: RemoteStore
    @EnvironmentObject private var connectors: ConnectorStore
    @State private var repos: [GitHubRepo] = []
    @State private var loading = false
    @State private var error: String?
    @State private var query = ""
    @State private var tokenInput = ""
    @State private var hasToken = GitHub.token != nil
    @State private var login: String?
    @State private var picked: GitHubRepo?

    private var filtered: [GitHubRepo] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return q.isEmpty ? repos : repos.filter { $0.full_name.lowercased().contains(q) || ($0.description ?? "").lowercased().contains(q) }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button { nav.show(.remote) } label: {
                        HStack(spacing: 14) {
                            Image(systemName: "desktopcomputer")
                                .font(.title3)
                                .foregroundStyle(Theme.accent)
                                .frame(width: 44, height: 44)
                                .background(Theme.accent.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            VStack(alignment: .leading, spacing: 3) {
                                Text("Mein PC").font(.body.weight(.semibold))
                                Text(remote.paired ? (remote.online ? "Mythos Code ist online – Terminal, Dateien, Fernsteuerung" : "Mythos Code ist gerade offline")
                                                   : "Mythos Code am PC öffnen und mit demselben Konto anmelden")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            if remote.paired {
                                Circle().fill(remote.online ? Color.green : Color.secondary.opacity(0.4)).frame(width: 9, height: 9)
                            }
                            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(.tertiary)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                } header: {
                    Text("Auf deinem Rechner")
                } footer: {
                    Text("Nur hier kann Mythos Programme starten, testen und deinen PC fernsteuern.")
                }

                if hasToken {
                    if !chat.repoSessions.isEmpty {
                        Section("Letzte Code-Sitzungen") {
                            ForEach(Array(chat.repoSessions.prefix(6))) { session in
                                Button {
                                    nav.show(.chat)
                                    Task { await chat.open(session.id) }
                                } label: {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(session.conversation.displayTitle).lineLimit(1)
                                        Label(session.binding.fullName + (session.binding.workBranch.map { " · \($0)" } ?? ""), systemImage: "arrow.triangle.branch")
                                            .font(.caption).foregroundStyle(.secondary).lineLimit(1)
                                    }
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                    Section {
                        if loading && repos.isEmpty {
                            HStack { ProgressView(); Text("Lädt deine Repos …").foregroundStyle(.secondary) }
                        }
                        ForEach(filtered) { r in
                            Button { picked = r } label: { repoRow(r) }.buttonStyle(.plain)
                        }
                        if let error { Text(error).font(.footnote).foregroundStyle(.red) }
                    } header: {
                        HStack {
                            Text("GitHub-Repos" + (login.map { " · \($0)" } ?? ""))
                            Spacer()
                            Menu {
                                Button { Task { await loadRepos() } } label: { Label("Neu laden", systemImage: "arrow.clockwise") }
                                Button(role: .destructive) {
                                    GitHub.setToken(nil); hasToken = false; repos = []; login = nil
                                } label: { Label("GitHub trennen", systemImage: "xmark.circle") }
                            } label: { Image(systemName: "ellipsis.circle") }
                        }
                    } footer: {
                        Text("Mythos liest, sucht und ändert Dateien direkt im Repo. Änderungen kommen auf einen eigenen Branch – du entscheidest per Pull Request.")
                    }
                } else {
                    Section {
                        SecureField("GitHub-Token einfügen", text: $tokenInput)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Link(destination: URL(string: "https://github.com/settings/tokens/new?scopes=repo,workflow&description=Mythos%20AI")!) {
                            Label("Token bei GitHub erstellen", systemImage: "arrow.up.right.square")
                        }
                        Button {
                            GitHub.setToken(tokenInput)
                            tokenInput = ""
                            hasToken = true
                            Task { await loadRepos() }
                        } label: { Label("Verbinden", systemImage: "link") }
                            .disabled(tokenInput.trimmingCharacters(in: .whitespaces).count < 20)
                    } header: {
                        Text("GitHub-Repo")
                    } footer: {
                        Text("Mit einem Token (Berechtigung „repo“) arbeitet Mythos direkt in deinen Repos: Dateien lesen und schreiben, Commits, Pull Requests, GitHub Actions. Der Token bleibt nur auf diesem iPhone.")
                    }
                }
            }
            .modifier(RepoSearch(active: hasToken, text: $query))
            .scrollContentBackground(.hidden)
            .background(Theme.background.ignoresSafeArea())
            .navigationTitle("Code")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button { nav.toggleDrawer() } label: { Image(systemName: "line.3.horizontal") }
                        .accessibilityLabel("Seitenleiste")
                }
            }
            .refreshable { await loadRepos() }
            .sheet(item: $picked) { r in
                RepoStartSheet(repo: r) { binding in
                    picked = nil
                    chat.startRepoSession(binding)
                    nav.show(.chat)
                }
                .presentationDetents([.medium])
            }
        }
        .task {
            GitHub.adopt(from: connectors)
            hasToken = GitHub.token != nil
            if hasToken && repos.isEmpty { await loadRepos() }
        }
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
            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(.tertiary)
        }
        .contentShape(Rectangle())
    }

    private func loadRepos() async {
        loading = true
        defer { loading = false }
        do {
            repos = try await GitHub.repos()
            error = repos.isEmpty ? "Keine Repos gefunden – hat der Token die Berechtigung „repo“?" : nil
            if login == nil { login = await GitHub.login() }
        } catch let e as GitHub.Failure {
            error = e.message
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// Repo gewählt: Wie soll Mythos ändern dürfen?
struct RepoStartSheet: View {
    let repo: GitHubRepo
    let start: (RepoBinding) -> Void
    @State private var direct = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Label(repo.full_name, systemImage: repo.isPrivate ? "lock.fill" : "book.closed").font(.headline)
                    if let d = repo.description, !d.isEmpty { Text(d).font(.subheadline).foregroundStyle(.secondary) }
                }
                Section {
                    Toggle("Direkt auf \(repo.default_branch) committen", isOn: $direct)
                } footer: {
                    Text(direct ? "Mythos schreibt sofort in \(repo.default_branch). Nur für eigene, unkritische Repos."
                                : "Mythos arbeitet auf einem eigenen Branch mythos/… – \(repo.default_branch) bleibt unverändert, bis du den Pull Request mergst.")
                }
                Section {
                    Button {
                        start(RepoBinding(owner: repo.owner.login, name: repo.name, defaultBranch: repo.default_branch, directPush: direct))
                    } label: {
                        Label("Sitzung starten", systemImage: "play.fill").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Code-Sitzung")
            .navigationBarTitleDisplayMode(.inline)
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
        List {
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
