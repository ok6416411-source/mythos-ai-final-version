// Connectoren (MCP) in der App: dieselben wie auf der Website und in Mythos Code, weil sie am Konto hängen
// (Tabelle user_connectors). Die App spricht die Server direkt an (Streamable HTTP, JSON-RPC) und kann sich
// per OAuth selbst anmelden (ASWebAuthenticationSession mit PKCE und automatischer Registrierung).
import AuthenticationServices
import CryptoKit
import Network
import Security
import SwiftUI

struct McpTool: Identifiable {
    let name: String
    let description: String
    let schema: Any?
    var id: String { name }
}

struct Connector: Identifiable {
    enum Status: Equatable { case unknown, checking, ready(Int), needsLogin, offline(String), off }

    var url: String
    var name: String
    var enabled: Bool
    var config: [String: Any]
    var oauth: [String: Any]?
    var status: Status = .unknown
    var tools: [McpTool] = []

    var id: String { url }
    /// Werkzeugname für die KI, wie auf der Website: „notion__search“.
    var prefix: String {
        let p = name.lowercased().replacingOccurrences(of: "[^a-z0-9]+", with: "_", options: .regularExpression)
        return p.trimmingCharacters(in: CharacterSet(charactersIn: "_")).isEmpty ? "connector" : p.trimmingCharacters(in: CharacterSet(charactersIn: "_"))
    }

    var host: String { URL(string: url)?.host ?? url }

    /// Hauptdomain für das Logo („mcp.notion.com“ → „notion.com“).
    var brandDomain: String {
        let parts = host.split(separator: ".")
        guard parts.count > 2 else { return host }
        let tail = parts.suffix(2).joined(separator: ".")
        if ["co.uk", "com.au", "co.jp"].contains(tail), parts.count > 3 { return parts.suffix(3).joined(separator: ".") }
        return tail
    }

    var statusText: String {
        switch status {
        case .unknown: return enabled ? "Wird geprüft …" : "Aus"
        case .checking: return "Wird geprüft …"
        case .ready(let n): return "Verbunden · \(n) \(n == 1 ? "Werkzeug" : "Werkzeuge")"
        case .needsLogin: return "Anmeldung nötig"
        case .offline(let why): return why
        case .off: return "Aus"
        }
    }
}

@MainActor
final class ConnectorStore: ObservableObject {
    @Published private(set) var items: [Connector] = []
    @Published private(set) var loading = false
    @Published var notice: String?
    /// Im Chat gerade ausgeschaltete Connectoren (nur für diese Sitzung, wie das Plus-Menü der Website).
    @Published var mutedInChat: Set<String> = []

    /// Fehlt die Tabelle user_connectors auf dem Server noch (Migration nicht eingespielt), merkt sich die App
    /// die Connectoren im Schlüsselbund – wie die Website im Browser. Sobald die Tabelle da ist, wandern sie ins Konto.
    @Published private(set) var localOnly = false
    /// Adressen, für die ein Admin die Mythos-App freigeschaltet hat (Slack, Google, GitHub …).
    @Published private(set) var appURLs: [String] = []

    func loadApps() async {
        await Backend.shared.loadLoginConfig()
        objectWillChange.send()
        guard let j = try? await Backend.shared.call("connector-app", ["action": "available"], timeout: 15) else { return }
        appURLs = (j["urls"] as? [String]) ?? []
    }

    func viaApp(_ url: String) -> Bool { onServer(url) || (Backend.shared.googleAgent != nil && Self.googleScope(url) != nil) }
    private func onServer(_ url: String) -> Bool { appURLs.contains { CatalogEntry.same($0, url) } }

    /// Google-Connectoren gehen über eine öffentliche Google-Kennung ohne Geheimnis. Jeder fragt nur seine eigenen Rechte an.
    static func googleScope(_ url: String) -> String? {
        let base = "https://www.googleapis.com/auth/"
        switch URL(string: url)?.host {
        case "gmailmcp.googleapis.com": return base + "gmail.modify " + base + "gmail.send"
        case "calendarmcp.googleapis.com": return base + "calendar"
        case "drivemcp.googleapis.com": return base + "drive"
        default: return nil
        }
    }

    private static let localKey = "mythos.connectors"

    private struct Session { var id: String?; var ready = false }
    private var sessions: [String: Session] = [:]
    private var rpcId = 1
    private let protocolVersion = "2025-06-18"
    private var loginSession: ASWebAuthenticationSession?
    private let presenter = LoginPresenter()

    var activeTools: [(key: String, connector: Connector, tool: McpTool)] {
        items.filter { $0.enabled && !mutedInChat.contains($0.url) }.flatMap { c in
            c.tools.map { (key: c.prefix + "__" + $0.name, connector: c, tool: $0) }
        }
    }

    // MARK: Konto (Datenbank)

