// Gemeinsamer Werkzeugkasten (mythos-code-shared/agentkit.js) in der App: Bild-Wünsche erkennen, Werkzeug-Aufrufe
// finden, Ziel-Modus, Connector-Befehle, eigene Skills und Modell-Logos – dieselben Regeln wie Website, Mythos Code
// und Kommandozeile. Reine Textarbeit läuft in JavaScriptCore, alles mit Netz macht die App selbst.
import Foundation
import JavaScriptCore
import SwiftUI
import UIKit

enum Kit {
    static let imageTool = "bild_erstellen"
    static let skillTool = "skill_laden"
    static let showTool = "werkzeuge_zeigen"

    private static let object: JSValue? = {
        guard let ctx = SmartUI.shared, let kit = ctx.objectForKeyedSubscript("MythosKit"), kit.isObject else { return nil }
        return kit
    }()

    static func call(_ name: String, _ args: [Any] = []) -> Any? {
        guard let value = object?.invokeMethod(name, withArguments: args), !value.isUndefined, !value.isNull else { return nil }
        return value.toObject()
    }

    /// Fester Text aus dem Werkzeugkasten (z. B. das Prüfskript für Seiten).
    static func value(_ name: String) -> String? {
        guard let v = object?.forProperty(name), v.isString else { return nil }
        return v.toString()
    }
    static func gameWish(_ message: String) -> Bool { (call("gameWish", [message]) as? Bool) ?? false }
    static func gamePrompt(_ message: String, edit: Bool = false) -> String { text("gamePrompt", [message, false, edit]) }

    /// Engine-Anleitung für Film, Website oder Spiel, auch bei Änderungen an einer Datei aus dem Chat. Leer, wenn keine passt.
    static func enginePrompt(_ message: String, before: String, edit: Bool = false, connected: [String] = []) -> String {
        text("enginePrompt", [message, before, false, edit, connected.map { ["name": $0] }])
    }

    struct SiteService: Identifiable { let id: String; let name: String; let why: String; let connected: Bool; let ask: String }
    /// Dienste, die einer gerade gebauten Website helfen würden (höchstens zwei).
    static func siteServices(_ message: String, connected: [String], html: String) -> [SiteService] {
        guard html.contains("mythos-web.js"), let l = call("siteServices", [message, connected.map { ["name": $0] }, (call("langOf", [message]) as? String) ?? "de", html]) as? [[String: Any]] else { return [] }
        return l.compactMap { d in
            guard let id = d["id"] as? String, let name = d["name"] as? String else { return nil }
            return SiteService(id: id, name: name, why: (d["why"] as? String) ?? "", connected: (d["connected"] as? Bool) ?? false, ask: (d["ask"] as? String) ?? "")
        }
    }

    /// Eingefügter GitHub-Token: kommt in den Schlüsselbund, in der Nachricht steht nur noch ein Hinweis.
    static func keepToken(in message: String) -> String {
        guard message.contains("github_pat_") || message.range(of: "\\bgh[pousr]_", options: .regularExpression) != nil,
              let d = dict("takeToken", [message]), let token = d["token"] as? String, !token.isEmpty else { return message }
        GitHub.setToken(token)
        return (d["text"] as? String) ?? "GitHub-Token gespeichert."
    }

    // MARK: Anleitung nach Bedarf

    /// „Baut dein cooles Snake-Puzzle …“ – leer, wenn nichts gebaut werden soll.
    static func bankWish(_ message: String) -> Bool { (call("bankWish", [message]) as? Bool) ?? false }
    /// Große HTML-Datei aus dem Chat als Projekt, damit Änderungen in kleinen Schritten laufen.
    static func adoptFile(_ messages: [[String: Any]], _ text: String) -> BankProject? {
        guard let d = dict("adoptFile", [messages, text]), let files = d["files"] as? [String: String] else { return nil }
        return BankProject(title: d["title"] as? String ?? "Projekt", files: files, wish: d["wish"] as? String ?? "", log: d["log"] as? [String] ?? [])
    }
    static func params(_ schema: Any) -> String { text("params", [schema]) }
    // Zwischennachrichten: sofort antworten, die Arbeit läuft weiter
    static func sideRules(wish: String, doing: String, done: [String]) -> String { text("sideRules", [["wish": wish, "doing": doing, "done": done] as [String: Any]]) }
    static func sideWish(_ message: String) -> Bool { (call("sideWish", [message]) as? Bool) ?? false }
    static func sideSplit(_ answer: String, asked: String) -> (text: String, task: String) {
        let d = dict("sideSplit", [answer, asked])
        return (d?["text"] as? String ?? "Alles klar, das nehme ich beim nächsten Schritt mit auf.", d?["task"] as? String ?? asked)
    }
    static func sideNote(_ tasks: [String]) -> String { text("sideNote", [tasks]) }
    static func projectTalk(_ message: String) -> Bool { (call("projectTalk", [message]) as? Bool) ?? false }
    static func buildStatus(_ message: String) -> String { text("buildStatus", [message]) }

