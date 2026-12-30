// Mythos AI für iPhone: native SwiftUI-App im Stil von iOS 26 (Liquid Glass), direkt mit dem Mythos-Backend verbunden.
// Aufbau wie bei Claude und ChatGPT: Seitenleiste mit Chats links, Chat im Vordergrund, schwebende Glas-Knöpfe.
// Die Website gibt es nur noch für Registrierung, Tarif-Kauf und Rechtsseiten (WebTab/WebSheet).
import SwiftUI

@main
struct MythosHandyApp: App {
    @StateObject private var backend = Backend.shared
    @StateObject private var remote = RemoteStore()
    @AppStorage("mythos.appearance") private var appearance = "system"
    @AppStorage(AccentChoice.key) private var accent = AccentChoice.graphite.rawValue
    @AppStorage(TextSizeChoice.key) private var textSize = TextSizeChoice.standard.rawValue

    init() {
        AccentChoice.migrate()
        Notifier.shared.install()
        CrashReports.shared.install()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(backend)
                .environmentObject(remote)
                // Akzentfarbe über die Umgebung: Theme.accent (= Color.accentColor) folgt der Wahl sofort überall.
                .accentColor((AccentChoice(rawValue: accent) ?? .graphite).color)
                .tint((AccentChoice(rawValue: accent) ?? .graphite).color)
                .dynamicTypeSize((TextSizeChoice(rawValue: textSize) ?? .standard).size)
                .environment(\.locale, Locale(identifier: "de_DE"))
                .preferredColorScheme(appearance == "light" ? .light : appearance == "dark" ? .dark : nil)
                .onOpenURL { url in
                    if url.isFileURL { Inbox.shared.receive(url); return } // „Teilen → Mythos AI“
                    if url.host == "mcp-callback" || url.host == "login" { return } // erledigt ASWebAuthenticationSession selbst
                    _ = remote.pair(fromText: url.absoluteString)
                }
        }
    }
}

enum Theme {
    /// Die gewählte Akzentfarbe (Einstellungen → Aussehen); kommt aus der Umgebung und wechselt live.
    static var accent: Color { Color.accentColor }
    /// Schrift auf Akzentflächen: Die matten Farben sind dunkel hell und hell dunkel, die Schrift jeweils umgekehrt.
    static let onAccent = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x171613) : UIColor(rgb: 0xFAF9F6) })
    // Matte Flächen mit einem Hauch der gewählten Farbe; Helligkeit bleibt fast gleich, Text ist überall gut lesbar.
    static var background: Color { tinted(baseBackground, 0.018) }
    static var drawer: Color { tinted(baseDrawer, 0.02) }
    static var surface: Color { tinted(baseSurface, 0.02) }
    static var bubble: Color { tinted(baseBubble, 0.03) }
    static var userBubble: Color { tinted(baseBubble, 0.05) }
    static var codeBackground: Color { tinted(baseCode, 0.02) }
    static var selected: Color { Color.accentColor.opacity(0.14) }
    private static func tinted(_ base: Color, _ amount: Double) -> Color {
        if #available(iOS 18.0, *) { return base.mix(with: .accentColor, by: amount) }
        return base
    }
    private static let baseBackground = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x131211) : UIColor(rgb: 0xF3F1EC) })
    private static let baseDrawer = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x0F0E0D) : UIColor(rgb: 0xEAE7E0) })
    private static let baseSurface = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x1D1C1A) : UIColor(rgb: 0xFBFAF7) })
    private static let baseBubble = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x282624) : UIColor(rgb: 0xE6E3DA) })
    private static let baseCode = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x181715) : UIColor(rgb: 0xECE9E2) })
    static let border = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.09) : UIColor(white: 0, alpha: 0.08) })
    static let glassEdge = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.14) : UIColor(white: 1, alpha: 0.7) })
}

extension UIColor {
    convenience init(rgb: UInt32) {
        self.init(red: CGFloat((rgb >> 16) & 0xFF) / 255, green: CGFloat((rgb >> 8) & 0xFF) / 255,
                  blue: CGFloat(rgb & 0xFF) / 255, alpha: 1)
    }
}

struct RootView: View {
    @EnvironmentObject private var backend: Backend
    @EnvironmentObject private var remote: RemoteStore

    var body: some View {
        Group {
            if backend.session == nil {
                LoginView()
                    .transition(.opacity)
            } else {
                MainView()
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.25), value: backend.session == nil)
        // Abmelden trennt auch den PC (der Schlüssel gehört zum Konto); nach dem Anmelden verbindet sich die App neu.
        .onChange(of: backend.session == nil) { _, signedOut in
            if signedOut { remote.signedOut() } else { Task { await remote.linkAccount() } }
        }
    }
}

