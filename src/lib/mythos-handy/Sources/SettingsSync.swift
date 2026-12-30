import Foundation

/// Angepinnte Chats: Kennungen der Unterhaltungen, Chats am PC als „pc:<Projekt>|<Chat>“ (gleiches Format wie src/lib/chatList.ts).
enum ChatPins {
    static let key = "mythos.pinned"
    static let synced = Notification.Name("mythos.synced")
    static var packed: String { pack(UserDefaults.standard.stringArray(forKey: key) ?? []) }
    static func pack(_ list: [String]) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.withoutEscapingSlashes]
        return (try? encoder.encode(Array(list.prefix(100)))).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
    }
    static func decode(_ text: String) -> [String]? { try? JSONDecoder().decode([String].self, from: Data(text.utf8)) }
}

/// Einstellungen über das Konto abgleichen (iPhone ↔ Web ↔ Mythos Code ↔ CLI): Design, Farbe, Textgröße, Stimme,
/// eigene Anweisungen und Projekte. Je Einstellung gewinnt die neueste Änderung – wie im Web
/// (src/components/AccountSync.tsx und src/lib/accountPrefs.ts).
enum SettingsSync {
    private static let seenKey = "mythos.sync.seen"
    private static let userKey = "mythos.sync.user"
    @MainActor private static var busy = false

    @MainActor
    private static func local() -> [String: String] {
        var out: [String: String] = [:]
        let mode = UserDefaults.standard.string(forKey: "mythos.appearance") ?? "system"
        if mode == "light" || mode == "dark" { out["theme"] = mode }
        let accent = UserDefaults.standard.string(forKey: AccentChoice.key).flatMap(AccentChoice.init(rawValue:)) ?? .graphite
        out["colorTheme"] = accent.webId
        let text = UserDefaults.standard.string(forKey: TextSizeChoice.key).flatMap(TextSizeChoice.init(rawValue:)) ?? .standard
        out["textSize"] = text.webId
        let voice = MythosVoice.selected
        if voice != MythosVoice.system { out["voice"] = "cloud:" + voice }
        out["instructions"] = Instructions.text
        out["chatProjects"] = ProjectStore.shared.packed
        out["skills"] = SkillStore.shared.packed
        out["pinnedChats"] = ChatPins.packed
        out["repoChats"] = RepoBindings.packed
        return out
    }

    @MainActor
    static func run() async {
        guard !busy, let user = Backend.shared.session?.userId, !Demo.on else { return }
        busy = true
        defer { busy = false }
        let defaults = UserDefaults.standard
        // Anderes Konto auf diesem iPhone: persönliche Texte des vorigen Kontos nicht übernehmen.
        if let before = defaults.string(forKey: userKey), before != user {
            defaults.removeObject(forKey: seenKey)
            Instructions.text = ""
            ProjectStore.shared.replace([])
            SkillStore.shared.replace([])
            defaults.removeObject(forKey: ChatPins.key)
            RepoBindings.all = [:]
        }
        defaults.set(user, forKey: userKey)

        let seen = (defaults.dictionary(forKey: seenKey) as? [String: [String: Any]]) ?? [:]
        let now = (Date().timeIntervalSince1970 * 1000).rounded()
        let mine = local()
        var out: [String: [String: Any]] = [:]
        for (k, v) in mine {
            if let s = seen[k] {
                let at = (s["at"] as? Double) ?? 0
                out[k] = (s["value"] as? String) == v ? s : ["value": v, "at": max(now, at + 1)]
            } else if !v.isEmpty, v != "[]", v != "{}" {
                // Leere Werte beim allerersten Mal weglassen, sonst überschreiben sie das Konto.
                out[k] = ["value": v, "at": 1.0]
            }
        }
        guard let res = try? await Backend.shared.call("remote", ["kind": "state_put", "settings": out], timeout: 20),
              let remote = res["settings"] as? [String: Any] else { return }
        var next = out
        for (k, any) in remote {
            guard let raw = any as? [String: Any], let value = raw["value"] as? String else { continue }
            let at = (raw["at"] as? Double) ?? 0
            let first = seen[k] == nil
            let mineAt = (out[k]?["at"] as? Double) ?? 0
            guard out[k] == nil || at > mineAt || (first && value != mine[k]) else { continue }
            var applied = value
            switch k {
            case "theme" where value == "light" || value == "dark":
                defaults.set(value, forKey: "mythos.appearance")
            case "colorTheme":
                guard let accent = AccentChoice(webId: value) else { continue }
                defaults.set(accent.rawValue, forKey: AccentChoice.key)
            case "textSize":
                guard let text = TextSizeChoice(webId: value) else { continue }
                defaults.set(text.rawValue, forKey: TextSizeChoice.key)
            case "voice" where value.hasPrefix("cloud:"):
                let id = String(value.dropFirst(6))
                guard MythosVoice.options.contains(where: { $0.id == id }) else { continue }
                MythosVoice.selected = id
            case "instructions":
                // Inzwischen hier geändert? Dann nächste Runde.
                guard Instructions.text == mine[k] else { next[k] = seen[k]; continue }
                Instructions.text = first ? merged(account: value, device: Instructions.text) : value
                if !first { applied = Instructions.text }
            case "chatProjects":
                guard let list = ProjectStore.decode(value) else { continue }
                guard ProjectStore.shared.packed == mine[k] else { next[k] = seen[k]; continue }
                ProjectStore.shared.replace(first ? ProjectStore.merge(account: list, device: ProjectStore.shared.items) : list)
                applied = ProjectStore.encode(list)
            case "skills":
                guard let list = SkillStore.decode(value) else { continue }
                guard SkillStore.shared.packed == mine[k] else { next[k] = seen[k]; continue }
                SkillStore.shared.replace(first ? SkillStore.merge(account: list, device: SkillStore.shared.items) : list)
                applied = SkillStore.encode(list)
            case "pinnedChats":
                guard let list = ChatPins.decode(value) else { continue }
                guard ChatPins.packed == mine[k] else { next[k] = seen[k]; continue }
                let own = defaults.stringArray(forKey: ChatPins.key) ?? []
                defaults.set(first ? list + own.filter { !list.contains($0) } : list, forKey: ChatPins.key)
                applied = ChatPins.pack(list)
            case "repoChats":
                guard let list = RepoBindings.decode(value) else { continue }
                // Beide Seiten behalten: Eine Zuordnung geht nie verloren, weil zwei Geräte gleichzeitig arbeiten.
                RepoBindings.all = RepoBindings.all.merging(list) { mineNow, account in at > mineAt ? account : mineNow }
                applied = RepoBindings.pack(list)
            default: continue
            }
            next[k] = ["value": applied, "at": at]
        }
        for k in ["instructions", "chatProjects", "skills", "pinnedChats", "repoChats"] where next[k] == nil { next[k] = ["value": mine[k] ?? "", "at": 1.0] }
        defaults.set(next, forKey: seenKey)
        NotificationCenter.default.post(name: ChatPins.synced, object: nil)
    }

    private static func merged(account: String, device: String) -> String {
        let a = account.trimmingCharacters(in: .whitespacesAndNewlines), d = device.trimmingCharacters(in: .whitespacesAndNewlines)
        if a.isEmpty || d.contains(a) { return d }
        return d.isEmpty || a.contains(d) ? a : a + "\n" + d
    }
}
