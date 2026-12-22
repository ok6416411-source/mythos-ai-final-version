// LG-Fernseher mit webOS: WebSocket auf Port 3001 (ältere: 3000), Tasten über eine zweite Leitung.
import Foundation

@MainActor
final class LGDriver: TVDriver {
    let holdsKeys = false
    var isAlive: Bool { connected && socket?.isOpen == true }
    private var connected = false
    private let tv: TV
    private let events: DriverEvents
    private var socket: JSONSocket?
    private var pointer: JSONSocket?
    private var waiting: [String: Waiter<[String: Any]>] = [:]
    private var counter = 0

    init(_ tv: TV, _ events: DriverEvents) { self.tv = tv; self.events = events }

    func connect() async throws {
        do {
            try await open("wss://\(tv.host):3001")
        } catch let error as ZapError where error.text == ZapError.notReachable.text {
            try await open("ws://\(tv.host):3000")
        }
        let answer = try await request("com.webos.service.networkinput/getPointerInputSocket")
        guard let path = answer["socketPath"] as? String, let url = URL(string: path) else { throw ZapError.notReachable }
        let pointer = JSONSocket(url)
        pointer.start()
        self.pointer = pointer
        connected = true
        if let info = try? await request("com.webos.service.connectionmanager/getinfo") {
            let macs = ["wiredInfo", "wifiInfo"].compactMap { (info[$0] as? [String: Any])?["macAddress"] as? String }
            if !macs.isEmpty { events.mac?(macs.joined(separator: ",")) }
        }
        await readVolume()
    }

    private func open(_ address: String) async throws {
        guard let url = URL(string: address) else { throw ZapError.notReachable }
        let socket = JSONSocket(url)
        self.socket = socket
        let known = Secrets.token(for: tv.id)
        let ready = Waiter<Void>()
        var signed = true
        socket.onMessage = { [weak self, weak socket, tv] message in
            let id = message["id"] as? String ?? ""
            let payload = message["payload"] as? [String: Any] ?? [:]
            guard id == "register_0" else {
                self?.waiting.removeValue(forKey: id)?.finish(.success(payload))
                return
            }
            switch message["type"] as? String {
            case "registered":
                if let key = payload["client-key"] as? String { Secrets.setToken(key, for: tv.id) }
                ready.succeed()
            case "error" where signed:
                // Neuere Fernseher lehnen die alte Signatur ab und wollen die Anfrage ohne.
                signed = false
                Task { try? await socket?.send(Self.registration(key: known, signed: false)) }
            case "error":
                ready.finish(.failure(ZapError("Der Fernseher hat Zapper abgelehnt. Bestätige die Anfrage auf dem Bildschirm mit „Ja“.")))
            default: break   // Der Fernseher zeigt gerade die Frage an.
            }
        }
        socket.onClose = { [weak self] in
            ready.finish(.failure(ZapError.notReachable))
            guard let self else { return }
            let open = self.waiting
            self.waiting = [:]
            for w in open.values { w.finish(.failure(ZapError.notReachable)) }
            if self.connected { self.connected = false; self.events.closed?() }
        }
        socket.start()
        try await socket.send(Self.registration(key: known, signed: true))
        do {
            try await ready.wait(known == nil ? 45 : 10, or: ZapError("Bitte bestätige die Anfrage auf dem Fernseher mit „Ja“."))
        } catch {
            socket.close()
            throw error
        }
    }

    private static func registration(key: String?, signed: Bool) -> [String: Any] {
        let basic = [
            "LAUNCH", "LAUNCH_WEBAPP", "APP_TO_APP", "CLOSE", "TEST_OPEN", "TEST_PROTECTED", "CONTROL_AUDIO", "CONTROL_DISPLAY",
            "CONTROL_INPUT_JOYSTICK", "CONTROL_INPUT_MEDIA_RECORDING", "CONTROL_INPUT_MEDIA_PLAYBACK", "CONTROL_INPUT_TV",
            "CONTROL_POWER", "CONTROL_TV_SCREEN", "READ_APP_STATUS", "READ_CURRENT_CHANNEL", "READ_INPUT_DEVICE_LIST",
            "READ_NETWORK_STATE", "READ_RUNNING_APPS", "READ_TV_CHANNEL_LIST", "WRITE_NOTIFICATION_TOAST", "READ_POWER_STATE",
            "READ_COUNTRY_INFO", "CONTROL_INPUT_TEXT", "CONTROL_MOUSE_AND_KEYBOARD", "READ_INSTALLED_APPS", "READ_SETTINGS",
        ]
        let extra = [
            "TEST_SECURE", "CONTROL_INPUT_TEXT", "CONTROL_MOUSE_AND_KEYBOARD", "READ_INSTALLED_APPS", "READ_LGE_SDX",
            "READ_NOTIFICATIONS", "SEARCH", "WRITE_SETTINGS", "WRITE_NOTIFICATION_ALERT", "CONTROL_POWER", "READ_CURRENT_CHANNEL",
            "READ_RUNNING_APPS", "READ_UPDATE_INFO", "UPDATE_FROM_REMOTE_APP", "READ_LGE_TV_INPUT_EVENTS", "READ_TV_CURRENT_TIME",
        ]
        var manifest: [String: Any] = ["appVersion": "1.1", "manifestVersion": 1]
        if signed {
            // LGs öffentliches Test-Manifest, das alle freien Fernbedienungen nutzen; ältere Geräte verlangen es.
            let signature = "eyJhbGdvcml0aG0iOiJSU0EtU0hBMjU2Iiwia2V5SWQiOiJ0ZXN0LXNpZ25pbm"
                + "ctY2VydCIsInNpZ25hdHVyZVZlcnNpb24iOjF9.hrVRgjCwXVvE2OOSpDZ58hR"
                + "+59aFNwYDyjQgKk3auukd7pcegmE2CzPCa0bJ0ZsRAcKkCTJrWo5iDzNhMBWRy"
                + "aMOv5zWSrthlf7G128qvIlpMT0YNY+n/FaOHE73uLrS/g7swl3/qH/BGFG2Hu4"
                + "RlL48eb3lLKqTt2xKHdCs6Cd4RMfJPYnzgvI4BNrFUKsjkcu+WD4OO2A27Pq1n"
                + "50cMchmcaXadJhGrOqH5YmHdOCj5NSHzJYrsW0HPlpuAx/ECMeIZYDh6RMqaFM"
                + "2DXzdKX9NmmyqzJ3o/0lkk/N97gfVRLW5hA29yeAwaCViZNCP8iC9aO0q9fQoj"
                + "oa7NQnAtw=="
            manifest["permissions"] = basic
            manifest["signatures"] = [["signature": signature, "signatureVersion": 1] as [String: Any]]
            manifest["signed"] = [
                "appId": "com.lge.test", "created": "20140509", "vendorId": "com.lge", "serial": "2f930e2d2cfe083771f68e4fe7bb07",
                "localizedAppNames": ["": "LG Remote App", "ko-KR": "리모컨 앱", "zxx-XX": "ЛГ Rэмotэ AПП"],
                "localizedVendorNames": ["": "LG Electronics"],
                "permissions": extra,
            ] as [String: Any]
        } else {
            manifest["permissions"] = Array(Set(basic + extra)).sorted()
        }
        var payload: [String: Any] = ["forcePairing": false, "pairingType": "PROMPT", "manifest": manifest]
        if let key { payload["client-key"] = key }
        return ["type": "register", "id": "register_0", "payload": payload]
    }

