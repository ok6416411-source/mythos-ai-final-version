import SceneKit
import UIKit
import simd

/// Kleiner 3D-Baukasten im „Toy“-Look: weiche Materialien, runde Kanten, Pastellfarben, sanfte Schatten.
enum Toy {
    // MARK: Farben

    static func rgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> UIColor { UIColor(red: r, green: g, blue: b, alpha: 1) }

    // MARK: Materialien

    static func mat(_ c: UIColor, rough: CGFloat = 0.82, metal: CGFloat = 0, emission: UIColor? = nil, alpha: CGFloat = 1) -> SCNMaterial {
        let m = SCNMaterial()
        m.lightingModel = .physicallyBased
        m.diffuse.contents = c
        m.roughness.contents = rough
        m.metalness.contents = metal
        if let emission { m.emission.contents = emission }
        if alpha < 1 {
            m.transparency = alpha
            m.blendMode = .alpha
            m.writesToDepthBuffer = false
        }
        return m
    }

    static func glow(_ c: UIColor, intensity: CGFloat = 1) -> SCNMaterial {
        let m = SCNMaterial()
        m.lightingModel = .constant
        m.diffuse.contents = c
        m.emission.contents = c
        m.emission.intensity = intensity
        return m
    }

    // MARK: Grundformen (Ursprung jeweils in der Mitte der Form)

    static func box(_ w: CGFloat, _ h: CGFloat, _ l: CGFloat, _ c: UIColor, chamfer: CGFloat = 0.06) -> SCNNode {
        let g = SCNBox(width: w, height: h, length: l, chamferRadius: min(chamfer, min(w, min(h, l)) * 0.3))
        g.chamferSegmentCount = 3
        g.materials = [mat(c)]
        return SCNNode(geometry: g)
    }

    static func cyl(_ r: CGFloat, _ h: CGFloat, _ c: UIColor, segments: Int = 24) -> SCNNode {
        let g = SCNCylinder(radius: r, height: h)
        g.radialSegmentCount = segments
        g.materials = [mat(c)]
        return SCNNode(geometry: g)
    }

    static func sphere(_ r: CGFloat, _ c: UIColor, segments: Int = 24) -> SCNNode {
        let g = SCNSphere(radius: r)
        g.segmentCount = segments
        g.materials = [mat(c)]
        return SCNNode(geometry: g)
    }

    static func cone(_ bottom: CGFloat, _ h: CGFloat, _ c: UIColor, top: CGFloat = 0, segments: Int = 24) -> SCNNode {
        let g = SCNCone(topRadius: top, bottomRadius: bottom, height: h)
        g.radialSegmentCount = segments
        g.materials = [mat(c)]
        return SCNNode(geometry: g)
    }

    static func capsule(_ r: CGFloat, _ h: CGFloat, _ c: UIColor) -> SCNNode {
        let g = SCNCapsule(capRadius: r, height: h)
        g.radialSegmentCount = 24
        g.materials = [mat(c)]
        return SCNNode(geometry: g)
    }

    static func torus(_ r: CGFloat, _ pipe: CGFloat, _ c: UIColor) -> SCNNode {
        let g = SCNTorus(ringRadius: r, pipeRadius: pipe)
        g.ringSegmentCount = 36
        g.pipeSegmentCount = 16
        g.materials = [mat(c)]
        return SCNNode(geometry: g)
    }

    static func pyramid(_ w: CGFloat, _ h: CGFloat, _ l: CGFloat, _ c: UIColor) -> SCNNode {
        let g = SCNPyramid(width: w, height: h, length: l)
        g.materials = [mat(c)]
        return SCNNode(geometry: g)
    }

    @discardableResult
    static func add(_ child: SCNNode, to parent: SCNNode, _ x: Float, _ y: Float, _ z: Float) -> SCNNode {
        child.simdPosition = SIMD3<Float>(x, y, z)
        parent.addChildNode(child)
        return child
    }

    // MARK: Himmel, Licht, Nebel

    static func gradientImage(_ top: UIColor, _ bottom: UIColor, size: CGSize = CGSize(width: 16, height: 512)) -> UIImage {
        UIGraphicsImageRenderer(size: size).image { ctx in
            let cs = CGColorSpaceCreateDeviceRGB()
            if let g = CGGradient(colorsSpace: cs, colors: [top.cgColor, bottom.cgColor] as CFArray, locations: [0, 1]) {
                ctx.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
            }
        }
    }

