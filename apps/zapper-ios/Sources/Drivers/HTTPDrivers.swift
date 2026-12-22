// Fernseher, die einfache HTTP-Anfragen verstehen: Fire TV, Roku, Philips und Sony ohne Google TV.
import CryptoKit
import Foundation

/// Gemeinsames für alle Treiber ohne dauerhafte Leitung.
@MainActor
class HTTPDriver {
    let tv: TV
    let events: DriverEvents
    fileprivate(set) var isAlive = false
    let holdsKeys = false
    init(_ tv: TV, _ events: DriverEvents) { self.tv = tv; self.events = events }
    func close() { isAlive = false }

    /// Meldet eine tote Verbindung, damit die App neu verbindet statt ins Leere zu senden.
    func guarded<T>(_ work: () async throws -> T) async throws -> T {
        do { return try await work() } catch {
            if isAlive, (error as? ZapError)?.text == ZapError.notReachable.text { isAlive = false; events.closed?() }
            throw error
        }
    }
}

// MARK: - Fire TV

enum FireTVAPI {
    /// Weckt den Fernbedienungs-Dienst auf dem Fire TV. Ohne das ist Port 8080 oft geschlossen.
    static func wake(_ host: String) async {
        _ = try? await LocalNet.request("http://\(host):8009/apps/FireTVRemote", method: "POST", timeout: 4)
    }

    static func send(_ host: String, _ path: String, token: String?, _ body: [String: Any] = [:]) async throws -> (status: Int, data: Data) {
        var headers = ["X-Api-Key": "0987654321", "Content-Type": "application/json; charset=utf-8", "User-Agent": "okhttp/4.10.0"]
        if let token { headers["X-Client-Token"] = token }
        return try await LocalNet.request("https://\(host):8080/v1/\(path)", method: "POST", headers: headers, json: body)
    }
}

@MainActor
final class FireTVPairing: CodePairing {
    let codeLength = 4
    let digitsOnly = true
    private let tv: TV
    init(_ tv: TV) { self.tv = tv }

    func begin() async throws {
        await FireTVAPI.wake(tv.host)
        // Der Dienst braucht nach dem Wecken einen Moment.
        for attempt in 0..<4 {
            if let answer = try? await FireTVAPI.send(tv.host, "FireTV/pin/display", token: nil, ["friendlyName": "Zapper"]), answer.status == 200 { return }
            if attempt < 3 { try await Task.sleep(nanoseconds: 900_000_000) }
        }
        throw ZapError.notReachable
    }

    func finish(_ code: String) async throws {
        let answer = try await FireTVAPI.send(tv.host, "FireTV/pin/verify", token: nil, ["pin": code])
        guard answer.status == 200, let token = LocalNet.object(answer.data)?["description"] as? String, !token.isEmpty else { throw ZapError.wrongCode }
        Secrets.setToken(token, for: tv.id)
    }

    func cancel() {}
}

final class FireTVDriver: HTTPDriver, TVDriver {
    private static let actions: [RemoteKey: String] = [
        .up: "dpad_up", .down: "dpad_down", .left: "dpad_left", .right: "dpad_right", .ok: "select", .back: "back", .home: "home",
        .menu: "menu", .volumeUp: "volume_up", .volumeDown: "volume_down", .mute: "volume_mute", .enter: "select", .delete: "backspace",
    ]

    func connect() async throws {
        guard Secrets.token(for: tv.id) != nil else { throw ZapError.pairAgain }
        await FireTVAPI.wake(tv.host)
        for _ in 0..<4 {
            if await LocalNet.isOpen(tv.host, 8080, timeout: 1) { isAlive = true; return }
            try await Task.sleep(nanoseconds: 700_000_000)
        }
        throw ZapError.notReachable
    }

