import SceneKit
import UIKit
import simd

/// Orbit Inc. in 3D: schwebende Fabrik-Insel, Fließbänder, startende Raketen, Meteore zum Antippen.
@MainActor
final class TycoonArena: NSObject, SceneController {
    let scene = SCNScene()
    let cameraNode = SCNNode()
    let game: TycoonGame

    private weak var view: SCNView?
    private var time: Double = 0
    private var stations: [SCNNode] = []
    private var bars: [SCNNode] = []
    private var lastProgress: [Double] = [0, 0, 0, 0, 0]
    private var shownLaunch: UUID?
    private var planetIndex = -1
    private var planetNode = SCNNode()
    private var planetRing = SCNNode()
    private var meteorNode: SCNNode?
    private var meteorID: UUID?
    private var meteorStart: Double = 0
    private var stars = SCNNode()
    private var levels: [Int] = []

    private let spots: [SIMD3<Float>] = [
        SIMD3(-3.0, 0, 1.4), SIMD3(-1.5, 0, -1.0), SIMD3(0.2, 0, 1.0), SIMD3(1.6, 0, -1.2), SIMD3(2.9, 0, 1.5),
    ]
    private let productColors: [UIColor] = [
        Toy.rgb(0.55, 0.48, 0.45), Toy.rgb(0.8, 0.84, 0.9), Toy.rgb(1, 0.78, 0.3), Toy.rgb(0.95, 0.95, 1),
    ]

    init(game: TycoonGame) {
        self.game = game
        super.init()
        build()
        shownLaunch = game.launchesShown.last?.id
    }

    // MARK: Aufbau

