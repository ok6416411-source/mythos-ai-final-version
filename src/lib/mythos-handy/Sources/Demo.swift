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
        return Conversation(id: "demo-\(i)", title: item.0, updated_at: ISO8601DateFormatter().string(from: date), mode: [1, 4].contains(i) ? "code" : "general")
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

    /// Fertige Seite als Karte, darunter eine Nachbesserung, die gerade getestet wird.
    static var resultMessages: [ChatMessage] {
        let page = #"""
        ```html
        <!doctype html><html lang="de"><head><meta charset="utf-8"><title>Sternenjäger</title>
        <style>body{margin:0;background:#141b2a;height:100vh}canvas{width:100%;height:100%}</style></head><body><canvas id="c" width="390" height="700"></canvas>
        <script>const x=document.getElementById("c").getContext("2d");for(let i=0;i<70;i++){x.fillStyle=i%9?"#8fa3c8":"#f2c879";x.beginPath();x.arc((i*97)%390,(i*211)%700,i%9?1.6:5,0,7);x.fill()}
        x.fillStyle="#8fc0a9";x.beginPath();x.moveTo(195,300);x.lineTo(225,370);x.lineTo(165,370);x.fill()</script></body></html>
        ```
        """#
        var live = ChatMessage(role: .assistant, content: "Der Sternenjäger bekommt Gegner und einen Endgegner.\n\n" + page)
        live.streaming = true
        live.status = "Testet das Ergebnis …"
        live.startedAt = Date().addingTimeInterval(-24)
        return [
            ChatMessage(role: .user, content: "Bau mir ein Weltraumspiel"),
            ChatMessage(role: .assistant, content: "Dein Sternenjäger ist fertig: Zieh das Schiff mit dem Finger und sammle die goldenen Sterne.\n\n" + page),
            ChatMessage(role: .user, content: "Mach noch Gegner rein"),
            live,
        ]
    }

    /// Widget aus dem Chat: Vorschau mit Countdown, Fortschritt und Checkliste.
    static var widgetMessages: [ChatMessage] {
        [
            ChatMessage(role: .user, content: "Erstelle mir ein Widget mit einem Countdown bis zu den Sommerferien und meinen Lernaufgaben"),
            ChatMessage(role: .assistant, content: #"""
            Hier ist dein Lern-Widget – tippe auf „Zum Home-Bildschirm hinzufügen“.

            ```mythos-widget
            {"name":"Sommerferien","symbol":"sun.max.fill",
             "theme":{"background":["#0F2027","#2C5364"],"text":"#FFFFFF","accent":"#FFD166"},
             "items":[
              {"type":"countdown","date":"2027-07-12","label":"bis zu den Sommerferien"},
              {"type":"progress_date","start":"2026-09-01","end":"2027-07-12","label":"Schuljahr"},
              {"type":"checklist","items":["Mathe: Aufgaben S. 84","Englisch: Vokabeln Unit 5","Info: P1–P6 wiederholen"]}
             ]}
            ```
            """#),
            ChatMessage(role: .user, content: "Widget mit Wetter, Würfel, Bildschirmzeit-Diagramm und Frag Mythos"),
            ChatMessage(role: .assistant, content: #"""
            Hier ist dein Tages-Widget.

            ```mythos-widget
            {"name":"Fokus & Wetter","symbol":"cloud.sun.fill",
             "theme":{"background":["#1B2430","#2C3E50"],"text":"#FFFFFF","accent":"#00D1D1"},
             "state":{"wurf":""},
             "items":[{"type":"weather","place":"Chemnitz"},
              {"type":"chart","values":[3,5,2,4,6],"labels":["Mo","Di","Mi","Do","Fr"],"label":"Bildschirmzeit (Std.)"},
              {"type":"value","value":"🎲 {wurf}","label":"Würfel"},
              {"type":"buttons","buttons":[{"label":"Würfeln","symbol":"dice.fill","action":"random","key":"wurf","min":1,"max":6}]},
              {"type":"ask","label":"Was soll ich heute machen?","prompt":"Was soll ich heute machen?"}]}
            ```
            """#),
            ChatMessage(role: .user, content: "Widget mit Tierbildern, die ich durchschalten kann"),
            ChatMessage(role: .assistant, content: #"""
            Tippe auf „Nächstes Tier“ – Bild und Name wechseln.

            ```mythos-widget
            {"name":"Tier des Tages","symbol":"pawprint.fill",
             "theme":{"background":["#16222A","#3A6073"],"text":"#FFFFFF","accent":"#F7C873"},
             "state":{"tier":"Pferd","bild":"https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Nokota_Horses_cropped.jpg/330px-Nokota_Horses_cropped.jpg"},
             "items":[{"type":"image","url":"{bild}","label":"{tier}"},
              {"type":"buttons","buttons":[{"label":"Nächstes Tier","symbol":"arrow.right","action":"cycle","key":"bild",
                "values":["https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Nokota_Horses_cropped.jpg/330px-Nokota_Horses_cropped.jpg",
                          "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Cat03.jpg/330px-Cat03.jpg"],
                "key2":"tier","values2":["Pferd","Katze"]}]}]}
            ```
            """#),
            ChatMessage(role: .user, content: "Bau mir ein 2048-Widget, das man mit Pfeilen spielen kann"),
            ChatMessage(role: .assistant, content: #"""
            Hier ist 2048 zum Spielen direkt auf dem Home-Bildschirm.

            ```mythos-widget
            {"name":"2048","symbol":"gamecontroller.fill",
             "theme":{"background":["#3B2F27","#7A6352"],"text":"#FFFFFF","accent":"#EDC22E"},
             "items":[{"type":"game"}]}
            ```
            """#),
            ChatMessage(role: .user, content: "Und ein Widget, wie oft Caracalla heute gefüttert wurde"),
            ChatMessage(role: .assistant, content: #"""
            Tippe auf „Gefüttert“ – das Widget zählt mit und merkt sich die Uhrzeit.

            ```mythos-widget
            {"name":"Caracalla","symbol":"pawprint.fill",
             "theme":{"background":["#2D1B10","#8A5A35"],"text":"#FFF8F0","accent":"#F4B860"},
             "state":{"futter":2,"zuletzt":""},
             "items":[{"type":"value","value":"{futter}× gefüttert","label":"Zuletzt {zuletzt|ago}"},
              {"type":"buttons","buttons":[{"label":"Gefüttert","symbol":"plus","action":"add","key":"futter","stamp":"zuletzt"},
               {"label":"Neuer Tag","symbol":"arrow.counterclockwise","action":"reset"}]},
              {"type":"checklist","items":["Heu","Wasser","Möhren"]}]}
            ```
            """#),
            ChatMessage(role: .user, content: "Mach ein Snake-Widget, das sich pro Tipp ein Stück bewegt"),
            ChatMessage(role: .assistant, content: "Jeder Pfeil bewegt die Schlange ein Kästchen weiter.\n\n```mythos-widget\n{\"name\":\"Snake\",\"symbol\":\"gamecontroller.fill\",\"theme\":{\"background\":[\"#1b2417\",\"#10160e\"],\"text\":\"#f3f5ee\",\"accent\":\"#8fc079\"}}\n---\n" + WidgetProgram.sample + "\n```"),
        ]
    }

    /// Intelligente Oberfläche: Rückfrage, Rechner mit Diagramm, Balkendiagramm.
    static var uiMessages: [ChatMessage] {
        [
            ChatMessage(role: .user, content: "Hilf mir beim Sparen für ein neues iPhone"),
            ChatMessage(role: .assistant, content: #"""
            Gute Idee! Mit dem Rechner siehst du sofort, wann du es dir leisten kannst.

            ```mythos-ui
            {"blocks":[
             {"type":"question","question":"Welches Modell willst du?","options":["iPhone 17","iPhone 17 Pro",{"label":"iPhone Air","text":"dünn und leicht"}]},
             {"type":"calculator","title":"Sparrechner","description":"Probiere die Regler aus.","inputs":[
               {"id":"rate","label":"Monatlich sparen","min":10,"max":300,"step":10,"value":120,"format":"eur"},
               {"id":"n","label":"Monate","min":1,"max":24,"step":1,"value":9,"format":"int"}],
              "outputs":[{"id":"total","label":"Gespart","expr":"rate*n","format":"eur"},{"label":"Noch bis 1.199 €","expr":"max(0,1199-rate*n)","format":"eur"}]},
             {"type":"chart","kind":"bar","title":"Ausgaben pro Monat","labels":["Jul","Aug","Sep","Okt","Nov"],"series":[{"name":"Ausgaben","data":[420,380,510,300,290]}],"format":"eur"}
            ]}
            ```
            """#),
        ]
    }

    /// Fotos aus dem Internet: Karten mit und ohne Bild-Stichwort, ein großes Bild.
    /// /pixelbild: Pixelbild mit PNG-/P6-Knöpfen.
    /// Werkzeuge und Nachdenk-Anzeige mitten in der Arbeit.
    static var workMessages: [ChatMessage] {
        var done = ChatMessage(role: .assistant, content: "Die Woche wird mild: bis 14 °C, ab Donnerstag Regen.",
                               steps: ["Wetterdaten für Berlin abrufen", "Sucht im Web: Wetter Berlin Woche"])
        done.thought = 6
        var search = ChatMessage(role: .tool, content: #"{"results":[{"title":"Projektplan Q1"},{"title":"Projektplan Website"},{"title":"Projektplan alt"}]}"#, toolName: "notion__notion-search")
        search.toolDetail = "„Projektplan“"
        search.toolSeconds = 0.8
        var fetch = ChatMessage(role: .tool, content: "", toolName: "notion__notion-fetch")
        fetch.streaming = true
        fetch.startedAt = Date().addingTimeInterval(-3)
        fetch.toolDetail = "„Projektplan Q1“"
        var canva = ChatMessage(role: .tool, content: "Fehler: Canva hat die Anfrage abgelehnt (401).", toolName: "canva__generate-design")
        canva.toolSeconds = 1.4
        canva.toolArgs = #"{"brief":"Poster für ein Sommerfest","design_type":"poster","user_intent":"Poster erstellen"}"#
        var thinking = ChatMessage(role: .assistant, content: "", steps: ["Notion · Sucht „Projektplan“"])
        thinking.streaming = true
        thinking.status = "Lesen in Notion …"
        thinking.startedAt = Date().addingTimeInterval(-7)
        return [
            ChatMessage(role: .user, content: "Wie wird das Wetter diese Woche in Berlin?"),
            done,
            ChatMessage(role: .user, content: "Such in Notion meinen Projektplan und fass ihn zusammen"),
            canva, search, fetch, thinking,
        ]
    }

    /// Code-Sitzung im Repo, Canva-Bild direkt unter dem Werkzeug, HTML-Spiel als Live-Vorschau.
    static var codeMessages: [ChatMessage] {
        var tree = ChatMessage(role: .tool, content: "Branch main – 4 Einträge:\nREADME.md\nindex.html\nsrc/\nsrc/game.js", toolName: "repo__baum")
        tree.toolSeconds = 0.6
        var read = ChatMessage(role: .tool, content: "src/game.js (120 Zeilen)", toolName: "repo__lesen")
        read.toolArgs = #"{"pfad":"src/game.js"}"#
        read.toolSeconds = 0.4
        var write = ChatMessage(role: .tool, content: "Geschrieben: src/game.js (134 Zeilen) · Commit a1b2c3d auf mythos/20261214-1712", toolName: "repo__ersetzen")
        write.toolArgs = #"{"pfad":"src/game.js","alt":"speed = 2","neu":"speed = 3"}"#
        write.toolSeconds = 1.1
        var running = ChatMessage(role: .tool, content: "", toolName: "repo__ci")
        running.streaming = true
        running.startedAt = Date().addingTimeInterval(-2)
        var canva = ChatMessage(role: .tool, content: #"{"job":{"status":"success","result":{"design":{"title":"Sonnensystem","thumbnail":{"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/c/cb/Planets2013.svg/500px-Planets2013.svg.png"}}}}}"#,
                                toolName: "canva__get-create-design-async-job")
        canva.toolSeconds = 5.2
        return [
            ChatMessage(role: .user, content: "Mach den Spieler schneller und prüf, ob die Tests laufen"),
            tree, read, write,
            ChatMessage(role: .assistant, content: "Ich habe die Geschwindigkeit in `src/game.js` von 2 auf 3 erhöht. Jetzt prüfe ich die GitHub Actions."),
            running,
            ChatMessage(role: .user, content: "Erstelle in Canva eine Präsentation über das Sonnensystem"),
            canva,
            ChatMessage(role: .assistant, content: #"""
            Fertig! Dazu ein kleines Spiel:

            ```datei:sterne.html
            <!doctype html><html><head><style>body{margin:0;background:#0b1026;color:#fff;font:16px system-ui;display:grid;place-items:center;height:100vh}</style></head>
            <body><canvas id="c" width="320" height="200"></canvas><script>
            const c=document.getElementById('c').getContext('2d');for(let i=0;i<120;i++){c.fillStyle='rgba(255,255,255,'+Math.random()+')';c.fillRect(Math.random()*320,Math.random()*200,2,2)}
            c.fillStyle='#ffd166';c.beginPath();c.arc(160,100,28,0,7);c.fill();addEventListener('keydown',e=>{});
            </script></body></html>
            ```
            """#),
        ]
    }

    static let pcProjects = [
        RemoteProject(path: "/pixel-quest", name: "Pixel Quest", active: true, chats: [
            .init(id: "a", title: "Level 3 mit Endgegner", updated: Date().addingTimeInterval(-1500)),
            .init(id: "b", title: "Töne und Musik", updated: Date().addingTimeInterval(-90_000)),
        ]),
        RemoteProject(path: "/webseite", name: "Webseite", active: false, chats: [
            .init(id: "c", title: "Startseite neu gestalten", updated: Date().addingTimeInterval(-300_000)),
        ]),
    ]

    static let skills = [
        UserSkill(id: "referate", name: "Referate", description: "Wenn ich ein Referat für die Schule brauche", text: "1. Frag nach Thema und Dauer.\n2. Erst eine Gliederung, dann der Text."),
        UserSkill(id: "pdf", name: "pdf", description: "PDF-Dateien lesen und füllen", text: "# PDF", source: "github.com/anthropics/skills/pdf", on: false),
    ]

    /// KI-Bild und danach eine Änderung daran.
    static var imageMessages: [ChatMessage] {
        let icon = Config.page("/icon-512.png").absoluteString
        return [
            ChatMessage(role: .user, content: "Mach mir ein Bild von einer Blüte aus Glas"),
            ChatMessage(role: .assistant, content: "", imageURL: icon),
        ]
    }

    static var pixelMessages: [ChatMessage] {
        [
            ChatMessage(role: .user, content: "/pixelbild Leuchtturm bei Sonnenuntergang"),
            ChatMessage(role: .assistant, content: #"""
            Hier ist dein Bild:

            ```svg
            <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
            <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1b4a"/><stop offset=".55" stop-color="#f2765a"/><stop offset="1" stop-color="#ffd08a"/></linearGradient>
            <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff4c2"/><stop offset="1" stop-color="#ffb25c" stop-opacity="0"/></radialGradient>
            <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0735f"/><stop offset="1" stop-color="#1d2546"/></linearGradient>
            <filter id="blur"><feGaussianBlur stdDeviation="6"/></filter></defs>
            <rect width="1024" height="1024" fill="url(#s)"/>
            <circle cx="380" cy="600" r="220" fill="url(#sun)"/><circle cx="380" cy="600" r="70" fill="#fff1c9"/>
            <rect y="640" width="1024" height="384" fill="url(#sea)"/>
            <path d="M0 640 C 200 620 340 660 520 640 S 860 620 1024 645 V 700 H 0 Z" fill="#c9604f" opacity=".6" filter="url(#blur)"/>
            <path d="M560 1024 L600 640 Q 700 600 800 640 L 860 1024 Z" fill="#1a1530"/>
            <path d="M690 640 L705 380 H745 L760 640 Z" fill="#f4efe6"/><path d="M693 590 H757 L760 620 H690 Z M698 500 H752 L755 530 H695 Z M702 420 H748 L750 450 H700 Z" fill="#c8323a"/>
            <rect x="695" y="350" width="60" height="34" rx="6" fill="#2a2440"/><circle cx="725" cy="366" r="12" fill="#ffe9a8"/>
            <path d="M725 366 L1024 300 V 430 Z" fill="#fff3c4" opacity=".25"/>
            </svg>
            ```
            """#),
        ]
    }

    static var photoMessages: [ChatMessage] {
        [
            ChatMessage(role: .user, content: "Wer waren die wichtigsten Spieler?"),
            ChatMessage(role: .assistant, content: #"""
            Das sind die Protagonisten:

            ```mythos-ui
            {"blocks":[
             {"type":"cards","title":"Die Protagonisten des Spiels","items":[
               {"title":"Kylian Mbappé","subtitle":"Real Madrid · Stürmer","text":"Doppelpack und absoluter Albtraum für die Abwehr im Konterspiel.","badges":["2 Tore"]},
               {"title":"Martin Ødegaard","subtitle":"FC Arsenal · Mittelfeld","image":"Martin Ødegaard","text":"Bringt Arsenal mit dem Anschlusstreffer zurück ins Spiel und drückt auf den Ausgleich.","badges":["Kapitän"]}]},
             {"type":"image","image":"Schloss Neuschwanstein","caption":"Schloss Neuschwanstein"}
            ]}
            ```
            """#),
        ]
    }

    /// Quiz, Karten, Buttons und eine Datei-Karte.
    static var quizMessages: [ChatMessage] {
        [
            ChatMessage(role: .user, content: "Mach ein kurzes Quiz über das Sonnensystem"),
            ChatMessage(role: .assistant, content: #"""
            Los geht's – drei Fragen:

            ```mythos-ui
            {"blocks":[
             {"type":"quiz","questions":[
               {"question":"Welcher Planet ist der größte?","options":["Saturn","Jupiter","Neptun"],"answer":1,"explanation":"Jupiter hat mehr als die doppelte Masse aller anderen Planeten zusammen."},
               {"question":"Wie viele Planeten hat das Sonnensystem?","options":["7","8","9"],"answer":1,"explanation":"Seit 2006 zählt Pluto als Zwergplanet."}]},
             {"type":"stats","items":[{"label":"Planeten","value":"8"},{"label":"Monde","value":"290+"},{"label":"Alter","value":"4,6 Mrd. J."}]},
             {"type":"buttons","items":[{"label":"Schwieriger","prompt":"Mach es schwieriger"},{"label":"Lernkarten","prompt":"Mach Lernkarten daraus"}]}
            ]}
            ```

            ```datei:sonnensystem.html
            <!doctype html><html><body style="background:#000;color:#fff;font-family:sans-serif"><h1>Sonnensystem</h1></body></html>
            ```
            """#),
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