    private func send(_ path: String, _ body: [String: Any] = [:]) async throws {
        let answer = try await guarded { try await FireTVAPI.send(tv.host, path, token: Secrets.token(for: tv.id), body) }
        if answer.status == 401 || answer.status == 403 { throw ZapError.pairAgain }
        if answer.status >= 400 { throw ZapError("Das Fire TV hat diese Taste nicht angenommen.") }
    }

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard phase != .up else { return }
        switch key {
        case .power: return try await power(on: false)
        case .playPause: return try await send("media?action=play")
        case .rewind, .previous, .forward, .next:
            let forward = key == .forward || key == .next
            return try await send("media?action=scan", ["direction": forward ? "forward" : "back", "keyAction": ["keyActionType": "keyDown"]])
        default: break
        }
        guard let action = key.digit ?? Self.actions[key] else { throw ZapError.unsupported(key) }
        try await send("FireTV?action=\(action)")
    }

    func type(_ text: String) async throws { try await send("FireTV/keyboard", ["text": text]) }

    func launch(_ app: TVApp) async throws {
        guard let id = app.launchID(on: .fireTV) else { throw ZapError.noApp }
        try await send("FireTV/app/\(id)")
    }

    func power(on: Bool) async throws { try await send(on ? "FireTV?action=home" : "FireTV?action=sleep") }
}

// MARK: - Roku

final class RokuDriver: HTTPDriver, TVDriver {
    private static let keys: [RemoteKey: String] = [
        .up: "Up", .down: "Down", .left: "Left", .right: "Right", .ok: "Select", .back: "Back", .home: "Home", .menu: "Info",
        .info: "Info", .volumeUp: "VolumeUp", .volumeDown: "VolumeDown", .mute: "VolumeMute", .channelUp: "ChannelUp",
        .channelDown: "ChannelDown", .playPause: "Play", .rewind: "Rev", .forward: "Fwd", .previous: "InstantReplay", .next: "Fwd",
        .power: "Power", .enter: "Enter", .delete: "Backspace", .input: "InputHDMI1",
    ]

    static func info(_ host: String) async -> String? {
        guard let answer = try? await LocalNet.request("http://\(host):8060/query/device-info", timeout: 3), answer.status == 200 else { return nil }
        return String(data: answer.data, encoding: .utf8)
    }

    func connect() async throws {
        guard let xml = await Self.info(tv.host) else { throw ZapError.notReachable }
        let macs = ["wifi-mac", "ethernet-mac"].compactMap { XML.value($0, in: xml) }
        if !macs.isEmpty { events.mac?(macs.joined(separator: ",")) }
        isAlive = true
    }

    private func send(_ path: String) async throws {
        let answer = try await guarded { try await LocalNet.request("http://\(tv.host):8060/\(path)", method: "POST") }
        if answer.status == 403 {
            throw ZapError("Der Roku lässt keine Fernbedienungs-Apps zu. Erlaube es dort unter Einstellungen, System, Erweiterte Systemeinstellungen, Steuerung durch mobile Apps.")
        }
        if answer.status >= 400 { throw ZapError("Der Roku hat diese Taste nicht angenommen.") }
    }

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard phase != .up else { return }
        if let digit = key.digit { return try await send("keypress/Lit_\(digit)") }
        guard let name = Self.keys[key] else { throw ZapError.unsupported(key) }
        try await send("keypress/\(name)")
    }

    func type(_ text: String) async throws {
        for character in text {
            let safe = String(character).addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
            try await send("keypress/Lit_\(safe)")
        }
    }

    func launch(_ app: TVApp) async throws {
        guard let id = app.launchID(on: .roku) else { throw ZapError.noApp }
        try await send("launch/\(id)")
    }

    func power(on: Bool) async throws { try await send(on ? "keypress/PowerOn" : "keypress/PowerOff") }
}

enum XML {
    static func value(_ tag: String, in xml: String) -> String? {
        guard let start = xml.range(of: "<\(tag)>"), let end = xml.range(of: "</\(tag)>", range: start.upperBound..<xml.endIndex) else { return nil }
        return String(xml[start.upperBound..<end.lowerBound])
    }

    static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;")
    }
}

// MARK: - Philips (JointSpace)

