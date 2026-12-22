// Bausteine der Fernbedienung: Tasten mit Halten, Steuerkreuz, Touchpad und Wippen.
import SwiftUI

/// Erkennt Drücken, Halten und Loslassen, auch wenn iOS die Berührung abbricht.
struct Hold<S: Shape>: ViewModifier {
    let shape: S
    let down: () -> Void
    let up: () -> Void
    @GestureState private var touching = false

    func body(content: Content) -> some View {
        content
            .scaleEffect(touching ? 0.94 : 1)
            .brightness(touching ? 0.04 : 0)
            .animation(.spring(response: 0.22, dampingFraction: 0.6), value: touching)
            .contentShape(shape)
            .gesture(DragGesture(minimumDistance: 0).updating($touching) { _, state, _ in state = true })
            .onChange(of: touching) { _, now in now ? down() : up() }
    }
}

enum HoldStyle {
    /// Einmal drücken.
    case tap
    /// Wiederholt sich, solange man hält (Lautstärke, Pfeile).
    case repeats
    /// Langes Drücken geht als solches an den Fernseher (Kontextmenüs).
    case long
}

/// Steuert Wiederholen und langes Drücken einer Taste.
@MainActor
final class Presser: ObservableObject {
    private var task: Task<Void, Never>?
    private var held = false
    private var key: RemoteKey?

    func down(_ key: RemoteKey, _ style: HoldStyle, _ hub: TVHub) {
        task?.cancel()
        held = false
        self.key = key
        Haptic.tap()
        switch style {
        case .tap: hub.tap(key)
        case .repeats:
            hub.tap(key)
            task = Task {
                try? await Task.sleep(nanoseconds: 420_000_000)
                while !Task.isCancelled {
                    Haptic.tap()
                    hub.tap(key)
                    try? await Task.sleep(nanoseconds: 150_000_000)
                }
            }
        case .long:
            guard hub.holdsKeys else { hub.tap(key); self.key = nil; return }
            task = Task {
                try? await Task.sleep(nanoseconds: 480_000_000)
                guard !Task.isCancelled else { return }
                held = true
                Haptic.press()
                hub.hold(key, .down)
            }
        }
    }

    func up(_ style: HoldStyle, _ hub: TVHub) {
        task?.cancel()
        task = nil
        if style == .long, let key { held ? hub.hold(key, .up) : hub.tap(key) }
        held = false
        key = nil
    }
}

struct RemoteButton<Label: View, S: Shape>: View {
    let key: RemoteKey
    let name: String
    var style: HoldStyle = .tap
    let shape: S
    var fill: Color = Theme.key
    @ViewBuilder let label: () -> Label
    @EnvironmentObject private var hub: TVHub
    @StateObject private var presser = Presser()

    var body: some View {
        label()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(shape.fill(fill))
            .modifier(Hold(shape: shape, down: { presser.down(key, style, hub) }, up: { presser.up(style, hub) }))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(name)
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { hub.tap(key) }
    }
}

struct KeyIcon: View {
    let name: String
    var size: CGFloat = 21
    init(_ name: String, _ size: CGFloat = 21) { self.name = name; self.size = size }
    var body: some View { Image(systemName: name).font(.system(size: size, weight: .medium)).foregroundStyle(.primary) }
}

// MARK: - Steuerkreuz

struct DPad: View {
    @EnvironmentObject private var hub: TVHub
    @StateObject private var presser = Presser()
    @GestureState private var active: RemoteKey?

