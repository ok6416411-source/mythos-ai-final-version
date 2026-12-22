// Samsung-Fernseher mit Tizen: WebSocket auf Port 8002 (ältere: 8001). Beim ersten Mal fragt der Fernseher nach.
import Foundation

@MainActor
final class SamsungDriver: TVDriver {
    let holdsKeys = true
    var isAlive: Bool { connected && socket?.isOpen == true }
    private var connected = false
    private let tv: TV
    private let events: DriverEvents
    private var socket: JSONSocket?
    private var typing = false

    init(_ tv: TV, _ events: DriverEvents) { self.tv = tv; self.events = events }

    static func info(_ host: String) async -> [String: Any]? {
        guard let answer = try? await LocalNet.request("http://\(host):8001/api/v2/", timeout: 3) else { return nil }
        return LocalNet.object(answer.data)?["device"] as? [String: Any]
    }

    private static func state(_ info: [String: Any]?) -> String? { (info?["PowerState"] as? String)?.lowercased() }

    func connect() async throws {
        guard let info = await Self.info(tv.host) else { throw ZapError.notReachable }
        if let mac = info["wifiMac"] as? String, mac.count >= 12 { events.mac?(mac) }
        let secure = (info["TokenAuthSupport"] as? String ?? "true") == "true"
        let token = Secrets.token(for: tv.id)
        var parts = URLComponents()
        parts.scheme = secure ? "wss" : "ws"
        parts.host = tv.host
        parts.port = secure ? 8002 : 8001
        parts.path = "/api/v2/channels/samsung.remote.control"
        parts.queryItems = [URLQueryItem(name: "name", value: Data("Zapper".utf8).base64EncodedString())]
        if secure, let token { parts.queryItems?.append(URLQueryItem(name: "token", value: token)) }
        guard let url = parts.url else { throw ZapError.notReachable }

        let socket = JSONSocket(url)
        self.socket = socket
        let ready = Waiter<Void>()
        socket.onMessage = { [tv] message in
            switch message["event"] as? String {
            case "ms.channel.connect":
                let data = message["data"] as? [String: Any]
                if let token = data?["token"] as? String { Secrets.setToken(token, for: tv.id) }
                else if let token = data?["token"] as? Int { Secrets.setToken(String(token), for: tv.id) }
                ready.succeed()
            case "ms.channel.unauthorized":
                Secrets.setToken(nil, for: tv.id)
                ready.finish(.failure(ZapError("Der Fernseher hat Zapper abgelehnt. Erlaube Zapper in den Fernseher-Einstellungen unter Allgemein, Externe Geräte, Geräteverbindungs-Manager.")))
            case "ms.channel.timeOut":
                ready.finish(.failure(ZapError("Auf dem Fernseher wurde nichts bestätigt. Versuch es noch einmal und wähle dort „Zulassen“.")))
            default: break
            }
        }
        socket.onClose = { [weak self] in
            ready.finish(.failure(ZapError.notReachable))
            guard let self, self.connected else { return }
            self.connected = false
            self.events.closed?()
        }
        socket.start()
        do {
            try await ready.wait(token == nil ? 40 : 10, or: ZapError("Bitte bestätige Zapper auf dem Fernseher mit „Zulassen“."))
        } catch {
            socket.close()
            throw error
        }
        connected = true
    }

    private static let keys: [RemoteKey: String] = [
        .up: "KEY_UP", .down: "KEY_DOWN", .left: "KEY_LEFT", .right: "KEY_RIGHT", .ok: "KEY_ENTER", .back: "KEY_RETURN",
        .home: "KEY_HOME", .menu: "KEY_MENU", .power: "KEY_POWER", .volumeUp: "KEY_VOLUP", .volumeDown: "KEY_VOLDOWN",
        .mute: "KEY_MUTE", .channelUp: "KEY_CHUP", .channelDown: "KEY_CHDOWN", .rewind: "KEY_REWIND", .forward: "KEY_FF",
        .playPause: "KEY_PLAY_BACK", .info: "KEY_INFO", .guide: "KEY_GUIDE", .input: "KEY_SOURCE", .settings: "KEY_MENU",
        .red: "KEY_RED", .green: "KEY_GREEN", .yellow: "KEY_YELLOW", .blue: "KEY_BLUE", .enter: "KEY_ENTER",
        .previous: "KEY_REWIND", .next: "KEY_FF",
    ]

    private func control(_ params: [String: Any]) async throws {
        guard let socket, isAlive else { throw ZapError.notReachable }
        try await socket.send(["method": "ms.remote.control", "params": params])
    }

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard let name = key.digit.map({ "KEY_\($0)" }) ?? Self.keys[key] else { throw ZapError.unsupported(key) }
        let command = phase == .tap ? "Click" : phase == .down ? "Press" : "Release"
        try await control(["Cmd": command, "DataOfCmd": name, "Option": "false", "TypeOfRemote": "SendRemoteKey"])
    }

    func type(_ text: String) async throws {
        guard let socket, isAlive else { throw ZapError.notReachable }
        if !typing {
            typing = true
            try await socket.send(["method": "ms.channel.emit", "params": ["event": "custom.remote.textReceived", "to": "broadcast"]])
        }
        try await control(["Cmd": Data(text.utf8).base64EncodedString(), "DataOfCmd": "base64", "TypeOfRemote": "SendInputString"])
        try await control(["TypeOfRemote": "SendInputEnd"])
        typing = false
    }

    func launch(_ app: TVApp) async throws {
        guard let id = app.launchID(on: .samsung) else { throw ZapError.noApp }
        let answer = try await LocalNet.request("http://\(tv.host):8001/api/v2/applications/\(id)", method: "POST")
        guard answer.status < 400 else { throw ZapError.noApp }
    }

    func power(on: Bool) async throws {
        let state = Self.state(await Self.info(tv.host))
        if on {
            if state == "on" || (state == nil && isAlive) { return }
        } else if state == "standby" { return }
        try await press(.power, .tap)
    }

    func close() {
        connected = false
        socket?.close()
    }
}