/// Anmeldung per HTTP-Digest. Der Fernseher vergibt eine Losnummer (nonce), die für mehrere Anfragen gilt.
final class Digest {
    let user: String, password: String
    private var realm = "", nonce = "", opaque: String?, count = 0
    init(user: String, password: String) { self.user = user; self.password = password }

    func learn(_ header: String) {
        func field(_ name: String) -> String? {
            guard let r = header.range(of: "\(name)=\"") else { return nil }
            return header[r.upperBound...].split(separator: "\"", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init)
        }
        realm = field("realm") ?? ""
        nonce = field("nonce") ?? ""
        opaque = field("opaque")
        count = 0
    }

    private func md5(_ s: String) -> String {
        Insecure.MD5.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    func header(method: String, path: String) -> String? {
        guard !nonce.isEmpty else { return nil }
        count += 1
        let nc = String(format: "%08x", count)
        let cnonce = String(format: "%016llx", UInt64.random(in: 0...UInt64.max))
        let who = md5("\(user):\(realm):\(password)")
        let what = md5("\(method):\(path)")
        let response = md5([who, nonce, nc, cnonce, "auth", what].joined(separator: ":"))
        var out = "Digest username=\"\(user)\", realm=\"\(realm)\", nonce=\"\(nonce)\", uri=\"\(path)\", qop=auth, nc=\(nc), cnonce=\"\(cnonce)\", response=\"\(response)\""
        if let opaque { out += ", opaque=\"\(opaque)\"" }
        return out
    }
}

/// Schnittstelle der Philips-Fernseher, mit und ohne Verschlüsselung.
@MainActor
final class PhilipsAPI {
    let host: String
    private(set) var version = 1
    private(set) var secure = false
    var digest: Digest?
    init(_ host: String) { self.host = host }

    /// Fragt den Fernseher, welche Sprache er spricht.
    func detect() async throws {
        for candidate in [6, 5, 1] {
            for (scheme, port) in [("http", 1925), ("https", 1926)] {
                guard let answer = try? await LocalNet.request("\(scheme)://\(host):\(port)/\(candidate)/system", timeout: 3),
                      answer.status == 200, let system = LocalNet.object(answer.data) else { continue }
                version = (system["api_version"] as? [String: Any])?["Major"] as? Int ?? candidate
                let features = (system["featuring"] as? [String: Any])?["systemfeatures"] as? [String: Any]
                let flag = features?["secured_transport"]
                secure = (flag as? Bool) ?? ((flag as? String) == "true") || scheme == "https"
                return
            }
        }
        throw ZapError.notReachable
    }

    func post(_ path: String, _ body: [String: Any]) async throws -> (status: Int, data: Data) {
        let route = "/\(version)/\(path)"
        guard let url = URL(string: "\(secure ? "https" : "http")://\(host):\(secure ? 1926 : 1925)\(route)") else { throw ZapError.notReachable }
        for attempt in 0..<2 {
            var request = URLRequest(url: url, timeoutInterval: 6)
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
            request.setValue("application/json; charset=UTF-8", forHTTPHeaderField: "Content-Type")
            if let header = digest?.header(method: "POST", path: route) { request.setValue(header, forHTTPHeaderField: "Authorization") }
            guard let (data, response) = try? await LocalNet.shared.session.data(for: request), let http = response as? HTTPURLResponse else { throw ZapError.notReachable }
            if http.statusCode == 401, attempt == 0, let digest, let ask = http.value(forHTTPHeaderField: "WWW-Authenticate") {
                digest.learn(ask)
                continue
            }
            return (http.statusCode, data)
        }
        throw ZapError.pairAgain
    }
}

@MainActor
final class PhilipsPairing: CodePairing {
    let codeLength = 4
    let digitsOnly = true
    private let tv: TV
    private let api: PhilipsAPI
    private var device: [String: Any] = [:]
    private var timestamp = 0
    private var key = ""
    /// Fester Schlüssel des Philips-Protokolls (steht in allen freien Philips-Bibliotheken), damit wird der Code unterschrieben.
    private static let shared = Data(base64Encoded: "ZmVay1EQVFOaZhwQ4Kv81ypLAZNczV9sG4KkseXWn1NEk6cXmPKO/MCa9sryslvLCFMnNe4Z4CPXzToowvhHvA==") ?? Data()