    func load() async {
        if Demo.on { if items.isEmpty { items = Demo.connectors }; return }
        loading = items.isEmpty
        defer { loading = false }
        do {
            var rows: [[String: Any]]
            do {
                let data = try await Backend.shared.rest("user_connectors?select=url,name,enabled,config,oauth&order=created_at.asc")
                rows = (try JSONSerialization.jsonObject(with: data) as? [[String: Any]]) ?? []
                localOnly = false
                await uploadLocal(into: &rows)
            } catch where Self.tableMissing(error) {
                localOnly = true
                rows = Self.localRows()
            }
            let old = Dictionary(uniqueKeysWithValues: items.map { ($0.url, $0) })
            items = rows.compactMap { row in
                guard let url = row["url"] as? String else { return nil }
                var c = Connector(url: url, name: (row["name"] as? String) ?? url, enabled: (row["enabled"] as? Bool) ?? true,
                                  config: (row["config"] as? [String: Any]) ?? [:], oauth: row["oauth"] as? [String: Any])
                if let before = old[url], before.enabled == c.enabled {
                    c.status = before.status
                    c.tools = before.tools
                }
                if !c.enabled { c.status = .off }
                return c
            }
            await checkAll()
        } catch {
            if items.isEmpty { notice = nil } // ohne Tabelle oder offline: einfach keine Connectoren
        }
    }

    func checkAll(force: Bool = false) async {
        await withTaskGroup(of: Void.self) { group in
            for c in items where c.enabled && (force || c.tools.isEmpty) {
                group.addTask { await self.check(c.url) }
            }
        }
    }

    func check(_ url: String) async {
        guard let c = items.first(where: { $0.url == url }), c.enabled else { return }
        set(url) { $0.status = .checking }
        sessions[url] = nil
        do {
            let result = try await rpc(url, "tools/list", [:])
            let list = (result["tools"] as? [[String: Any]]) ?? []
            let tools = list.compactMap { t -> McpTool? in
                guard let name = t["name"] as? String else { return nil }
                return McpTool(name: name, description: (t["description"] as? String) ?? "", schema: t["inputSchema"])
            }
            set(url) { $0.tools = tools; $0.status = .ready(tools.count) }
        } catch let e as McpError {
            set(url) { $0.tools = []; $0.status = e.needsLogin ? .needsLogin : .offline(e.message) }
        } catch {
            set(url) { $0.tools = []; $0.status = .offline("Nicht erreichbar") }
        }
    }

    func setEnabled(_ url: String, _ on: Bool) async {
        set(url) { $0.enabled = on; $0.status = on ? .unknown : .off; if !on { $0.tools = [] } }
        if localOnly { saveLocal(); if on { await check(url) }; return }
        _ = try? await Backend.shared.rest("user_connectors?url=eq.\(Self.q(url))", method: "PATCH", json: ["enabled": on])
        if on { await check(url) }
    }

    func remove(_ url: String) async {
        items.removeAll { $0.url == url }
        sessions[url] = nil
        if localOnly { saveLocal(); return }
        _ = try? await Backend.shared.rest("user_connectors?url=eq.\(Self.q(url))", method: "DELETE")
    }

    func add(url raw: String, name rawName: String, apiKey: String, viaApp: Bool = false) async -> Bool {
        var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.lowercased().hasPrefix("http") { text = "https://" + text }
        guard let url = URL(string: text), url.scheme == "https", let host = url.host, !host.isEmpty else {
            notice = "Bitte eine gültige https-Adresse eingeben."
            return false
        }
        guard let uid = Backend.shared.session?.userId else { return false }
        let name = rawName.trimmingCharacters(in: .whitespaces).isEmpty
            ? host.replacingOccurrences(of: "^(mcp|api|www)\\.", with: "", options: .regularExpression).components(separatedBy: ".").first?.capitalized ?? host
            : rawName.trimmingCharacters(in: .whitespaces)
        var config: [String: Any] = ["authMode": viaApp ? "now" : "ondemand"]
        if viaApp { config["clientMode"] = onServer(text) ? "app" : "google" }
        let key = apiKey.trimmingCharacters(in: .whitespaces)
        if !key.isEmpty { config["auth"] = key.lowercased().hasPrefix("bearer ") ? key : "Bearer " + key; config["authMode"] = "none" }
        let row: [String: Any] = ["user_id": uid, "url": text, "name": String(name.prefix(80)), "enabled": true, "config": config]
        do {
            if localOnly { throw APIError(message: "(404)", status: 404) }
            _ = try await Backend.shared.rest("user_connectors?on_conflict=user_id,url", method: "POST", json: row,
                                              prefer: "resolution=merge-duplicates")
        } catch where Self.tableMissing(error) {
            // Server noch ohne Connector-Tabelle: auf dem iPhone merken.
            localOnly = true
            var rows = Self.localRows().filter { ($0["url"] as? String) != text }
            rows.append(row)
            Self.storeLocal(rows)
        } catch {
            notice = "Speichern fehlgeschlagen: \(error.localizedDescription)"
            return false
        }
        await load()
        if viaApp {
            await login(text)
        } else if case .needsLogin = items.first(where: { $0.url == text })?.status {
            await login(text)
        }
        return true
    }

    private func saveOAuth(_ url: String, _ oauth: [String: Any]) async {
        set(url) { $0.oauth = oauth }
        if localOnly { saveLocal(); return }
        _ = try? await Backend.shared.rest("user_connectors?url=eq.\(Self.q(url))", method: "PATCH", json: ["oauth": oauth])
    }

    // MARK: Ohne Server-Tabelle (Schlüsselbund)

