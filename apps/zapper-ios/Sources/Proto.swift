// Protobuf in klein: nur Zahlen und Bytes, mehr brauchen die Nachrichten von Google TV nicht.
import Foundation

struct ProtoWriter {
    var data = Data()

    mutating func varint(_ value: UInt64) {
        var v = value
        while v >= 0x80 { data.append(UInt8(v & 0x7F) | 0x80); v >>= 7 }
        data.append(UInt8(v))
    }

    mutating func int(_ field: Int, _ value: Int) {
        varint(UInt64(field << 3))
        varint(UInt64(bitPattern: Int64(value)))
    }

    mutating func bytes(_ field: Int, _ value: Data) {
        varint(UInt64(field << 3 | 2))
        varint(UInt64(value.count))
        data.append(value)
    }

    mutating func string(_ field: Int, _ value: String) { bytes(field, Data(value.utf8)) }

    mutating func message(_ field: Int, _ build: (inout ProtoWriter) -> Void) {
        var inner = ProtoWriter()
        build(&inner)
        bytes(field, inner.data)
    }

    static func make(_ build: (inout ProtoWriter) -> Void) -> Data {
        var w = ProtoWriter()
        build(&w)
        return w.data
    }
}

struct ProtoMessage {
    private var ints: [Int: UInt64] = [:]
    private var blobs: [Int: Data] = [:]

    init(_ data: Data) {
        let b = [UInt8](data)
        var i = 0
        func varint() -> UInt64? {
            var out: UInt64 = 0, shift: UInt64 = 0
            while i < b.count, shift < 64 {
                let byte = b[i]; i += 1
                out |= UInt64(byte & 0x7F) << shift
                if byte & 0x80 == 0 { return out }
                shift += 7
            }
            return nil
        }
        while i < b.count {
            guard let key = varint() else { return }
            let field = Int(key >> 3)
            switch key & 7 {
            case 0:
                guard let v = varint() else { return }
                ints[field] = v
            case 1: i += 8
            case 2:
                guard let n = varint(), n <= UInt64(b.count - i) else { return }
                blobs[field] = Data(b[i..<(i + Int(n))])
                i += Int(n)
            case 5: i += 4
            default: return
            }
        }
    }

    func int(_ field: Int) -> Int { Int(truncatingIfNeeded: ints[field] ?? 0) }
    func has(_ field: Int) -> Bool { blobs[field] != nil }
    func message(_ field: Int) -> ProtoMessage { ProtoMessage(blobs[field] ?? Data()) }
    func string(_ field: Int) -> String { String(data: blobs[field] ?? Data(), encoding: .utf8) ?? "" }
}
