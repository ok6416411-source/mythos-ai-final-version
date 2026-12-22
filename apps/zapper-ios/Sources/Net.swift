// Netzwerk im Heimnetz: verschlüsselte Leitung, WebSocket, Aufwecken und kleine Helfer.
import Foundation
import Network
import Security

/// Wartet auf genau eine Antwort und gibt nach einer Frist auf. Kommt die Antwort zu früh, wird sie gemerkt.
@MainActor
final class Waiter<Value> {
    private var continuation: CheckedContinuation<Value, Error>?
    private var early: Result<Value, Error>?

    func wait(_ seconds: Double, or message: ZapError = .notReachable) async throws -> Value {
        if let early {
            self.early = nil
            return try early.get()
        }
        let timer = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            if !Task.isCancelled { self?.finish(.failure(message)) }
        }
        defer { timer.cancel() }
        return try await withCheckedThrowingContinuation { self.continuation = $0 }
    }

    func finish(_ result: Result<Value, Error>) {
        if let continuation {
            self.continuation = nil
            continuation.resume(with: result)
        } else {
            early = result
        }
    }
}

extension Waiter where Value == Void {
    func succeed() { finish(.success(())) }
}

/// Verschlüsselte Leitung zu Google TV. Jede Nachricht hat ihre Länge (Varint) vorangestellt.
final class TLSLink: @unchecked Sendable {
    let messages: AsyncStream<Data>
    private let feed: AsyncStream<Data>.Continuation
    private let connection: NWConnection
    private let queue = DispatchQueue(label: "zapper.tls")
    private var buffer = [UInt8]()
    private var opening: CheckedContinuation<Void, Error>?
    private var closed = false
    private let keyLock = NSLock()
    private var peerKey: Data?

    /// Öffentlicher Schlüssel des Fernsehers (PKCS#1), nach dem Verbinden gesetzt.
    var serverKey: Data? { keyLock.lock(); defer { keyLock.unlock() }; return peerKey }

    init(host: String, port: UInt16, identity: SecIdentity) {
        (messages, feed) = AsyncStream<Data>.makeStream()
        let tls = NWProtocolTLS.Options()
        let options = tls.securityProtocolOptions
        if let local = sec_identity_create(identity) {
            sec_protocol_options_set_local_identity(options, local)
            sec_protocol_options_set_challenge_block(options, { _, complete in complete(local) }, queue)
        }
        let keep = KeyBox()
        // Der Fernseher weist sich mit einem selbst ausgestellten Zertifikat aus. Geprüft wird er beim Koppeln
        // über den Code auf dem Bildschirm, in den sein Schlüssel eingeht.
        sec_protocol_options_set_verify_block(options, { _, trust, complete in
            let ref = sec_trust_copy_ref(trust).takeRetainedValue()
            if let chain = SecTrustCopyCertificateChain(ref) as? [SecCertificate], let cert = chain.first,
               let key = SecCertificateCopyKey(cert), let data = SecKeyCopyExternalRepresentation(key, nil) as Data? {
                keep.save?(data)
            }
            complete(true)
        }, queue)
        let tcp = NWProtocolTCP.Options()
        tcp.noDelay = true
        tcp.connectionTimeout = 6
        connection = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port) ?? 6466,
                                  using: NWParameters(tls: tls, tcp: tcp))
        keep.save = { [weak self] data in
            guard let self else { return }
            self.keyLock.lock(); self.peerKey = data; self.keyLock.unlock()
        }
    }

    private final class KeyBox { var save: ((Data) -> Void)? }

    func open(timeout: Double = 6) async throws {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            queue.async {
                self.opening = c
                self.connection.stateUpdateHandler = { [weak self] state in
                    guard let self else { return }
                    switch state {
                    case .ready:
                        self.opening?.resume(); self.opening = nil
                        self.receive()
                    case .failed(let error), .waiting(let error): self.stop(error)
                    case .cancelled: self.stop(nil)
                    default: break
                    }
                }
                self.connection.start(queue: self.queue)
                self.queue.asyncAfter(deadline: .now() + timeout) {
                    if self.opening != nil { self.stop(nil) }
                }
            }
        }
    }

    func send(_ message: Data) {
        var frame = ProtoWriter()
        frame.varint(UInt64(message.count))
        frame.data.append(message)
        connection.send(content: frame.data, completion: .contentProcessed { [weak self] error in
            if let error { self?.stop(error) }
        })
    }

    func close() { queue.async { self.stop(nil) } }

    private func stop(_ error: Error?) {
        guard !closed else { return }
        closed = true
        opening?.resume(throwing: error is NWError ? Self.explain(error) : ZapError.notReachable)
        opening = nil
        connection.cancel()
        feed.finish()
    }

    private static func explain(_ error: Error?) -> ZapError {
        if case .tls = error as? NWError { return .pairAgain }
        return .notReachable
    }

    private func receive() {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, error in
            guard let self else { return }
            if let data { self.buffer.append(contentsOf: data); self.split() }
            if done || error != nil { self.stop(error) } else if !self.closed { self.receive() }
        }
    }

    private func split() {
        while true {
            var length = 0, shift = 0, i = 0, complete = false
            while i < buffer.count, i < 5 {
                let byte = Int(buffer[i]); i += 1
                length |= (byte & 0x7F) << shift
                shift += 7
                if byte & 0x80 == 0 { complete = true; break }
            }
            guard complete, buffer.count >= i + length else { return }
            feed.yield(Data(buffer[i..<(i + length)]))
            buffer.removeFirst(i + length)
        }
    }
}