    private static func tableMissing(_ error: Error) -> Bool {
        if (error as? APIError)?.status == 404 { return true }
        let text = (error as? APIError)?.message ?? error.localizedDescription
        return text.contains("(404)") || text.contains("PGRST205") || text.contains("user_connectors")
    }

    private static func localRows() -> [[String: Any]] {
        guard let data = Keychain.get(localKey) else { return [] }
        return ((try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]]) ?? []
    }

    private static func storeLocal(_ rows: [[String: Any]]) {
        Keychain.set(rows.isEmpty ? nil : try? JSONSerialization.data(withJSONObject: rows), for: localKey)
    }

    private func saveLocal() {
        let uid = Backend.shared.session?.userId ?? ""
        Self.storeLocal(items.map { c in
            var row: [String: Any] = ["user_id": uid, "url": c.url, "name": c.name, "enabled": c.enabled, "config": c.config]
            if let o = c.oauth { row["oauth"] = o }
            return row
        })
    }

    /// Auf dem iPhone gemerkte Connectoren ins Konto übernehmen, sobald der Server die Tabelle hat.
    private func uploadLocal(into rows: inout [[String: Any]]) async {
        let local = Self.localRows()
        guard !local.isEmpty, let uid = Backend.shared.session?.userId else { return }
        var left: [[String: Any]] = []
        for var row in local {
            row["user_id"] = uid
            if (try? await Backend.shared.rest("user_connectors?on_conflict=user_id,url", method: "POST", json: row,
                                               prefer: "resolution=merge-duplicates")) != nil {
                if !rows.contains(where: { ($0["url"] as? String) == (row["url"] as? String) }) { rows.append(row) }
            } else {
                left.append(row)
            }
        }
        Self.storeLocal(left)
    }

    private func set(_ url: String, _ change: (inout Connector) -> Void) {
        guard let i = items.firstIndex(where: { $0.url == url }) else { return }
        change(&items[i])
    }

    static func q(_ value: String) -> String {
        var allowed = CharacterSet.urlQueryAllowed
        allowed.remove(charactersIn: "&+=?#,()")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }

    // MARK: Werkzeuge aufrufen

    /// Führt ein Werkzeug aus und gibt den Text des Ergebnisses zurück.
    func callTool(key: String, arguments: [String: Any]) async -> String {
        // Genauer Name, sonst verziehen: „canva.generate-design“, „generate-design“, andere Schreibweise.
        let norm = { (s: String) in s.lowercased().replacingOccurrences(of: "[^a-z0-9]", with: "", options: .regularExpression) }
        let wanted = norm(key)
        let match = activeTools.first(where: { $0.key == key })
            ?? activeTools.first(where: { norm($0.key) == wanted })
            ?? activeTools.first(where: { norm($0.tool.name) == wanted })
            ?? activeTools.first(where: { !wanted.isEmpty && norm($0.key).hasSuffix(norm(key.components(separatedBy: CharacterSet(charactersIn: "_.:/")).last ?? key)) })
        guard let hit = match else {
            return "Fehler: Das Werkzeug „\(key)“ gibt es nicht. Verfügbar: " + activeTools.map(\.key).joined(separator: ", ")
        }
        do {
            let result = try await rpc(hit.connector.url, "tools/call", ["name": hit.tool.name, "arguments": arguments])
            let parts = (result["content"] as? [[String: Any]]) ?? []
            var text = parts.compactMap { part -> String? in
                // Bilder (z. B. Canva „generate-image“) im Gerät sichern und als Zeile anhängen – die App zeigt sie direkt an.
                if (part["type"] as? String) == "image", let b64 = part["data"] as? String {
                    return ToolImages.store(base64: b64, mime: part["mimeType"] as? String).map { "Bild: \($0)" } ?? "[Bild]"
                }
                if let r = part["resource"] as? [String: Any] {
                    let mime = (r["mimeType"] as? String) ?? ""
                    if mime.hasPrefix("image/"), let b64 = r["blob"] as? String {
                        return ToolImages.store(base64: b64, mime: mime).map { "Bild: \($0)" } ?? "[Bild]"
                    }
                    if let t = r["text"] as? String { return t }
                    if let uri = r["uri"] as? String, uri.hasPrefix("https://") { return (mime.hasPrefix("image/") ? "Bild: " : "Link: ") + uri }
                }
                if let t = part["text"] as? String { return t }
                if (part["type"] as? String) == "resource_link", let uri = part["uri"] as? String, uri.hasPrefix("https://") {
                    return ((part["mimeType"] as? String)?.hasPrefix("image/") == true ? "Bild: " : "Link: ") + uri
                }
                if let type = part["type"] as? String { return "[\(type)]" }
                return nil
            }.joined(separator: "\n")
            if text.isEmpty, let structured = result["structuredContent"],
               let data = try? JSONSerialization.data(withJSONObject: structured), let s = String(data: data, encoding: .utf8) {
                text = s
            }
            if (result["isError"] as? Bool) == true { text = "Fehler: " + text }
            return String(text.prefix(12000))
        } catch let e as McpError {
            if e.needsLogin { set(hit.connector.url) { $0.status = .needsLogin } }
            return "Fehler: " + e.message
        } catch {
            return "Fehler: " + error.localizedDescription
        }
    }

    // MARK: JSON-RPC über Streamable HTTP

    struct McpError: Error {
        var message: String
        var needsLogin = false
    }

    private func rpc(_ url: String, _ method: String, _ params: [String: Any]) async throws -> [String: Any] {
        try await ensureSession(url)
        return try await send(url, method: method, params: params, retried: false)
    }

    private func ensureSession(_ url: String) async throws {
        if sessions[url]?.ready == true { return }
        sessions[url] = Session()
        _ = try await send(url, method: "initialize", params: [
            "protocolVersion": protocolVersion, "capabilities": [String: Any](),
            "clientInfo": ["name": "mythos-ios", "version": "3"],
        ], retried: false)
        _ = try? await post(url, ["jsonrpc": "2.0", "method": "notifications/initialized"], expectReply: false)
        sessions[url]?.ready = true
    }

    private func send(_ url: String, method: String, params: [String: Any], retried: Bool) async throws -> [String: Any] {
        rpcId += 1
        let id = rpcId
        do {
            let reply = try await post(url, ["jsonrpc": "2.0", "id": id, "method": method, "params": params], expectReply: true)
            if let err = reply?["error"] as? [String: Any] {
                throw McpError(message: (err["message"] as? String) ?? "Fehler vom Server")
            }
            return (reply?["result"] as? [String: Any]) ?? [:]
        } catch let e as McpError where e.message == "session" && !retried && method != "initialize" {
            // Sitzung abgelaufen: neu verbinden und einmal wiederholen.
            sessions[url] = nil
            try await ensureSession(url)
            return try await send(url, method: method, params: params, retried: true)
        }
    }

    private func post(_ url: String, _ message: [String: Any], expectReply: Bool, retriedAuth: Bool = false) async throws -> [String: Any]? {
        guard let target = URL(string: url), let connector = items.first(where: { $0.url == url }) else {
            throw McpError(message: "Connector fehlt")
        }
        var req = URLRequest(url: target)
        req.httpMethod = "POST"
        req.timeoutInterval = 60
        for (k, v) in (connector.config["headers"] as? [String: String]) ?? [:] { req.setValue(v, forHTTPHeaderField: k) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json, text/event-stream", forHTTPHeaderField: "Accept")
        req.setValue(protocolVersion, forHTTPHeaderField: "MCP-Protocol-Version")
        if let sid = sessions[url]?.id { req.setValue(sid, forHTTPHeaderField: "Mcp-Session-Id") }
        if let auth = try await authorization(connector, force: retriedAuth) { req.setValue(auth, forHTTPHeaderField: "Authorization") }
        req.httpBody = try JSONSerialization.data(withJSONObject: message)

        let (bytes, response): (URLSession.AsyncBytes, URLResponse)
        do { (bytes, response) = try await URLSession.shared.bytes(for: req) }
        catch let e as URLError { throw McpError(message: e.code == .timedOut ? "Zeitüberschreitung" : "Nicht erreichbar") }
        let http = response as? HTTPURLResponse
        let status = http?.statusCode ?? 0
        if let sid = http?.value(forHTTPHeaderField: "Mcp-Session-Id"), !sid.isEmpty { sessions[url]?.id = sid }

        if status == 403, Self.googleScope(url) != nil {
            var text = ""
            for try await line in bytes.lines { text += line; if text.count > 4000 { break } }
            if text.contains("SERVICE_DISABLED") || text.contains("has not been used in project") || text.contains("it is disabled") {
                throw McpError(message: "In der Google-Konsole noch nicht eingeschaltet")
            }
        }
        if status == 401 || status == 403 {
            let canRefresh = connector.oauth?["refreshToken"] is String
            if !retriedAuth && canRefresh { return try await post(url, message, expectReply: expectReply, retriedAuth: true) }
            throw McpError(message: "Anmeldung nötig", needsLogin: true)
        }
        if status == 404 && sessions[url]?.id != nil { throw McpError(message: "session") }
        guard (200..<300).contains(status) else { throw McpError(message: "Server antwortet mit HTTP \(status)") }
        guard expectReply, let wanted = message["id"] as? Int else { return nil }

        let type = http?.value(forHTTPHeaderField: "Content-Type") ?? ""
        if type.contains("text/event-stream") {
            // Nur bis zur passenden Antwort lesen: manche Server halten den Strom offen.
            var data = ""
            for try await line in bytes.lines {
                if line.hasPrefix("data:") {
                    data += line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                    if let obj = (try? JSONSerialization.jsonObject(with: Data(data.utf8))) as? [String: Any] {
                        data = ""
                        if (obj["id"] as? Int) == wanted, obj["method"] == nil { return obj }
                    }
                }
            }
            throw McpError(message: "Keine Antwort vom Server")
        }
        var raw = Data()
        for try await b in bytes { raw.append(b) }
        let any = try? JSONSerialization.jsonObject(with: raw)
        if let obj = any as? [String: Any] { return obj }
        if let list = any as? [[String: Any]] { return list.first { ($0["id"] as? Int) == wanted } }
        throw McpError(message: "Unverständliche Antwort")
    }

    // MARK: Anmeldung (OAuth)

    private func authorization(_ c: Connector, force: Bool) async throws -> String? {
        if let auth = c.config["auth"] as? String, !auth.isEmpty { return auth }
        guard var oauth = c.oauth, oauth["accessToken"] is String else { return nil }
        let expires = (oauth["expiresAt"] as? Double) ?? 0
        let stale = expires > 0 && expires - 60_000 < Date().timeIntervalSince1970 * 1000
        if force || stale, oauth["refreshToken"] is String {
            // Hat ein anderes Gerät schon erneuert? Dann dessen Token nehmen.
            if let latest = await latestOAuth(c.url), (latest["accessToken"] as? String) != (oauth["accessToken"] as? String) {
                let e = (latest["expiresAt"] as? Double) ?? 0
                if e == 0 || e - 60_000 > Date().timeIntervalSince1970 * 1000 {
                    set(c.url) { $0.oauth = latest }
                    return "Bearer " + ((latest["accessToken"] as? String) ?? "")
                }
            }
            if let fresh = try? await refresh(oauth) {
                oauth = fresh
                await saveOAuth(c.url, fresh)
            } else if force {
                throw McpError(message: "Anmeldung abgelaufen", needsLogin: true)
            }
        }
        return "Bearer " + ((oauth["accessToken"] as? String) ?? "")
    }

    private func latestOAuth(_ url: String) async -> [String: Any]? {
        if localOnly { return items.first(where: { $0.url == url })?.oauth }
        guard let data = try? await Backend.shared.rest("user_connectors?select=oauth&url=eq.\(Self.q(url))"),
              let rows = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else { return nil }
        return rows.first?["oauth"] as? [String: Any]
    }

    private func refresh(_ oauth: [String: Any]) async throws -> [String: Any] {
        guard let refreshToken = oauth["refreshToken"] as? String else { throw McpError(message: "Anmeldung abgelaufen", needsLogin: true) }
        var params = ["grant_type": "refresh_token", "refresh_token": refreshToken]
        if let r = oauth["resource"] as? String { params["resource"] = r }
        let fresh = try await tokenRequest(endpoint: (oauth["tokenEndpoint"] as? String) ?? "", clientId: (oauth["clientId"] as? String) ?? "",
                                           secret: oauth["clientSecret"] as? String, params: params)
        var merged = oauth
        for (k, v) in fresh { merged[k] = v }
        return merged
    }

    private func tokenRequest(endpoint: String, clientId: String, secret: String?, params: [String: String]) async throws -> [String: Any] {
        guard let url = URL(string: endpoint) else { throw McpError(message: "Token-Adresse fehlt") }
        var form = params
        form["client_id"] = clientId
        if let secret, !secret.isEmpty { form["client_secret"] = secret }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.httpBody = form.map { "\($0.key)=\(Self.formEncode($0.value))" }.joined(separator: "&").data(using: .utf8)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let json = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
        guard (200..<300).contains(status), let access = json["access_token"] as? String else {
            throw McpError(message: (json["error_description"] as? String) ?? (json["error"] as? String) ?? "Token-Fehler (HTTP \(status))")
        }
        var out: [String: Any] = ["accessToken": access]
        if let r = json["refresh_token"] as? String { out["refreshToken"] = r }
        if let e = json["expires_in"] as? Double { out["expiresAt"] = (Date().timeIntervalSince1970 + e) * 1000 }
        else if let e = json["expires_in"] as? String, let n = Double(e) { out["expiresAt"] = (Date().timeIntervalSince1970 + n) * 1000 }
        return out
    }

    static func formEncode(_ s: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return s.addingPercentEncoding(withAllowedCharacters: allowed) ?? s
    }

    private func getJSON(_ url: String) async -> [String: Any]? {
        guard let u = URL(string: url) else { return nil }
        var req = URLRequest(url: u)
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.timeoutInterval = 10
        guard let result = try? await URLSession.shared.data(for: req),
              ((result.1 as? HTTPURLResponse)?.statusCode ?? 0) < 300 else { return nil }
        return (try? JSONSerialization.jsonObject(with: result.0)) as? [String: Any]
    }

    /// Anmeldung im Browser-Fenster von iOS. Danach ist der Connector auf allen Geräten verbunden.
    static let cimdURL = "https://ai.mythoscraft.net/oauth/mythos-ios.json"

    func login(_ url: String) async {
        guard let c = items.first(where: { $0.url == url }), let mcp = URL(string: url), let origin = mcp.host.map({ "https://" + $0 }) else { return }
        if (c.config["clientMode"] as? String) == "app" { return await appLogin(url) }
        if let scope = Self.googleScope(url), (c.config["clientMode"] as? String) != "custom" { return await googleLogin(url, scope) }
        do {
            // 1. Server-Daten finden (wie auf der Website).
            let path = mcp.path.hasSuffix("/") ? String(mcp.path.dropLast()) : mcp.path
            var prm: [String: Any]?
            for candidate in [path.isEmpty ? nil : "\(origin)/.well-known/oauth-protected-resource\(path)", "\(origin)/.well-known/oauth-protected-resource"].compactMap({ $0 }) {
                prm = await getJSON(candidate)
                if prm != nil { break }
            }
            let issuer = URL(string: ((prm?["authorization_servers"] as? [String])?.first) ?? origin) ?? mcp
            let issuerOrigin = "https://" + (issuer.host ?? mcp.host ?? "")
            let ip = issuer.path.hasSuffix("/") ? String(issuer.path.dropLast()) : issuer.path
            var meta: [String: Any]?
            for candidate in ["\(issuerOrigin)/.well-known/oauth-authorization-server\(ip)", "\(issuerOrigin)/.well-known/openid-configuration\(ip)"] {
                if let m = await getJSON(candidate), m["authorization_endpoint"] is String, m["token_endpoint"] is String { meta = m; break }
            }
            let authEndpoint = (meta?["authorization_endpoint"] as? String) ?? "\(issuerOrigin)/authorize"
            let tokenEndpoint = (meta?["token_endpoint"] as? String) ?? "\(issuerOrigin)/token"
            let resource = (prm?["resource"] as? String) ?? url
            // Scopes aus der Ressourcen-Beschreibung, sonst vom Anmeldeserver (Miro/Tavily brauchen sie schon bei der Registrierung).
            let prmScopes = (prm?["scopes_supported"] as? [String]) ?? []
            let scopeList = prmScopes.isEmpty ? ((meta?["scopes_supported"] as? [String]) ?? []) : prmScopes
            let scope: String? = scopeList.isEmpty ? nil : scopeList.joined(separator: " ")
            let canCimd = (meta?["client_id_metadata_document_supported"] as? Bool) == true
            // Manche Anbieter (Canva, Vercel …) lassen keine App-Adresse zu, wohl aber die lokale Adresse 127.0.0.1 (RFC 8252).
            // Dann nimmt ein kleiner Empfänger in der App die Rückleitung an und gibt sie an das Anmeldefenster weiter.
            let app = "mythosai://mcp-callback"
            var redirect = Self.loopbackHosts.contains(mcp.host ?? "") || Self.loopbackHosts.contains(URL(string: authEndpoint)?.host ?? "")
                ? LoopbackCatcher.redirect : app

            // 2. Client: eigener (aus den Einstellungen) oder automatisch registrieren.
            var clientId: String
            var clientSecret: String?
            if (c.config["clientMode"] as? String) == "custom", let id = c.config["clientId"] as? String, !id.isEmpty {
                clientId = id
                clientSecret = c.config["clientSecret"] as? String
            } else {
                let regURL = (meta?["registration_endpoint"] as? String).flatMap(URL.init(string:))
                if regURL == nil, canCimd {
                    // Keine Registrierung, aber Client-Dokumente: veröffentlichte Identität der iPhone-App.
                    clientId = Self.cimdURL
                } else {
                guard let reg = regURL else {
                    throw McpError(message: "\(c.name) erlaubt keine automatische Anmeldung aus Apps. Melde dich einmal auf der Website oder in Mythos Code an – danach ist er auch hier verbunden.")
                }
                func register(_ uri: String) async throws -> (Int, Data) {
                    var req = URLRequest(url: reg)
                    req.httpMethod = "POST"
                    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                    req.setValue("application/json", forHTTPHeaderField: "Accept")
                    var body: [String: Any] = [
                        "client_name": "Mythos AI (iPhone)", "client_uri": Config.site.absoluteString, "redirect_uris": [uri],
                        "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"], "token_endpoint_auth_method": "none",
                        "application_type": "native",
                    ]
                    if let scope { body["scope"] = scope }
                    req.httpBody = try JSONSerialization.data(withJSONObject: body)
                    let (data, response) = try await URLSession.shared.data(for: req)
                    return ((response as? HTTPURLResponse)?.statusCode ?? 0, data)
                }
                var (status, data) = try await register(redirect)
                // App-Adresse abgelehnt („invalid_redirect_uri“)? Dann über 127.0.0.1.
                if (400..<500).contains(status), redirect != LoopbackCatcher.redirect,
                   String(decoding: data, as: UTF8.self).range(of: "redirect", options: .caseInsensitive) != nil {
                    redirect = LoopbackCatcher.redirect
                    (status, data) = try await register(redirect)
                }
                let json = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
                if status < 300, let id = json["client_id"] as? String {
                    clientId = id
                    clientSecret = json["client_secret"] as? String
                } else if canCimd {
                    // Registrierung voll oder abgelehnt (z. B. Cal.com): veröffentlichte Identität der iPhone-App.
                    clientId = Self.cimdURL
                    redirect = app
                } else {
                    throw McpError(message: "\(c.name) lässt die App nicht direkt zu. Melde dich einmal auf der Website oder in Mythos Code an – danach ist er auch hier verbunden.")
                }
                }
            }

            // 3. Anmelden (PKCE).
            let verifier = Self.random(48)
            let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
            let state = Self.random(16)
            var comps = URLComponents(string: authEndpoint)
            var query = comps?.queryItems ?? []
            query += [
                URLQueryItem(name: "response_type", value: "code"), URLQueryItem(name: "client_id", value: clientId),
                URLQueryItem(name: "redirect_uri", value: redirect), URLQueryItem(name: "code_challenge", value: challenge),
                URLQueryItem(name: "code_challenge_method", value: "S256"), URLQueryItem(name: "state", value: state),
                URLQueryItem(name: "resource", value: resource),
            ]
            if let scope, !scope.isEmpty { query.append(URLQueryItem(name: "scope", value: scope)) }
            comps?.queryItems = query
            guard let authURL = comps?.url else { throw McpError(message: "Anmeldeadresse ungültig") }
            let catcher = redirect == LoopbackCatcher.redirect ? LoopbackCatcher() : nil
            try catcher?.start()
            defer { catcher?.stop() }
            let callback = try await openLogin(authURL)
            let answer = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
            if let err = answer.first(where: { $0.name == "error" })?.value {
                throw McpError(message: answer.first(where: { $0.name == "error_description" })?.value ?? "Anmeldung abgelehnt (\(err))")
            }
            guard answer.first(where: { $0.name == "state" })?.value == state, let code = answer.first(where: { $0.name == "code" })?.value else {
                throw McpError(message: "Anmeldung abgebrochen")
            }

            // 4. Token holen und am Konto speichern.
            var token = try await tokenRequest(endpoint: tokenEndpoint, clientId: clientId, secret: clientSecret, params: [
                "grant_type": "authorization_code", "code": code, "redirect_uri": redirect, "code_verifier": verifier, "resource": resource,
            ])
            token["tokenEndpoint"] = tokenEndpoint
            token["clientId"] = clientId
            token["resource"] = resource
            if let clientSecret { token["clientSecret"] = clientSecret }
            await saveOAuth(url, token)
            sessions[url] = nil
            Haptics.success()
            await check(url)
        } catch let e as McpError {
            notice = e.message
        } catch let e as ASWebAuthenticationSessionError where e.code == .canceledLogin {
            // abgebrochen – nichts tun
        } catch {
            notice = error.localizedDescription
        }
    }

    /// Slack, Google, GitHub …: Anmeldung über die Mythos-App auf dem Server (Secret bleibt dort).
    private func appLogin(_ url: String) async {
        do {
            let state = Self.random(16)
            let start = try await Backend.shared.call("connector-app", ["action": "start", "url": url, "client": "ios", "state": state])
            guard let auth = (start["url"] as? String).flatMap(URL.init(string:)) else { throw McpError(message: "Anmeldung konnte nicht gestartet werden.") }
            let callback = try await openLogin(auth)
            let answer = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
            if let err = answer.first(where: { $0.name == "error" })?.value { throw McpError(message: err) }
            guard answer.first(where: { $0.name == "state" })?.value == state,
                  var raw = answer.first(where: { $0.name == "app" })?.value else { throw McpError(message: "Anmeldung abgebrochen") }
            raw = raw.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
            while raw.count % 4 != 0 { raw += "=" }
            guard let data = Data(base64Encoded: raw),
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let oauth = json["oauth"] as? [String: Any], oauth["accessToken"] is String else { throw McpError(message: "Anmeldung fehlgeschlagen") }
            await saveOAuth(url, oauth)
            sessions[url] = nil
            Haptics.success()
            await check(url)
        } catch let e as APIError {
            notice = e.message
        } catch let e as McpError {
            notice = e.message
        } catch let e as ASWebAuthenticationSessionError where e.code == .canceledLogin {
        } catch {
            notice = error.localizedDescription
        }
    }

    /// Gmail, Kalender und Drive: ein Google-Fenster, kein eigener Schlüssel. Das Ergebnis gilt über das Konto auch auf Website und in Mythos Code.
    private func googleLogin(_ url: String, _ scope: String) async {
        do {
            await Backend.shared.loadLoginConfig()
            guard let client = Backend.shared.googleAgent else { throw McpError(message: "Google ist gerade nicht erreichbar. Bitte versuch es noch einmal.") }
            guard let got = try await Backend.shared.googleTokens(client: client, scope: scope, prompt: "consent") else { return }
            guard let access = got["access_token"] as? String else { throw McpError(message: "Die Anmeldung mit Google hat nicht geklappt.") }
            let granted = Set(((got["scope"] as? String) ?? "").split(separator: " ").map(String.init))
            guard scope.split(separator: " ").allSatisfy({ granted.contains(String($0)) }) else {
                throw McpError(message: "Es fehlt eine Erlaubnis. Setz im Google-Fenster bitte alle Häkchen und verbinde noch einmal.")
            }
            var oauth: [String: Any] = ["accessToken": access, "tokenEndpoint": "https://oauth2.googleapis.com/token", "clientId": client, "resource": url]
            if let r = got["refresh_token"] as? String { oauth["refreshToken"] = r }
            if let e = got["expires_in"] as? Double { oauth["expiresAt"] = (Date().timeIntervalSince1970 + e) * 1000 }
            await saveOAuth(url, oauth)
            sessions[url] = nil
            Haptics.success()
            await check(url)
        } catch let e as APIError {
            notice = e.message
        } catch let e as McpError {
            notice = e.message
        } catch {
            notice = error.localizedDescription
        }
    }

    private func openLogin(_ url: URL) async throws -> URL {
        try await withCheckedThrowingContinuation { cont in
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "mythosai") { callback, error in
                if let callback { cont.resume(returning: callback) } else { cont.resume(throwing: error ?? McpError(message: "Anmeldung abgebrochen")) }
            }
            session.presentationContextProvider = presenter
            session.prefersEphemeralWebBrowserSession = false
            loginSession = session
            if !session.start() { cont.resume(throwing: McpError(message: "Das Anmeldefenster konnte nicht geöffnet werden.")) }
        }
    }

    /// Anbieter, die schon bei der Anmeldung (nicht erst bei der Registrierung) nur 127.0.0.1 zulassen.
    static let loopbackHosts: Set<String> = ["mcp.canva.com"]

    static func random(_ bytes: Int) -> String {
        var data = Data(count: bytes)
        _ = data.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, bytes, $0.baseAddress!) }
        return data.base64URL
    }
}

