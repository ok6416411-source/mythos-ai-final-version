// Kurzbefehle und Siri: jede wichtige Funktion der Fernbedienung als Baustein, ohne dass die App aufgehen muss.
import AppIntents

struct TVEntity: AppEntity {
    let id: String
    let name: String
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Fernseher"
    static var defaultQuery = TVQuery()
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct TVQuery: EntityQuery {
    @MainActor
    func entities(for identifiers: [String]) async throws -> [TVEntity] {
        TVHub.shared.tvs.filter { identifiers.contains($0.id) }.map { TVEntity(id: $0.id, name: $0.name) }
    }

    @MainActor
    func suggestedEntities() async throws -> [TVEntity] {
        TVHub.shared.tvs.map { TVEntity(id: $0.id, name: $0.name) }
    }
}

/// Die Namen entsprechen den Tasten in RemoteKey.
enum KeyChoice: String, AppEnum {
    case up, down, left, right, ok, back, home, menu
    case volumeUp, volumeDown, mute, channelUp, channelDown
    case playPause, rewind, forward, previous, next
    case info, guide, input, settings
    case n0, n1, n2, n3, n4, n5, n6, n7, n8, n9
    case red, green, yellow, blue

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Taste"
    static var caseDisplayRepresentations: [KeyChoice: DisplayRepresentation] = [
        .up: "Hoch", .down: "Runter", .left: "Links", .right: "Rechts", .ok: "OK", .back: "Zurück", .home: "Startseite", .menu: "Menü",
        .volumeUp: "Lauter", .volumeDown: "Leiser", .mute: "Stumm", .channelUp: "Nächster Sender", .channelDown: "Voriger Sender",
        .playPause: "Wiedergabe / Pause", .rewind: "Zurückspulen", .forward: "Vorspulen", .previous: "Voriges", .next: "Nächstes",
        .info: "Info", .guide: "Programmübersicht", .input: "Quelle", .settings: "Einstellungen",
        .n0: "0", .n1: "1", .n2: "2", .n3: "3", .n4: "4", .n5: "5", .n6: "6", .n7: "7", .n8: "8", .n9: "9",
        .red: "Rot", .green: "Grün", .yellow: "Gelb", .blue: "Blau",
    ]

    var key: RemoteKey { RemoteKey(rawValue: rawValue) ?? .ok }
}

/// Die Namen entsprechen den Apps in TVApp.
enum AppChoice: String, AppEnum {
    case youtube, netflix, prime, disney, spotify, appletv, ard, zdf, twitch

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "TV-App"
    static var caseDisplayRepresentations: [AppChoice: DisplayRepresentation] = [
        .youtube: "YouTube", .netflix: "Netflix", .prime: "Prime Video", .disney: "Disney+", .spotify: "Spotify", .appletv: "Apple TV",
        .ard: "ARD Mediathek", .zdf: "ZDF Mediathek", .twitch: "Twitch",
    ]

    var app: TVApp { TVApp(rawValue: rawValue) ?? .youtube }
}

enum PowerChoice: String, AppEnum {
    case toggle, on, off
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Strom"
    static var caseDisplayRepresentations: [PowerChoice: DisplayRepresentation] = [.toggle: "umschalten", .on: "einschalten", .off: "ausschalten"]
}

enum VolumeChoice: String, AppEnum {
    case louder, quieter, mute
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Lautstärke"
    static var caseDisplayRepresentations: [VolumeChoice: DisplayRepresentation] = [.louder: "lauter", .quieter: "leiser", .mute: "stumm"]
}

struct PressKeyIntent: AppIntent {
    static var title: LocalizedStringResource = "Taste drücken"
    static var description = IntentDescription("Drückt eine Taste der Fernbedienung, auf Wunsch mehrmals.")
    @Parameter(title: "Taste") var key: KeyChoice
    @Parameter(title: "Wie oft", default: 1, inclusiveRange: (1, 30)) var times: Int
    @Parameter(title: "Fernseher") var tv: TVEntity?

    static var parameterSummary: some ParameterSummary {
        Summary("Drücke \(\.$key) \(\.$times) Mal") { \.$tv }
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        try await TVHub.shared.press(key.key, times: times, on: tv?.id)
        return .result()
    }
}

struct PowerIntent: AppIntent {
    static var title: LocalizedStringResource = "Fernseher ein- oder ausschalten"
    static var description = IntentDescription("Schaltet den Fernseher ein, aus oder um.")
    @Parameter(title: "Aktion", default: .toggle) var action: PowerChoice
    @Parameter(title: "Fernseher") var tv: TVEntity?

    init() {}
    init(_ action: PowerChoice) { self.action = action }