/// HTTP und WebSocket im Heimnetz. Selbst ausgestellte Zertifikate gelten nur für private Adressen.
final class LocalNet: NSObject, URLSessionDelegate {
    static let shared = LocalNet()
    private(set) lazy var session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 8
        config.waitsForConnectivity = false
        config.connectionProxyDictionary = [:]
        return URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }()

    func urlSession(_ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
                    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        let space = challenge.protectionSpace
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust, let trust = space.serverTrust,
              Self.isPrivate(space.host) else { return completionHandler(.performDefaultHandling, nil) }
        completionHandler(.useCredential, URLCredential(trust: trust))
    }

    static func isPrivate(_ host: String) -> Bool {
        let p = host.split(separator: ".").compactMap { Int($0) }
        guard p.count == 4, host.split(separator: ".").count == 4 else { return host.hasSuffix(".local") }
        return p[0] == 10 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && (16...31).contains(p[1])) || (p[0] == 169 && p[1] == 254)
    }

    @discardableResult
    static func request(_ url: String, method: String = "GET", headers: [String: String] = [:], json: [String: Any]? = nil,
                        timeout: Double = 5) async throws -> (status: Int, data: Data) {
        guard let url = URL(string: url) else { throw ZapError("Die Adresse des Fernsehers stimmt nicht.") }
        var r = URLRequest(url: url, timeoutInterval: timeout)
        r.httpMethod = method
        for (k, v) in headers { r.setValue(v, forHTTPHeaderField: k) }
        if let json { r.httpBody = try JSONSerialization.data(withJSONObject: json) } else if method == "POST" { r.httpBody = Data() }
        do {
            let (data, response) = try await shared.session.data(for: r)
            return ((response as? HTTPURLResponse)?.statusCode ?? 0, data)
        } catch {
            throw ZapError.notReachable
        }
    }

    static func object(_ data: Data) -> [String: Any]? {
        (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    /// Prüft, ob ein Port offen ist.
    static func isOpen(_ host: String, _ port: UInt16, timeout: Double = 0.8) async -> Bool {
        let tcp = NWProtocolTCP.Options()
        tcp.connectionTimeout = max(1, Int(timeout.rounded(.up)))
        let connection = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port) ?? 80,
                                      using: NWParameters(tls: nil, tcp: tcp))
        let queue = DispatchQueue(label: "zapper.probe")
        return await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            var finished = false
            func finish(_ ok: Bool) {
                guard !finished else { return }
                finished = true
                connection.stateUpdateHandler = nil
                connection.cancel()
                c.resume(returning: ok)
            }
            queue.async {
                connection.stateUpdateHandler = { state in
                    switch state {
                    case .ready: finish(true)
                    case .failed, .waiting, .cancelled: finish(false)
                    default: break
                    }
                }
                connection.start(queue: queue)
                queue.asyncAfter(deadline: .now() + timeout) { finish(false) }
            }
        }
    }

    /// „Wake on LAN“: weckt Geräte, die im Standby am Netz bleiben. iOS erlaubt nur den direkten Weg an die
    /// bekannte Adresse, deshalb klappt es nicht bei jedem Fernseher.
    static func wake(_ tv: TV) async {
        for mac in (tv.mac ?? "").split(separator: ",") {
            let hex = mac.filter(\.isHexDigit)
            guard hex.count == 12 else { continue }
            var address = [UInt8]()
            var rest = Substring(hex)
            while rest.count >= 2 { address.append(UInt8(rest.prefix(2), radix: 16) ?? 0); rest = rest.dropFirst(2) }
            let packet = Data([UInt8](repeating: 0xFF, count: 6) + (0..<16).flatMap { _ in address })
            let c = NWConnection(host: NWEndpoint.Host(tv.host), port: 9, using: .udp)
            c.start(queue: .global())
            for _ in 0..<3 {
                c.send(content: packet, completion: .idempotent)
                try? await Task.sleep(nanoseconds: 120_000_000)
            }
            c.cancel()
        }
    }

    /// Eigene Adresse im WLAN, um die Nachbarn abzusuchen.
    static func wifiAddress() -> String? {
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list) == 0 else { return nil }
        defer { freeifaddrs(list) }
        var item = list
        while let current = item {
            defer { item = current.pointee.ifa_next }
            guard let address = current.pointee.ifa_addr, address.pointee.sa_family == UInt8(AF_INET),
                  String(cString: current.pointee.ifa_name) == "en0" else { continue }
            var name = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            if getnameinfo(address, socklen_t(address.pointee.sa_len), &name, socklen_t(name.count), nil, 0, NI_NUMERICHOST) == 0 {
                return String(cString: name)
            }
        }
        return nil
    }
}