    /// Welche Anleitungen und Werkzeuge braucht genau diese Frage? Ergebnis: Teil nach Namen („ui“, „work“, „files“, „tools“).
    static func brief(_ o: [String: Any]) -> (String) -> String {
        guard let d = dict("brief", [o]) else { return { _ in "" } }
        return { (d[$0] as? String) ?? "" }
    }
    static func showTools(_ tools: [[String: Any]], _ service: String) -> (server: String, text: String) {
        let d = dict("showTools", [tools, service])
        return ((d?["server"] as? String) ?? "", (d?["text"] as? String) ?? "Diesen Dienst gibt es nicht.")
    }
    /// Hat kein Anbieter geantwortet? Der Server schickt dann eine Fehlerzeile als Antworttext.
    static func noAnswer(_ answer: String) -> Bool { answer.utf8.count < 400 && ((call("noAnswer", [answer]) as? Bool) ?? false) }
    static var noAnswerText: String { value("NO_ANSWER_TEXT") ?? "Gerade antwortet keiner der KI-Anbieter. Versuch es gleich noch einmal." }
    /// Der n-te neue Versuch danach (Pause, Modell, schlank, Statuszeile); nil = aufgeben.
    static func noAnswerNext(_ n: Int, model: String, patient: Bool) -> (seconds: Double, model: String, lean: Bool, note: String)? {
        guard let d = dict("noAnswerNext", [n, model, patient]), let wait = d["wait"] as? Double, let m = d["model"] as? String else { return nil }
        return (wait / 1000, m, (d["lean"] as? Bool) ?? true, (d["note"] as? String) ?? "Versucht es weiter …")
    }
    /// Anbieter mitten in der Antwort abgerissen: Fehlerzeile weg, danach geht es dort weiter.
    static func dropBroken(_ answer: String) -> (text: String, broken: Bool) {
        guard answer.suffix(60).contains("❌") || (answer.contains("<html") && !answer.contains("```")), let d = dict("dropBroken", [answer]), let t = d["text"] as? String else { return (answer, false) }
        return (t, (d["broken"] as? Bool) ?? false)
    }
    /// Dieselbe Frage ganz schlank (ohne Zusatz-Anleitung, kurzer Verlauf).
    static func leanTurn(_ messages: [[String: Any]]) -> [[String: Any]] { (call("leanTurn", [messages]) as? [[String: Any]]) ?? messages }
    /// Geht es nur um eine Änderung an einer Datei aus dem Chat?
    static func editing(_ messages: [[String: Any]]) -> Bool { (call("editing", [messages]) as? Bool) ?? false }
    /// Endet der Text mitten im Satz?
    /// Hat die Antwort das Ergebnis nur angekündigt? Dann der Auftrag, es jetzt zu liefern, sonst leer.
    static func promised(_ ask: String, _ answer: String) -> String { answer.utf8.count > 1200 ? "" : text("promised", [ask, answer]) }
    static func proseCut(_ answer: String) -> Bool { (call("proseCut", [answer]) as? Bool) ?? false }

    /// Spiele-Engine und Sprache des Nutzers hinter der letzten Nachricht (geht nur an das Modell, nicht in den Verlauf).
    /// `edits`: Will der Nutzer etwas an einer Datei aus dem Chat geändert haben, schreibt Mythos nur die betroffenen Stellen.
    static func lastTurn(_ messages: [[String: Any]], edits: Bool = false) -> [[String: Any]] {
        (call("lastTurn", [messages, ["edits": edits, "home": Locale.preferredLanguages.first ?? "de"]]) as? [[String: Any]]) ?? messages
    }