    static var parameterSummary: some ParameterSummary {
        Summary("Fernseher \(\.$action)") { \.$tv }
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        try await TVHub.shared.power(action == .toggle ? nil : action == .on, on: tv?.id)
        return .result()
    }
}

struct VolumeIntent: AppIntent {
    static var title: LocalizedStringResource = "Lautstärke ändern"
    static var description = IntentDescription("Macht den Fernseher lauter, leiser oder stumm.")
    @Parameter(title: "Richtung", default: .louder) var direction: VolumeChoice
    @Parameter(title: "Stufen", default: 3, inclusiveRange: (1, 30)) var steps: Int
    @Parameter(title: "Fernseher") var tv: TVEntity?

    init() {}
    init(_ direction: VolumeChoice, steps: Int = 3) { self.direction = direction; self.steps = steps }

    static var parameterSummary: some ParameterSummary {
        Summary("Fernseher \(\.$direction) um \(\.$steps) Stufen") { \.$tv }
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        switch direction {
        case .louder: try await TVHub.shared.press(.volumeUp, times: steps, on: tv?.id)
        case .quieter: try await TVHub.shared.press(.volumeDown, times: steps, on: tv?.id)
        case .mute: try await TVHub.shared.press(.mute, on: tv?.id)
        }
        return .result()
    }
}

struct PlayPauseIntent: AppIntent {
    static var title: LocalizedStringResource = "Wiedergabe oder Pause"
    static var description = IntentDescription("Hält an oder spielt weiter.")
    @Parameter(title: "Fernseher") var tv: TVEntity?

    @MainActor
    func perform() async throws -> some IntentResult {
        try await TVHub.shared.press(.playPause, on: tv?.id)
        return .result()
    }
}

struct OpenAppIntent: AppIntent {
    static var title: LocalizedStringResource = "App auf dem Fernseher öffnen"
    static var description = IntentDescription("Startet YouTube, Netflix und andere Apps auf dem Fernseher.")
    @Parameter(title: "App") var app: AppChoice
    @Parameter(title: "Fernseher") var tv: TVEntity?

    static var parameterSummary: some ParameterSummary {
        Summary("Öffne \(\.$app) auf dem Fernseher") { \.$tv }
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        try await TVHub.shared.launch(app.app, on: tv?.id)
        return .result()
    }
}

struct TypeTextIntent: AppIntent {
    static var title: LocalizedStringResource = "Text auf dem Fernseher eingeben"
    static var description = IntentDescription("Schreibt in das Textfeld, das auf dem Fernseher offen ist.")
    @Parameter(title: "Text") var text: String
    @Parameter(title: "Fernseher") var tv: TVEntity?

    static var parameterSummary: some ParameterSummary {
        Summary("Schreibe \(\.$text) auf dem Fernseher") { \.$tv }
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        try await TVHub.shared.type(text, on: tv?.id)
        return .result()
    }
}

struct ZapperShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: PowerIntent(.toggle),
                    phrases: ["Fernseher umschalten mit \(.applicationName)", "Schalte den Fernseher mit \(.applicationName)", "\(.applicationName) Fernseher"],
                    shortTitle: "Ein / Aus", systemImageName: "power")
        AppShortcut(intent: OpenAppIntent(),
                    phrases: ["Öffne \(\.$app) mit \(.applicationName)", "Starte \(\.$app) mit \(.applicationName)", "App öffnen mit \(.applicationName)"],
                    shortTitle: "App öffnen", systemImageName: "play.tv")
        AppShortcut(intent: PlayPauseIntent(),
                    phrases: ["Pause mit \(.applicationName)", "Weiter mit \(.applicationName)"],
                    shortTitle: "Pause", systemImageName: "playpause")
        AppShortcut(intent: VolumeIntent(.louder),
                    phrases: ["Lauter mit \(.applicationName)"],
                    shortTitle: "Lauter", systemImageName: "speaker.wave.3")
        AppShortcut(intent: VolumeIntent(.quieter),
                    phrases: ["Leiser mit \(.applicationName)"],
                    shortTitle: "Leiser", systemImageName: "speaker.wave.1")
        AppShortcut(intent: VolumeIntent(.mute, steps: 1),
                    phrases: ["Stumm mit \(.applicationName)"],
                    shortTitle: "Stumm", systemImageName: "speaker.slash")
        AppShortcut(intent: PressKeyIntent(),
                    phrases: ["Drücke \(\.$key) mit \(.applicationName)", "Taste drücken mit \(.applicationName)"],
                    shortTitle: "Taste drücken", systemImageName: "dpad")
        AppShortcut(intent: TypeTextIntent(),
                    phrases: ["Schreibe mit \(.applicationName)"],
                    shortTitle: "Text eingeben", systemImageName: "keyboard")
    }
}