/// Nimmt die Rückleitung an http://127.0.0.1:53682/mcp-callback an und leitet sie an mythosai://mcp-callback weiter –
/// so schließt sich das Anmeldefenster von iOS wie gewohnt und die App bekommt den Code.
final class LoopbackCatcher {
    static let port: UInt16 = 53682
    static let redirect = "http://127.0.0.1:53682/mcp-callback"
    private var listener: NWListener?

    func start() throws {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        params.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: Self.port)!)
        let listener = try NWListener(using: params)
        listener.newConnectionHandler = { conn in
            conn.start(queue: .main)
            conn.receive(minimumIncompleteLength: 1, maximumLength: 32_768) { data, _, _, _ in
                let request = String(decoding: data ?? Data(), as: UTF8.self)
                let target = request.split(separator: "\r\n").first?.split(separator: " ").dropFirst().first.map(String.init) ?? ""
                let response: String
                if target.hasPrefix("/mcp-callback") {
                    let query = target.firstIndex(of: "?").map { String(target[$0...]) } ?? ""
                    response = "HTTP/1.1 302 Found\r\nLocation: mythosai://mcp-callback\(query)\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                } else {
                    response = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                }
                conn.send(content: Data(response.utf8), completion: .contentProcessed { _ in conn.cancel() })
            }
        }
        listener.start(queue: .main)
        self.listener = listener
    }

    func stop() {
        listener?.cancel()
        listener = nil
    }
}

