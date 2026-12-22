// Fernseher im WLAN finden: erst über Bonjour, dann die Nachbarn der Reihe nach fragen.
import Foundation
import Network

struct FoundTV: Identifiable, Equatable, Sendable {
    let host: String
    var name: String
    let kind: TVKind
    var id: String { host }
}

@MainActor
final class Discovery: ObservableObject {
    @Published private(set) var found: [FoundTV] = []
    @Published private(set) var searching = false
    /// Der Nutzer hat den Zugriff auf das lokale Netzwerk abgelehnt.
    @Published private(set) var denied = false

    private var browsers: [NWBrowser] = []
    private var scan: Task<Void, Never>?
    private var checked: Set<String> = []

    func start() {
        guard scan == nil else { return }
        if Demo.on { found = Demo.found; searching = true; return }
        searching = true
        for type in ["_androidtvremote2._tcp", "_googlecast._tcp", "_airplay._tcp", "_amzn-wplay._tcp"] { browse(type) }
        scan = Task { [weak self] in
            while !Task.isCancelled {
                await self?.sweep()
                // Beim ersten Mal fragt iOS erst nach der Erlaubnis, deshalb wird weiter gesucht.
                try? await Task.sleep(nanoseconds: 3_000_000_000)
                self?.checked = []
            }
        }
    }

    func stop() {
        scan?.cancel()
        scan = nil
        browsers.forEach { $0.cancel() }
        browsers = []
        searching = false
    }

    // MARK: Bonjour

    private func browse(_ type: String) {
        let browser = NWBrowser(for: .bonjourWithTXTRecord(type: type, domain: nil), using: NWParameters())
        browser.browseResultsChangedHandler = { [weak self] results, _ in
            for result in results {
                guard case .service(let service, _, _, _) = result.endpoint else { continue }
                var name = service
                if case .bonjour(let txt) = result.metadata {
                    if let friendly = txt["fn"] ?? txt["n"], !friendly.isEmpty { name = friendly }
                }
                let endpoint = result.endpoint
                Task { [weak self] in
                    guard let host = await Self.resolve(endpoint) else { return }
                    await self?.check(host, name: name)
                }
            }
        }
        browser.stateUpdateHandler = { [weak self] state in
            var refused = false
            if case .waiting(let error) = state, case .dns(let code) = error, code == -65570 { refused = true }
            Task { @MainActor [weak self] in self?.denied = refused }
        }
        browser.start(queue: .main)
        browsers.append(browser)
    }

    /// Aus dem Bonjour-Namen die IP-Adresse machen.
    private nonisolated static func resolve(_ endpoint: NWEndpoint) async -> String? {
        let parameters = NWParameters.tcp
        if let ip = parameters.defaultProtocolStack.internetProtocol as? NWProtocolIP.Options { ip.version = .v4 }
        let connection = NWConnection(to: endpoint, using: parameters)
        let queue = DispatchQueue(label: "zapper.resolve")
        return await withCheckedContinuation { (c: CheckedContinuation<String?, Never>) in
            var finished = false
            func finish(_ host: String?) {
                guard !finished else { return }
                finished = true
                connection.stateUpdateHandler = nil
                connection.cancel()
                c.resume(returning: host)
            }
            queue.async {
                connection.stateUpdateHandler = { state in
                    switch state {
                    case .ready:
                        if case .hostPort(let host, _) = connection.currentPath?.remoteEndpoint {
                            finish("\(host)".split(separator: "%").first.map(String.init))
                        } else { finish(nil) }
                    case .failed, .cancelled: finish(nil)
                    default: break
                    }
                }
                connection.start(queue: queue)
                queue.asyncAfter(deadline: .now() + 4) { finish(nil) }
            }
        }
    }

    // MARK: Nachbarn absuchen

    private nonisolated static let ports: [UInt16] = [6466, 8001, 3001, 8060, 1925, 1926, 55000, 8009]