    private func build() {
        _ = Toy.stage(scene, skyTop: Toy.rgb(0.1, 0.1, 0.3), skyBottom: Toy.rgb(0.5, 0.5, 0.8), fog: nil,
                      sunAngle: SIMD3(-0.85, 0.7, 0), shadowDistance: 25)
        let cam = SCNCamera()
        cam.fieldOfView = 58
        cam.projectionDirection = .horizontal
        cam.zNear = 0.1
        cam.zFar = 200
        cameraNode.camera = cam
        scene.rootNode.addChildNode(cameraNode)

        // Sterne
        var rng = SeededRNG(seed: 4242)
        for _ in 0..<90 {
            let s = Toy.sphere(CGFloat(0.06 + Double(rng.next() % 10) / 100), .white, segments: 6)
            s.geometry?.materials = [Toy.glow(.white, intensity: 1)]
            let a = Float(rng.next() % 628) / 100, h = Float(rng.next() % 100) / 100
            s.simdPosition = SIMD3(cos(a) * 55, 6 + h * 35, -abs(sin(a)) * 50 - 8)
            s.castsShadow = false
            stars.addChildNode(s)
        }
        scene.rootNode.addChildNode(stars)

        // Planet am Himmel
        planetNode = Toy.sphere(5, .white, segments: 48)
        planetNode.simdPosition = SIMD3(-7, 13, -34)
        planetNode.castsShadow = false
        planetRing = Toy.torus(8, 0.35, Toy.rgb(1, 0.9, 0.65))
        planetRing.simdEulerAngles = SIMD3(0.35, 0, 0.25)
        planetNode.addChildNode(planetRing)
        planetNode.runAction(.repeatForever(.rotateBy(x: 0, y: .pi * 2, z: 0, duration: 90)))
        scene.rootNode.addChildNode(planetNode)

        // Insel
        let top = Toy.cyl(5.2, 0.7, Toy.rgb(0.58, 0.86, 0.48), segments: 64)
        top.simdPosition = SIMD3(0, -0.35, 0)
        scene.rootNode.addChildNode(top)
        let dirt = Toy.cyl(5.3, 0.35, Toy.rgb(0.6, 0.42, 0.3), segments: 64)
        dirt.simdPosition = SIMD3(0, -0.85, 0)
        scene.rootNode.addChildNode(dirt)
        let rock = Toy.cone(5.2, 4.5, Toy.rgb(0.5, 0.4, 0.34), segments: 10)
        rock.simdEulerAngles = SIMD3(.pi, 0, 0)
        rock.simdPosition = SIMD3(0, -3.2, 0)
        scene.rootNode.addChildNode(rock)

        // Deko
        for (x, z) in [(Float(-4.1), Float(-1.8)), (-0.2, -2.8), (4.3, -0.6), (-4.4, 0.4), (1.2, 3.6), (-1.8, 3.4)] {
            let t = Props.tree(Toy.rgb(0.42, 0.78, 0.38))
            t.simdPosition = SIMD3(x, 0, z)
            t.simdScale = SIMD3(repeating: 0.8)
            scene.rootNode.addChildNode(t)
        }
        for i in 0..<5 {
            let cloud = SCNNode()
            for k in 0..<4 {
                let p = Toy.sphere(CGFloat(0.5 + Double(k % 2) * 0.25), .white, segments: 12)
                p.geometry?.materials = [Toy.mat(.white, rough: 1, alpha: 0.9)]
                p.simdPosition = SIMD3(Float(k) * 0.55, Float(k % 2) * 0.2, 0)
                p.castsShadow = false
                cloud.addChildNode(p)
            }
            let y = Float(1.5 + Double(i) * 0.9), z = Float(-6 - Double(i) * 2)
            cloud.simdPosition = SIMD3(Float(-12 + i * 5), y, z)
            let dur = 40 + Double(i) * 6
            cloud.runAction(.repeatForever(.sequence([.moveBy(x: 26, y: 0, z: 0, duration: dur), .moveBy(x: -26, y: 0, z: 0, duration: 0)])))
            scene.rootNode.addChildNode(cloud)
        }

        // Stationen
        for i in 0..<5 {
            let holder = SCNNode()
            holder.name = "station-\(i)"
            holder.simdPosition = spots[i]
            let body = stationModel(i)
            body.name = "body"
            holder.addChildNode(body)
            let bar = progressBar()
            bar.simdPosition = SIMD3(0, i == 3 ? 2.7 : i == 4 ? 3.3 : 2.2, 0)
            holder.addChildNode(bar)
            bars.append(bar)
            scene.rootNode.addChildNode(holder)
            stations.append(holder)
        }
        // Fließbänder
        for i in 0..<4 {
            let a = spots[i], b = spots[i + 1]
            let d = b - a
            let len = simd_length(d)
            let belt = Toy.box(0.5, 0.12, CGFloat(len - 1.4), Toy.rgb(0.3, 0.3, 0.38), chamfer: 0.05)
            belt.simdPosition = (a + b) / 2 + SIMD3(0, 0.08, 0)
            belt.simdEulerAngles = SIMD3(0, atan2(d.x, d.z), 0)
            scene.rootNode.addChildNode(belt)
            for k in 0..<3 {
                let item = Toy.box(0.26, 0.26, 0.26, productColors[i], chamfer: 0.05)
                let start = a + simd_normalize(d) * 0.7 + SIMD3(0, 0.28, 0)
                let end = b - simd_normalize(d) * 0.7 + SIMD3(0, 0.28, 0)
                item.simdPosition = start
                let travel = Double(len - 1.4) / 0.9
                let offset = travel * Double(k) / 3
                item.runAction(.sequence([
                    .wait(duration: offset),
                    .repeatForever(.sequence([.move(to: SCNVector3(end), duration: travel), .move(to: SCNVector3(start), duration: 0)])),
                ]))
                scene.rootNode.addChildNode(item)
            }
        }
    }

