// Direkte Verbindung zum Mythos-Backend (Supabase): Anmeldung, Datenbank (PostgREST) und
// Server-Funktionen mit Streaming. Kein eingebettetes Web, keine weiteren Bibliotheken.
import AuthenticationServices
import CryptoKit
import Foundation

struct APIError: LocalizedError {
    let message: String
    var status: Int = 0
    var errorDescription: String? { message }
}

struct AuthSession: Codable, Equatable {
    var accessToken: String
    var refreshToken: String
    var expiresAt: Date
    var userId: String
    var email: String
}

@MainActor
final class Backend: ObservableObject {
    static let shared = Backend()

    @Published private(set) var session: AuthSession?
    private var refreshTask: Task<AuthSession, Error>?
    private let keychainKey = "session"

    private init() {
        if Demo.on { session = Demo.session; return }
        if let data = Keychain.get(keychainKey), let saved = try? JSONDecoder().decode(AuthSession.self, from: data) {
            session = saved
        }
    }

    // MARK: Anmeldung

    /// Öffentlicher Web-Schlüssel des Firebase-Projekts; nil = Firebase ist auf dem Server nicht eingerichtet.
    @Published private(set) var firebaseKey: String?
    /// Kennung dieser App bei Google; damit öffnet sich Google direkt. nil = Umweg über die Website.
    private var googleClient: String?
    /// Eigene Kennung für Gmail, Kalender und Drive (bei Google als KI-Agent markiert). nil = noch nicht freigeschaltet.
    @Published private(set) var googleAgent: String?

    /// Öffentliche Kennung von Mythos bei GitHub (Anmeldung per Kurz-Code). nil = noch nicht eingerichtet, dann bleibt der Token.
    @Published private(set) var githubClient: String?

    func loadLoginConfig() async {
        guard firebaseKey == nil || githubClient == nil, !Demo.on else { return }
        var req = URLRequest(url: Config.api("/functions/v1/firebase-login"))
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        req.timeoutInterval = 12
        guard let (data, _) = try? await URLSession.shared.data(for: req),
              let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let config = json["firebase"] as? [String: Any], let key = config["apiKey"] as? String else { return }
        googleClient = config["iosClientId"] as? String
        googleAgent = config["googleAgentClientId"] as? String
        githubClient = config["githubClientId"] as? String
        firebaseKey = key
    }

    /// Google direkt öffnen (ein Tipp). Ohne eingerichtete Kennung geht es wie bisher über die Website.
    func signInWithGoogle() async throws {
        await loadLoginConfig()
        guard let key = firebaseKey, let client = googleClient else { return try await signInOnWeb() }
        guard let google = try await googleTokens(client: client, scope: "openid email profile", prompt: "select_account") else { return }
        let failed = APIError(message: "Die Anmeldung mit Google hat nicht geklappt. Bitte versuch es noch einmal.")
        guard let proof = google["id_token"] as? String else { throw failed }
        let answer = try await postJSON("https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=\(key)", type: "application/json",
            body: try JSONSerialization.data(withJSONObject: ["postBody": "id_token=\(proof)&providerId=google.com", "requestUri": "http://localhost", "returnSecureToken": true] as [String: Any]))
        guard let idToken = answer["idToken"] as? String else { throw failed }
        try await openMythos(idToken: idToken)
    }

    /// Google direkt fragen (PKCE, ohne Geheimnis in der App). nil = vom Nutzer abgebrochen.
    func googleTokens(client: String, scope: String, prompt: String) async throws -> [String: Any]? {
        let scheme = client.split(separator: ".").reversed().joined(separator: ".")
        let redirect = scheme + ":/oauth2redirect"
        let state = ConnectorStore.random(24), verifier = ConnectorStore.random(48)
        var page = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        page.queryItems = [
            URLQueryItem(name: "client_id", value: client), URLQueryItem(name: "redirect_uri", value: redirect),
            URLQueryItem(name: "response_type", value: "code"), URLQueryItem(name: "scope", value: scope),
            URLQueryItem(name: "code_challenge", value: Data(SHA256.hash(data: Data(verifier.utf8))).base64URL),
            URLQueryItem(name: "code_challenge_method", value: "S256"), URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "prompt", value: prompt),
        ]
        let callback: URL
        do { callback = try await WebLogin.shared.open(page.url!, scheme: scheme) }
        catch let e as ASWebAuthenticationSessionError where e.code == .canceledLogin { return nil }
        let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let value = { (name: String) in items.first { $0.name == name }?.value ?? "" }
        if value("error") == "access_denied" { return nil }
        guard value("state") == state, !value("code").isEmpty else {
            throw APIError(message: "Die Anmeldung mit Google hat nicht geklappt. Bitte versuch es noch einmal.")
        }
        var form = URLComponents()
        form.queryItems = [
            URLQueryItem(name: "client_id", value: client), URLQueryItem(name: "code", value: value("code")),
            URLQueryItem(name: "code_verifier", value: verifier), URLQueryItem(name: "redirect_uri", value: redirect),
            URLQueryItem(name: "grant_type", value: "authorization_code"),
        ]
        let body = (form.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B")
        return try await postJSON("https://oauth2.googleapis.com/token", type: "application/x-www-form-urlencoded", body: Data(body.utf8))
    }