    // MARK: Gezielte Änderungen (SUCHEN/ERSETZEN statt alles neu)

    struct Patch { let text: String, applied: Int, fix: String? }

    /// Änderungsblöcke in die letzte Fassung der Datei einsetzen. nil = die Antwort enthält keine.
    static func applyAnswer(_ answer: String, _ messages: [[String: Any]]) -> Patch? {
        guard answer.contains("<<<<<"), let d = dict("applyAnswer", [answer, messages]), let done = d["text"] as? String else { return nil }
        let failed = (d["failed"] as? [Any]) ?? []
        return Patch(text: done, applied: (d["applied"] as? NSNumber)?.intValue ?? 0, fix: failed.isEmpty ? nil : text("editFix", [failed]))
    }
    /// Wie viele Änderungsblöcke hat die (noch laufende) Antwort schon begonnen?
    static func editStarts(_ answer: String) -> Int { answer.contains("<<<<<") ? ((call("editStarts", [answer]) as? NSNumber)?.intValue ?? 0) : 0 }
    static func editProse(_ answer: String) -> String { answer.contains("<<<<<") ? ((call("editProse", [answer]) as? String) ?? answer) : answer }

    /// Eigene Bilder im Spiel: Platzhalter „mythos-bild-1“ durch die echte Adresse ersetzen.
    static func fillPics(_ answer: String, _ messages: [[String: Any]]) -> String {
        guard answer.contains("mythos-bild-") else { return answer }
        return (call("fillPics", [answer, call("gamePics", [messages]) ?? []]) as? String) ?? answer
    }

    // MARK: Feste Antworten

    struct Reel { let wait: Double, status: String, text: String }

    /// Ausweich-Adresse eines früheren Edits in alten Chats, falls die Website noch nicht auf dem neuesten Stand ist.
    static func editBackup(_ url: URL) -> URL? { (call("editBackup", [url.absoluteString]) as? String).flatMap { $0.isEmpty ? nil : URL(string: $0) } }

    /// „Mach das Bild zu 3D“: fertige Antwort samt Seite, ohne dass ein Modell sie schreiben muss.
    static func modelReel(_ message: String, photo: String?) -> Reel? {
        guard let photo, let said = call("modelAnswer", [message, [photo]]) as? String, !said.isEmpty else { return nil }
        return Reel(wait: 1.2, status: "Baut die 3D-Figur …", text: said)
    }
    static func fixStatus(_ problems: [String], round: Int) -> String { text("fixStatus", [problems, round]) }
    static func gameFix(_ problems: [String], round: Int) -> String { text("gameFix", [problems, round]) }
    /// Mitten in einem Codeblock, Werkzeug-Aufruf oder einer Seite abgebrochen?
    static func cutOff(_ answer: String) -> Bool { (call("cutOff", [answer]) as? Bool) ?? false }
    /// Schleife („</tool></tool>…“) oder erfundenes Ergebnis: der brauchbare Text davor, sonst nil.
    static func runaway(_ answer: String) -> String? { call("runaway", [answer]) as? String }
    static func join(_ before: String, _ more: String) -> String { (call("joinCut", [before, more]) as? String) ?? before + more }
    // Sprachmodus: Arbeit erkennen, Antwort und Auftrag trennen, „fertig“ sagen.
    static func voiceRules(_ lang: String, info: String) -> String { text("voiceRules", [lang, info]) }
    static func voiceLang(_ said: String, base: String) -> String { let l = text("voiceLang", [said, base]); return l.isEmpty ? base : l }

