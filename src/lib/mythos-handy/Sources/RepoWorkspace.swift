import Compression
import Foundation

/// Das Repo liegt als Kopie auf dem iPhone: einmal klonen, dort lesen, suchen und ändern, am Ende alles als EIN Commit hochladen.
/// Der Token bleibt im Schlüsselbund und geht nur an api.github.com (`GitHub.request`), nie in Dateien, Adressen oder an das Modell.
actor RepoWorkspace {
    static let shared = RepoWorkspace()

    struct State: Codable {
        /// Commit, von dem die Kopie stammt ("" = leeres Repo).
        var base = ""
        var branch = ""
        /// Geänderte Dateien seit dem letzten Hochladen: Pfad → true = gelöscht.
        var changed: [String: Bool] = [:]
        /// Ausführbare Dateien behalten beim Hochladen ihr Recht.
        var exec: Set<String> = []
        var checked = Date.distantPast
    }

    struct Failure: Error { let message: String }

    private let fm = FileManager.default
    private var states: [String: State] = [:]

    private func home(_ repo: RepoBinding) -> URL {
        let safe = repo.fullName.replacingOccurrences(of: "[^A-Za-z0-9._-]+", with: "__", options: .regularExpression)
        let root = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("repos", isDirectory: true)
        return root.appendingPathComponent(safe, isDirectory: true)
    }
    private func files(_ repo: RepoBinding) -> URL { home(repo).appendingPathComponent("dateien", isDirectory: true) }
    private func original(_ repo: RepoBinding) -> URL { home(repo).appendingPathComponent("original", isDirectory: true) }

    private func state(_ repo: RepoBinding) -> State? {
        if let s = states[repo.fullName] { return s }
        guard let d = try? Data(contentsOf: home(repo).appendingPathComponent("stand.json")), let s = try? JSONDecoder().decode(State.self, from: d) else { return nil }
        states[repo.fullName] = s
        return s
    }
    private func store(_ s: State, _ repo: RepoBinding) {
        states[repo.fullName] = s
        try? JSONEncoder().encode(s).write(to: home(repo).appendingPathComponent("stand.json"), options: .atomic)
    }

    /// Nur Pfade innerhalb des Repos.
    private func clean(_ path: String) throws -> String {
        let parts = path.replacingOccurrences(of: "\\", with: "/").split(separator: "/").map(String.init).filter { $0 != "." }
        guard !parts.isEmpty, !parts.contains(".."), parts[0] != ".git" else { throw Failure(message: "„\(path)“ ist kein Pfad im Repo.") }
        return parts.joined(separator: "/")
    }

    // MARK: Klonen

    private func latest(_ repo: RepoBinding, branch: String) async throws -> String? {
        do {
            let ref = try await GitHub.request("/repos/\(repo.owner)/\(repo.name)/git/ref/heads/\(GitHub.path(branch))") as? [String: Any]
            return (ref?["object"] as? [String: Any])?["sha"] as? String
        } catch let e as GitHub.Failure where e.status == 404 || e.status == 409 { return nil }
    }

    /// Kopie bereitstellen. Ohne eigene Änderungen wird sie alle paar Minuten mit GitHub abgeglichen.
    private func ready(_ repo: RepoBinding, fresh: Bool = false) async throws -> State {
        let old = state(repo)
        if let old, !fresh, !old.changed.isEmpty || (old.branch == repo.readBranch && Date().timeIntervalSince(old.checked) < 300) { return old }
        var sha = try await latest(repo, branch: repo.readBranch), branch = repo.readBranch
        if sha == nil, branch != repo.defaultBranch { branch = repo.defaultBranch; sha = try await latest(repo, branch: branch) }
        if var old, old.base == sha ?? "" { old.checked = Date(); old.branch = branch; store(old, repo); return old }
        if let old, !old.changed.isEmpty { return old }
        try? fm.removeItem(at: files(repo)); try? fm.removeItem(at: original(repo))
        try fm.createDirectory(at: files(repo), withIntermediateDirectories: true)
        var s = State(); s.base = sha ?? ""; s.branch = branch; s.checked = Date()
        if let sha { s.exec = try await download(repo, sha: sha) }
        store(s, repo)
        return s
    }

    private func download(_ repo: RepoBinding, sha: String) async throws -> Set<String> {
        guard let token = GitHub.token, let url = URL(string: "https://api.github.com/repos/\(repo.owner)/\(repo.name)/tarball/\(sha)") else { throw Failure(message: "Kein GitHub-Zugang.") }
        var req = URLRequest(url: url)
        req.timeoutInterval = 180
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("Mythos-iOS", forHTTPHeaderField: "User-Agent")
        let (file, response) = try await URLSession.shared.download(for: req)
        defer { try? fm.removeItem(at: file) }
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw Failure(message: "GitHub gibt das Repo nicht heraus (\((response as? HTTPURLResponse)?.statusCode ?? 0)). Darf der Token „Contents“ lesen?") }
        return try Tarball.unpack(file, into: files(repo))
    }

    // MARK: Lesen

    private func paths(_ repo: RepoBinding) -> [String] {
        let root = files(repo).resolvingSymlinksInPath().path + "/"
        guard let all = fm.enumerator(at: files(repo).resolvingSymlinksInPath(), includingPropertiesForKeys: [.isRegularFileKey]) else { return [] }
        var out: [String] = []
        for case let u as URL in all where (try? u.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true {
            if u.path.hasPrefix(root) { out.append(String(u.path.dropFirst(root.count))) }
        }
        return out.sorted()
    }

    func tree(_ repo: RepoBinding, under: String) async throws -> String {
        let s = try await ready(repo)
        let prefix = under.trimmingCharacters(in: CharacterSet(charactersIn: "/ ."))
        let skip = ["node_modules/", "dist/", "build/", ".next/", "vendor/", "Pods/"]
        let list = paths(repo).filter { p in (prefix.isEmpty || p == prefix || p.hasPrefix(prefix + "/")) && !skip.contains { p.hasPrefix($0) || p.contains("/" + $0) } }
        if list.isEmpty { return s.base.isEmpty ? "Das Repo ist noch leer. Lege mit repo__schreiben die ersten Dateien an." : "Unter „\(prefix)“ liegt nichts." }
        let shown = list.prefix(700).map { p -> String in
            let size = ((try? fm.attributesOfItem(atPath: files(repo).appendingPathComponent(p).path))?[.size] as? Int) ?? 0
            return p + (size > 1024 ? " (\(size / 1024) KB)" : "") + (s.changed[p] != nil ? " *" : "")
        }
        return "Branch \(s.branch) – \(list.count) Dateien\(prefix.isEmpty ? "" : " unter \(prefix)/")\(s.changed.isEmpty ? "" : " (* = von dir geändert)"):\n" + shown.joined(separator: "\n")
            + (list.count > shown.count ? "\n… (gekürzt – gib einen Unterordner als pfad an)" : "")
    }

    func text(_ repo: RepoBinding, path: String) async throws -> String? {
        _ = try await ready(repo)
        let url = files(repo).appendingPathComponent(try clean(path))
        guard let d = try? Data(contentsOf: url) else { return nil }
        return String(decoding: d, as: UTF8.self)
    }

    func search(_ repo: RepoBinding, text: String) async throws -> String {
        _ = try await ready(repo)
        var hits: [String] = [], files = 0
        for p in paths(repo) where !p.contains("node_modules/") && !p.hasSuffix(".lock") && !p.hasSuffix("package-lock.json") {
            let url = self.files(repo).appendingPathComponent(p)
            guard let size = (try? fm.attributesOfItem(atPath: url.path))?[.size] as? Int, size < 1_500_000,
                  let d = try? Data(contentsOf: url), !d.prefix(2000).contains(0) else { continue }
            let content = String(decoding: d, as: UTF8.self)
            guard content.range(of: text, options: .caseInsensitive) != nil else { continue }
            files += 1
            for (n, l) in content.components(separatedBy: "\n").enumerated() where l.range(of: text, options: .caseInsensitive) != nil {
                hits.append("\(p):\(n + 1): \(l.trimmingCharacters(in: .whitespaces).prefix(180))")
                if hits.count >= 80 { return hits.joined(separator: "\n") + "\n… (mehr Treffer, such genauer)" }
            }
        }
        return hits.isEmpty ? "Keine Treffer für „\(text)“." : "\(hits.count) Treffer in \(files) Dateien:\n" + hits.joined(separator: "\n")
    }

    // MARK: Ändern (nur auf dem Gerät)

    /// Vor der ersten Änderung das Original sichern: für den Vergleich und um zurückzugehen.
    private func keep(_ repo: RepoBinding, _ path: String, _ s: State) {
        let from = files(repo).appendingPathComponent(path), to = original(repo).appendingPathComponent(path)
        guard s.changed[path] == nil, fm.fileExists(atPath: from.path) else { return }
        try? fm.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? fm.copyItem(at: from, to: to)
    }

    func write(_ repo: RepoBinding, path raw: String, content: String) async throws -> String {
        var s = try await ready(repo)
        let path = try clean(raw), url = files(repo).appendingPathComponent(path)
        if let token = GitHub.token, content.contains(token) { throw Failure(message: "Im Text steht der GitHub-Token des Nutzers. Nimm ihn heraus.") }
        let isNew = !fm.fileExists(atPath: url.path)
        keep(repo, path, s)
        try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(content.utf8).write(to: url, options: .atomic)
        s.changed[path] = false
        store(s, repo)
        return "\(isNew ? "Neu angelegt" : "Geändert"): \(path) (\(content.components(separatedBy: "\n").count) Zeilen). \(pending(s))"
    }

    func delete(_ repo: RepoBinding, path raw: String) async throws -> String {
        var s = try await ready(repo)
        let path = try clean(raw), url = files(repo).appendingPathComponent(path)
        guard fm.fileExists(atPath: url.path) else { throw Failure(message: "\(path) gibt es nicht.") }
        keep(repo, path, s)
        try fm.removeItem(at: url)
        if fm.fileExists(atPath: original(repo).appendingPathComponent(path).path) { s.changed[path] = true } else { s.changed[path] = nil }
        store(s, repo)
        return "Gelöscht: \(path). \(pending(s))"
    }

    private func pending(_ s: State) -> String {
        s.changed.isEmpty ? "Nichts offen." : "\(s.changed.count) \(s.changed.count == 1 ? "Datei ist" : "Dateien sind") geändert und noch nicht auf GitHub. Wenn alles fertig und geprüft ist: repo__hochladen."
    }

    func openChanges(_ repo: RepoBinding) -> Int { state(repo)?.changed.count ?? 0 }

    func changes(_ repo: RepoBinding) async throws -> String {
        let s = try await ready(repo)
        if s.changed.isEmpty { return "Keine offenen Änderungen auf dem Gerät." }
        let rows = s.changed.keys.sorted().map { p -> String in
            let before = (try? String(contentsOf: original(repo).appendingPathComponent(p), encoding: .utf8)) ?? ""
            let after = s.changed[p] == true ? "" : ((try? String(contentsOf: files(repo).appendingPathComponent(p), encoding: .utf8)) ?? "")
            let diff = after.components(separatedBy: "\n").difference(from: before.components(separatedBy: "\n"))
            let plus = diff.insertions.count, minus = diff.removals.count
            let sample = diff.prefix(14).map { c -> String in
                switch c { case .insert(let n, let l, _): return "  + \(n + 1): \(l.prefix(140))"
                case .remove(let n, let l, _): return "  - \(n + 1): \(l.prefix(140))" }
            }
            return "\(p) (\(s.changed[p] == true ? "gelöscht" : before.isEmpty ? "neu" : "geändert")) +\(plus) −\(minus)\n" + sample.joined(separator: "\n")
        }
        return "\(s.changed.count) geänderte Dateien, noch nicht hochgeladen:\n" + String(rows.joined(separator: "\n").prefix(12000))
    }

    func reset(_ repo: RepoBinding) async throws -> String {
        guard var s = state(repo) else { return "Es gibt keine Kopie." }
        let n = s.changed.count
        s.changed = [:]; s.base = "-"; store(s, repo)
        _ = try await ready(repo, fresh: true)
        return "\(n) Änderungen verworfen, frischer Stand von GitHub geholt."
    }

    // MARK: Hochladen

    /// Alle Änderungen als ein Commit. Neuere Commits auf GitHub bleiben erhalten; nur bei derselben Datei wird angehalten.
    func push(_ repo: RepoBinding, branch: String, message: String, overwrite: Bool) async throws -> String {
        var s = try await ready(repo)
        guard !s.changed.isEmpty else { return "Es gibt nichts hochzuladen." }
        let base = "/repos/\(repo.owner)/\(repo.name)"
        let secret = s.changed.keys.filter { $0.range(of: "(^|/)(\\.env(?!\\.(example|sample|template)$)[^/]*|id_(rsa|ed25519)|[^/]+\\.(pem|p12|pfx|keystore|jks|mobileprovision)|\\.npmrc|\\.netrc)$", options: [.regularExpression, .caseInsensitive]) != nil }.sorted()
        let todo = s.changed.filter { !secret.contains($0.key) }
        guard !todo.isEmpty else { throw Failure(message: "Nur geheime Dateien geändert (\(secret.joined(separator: ", "))). Die gehören nicht ins Repo.") }
        if s.base.isEmpty { return try await first(repo, todo, message: message) }

        guard let head = try await latest(repo, branch: branch) else { throw Failure(message: "Branch \(branch) gibt es auf GitHub nicht.") }
        var merged = false
        if head != s.base {
            let cmp = try await GitHub.request("\(base)/compare/\(s.base)...\(head)") as? [String: Any]
            let theirs = Set(((cmp?["files"] as? [[String: Any]]) ?? []).compactMap { $0["filename"] as? String })
            let both = theirs.intersection(todo.keys).sorted()
            if !both.isEmpty, !overwrite {
                throw Failure(message: "Auf GitHub wurden inzwischen dieselben Dateien geändert: \(both.joined(separator: ", ")). Lies die neue Fassung mit repo__lesen und stand=\"github\", übernimm beide Änderungen in deine Datei und lade dann mit zusammengefuehrt=true hoch.")
            }
            merged = !theirs.isEmpty
        }
        let commit = try await GitHub.request("\(base)/git/commits/\(head)") as? [String: Any]
        guard let tree = (commit?["tree"] as? [String: Any])?["sha"] as? String else { throw Failure(message: "Der letzte Stand auf GitHub ist nicht lesbar.") }
        let entries = todo.keys.sorted().map { p -> [String: Any] in
            let mode = s.exec.contains(p) ? "100755" : "100644"
            if todo[p] == true { return ["path": p, "mode": mode, "type": "blob", "sha": NSNull()] }
            let content = (try? Data(contentsOf: files(repo).appendingPathComponent(p))).map { String(decoding: $0, as: UTF8.self) } ?? ""
            return ["path": p, "mode": mode, "type": "blob", "content": content]
        }
        let made = try await GitHub.request("\(base)/git/trees", method: "POST", json: ["base_tree": tree, "tree": entries]) as? [String: Any]
        guard let newTree = made?["sha"] as? String else { throw Failure(message: "GitHub hat die Dateien nicht angenommen.") }
        let new = try await GitHub.request("\(base)/git/commits", method: "POST", json: ["message": message, "tree": newTree, "parents": [head]]) as? [String: Any]
        guard let sha = new?["sha"] as? String else { throw Failure(message: "GitHub hat den Commit nicht angelegt.") }
        _ = try await GitHub.request("\(base)/git/refs/heads/\(GitHub.path(branch))", method: "PATCH", json: ["sha": sha, "force": false])
        s.changed = s.changed.filter { secret.contains($0.key) }
        s.branch = branch
        s.base = merged && s.changed.isEmpty ? "-" : sha   // Fremde Neuerungen beim nächsten Lesen mit herunterladen.
        s.checked = merged ? .distantPast : Date()
        try? fm.removeItem(at: original(repo))
        store(s, repo)
        return "Hochgeladen: \(todo.count) \(todo.count == 1 ? "Datei" : "Dateien") als Commit \(sha.prefix(7)) auf \(branch)\n"
            + todo.keys.sorted().prefix(40).map { "- " + $0 }.joined(separator: "\n")
            + (merged ? "\nNeuere Änderungen von GitHub sind erhalten geblieben." : "")
            + (secret.isEmpty ? "" : "\nNicht hochgeladen (geheim): " + secret.joined(separator: ", "))
    }

    /// Leeres Repo: Der erste Commit legt den Standard-Branch an, danach geht alles normal.
    private func first(_ repo: RepoBinding, _ todo: [String: Bool], message: String) async throws -> String {
        let list = todo.filter { !$0.value }.keys.sorted()
        for p in list {
            let content = (try? Data(contentsOf: files(repo).appendingPathComponent(p))) ?? Data()
            _ = try await GitHub.request("/repos/\(repo.owner)/\(repo.name)/contents/\(GitHub.path(p))", method: "PUT", json: ["message": message, "content": content.base64EncodedString()])
        }
        var s = State(); s.base = "-"; store(s, repo)
        return "Hochgeladen: \(list.count) Dateien, die ersten in diesem Repo."
    }
}