    private func postJSON(_ url: String, type: String, body: Data) async throws -> [String: Any] {
        var req = URLRequest(url: URL(string: url)!)
        req.httpMethod = "POST"
        req.setValue(type, forHTTPHeaderField: "Content-Type")
        req.httpBody = body
        req.timeoutInterval = 20
        let (data, _) = try await Self.load(req)
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
    }

    /// Firebase-Nachweis gegen das Mythos-Konto tauschen.
    private func openMythos(idToken: String) async throws {
        let answer = try await authRequest("/functions/v1/firebase-login", body: ["idToken": idToken])
        guard let hash = answer["token_hash"] as? String else { throw APIError(message: "Unerwartete Antwort vom Server.") }
        try await openAccount(hash: hash)
    }

    /// Anmeldung im sicheren iOS-Fenster (Google oder neues Konto). Der Zufallswert stellt sicher, dass die Antwort zu diesem Versuch gehört.
    func signInOnWeb(signup: Bool = false) async throws {
        let state = ConnectorStore.random(24)
        let page = Config.page("/auth?app=ios&state=\(state)" + (signup ? "&mode=signup" : ""))
        let callback: URL
        do { callback = try await WebLogin.shared.open(page) }
        catch let e as ASWebAuthenticationSessionError where e.code == .canceledLogin { return }
        let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let value = { (name: String) in items.first { $0.name == name }?.value ?? "" }
        guard callback.host == "login", value("state") == state, !value("token_hash").isEmpty else {
            throw APIError(message: "Die Anmeldung konnte nicht abgeschlossen werden. Bitte versuch es noch einmal.")
        }
        try await openAccount(hash: value("token_hash"))
    }

    private func openAccount(hash: String) async throws {
        let json = try await authRequest("/auth/v1/verify", body: ["type": "magiclink", "token_hash": hash])
        store(try parseSession(json))
    }

    /// E-Mail und Passwort bei Firebase prüfen, danach das Mythos-Konto öffnen.
    private func firebaseSignIn(key: String, email: String, password: String) async throws {
        var req = URLRequest(url: URL(string: "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=\(key)")!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["email": email, "password": password, "returnSecureToken": true])
        req.timeoutInterval = 20
        let (data, _) = try await Self.load(req)
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        guard let idToken = json["idToken"] as? String else {
            let code = ((json["error"] as? [String: Any])?["message"] as? String) ?? ""
            if code.hasPrefix("TOO_MANY") { throw APIError(message: "Zu viele Versuche. Bitte warte kurz und probier es dann nochmal.") }
            if code.hasPrefix("USER_DISABLED") { throw APIError(message: "Dieses Konto ist gesperrt.") }
            if code.hasPrefix("OPERATION_NOT_ALLOWED") || code.hasPrefix("PASSWORD_LOGIN_DISABLED") { throw APIError(message: "Die Anmeldung mit Passwort ist ausgeschaltet. Nimm „Weiter mit Google“.") }
            throw APIError(message: "E-Mail oder Passwort stimmt nicht.", status: 400)
        }
        try await openMythos(idToken: idToken)
    }

    func signIn(email: String, password: String) async throws {
        await loadLoginConfig()
        if let key = firebaseKey { return try await firebaseSignIn(key: key, email: email, password: password) }
        let json = try await authRequest("/auth/v1/token?grant_type=password", body: ["email": email, "password": password])
        store(try parseSession(json))
    }

