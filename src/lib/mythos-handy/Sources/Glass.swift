// Liquid Glass (iOS 26) mit sauberem Ersatz für ältere iOS-Versionen.
// Ab Xcode 26 (Swift 6.2) wird das echte Glas genutzt; sonst Material mit feinem Rand.
import SwiftUI

#if compiler(>=6.2)
extension View {
    /// Leiste unten (Eingabe): ab iOS 26 mit weicher Scroll-Kante wie bei Apple, sonst normaler Sicherheitsbereich.
    @ViewBuilder
    func bottomBar<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        if #available(iOS 26.0, *) {
            let bar = content()
            self.safeAreaBar(edge: .bottom, spacing: 0) { bar.background { ScrollEdgeFade() } }
        } else {
            let bar = content()
            self.safeAreaInset(edge: .bottom, spacing: 0) { bar.background { ScrollEdgeFade() } }
        }
    }
}

extension View {
    /// Apples eigene Scroll-Kante unten aus: Sie zeichnet hinter der Eingabe einen harten grauen Block, wenn
    /// darüber etwas liegt, das nicht mitscrollt. Die weiche Kante kommt von ScrollEdgeFade.
    @ViewBuilder
    func ownBottomEdge() -> some View {
        if #available(iOS 26.0, *) {
            self.scrollEdgeEffectHidden(true, for: .bottom)
        } else {
            self
        }
    }
}

@available(iOS 26.0, *)
private func mythosGlass(tint: Color?, interactive: Bool) -> Glass {
    var glass = Glass.regular
    if let tint { glass = glass.tint(tint) }
    if interactive { glass = glass.interactive() }
    return glass
}

extension View {
    /// Glasfläche in beliebiger Form (Kreis, Kapsel, abgerundetes Rechteck).
    @ViewBuilder
    func glass<S: Shape>(_ shape: S, tint: Color? = nil, interactive: Bool = false) -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(mythosGlass(tint: tint, interactive: interactive), in: shape)
        } else {
            self.glassFallback(shape, tint: tint)
        }
    }
}

/// Fasst mehrere Glasflächen zusammen, damit sie wie bei Apple ineinander fließen.
struct GlassGroup<Content: View>: View {
    var spacing: CGFloat = 12
    @ViewBuilder var content: Content

    var body: some View {
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: spacing) { content }
        } else {
            content
        }
    }
}
#else
extension View {
    func bottomBar<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        let bar = content()
        return safeAreaInset(edge: .bottom, spacing: 0) { bar.background { ScrollEdgeFade() } }
    }

    func glass<S: Shape>(_ shape: S, tint: Color? = nil, interactive: Bool = false) -> some View {
        glassFallback(shape, tint: tint)
    }
}

struct GlassGroup<Content: View>: View {
    var spacing: CGFloat = 12
    @ViewBuilder var content: Content
    var body: some View { content }
}

extension View {
    func ownBottomEdge() -> some View { self }
}
#endif

/// Weiche Kante hinter der Eingabe wie bei Claude und ChatGPT: Text, der darunter scrollt, verschwimmt
/// und blendet aus, statt scharf durch das Glas zu scheinen. Reicht etwas über die Leiste hinaus nach oben.
extension View {
    /// Chat startet unten. Ab iOS 18 nur beim Öffnen – sonst hält SwiftUI die Ansicht beim Wachsen der
    /// Antwort am unteren Rand fest, und man kann nicht hochscrollen, während Mythos schreibt.
    @ViewBuilder
    func startAtBottom() -> some View {
        if #available(iOS 18.0, *) {
            self.defaultScrollAnchor(.bottom, for: .initialOffset)
        } else {
            self.defaultScrollAnchor(.bottom)
        }
    }

    /// Meldet, wenn der Nutzer selbst scrollt (Finger auf dem Chat).
    @ViewBuilder
    func onUserScroll(_ began: @escaping () -> Void, ended: @escaping () -> Void) -> some View {
        if #available(iOS 18.0, *) {
            self.onScrollPhaseChange { _, phase in
                if phase == .interacting { began() } else if phase == .idle { ended() }
            }
        } else {
            self.simultaneousGesture(DragGesture(minimumDistance: 10)
                .onChanged { v in if v.translation.height > 8 { began() } }
                .onEnded { _ in DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { ended() } })
        }
    }
}

