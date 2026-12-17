import SwiftUI
import SceneKit

/// Kleine, lebendige 3D-Bühne für Menüs und Launcher-Karten.
struct ToyPreview: View {
    let make: () -> SCNScene
    @State private var scene: SCNScene?

    var body: some View {
        ZStack {
            if let scene {
                SceneView(scene: scene, pointOfView: scene.rootNode.childNode(withName: "cam", recursively: true),
                          options: [.rendersContinuously], preferredFramesPerSecond: 60, antialiasingMode: .multisampling4X)
                    .transition(.opacity)
            }
        }
        .allowsHitTesting(false)
        .onAppear { if scene == nil { scene = make() } }
    }
}

extension Toy {
    /// Bühne mit Himmel, Licht und langsam kreisender Kamera.
    static func previewScene(skyTop: UIColor, skyBottom: UIColor, distance: Float = 9, height: Float = 5,
                             target: SIMD3<Float> = SIMD3(0, 0.6, 0), orbit: Double = 40, fov: CGFloat = 40) -> SCNScene {
        let scene = SCNScene()
        _ = stage(scene, skyTop: skyTop, skyBottom: skyBottom, fog: nil, sunAngle: SIMD3(-0.9, 0.7, 0), shadowDistance: 20)
        let pivot = SCNNode()
        pivot.simdPosition = target
        scene.rootNode.addChildNode(pivot)
        let cam = SCNNode()
        cam.name = "cam"
        cam.camera = SCNCamera()
        cam.camera?.fieldOfView = fov
        cam.camera?.zNear = 0.1
        cam.camera?.zFar = 100
        cam.simdPosition = SIMD3(0, height, distance)
        cam.simdLook(at: SIMD3(0, 0, 0))
        pivot.addChildNode(cam)
        if orbit > 0 { pivot.runAction(.repeatForever(.rotateBy(x: 0, y: .pi * 2, z: 0, duration: orbit))) }
        return scene
    }
}
