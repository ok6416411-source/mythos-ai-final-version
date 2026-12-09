// Mythos AI für iPhone: native SwiftUI-Oberfläche, direkt mit dem Mythos-Backend verbunden.
// Nur was man unterwegs braucht: Chat (mit Wetter), Fernsteuerung der Mythos-Code-App am PC, Einstellungen.
// Die Website gibt es nur noch für Konto- und Rechtsseiten (WebTab, siehe SettingsView).
import SwiftUI

@main
struct MythosHandyApp: App {
    @StateObject private var backend = Backend.shared
    @StateObject private var remote = RemoteStore()
    @AppStorage("mythos.appearance") private var appearance = "system"

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(backend)
                .environmentObject(remote)
                .tint(Theme.accent)
                .preferredColorScheme(appearance == "light" ? .light : appearance == "dark" ? .dark : nil)
                .onOpenURL { remote.pair(fromText: $0.absoluteString) }
        }
    }
}

enum Theme {
    static let accent = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x8AA253) : UIColor(rgb: 0x667B3D) })
    /// Schrift auf Akzentflächen: im dunklen Modus dunkel, sonst weiß (lesbar in beiden).
    static let onAccent = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x171411) : .white })
    static let background = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x171411) : UIColor(rgb: 0xFAF8F3) })
    static let surface = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x211D19) : .white })
    static let bubble = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x2A2520) : UIColor(rgb: 0xEFEBE4) })
    static let codeBackground = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: 0x1E1A16) : UIColor(rgb: 0xF3F0EA) })
    static let border = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.10) : UIColor(white: 0, alpha: 0.08) })
}

extension UIColor {
    convenience init(rgb: UInt32) {
        self.init(red: CGFloat((rgb >> 16) & 0xFF) / 255, green: CGFloat((rgb >> 8) & 0xFF) / 255,
                  blue: CGFloat(rgb & 0xFF) / 255, alpha: 1)
    }
}

struct RootView: View {
    @EnvironmentObject private var backend: Backend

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
    }
}

struct MainView: View {
    @StateObject private var chat = ChatStore()
    @EnvironmentObject private var remote: RemoteStore
    @Environment(\.scenePhase) private var scenePhase
    @State private var tab = 0

    var body: some View {
        TabView(selection: $tab) {
            ChatView()
                .tabItem { Label("Chat", systemImage: "bubble.left.and.bubble.right") }
                .tag(0)
            RemoteView()
                .tabItem { Label("PC", systemImage: "desktopcomputer") }
                .tag(1)
                .badge(remote.unread)
            SettingsView()
                .tabItem { Label("Einstellungen", systemImage: "gearshape") }
                .tag(2)
        }
        .environmentObject(chat)
        .onChange(of: remote.pairRequestCount) { _ in tab = 1 }
        .onChange(of: tab) { value in if value == 1 { remote.unread = 0 } }
        .onChange(of: remote.unread) { count in if tab == 1 && count > 0 { remote.unread = 0 } }
        .onAppear { remote.resume() }
        // Die PC-Verbindung nur im Vordergrund offen halten; beim Zurückkommen holt sie Verpasstes nach.
        .onChange(of: scenePhase) { phase in
            if phase == .active { remote.resume() } else if phase == .background { remote.pause() }
        }
    }
}
