import Foundation

/// Einstellungen über das Konto abgleichen (iPhone ↔ Web ↔ Mythos Code): Design und Stimme.
/// Je Einstellung gewinnt die neueste Änderung – wie im Web (src/components/AccountSync.tsx).
enum SettingsSync {
    private static let seenKey = "mythos.sync.seen"
    private static var busy = false

    private static func local() -> [String: String] {
        var out: [String: String] = [:]
        let mode = UserDefaults.standard.string(forKey: "mythos.appearance") ?? "system"
        if mode == "light" || mode == "dark" { out["theme"] = mode }
        let voice = MythosVoice.selected
        if voice != MythosVoice.system { out["voice"] = "cloud:" + voice }
        return out
    }

    @MainActor
    static func run() async {
        guard !busy, Backend.shared.session != nil else { return }
        busy = true
        defer { busy = false }
        var seen = (UserDefaults.standard.dictionary(forKey: seenKey) as? [String: [String: Any]]) ?? [:]
        let now = Date().timeIntervalSince1970 * 1000
        var out: [String: [String: Any]] = [:]
        for (k, v) in local() {
            if let s = seen[k], (s["value"] as? String) == v { out[k] = s }
            else { out[k] = ["value": v, "at": seen[k] == nil ? 1 : now] }
        }
        guard let res = try? await Backend.shared.call("remote", ["kind": "state_put", "settings": out], timeout: 20) else { return }
        var next = out
        for (k, raw) in (res["settings"] as? [String: [String: Any]]) ?? [:] {
            let at = (raw["at"] as? Double) ?? 0
            guard let value = raw["value"] as? String, at > ((out[k]?["at"] as? Double) ?? 0) else { continue }
            if k == "theme", value == "light" || value == "dark" {
                UserDefaults.standard.set(value, forKey: "mythos.appearance")
            } else if k == "voice", value.hasPrefix("cloud:") {
                let id = String(value.dropFirst(6))
                guard MythosVoice.options.contains(where: { $0.id == id }) else { continue }
                MythosVoice.selected = id
            } else { continue }
            next[k] = raw
        }
        UserDefaults.standard.set(next, forKey: seenKey)
    }
}