/// Sicheres Anmeldefenster von iOS für das Mythos-Konto selbst.
@MainActor
final class WebLogin {
    static let shared = WebLogin()
    private let presenter = LoginPresenter()
    private var running: ASWebAuthenticationSession?

    func open(_ url: URL, scheme: String = "mythosai") async throws -> URL {
        defer { running = nil }
        return try await withCheckedThrowingContinuation { cont in
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { callback, error in
                if let callback { cont.resume(returning: callback) } else { cont.resume(throwing: error ?? APIError(message: "Anmeldung abgebrochen")) }
            }
            session.presentationContextProvider = presenter
            session.prefersEphemeralWebBrowserSession = false
            running = session
            if !session.start() { cont.resume(throwing: APIError(message: "Das Anmeldefenster konnte nicht geöffnet werden.")) }
        }
    }

    /// Fenster schließen, sobald die App die Bestätigung auf anderem Weg bekommen hat.
    func close() { running?.cancel() }
}

final class LoginPresenter: NSObject, ASWebAuthenticationPresentationContextProviding {
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first ?? ASPresentationAnchor()
    }
}

/// Logo eines Connectors (Website-Symbol der Marke), sonst der Anfangsbuchstabe.
struct ConnectorLogo: View {
    let domain: String
    let name: String
    var size: CGFloat = 32