    /// Kurzer fester Satz; `clip` ist die mitgelieferte Aufnahme dazu.
    struct VoiceLine { let say: String; let clip: String; let lang: String }
    private static func line(_ d: [String: Any]?) -> VoiceLine? {
        guard let d, let say = d["say"] as? String, let lang = d["lang"] as? String else { return nil }
        return VoiceLine(say: say, clip: (d["key"] as? String) ?? (d["clip"] as? String) ?? "", lang: lang)
    }
    static func voiceClip(_ key: String, lang: String) -> VoiceLine? { line(dict("voiceClip", [key, lang])) }
    static func voiceFiller(_ said: String, lang: String, first: Bool = false) -> VoiceLine? { line(dict("voiceFiller", [said, lang, first])) }
    /// Hallo, Datum, Uhrzeit …: sofortige Antwort ohne KI (`clip` leer = der Text wird vertont).
    static func voiceQuick(_ said: String, lang: String) -> VoiceLine? { line(dict("voiceQuick", [said, lang])) }
    static func voiceDate(_ lang: String) -> String { text("voiceDate", [lang]) }
    static func voiceAsk(_ said: String, active: Bool) -> String { text("voiceAsk", [said, active]) }
    static func voiceStatus(active: Bool, queued: Bool = false, seconds: Double = 0, step: String = "", lang: String) -> String {
        text("voiceStatus", [["active": active, "queued": queued, "seconds": seconds, "step": step] as [String: Any], lang])
    }
    /// Was der Mensch gesagt hat, wenn das Mikrofon auch Mythos selbst hört ("" = nur Echo).
    /// So lange muss es am Mikrofon wirklich still sein, bevor Mythos antwortet.
    static func voicePause(_ said: String) -> TimeInterval { ((call("voicePause", [said]) as? NSNumber)?.doubleValue ?? 500) / 1000 }
    static func voiceHeard(_ heard: String, spoken: String) -> String { text("voiceHeard", [heard, spoken]) }
    static func voiceTask(_ said: String, coding: Bool, lang: String) -> (task: String, line: VoiceLine)? {
        let d = dict("voiceTask", [said, ["coding": coding, "lang": lang] as [String: Any]])
        guard let task = d?["task"] as? String, let l = line(d) else { return nil }
        return (task, l)
    }
    static func voiceSplit(_ answer: String) -> (text: String, task: String) {
        guard answer.contains("["), let d = dict("voiceSplit", [answer]) else { return (answer, "") }
        return ((d["text"] as? String) ?? answer, (d["task"] as? String) ?? "")
    }
    static func voiceDone(_ answer: String, ok: Bool) -> String { text("voiceDone", [answer, ok]) }
    static var continuePrompt: String { value("CONTINUE") ?? "Schreib genau ab dem letzten Zeichen weiter." }

    private static func dict(_ name: String, _ args: [Any]) -> [String: Any]? { call(name, args) as? [String: Any] }
    private static func text(_ name: String, _ args: [Any]) -> String { (call(name, args) as? String) ?? "" }

    // MARK: Antworten

    /// Werkzeug-Aufruf in einer Antwort, auch als nacktes JSON. `names` = alle erlaubten Werkzeuge.
    static func findCall(_ answer: String, names: [String]) -> (name: String, arguments: [String: Any])? {
        guard let d = dict("findCall", [answer, names]), let name = d["name"] as? String, !name.isEmpty else { return nil }
        return (name, (d["arguments"] as? [String: Any]) ?? [:])
    }

    /// Antwort ohne nackte Werkzeug-Aufrufe und Selbstgespräche.
    static func clean(_ answer: String) -> String {
        // Der Umweg über JavaScript lohnt nur, wenn überhaupt etwas zu entfernen sein könnte.
        guard answer.range(of: "\"(?:name|tool)\"\\s*:|```|</?(?:tool|think)", options: .regularExpression) != nil else { return answer }
        guard let cleaned = call("cleanReply", [answer]) as? String else { return answer }
        return (call("hideOpenCall", [cleaned]) as? String) ?? cleaned
    }

    // MARK: Bilder

    struct Wish {
        let mode: String, prompt: String, width: Int, height: Int
        var js: [String: Any] { ["mode": mode, "prompt": prompt, "width": width, "height": height] }
    }

    /// Will jemand ein Bild? `photo`: ein Foto hängt an, `last`: die letzte Antwort war ein Bild.
    static func imageWish(_ message: String, photo: Bool, last: Bool) -> Wish? {
        guard let d = dict("imageWish", [message, ["photo": photo, "last": last]]), let mode = d["mode"] as? String else { return nil }
        return Wish(mode: mode, prompt: (d["prompt"] as? String) ?? "",
                    width: (d["width"] as? NSNumber)?.intValue ?? 1024, height: (d["height"] as? NSNumber)?.intValue ?? 1024)
    }