    @discardableResult
    private func request(_ uri: String, _ payload: [String: Any] = [:]) async throws -> [String: Any] {
        guard let socket, socket.isOpen else { throw ZapError.notReachable }
        counter += 1
        let id = "zapper_\(counter)"
        let waiter = Waiter<[String: Any]>()
        waiting[id] = waiter
        try await socket.send(["type": "request", "id": id, "uri": "ssap://\(uri)", "payload": payload])
        defer { waiting[id] = nil }
        return try await waiter.wait(6)
    }

    private func readVolume() async {
        guard let answer = try? await request("audio/getVolume") else { return }
        let status = answer["volumeStatus"] as? [String: Any] ?? answer
        guard let level = status["volume"] as? Int else { return }
        let top = status["maxVolume"] as? Int ?? 100
        events.volume?(Double(level) / Double(max(1, top)), (status["muteStatus"] ?? status["muted"]) as? Bool ?? false)
    }

    private static let buttons: [RemoteKey: String] = [
        .up: "UP", .down: "DOWN", .left: "LEFT", .right: "RIGHT", .ok: "ENTER", .back: "BACK", .home: "HOME", .menu: "MENU",
        .volumeUp: "VOLUMEUP", .volumeDown: "VOLUMEDOWN", .mute: "MUTE", .channelUp: "CHANNELUP", .channelDown: "CHANNELDOWN",
        .rewind: "REWIND", .forward: "FASTFORWARD", .previous: "REWIND", .next: "FASTFORWARD", .info: "INFO", .guide: "GUIDE",
        .input: "INPUT_HUB", .settings: "MENU", .red: "RED", .green: "GREEN", .yellow: "YELLOW", .blue: "BLUE", .power: "POWER",
    ]
    private var playing = true

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard phase != .up else { return }
        switch key {
        case .power: return try await power(on: false)
        case .enter: try await request("com.webos.service.ime/sendEnterKey"); return
        case .delete: try await request("com.webos.service.ime/deleteCharacters", ["count": 1]); return
        case .playPause:
            playing.toggle()
            return try await button(playing ? "PLAY" : "PAUSE")
        default: break
        }
        guard let name = key.digit ?? Self.buttons[key] else { throw ZapError.unsupported(key) }
        try await button(name)
        if [.volumeUp, .volumeDown, .mute].contains(key) { await readVolume() }
    }

    private func button(_ name: String) async throws {
        guard let pointer, pointer.isOpen, isAlive else { throw ZapError.notReachable }
        try await pointer.send(text: "type:button\nname:\(name)\n\n")
    }

    func type(_ text: String) async throws {
        try await request("com.webos.service.ime/insertText", ["text": text, "replace": 0])
    }

    func launch(_ app: TVApp) async throws {
        guard let known = app.launchID(on: .lg) else { throw ZapError.noApp }
        var id = known
        if let points = try? await request("com.webos.applicationManager/listLaunchPoints")["launchPoints"] as? [[String: Any]] {
            let match = points.first { $0["id"] as? String == known }
                ?? points.first { ($0["title"] as? String ?? "").localizedCaseInsensitiveContains(app.title) }
            guard let found = match?["id"] as? String else { throw ZapError.noApp }
            id = found
        }
        try await request("com.webos.applicationManager/launch", ["id": id])
    }

    func power(on: Bool) async throws {
        // Einschalten geht bei LG nur über das Netzwerk-Wecken, das erledigt TVHub, sobald hier „nicht erreichbar“ kommt.
        let state = (try? await request("com.webos.service.tvpower/power/getPowerState"))?["state"] as? String ?? "Active"
        let asleep = state.localizedCaseInsensitiveContains("standby") || state.localizedCaseInsensitiveContains("suspend")
        if on || asleep {
            if asleep { throw ZapError.notReachable }
        } else { try await request("system/turnOff") }
    }

    func close() {
        connected = false
        pointer?.close()
        socket?.close()
    }
}
