import SwiftUI

@main
struct ZapperApp: App {
    @StateObject private var hub = TVHub.shared
    @Environment(\.scenePhase) private var phase
    @AppStorage("look") private var look = "auto"

    var body: some Scene {
        WindowGroup {
            RemoteScreen()
                .environmentObject(hub)
                .tint(Theme.accent)
                .preferredColorScheme(look == "dark" ? .dark : look == "light" ? .light : nil)
        }
        .onChange(of: phase) { _, new in
            switch new {
            case .active: hub.connectSelected()
            case .background: hub.rest()
            default: break
            }
        }
    }
}

enum Theme {
    static let accent = Color("AccentColor")
    static let background = dynamic(light: 0xECECEF, dark: 0x0F1013)
    static let key = dynamic(light: 0xFFFFFF, dark: 0x1E2026)
    static let center = dynamic(light: 0xF3F3F6, dark: 0x292C34)
    static let quiet = dynamic(light: 0x6A6D76, dark: 0x9A9DA8)

    private static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            let v = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(v >> 16 & 0xFF) / 255, green: CGFloat(v >> 8 & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: 1)
        })
    }
}

@MainActor
enum Haptic {
    private static let light = UIImpactFeedbackGenerator(style: .light)
    private static let firm = UIImpactFeedbackGenerator(style: .rigid)
    private static var on: Bool { UserDefaults.standard.object(forKey: "haptics") as? Bool ?? true }

    static func tap() { if on { light.impactOccurred(); light.prepare() } }
    static func press() { if on { firm.impactOccurred(intensity: 0.8); firm.prepare() } }
    static func success() { if on { UINotificationFeedbackGenerator().notificationOccurred(.success) } }
}