    func signOut() async {
        if let token = session?.accessToken {
            var req = URLRequest(url: Config.api("/auth/v1/logout"))
            req.httpMethod = "POST"
            req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            req.timeoutInterval = 8
            _ = try? await URLSession.shared.data(for: req)
        }
        store(nil)
    }

    /// Gültiges Zugriffs-Token; erneuert es rechtzeitig. Gleichzeitige Aufrufe teilen sich eine Erneuerung.
    func accessToken() async throws -> String {
        guard let current = session else { throw APIError(message: "Bitte melde dich an.", status: 401) }
        if current.expiresAt.timeIntervalSinceNow > 60 { return current.accessToken }
        return try await refresh().accessToken
    }

    @discardableResult
    private func refresh() async throws -> AuthSession {
        if let running = refreshTask { return try await running.value }
        guard let token = session?.refreshToken else { throw APIError(message: "Bitte melde dich an.", status: 401) }
        let task = Task { () throws -> AuthSession in
            let json = try await self.authRequest("/auth/v1/token?grant_type=refresh_token", body: ["refresh_token": token])
            return try self.parseSession(json)
        }
        refreshTask = task
        defer { refreshTask = nil }
        do {
            let fresh = try await task.value
            store(fresh)
            return fresh
        } catch let error as APIError where error.status == 400 || error.status == 401 {
            store(nil)
            throw APIError(message: "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an.", status: 401)
        }
    }

    private func store(_ value: AuthSession?) {
        session = value
        if value == nil { ChatCache.clear() }
        Keychain.set(value.flatMap { try? JSONEncoder().encode($0) }, for: keychainKey)
    }

