import Foundation

/// Chats auf dem Gerät: Liste und Verläufe sind beim Öffnen sofort da und werden danach still aufgefrischt.
/// Liegt im Caches-Ordner (iOS darf ihn leeren) und wird beim Abmelden gelöscht.
enum ChatCache {
    private static let folder: URL = {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("chats", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()
    private static let queue = DispatchQueue(label: "mythos.chatcache", qos: .utility)
    private static let keep = 60

    private static func file(_ name: String) -> URL { folder.appendingPathComponent(name.filter { $0.isLetter || $0.isNumber || $0 == "-" } + ".json") }

    static var list: Data? { try? Data(contentsOf: file("liste")) }
    static func saveList(_ data: Data) { write(data, file("liste")) }

    static func messages(_ id: String) -> Data? { try? Data(contentsOf: file("chat-" + id)) }
    static func saveMessages(_ data: Data, _ id: String) { write(data, file("chat-" + id)) }
    static func savedAt(_ id: String) -> Date? {
        (try? FileManager.default.attributesOfItem(atPath: file("chat-" + id).path))?[.modificationDate] as? Date
    }
    static func remove(_ id: String) { queue.async { try? FileManager.default.removeItem(at: file("chat-" + id)) } }

    static func clear() {
        queue.async {
            for url in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] { try? FileManager.default.removeItem(at: url) }
        }
        UserDefaults.standard.removeObject(forKey: Drafts.key)
    }

    private static func write(_ data: Data, _ url: URL) {
        queue.async {
            try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            // Nur die neuesten Chats behalten.
            let all = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
            guard all.count > keep + 10 else { return }
            let sorted = all.sorted { date($0) > date($1) }
            for old in sorted.dropFirst(keep) where old.lastPathComponent != "liste.json" { try? FileManager.default.removeItem(at: old) }
        }
    }
    private static func date(_ url: URL) -> Date { (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast }
}

/// Angefangene Nachrichten gehören zu ihrem Chat – beim Wechseln geht nichts verloren und nichts rutscht in den falschen Chat.
enum Drafts {
    static let key = "mythos.drafts"
    static func save(_ text: String, for chat: String?) {
        var all = UserDefaults.standard.dictionary(forKey: key) as? [String: String] ?? [:]
        all[chat ?? "neu"] = text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : text
        if all.count > 40, let any = all.keys.first(where: { $0 != "neu" && $0 != chat }) { all[any] = nil }
        UserDefaults.standard.set(all, forKey: key)
    }
    static func text(for chat: String?) -> String {
        (UserDefaults.standard.dictionary(forKey: key) as? [String: String])?[chat ?? "neu"] ?? ""
    }
}
