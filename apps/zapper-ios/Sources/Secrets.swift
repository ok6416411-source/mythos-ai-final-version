// Schlüssel der Fernseher und das eigene Zertifikat liegen im Schlüsselbund des iPhones.
// Lesbar ab dem ersten Entsperren, damit Kurzbefehle auch bei gesperrtem Bildschirm funktionieren.
import CryptoKit
import Foundation
import Security

enum Secrets {
    private static func query(_ id: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "zapper.tv", kSecAttrAccount: id]
    }

    static func token(for id: String) -> String? {
        var q = query(id)
        q[kSecReturnData] = true
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func setToken(_ token: String?, for id: String) {
        SecItemDelete(query(id) as CFDictionary)
        guard let token, !token.isEmpty else { return }
        var q = query(id)
        q[kSecValueData] = Data(token.utf8)
        q[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
}

/// Kleinster DER-Baukasten: genug für ein selbst ausgestelltes Zertifikat.
enum DER {
    static func tlv(_ tag: UInt8, _ body: Data) -> Data {
        var out = Data([tag])
        let n = body.count
        if n < 0x80 {
            out.append(UInt8(n))
        } else if n < 0x100 {
            out.append(contentsOf: [0x81, UInt8(n)])
        } else {
            out.append(contentsOf: [0x82, UInt8(n >> 8), UInt8(n & 0xFF)])
        }
        out.append(body)
        return out
    }

    static func seq(_ parts: Data...) -> Data { tlv(0x30, parts.reduce(Data(), +)) }
    static func set(_ body: Data) -> Data { tlv(0x31, body) }
    static func integer(_ value: UInt8) -> Data { tlv(0x02, Data([value])) }
    static func oid(_ bytes: [UInt8]) -> Data { tlv(0x06, Data(bytes)) }
    static func bits(_ body: Data) -> Data { tlv(0x03, Data([0]) + body) }
    static func octets(_ body: Data) -> Data { tlv(0x04, body) }
    static func utf8(_ s: String) -> Data { tlv(0x0C, Data(s.utf8)) }
    static func time(_ s: String) -> Data { tlv(0x17, Data(s.utf8)) }
    static let null = Data([0x05, 0x00])

    /// Zerlegt einen öffentlichen RSA-Schlüssel (PKCS#1) in Modulus und Exponent, ohne führende Nullen.
    static func rsaNumbers(_ key: Data) -> (n: Data, e: Data)? {
        let b = [UInt8](key)
        var i = 0
        func length() -> Int? {
            guard i < b.count else { return nil }
            let first = Int(b[i]); i += 1
            if first < 0x80 { return first }
            let count = first & 0x7F
            guard count > 0, count <= 4, i + count <= b.count else { return nil }
            var n = 0
            for _ in 0..<count { n = n << 8 | Int(b[i]); i += 1 }
            return n
        }
        func number() -> Data? {
            guard i < b.count, b[i] == 0x02 else { return nil }
            i += 1
            guard let n = length(), i + n <= b.count else { return nil }
            var body = Array(b[i..<(i + n)])
            i += n
            while body.count > 1, body[0] == 0 { body.removeFirst() }
            return Data(body)
        }
        guard !b.isEmpty, b[0] == 0x30 else { return nil }
        i = 1
        guard length() != nil, let n = number(), let e = number() else { return nil }
        return (n, e)
    }
}

/// Das Zertifikat, mit dem sich dieses iPhone bei Google-TV-Geräten ausweist. Einmal erzeugt, dann wiederverwendet.
enum ClientIdentity {
    struct Loaded {
        let identity: SecIdentity
        let publicKey: Data
    }

    private static var cached: Loaded?
    private static let tag = Data("com.mythoscraft.zapper.key".utf8)
    private static let label = "Zapper"

    static func load() throws -> Loaded {
        if let cached { return cached }
        let loaded = try find() ?? create()
        cached = loaded
        return loaded
    }

    private static func find() -> Loaded? {
        var out: CFTypeRef?
        let q: [CFString: Any] = [kSecClass: kSecClassIdentity, kSecReturnRef: true, kSecMatchLimit: kSecMatchLimitAll]
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let list = out as? [SecIdentity] else { return nil }
        for identity in list {
            var copy: SecCertificate?
            guard SecIdentityCopyCertificate(identity, &copy) == errSecSuccess, let cert = copy,
                  (SecCertificateCopySubjectSummary(cert) as String?) == label,
                  let key = SecCertificateCopyKey(cert),
                  let data = SecKeyCopyExternalRepresentation(key, nil) as Data? else { continue }
            return Loaded(identity: identity, publicKey: data)
        }
        return nil
    }

    private static func create() throws -> Loaded {
        let failed = ZapError("Das Zertifikat für die Kopplung konnte nicht angelegt werden.")
        SecItemDelete([kSecClass: kSecClassKey, kSecAttrApplicationTag: tag] as CFDictionary)
        SecItemDelete([kSecClass: kSecClassCertificate, kSecAttrLabel: label] as CFDictionary)
        let privateAttributes: [CFString: Any] = [
            kSecAttrIsPermanent: true,
            kSecAttrApplicationTag: tag,
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let attributes: [CFString: Any] = [
            kSecAttrKeyType: kSecAttrKeyTypeRSA,
            kSecAttrKeySizeInBits: 2048,
            kSecPrivateKeyAttrs: privateAttributes,
        ]
        guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, nil),
              let pub = SecKeyCopyPublicKey(key),
              let pubData = SecKeyCopyExternalRepresentation(pub, nil) as Data? else { throw failed }

        let body = tbsCertificate(publicKey: pubData)
        guard let signature = SecKeyCreateSignature(key, .rsaSignatureMessagePKCS1v15SHA256, body as CFData, nil) as Data? else { throw failed }
        let der = DER.seq(body, sha256RSA, DER.bits(signature))
        guard let cert = SecCertificateCreateWithData(nil, der as CFData) else { throw failed }
        let add: [CFString: Any] = [
            kSecClass: kSecClassCertificate, kSecValueRef: cert, kSecAttrLabel: label,
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let status = SecItemAdd(add as CFDictionary, nil)
        guard status == errSecSuccess || status == errSecDuplicateItem, let loaded = find() else { throw failed }
        return loaded
    }

    private static let sha256RSA = DER.seq(DER.oid([0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x0B]), DER.null)

    private static func tbsCertificate(publicKey: Data) -> Data {
        let rsa = DER.seq(DER.oid([0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x01]), DER.null)
        let name = DER.seq(DER.set(DER.seq(DER.oid([0x55, 0x04, 0x03]), DER.utf8(label))))
        let validity = DER.seq(DER.time("240101000000Z"), DER.time("491231235959Z"))
        let basic = DER.seq(DER.oid([0x55, 0x1D, 0x13]), DER.octets(DER.seq(DER.tlv(0x01, Data([0xFF])))))
        return DER.seq(
            DER.tlv(0xA0, DER.integer(2)),
            DER.tlv(0x02, Data([UInt8.random(in: 1...0x7F)]) + Data((0..<7).map { _ in UInt8.random(in: 0...255) })),
            sha256RSA, name, validity, name,
            DER.seq(rsa, DER.bits(publicKey)),
            DER.tlv(0xA3, DER.seq(basic))
        )
    }

    /// Geheimnis der Kopplung: beide Schlüssel plus die letzten vier Zeichen des Codes.
    /// nil, wenn der Code nicht zum Fernseher passt (die ersten zwei Zeichen sind die Prüfsumme).
    static func pairingSecret(client: Data, server: Data, code: String) -> Data? {
        guard let bytes = hex(code), bytes.count == 3,
              let c = DER.rsaNumbers(client), let s = DER.rsaNumbers(server) else { return nil }
        var hash = SHA256()
        for part in [c.n, c.e, s.n, s.e, Data(bytes[1...2])] { hash.update(data: part) }
        let digest = Data(hash.finalize())
        return digest.first == bytes[0] ? digest : nil
    }

    private static func hex(_ s: String) -> [UInt8]? {
        let chars = Array(s)
        guard chars.count % 2 == 0 else { return nil }
        var out: [UInt8] = []
        for i in stride(from: 0, to: chars.count, by: 2) {
            guard let b = UInt8(String(chars[i...(i + 1)]), radix: 16) else { return nil }
            out.append(b)
        }
        return out
    }
}