    private func authRequest(_ path: String, body: [String: String]) async throws -> [String: Any] {
        var req = URLRequest(url: Config.api(path))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        req.timeoutInterval = 20
        let (data, response) = try await Self.load(req)
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let code = (json["error_code"] as? String) ?? (json["error"] as? String) ?? ""
            // Unsere eigene Anmelde-Funktion antwortet schon mit einem fertigen Satz.
            if path.hasPrefix("/functions/"), let ready = json["error"] as? String { throw APIError(message: ready, status: status) }
            let text = (json["msg"] as? String) ?? (json["error_description"] as? String) ?? ""
            throw APIError(message: Self.authMessage(code: code, text: text, status: status), status: status)
        }
        return json
    }

    private func parseSession(_ json: [String: Any]) throws -> AuthSession {
        guard let access = json["access_token"] as? String, let refresh = json["refresh_token"] as? String,
              let user = json["user"] as? [String: Any], let id = user["id"] as? String else {
            throw APIError(message: "Unerwartete Antwort vom Server.")
        }
        let expiresIn = (json["expires_in"] as? Double) ?? 3600
        return AuthSession(accessToken: access, refreshToken: refresh, expiresAt: Date().addingTimeInterval(expiresIn),
                           userId: id, email: (user["email"] as? String) ?? "")
    }

    private static func authMessage(code: String, text: String, status: Int) -> String {
        let all = (code + " " + text).lowercased()
        if all.contains("invalid_credentials") || all.contains("invalid login") || all.contains("credentials") {
            return "E-Mail oder Passwort stimmt nicht."
        }
        if all.contains("email_not_confirmed") || all.contains("not confirmed") { return "Bitte bestätige zuerst deine E-Mail-Adresse." }
        if all.contains("refresh") || all.contains("session") { return "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an." }
        if status == 429 { return "Zu viele Versuche. Bitte warte einen Moment." }
        if status >= 500 { return "Der Server hat gerade ein Problem. Bitte versuch es gleich noch einmal." }
        return text.isEmpty ? "Anmeldung fehlgeschlagen (\(status))." : text
    }

    // MARK: Datenbank

    func rest(_ path: String, method: String = "GET", json: Any? = nil, prefer: String? = nil) async throws -> Data {
        if Demo.on { throw APIError(message: "Vorschau") }
        var req = URLRequest(url: Config.api("/rest/v1/" + path))
        req.httpMethod = method
        req.timeoutInterval = 20
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(try await accessToken())", forHTTPHeaderField: "Authorization")
        if let json {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: json)
        }
        if let prefer { req.setValue(prefer, forHTTPHeaderField: "Prefer") }
        let (data, response) = try await Self.load(req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 {
            try await refresh()
            return try await rest(path, method: method, json: json, prefer: prefer)
        }
        guard (200..<300).contains(status) else {
            throw APIError(message: status >= 500 ? "Der Server ist gerade nicht erreichbar." : "Anfrage fehlgeschlagen (\(status)).", status: status)
        }
        return data
    }

    // MARK: Server-Funktionen (Streaming)

    func stream(function: String, body: [String: Any]) async throws -> (URLSession.AsyncBytes, HTTPURLResponse) {
        if Demo.on { throw APIError(message: "Vorschau") }
        var req = URLRequest(url: Config.api("/functions/v1/" + function))
        req.httpMethod = "POST"
        // Zählt nur, solange gar nichts kommt (auch kein Lebenszeichen).
        req.timeoutInterval = 75
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(try await accessToken())", forHTTPHeaderField: "Authorization")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (bytes, response) = try await URLSession.shared.bytes(for: req)
        guard let http = response as? HTTPURLResponse else { throw APIError(message: "Keine Antwort vom Server.") }
        return (bytes, http)
    }

    /// Server-Funktion ohne Streaming aufrufen (Vorschläge, Titel, Erinnerungen …). Antwort als JSON.
    func call(_ function: String, _ body: [String: Any], timeout: TimeInterval = 30) async throws -> [String: Any] {
        if Demo.on {
            if function == "cli-auth" { return ["tokens": ["tier": "pro", "usage": ["hour": 12_400.0, "week": 310_000.0, "month": 1_240_000.0], "limits": ["hour": 200_000.0, "week": 2_000_000.0, "month": 6_000_000.0]]] }
            throw APIError(message: "Vorschau")
        }
        var req = URLRequest(url: Config.api("/functions/v1/" + function))
        req.httpMethod = "POST"
        req.timeoutInterval = timeout
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(try await accessToken())", forHTTPHeaderField: "Authorization")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await Self.load(req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        guard (200..<300).contains(status) else {
            throw APIError(message: (json["error"] as? String) ?? "Anfrage fehlgeschlagen (\(status)).", status: status)
        }
        return json
    }

    /// Text als MP3 von der Mythos-Stimme (Fish Audio über die Server-Funktion „tts“).
    /// Seite öffentlich teilen: Adresse, die jeder ohne Anmeldung im Browser öffnen kann.
    func shareLink(name: String, content: String, title: String, prompt: String) async throws -> URL {
        let r = try await call("labs", ["kind": "share_create", "name": name, "content": content, "title": title, "prompt": prompt], timeout: 60)
        guard let id = (r["id"] as? String) ?? (r["id"] as? NSNumber)?.stringValue else { throw APIError(message: (r["error"] as? String) ?? "Der Server hat keinen Link geliefert.") }
        return Config.site.appendingPathComponent("s").appendingPathComponent(id)
    }

    func speech(text: String, voice: String, language: String? = nil) async throws -> Data {
        if Demo.on { throw APIError(message: "Vorschau") }
        var req = URLRequest(url: Config.api("/functions/v1/tts"))
        req.httpMethod = "POST"
        req.timeoutInterval = 60
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(try await accessToken())", forHTTPHeaderField: "Authorization")
        var payload: [String: Any] = ["text": text, "voice": voice]
        if let language { payload["language"] = language }
        req.httpBody = try JSONSerialization.data(withJSONObject: payload)
        let (data, response) = try await Self.load(req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let type = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type") ?? ""
        guard (200..<300).contains(status), type.contains("audio"), data.count > 200 else {
            let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
            throw APIError(message: (json["error"] as? String) ?? "Stimme nicht erreichbar (\(status)).", status: status)
        }
        return data
    }

    /// Netzwerkfehler auf Deutsch.
    static func load(_ req: URLRequest) async throws -> (Data, URLResponse) {
        do { return try await URLSession.shared.data(for: req) }
        catch let error as URLError { throw APIError(message: offlineText(error)) }
    }

    static func offlineText(_ error: URLError) -> String {
        switch error.code {
        case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed: return "Keine Internetverbindung."
        case .timedOut: return "Der Server antwortet nicht. Bitte versuch es noch einmal."
        case .cancelled: return "Abgebrochen."
        default: return "Verbindung fehlgeschlagen."
        }
    }
}
