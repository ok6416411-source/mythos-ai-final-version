// Rahmen mit Seitenleiste: Wischen nach rechts öffnet sie von überall auf dem Bildschirm, wie bei Claude und ChatGPT.
// Eigene Ansicht, damit sich beim Ziehen nur die Verschiebung ändert und Chat und Leiste nicht neu aufgebaut werden.
import SwiftUI

struct DrawerShell<Side: View, Main: View>: View {
    @ObservedObject var nav: Navigator
    let side: Side
    let main: Main
    @State private var drag: CGFloat = 0

    var body: some View {
        GeometryReader { geo in
            let width = min(geo.size.width - 64, 340)
            let offset = max(0, min(width, (nav.drawerOpen ? width : 0) + drag))
            let progress = width > 0 ? offset / width : 0
            let edge = RoundedRectangle(cornerRadius: 34 * min(1, progress * 5), style: .continuous)

            ZStack(alignment: .leading) {
                Theme.drawer.ignoresSafeArea()

                side
                    .frame(width: width)
                    .offset(x: (progress - 1) * 28)
                    .opacity(0.4 + 0.6 * progress)
                    .allowsHitTesting(progress > 0.5)
                    .accessibilityHidden(progress < 0.5)

                // Der Schatten liegt an einer einfachen Fläche: So muss iOS ihn nicht aus dem ganzen Chat berechnen.
                edge.fill(Theme.background)
                    .shadow(color: .black.opacity(0.18 * progress), radius: 18)
                    .ignoresSafeArea()
                    .offset(x: offset)

                main
                    .frame(width: geo.size.width)
                    .background(Theme.background.ignoresSafeArea())
                    .overlay {
                        if progress > 0.01 {
                            Color.black.opacity(0.16 * progress)
                                .ignoresSafeArea()
                                .contentShape(Rectangle())
                                .onTapGesture { nav.toggleDrawer() }
                                .accessibilityLabel("Seitenleiste schließen")
                                .accessibilityAddTraits(.isButton)
                        }
                    }
                    .mask(edge.ignoresSafeArea())
                    .offset(x: offset)
            }
            .background {
                DrawerPan(open: nav.drawerOpen) { moved in
                    drag = moved
                } ended: { target in
                    let open = nav.drawerOpen ? target > -width / 3 : target > width / 3
                    let changed = open != nav.drawerOpen
                    if changed { Haptics.soft() }
                    withAnimation(.spring(response: 0.34, dampingFraction: 0.9)) {
                        drag = 0
                        if changed { nav.drawerOpen = open }
                    }
                }
            }
        }
    }
}

/// Wischgeste über UIKit: Sie beginnt nur bei klar waagerechter Bewegung und überlässt Code, Tabellen und Reglern ihr eigenes Wischen.
private struct DrawerPan: UIViewRepresentable {
    let open: Bool
    let moved: (CGFloat) -> Void
    let ended: (CGFloat) -> Void

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> Anchor {
        let view = Anchor()
        view.isUserInteractionEnabled = false
        view.coordinator = context.coordinator
        return view
    }

    func updateUIView(_ view: Anchor, context: Context) {
        context.coordinator.open = open
        context.coordinator.moved = moved
        context.coordinator.ended = ended
    }

    static func dismantleUIView(_ view: Anchor, coordinator: Coordinator) { coordinator.detach() }

    final class Anchor: UIView {
        weak var coordinator: Coordinator?
        override func didMoveToWindow() {
            super.didMoveToWindow()
            if let window { coordinator?.attach(to: window) } else { coordinator?.detach() }
        }
    }

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        var open = false
        var moved: (CGFloat) -> Void = { _ in }
        var ended: (CGFloat) -> Void = { _ in }
        private lazy var pan: UIPanGestureRecognizer = {
            let g = UIPanGestureRecognizer(target: self, action: #selector(handle(_:)))
            g.maximumNumberOfTouches = 1
            g.delegate = self
            return g
        }()

        func attach(to window: UIWindow) {
            detach()
            window.addGestureRecognizer(pan)
        }

        func detach() { pan.view?.removeGestureRecognizer(pan) }

        @objc private func handle(_ g: UIPanGestureRecognizer) {
            let x = g.translation(in: g.view).x
            switch g.state {
            case .began:
                g.view?.endEditing(true)
                moved(x)
            case .changed:
                moved(x)
            case .ended:
                ended(x + g.velocity(in: g.view).x * 0.18)
            case .cancelled, .failed:
                ended(0)
            default:
                break
            }
        }

        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
            guard let window = pan.view as? UIWindow, window.rootViewController?.presentedViewController == nil else { return false }
            let v = pan.velocity(in: window)
            guard abs(v.x) > abs(v.y) * 1.4, open ? v.x < 0 : v.x > 0 else { return false }
            if open { return true }
            let point = pan.location(in: window)
            var view = window.hitTest(CGPoint(x: point.x - pan.translation(in: window).x, y: point.y), with: nil)
            while let current = view {
                if current is UISlider || String(describing: type(of: current)).hasPrefix("WK") { return false }
                if let text = current as? UITextView, text.isFirstResponder, text.selectedRange.length > 0 { return false }
                // Etwas, das selbst noch nach links zurückscrollen kann, geht vor.
                if let scroll = current as? UIScrollView, Self.sideways(scroll), scroll.contentOffset.x > -scroll.adjustedContentInset.left + 1 { return false }
                // Auf einer Unterseite gehört das Wischen dem Zurück-Gehen.
                if let stack = current.next as? UINavigationController, stack.viewControllers.count > 1 { return false }
                view = current.superview
            }
            return true
        }

        func gestureRecognizer(_ g: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
            guard let scroll = other.view as? UIScrollView, other === scroll.panGestureRecognizer else { return false }
            return Self.sideways(scroll)
        }

        private static func sideways(_ s: UIScrollView) -> Bool { s.isScrollEnabled && s.contentSize.width > s.bounds.width + 1 }
    }
}