    static func imagePromptAsk(_ wish: Wish, recent: String) -> String { text("imagePromptAsk", [wish.js, recent]) }
    static func imagePrompt(from answer: String, wish: Wish) -> String { text("imagePromptFrom", [answer, wish.js]) }
    static func imageRequest(_ o: [String: Any]) -> [String: Any]? { dict("imageRequest", [o]) }
    static func imageResult(_ body: String) -> [String: Any] {
        dict("imageResult", [body]) ?? ["error": "failed", "message": "Unerwartete Antwort"]
    }
    static func imageError(_ r: [String: Any], mode: String, prompt: String, said: String) -> String {
        text("imageError", [r, mode, prompt, said])
    }

    // MARK: Musik

    /// Will jemand einen Song? `last`: Die letzte Antwort war ein Song, dann gehen auch „schneller“ oder „als Techno“.
    static func musicWish(_ message: String, last: Bool) -> (prompt: String, help: Bool, again: Bool)? {
        guard let d = dict("musicWish", [message, last]) else { return nil }
        return ((d["prompt"] as? String) ?? "", (d["help"] as? Bool) ?? false, (d["again"] as? Bool) ?? false)
    }
    static func musicSaid(_ spec: SongSpec) -> String { text("musicSaid", [spec.json]) }
    static var musicHelp: String { value("MUSIC_HELP") ?? "" }

    // MARK: Hinweise fürs Modell

    static func toolsPrompt(skills: [[String: Any]]) -> String { text("toolsPrompt", [["image": true, "skills": skills]]) }

    // MARK: Ziel-Modus

    struct GoalCheck {
        let done: Bool, weak: Bool, js: [String: Any]
    }

    static func goalPrompt(_ goal: String, step: Int, max: Int) -> String { text("goalPrompt", [goal, step, max]) }

    static func goalCheck(_ answer: String, step: Int, before: [String], image: Bool, tool: Bool) -> GoalCheck {
        let d = dict("goalCheck", [answer, ["step": step, "before": before, "image": image, "tool": tool] as [String: Any]]) ?? [:]
        return GoalCheck(done: (d["done"] as? NSNumber)?.boolValue ?? false, weak: (d["weak"] as? NSNumber)?.boolValue ?? false, js: d)
    }

    static func goalStep(_ goal: String, step: Int, check: GoalCheck) -> String {
        let t = text("goalStep", [goal, step, check.js])
        return t.isEmpty ? "Weiter mit Schritt \(step)." : t
    }

    // MARK: Befehle

    struct Command: Hashable { let cmd: String, desc: String, server: String, tool: String }

    static func connectorCommands(_ servers: [[String: Any]], taken: [String]) -> [Command] {
        guard !servers.isEmpty, let list = call("connectorCommands", [servers, taken]) as? [[String: Any]] else { return [] }
        return list.compactMap { d in
            guard let cmd = d["cmd"] as? String, let server = d["server"] as? String else { return nil }
            return Command(cmd: cmd, desc: (d["desc"] as? String) ?? "", server: server, tool: (d["tool"] as? String) ?? "")
        }
    }

    /// „/notion Hausaufgaben“ → Auftrag für den Connector, sonst nil.
    static func connectorTask(_ message: String, _ commands: [Command]) -> String? {
        let list = commands.map { ["cmd": $0.cmd, "server": $0.server, "tool": $0.tool] }
        return dict("connectorTask", [message, list])?["prompt"] as? String
    }

    // MARK: Skills

    static func parseSkill(_ markdown: String, fallback: String = "") -> UserSkill? {
        dict("parseSkill", [markdown, fallback]).flatMap(UserSkill.init(js:))
    }
    static func slug(_ name: String) -> String { text("slug", [name]) }
    static func githubRef(_ input: String) -> [String: Any]? { dict("githubRef", [input]) }
    static func skillPaths(_ files: [String], under path: String) -> [String] { (call("skillPaths", [files, path]) as? [String]) ?? [] }