    private func stationModel(_ i: Int) -> SCNNode {
        let n = SCNNode()
        switch i {
        case 0: // Erzmine
            let hill = Toy.sphere(1.0, Toy.rgb(0.62, 0.55, 0.5), segments: 10)
            hill.simdScale = SIMD3(1.2, 0.75, 1.0)
            Toy.add(hill, to: n, 0, 0.3, 0)
            let door = Toy.box(0.55, 0.6, 0.1, Toy.rgb(0.2, 0.17, 0.2), chamfer: 0.08)
            Toy.add(door, to: n, 0, 0.35, 0.86)
            let beam = Toy.box(0.75, 0.12, 0.14, Toy.rgb(0.7, 0.5, 0.3), chamfer: 0.03)
            Toy.add(beam, to: n, 0, 0.7, 0.88)
            let c1 = Props.crystal(Toy.rgb(0.5, 0.9, 1))
            c1.simdScale = SIMD3(repeating: 0.6)
            Toy.add(c1, to: n, 0.6, 0.55, -0.2)
            let cart = Toy.box(0.5, 0.3, 0.4, Toy.rgb(0.8, 0.45, 0.3), chamfer: 0.06)
            Toy.add(cart, to: n, 0.85, 0.2, 0.7)
        case 1: // Schmelze
            Toy.add(Toy.box(1.3, 1.0, 1.1, Toy.rgb(0.95, 0.5, 0.35), chamfer: 0.12), to: n, 0, 0.5, 0)
            Toy.add(Toy.box(1.4, 0.16, 1.2, Toy.rgb(0.55, 0.3, 0.25), chamfer: 0.05), to: n, 0, 1.05, 0)
            let chimney = Toy.cyl(0.18, 0.9, Toy.rgb(0.45, 0.42, 0.48))
            Toy.add(chimney, to: n, 0.35, 1.5, -0.2)
            let glow = Toy.box(0.5, 0.35, 0.05, .orange)
            glow.geometry?.materials = [Toy.glow(Toy.rgb(1, 0.6, 0.2), intensity: 1.3)]
            Toy.add(glow, to: n, 0, 0.4, 0.56)
            let smoke = SCNParticleSystem()
            smoke.birthRate = 6
            smoke.particleLifeSpan = 2.4
            smoke.particleVelocity = 0.7
            smoke.spreadingAngle = 12
            smoke.emittingDirection = SCNVector3(0, 1, 0)
            smoke.particleSize = 0.28
            smoke.particleColor = UIColor(white: 0.92, alpha: 0.75)
            smoke.particleImage = Toy.dotImage
            smoke.isLightingEnabled = false
            let grow = CAKeyframeAnimation()
            grow.values = [0.6, 2.2]
            let fade = CAKeyframeAnimation()
            fade.values = [0.8, 0]
            smoke.propertyControllers = [.size: SCNParticlePropertyController(animation: grow), .opacity: SCNParticlePropertyController(animation: fade)]
            let emitter = SCNNode()
            emitter.simdPosition = SIMD3(0.35, 2.0, -0.2)
            emitter.addParticleSystem(smoke)
            n.addChildNode(emitter)
        case 2: // Werkstatt
            Toy.add(Toy.box(1.3, 0.9, 1.1, Toy.rgb(0.45, 0.65, 1.0), chamfer: 0.12), to: n, 0, 0.45, 0)
            Toy.add(Toy.pyramid(1.4, 0.45, 1.2, Toy.rgb(0.3, 0.42, 0.75)), to: n, 0, 0.9, 0)
            let gear = SCNNode()
            let ring = Toy.torus(0.3, 0.09, Toy.rgb(1, 0.8, 0.3))
            ring.simdEulerAngles = SIMD3(.pi / 2, 0, 0)
            gear.addChildNode(ring)
            for k in 0..<8 {
                let a = Float(k) / 8 * .pi * 2
                let tooth = Toy.box(0.12, 0.12, 0.12, Toy.rgb(1, 0.8, 0.3), chamfer: 0.02)
                tooth.simdPosition = SIMD3(cos(a) * 0.42, sin(a) * 0.42, 0)
                gear.addChildNode(tooth)
            }
            gear.simdPosition = SIMD3(0, 0.5, 0.6)
            gear.runAction(.repeatForever(.rotateBy(x: 0, y: 0, z: .pi * 2, duration: 3)))
            n.addChildNode(gear)
        case 3: // Montagehalle
            Toy.add(Toy.box(1.5, 1.7, 1.3, Toy.rgb(0.95, 0.93, 0.9), chamfer: 0.12), to: n, 0, 0.85, 0)
            let roof = Toy.cyl(0.75, 1.3, Toy.rgb(0.95, 0.4, 0.45))
            roof.simdEulerAngles = SIMD3(.pi / 2, 0, 0)
            roof.simdScale = SIMD3(1, 1, 0.5)
            Toy.add(roof, to: n, 0, 1.7, 0)
            Toy.add(Toy.box(0.8, 1.1, 0.06, Toy.rgb(0.35, 0.4, 0.55), chamfer: 0.04), to: n, 0, 0.55, 0.66)
            for k in 0..<3 {
                Toy.add(Toy.box(0.82, 0.05, 0.07, Toy.rgb(0.6, 0.65, 0.78), chamfer: 0.01), to: n, 0, 0.25 + Float(k) * 0.3, 0.68)
            }
        default: // Startrampe
            Toy.add(Toy.cyl(1.0, 0.25, Toy.rgb(0.5, 0.5, 0.58), segments: 32), to: n, 0, 0.125, 0)
            Toy.add(Toy.cyl(0.8, 0.05, Toy.rgb(1, 0.82, 0.25), segments: 32), to: n, 0, 0.27, 0)
            Toy.add(Toy.box(0.25, 2.8, 0.25, Toy.rgb(0.95, 0.45, 0.35), chamfer: 0.05), to: n, -0.75, 1.4, -0.3)
            for k in 0..<3 {
                Toy.add(Toy.box(0.5, 0.08, 0.08, Toy.rgb(0.6, 0.6, 0.66), chamfer: 0.02), to: n, -0.45, 0.8 + Float(k) * 0.7, -0.3)
            }
            let r = Props.rocket()
            r.name = "padRocket"
            r.simdScale = SIMD3(repeating: 0.9)
            Toy.add(r, to: n, 0, 0.28, 0)
        }
        return n
    }

