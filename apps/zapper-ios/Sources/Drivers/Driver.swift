// Was jeder Fernseher können muss, egal von welcher Marke.
import Foundation

@MainActor
protocol TVDriver: AnyObject {
    /// Steht die Verbindung noch?
    var isAlive: Bool { get }
    /// Kann der Fernseher gedrückt gehaltene Tasten selbst erkennen? Sonst wiederholt die App die Taste.
    var holdsKeys: Bool { get }
    func connect() async throws
    func press(_ key: RemoteKey, _ phase: PressPhase) async throws
    func type(_ text: String) async throws
    func launch(_ app: TVApp) async throws
    func power(on: Bool) async throws
    func close()
}

/// Kopplung mit Code. Fernseher, die nur auf dem Bildschirm fragen, erledigen das beim Verbinden.
@MainActor
protocol CodePairing: AnyObject {
    var codeLength: Int { get }
    var digitsOnly: Bool { get }
    func begin() async throws
    func finish(_ code: String) async throws
    func cancel()
}

/// Rückmeldungen des Fernsehers an die Oberfläche.
@MainActor
final class DriverEvents {
    var volume: ((_ level: Double, _ muted: Bool) -> Void)?
    var closed: (() -> Void)?
    var mac: ((String) -> Void)?
}

extension ZapError {
    static func unsupported(_ key: RemoteKey) -> ZapError { ZapError("Diese Taste kennt der Fernseher nicht.") }
    static let noText = ZapError("Dieser Fernseher nimmt keinen Text an.")
    static let noApp = ZapError("Diese App ist auf dem Fernseher nicht installiert.")
    static let wrongCode = ZapError("Der Code stimmt nicht. Schau noch einmal auf den Fernseher.")
    static let wakeFailed = ZapError("Der Fernseher lässt sich so nicht einschalten. Erlaube in seinen Einstellungen das Einschalten über das Netzwerk.")
}

@MainActor
func makeDriver(_ tv: TV, _ events: DriverEvents) -> TVDriver {
    switch tv.kind {
    case .googleTV: return GoogleTVDriver(tv, events)
    case .samsung: return SamsungDriver(tv, events)
    case .lg: return LGDriver(tv, events)
    case .philips: return PhilipsDriver(tv, events)
    case .sony: return SonyDriver(tv, events)
    case .panasonic: return PanasonicDriver(tv, events)
    case .fireTV: return FireTVDriver(tv, events)
    case .roku: return RokuDriver(tv, events)
    }
}

/// nil: Dieser Fernseher braucht keinen Code.
@MainActor
func makePairing(_ tv: TV) async throws -> CodePairing? {
    switch tv.kind {
    case .googleTV: return GoogleTVPairing(tv)
    case .fireTV: return FireTVPairing(tv)
    case .philips: return try await PhilipsDriver.needsPairing(tv) ? PhilipsPairing(tv) : nil
    case .sony: return SonyPairing(tv)
    case .panasonic: return try await Viera(tv).needsPairing() ? PanasonicPairing(tv) : nil
    case .samsung, .lg, .roku: return nil
    }
}

/// Eine Reihe gleichartiger Anfragen in der richtigen Reihenfolge: Tasten dürfen sich nicht überholen.
@MainActor
final class SendQueue {
    private var last: Task<Void, Never>?

    func run(_ work: @escaping @MainActor () async throws -> Void) async throws {
        let before = last
        let task = Task { @MainActor () async -> Result<Void, Error> in
            await before?.value
            do { try await work(); return .success(()) } catch { return .failure(error) }
        }
        last = Task { _ = await task.value }
        try await task.value.get()
    }
}