    static func stage(_ scene: SCNScene, skyTop: UIColor, skyBottom: UIColor, fog: ClosedRange<CGFloat>? = 30...90,
                      sunAngle: SIMD3<Float> = SIMD3(-0.95, 0.55, 0), shadowDistance: CGFloat = 40) -> SCNNode {
        let sky = gradientImage(skyTop, skyBottom)
        scene.background.contents = sky
        scene.lightingEnvironment.contents = sky
        scene.lightingEnvironment.intensity = 1.1
        if let fog {
            scene.fogStartDistance = fog.lowerBound
            scene.fogEndDistance = fog.upperBound
            scene.fogColor = skyBottom
        }
        let sun = SCNNode()
        let l = SCNLight()
        l.type = .directional
        l.intensity = 1150
        l.color = UIColor(red: 1, green: 0.97, blue: 0.92, alpha: 1)
        l.castsShadow = true
        l.shadowMode = .deferred
        l.shadowRadius = 5
        l.shadowSampleCount = 8
        l.shadowColor = UIColor(red: 0.1, green: 0.05, blue: 0.25, alpha: 0.32)
        l.shadowMapSize = CGSize(width: 2048, height: 2048)
        l.automaticallyAdjustsShadowProjection = true
        l.maximumShadowDistance = shadowDistance
        sun.light = l
        sun.simdEulerAngles = sunAngle
        scene.rootNode.addChildNode(sun)
        let amb = SCNNode()
        amb.light = SCNLight()
        amb.light?.type = .ambient
        amb.light?.intensity = 280
        amb.light?.color = skyBottom
        scene.rootNode.addChildNode(amb)
        return sun
    }

    static func configure(_ v: SCNView) {
        v.antialiasingMode = .multisampling4X
        v.preferredFramesPerSecond = 60
        v.isJitteringEnabled = false
        v.backgroundColor = .black
        v.rendersContinuously = true
    }

    // MARK: Partikel

    static var dotImage: UIImage = UIGraphicsImageRenderer(size: CGSize(width: 32, height: 32)).image { ctx in
        UIColor.white.setFill()
        ctx.cgContext.fillEllipse(in: CGRect(x: 0, y: 0, width: 32, height: 32))
    }

    static var chipImage: UIImage = UIGraphicsImageRenderer(size: CGSize(width: 24, height: 12)).image { ctx in
        UIColor.white.setFill()
        UIBezierPath(roundedRect: CGRect(x: 0, y: 0, width: 24, height: 12), cornerRadius: 3).fill()
    }

    static func burst(color: UIColor, count: CGFloat = 60, speed: CGFloat = 5, size: CGFloat = 0.12,
                      gravity: Float = -9, confetti: Bool = false) -> SCNParticleSystem {
        let p = SCNParticleSystem()
        p.birthRate = count * 20
        p.emissionDuration = 0.05
        p.loops = false
        p.particleLifeSpan = 1.0
        p.particleLifeSpanVariation = 0.4
        p.particleVelocity = speed
        p.particleVelocityVariation = speed * 0.6
        p.spreadingAngle = 180
        p.emittingDirection = SCNVector3(0, 1, 0)
        p.particleSize = size
        p.particleSizeVariation = size * 0.5
        p.particleColor = color
        p.particleColorVariation = confetti ? SCNVector4(1, 0.3, 0.2, 0) : SCNVector4(0.03, 0.1, 0.15, 0)
        p.acceleration = SCNVector3(0, gravity, 0)
        p.particleImage = confetti ? chipImage : dotImage
        p.particleAngularVelocity = confetti ? 400 : 0
        p.particleAngularVelocityVariation = confetti ? 300 : 0
        p.blendMode = .alpha
        p.isLightingEnabled = false
        let fade = CAKeyframeAnimation()
        fade.values = [1, 1, 0]
        fade.keyTimes = [0, 0.6, 1]
        p.propertyControllers = [.opacity: SCNParticlePropertyController(animation: fade)]
        return p
    }

    static func trail(color: UIColor, size: CGFloat = 0.25) -> SCNParticleSystem {
        let p = SCNParticleSystem()
        p.birthRate = 120
        p.loops = true
        p.particleLifeSpan = 0.5
        p.particleVelocity = 1
        p.particleVelocityVariation = 0.6
        p.spreadingAngle = 25
        p.emittingDirection = SCNVector3(0, -1, 0)
        p.particleSize = size
        p.particleSizeVariation = size * 0.4
        p.particleColor = color
        p.particleImage = dotImage
        p.blendMode = .additive
        p.isLightingEnabled = false
        let fade = CAKeyframeAnimation()
        fade.values = [1, 0]
        p.propertyControllers = [.opacity: SCNParticlePropertyController(animation: fade)]
        return p
    }