    init(connector: Connector, size: CGFloat = 32) {
        domain = connector.brandDomain
        name = connector.name
        self.size = size
    }

    init(url: String, name: String, size: CGFloat = 32) {
        domain = Connector(url: url, name: name, enabled: true, config: [:]).brandDomain
        self.name = name
        self.size = size
    }

    var body: some View {
        AsyncImage(url: URL(string: "https://www.google.com/s2/favicons?domain=\(domain)&sz=128")) { phase in
            if let image = phase.image {
                image.resizable().interpolation(.high).scaledToFit().padding(size * 0.14)
            } else {
                Text(String(name.prefix(1)).uppercased())
                    .font(.system(size: size * 0.45, weight: .semibold))
                    .foregroundStyle(.secondary)
            }
        }
        .frame(width: size, height: size)
        .background(Color.white.opacity(0.95), in: RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
    }
}


/// Bilder, die ein Werkzeug als Daten schickt: im Cache-Ordner sichern, im Ergebnis als „mythos-bild://name“ vermerken.
enum ToolImages {
    static let scheme = "mythos-bild://"

    static var folder: URL {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("werkzeug-bilder", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    static func store(base64: String, mime: String?) -> String? {
        guard let data = Data(base64Encoded: base64.filter { !$0.isWhitespace }), !data.isEmpty else { return nil }
        let ext = (mime ?? "").contains("jpeg") || (mime ?? "").contains("jpg") ? "jpg" : (mime ?? "").contains("webp") ? "webp" : "png"
        let name = UUID().uuidString.lowercased() + "." + ext
        do { try data.write(to: folder.appendingPathComponent(name)) } catch { return nil }
        return scheme + name
    }

    /// „mythos-bild://x.png“ → Datei im Cache (nil, wenn sie auf diesem Gerät nicht liegt).
    static func fileURL(_ ref: String) -> URL? {
        guard ref.hasPrefix(scheme) else { return nil }
        let name = String(ref.dropFirst(scheme.count)).components(separatedBy: CharacterSet(charactersIn: "/\\ \n\"")).first ?? ""
        guard !name.isEmpty else { return nil }
        let url = folder.appendingPathComponent(name)
        return FileManager.default.fileExists(atPath: url.path) ? url : nil
    }
}