    var body: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            ZStack {
                Circle().fill(Theme.key)
                ForEach([RemoteKey.up, .right, .down, .left], id: \.self) { key in
                    arrow(key, side)
                }
            }
            .rotation3DEffect(.degrees(active == nil ? 0 : 7), axis: tilt(active))
            .animation(.spring(response: 0.22, dampingFraction: 0.65), value: active)
            .contentShape(Circle())
            .gesture(DragGesture(minimumDistance: 0).updating($active) { value, state, _ in
                if state == nil { state = direction(value.startLocation, side) }
            })
            .onChange(of: active) { _, key in
                if let key { presser.down(key, .repeats, hub) } else { presser.up(.repeats, hub) }
            }
            .overlay {
                RemoteButton(key: .ok, name: "OK", style: .long, shape: Circle(), fill: Theme.center) {
                    Text("OK").font(.system(size: 19, weight: .semibold))
                }
                .frame(width: side * 0.38, height: side * 0.38)
            }
            .frame(width: side, height: side)
            .position(x: geo.size.width / 2, y: geo.size.height / 2)
        }
        .accessibilityElement(children: .contain)
    }

    private func arrow(_ key: RemoteKey, _ side: CGFloat) -> some View {
        let r = side * 0.355
        let icon: String, x: CGFloat, y: CGFloat, name: String
        switch key {
        case .up: icon = "chevron.up"; x = 0; y = -r; name = "Hoch"
        case .down: icon = "chevron.down"; x = 0; y = r; name = "Runter"
        case .left: icon = "chevron.left"; x = -r; y = 0; name = "Links"
        default: icon = "chevron.right"; x = r; y = 0; name = "Rechts"
        }
        return Image(systemName: icon)
            .font(.system(size: 22, weight: .semibold))
            .foregroundStyle(active == key ? AnyShapeStyle(Theme.accent) : AnyShapeStyle(.primary))
            .frame(width: 52, height: 52)
            .offset(x: x, y: y)
            .accessibilityLabel(name)
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { hub.tap(key) }
    }

    private func direction(_ p: CGPoint, _ side: CGFloat) -> RemoteKey {
        let x = p.x - side / 2, y = p.y - side / 2
        if abs(x) > abs(y) { return x > 0 ? .right : .left }
        return y > 0 ? .down : .up
    }

    private func tilt(_ key: RemoteKey?) -> (x: CGFloat, y: CGFloat, z: CGFloat) {
        switch key {
        case .up: return (1, 0, 0)
        case .down: return (-1, 0, 0)
        case .left: return (0, -1, 0)
        case .right: return (0, 1, 0)
        default: return (1, 0, 0)
        }
    }
}

// MARK: - Touchpad: wischen bewegt, tippen bestätigt

struct Touchpad: View {
    @EnvironmentObject private var hub: TVHub
    @State private var anchor: CGPoint?
    @State private var moved = false
    @GestureState private var finger: CGPoint?
    private let step: CGFloat = 38

    var body: some View {
        RoundedRectangle(cornerRadius: 34, style: .continuous)
            .fill(Theme.key)
            .overlay {
                if finger == nil {
                    VStack(spacing: 8) {
                        Image(systemName: "hand.draw").font(.system(size: 28))
                        Text("Wischen zum Bewegen, tippen für OK").font(.footnote)
                    }
                    .foregroundStyle(Theme.quiet)
                    .transition(.opacity)
                }
            }
            .overlay {
                if let finger {
                    Circle().fill(Theme.accent.opacity(0.25)).frame(width: 72, height: 72).position(finger).allowsHitTesting(false)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 34, style: .continuous))
            .animation(.easeOut(duration: 0.18), value: finger == nil)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .updating($finger) { value, state, _ in state = value.location }
                    .onChanged { value in
                        guard let from = anchor else { anchor = value.startLocation; return }
                        let dx = value.location.x - from.x, dy = value.location.y - from.y
                        guard max(abs(dx), abs(dy)) >= step else { return }
                        moved = true
                        anchor = value.location
                        Haptic.tap()
                        hub.tap(abs(dx) > abs(dy) ? (dx > 0 ? .right : .left) : (dy > 0 ? .down : .up))
                    }
                    .onEnded { _ in
                        if !moved { Haptic.press(); hub.tap(.ok) }
                        anchor = nil
                        moved = false
                    }
            )
            .onChange(of: finger == nil) { _, released in
                if released { anchor = nil; moved = false }
            }
            .accessibilityElement()
            .accessibilityLabel("Touchpad")
            .accessibilityAction { hub.tap(.ok) }
    }
}

// MARK: - Wippe für Lautstärke und Sender

struct Rocker: View {
    let up: RemoteKey, down: RemoteKey
    let upName: String, downName: String
    let upIcon: String, downIcon: String
    let title: String

    var body: some View {
        VStack(spacing: 0) {
            RemoteButton(key: up, name: upName, style: .repeats, shape: Rectangle(), fill: .clear) { KeyIcon(upIcon) }
            Text(title)
                .font(.caption.weight(.medium).monospacedDigit())
                .foregroundStyle(Theme.quiet)
                .contentTransition(.numericText())
                .animation(.snappy, value: title)
                .padding(.vertical, 2)
            RemoteButton(key: down, name: downName, style: .repeats, shape: Rectangle(), fill: .clear) { KeyIcon(downIcon) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(RoundedRectangle(cornerRadius: 30, style: .continuous).fill(Theme.key))
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
    }
}

struct PushStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.95 : 1)
            .animation(.spring(response: 0.22, dampingFraction: 0.6), value: configuration.isPressed)
    }
}
