// Panasonic Viera: SOAP auf Port 55000. Neuere Modelle verschlüsseln jede Taste und brauchen beim ersten Mal einen Code.
import CommonCrypto
import CryptoKit
import Foundation

@MainActor
final class Viera {
    private let tv: TV
    private var iv = Data(), key = Data(), macKey = Data()
    private var appId = "", session = "", sequence = 0
    init(_ tv: TV) { self.tv = tv }

    func needsPairing() async throws -> Bool {
        let answer = try await LocalNet.request("http://\(tv.host):55000/nrc/sdd_0.xml")
        return String(data: answer.data, encoding: .utf8)?.contains("X_GetEncryptSessionId") ?? false
    }

    // MARK: Verschlüsselung

    /// In jedem Viererblock tauschen die vordere und die hintere Hälfte die Plätze.
    private static func swapped(_ i: Int) -> Int {
        let block: Int = i / 4 * 4
        let place: Int = (i % 4 + 2) % 4
        return block + place
    }

    private static func aes(_ operation: Int, _ data: Data, key: Data, iv: Data) -> Data {
        var out = Data(count: data.count + kCCBlockSizeAES128)
        let capacity = out.count
        var moved = 0
        let status = out.withUnsafeMutableBytes { o in
            data.withUnsafeBytes { d in key.withUnsafeBytes { k in iv.withUnsafeBytes { v in
                CCCrypt(CCOperation(operation), CCAlgorithm(kCCAlgorithmAES), CCOptions(0), k.baseAddress, key.count, v.baseAddress,
                        d.baseAddress, data.count, o.baseAddress, capacity, &moved)
            } } }
        }
        return status == kCCSuccess ? out.prefix(moved) : Data()
    }

    private static func seal(_ text: String, key: Data, iv: Data, mac: Data) -> String {
        let body = Data(text.utf8)
        var plain = Data((0..<12).map { _ in UInt8.random(in: 0...255) })
        withUnsafeBytes(of: UInt32(body.count).bigEndian) { plain.append(contentsOf: $0) }
        plain.append(body)
        plain.append(Data(count: 16 - plain.count % 16))
        let cipher = aes(kCCEncrypt, plain, key: key, iv: iv)
        let signature = Data(HMAC<SHA256>.authenticationCode(for: cipher, using: SymmetricKey(data: mac)))
        return (cipher + signature).base64EncodedString()
    }

    private static func open(_ text: String, key: Data, iv: Data) -> String {
        guard var data = Data(base64Encoded: text.trimmingCharacters(in: .whitespacesAndNewlines)) else { return "" }
        data = Data(data.prefix(data.count / 16 * 16))
        let plain = aes(kCCDecrypt, data, key: key, iv: iv).dropFirst(16)
        return String(decoding: plain.prefix { $0 != 0 }, as: UTF8.self)
    }

    // MARK: Anfragen

    private func soap(_ action: String, _ params: String, prefix: String = "u") async throws -> String {
        let urn = "urn:panasonic-com:service:p00NetworkControl:1"
        let body = "<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><\(prefix):\(action) xmlns:\(prefix)=\"\(urn)\">\(params)</\(prefix):\(action)></s:Body></s:Envelope>"
        guard let url = URL(string: "http://\(tv.host):55000/nrc/control_0") else { throw ZapError.notReachable }
        var request = URLRequest(url: url, timeoutInterval: 6)
        request.httpMethod = "POST"
        request.httpBody = Data(body.utf8)
        request.setValue("text/xml; charset=utf-8", forHTTPHeaderField: "Content-Type")
        request.setValue("\"\(urn)#\(action)\"", forHTTPHeaderField: "SOAPAction")
        guard let (data, response) = try? await LocalNet.shared.session.data(for: request) else { throw ZapError.notReachable }
        let text = String(data: data, encoding: .utf8) ?? ""
        if ((response as? HTTPURLResponse)?.statusCode ?? 0) >= 400 {
            throw ZapError(XML.value("errorCode", in: text) == "600" ? ZapError.wrongCode.text
                : "Der Panasonic hat das abgelehnt. Schalte ihn ein und erlaube in seinem Netzwerk-Menü „TV Remote“.")
        }
        return text
    }

    func command(_ action: String, _ params: String) async throws {
        guard !session.isEmpty else { _ = try await soap(action, params, prefix: "m"); return }
        sequence += 1
        let number = String(format: "%08d", sequence)
        let inner = "<X_SessionId>\(session)</X_SessionId><X_SequenceNumber>\(number)</X_SequenceNumber><X_OriginalCommand><u:\(action) xmlns:u=\"urn:panasonic-com:service:p00NetworkControl:1\">\(params)</u:\(action)></X_OriginalCommand>"
        do {
            _ = try await soap("X_EncryptedCommand", "<X_ApplicationId>\(appId)</X_ApplicationId><X_EncInfo>\(Self.seal(inner, key: key, iv: iv, mac: macKey))</X_EncInfo>")
        } catch {
            sequence -= 1
            throw error
        }
    }

    // MARK: Koppeln

    private var challenge = Data()

    func showCode() async throws {
        let answer = try await soap("X_DisplayPinCode", "<X_DeviceName>Zapper</X_DeviceName>")
        guard let text = XML.value("X_ChallengeKey", in: answer), let data = Data(base64Encoded: text), data.count == 16 else { throw ZapError.notReachable }
        challenge = data
    }

