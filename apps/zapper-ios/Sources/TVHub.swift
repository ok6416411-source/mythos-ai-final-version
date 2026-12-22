// Zentrale: kennt alle Fernseher, hält die Verbindung und schickt Tasten. Oberfläche und Kurzbefehle nutzen dieselbe.
import SwiftUI

@MainActor
final class TVHub: ObservableObject {
    static let shared = TVHub()

    enum Status: Equatable {
        case idle, connecting, connected
        case failed(String, pair: Bool)
    }

    @Published private(set) var tvs: [TV] = []
    @Published private(set) var selectedId: String?
    @Published private(set) var status: Status = .idle
    @Published private(set) var volume: Double?
    @Published private(set) var muted = false
    /// Kurzer Hinweis über der Fernbedienung, z. B. wenn eine Taste nicht ankam.
    @Published var notice: String?

    private var drivers: [String: TVDriver] = [:]
    private var connecting: [String: Task<TVDriver, Error>] = [:]
    private var queues: [String: SendQueue] = [:]
    private var noticeTask: Task<Void, Never>?
    private let store = UserDefaults.standard

    var selected: TV? { tvs.first { $0.id == selectedId } ?? tvs.first }

    private init() {
        if Demo.on {
            if !Demo.screen.hasPrefix("empty") { tvs = Demo.tvs }
            selectedId = tvs.first?.id
            status = tvs.isEmpty ? .idle : .connected
            volume = 0.34
            return
        }
        if let data = store.data(forKey: "tvs"), let list = try? JSONDecoder().decode([TV].self, from: data) { tvs = list }
        selectedId = store.string(forKey: "selected") ?? tvs.first?.id
    }

    // MARK: Liste

    private func save() {
        guard !Demo.on else { return }
        store.set(try? JSONEncoder().encode(tvs), forKey: "tvs")
        store.set(selectedId, forKey: "selected")
    }

    func select(_ tv: TV) {
        guard tv.id != selectedId || status != .connected else { return }
        selectedId = tv.id
        volume = nil
        muted = false
        save()
        connectSelected()
    }

    /// Neuer Fernseher ist gekoppelt (oder ein bekannter neu gekoppelt).
    func add(_ tv: TV) {
        drivers.removeValue(forKey: tv.id)?.close()
        if let i = tvs.firstIndex(where: { $0.id == tv.id }) { tvs[i] = tv } else { tvs.append(tv) }
        selectedId = tv.id
        volume = nil
        save()
        connectSelected()
    }

    func rename(_ tv: TV, _ name: String) {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, let i = tvs.firstIndex(where: { $0.id == tv.id }) else { return }
        tvs[i].name = clean
        save()
    }

    func remove(_ tv: TV) {
        drivers.removeValue(forKey: tv.id)?.close()
        Secrets.setToken(nil, for: tv.id)
        tvs.removeAll { $0.id == tv.id }
        if selectedId == tv.id { selectedId = tvs.first?.id; status = .idle; connectSelected() }
        save()
    }

    // MARK: Verbindung

    /// Beim Öffnen der App und nach dem Wechsel des Fernsehers.
    func connectSelected() {
        guard !Demo.on, let tv = selected else { return }
        Task { _ = try? await driver(for: tv) }
    }

    /// Im Hintergrund kappt iOS offene Leitungen; sauber schließen, beim Zurückkommen neu verbinden.
    func rest() {
        guard !Demo.on else { return }
        drivers.values.forEach { $0.close() }
        drivers = [:]
        status = .idle
    }

    private func driver(for tv: TV) async throws -> TVDriver {
        if Demo.on { return DemoDriver() }
        if let driver = drivers[tv.id], driver.isAlive { return driver }
        if let running = connecting[tv.id] { return try await running.value }
        drivers.removeValue(forKey: tv.id)?.close()
        let task = Task { @MainActor () async throws -> TVDriver in
            let events = DriverEvents()
            events.volume = { [weak self] level, muted in
                guard let self, self.selected?.id == tv.id else { return }
                self.volume = level
                self.muted = muted
            }
            events.closed = { [weak self] in
                guard let self, self.selected?.id == tv.id else { return }
                self.status = .idle
            }
            events.mac = { [weak self] mac in
                guard let self, let i = self.tvs.firstIndex(where: { $0.id == tv.id }), self.tvs[i].mac != mac else { return }
                self.tvs[i].mac = mac
                self.save()
            }
            let driver = makeDriver(tv, events)
            do { try await driver.connect() } catch { driver.close(); throw error }
            return driver
        }
        connecting[tv.id] = task
        show(.connecting, tv)
        defer { connecting[tv.id] = nil }
        do {
            let driver = try await task.value
            drivers[tv.id] = driver
            show(.connected, tv)
            return driver
        } catch {
            show(.failed(error.localizedDescription, pair: (error as? ZapError)?.text == ZapError.pairAgain.text), tv)
            throw error
        }
    }

    private func show(_ new: Status, _ tv: TV) {
        if selected?.id == tv.id { status = new }
    }