    private func sweep() async {
        guard let own = LocalNet.wifiAddress(), LocalNet.isPrivate(own) else { return }
        let prefix = own.split(separator: ".").prefix(3).joined(separator: ".")
        let hosts = (1...254).map { "\(prefix).\($0)" }.filter { $0 != own }
        await withTaskGroup(of: String?.self) { group in
            var next = hosts.makeIterator()
            func more() {
                guard !Task.isCancelled, let host = next.next() else { return }
                group.addTask { await Self.answers(host) ? host : nil }
            }
            // Höchstens 18 Geräte gleichzeitig, sonst gehen iOS die Verbindungen aus.
            for _ in 0..<18 { more() }
            for await host in group {
                if let host { Task { await check(host, name: nil) } }
                more()
            }
        }
    }

    private nonisolated static func answers(_ host: String) async -> Bool {
        await withTaskGroup(of: Bool.self) { group in
            for port in ports { group.addTask { await LocalNet.isOpen(host, port, timeout: 0.6) } }
            var any = false
            for await open in group where open { any = true }
            return any
        }
    }

    private func check(_ host: String, name: String?) async {
        if let i = found.firstIndex(where: { $0.host == host }) {
            // Bonjour kennt oft den schöneren Namen.
            if let name, found[i].name == found[i].kind.title { found[i].name = name }
            return
        }
        guard !checked.contains(host) else { return }
        checked.insert(host)
        guard let tv = await Self.identify(host, name: name), !found.contains(where: { $0.host == host }) else { return }
        found.append(tv)
        found.sort { $0.name.localizedCompare($1.name) == .orderedAscending }
    }

    /// Welche Marke steckt hinter dieser Adresse?
    static func identify(_ host: String, name: String?) async -> FoundTV? {
        func make(_ kind: TVKind, _ own: String?) -> FoundTV {
            let title = [own, name].compactMap { $0?.trimmingCharacters(in: .whitespaces) }.first { !$0.isEmpty }
            return FoundTV(host: host, name: title ?? kind.title, kind: kind)
        }
        if await LocalNet.isOpen(host, 8001), let info = await SamsungDriver.info(host), info["modelName"] != nil {
            return make(.samsung, (info["name"] as? String)?.replacingOccurrences(of: "[TV] ", with: ""))
        }
        if await LocalNet.isOpen(host, 8060), let xml = await RokuDriver.info(host) {
            return make(.roku, XML.value("user-device-name", in: xml) ?? XML.value("friendly-device-name", in: xml))
        }
        if await LocalNet.isOpen(host, 8009),
           let answer = try? await LocalNet.request("http://\(host):8009/apps/FireTVRemote", timeout: 3), answer.status == 200 {
            return make(.fireTV, nil)
        }
        if await LocalNet.isOpen(host, 6466) {
            var own: String?
            if let answer = try? await LocalNet.request("http://\(host):8008/setup/eureka_info?params=name", timeout: 2) {
                own = LocalNet.object(answer.data)?["name"] as? String
            }
            return make(.googleTV, own)
        }
        if await LocalNet.isOpen(host, 3001), await LocalNet.isOpen(host, 3000) { return make(.lg, nil) }
        let open = await LocalNet.isOpen(host, 1925)
        if open {
            let api = PhilipsAPI(host)
            if (try? await api.detect()) != nil { return make(.philips, nil) }
        } else if await LocalNet.isOpen(host, 1926) {
            let api = PhilipsAPI(host)
            if (try? await api.detect()) != nil { return make(.philips, nil) }
        }
        if await LocalNet.isOpen(host, 55000), let answer = try? await LocalNet.request("http://\(host):55000/nrc/sdd_0.xml", timeout: 3),
           String(data: answer.data, encoding: .utf8)?.contains("X_SendKey") == true {
            return make(.panasonic, nil)
        }
        if name != nil, let answer = try? await SonyAPI.call(host, "system", "getInterfaceInformation"),
           let info = (answer.object["result"] as? [[String: Any]])?.first, info["productCategory"] as? String == "tv" {
            return make(.sony, info["modelName"] as? String)
        }
        return nil
    }
}