/// `.tar.gz` von GitHub auspacken: gzip mit Apples Compression, tar von Hand (512-Byte-Köpfe, lange Namen über „x“-Einträge).
enum Tarball {
    static func unpack(_ archive: URL, into target: URL) throws -> Set<String> {
        let fm = FileManager.default
        let raw = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".tar")
        defer { try? fm.removeItem(at: raw) }
        try gunzip(archive, to: raw)
        let file = try FileHandle(forReadingFrom: raw)
        defer { try? file.close() }
        var exec = Set<String>(), longName: String?
        while let head = try file.read(upToCount: 512), head.count == 512 {
            let h = [UInt8](head)
            if h.allSatisfy({ $0 == 0 }) { break }
            func text(_ from: Int, _ count: Int) -> String { String(decoding: h[from..<(from + count)].prefix { $0 != 0 }, as: UTF8.self) }
            let size = Int(text(124, 12).trimmingCharacters(in: .whitespaces), radix: 8) ?? 0
            let mode = Int(text(100, 8).trimmingCharacters(in: .whitespaces), radix: 8) ?? 0
            let type = h[156], padded = UInt64((size + 511) / 512 * 512)
            let start = try file.offset()
            switch type {
            case 0x78: // „x“: Angaben zum nächsten Eintrag, z. B. ein langer Pfad
                let body = try file.read(upToCount: size) ?? Data()
                longName = pax(body)["path"]
            case 0x30, 0: // normale Datei
                let prefix = text(345, 155), name = longName ?? (prefix.isEmpty ? text(0, 100) : prefix + "/" + text(0, 100))
                longName = nil
                let parts = name.split(separator: "/").map(String.init).dropFirst() // erster Ordner ist „name-sha“
                if !parts.isEmpty, !parts.contains(".."), parts.first != ".git" {
                    let path = parts.joined(separator: "/"), url = target.appendingPathComponent(path)
                    try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
                    fm.createFile(atPath: url.path, contents: nil)
                    let out = try FileHandle(forWritingTo: url)
                    var left = size
                    while left > 0, let part = try file.read(upToCount: min(left, 1 << 20)), !part.isEmpty { try out.write(contentsOf: part); left -= part.count }
                    try out.close()
                    if mode & 0o111 != 0 { exec.insert(path) }
                }
            default: longName = nil // Ordner, Verknüpfungen, Kommentare
            }
            try file.seek(toOffset: start + padded)
        }
        return exec
    }

    private static func pax(_ data: Data) -> [String: String] {
        var out: [String: String] = [:], rest = data[...]
        while let space = rest.firstIndex(of: 0x20), let len = Int(String(decoding: rest[rest.startIndex..<space], as: UTF8.self)), len > 0, len <= rest.count {
            let line = String(decoding: rest[(space + 1)..<(rest.startIndex + len)], as: UTF8.self).trimmingCharacters(in: .newlines)
            if let eq = line.firstIndex(of: "=") { out[String(line[..<eq])] = String(line[line.index(after: eq)...]) }
            rest = rest[(rest.startIndex + len)...]
        }
        return out
    }

    private static func gunzip(_ from: URL, to: URL) throws {
        let input = try FileHandle(forReadingFrom: from)
        defer { try? input.close() }
        // Kopf überspringen: 10 Bytes, danach je nach Kennzeichen Zusatzfeld, Name und Kommentar.
        let head = [UInt8](try input.read(upToCount: 4096) ?? Data())
        guard head.count > 18, head[0] == 0x1f, head[1] == 0x8b else { throw RepoWorkspace.Failure(message: "GitHub hat kein gültiges Archiv geschickt.") }
        var at = 10
        if head[3] & 4 != 0 { at += 2 + Int(head[at]) + Int(head[at + 1]) << 8 }
        for flag in [UInt8(8), 16] where head[3] & flag != 0 { while at < head.count, head[at] != 0 { at += 1 }; at += 1 }
        if head[3] & 2 != 0 { at += 2 }
        try input.seek(toOffset: UInt64(at))
        FileManager.default.createFile(atPath: to.path, contents: nil)
        let out = try FileHandle(forWritingTo: to)
        defer { try? out.close() }
        let filter = try InputFilter(.decompress, using: .zlib) { (n: Int) -> Data? in try input.read(upToCount: n) }
        while let part = try filter.readData(ofLength: 1 << 18), !part.isEmpty { try out.write(contentsOf: part) }
    }
}