    /// Führt etwas auf dem Fernseher aus. War die Leitung eingeschlafen, wird einmal neu verbunden.
    private func run(_ tv: TV, _ work: @escaping @MainActor (TVDriver) async throws -> Void) async throws {
        let queue = queues[tv.id] ?? SendQueue()
        queues[tv.id] = queue
        try await queue.run {
            do {
                try await work(try await self.driver(for: tv))
            } catch let error as ZapError where error.text == ZapError.notReachable.text && self.drivers[tv.id] != nil {
                self.drivers.removeValue(forKey: tv.id)?.close()
                try await work(try await self.driver(for: tv))
            }
        }
    }

    private func target(_ id: String?) throws -> TV {
        if let id, let tv = tvs.first(where: { $0.id == id }) { return tv }
        guard let tv = selected else { throw ZapError("Öffne zuerst Zapper und füge deinen Fernseher hinzu.") }
        return tv
    }

    // MARK: Befehle (auch für Kurzbefehle)

    func press(_ key: RemoteKey, phase: PressPhase = .tap, times: Int = 1, on id: String? = nil) async throws {
        let tv = try target(id)
        for i in 0..<max(1, times) {
            if i > 0 { try await Task.sleep(nanoseconds: 130_000_000) }
            try await run(tv) { try await $0.press(key, phase) }
        }
    }

    func type(_ text: String, on id: String? = nil) async throws {
        guard !text.isEmpty else { return }
        try await run(try target(id)) { try await $0.type(text) }
    }

    func launch(_ app: TVApp, on id: String? = nil) async throws {
        try await run(try target(id)) { try await $0.launch(app) }
    }

    /// on = nil: umschalten.
    func power(_ on: Bool?, on id: String? = nil) async throws {
        let tv = try target(id)
        if let on, !on { return try await run(tv) { try await $0.power(on: false) } }
        if on == nil {
            var reachable = drivers[tv.id]?.isAlive == true
            for port in tv.kind.ports where !reachable { reachable = await LocalNet.isOpen(tv.host, port, timeout: 1) }
            if reachable {
                do { return try await run(tv) { try await $0.press(.power, .tap) } } catch {
                    // Antwortet er doch nicht, ist er im Standby: weiter unten wecken.
                    guard (error as? ZapError)?.text == ZapError.notReachable.text else { throw error }
                }
            }
        }
        // Einschalten: wecken und warten, bis der Fernseher wieder antwortet.
        if tv.kind == .fireTV { await FireTVAPI.wake(tv.host) }
        await LocalNet.wake(tv)
        for attempt in 0..<6 {
            do { return try await run(tv) { try await $0.power(on: true) } } catch {
                guard (error as? ZapError)?.text == ZapError.notReachable.text else { throw error }
                if attempt < 5 {
                    try await Task.sleep(nanoseconds: 1_300_000_000)
                    await LocalNet.wake(tv)
                }
            }
        }
        throw ZapError.wakeFailed
    }

    // MARK: Aus der Oberfläche: abschicken und Fehler kurz zeigen

    func tap(_ key: RemoteKey) { fire { try await self.press(key) } }
    func hold(_ key: RemoteKey, _ phase: PressPhase) { fire { try await self.press(key, phase: phase) } }
    func open(_ app: TVApp) { fire { try await self.launch(app) } }
    func togglePower() { fire { try await self.power(nil) } }
    func send(_ text: String) { fire { try await self.type(text) } }

    var holdsKeys: Bool {
        guard let tv = selected else { return false }
        return drivers[tv.id]?.holdsKeys ?? false
    }

    private func fire(_ work: @escaping @MainActor () async throws -> Void) {
        Task {
            do { try await work() } catch is CancellationError {} catch { show(error.localizedDescription) }
        }
    }

    func show(_ text: String) {
        notice = text
        noticeTask?.cancel()
        noticeTask = Task {
            try? await Task.sleep(nanoseconds: 3_500_000_000)
            if !Task.isCancelled { notice = nil }
        }
    }
}

// MARK: - Vorschau nur für Bildschirmfotos im Simulator (Start-Argument -ZapDemo)

enum Demo {
    static let on = ProcessInfo.processInfo.arguments.contains("-ZapDemo")
    static var screen: String {
        let a = ProcessInfo.processInfo.arguments
        guard let i = a.firstIndex(of: "-ZapScreen"), i + 1 < a.count else { return "remote" }
        return a[i + 1]
    }
    static let tvs = [
        TV(id: "demo1", name: "Wohnzimmer", kind: .samsung, host: "192.168.178.31"),
        TV(id: "demo2", name: "Schlafzimmer", kind: .philips, host: "192.168.178.44"),
        TV(id: "demo3", name: "Fire TV", kind: .fireTV, host: "192.168.178.52"),
    ]
    static let found = [
        FoundTV(host: "192.168.178.31", name: "Samsung QE55", kind: .samsung),
        FoundTV(host: "192.168.178.44", name: "Philips 43PFS6855", kind: .philips),
        FoundTV(host: "192.168.178.52", name: "Fire TV Stick", kind: .fireTV),
        FoundTV(host: "192.168.178.60", name: "BRAVIA Küche", kind: .googleTV),
    ]
}

@MainActor
final class DemoDriver: TVDriver {
    let isAlive = true
    let holdsKeys = false
    func connect() async throws {}
    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {}
    func type(_ text: String) async throws {}
    func launch(_ app: TVApp) async throws {}
    func power(on: Bool) async throws {}
    func close() {}
}