    /// Passende Skills zur Nachricht (höchstens zwei).
    static func matchingSkills(_ message: String, _ skills: [UserSkill]) -> [UserSkill] {
        guard !skills.isEmpty, let hits = call("matchOwn", [message, skills.map(\.js)]) as? [[String: Any]] else { return [] }
        let ids = hits.compactMap { $0["id"] as? String }
        return skills.filter { ids.contains($0.id) }
    }

    // MARK: Logos

    /// Blätter des Logos einer Modellfamilie: SVG-Pfad und ob es ein blasseres hinteres Blatt ist.
    static func logo(_ family: String) -> [LogoPart] { logos[family] ?? logos["v2"] ?? [] }

    struct LogoPart { let path: String, back: Bool }
    private static let logos: [String: [LogoPart]] = {
        guard let all = object?.objectForKeyedSubscript("LOGOS")?.toObject() as? [String: Any] else { return [:] }
        return all.mapValues { value in
            ((value as? [[Any]]) ?? []).compactMap { p in
                guard let d = p.first as? String else { return nil }
                return LogoPart(path: d, back: p.count > 1 && ((p[1] as? NSNumber)?.boolValue ?? false))
            }
        }
    }()
}

// MARK: - Bilder über AI Create (kostenlos, ohne Konto)

enum AIImage {
    enum Outcome { case image(url: String), failed(String) }

    private static let endpoint = URL(string: "https://aicreate.com/api/mcp")!

    /// Erstellen, Sticker oder Bearbeiten. Das fertige Bild liegt danach bei den Chat-Dateien des Nutzers.
    static func make(mode: String, prompt: String, width: Int, height: Int, photo: String?, said: String) async -> Outcome {
        var request: [String: Any] = ["mode": mode, "prompt": prompt, "width": width, "height": height]
        if mode == "edit" {
            guard let photo else { return .failed("Zum Bearbeiten brauche ich ein Bild. Häng eins an und schreib dazu, was sich ändern soll.") }
            guard let ready = await prepared(photo) else { return .failed("Dieses Bild kann ich nicht öffnen. Nimm am besten JPG oder PNG.") }
            request["photo"] = ready
        }
        var r = await ask(request)
        // Aufträge, die noch rechnen: der Dienst hält die Anfrage selbst offen, danach wird weitergefragt.
        for _ in 0..<9 where r["image"] == nil && r["error"] == nil {
            if Task.isCancelled { return .failed("Abgebrochen.") }
            r = await ask(r)
        }
        if Task.isCancelled { return .failed("Abgebrochen.") }
        guard let image = r["image"] as? [String: Any], let b64 = image["data"] as? String,
              let data = Data(base64Encoded: b64.replacingOccurrences(of: "^data:[^,]*,", with: "", options: .regularExpression), options: .ignoreUnknownCharacters) else {
            let why = r["error"] == nil ? ["error": "busy"] : r
            return .failed(Kit.imageError(why, mode: mode, prompt: prompt, said: said))
        }
        let mime = (image["mimeType"] as? String) ?? "image/png"
        let ext = mime.contains("webp") ? "webp" : mime.contains("jp") ? "jpg" : "png"
        do { return .image(url: try await Uploader.upload(data, name: "mythos-bild.\(ext)", mime: mime).url) }
        catch { return .failed("Das Bild ist fertig, konnte aber nicht gespeichert werden. Versuch es bitte noch einmal.") }
    }

    private static func ask(_ o: [String: Any]) async -> [String: Any] {
        guard let call = Kit.imageRequest(o), let body = try? JSONSerialization.data(withJSONObject: call) else { return ["error": "failed"] }
        var req = URLRequest(url: endpoint)
        req.httpMethod = "POST"
        req.httpBody = body
        req.timeoutInterval = 150
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json, text/event-stream", forHTTPHeaderField: "Accept")
        guard let (data, response) = try? await URLSession.shared.data(for: req) else { return ["error": "network"] }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let text = String(decoding: data, as: UTF8.self)
        guard (200..<300).contains(status) || text.contains("\"jsonrpc\"") else { return ["error": status == 429 ? "busy" : "network"] }
        return Kit.imageResult(text)
    }