    init(_ tv: TV) { self.tv = tv; api = PhilipsAPI(tv.host) }

    func begin() async throws {
        try await api.detect()
        device = ["device_name": "iPhone", "device_os": "Android", "type": "native", "app_id": "zapper", "app_name": "Zapper",
                  "id": (0..<16).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()]
        let answer = try await api.post("pair/request", ["access": ["scope": ["read", "write", "control"]], "device": device])
        guard let o = LocalNet.object(answer.data), o["error_id"] as? String == "SUCCESS", let auth = o["auth_key"] as? String else {
            throw ZapError("Der Philips hat keinen Code gezeigt. Schalte ihn ein und versuch es noch einmal.")
        }
        key = auth
        timestamp = (o["timestamp"] as? Int) ?? Int(o["timestamp"] as? String ?? "") ?? 0
    }

    func finish(_ code: String) async throws {
        guard let id = device["id"] as? String else { throw ZapError.wrongCode }
        var mac = HMAC<Insecure.SHA1>(key: SymmetricKey(data: Self.shared))
        mac.update(data: Data("\(timestamp)".utf8))
        mac.update(data: Data(code.utf8))
        let signature = Data(mac.finalize()).base64EncodedString()
        api.digest = Digest(user: id, password: key)
        let auth: [String: Any] = ["auth_appId": "1", "auth_timestamp": timestamp, "auth_signature": signature, "pin": code]
        let answer = try await api.post("pair/grant", ["auth": auth, "device": device])
        guard LocalNet.object(answer.data)?["error_id"] as? String == "SUCCESS" else { throw ZapError.wrongCode }
        Secrets.setToken("\(id):\(key)", for: tv.id)
    }

    func cancel() {}
}

final class PhilipsDriver: HTTPDriver, TVDriver {
    private lazy var api = PhilipsAPI(tv.host)

    static func needsPairing(_ tv: TV) async throws -> Bool {
        let api = PhilipsAPI(tv.host)
        try await api.detect()
        return api.secure
    }

    private static let keys: [RemoteKey: String] = [
        .up: "CursorUp", .down: "CursorDown", .left: "CursorLeft", .right: "CursorRight", .ok: "Confirm", .back: "Back", .home: "Home",
        .menu: "Options", .settings: "Adjust", .power: "Standby", .volumeUp: "VolumeUp", .volumeDown: "VolumeDown", .mute: "Mute",
        .channelUp: "ChannelStepUp", .channelDown: "ChannelStepDown", .playPause: "PlayPause", .rewind: "Rewind", .forward: "FastForward",
        .previous: "Previous", .next: "Next", .info: "Info", .input: "Source", .guide: "TvGuide", .enter: "Confirm",
        .red: "RedColour", .green: "GreenColour", .yellow: "YellowColour", .blue: "BlueColour",
    ]

    func connect() async throws {
        try await api.detect()
        if api.secure {
            guard let parts = Secrets.token(for: tv.id)?.split(separator: ":", maxSplits: 1).map(String.init), parts.count == 2 else { throw ZapError.pairAgain }
            api.digest = Digest(user: parts[0], password: parts[1])
        }
        isAlive = true
    }

    private func send(_ path: String, _ body: [String: Any]) async throws {
        let answer = try await guarded { try await api.post(path, body) }
        if answer.status == 401 || answer.status == 403 { throw ZapError.pairAgain }
        if answer.status >= 400 { throw ZapError("Der Philips hat diese Taste nicht angenommen.") }
    }

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard phase != .up else { return }
        guard let name = key.digit.map({ "Digit\($0)" }) ?? Self.keys[key] else { throw ZapError.unsupported(key) }
        try await send("input/key", ["key": name])
    }

