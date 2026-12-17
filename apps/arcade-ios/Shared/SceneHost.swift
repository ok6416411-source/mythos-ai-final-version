import SwiftUI
import SceneKit
import QuartzCore

/// Ein 3D-Spiel liefert Szene + Kamera und bekommt jedes Bild einen Takt (auf dem Hauptthread).
@MainActor
protocol SceneController: AnyObject {
    var scene: SCNScene { get }
    var cameraNode: SCNNode { get }
    func attach(_ view: SCNView)
    func step(_ dt: Double)
}

/// Bettet eine SceneKit-Ansicht in SwiftUI ein und treibt die Spiellogik mit dem Bildschirmtakt.
struct SceneHost: UIViewRepresentable {
    let controller: SceneController

    func makeUIView(context: Context) -> SCNView {
        let v = SCNView(frame: .zero)
        Toy.configure(v)
        v.scene = controller.scene
        v.pointOfView = controller.cameraNode
        v.isPlaying = true
        controller.attach(v)
        context.coordinator.start(controller)
        return v
    }

    func updateUIView(_ v: SCNView, context: Context) {
        if v.scene !== controller.scene {
            v.scene = controller.scene
            v.pointOfView = controller.cameraNode
            controller.attach(v)
            context.coordinator.start(controller)
        }
    }

    static func dismantleUIView(_ v: SCNView, coordinator: Coordinator) {
        coordinator.stop()
        v.scene = nil
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    @MainActor
    final class Coordinator: NSObject {
        private var link: CADisplayLink?
        private weak var controller: SceneController?
        private var last: CFTimeInterval = 0

        func start(_ c: SceneController) {
            controller = c
            guard link == nil else { return }
            let l = CADisplayLink(target: self, selector: #selector(tick(_:)))
            l.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
            l.add(to: .main, forMode: .common)
            link = l
        }

        func stop() {
            link?.invalidate()
            link = nil
        }

        @objc private func tick(_ l: CADisplayLink) {
            let now = l.timestamp
            let dt = last == 0 ? 1.0 / 60 : min(1.0 / 20, now - last)
            last = now
            controller?.step(dt)
        }
    }
}

/// Weiches Nachziehen unabhängig von der Bildrate.
@inline(__always) func damp(_ rate: Float, _ dt: Double) -> Float { 1 - exp(-rate * Float(dt)) }

extension SIMD3 where Scalar == Float {
    var xz: SIMD2<Float> { SIMD2(x, z) }
}

/// Schwebende 3D-Zahl („+25“), die aufsteigt und verblasst.
enum FloatText {
    static func spawn(_ text: String, in scene: SCNScene, at p: SIMD3<Float>, color: UIColor, big: Bool = false) {
        let t = SCNText(string: text, extrusionDepth: 2)
        t.font = UIFont.systemFont(ofSize: big ? 22 : 15, weight: .black).rounded()
        t.flatness = 0.3
        t.chamferRadius = 0.6
        let front = Toy.mat(color, rough: 0.4, emission: color.withAlphaComponent(0.35))
        let side = Toy.mat(color.darker(0.35), rough: 0.6)
        t.materials = [front, side, side, front, side]
        let n = SCNNode(geometry: t)
        let (mn, mx) = n.boundingBox
        n.pivot = SCNMatrix4MakeTranslation((mn.x + mx.x) / 2, mn.y, 0)
        let holder = SCNNode()
        holder.addChildNode(n)
        n.scale = SCNVector3(0.045, 0.045, 0.045)
        holder.simdPosition = p + SIMD3(0, 0.6, 0)
        holder.constraints = [SCNBillboardConstraint()]
        holder.scale = SCNVector3(0.3, 0.3, 0.3)
        scene.rootNode.addChildNode(holder)
        let pop = SCNAction.scale(to: big ? 1.4 : 1.0, duration: 0.18)
        pop.timingMode = .easeOut
        holder.runAction(.sequence([
            pop,
            .group([.moveBy(x: 0, y: 1.6, z: 0, duration: 0.9), .sequence([.wait(duration: 0.45), .fadeOut(duration: 0.45)])]),
            .removeFromParentNode()
        ]))
    }
}

extension UIFont {
    func rounded() -> UIFont {
        guard let d = fontDescriptor.withDesign(.rounded) else { return self }
        return UIFont(descriptor: d, size: pointSize)
    }
}

extension UIColor {
    func darker(_ f: CGFloat) -> UIColor {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        return UIColor(red: r * (1 - f), green: g * (1 - f), blue: b * (1 - f), alpha: a)
    }
    func lighter(_ f: CGFloat) -> UIColor {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        return UIColor(red: r + (1 - r) * f, green: g + (1 - g) * f, blue: b + (1 - b) * f, alpha: a)
    }
}