    /// Foto fürs Bearbeiten: JPEG, lange Seite höchstens 1024, Kanten durch 16 teilbar.
    private static func prepared(_ address: String) async -> [String: Any]? {
        guard let url = URL(string: address), let (data, _) = try? await URLSession.shared.data(from: url), let image = UIImage(data: data) else { return nil }
        let k = min(1, 1024 / max(image.size.width, image.size.height))
        func side(_ v: CGFloat) -> CGFloat { max(256, (v * k / 16).rounded() * 16) }
        let size = CGSize(width: side(image.size.width), height: side(image.size.height))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let small = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        guard var jpeg = small.jpegData(compressionQuality: 0.92) else { return nil }
        if jpeg.count > 2_100_000, let less = small.jpegData(compressionQuality: 0.75) { jpeg = less }
        return ["data": "data:image/jpeg;base64," + jpeg.base64EncodedString(), "width": Int(size.width), "height": Int(size.height)]
    }
}

// MARK: - Logo je Modellfamilie

/// Ein Blatt aus einem SVG-Pfad (M, L, C, z mit absoluten Werten, 24er-Raster).
struct SVGPetal: Shape {
    let data: String

    func path(in rect: CGRect) -> Path {
        let k = min(rect.width, rect.height) / 24
        var path = Path(), numbers: [CGFloat] = [], command: Character = "M"
        func point(_ i: Int) -> CGPoint { CGPoint(x: rect.minX + numbers[i] * k, y: rect.minY + numbers[i + 1] * k) }
        func flush() {
            switch command {
            case "M": if numbers.count >= 2 { path.move(to: point(0)) }
            case "L": for i in stride(from: 0, to: numbers.count - 1, by: 2) { path.addLine(to: point(i)) }
            case "C": for i in stride(from: 0, to: numbers.count - 5, by: 6) { path.addCurve(to: point(i + 4), control1: point(i), control2: point(i + 2)) }
            default: break
            }
            numbers = []
        }
        var current = ""
        func number() { if let v = Double(current) { numbers.append(CGFloat(v)) }; current = "" }
        for ch in data {
            if ch.isLetter {
                number(); flush()
                command = ch
                if ch == "z" || ch == "Z" { path.closeSubpath() }
            } else if ch == " " || ch == "," { number()
            } else if ch == "-" { number(); current = "-"
            } else { current.append(ch) }
        }
        number(); flush()
        return path
    }
}

struct ModelLogo: View {
    let family: String
    var size: CGFloat = 20

    var body: some View {
        let parts = Kit.logo(family)
        ZStack {
            ForEach(parts.indices, id: \.self) { i in
                SVGPetal(data: parts[i].path).fill(Self.color(family)).opacity(parts[i].back ? 0.5 : 1)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    static func color(_ family: String) -> Color { Color(uiColor(family)) }

    private static func uiColor(_ family: String) -> UIColor {
        switch family {
        // Dieselben Farben wie im Modell-Katalog (modelCatalog.ts, theme.a).
        case "pebble": return UIColor(rgb: 0xA8A29E)
        case "v1": return UIColor(rgb: 0xFACC15)
        case "code11": return UIColor(rgb: 0x22D3EE)
        case "v2": return UIColor(rgb: 0xF59E0B)
        default: return UIColor(rgb: 0x34D399)
        }
    }

    /// Menüs zeigen nur echte Bilder, keine SwiftUI-Formen.
    @MainActor
    static func image(_ family: String) -> Image {
        if let done = cache[family] { return Image(uiImage: done) }
        let size = CGSize(width: 22, height: 22)
        let drawn = UIGraphicsImageRenderer(size: size).image { _ in
            for part in Kit.logo(family) {
                let shape = UIBezierPath(cgPath: SVGPetal(data: part.path).path(in: CGRect(origin: .zero, size: size)).cgPath)
                uiColor(family).withAlphaComponent(part.back ? 0.5 : 1).setFill()
                shape.fill()
            }
        }.withRenderingMode(.alwaysOriginal)
        cache[family] = drawn
        return Image(uiImage: drawn)
    }
    @MainActor private static var cache: [String: UIImage] = [:]
}
