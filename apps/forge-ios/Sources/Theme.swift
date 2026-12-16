import SwiftUI
import UIKit

enum Theme {
    static let ember = Color(red: 1.00, green: 0.42, blue: 0.10)
    static let emberDeep = Color(red: 0.86, green: 0.27, blue: 0.05)
    static let gold = Color(red: 1.00, green: 0.78, blue: 0.12)
    static let ice = Color(red: 0.35, green: 0.75, blue: 1.00)
    static let good = Color(red: 0.24, green: 0.80, blue: 0.42)
    static let bad = Color(red: 1.00, green: 0.32, blue: 0.32)
    static let card = Color(uiColor: .secondarySystemBackground)
    static let background = Color(uiColor: .systemBackground)
    static let flame = LinearGradient(colors: [gold, ember, emberDeep], startPoint: .top, endPoint: .bottom)
}

enum Haptics {
    static var enabled = true
    static func tap() { guard enabled else { return }; UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func thud() { guard enabled else { return }; UIImpactFeedbackGenerator(style: .medium).impactOccurred() }
    static func success() { guard enabled else { return }; UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func warning() { guard enabled else { return }; UINotificationFeedbackGenerator().notificationOccurred(.warning) }
    static func select() { guard enabled else { return }; UISelectionFeedbackGenerator().selectionChanged() }
}

/// Dicker, „drückbarer“ Knopf mit Kante unten – sinkt beim Antippen ein.
struct ChunkyButtonStyle: ButtonStyle {
    var color: Color = Theme.ember
    var foreground: Color = .white
    var height: CGFloat = 54

    func makeBody(configuration: Configuration) -> some View {
        let pressed = configuration.isPressed
        return configuration.label
            .font(.headline.weight(.heavy))
            .textCase(.uppercase)
            .kerning(0.6)
            .foregroundStyle(foreground)
            .frame(maxWidth: .infinity, minHeight: height)
            .background(
                ZStack {
                    RoundedRectangle(cornerRadius: 16, style: .continuous).fill(color.blend(with: .black, by: 0.28))
                        .offset(y: pressed ? 0 : 4)
                    RoundedRectangle(cornerRadius: 16, style: .continuous).fill(color)
                }
            )
            .offset(y: pressed ? 4 : 0)
            .padding(.bottom, 4)
            .animation(.snappy(duration: 0.12), value: pressed)
            .onChange(of: pressed) { _, now in if now { Haptics.tap() } }
    }
}

/// Heller Zweit-Knopf mit Rand.
struct OutlineButtonStyle: ButtonStyle {
    var color: Color = .secondary
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline.weight(.bold))
            .foregroundStyle(color == .secondary ? Color.primary : color)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.card))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color.primary.opacity(0.12), lineWidth: 2))
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.snappy(duration: 0.12), value: configuration.isPressed)
    }
}

extension Color {
    /// Farben mischen (iOS 17 kompatibel).
    func blend(with other: Color, by amount: Double) -> Color {
        let a = UIColor(self), b = UIColor(other)
        var r1: CGFloat = 0, g1: CGFloat = 0, b1: CGFloat = 0, a1: CGFloat = 0
        var r2: CGFloat = 0, g2: CGFloat = 0, b2: CGFloat = 0, a2: CGFloat = 0
        a.getRed(&r1, green: &g1, blue: &b1, alpha: &a1)
        b.getRed(&r2, green: &g2, blue: &b2, alpha: &a2)
        let t = CGFloat(amount)
        return Color(red: Double(r1 + (r2 - r1) * t), green: Double(g1 + (g2 - g1) * t), blue: Double(b1 + (b2 - b1) * t), opacity: Double(a1))
    }
}

/// Karte mit weichem Hintergrund.
struct CardBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(16)
            .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Theme.card))
    }
}

extension View {
    func card() -> some View { modifier(CardBackground()) }
}

/// Zahl mit Symbol, z. B. 🔥 12 in der Kopfzeile.
struct StatPill: View {
    let icon: String
    let value: String
    let color: Color
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: icon).font(.subheadline.weight(.bold)).foregroundStyle(color)
            Text(value).font(.subheadline.weight(.heavy)).monospacedDigit().foregroundStyle(color)
        }
        .padding(.horizontal, 10).padding(.vertical, 6)
        .background(Capsule().fill(color.opacity(0.14)))
    }
}

/// Fortschrittsbalken mit runden Enden und Glanzlinie.
struct FatProgress: View {
    let value: Double
    var color: Color = Theme.ember
    var height: CGFloat = 16
    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.primary.opacity(0.1))
                Capsule().fill(color)
                    .frame(width: max(height, geo.size.width * min(1, max(0, value))))
                    .overlay(alignment: .top) {
                        Capsule().fill(.white.opacity(0.35)).frame(height: height * 0.22).padding(.horizontal, height * 0.5).padding(.top, height * 0.2)
                    }
                    .opacity(value <= 0 ? 0 : 1)
            }
        }
        .frame(height: height)
        .animation(.spring(response: 0.5, dampingFraction: 0.8), value: value)
    }
}

/// Bildschirm bleibt an, solange Forge offen ist (abschaltbar im Profil). Im Training immer.
enum KeepAwake {
    static let key = "forge.keepAwake"
    static var enabled: Bool { UserDefaults.standard.object(forKey: key) as? Bool ?? true }
    @MainActor static func apply(training: Bool = false) {
        UIApplication.shared.isIdleTimerDisabled = training || enabled
    }
}