/// Was gerade im Vordergrund steht und ob die Seitenleiste offen ist.
@MainActor
final class Navigator: ObservableObject {
    enum Screen: Equatable { case chat, code, remote }
    enum Sheet: String, Identifiable {
        case settings, connectors, memories, instructions, projects, skills, search, widgets, wrapped, invite
        var id: String { rawValue }
    }

    @Published var drawerOpen = false
    @Published var screen: Screen = .chat
    @Published var sheet: Sheet?

    func toggleDrawer() {
        Haptics.soft()
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        withAnimation(.spring(response: 0.38, dampingFraction: 0.86)) { drawerOpen.toggle() }
    }

    func show(_ screen: Screen) {
        withAnimation(.spring(response: 0.38, dampingFraction: 0.86)) {
            self.screen = screen
            drawerOpen = false
        }
    }
}

struct MainView: View {
    @StateObject private var hub = ChatHub()
    private var chat: ChatStore { hub.chat }
    @StateObject private var nav = Navigator()
    @StateObject private var connectors = ConnectorStore()
    @EnvironmentObject private var remote: RemoteStore
    @Environment(\.scenePhase) private var scenePhase
    @GestureState private var drag: CGFloat = 0

    var body: some View {
        GeometryReader { geo in
            let width = min(geo.size.width - 64, 360)
            let base: CGFloat = nav.drawerOpen ? width : 0
            let offset = max(0, min(width, base + drag))
            let progress = width > 0 ? offset / width : 0

            ZStack(alignment: .leading) {
                Theme.drawer.ignoresSafeArea()

                DrawerView()
                    .frame(width: width)
                    .offset(x: (progress - 1) * 40)
                    .opacity(0.3 + 0.7 * progress)
                    .allowsHitTesting(progress > 0.5)

                screenView
                    .frame(width: geo.size.width)
                    .background(Theme.background.ignoresSafeArea())
                    .overlay {
                        // Antippen schließt die Seitenleiste, wie bei Claude und ChatGPT.
                        if progress > 0.01 {
                            Color.black.opacity(0.28 * progress)
                                .ignoresSafeArea()
                                .contentShape(Rectangle())
                                .onTapGesture { nav.toggleDrawer() }
                        }
                    }
                    .mask(
                        RoundedRectangle(cornerRadius: progress > 0.01 ? 38 : 0, style: .continuous)
                            .ignoresSafeArea()
                    )
                    .shadow(color: .black.opacity(0.3 * progress), radius: 24)
                    .offset(x: offset)
            }
            .modifier(UpdateNotice())
            .simultaneousGesture(
                DragGesture(minimumDistance: 20, coordinateSpace: .global)
                    .updating($drag) { value, state, _ in
                        guard abs(value.translation.width) > abs(value.translation.height) * 1.5 else { return }
                        // Öffnen nur vom linken Rand, Schließen überall.
                        if nav.drawerOpen || value.startLocation.x < 36 { state = value.translation.width }
                    }
                    .onEnded { value in
                        guard abs(value.translation.width) > abs(value.translation.height) * 1.5,
                              nav.drawerOpen || value.startLocation.x < 36 else { return }
                        let predicted = value.predictedEndTranslation.width
                        let open = nav.drawerOpen ? predicted > -width / 3 : predicted > width / 3
                        if open != nav.drawerOpen { nav.toggleDrawer() }
                    }
            )
            .animation(.interactiveSpring(response: 0.3, dampingFraction: 0.86), value: drag)
        }
        .environmentObject(chat)
        .environmentObject(hub)
        .environmentObject(nav)
        .environmentObject(connectors)
        // Antippen eines Widgets auf dem Home-Bildschirm öffnet „Meine Widgets“.
        .onOpenURL { url in
            guard url.scheme == "mythosai" else { return }
            if url.host == "widgets" { nav.sheet = .widgets }
            // „Frag Mythos“-Knopf im Widget: neuer Chat mit der Frage.
            if url.host == "ask" {
                let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "q" }?.value ?? ""
                let new = chat.newChat()
                if !q.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { new.send(q) }
            }
        }
        .sheet(item: $nav.sheet) { sheet in
            sheetView(sheet)
                .environmentObject(chat)
                .environmentObject(nav)
                .environmentObject(connectors)
                .environmentObject(remote)
                .environment(\.locale, Locale(identifier: "de_DE"))
                .tint(Theme.accent)
        }
        .onReceive(Inbox.shared.$files.filter { !$0.isEmpty }) { _ in
            nav.sheet = nil
            nav.show(.chat)
        }
        .onReceive(Inbox.shared.$question.compactMap { $0 }) { q in
            Inbox.shared.question = nil
            guard !q.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
            nav.sheet = nil
            nav.show(.chat)
            chat.newChat().send(q)
        }
        .onChange(of: remote.pairRequestCount) { _, _ in nav.show(.remote) }
        // Mitteilung „Antwort fertig“ angetippt: genau diesen Chat öffnen.
        .onReceive(Notifier.shared.$openChat.compactMap { $0 }) { id in
            Notifier.shared.openChat = nil
            nav.show(.chat)
            Task { await chat.open(id) }
        }
        .onChange(of: nav.screen) { _, value in if value == .remote { remote.unread = 0 } }
        .onChange(of: remote.unread) { _, count in if nav.screen == .remote && count > 0 { remote.unread = 0 } }
        .onAppear { remote.resume() }
        .task {
            chat.connectors = connectors
            await chat.loadConversations()
            await chat.restoreLastChat()
            chat.rememberActive()
            await connectors.load()
            await chat.resumeInterrupted()
            await SettingsSync.run()
            if Demo.on { await showDemo() }
        }
        // Die PC-Verbindung nur im Vordergrund offen halten; beim Zurückkommen holt sie Verpasstes nach.
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                remote.resume()
                let stay = chat.resumeAfterBackground()
                Task {
                    if stay { await chat.refreshCurrent() }
                    await chat.loadConversations()
                    await connectors.load()
                    await SettingsSync.run()
                }
            } else if phase == .background {
                chat.rememberActive()
                remote.pause()
            }
        }
    }

    /// Nur im Vorschau-Modus (Screenshots): gewünschten Bildschirm zeigen.
    private func showDemo() async {
        switch Demo.screen {
        case "empty": chat.newChat()
        case "drawer":
            await chat.open("demo-0")
            nav.drawerOpen = true
        case "settings": nav.sheet = .settings
        case "connectors": nav.sheet = .connectors
        case "projects": nav.sheet = .projects
        case "memories": nav.sheet = .memories
        case "skills":
            SkillStore.shared.replace(Demo.skills)
            nav.sheet = .skills
        case "image":
            await chat.open("demo-7")
            chat.messages = Demo.imageMessages
        case "remote": nav.screen = .remote
        case "code": nav.screen = .code
        case "repo":
            await chat.open("demo-7")
            chat.repo = RepoBinding(owner: "mythos", name: "pixel-quest", defaultBranch: "main", workBranch: "mythos/20261214-1712")
            chat.messages = Demo.codeMessages
        case "ui":
            await chat.open("demo-5")
            chat.messages = Demo.uiMessages
        case "widget":
            await chat.open("demo-5")
            chat.messages = Demo.widgetMessages
        case "work":
            await chat.open("demo-7")
            chat.messages = Demo.workMessages
        case "pixel":
            await chat.open("demo-7")
            chat.messages = Demo.pixelMessages
        case "photos":
            await chat.open("demo-7")
            chat.messages = Demo.photoMessages
        case "quiz":
            await chat.open("demo-6")
            chat.messages = Demo.quizMessages
        case "weather":
            await chat.open("demo-0")
            chat.messages = Array(chat.messages.prefix(2))
        default:
            await chat.open("demo-0")
            chat.suggestions = Demo.suggestions
        }
    }

    @ViewBuilder
    private var screenView: some View {
        switch nav.screen {
        case .chat: ChatView()
        case .code: CodeView()
        case .remote: RemoteView()
        }
    }

    @ViewBuilder
    private func sheetView(_ sheet: Navigator.Sheet) -> some View {
        switch sheet {
        case .settings: SettingsView()
        case .connectors: NavigationStack { ConnectorsView() }
        case .memories: NavigationStack { MemoriesView() }
        case .instructions: NavigationStack { InstructionsView() }
        case .projects: NavigationStack { ProjectsView() }
        case .skills: NavigationStack { SkillsView(closable: true) }
        case .search: SearchChatsView()
        case .widgets: NavigationStack { WidgetsListView() }
        case .wrapped: WebSheet(page: WebPage(title: "Jahresrückblick", path: "/wrapped"))
        case .invite: NavigationStack { InviteView() }
        }
    }
}