    func type(_ text: String) async throws { throw ZapError.noText }
    func launch(_ app: TVApp) async throws { throw ZapError.noApp }

    func power(on: Bool) async throws {
        if api.version >= 6 { try await send("powerstate", ["powerstate": on ? "On" : "Standby"]) } else { try await press(.power, .tap) }
    }
}

// MARK: - Sony Bravia

enum SonyAPI {
    struct Answer { let status: Int; let object: [String: Any]; let cookie: String? }

    static func call(_ host: String, _ service: String, _ method: String, _ params: [Any] = [], headers: [String: String] = [:]) async throws -> Answer {
        guard let url = URL(string: "http://\(host)/sony/\(service)") else { throw ZapError.notReachable }
        var request = URLRequest(url: url, timeoutInterval: 6)
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.httpBody = try JSONSerialization.data(withJSONObject: ["method": method, "params": params, "id": 1, "version": "1.0"] as [String: Any])
        request.setValue("application/json; charset=UTF-8", forHTTPHeaderField: "Content-Type")
        for (k, v) in headers { request.setValue(v, forHTTPHeaderField: k) }
        guard let (data, response) = try? await LocalNet.shared.session.data(for: request), let http = response as? HTTPURLResponse else { throw ZapError.notReachable }
        let cookie = http.value(forHTTPHeaderField: "Set-Cookie")?.split(separator: ";").first { $0.contains("auth=") }
            .map { $0.trimmingCharacters(in: .whitespaces) }
        return Answer(status: http.statusCode, object: LocalNet.object(data) ?? [:], cookie: cookie)
    }

    static func register(_ host: String, id: String, headers: [String: String]) async throws -> Answer {
        try await call(host, "accessControl", "actRegister",
                       [["clientid": id, "nickname": "Zapper", "level": "private"], [["value": "yes", "function": "WOL"]]], headers: headers)
    }
}

@MainActor
final class SonyPairing: CodePairing {
    let codeLength = 4
    let digitsOnly = true
    private let tv: TV
    init(_ tv: TV) { self.tv = tv }

    func begin() async throws {
        // Mit „0000“ zeigt der Fernseher seinen echten Code an.
        let basic = "Basic " + Data(":0000".utf8).base64EncodedString()
        let answer = try await SonyAPI.register(tv.host, id: "zapper-\(tv.id)", headers: ["Authorization": basic])
        if answer.status == 404 { throw ZapError("Dieser Sony lässt sich so nicht steuern. Schalte in seinen Netzwerk-Einstellungen „Fernstart“ und die Gerätesteuerung ein.") }
    }

    func finish(_ code: String) async throws {
        let basic = "Basic " + Data(":\(code)".utf8).base64EncodedString()
        let answer = try await SonyAPI.register(tv.host, id: "zapper-\(tv.id)", headers: ["Authorization": basic])
        guard answer.status == 200, let cookie = answer.cookie else { throw ZapError.wrongCode }
        Secrets.setToken(cookie, for: tv.id)
    }

    func cancel() {}
}

final class SonyDriver: HTTPDriver, TVDriver {
    private var cookie = ""
    private var codes: [String: String] = [:]
    private static let names: [RemoteKey: [String]] = [
        .up: ["Up"], .down: ["Down"], .left: ["Left"], .right: ["Right"], .ok: ["Confirm", "DpadCenter"], .back: ["Return"], .home: ["Home"],
        .menu: ["Options", "ActionMenu"], .settings: ["ActionMenu", "Options"], .power: ["TvPower", "PowerOff"],
        .volumeUp: ["VolumeUp"], .volumeDown: ["VolumeDown"], .mute: ["Mute"], .channelUp: ["ChannelUp"], .channelDown: ["ChannelDown"],
        .playPause: ["Play"], .rewind: ["Rewind"], .forward: ["Forward"], .previous: ["Prev"], .next: ["Next"], .info: ["Display"],
        .guide: ["EPG", "GGuide"], .input: ["Input"], .enter: ["Confirm"], .red: ["Red"], .green: ["Green"], .yellow: ["Yellow"], .blue: ["Blue"],
    ]