    static func spawnBurst(in scene: SCNScene, at p: SIMD3<Float>, _ system: SCNParticleSystem) {
        let n = SCNNode()
        n.simdPosition = p
        n.addParticleSystem(system)
        scene.rootNode.addChildNode(n)
        n.runAction(.sequence([.wait(duration: 2.2), .removeFromParentNode()]))
    }

    // MARK: Fenster-Textur für Hochhäuser

    static func windows(_ wall: UIColor, _ glass: UIColor) -> UIImage {
        UIGraphicsImageRenderer(size: CGSize(width: 64, height: 64)).image { ctx in
            wall.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 64, height: 64))
            glass.setFill()
            for x in [8, 36] { for y in [8, 36] {
                UIBezierPath(roundedRect: CGRect(x: x, y: y, width: 20, height: 20), cornerRadius: 3).fill()
            } }
        }
    }
}

// MARK: - Spielzeug-Modelle (Ursprung unten in der Mitte, Blick nach +z)

enum Props {
    typealias C = UIColor

    static func house(_ wall: C, _ roof: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.box(1.2, 1.0, 1.2, wall), to: n, 0, 0.5, 0)
        Toy.add(Toy.pyramid(1.4, 0.65, 1.4, roof), to: n, 0, 1.0, 0)
        Toy.add(Toy.box(0.3, 0.45, 0.05, Toy.rgb(0.45, 0.3, 0.25), chamfer: 0.02), to: n, 0, 0.23, 0.61)
        for x: Float in [-0.32, 0.32] {
            Toy.add(Toy.box(0.24, 0.24, 0.04, Toy.rgb(0.75, 0.9, 1.0), chamfer: 0.02), to: n, x, 0.65, 0.61)
        }
        return n
    }

    static func tower(_ h: CGFloat, _ wall: C) -> SCNNode {
        let n = SCNNode()
        let b = Toy.box(1.1, h, 1.1, wall, chamfer: 0.04)
        let m = Toy.mat(.white, rough: 0.6)
        m.diffuse.contents = Toy.windows(wall, Toy.rgb(0.72, 0.86, 1.0))
        m.diffuse.wrapS = .repeat
        m.diffuse.wrapT = .repeat
        m.diffuse.contentsTransform = SCNMatrix4MakeScale(1.5, Float(h) * 1.2, 1)
        b.geometry?.materials = [m]
        Toy.add(b, to: n, 0, Float(h) / 2, 0)
        Toy.add(Toy.box(1.2, 0.12, 1.2, wall.withAlphaComponent(1)), to: n, 0, Float(h) + 0.06, 0)
        return n
    }

    static func car(_ c: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.box(0.8, 0.32, 1.5, c, chamfer: 0.1), to: n, 0, 0.34, 0)
        Toy.add(Toy.box(0.7, 0.3, 0.75, Toy.rgb(0.85, 0.93, 1.0), chamfer: 0.1), to: n, 0, 0.62, -0.05)
        for x: Float in [-0.4, 0.4] { for z: Float in [-0.48, 0.48] {
            let w = Toy.cyl(0.17, 0.12, Toy.rgb(0.2, 0.2, 0.25))
            w.simdEulerAngles = SIMD3(0, 0, .pi / 2)
            Toy.add(w, to: n, x, 0.17, z)
        } }
        return n
    }

    static func bus(_ c: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.box(0.9, 0.85, 2.2, c, chamfer: 0.12), to: n, 0, 0.6, 0)
        Toy.add(Toy.box(0.92, 0.28, 1.9, Toy.rgb(0.85, 0.93, 1.0), chamfer: 0.05), to: n, 0, 0.8, 0)
        for x: Float in [-0.45, 0.45] { for z: Float in [-0.75, 0.75] {
            let w = Toy.cyl(0.2, 0.14, Toy.rgb(0.2, 0.2, 0.25))
            w.simdEulerAngles = SIMD3(0, 0, .pi / 2)
            Toy.add(w, to: n, x, 0.2, z)
        } }
        return n
    }

    static func tree(_ leaf: C = Toy.rgb(0.45, 0.78, 0.35)) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.cyl(0.1, 0.6, Toy.rgb(0.55, 0.38, 0.25)), to: n, 0, 0.3, 0)
        Toy.add(Toy.sphere(0.45, leaf, segments: 16), to: n, 0, 0.95, 0)
        Toy.add(Toy.sphere(0.3, leaf, segments: 16), to: n, 0.25, 0.75, 0.1)
        return n
    }

    static func pine(_ leaf: C = Toy.rgb(0.25, 0.6, 0.4)) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.cyl(0.09, 0.4, Toy.rgb(0.5, 0.35, 0.25)), to: n, 0, 0.2, 0)
        Toy.add(Toy.cone(0.5, 0.8, leaf), to: n, 0, 0.75, 0)
        Toy.add(Toy.cone(0.38, 0.6, leaf), to: n, 0, 1.15, 0)
        return n
    }

    static func person(_ shirt: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.capsule(0.17, 0.7, shirt), to: n, 0, 0.35, 0)
        Toy.add(Toy.sphere(0.15, Toy.rgb(1.0, 0.82, 0.68)), to: n, 0, 0.84, 0)
        return n
    }

    static func cow() -> SCNNode {
        let n = SCNNode()
        let white = Toy.rgb(0.97, 0.96, 0.94), black = Toy.rgb(0.15, 0.13, 0.15)
        Toy.add(Toy.box(0.55, 0.45, 0.95, white, chamfer: 0.12), to: n, 0, 0.55, 0)
        Toy.add(Toy.box(0.3, 0.25, 0.3, black, chamfer: 0.06), to: n, 0.15, 0.7, 0.1).opacity = 1
        Toy.add(Toy.box(0.2, 0.2, 0.25, black, chamfer: 0.05), to: n, -0.18, 0.55, -0.2)
        Toy.add(Toy.box(0.38, 0.34, 0.36, white, chamfer: 0.1), to: n, 0, 0.75, 0.6)
        Toy.add(Toy.box(0.3, 0.14, 0.1, Toy.rgb(1, 0.7, 0.72), chamfer: 0.04), to: n, 0, 0.66, 0.8)
        for x: Float in [-0.18, 0.18] { for z: Float in [-0.3, 0.3] {
            Toy.add(Toy.cyl(0.07, 0.34, white), to: n, x, 0.17, z)
        } }
        return n
    }

    static func sheep() -> SCNNode {
        let n = SCNNode()
        let wool = Toy.rgb(0.98, 0.97, 0.95)
        for (x, y, z) in [(Float(0), Float(0.55), Float(0)), (0.18, 0.6, 0.15), (-0.18, 0.6, -0.12), (0, 0.68, -0.2), (0.05, 0.62, 0.25)] {
            Toy.add(Toy.sphere(0.27, wool, segments: 12), to: n, x, y, z)
        }
        Toy.add(Toy.box(0.24, 0.26, 0.26, Toy.rgb(0.2, 0.18, 0.2), chamfer: 0.08), to: n, 0, 0.62, 0.45)
        for x: Float in [-0.14, 0.14] { for z: Float in [-0.2, 0.2] {
            Toy.add(Toy.cyl(0.05, 0.3, Toy.rgb(0.2, 0.18, 0.2)), to: n, x, 0.15, z)
        } }
        return n
    }

    static func hay() -> SCNNode {
        let n = SCNNode()
        let h = Toy.cyl(0.42, 0.7, Toy.rgb(0.95, 0.8, 0.35))
        h.simdEulerAngles = SIMD3(0, 0, .pi / 2)
        Toy.add(h, to: n, 0, 0.42, 0)
        return n
    }

    static func barn() -> SCNNode {
        let n = house(Toy.rgb(0.85, 0.25, 0.22), Toy.rgb(0.95, 0.93, 0.9))
        n.simdScale = SIMD3(1.1, 1.15, 1.1)
        return n
    }

    static func tractor() -> SCNNode {
        let n = SCNNode()
        let g = Toy.rgb(0.25, 0.7, 0.35)
        Toy.add(Toy.box(0.7, 0.4, 1.2, g, chamfer: 0.08), to: n, 0, 0.5, 0)
        Toy.add(Toy.box(0.62, 0.55, 0.5, Toy.rgb(0.85, 0.93, 1.0), chamfer: 0.06), to: n, 0, 0.95, -0.25)
        for x: Float in [-0.42, 0.42] {
            let big = Toy.cyl(0.36, 0.18, Toy.rgb(0.2, 0.2, 0.22))
            big.simdEulerAngles = SIMD3(0, 0, .pi / 2)
            Toy.add(big, to: n, x, 0.36, -0.3)
            let small = Toy.cyl(0.2, 0.14, Toy.rgb(0.2, 0.2, 0.22))
            small.simdEulerAngles = SIMD3(0, 0, .pi / 2)
            Toy.add(small, to: n, x, 0.2, 0.4)
        }
        return n
    }

    static func cactus() -> SCNNode {
        let n = SCNNode()
        let g = Toy.rgb(0.35, 0.7, 0.4)
        Toy.add(Toy.capsule(0.2, 1.4, g), to: n, 0, 0.7, 0)
        let a = Toy.capsule(0.12, 0.6, g)
        Toy.add(a, to: n, 0.3, 0.85, 0)
        Toy.add(Toy.capsule(0.12, 0.3, g), to: n, 0.18, 0.65, 0).simdEulerAngles = SIMD3(0, 0, .pi / 2)
        return n
    }

    static func rock(_ c: C, size: CGFloat = 0.5) -> SCNNode {
        let n = SCNNode()
        let r = Toy.sphere(size, c, segments: 7)
        r.simdScale = SIMD3(1.2, 0.8, 1)
        Toy.add(r, to: n, 0, Float(size) * 0.7, 0)
        return n
    }

    static func tent(_ c: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.pyramid(1.2, 1.1, 1.2, c), to: n, 0, 0, 0)
        return n
    }

    static func ufo() -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.cyl(0.08, 0.5, Toy.rgb(0.6, 0.6, 0.7)), to: n, 0, 0.25, 0)
        let disc = Toy.sphere(0.6, Toy.rgb(0.75, 0.78, 0.85))
        disc.simdScale = SIMD3(1, 0.3, 1)
        Toy.add(disc, to: n, 0, 0.6, 0)
        let dome = Toy.sphere(0.28, Toy.rgb(0.4, 1, 0.75))
        dome.geometry?.materials = [Toy.mat(Toy.rgb(0.4, 1, 0.75), rough: 0.2, emission: Toy.rgb(0.1, 0.4, 0.3))]
        Toy.add(dome, to: n, 0, 0.75, 0)
        return n
    }

    static func astronaut() -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.capsule(0.22, 0.8, .white), to: n, 0, 0.4, 0)
        Toy.add(Toy.sphere(0.22, .white), to: n, 0, 0.92, 0)
        let visor = Toy.sphere(0.15, Toy.rgb(0.2, 0.25, 0.4))
        visor.geometry?.materials = [Toy.mat(Toy.rgb(0.25, 0.35, 0.6), rough: 0.15, metal: 0.4)]
        visor.simdScale = SIMD3(1.2, 0.8, 0.6)
        Toy.add(visor, to: n, 0, 0.94, 0.15)
        return n
    }

    static func satellite() -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.box(0.45, 0.45, 0.45, Toy.rgb(0.9, 0.75, 0.3)), to: n, 0, 0.5, 0)
        for x: Float in [-0.6, 0.6] {
            Toy.add(Toy.box(0.7, 0.04, 0.4, Toy.rgb(0.25, 0.4, 0.85), chamfer: 0.01), to: n, x, 0.5, 0)
        }
        Toy.add(Toy.cyl(0.04, 0.3, .lightGray), to: n, 0, 0.85, 0)
        return n
    }

    static func dino() -> SCNNode {
        let n = SCNNode()
        let g = Toy.rgb(0.45, 0.78, 0.45)
        let body = Toy.capsule(0.35, 1.3, g)
        body.simdEulerAngles = SIMD3(.pi / 2, 0, 0)
        Toy.add(body, to: n, 0, 0.75, 0)
        let neck = Toy.cyl(0.14, 0.8, g)
        neck.simdEulerAngles = SIMD3(-0.5, 0, 0)
        Toy.add(neck, to: n, 0, 1.2, 0.55)
        Toy.add(Toy.box(0.3, 0.25, 0.4, g, chamfer: 0.1), to: n, 0, 1.6, 0.8)
        let tail = Toy.cone(0.22, 0.8, g)
        tail.simdEulerAngles = SIMD3(-.pi / 2 - 0.3, 0, 0)
        Toy.add(tail, to: n, 0, 0.7, -0.9)
        for x: Float in [-0.2, 0.2] { for z: Float in [-0.3, 0.3] {
            Toy.add(Toy.cyl(0.1, 0.5, g), to: n, x, 0.25, z)
        } }
        return n
    }

    static func palm() -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.cyl(0.09, 1.5, Toy.rgb(0.6, 0.45, 0.3)), to: n, 0, 0.75, 0)
        for i in 0..<5 {
            let leaf = Toy.box(0.9, 0.04, 0.25, Toy.rgb(0.3, 0.7, 0.35), chamfer: 0.02)
            leaf.simdEulerAngles = SIMD3(0, Float(i) * 1.26, -0.4)
            let pivot = SCNNode()
            pivot.simdEulerAngles = SIMD3(0, Float(i) * 1.26, 0)
            leaf.simdPosition = SIMD3(0.4, 0, 0)
            leaf.simdEulerAngles = SIMD3(0, 0, -0.35)
            pivot.addChildNode(leaf)
            Toy.add(pivot, to: n, 0, 1.5, 0)
        }
        return n
    }

    static func egg() -> SCNNode {
        let n = SCNNode()
        let e = Toy.sphere(0.3, Toy.rgb(0.98, 0.94, 0.82))
        e.simdScale = SIMD3(1, 1.3, 1)
        Toy.add(e, to: n, 0, 0.39, 0)
        return n
    }

    static func lollipop(_ c: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.cyl(0.05, 1.0, .white), to: n, 0, 0.5, 0)
        let disc = Toy.cyl(0.42, 0.14, c)
        disc.simdEulerAngles = SIMD3(.pi / 2, 0, 0)
        Toy.add(disc, to: n, 0, 1.25, 0)
        let ring = Toy.torus(0.25, 0.05, .white)
        ring.simdEulerAngles = SIMD3(.pi / 2, 0, 0)
        Toy.add(ring, to: n, 0, 1.25, 0.06)
        return n
    }

    static func cupcake(_ c: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.cone(0.28, 0.4, Toy.rgb(0.95, 0.75, 0.5), top: 0.38), to: n, 0, 0.2, 0)
        let top = Toy.sphere(0.38, c)
        top.simdScale = SIMD3(1, 0.7, 1)
        Toy.add(top, to: n, 0, 0.5, 0)
        Toy.add(Toy.sphere(0.1, Toy.rgb(0.9, 0.15, 0.2)), to: n, 0, 0.8, 0)
        return n
    }

    static func donut(_ c: C) -> SCNNode {
        let n = SCNNode()
        let t = Toy.torus(0.35, 0.17, c)
        t.simdEulerAngles = SIMD3(.pi / 2, 0, 0)
        Toy.add(t, to: n, 0, 0.52, 0)
        return n
    }

    static func crystal(_ c: C) -> SCNNode {
        let n = SCNNode()
        for (x, h, rot) in [(Float(0), CGFloat(1.4), Float(0)), (0.3, 0.9, 0.4), (-0.28, 0.8, -0.35)] {
            let p = Toy.pyramid(0.35, h, 0.35, c)
            p.geometry?.materials = [Toy.mat(c, rough: 0.2, emission: c.withAlphaComponent(0.4))]
            p.simdEulerAngles = SIMD3(0, 0, rot)
            Toy.add(p, to: n, x, 0, 0)
        }
        return n
    }

    static func planet(_ c: C) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.sphere(0.45, c), to: n, 0, 0.45, 0)
        let ring = Toy.torus(0.65, 0.04, Toy.rgb(1, 0.9, 0.6))
        ring.simdEulerAngles = SIMD3(0.4, 0, 0.2)
        Toy.add(ring, to: n, 0, 0.45, 0)
        return n
    }

    static func crate(_ c: C = Toy.rgb(0.85, 0.62, 0.38)) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.box(0.7, 0.7, 0.7, c, chamfer: 0.05), to: n, 0, 0.35, 0)
        return n
    }

    static func crown() -> SCNNode {
        let n = SCNNode()
        let gold = Toy.mat(Toy.rgb(1, 0.78, 0.2), rough: 0.25, metal: 0.85, emission: Toy.rgb(0.35, 0.22, 0))
        let ring = SCNCylinder(radius: 0.38, height: 0.3)
        ring.materials = [gold]
        Toy.add(SCNNode(geometry: ring), to: n, 0, 0.15, 0)
        for i in 0..<5 {
            let a = Float(i) / 5 * .pi * 2
            let spike = SCNCone(topRadius: 0, bottomRadius: 0.1, height: 0.3)
            spike.materials = [gold]
            Toy.add(SCNNode(geometry: spike), to: n, cos(a) * 0.32, 0.45, sin(a) * 0.32)
            let gem = Toy.sphere(0.06, Toy.rgb(1, 0.25, 0.4))
            Toy.add(gem, to: n, cos(a) * 0.36, 0.2, sin(a) * 0.36)
        }
        return n
    }

    static func rocket(_ body: C = .white, _ accent: C = Toy.rgb(1, 0.35, 0.35)) -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.cyl(0.32, 1.4, body), to: n, 0, 0.9, 0)
        Toy.add(Toy.cone(0.32, 0.6, accent), to: n, 0, 1.9, 0)
        let window = Toy.cyl(0.13, 0.05, Toy.rgb(0.4, 0.7, 1))
        window.simdEulerAngles = SIMD3(.pi / 2, 0, 0)
        Toy.add(window, to: n, 0, 1.2, 0.31)
        for i in 0..<3 {
            let a = Float(i) / 3 * .pi * 2
            let fin = Toy.box(0.06, 0.5, 0.35, accent, chamfer: 0.02)
            fin.simdEulerAngles = SIMD3(0, a, 0)
            fin.simdPosition = SIMD3(sin(a) * 0.34, 0.35, cos(a) * 0.34)
            n.addChildNode(fin)
        }
        Toy.add(Toy.cone(0.22, 0.2, Toy.rgb(0.35, 0.35, 0.4), top: 0.28), to: n, 0, 0.1, 0)
        return n
    }

    static func robot() -> SCNNode {
        let n = SCNNode()
        Toy.add(Toy.box(0.55, 0.6, 0.45, Toy.rgb(0.85, 0.87, 0.92), chamfer: 0.12), to: n, 0, 0.5, 0)
        Toy.add(Toy.sphere(0.25, Toy.rgb(0.85, 0.87, 0.92)), to: n, 0, 1.0, 0)
        let eye = Toy.sphere(0.09, .red)
        eye.geometry?.materials = [Toy.glow(Toy.rgb(1, 0.2, 0.25), intensity: 1.5)]
        Toy.add(eye, to: n, 0, 1.03, 0.2)
        Toy.add(Toy.cyl(0.03, 0.25, .gray), to: n, 0, 1.3, 0)
        Toy.add(Toy.sphere(0.06, Toy.rgb(1, 0.3, 0.3)), to: n, 0, 1.43, 0)
        return n
    }

    /// Runde Spielfigur (Bohnen-Form) mit Visier.
    static func bean(_ c: C, alpha: CGFloat = 1) -> SCNNode {
        let n = SCNNode()
        let body = Toy.capsule(0.3, 0.9, c)
        body.geometry?.materials = [Toy.mat(c, rough: 0.45, alpha: alpha)]
        Toy.add(body, to: n, 0, 0.45, 0)
        let visor = Toy.box(0.36, 0.2, 0.12, Toy.rgb(0.12, 0.14, 0.25), chamfer: 0.08)
        visor.geometry?.materials = [Toy.mat(Toy.rgb(0.12, 0.14, 0.25), rough: 0.15, metal: 0.3, alpha: alpha)]
        Toy.add(visor, to: n, 0, 0.62, 0.25)
        let shine = Toy.box(0.12, 0.05, 0.02, .white, chamfer: 0.02)
        shine.geometry?.materials = [Toy.glow(.white, intensity: 0.8)]
        Toy.add(shine, to: n, -0.07, 0.66, 0.31)
        return n
    }

    static func gem(_ c: C) -> SCNNode {
        let n = SCNNode()
        let m = Toy.mat(c, rough: 0.05, metal: 0.2, emission: c.withAlphaComponent(0.6))
        let top = SCNPyramid(width: 0.5, height: 0.35, length: 0.5)
        top.materials = [m]
        let bottom = SCNPyramid(width: 0.5, height: 0.5, length: 0.5)
        bottom.materials = [m]
        let t = SCNNode(geometry: top)
        let b = SCNNode(geometry: bottom)
        b.simdEulerAngles = SIMD3(.pi, 0, 0)
        n.addChildNode(t)
        n.addChildNode(b)
        return n
    }
}