    private func progressBar() -> SCNNode {
        let holder = SCNNode()
        holder.constraints = [SCNBillboardConstraint()]
        let bg = Toy.box(1.0, 0.16, 0.04, Toy.rgb(0.15, 0.13, 0.25), chamfer: 0.06)
        bg.geometry?.materials = [Toy.mat(Toy.rgb(0.15, 0.13, 0.25), rough: 0.6, alpha: 0.85)]
        bg.castsShadow = false
        holder.addChildNode(bg)
        let fill = Toy.box(0.92, 0.1, 0.05, Toy.rgb(1, 0.8, 0.2), chamfer: 0.04)
        fill.geometry?.materials = [Toy.glow(Toy.rgb(1, 0.8, 0.2), intensity: 1)]
        fill.name = "fill"
        fill.pivot = SCNMatrix4MakeTranslation(-0.46, 0, 0)
        fill.simdPosition = SIMD3(-0.46, 0, 0.01)
        fill.castsShadow = false
        holder.addChildNode(fill)
        return holder
    }

    // MARK: SceneController

    func attach(_ view: SCNView) {
        self.view = view
        let tap = UITapGestureRecognizer(target: self, action: #selector(onTap(_:)))
        view.addGestureRecognizer(tap)
    }

    @objc private func onTap(_ g: UITapGestureRecognizer) {
        guard let v = view else { return }
        let hits = v.hitTest(g.location(in: v), options: [SCNHitTestOption.searchMode: SCNHitTestSearchMode.all.rawValue])
        for h in hits {
            var n: SCNNode? = h.node
            while let cur = n {
                if cur.name == "meteor" { catchMeteor(); return }
                if let name = cur.name, name.hasPrefix("station-"), let i = Int(name.dropFirst(8)) {
                    game.turbo(i)
                    bounce(i)
                    Sound.play("click", gap: 0.05, volume: 0.6)
                    return
                }
                n = cur.parent
            }
        }
    }

    func step(_ dt: Double) {
        time += dt
        // Kamera schwebt leicht
        let a = Float(sin(time * 0.18)) * 0.18
        let dist: Float = 12.5
        cameraNode.simdPosition = SIMD3(sin(a) * dist, 7.2 + Float(sin(time * 0.3)) * 0.2, cos(a) * dist)
        cameraNode.simdLook(at: SIMD3(0, 0.9, 0))

        if planetIndex != game.s.planet { applyPlanet() }

        if levels != game.s.levels {
            levels = game.s.levels
            for i in 0..<min(5, levels.count) {
                let s = 0.85 + min(0.45, Float(log10(Double(max(1, levels[i])))) * 0.2)
                stations[i].childNode(withName: "body", recursively: false)?.simdScale = SIMD3(repeating: s)
            }
        }

        for i in 0..<5 {
            let p = game.progress[i]
            if let fill = bars[i].childNode(withName: "fill", recursively: false) {
                fill.simdScale = SIMD3(Float(max(0.02, min(1, p))), 1, 1)
                let c: UIColor = game.waiting[i] ? Toy.rgb(0.6, 0.6, 0.68) : game.bottleneck == i ? Toy.rgb(1, 0.4, 0.55) : Toy.rgb(1, 0.8, 0.2)
                fill.geometry?.firstMaterial?.diffuse.contents = c
                fill.geometry?.firstMaterial?.emission.contents = c
            }
            if lastProgress[i] > 0.75 && p < 0.25 { finished(i) }
            lastProgress[i] = p
        }

        if let last = game.launchesShown.last, last.id != shownLaunch {
            shownLaunch = last.id
            launch(last)
        }

        updateMeteor()
    }

    // MARK: Effekte

    private func applyPlanet() {
        planetIndex = game.s.planet
        let p = game.planet
        let sky = Toy.rgb(CGFloat(p.sky.0), CGFloat(p.sky.1), CGFloat(p.sky.2))
        let col = Toy.rgb(CGFloat(p.color.0), CGFloat(p.color.1), CGFloat(p.color.2))
        let img = Toy.gradientImage(sky.darker(0.45), sky.lighter(0.45))
        scene.background.contents = img
        scene.lightingEnvironment.contents = img
        planetNode.geometry?.materials = [Toy.mat(col, rough: 0.9, emission: col.withAlphaComponent(0.25))]
        planetRing.isHidden = !p.ring
    }

    private func bounce(_ i: Int) {
        guard let body = stations[i].childNode(withName: "body", recursively: false) else { return }
        let base = body.simdScale
        body.removeAction(forKey: "bounce")
        let up = SCNAction.customAction(duration: 0.28) { n, t in
            let k = Float(t / 0.28)
            let s = 1 + sin(k * .pi) * 0.12
            n.simdScale = SIMD3(base.x * (2 - s), base.y * s, base.z * (2 - s))
        }
        body.runAction(.sequence([up, .run { n in n.simdScale = base }]), forKey: "bounce")
    }

    private func finished(_ i: Int) {
        bounce(i)
        let p = stations[i].simdPosition + SIMD3(0, 1.2, 0)
        Toy.spawnBurst(in: scene, at: p, Toy.burst(color: i < 4 ? productColors[i] : Toy.rgb(1, 0.8, 0.3), count: 14, speed: 2, size: 0.12, gravity: -4))
    }

    private func launch(_ e: LaunchEvent) {
        let pad = stations[4].simdPosition
        let r = Props.rocket()
        r.simdScale = SIMD3(repeating: 0.9)
        r.simdPosition = pad + SIMD3(0, 0.28, 0)
        let fire = SCNNode()
        let ps = Toy.trail(color: Toy.rgb(1, 0.6, 0.2), size: 0.45)
        ps.particleVelocity = 3
        fire.addParticleSystem(ps)
        fire.simdPosition = SIMD3(0, 0, 0)
        r.addChildNode(fire)
        scene.rootNode.addChildNode(r)
        let lift = SCNAction.moveBy(x: -1.5, y: 22, z: -6, duration: 2.0)
        lift.timingMode = .easeIn
        r.runAction(.sequence([.group([lift, .rotateBy(x: -0.2, y: 0, z: 0.25, duration: 2.0)]), .removeFromParentNode()]))
        Toy.spawnBurst(in: scene, at: pad + SIMD3(0, 0.3, 0), Toy.burst(color: UIColor(white: 0.95, alpha: 1), count: 40, speed: 3, size: 0.4, gravity: 0.5))
        let label = "+\(Num.short(e.value))" + (e.rockets > 1 ? " ×\(e.rockets)" : "")
        FloatText.spawn(label, in: scene, at: pad + SIMD3(0, 2.4, 0), color: Toy.rgb(1, 0.82, 0.25), big: true)
        if let idle = stations[4].childNode(withName: "padRocket", recursively: true) {
            idle.opacity = 0
            idle.runAction(.sequence([.wait(duration: 1.2), .fadeIn(duration: 0.4)]))
        }
        Sound.play("whoosh", gap: 0.4, volume: 0.45)
    }

    private func updateMeteor() {
        if let m = game.meteor, meteorID != m.id {
            meteorNode?.removeFromParentNode()
            meteorID = m.id
            meteorStart = time
            let n = SCNNode()
            n.name = "meteor"
            let rock = Toy.sphere(0.55, Toy.rgb(0.55, 0.42, 0.38), segments: 8)
            rock.geometry?.materials = [Toy.mat(Toy.rgb(0.55, 0.42, 0.38), rough: 0.9, emission: Toy.rgb(0.35, 0.12, 0.02))]
            n.addChildNode(rock)
            let hit = Toy.sphere(1.6, .clear, segments: 8)
            hit.geometry?.materials = [Toy.mat(.white, alpha: 0.001)]
            hit.castsShadow = false
            n.addChildNode(hit)
            let trail = Toy.trail(color: Toy.rgb(1, 0.55, 0.2), size: 0.7)
            trail.emittingDirection = SCNVector3(-1, 0.2, 0)
            trail.particleVelocity = 2
            n.addParticleSystem(trail)
            n.simdPosition = meteorPath(0, y: Float(m.y))
            rock.runAction(.repeatForever(.rotateBy(x: 2, y: 3, z: 1, duration: 2)))
            scene.rootNode.addChildNode(n)
            meteorNode = n
        }
        guard let n = meteorNode, let id = meteorID else { return }
        if game.meteor?.id != id {
            n.removeFromParentNode()
            meteorNode = nil
            meteorID = nil
            return
        }
        let k = Float((time - meteorStart) / 7)
        n.simdPosition = meteorPath(k, y: Float(game.meteor?.y ?? 0.4))
        if k >= 1 {
            game.missMeteor(id)
            n.removeFromParentNode()
            meteorNode = nil
            meteorID = nil
        }
    }

    private func meteorPath(_ k: Float, y: Float) -> SIMD3<Float> {
        SIMD3(-9 + 18 * k, 8.5 - y * 4 - k * 1.5, -3)
    }

    private func catchMeteor() {
        guard let n = meteorNode else { return }
        Toy.spawnBurst(in: scene, at: n.simdPosition, Toy.burst(color: Toy.rgb(1, 0.7, 0.25), count: 120, speed: 7, size: 0.2, gravity: -6, confetti: true))
        n.removeFromParentNode()
        meteorNode = nil
        meteorID = nil
        game.catchMeteor()
        Sound.play("pop", gap: 0.1)
    }
}
