// Vorschau-Modus nur für Screenshots im Simulator (Start-Argument „-MythosDemo“): Beispieldaten, kein Netz, kein Konto.
// Im normalen Betrieb ist er aus; ein Nutzer kann ihn nicht einschalten.
import Foundation

enum Demo {
    static let on = ProcessInfo.processInfo.arguments.contains("-MythosDemo")

    /// Welcher Bildschirm gezeigt werden soll: chat, empty, drawer, settings, connectors, memories, voice, remote.
    static var screen: String {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-MythosScreen"), i + 1 < args.count else { return "chat" }
        return args[i + 1]
    }

    static let session = AuthSession(accessToken: "demo", refreshToken: "demo", expiresAt: Date().addingTimeInterval(86_400 * 365),
                                     userId: "00000000-0000-0000-0000-000000000000", email: "luan@example.com")

    static let conversations: [Conversation] = [
        ("Wetter in Chemnitz", 0.1), ("Minecraft Fabric 1.21.1 Mod", 0.6), ("Bewerbung überarbeiten", 3),
        ("Logo für den Server", 20), ("Python: Primzahlen finden", 30), ("Urlaubsplanung Italien", 50),
        ("Physik: Schwarze Löcher erklärt", 80), ("Steam-Spiel Ideen", 130), ("Rezept für Pasta", 200),
    ].enumerated().map { i, item -> Conversation in
        let date = Date().addingTimeInterval(-item.1 * 3600)
        return Conversation(id: "demo-\(i)", title: item.0, updated_at: ISO8601DateFormatter().string(from: date))
    }

    static var messages: [ChatMessage] {
        var weather: WeatherData?
        if let data = weatherJSON.data(using: .utf8) { weather = try? JSONDecoder().decode(WeatherData.self, from: data) }
        var tool = ChatMessage(role: .tool, content: "{\"results\": 3}", toolName: "notion__search")
        tool.serverId = "t"
        return [
            ChatMessage(role: .user, content: "Wie wird das Wetter morgen in Chemnitz?"),
            ChatMessage(role: .assistant, content: "Morgen wird es in **Chemnitz** wechselhaft: vormittags bewölkt bei etwa 4 °C, ab dem Nachmittag leichter Regen. Nimm am besten eine Regenjacke mit.\n\n- **Höchstwert:** 6 °C\n- **Regenrisiko:** 70 %\n- **Wind:** mäßig aus Südwest",
                        weather: weather, steps: ["Wetterdaten für Chemnitz abrufen"]),
            ChatMessage(role: .user, content: "Such in Notion nach meinen Reiseplänen"),
            tool,
            ChatMessage(role: .assistant, content: "Ich habe drei Seiten gefunden:\n\n1. **Italien 2027** – Route Rom → Florenz → Venedig\n2. **Packliste Sommer**\n3. **Budget Reisen**\n\n```python\ndef primzahlen(n):\n    return [p for p in range(2, n) if all(p % t for t in range(2, int(p ** 0.5) + 1))]\n```"),
        ]
    }

    static let suggestions = ["Wie wird das Wetter am Wochenende?", "Was soll ich in Florenz unbedingt sehen?", "Mach daraus eine Packliste"]

    static var connectors: [Connector] {
        var a = Connector(url: "https://mcp.notion.com/mcp", name: "Notion", enabled: true, config: [:])
        a.status = .ready(14)
        var b = Connector(url: "https://mcp.linear.app/mcp", name: "Linear", enabled: true, config: [:])
        b.status = .needsLogin
        var c = Connector(url: "https://mcp.context7.com/mcp", name: "Context7", enabled: true, config: [:])
        c.status = .ready(2)
        var d = Connector(url: "https://mcp.canva.com/mcp", name: "Canva", enabled: false, config: [:])
        d.status = .off
        return [a, b, c, d]
    }

    static let weatherJSON = """
    {"place":"Chemnitz","region":"Sachsen","country":"Deutschland","localTime":"2026-12-09T14:00",
     "current":{"temp":4,"feels":1,"humidity":82,"wind":14,"gusts":30,"precip":0,"code":3,"label":"Bedeckt","isDay":true},
     "hours":[{"time":"2026-12-09T14:00","temp":4,"code":3,"rainChance":20,"isDay":true},{"time":"2026-12-09T15:00","temp":4,"code":61,"rainChance":60,"isDay":true},
              {"time":"2026-12-09T16:00","temp":3,"code":61,"rainChance":70,"isDay":false},{"time":"2026-12-09T17:00","temp":3,"code":3,"rainChance":30,"isDay":false},
              {"time":"2026-12-09T18:00","temp":2,"code":2,"rainChance":10,"isDay":false},{"time":"2026-12-09T19:00","temp":2,"code":1,"rainChance":5,"isDay":false}],
     "days":[{"date":"2026-12-09","code":3,"label":"Bedeckt","max":5,"min":1,"rainChance":30},{"date":"2026-12-10","code":61,"label":"Leichter Regen","max":6,"min":2,"rainChance":70},
             {"date":"2026-12-11","code":2,"label":"Teilweise bewölkt","max":7,"min":0,"rainChance":10},{"date":"2026-12-12","code":71,"label":"Leichter Schneefall","max":1,"min":-3,"rainChance":60},
             {"date":"2026-12-13","code":0,"label":"Klar","max":2,"min":-5,"rainChance":0}],
     "focusDay":1}
    """
}
