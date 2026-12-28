// Befehle ohne „/“: Eindeutige Formulierungen werden zum passenden Befehl – „Erstelle mir ein Widget mit …“,
// „Öffne die Einstellungen“, „Mach ein Quiz über …“. Recherche, Zusammenfassen, Übersetzen und SaaS-Animationen
// erkennt schon der Server, die laufen ohne Umweg über den normalen Chat.
import Foundation

enum CommandIntent {
    private static let lead = "^\\s*(?:(?:hey|hi|hallo|ok|okay)\\s+mythos[,!.]?\\s*)?(?:(?:kannst|könntest|koenntest)\\s+du\\s+(?:mir\\s+|uns\\s+)?(?:bitte\\s+)?|bitte\\s+|jetzt\\s+)?"

    private static func match(_ text: String, _ body: String) -> [String]? {
        guard let re = try? NSRegularExpression(pattern: lead + body, options: [.caseInsensitive]),
              let m = re.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { return nil }
        return (0..<m.numberOfRanges).map { i in
            Range(m.range(at: i), in: text).map { String(text[$0]) } ?? ""
        }
    }

    private static func clean(_ s: String) -> String {
        s.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "[?!.]+$", with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Natürliche Formulierung → „/befehl …“, sonst nil.
    static func detect(_ raw: String) -> String? {
        let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, !t.hasPrefix("/"), t.count <= 1200 else { return nil }

        // Widget: „Erstelle mir ein Widget mit/für …“, „Bau ein Countdown-Widget bis …“ – aber kein Code-Widget (Flutter, React …).
        let codeWidget = t.range(of: "flutter|react|swiftui|kotlin|jetpack|android|html|css|javascript|wordpress|elementor|tkinter|\\bqt\\b|komponente|component|code", options: [.regularExpression, .caseInsensitive]) != nil
        if !codeWidget, let m = match(t, "(?:erstell\\w*|mach\\w*|bau\\w*|gestalt\\w*|design\\w*|generier\\w*|ich\\s+(?:will|möchte|hätte\\s+gern)|gib\\s+mir)\\s+(?:mir\\s+)?(?:ein(?:en)?\\s+)?(?:neues\\s+|eigenes\\s+|kleines\\s+|großes\\s+|schönes\\s+)?([\\w\\-äöüß ]{0,40}?)widget\\b\\s*([\\s\\S]*)$") {
            return "/widget " + clean((m[1] + "Widget " + m[2]).trimmingCharacters(in: .whitespaces))
        }
        // Pixelbild (PNG/P6)
        if let m = match(t, "(?:erstell\\w*|generier\\w*|mach\\w*|mal\\w*|zeichne\\w*)\\s+(?:mir\\s+)?(?:ein\\s+)?((?:(?:hd|4k)-?)?pixelbild|p6(?:-bild)?)\\s+(?:von|mit|über|ueber|:)?\\s*([\\s\\S]{3,})$") {
            let size = m[1].lowercased().contains("4k") ? "4k " : m[1].lowercased().contains("hd") ? "hd " : ""
            return "/pixelbild " + size + clean(m[2])
        }
        // Ziel
        if let m = match(t, "(?:setz\\w*\\s+(?:dir\\s+)?(?:das\\s+|als\\s+)?ziel|arbeite\\s+(?:selbstständig|selbststaendig|eigenständig|autonom)\\s+(?:daran\\s+)?(?:bis|an|weiter\\s+bis))\\s*[:,]?\\s*([\\s\\S]{5,})$") {
            return "/goal " + clean(m[1])
        }
        // Quiz
        if let m = match(t, "(?:mach\\w*|erstell\\w*|start\\w*|gib\\s+mir)\\s+(?:mir\\s+|uns\\s+)?(?:ein(?:en)?\\s+)?(?:kurzes\\s+|kleines\\s+)?quiz\\b\\s*(?:über|ueber|zu|zum\\s+thema|:)?\\s*([\\s\\S]*)$") {
            return ("/quiz " + clean(m[1])).trimmingCharacters(in: .whitespaces)
        }
        if match(t, "(?:lass\\s+uns\\s+(?:ein\\s+)?(?:party-?)?spiel\\s+spielen|spiel\\s+(?:ein\\s+)?(?:party-?)?spiel\\s+mit\\s+(?:mir|uns))\\s*[?.!]?$") != nil { return "/spiel" }

        // App-Aktionen – nur kurze, eindeutige Aufforderungen.
        guard t.split(whereSeparator: \.isWhitespace).count <= 8 else { return nil }
        let actions: [(String, String)] = [
            ("(?:öffne|oeffne|zeig\\w*|geh\\w*\\s+(?:in|zu))\\s+(?:mir\\s+)?(?:die\\s+)?einstellungen", "/einstellungen"),
            ("(?:neue[nr]?\\s+chat|neues\\s+gespräch|fang\\s+(?:einen\\s+)?neuen\\s+chat\\s+an|starte?\\s+(?:einen\\s+)?neuen\\s+chat)", "/neu"),
            ("(?:start\\w*\\s+(?:den\\s+)?sprachmodus|lass\\s+uns\\s+(?:reden|sprechen|telefonieren)|ruf\\s+mich\\s+an|sprachmodus\\s+(?:an|starten))", "/sprache"),
            ("(?:öffne|oeffne|zeig\\w*)\\s+(?:mir\\s+)?(?:meine\\s+|die\\s+)?(?:connectoren|konnektoren|connectors|integrationen)", "/connectoren"),
            ("(?:öffne|oeffne|zeig\\w*)\\s+(?:mir\\s+)?(?:meine\\s+|deine\\s+|die\\s+)?erinnerungen|was\\s+(?:weißt|weisst|merkst)\\s+du\\s+(?:dir\\s+)?(?:alles\\s+)?über\\s+mich", "/erinnerungen"),
            ("(?:öffne|oeffne|zeig\\w*)\\s+(?:mir\\s+)?(?:meine\\s+|die\\s+)?(?:eigenen\\s+)?skills", "/skills"),
            ("(?:öffne|oeffne|zeig\\w*)\\s+(?:mir\\s+)?(?:meine\\s+|die\\s+)?(?:eigenen\\s+)?anweisungen|(?:pass|passe)\\s+dich\\s+an", "/anpassen"),
            ("(?:durchsuch\\w*|such\\w*\\s+in)\\s+(?:meine[n]?\\s+)?(?:alten\\s+)?chats", "/suche"),
            ("(?:öffne|oeffne|start\\w*|geh\\w*\\s+(?:in|zu))\\s+(?:den\\s+)?code(?:-?bereich|-?modus)?", "/code"),
            ("(?:koppel\\w*\\s+(?:dich\\s+)?(?:mit\\s+)?(?:meinem\\s+|dem\\s+)?pc|verbind\\w*\\s+(?:dich\\s+)?mit\\s+(?:meinem\\s+|dem\\s+)?(?:pc|computer|rechner))", "/koppeln"),
            ("(?:zeig\\w*\\s+(?:mir\\s+)?(?:alle\\s+)?(?:befehle|commands)|welche\\s+befehle\\s+gibt\\s+es|was\\s+kannst\\s+du\\s+alles)", "/hilfe"),
            ("(?:zeig\\w*|öffne|oeffne)\\s+(?:mir\\s+)?(?:meine\\s+)?widgets", "/widgets"),
            ("(?:(?:zeig\\w*|öffne|oeffne)\\s+(?:mir\\s+)?)?(?:meinen\\s+|mein\\s+|den\\s+)?(?:mythos[-\\s]+)?(?:jahresr(?:ü|ue)ckblick|wrapped)(?:\\s+20\\d\\d)?", "/rückblick"),
        ]
        for (pattern, cmd) in actions where match(t, pattern + "\\s*[?.!]?$") != nil { return cmd }
        return nil
    }
}