/// WebSocket, der JSON spricht (Samsung und LG).
@MainActor
final class JSONSocket {
    var onMessage: (([String: Any]) -> Void)?
    var onClose: (() -> Void)?
    private let task: URLSessionWebSocketTask
    private(set) var isOpen = true

    init(_ url: URL) {
        task = LocalNet.shared.session.webSocketTask(with: url)
        task.maximumMessageSize = 8 << 20
    }

    func start() {
        task.resume()
        Task { [weak self] in
            while let self, self.isOpen {
                do {
                    switch try await self.task.receive() {
                    case .string(let text): if let o = LocalNet.object(Data(text.utf8)) { self.onMessage?(o) }
                    case .data(let data): if let o = LocalNet.object(data) { self.onMessage?(o) }
                    @unknown default: break
                    }
                } catch {
                    self.close()
                }
            }
        }
    }

    func send(_ object: [String: Any]) async throws {
        let data = try JSONSerialization.data(withJSONObject: object)
        try await send(text: String(data: data, encoding: .utf8) ?? "{}")
    }

    func send(text: String) async throws {
        do { try await task.send(.string(text)) } catch { close(); throw ZapError.notReachable }
    }

    func close() {
        guard isOpen else { return }
        isOpen = false
        task.cancel(with: .goingAway, reason: nil)
        onClose?()
    }
}
