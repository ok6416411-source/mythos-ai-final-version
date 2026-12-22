// Google TV und Android TV (Fernbedienungs-Protokoll v2): Port 6467 zum Koppeln, Port 6466 zum Steuern.
import Foundation

@MainActor
final class GoogleTVPairing: CodePairing {
    let codeLength = 6
    let digitsOnly = false
    private let tv: TV
    private var link: TLSLink?
    private var clientKey = Data()

    init(_ tv: TV) { self.tv = tv }

    func begin() async throws {
        cancel()
        let me = try ClientIdentity.load()
        clientKey = me.publicKey
        let link = TLSLink(host: tv.host, port: 6467, identity: me.identity)
        self.link = link
        try await link.open()
        // Anmelden → Optionen → Einstellungen. Danach zeigt der Fernseher den Code.
        link.send(Self.envelope { $0.message(10) { $0.string(1, "atvremote"); $0.string(2, "Zapper") } })
        try await expect(11, on: link)
        link.send(Self.envelope { $0.message(20) { Self.encoding(&$0, 1); $0.int(3, 1) } })
        try await expect(20, on: link)
        link.send(Self.envelope { $0.message(30) { Self.encoding(&$0, 1); $0.int(2, 1) } })
        try await expect(31, on: link)
    }

    func finish(_ code: String) async throws {
        guard let link, let server = link.serverKey else { throw ZapError.notReachable }
        guard let secret = ClientIdentity.pairingSecret(client: clientKey, server: server, code: code) else { throw ZapError.wrongCode }
        link.send(Self.envelope { $0.message(40) { $0.bytes(1, secret) } })
        do { try await expect(41, on: link) } catch { throw ZapError.wrongCode }
        cancel()
    }

    func cancel() {
        link?.close()
        link = nil
    }

    private static func envelope(_ build: (inout ProtoWriter) -> Void) -> Data {
        ProtoWriter.make { $0.int(1, 2); $0.int(2, 200); build(&$0) }
    }

    /// Code aus sechs Hexadezimal-Zeichen.
    private static func encoding(_ w: inout ProtoWriter, _ field: Int) {
        w.message(field) { $0.int(1, 3); $0.int(2, 6) }
    }

    private func expect(_ field: Int, on link: TLSLink) async throws {
        let watchdog = Task {
            try? await Task.sleep(nanoseconds: 10_000_000_000)
            if !Task.isCancelled { link.close() }
        }
        defer { watchdog.cancel() }
        for await data in link.messages {
            let message = ProtoMessage(data)
            guard message.int(2) == 200 else { throw ZapError("Der Fernseher hat die Kopplung abgelehnt.") }
            if message.has(field) { return }
        }
        throw ZapError.notReachable
    }
}

@MainActor
final class GoogleTVDriver: TVDriver {
    let holdsKeys = true
    /// Der Fernseher meldet sich alle fünf Sekunden. Bleibt er länger still, ist die Leitung tot.
    var isAlive: Bool { connected && Date().timeIntervalSince(lastHeard) < 16 }
    private var connected = false
    private var lastHeard = Date()
    private let tv: TV
    private let events: DriverEvents
    private var link: TLSLink?
    private var ready = Waiter<Void>()
    private var isOn = false
    private var imeCounter = 0
    private var fieldCounter = 0
    private var features = 1 | 2 | 4 | 32 | 64 | 512   // Ping, Tasten, Text, Strom, Lautstärke, Apps

    init(_ tv: TV, _ events: DriverEvents) { self.tv = tv; self.events = events }

    func connect() async throws {
        let link = TLSLink(host: tv.host, port: 6466, identity: try ClientIdentity.load().identity)
        self.link = link
        ready = Waiter<Void>()
        try await link.open()
        Task { [weak self] in
            for await data in link.messages { self?.handle(ProtoMessage(data), link) }
            self?.ended()
        }
        try await ready.wait(8, or: .pairAgain)
        connected = true
    }

    private func ended() {
        ready.finish(.failure(ZapError.pairAgain))
        guard connected else { return }
        connected = false
        events.closed?()
    }

    private func handle(_ m: ProtoMessage, _ link: TLSLink) {
        lastHeard = Date()
        if m.has(1) {
            features &= m.message(1).int(1)
            let active = features
            link.send(ProtoWriter.make {
                $0.message(1) {
                    $0.int(1, active)
                    $0.message(2) { $0.int(3, 1); $0.string(4, "1"); $0.string(5, "atvremote"); $0.string(6, "1.0.0") }
                }
            })
        } else if m.has(2) {
            let active = features
            link.send(ProtoWriter.make { $0.message(2) { $0.int(1, active) } })
        } else if m.has(8) {
            let value = m.message(8).int(1)
            link.send(ProtoWriter.make { $0.message(9) { $0.int(1, value) } })
        } else if m.has(20) {
            let inject = m.message(20)
            imeCounter = inject.message(1).int(1)
            fieldCounter = inject.message(2).int(1)
        } else if m.has(21) {
            if imeCounter == 0 { imeCounter = m.message(21).int(1) }
            if fieldCounter == 0 { fieldCounter = m.message(21).int(2) }
        } else if m.has(22) {
            fieldCounter = m.message(22).message(2).int(1)
        } else if m.has(40) {
            isOn = m.message(40).int(1) != 0
            ready.succeed()
        } else if m.has(50) {
            let v = m.message(50)
            if v.int(6) > 0 { events.volume?(Double(v.int(7)) / Double(v.int(6)), v.int(8) != 0) }
        }
    }

    private func write(_ build: (inout ProtoWriter) -> Void) throws {
        guard isAlive, let link else { throw ZapError.notReachable }
        link.send(ProtoWriter.make(build))
    }

    private static let codes: [RemoteKey: Int] = [
        .up: 19, .down: 20, .left: 21, .right: 22, .ok: 23, .back: 4, .home: 3, .menu: 82,
        .power: 26, .volumeUp: 24, .volumeDown: 25, .mute: 164, .channelUp: 166, .channelDown: 167,
        .playPause: 85, .rewind: 89, .forward: 90, .previous: 88, .next: 87,
        .info: 165, .guide: 172, .input: 178, .settings: 176,
        .red: 183, .green: 184, .yellow: 185, .blue: 186, .enter: 66, .delete: 67,
    ]

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard let code = key.digit.flatMap({ Int($0) }).map({ $0 + 7 }) ?? Self.codes[key] else { throw ZapError.unsupported(key) }
        let direction = phase == .tap ? 3 : phase == .down ? 1 : 2
        try write { $0.message(10) { $0.int(1, code); $0.int(2, direction) } }
        if key == .power { isOn.toggle() }
    }

    func type(_ text: String) async throws {
        let length = text.utf16.count
        let ime = imeCounter, field = fieldCounter
        try write {
            $0.message(21) {
                $0.int(1, ime); $0.int(2, field)
                $0.message(3) { $0.int(1, 1); $0.message(2) { $0.int(1, length); $0.int(2, length); $0.string(3, text) } }
            }
        }
    }

    func launch(_ app: TVApp) async throws {
        guard let id = app.launchID(on: .googleTV) else { throw ZapError.noApp }
        try write { $0.message(90) { $0.string(1, id) } }
    }

    func power(on: Bool) async throws {
        if isOn != on { try await press(.power, .tap) }
    }

    func close() {
        connected = false
        link?.close()
    }
}