struct ScrollEdgeFade: View {
    var reach: CGFloat = 56

    var body: some View {
        ZStack {
            Rectangle()
                .fill(.ultraThinMaterial)
                .mask(LinearGradient(stops: [.init(color: .clear, location: 0),
                                             .init(color: .black.opacity(0.85), location: 0.45),
                                             .init(color: .black, location: 1)],
                                     startPoint: .top, endPoint: .bottom))
            LinearGradient(stops: [.init(color: Theme.background.opacity(0), location: 0),
                                   .init(color: Theme.background.opacity(0.7), location: 0.45),
                                   .init(color: Theme.background.opacity(0.94), location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .padding(.top, -reach)
        .ignoresSafeArea(.container, edges: .bottom)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

extension View {
    func glassFallback<S: Shape>(_ shape: S, tint: Color?) -> some View {
        self
            .background {
                ZStack {
                    shape.fill(.ultraThinMaterial)
                    if let tint { shape.fill(tint.opacity(0.85)) }
                }
            }
            .overlay(shape.stroke(Theme.glassEdge, lineWidth: 0.6))
            .shadow(color: .black.opacity(0.18), radius: 10, y: 4)
    }
}

/// Runder Glas-Knopf wie in den Apps von Apple, Claude und ChatGPT.
struct GlassIconButton: View {
    let systemImage: String
    var size: CGFloat = 46
    var label: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: size * 0.38, weight: .semibold))
                .foregroundStyle(.primary)
                .frame(width: size, height: size)
                .contentShape(Circle())
        }
        .buttonStyle(PressStyle())
        .glass(Circle(), interactive: true)
        .accessibilityLabel(label)
    }
}

/// Leichtes Eindrücken beim Tippen (für eigene Knöpfe ohne Systemstil).
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.94 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

enum Haptics {
    /// Vibration beim Antworten (Einstellungen → Darstellung). Standard: an.
    static var enabled: Bool { UserDefaults.standard.object(forKey: "mythos.haptics") as? Bool ?? true }
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func select() { guard enabled else { return }; UISelectionFeedbackGenerator().selectionChanged() }
    static func soft() { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
}

/// Feines Vibrieren, während Mythos schreibt (wie bei ChatGPT/Claude): ein weicher Start, leise Ticks beim Tippen,
/// ein Erfolgs-Signal am Ende. Gedrosselt, damit es sich wie Schreiben anfühlt und nicht wie Rattern.
@MainActor
final class StreamHaptics {
    private let ticker = UIImpactFeedbackGenerator(style: .soft)
    private let start = UIImpactFeedbackGenerator(style: .medium)
    private var last = Date.distantPast
    private var started = false

    func prepare() { guard Haptics.enabled else { return }; ticker.prepare(); start.prepare() }

    /// Erstes Wort ist da.
    func begin() {
        guard Haptics.enabled, !started, UIApplication.shared.applicationState == .active else { return }
        started = true
        start.impactOccurred(intensity: 0.55)
        last = Date()
    }

    /// Neue Wörter: höchstens alle ~110 ms ein ganz leiser Tick.
    func tick() {
        guard Haptics.enabled, started, UIApplication.shared.applicationState == .active else { return }
        let now = Date()
        guard now.timeIntervalSince(last) > 0.11 else { return }
        last = now
        ticker.impactOccurred(intensity: 0.32)
        ticker.prepare()
    }

    func finish(ok: Bool) {
        guard Haptics.enabled, UIApplication.shared.applicationState == .active else { return }
        if ok { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    }
}