    func connect() async throws {
        guard let saved = Secrets.token(for: tv.id) else { throw ZapError.pairAgain }
        cookie = saved
        // Die Anmeldung läuft nach zwei Wochen ab; so bleibt sie frisch.
        let renewed = try await SonyAPI.register(tv.host, id: "zapper-\(tv.id)", headers: ["Cookie": saved])
        if renewed.status == 401 || renewed.status == 403 { throw ZapError.pairAgain }
        if let fresh = renewed.cookie { cookie = fresh; Secrets.setToken(fresh, for: tv.id) }
        let answer = try await SonyAPI.call(tv.host, "system", "getRemoteControllerInfo", headers: ["Cookie": cookie])
        for entry in (answer.object["result"] as? [Any])?.compactMap({ $0 as? [[String: Any]] }).first ?? [] {
            if let name = entry["name"] as? String, let value = entry["value"] as? String { codes[name] = value }
        }
        guard !codes.isEmpty else { throw ZapError.pairAgain }
        isAlive = true
    }

    private func ircc(_ code: String) async throws {
        let body = "<s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:X_SendIRCC xmlns:u=\"urn:schemas-sony-com:service:IRCC:1\"><IRCCCode>\(code)</IRCCCode></u:X_SendIRCC></s:Body></s:Envelope>"
        // Je nach Modell heißt die Adresse „ircc“ oder „IRCC“.
        for path in ["ircc", "IRCC"] {
            let status = try await guarded { () async throws -> Int in
                guard let url = URL(string: "http://\(tv.host)/sony/\(path)") else { throw ZapError.notReachable }
                var request = URLRequest(url: url, timeoutInterval: 6)
                request.httpMethod = "POST"
                request.httpShouldHandleCookies = false
                request.httpBody = Data(body.utf8)
                request.setValue("text/xml; charset=UTF-8", forHTTPHeaderField: "Content-Type")
                request.setValue("\"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC\"", forHTTPHeaderField: "SOAPACTION")
                request.setValue(cookie, forHTTPHeaderField: "Cookie")
                guard let (_, response) = try? await LocalNet.shared.session.data(for: request) else { throw ZapError.notReachable }
                return (response as? HTTPURLResponse)?.statusCode ?? 0
            }
            if status == 404 { continue }
            if status == 401 || status == 403 { throw ZapError.pairAgain }
            if status >= 400 { throw ZapError("Der Sony hat diese Taste nicht angenommen.") }
            return
        }
        throw ZapError("Der Sony hat diese Taste nicht angenommen.")
    }

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard phase != .up else { return }
        let names = key.digit.map { ["Num\($0)"] } ?? Self.names[key] ?? []
        guard let code = names.compactMap({ codes[$0] }).first else { throw ZapError.unsupported(key) }
        try await ircc(code)
    }

    func type(_ text: String) async throws {
        let answer = try await guarded { try await SonyAPI.call(tv.host, "appControl", "setTextForm", [text], headers: ["Cookie": cookie]) }
        if answer.object["error"] != nil { throw ZapError("Öffne zuerst ein Textfeld auf dem Fernseher.") }
    }

    func launch(_ app: TVApp) async throws {
        let list = try await guarded { try await SonyAPI.call(tv.host, "appControl", "getApplicationList", headers: ["Cookie": cookie]) }
        let apps = (list.object["result"] as? [Any])?.first as? [[String: Any]] ?? []
        guard let uri = apps.first(where: { ($0["title"] as? String ?? "").localizedCaseInsensitiveContains(app.title) })?["uri"] as? String else { throw ZapError.noApp }
        _ = try await SonyAPI.call(tv.host, "appControl", "setActiveApp", [["uri": uri]], headers: ["Cookie": cookie])
    }

    func power(on: Bool) async throws {
        _ = try await guarded { try await SonyAPI.call(tv.host, "system", "setPowerStatus", [["status": on]], headers: ["Cookie": cookie]) }
    }
}