    func check(_ code: String) async throws {
        guard challenge.count == 16 else { throw ZapError.notReachable }
        let c = [UInt8](challenge)
        let mask: [UInt8] = [0x15, 0xC9, 0x5A, 0xC2, 0xB0, 0x8A, 0xA7, 0xEB, 0x4E, 0x22, 0x8F, 0x81, 0x1E, 0x34, 0xD0, 0x4F,
                             0xA5, 0x4B, 0xA7, 0xDC, 0xAC, 0x98, 0x79, 0xFA, 0x8A, 0xCD, 0xA3, 0xFC, 0x24, 0x4F, 0x38, 0x54]
        var keyBytes: [UInt8] = []
        for i in 0..<16 {
            let block: Int = i / 4 * 4
            keyBytes.append(~c[block + 3 - i % 4])
        }
        var macBytes: [UInt8] = []
        for i in 0..<32 {
            let source: Int = Self.swapped(i) % 16
            macBytes.append(mask[i] ^ c[source])
        }
        let pinKey = Data(keyBytes), pinMac = Data(macBytes)
        let sealed = Self.seal("<X_PinCode>\(code)</X_PinCode>", key: pinKey, iv: challenge, mac: pinMac)
        let answer = try await soap("X_RequestAuth", "<X_AuthInfo>\(sealed)</X_AuthInfo>")
        let result = Self.open(XML.value("X_AuthResult", in: answer) ?? "", key: pinKey, iv: challenge)
        guard let id = XML.value("X_ApplicationId", in: result), let word = XML.value("X_Keyword", in: result) else { throw ZapError.wrongCode }
        Secrets.setToken("\(id)|\(word)", for: tv.id)
    }

    /// Meldet sich mit dem gemerkten Schlüssel an. Ohne Schlüssel laufen die Tasten unverschlüsselt (ältere Modelle).
    func signIn() async throws {
        guard let saved = Secrets.token(for: tv.id)?.split(separator: "|", maxSplits: 1).map(String.init), saved.count == 2,
              let word = Data(base64Encoded: saved[1]), word.count == 16 else {
            if try await needsPairing() { throw ZapError.pairAgain }
            return
        }
        appId = saved[0]
        iv = word
        let v = [UInt8](word)
        var keyBytes: [UInt8] = []
        for i in 0..<16 { keyBytes.append(v[Self.swapped(i)]) }
        key = Data(keyBytes)
        macKey = word + word
        let sealed = Self.seal("<X_ApplicationId>\(appId)</X_ApplicationId>", key: key, iv: iv, mac: macKey)
        let answer = try await soap("X_GetEncryptSessionId", "<X_ApplicationId>\(appId)</X_ApplicationId><X_EncInfo>\(sealed)</X_EncInfo>")
        let result = Self.open(XML.value("X_EncResult", in: answer) ?? "", key: key, iv: iv)
        guard let id = XML.value("X_SessionId", in: result) else { throw ZapError.pairAgain }
        session = id
        sequence = 1
    }
}

@MainActor
final class PanasonicPairing: CodePairing {
    let codeLength = 4
    let digitsOnly = true
    private let viera: Viera
    init(_ tv: TV) { viera = Viera(tv) }
    func begin() async throws { try await viera.showCode() }
    func finish(_ code: String) async throws { try await viera.check(code) }
    func cancel() {}
}

@MainActor
final class PanasonicDriver: TVDriver {
    let holdsKeys = false
    private(set) var isAlive = false
    private let events: DriverEvents
    private let viera: Viera
    init(_ tv: TV, _ events: DriverEvents) { viera = Viera(tv); self.events = events }

    func connect() async throws {
        try await viera.signIn()
        isAlive = true
    }

    private static let keys: [RemoteKey: String] = [
        .up: "UP", .down: "DOWN", .left: "LEFT", .right: "RIGHT", .ok: "ENTER", .back: "RETURN", .home: "HOME", .menu: "SUBMENU",
        .settings: "MENU", .power: "POWER", .volumeUp: "VOLUP", .volumeDown: "VOLDOWN", .mute: "MUTE", .channelUp: "CH_UP",
        .channelDown: "CH_DOWN", .playPause: "PLAY", .rewind: "REW", .forward: "FF", .previous: "SKIP_PREV", .next: "SKIP_NEXT",
        .info: "INFO", .guide: "EPG", .input: "CHG_INPUT", .enter: "ENTER", .red: "RED", .green: "GREEN", .yellow: "YELLOW", .blue: "BLUE",
    ]

    private func send(_ action: String, _ params: String) async throws {
        do { try await viera.command(action, params) } catch {
            if (error as? ZapError)?.text == ZapError.notReachable.text { isAlive = false; events.closed?() }
            throw error
        }
    }

    func press(_ key: RemoteKey, _ phase: PressPhase) async throws {
        guard phase != .up else { return }
        guard let name = key.digit.map({ "D\($0)" }) ?? Self.keys[key] else { throw ZapError.unsupported(key) }
        try await send("X_SendKey", "<X_KeyEvent>NRC_\(name)-ONOFF</X_KeyEvent>")
    }

    func type(_ text: String) async throws { throw ZapError.noText }

    func launch(_ app: TVApp) async throws {
        guard let id = app.launchID(on: .panasonic) else { throw ZapError.noApp }
        try await send("X_LaunchApp", "<X_AppType>vc_app</X_AppType><X_LaunchKeyword>product_id=\(id)</X_LaunchKeyword>")
    }

    func power(on: Bool) async throws { try await press(.power, .tap) }
    func close() { isAlive = false }
}
