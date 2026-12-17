import SceneKit
import UIKit
import simd

/// Zeitschleife in 3D: ein Spielzeug-Tresor von oben, deine Klone als bunte Glas-Figuren.
/// Raster (c, r) liegt so: c läuft nach vorne (-z), r nach rechts (+x). Kachel (c, r) = [c, c+1) × [r, r+1).
@MainActor
final class LoopArena: NSObject, SceneController, UIGestureRecognizerDelegate {
    let scene = SCNScene()
    let cameraNode = SCNNode()
    let level: LoopLevel
    let game: LoopGame
    var onWin: ((LoopResult) -> Void)?

    private let rate: Double = 30
    private let speed: Float = 4.4
    private let radius: Float = 0.3

    private weak var view: SCNView?
    private var clones: [[SIMD2<Float>]] = []
    private var cloneNodes: [SCNNode] = []
    private var recording: [SIMD2<Float>] = []
    private var player = SCNNode()
    private var pos = SIMD2<Float>(0, 0)
    private var loopT: Double = 0
    private var time: Double = 0
    private var input = SIMD2<Float>(0, 0)
    private var stickOrigin: CGPoint?
    private let stickRing = UIView()
    private let stickKnob = UIView()
    private var guardNodes: [SCNNode] = []
    private var plateNodes: [Int: [SCNNode]] = [:]
    private var doorNodes: [Int: [SCNNode]] = [:]
    private var laserNodes: [Int: [SCNNode]] = [:]
    private var pressed: Set<Int> = []
    private var gem = SCNNode()
    private var treasure = SIMD2<Float>(0, 0)
    private var camFocus = SIMD3<Float>(0, 0, 0)
    private var pendingReset: (at: Double, text: String)?
    private var lastHUD: Double = -1

    private let hues: [CGFloat] = [0.55, 0.88, 0.12, 0.33, 0.72, 0.02, 0.45, 0.62]

    init(level: LoopLevel, game: LoopGame) {
        self.level = level
        self.game = game
        super.init()
        build()
        game.duration = level.duration
        game.maxLoops = level.maxClones + 1
        game.par = level.par
        resetLoop(addClone: false, message: level.number == 1
                  ? "Zieh irgendwo mit dem Finger, um zu laufen. Steh auf der gelben Platte – die Tür geht auf."
                  : "Bewegen startet die Zeit.")
        camFocus = world(pos)
    }

    // MARK: Koordinaten

    private func world(_ p: SIMD2<Float>, y: Float = 0) -> SIMD3<Float> {
        SIMD3(p.y - Float(LoopLevel.rows) / 2, y, -p.x)
    }

    private func center(_ c: Int, _ r: Int) -> SIMD2<Float> { SIMD2(Float(c) + 0.5, Float(r) + 0.5) }

    private func cell(_ p: SIMD2<Float>) -> (c: Int, r: Int) { (Int(floor(p.x)), Int(floor(p.y))) }

    // MARK: Aufbau

    private func build() {
        _ = Toy.stage(scene, skyTop: Toy.rgb(0.32, 0.28, 0.72), skyBottom: Toy.rgb(0.78, 0.74, 1.0), fog: 26...60,
                      sunAngle: SIMD3(-1.05, 0.5, 0), shadowDistance: 30)
        let cam = SCNCamera()
        cam.fieldOfView = 60
        cam.projectionDirection = .horizontal
        cam.zNear = 0.1
        cam.zFar = 120
        cameraNode.camera = cam
        scene.rootNode.addChildNode(cameraNode)

        let cols = Float(LoopLevel.cols), rows = Float(LoopLevel.rows)
        // Sockel und Umgebung
        let base = Toy.box(80, 1, 80, Toy.rgb(0.55, 0.5, 0.88), chamfer: 0)
        base.simdPosition = SIMD3(0, -0.8, -cols / 2)
        scene.rootNode.addChildNode(base)
        let slab = Toy.box(CGFloat(rows) + 0.6, 0.5, CGFloat(cols) + 0.6, Toy.rgb(0.45, 0.4, 0.8), chamfer: 0.12)
        slab.simdPosition = SIMD3(0, -0.25, -cols / 2)
        scene.rootNode.addChildNode(slab)
        let floorBox = SCNBox(width: CGFloat(rows), height: 0.1, length: CGFloat(cols), chamferRadius: 0)
        let fm = Toy.mat(.white, rough: 0.85)
        fm.diffuse.contents = checker()
        floorBox.materials = [fm]
        let floor = SCNNode(geometry: floorBox)
        floor.simdPosition = SIMD3(0, -0.05, -cols / 2)
        scene.rootNode.addChildNode(floor)

        // Deko rund um den Tresor
        var rng = SeededRNG(seed: UInt64(level.number) &* 97 &+ 5)
        for i in 0..<14 {
            let side: Float = i % 2 == 0 ? -1 : 1
            let n: SCNNode = rng.next() % 2 == 0 ? Props.crystal(i % 3 == 0 ? Toy.rgb(0.5, 0.95, 1) : Toy.rgb(1, 0.6, 0.9))
                                                : Props.rock(Toy.rgb(0.62, 0.58, 0.9), size: 0.6)
            n.simdPosition = SIMD3(side * (rows / 2 + 1.6 + Float(rng.next() % 300) / 100), -0.3, -Float(i) * 1.5 - 0.5)
            n.simdScale = SIMD3(repeating: 0.8 + Float(rng.next() % 60) / 100)
            scene.rootNode.addChildNode(n)
        }

        let wallTop = Toy.rgb(0.78, 0.7, 1.0), wallSide = Toy.rgb(0.55, 0.44, 0.92)
        let wallGeo = SCNBox(width: 1, height: 0.9, length: 1, chamferRadius: 0.06)
        wallGeo.chamferSegmentCount = 2
        let side = Toy.mat(wallSide, rough: 0.7)
        wallGeo.materials = [side, side, side, side, Toy.mat(wallTop, rough: 0.6), side]

        for r in 0..<LoopLevel.rows {
            for c in 0..<LoopLevel.cols {
                let p = world(center(c, r))
                switch level.tile(c, r) {
                case .wall:
                    let w = SCNNode(geometry: wallGeo)
                    w.simdPosition = p + SIMD3(0, 0.45, 0)
                    scene.rootNode.addChildNode(w)
                case .door(let id):
                    let d = Toy.box(0.94, 0.85, 0.34, Toy.rgb(1, 0.4, 0.45), chamfer: 0.08)
                    d.simdPosition = p + SIMD3(0, 0.425, 0)
                    let stripe = Toy.box(0.96, 0.12, 0.36, Toy.rgb(1, 0.85, 0.3), chamfer: 0.04)
                    stripe.simdPosition = SIMD3(0, 0.2, 0)
                    d.addChildNode(stripe)
                    scene.rootNode.addChildNode(d)
                    doorNodes[id, default: []].append(d)
                    // Rahmen links und rechts
                    for sx: Float in [-0.5, 0.5] {
                        let post = Toy.box(0.1, 0.95, 0.42, wallSide, chamfer: 0.03)
                        post.simdPosition = p + SIMD3(sx, 0.475, 0)
                        scene.rootNode.addChildNode(post)
                    }
                case .plate(let id):
                    let color = id >= 10 ? Toy.rgb(1, 0.4, 0.45) : Toy.rgb(1, 0.82, 0.25)
                    let pl = Toy.cyl(0.36, 0.08, color)
                    pl.geometry?.materials = [Toy.mat(color, rough: 0.35)]
                    pl.simdPosition = p + SIMD3(0, 0.04, 0)
                    let ring = Toy.torus(0.38, 0.04, color.lighter(0.3))
                    ring.simdPosition = SIMD3(0, 0.03, 0)
                    pl.addChildNode(ring)
                    scene.rootNode.addChildNode(pl)
                    plateNodes[id, default: []].append(pl)
                case .laser(let id):
                    let holder = SCNNode()
                    holder.simdPosition = p
                    for h: Float in [0.3, 0.65] {
                        let beam = Toy.box(1.0, 0.05, 0.05, .red, chamfer: 0.02)
                        beam.geometry?.materials = [Toy.glow(Toy.rgb(1, 0.2, 0.3), intensity: 1.6)]
                        beam.simdPosition = SIMD3(0, h, 0)
                        beam.castsShadow = false
                        holder.addChildNode(beam)
                    }
                    holder.runAction(.repeatForever(.sequence([.fadeOpacity(to: 0.6, duration: 0.1), .fadeOpacity(to: 1, duration: 0.1)])))
                    scene.rootNode.addChildNode(holder)
                    laserNodes[id, default: []].append(holder)
                case .treasure:
                    treasure = center(c, r)
                    let ped = Toy.cyl(0.38, 0.35, Toy.rgb(0.95, 0.92, 1))
                    ped.simdPosition = p + SIMD3(0, 0.175, 0)
                    scene.rootNode.addChildNode(ped)
                    gem = Props.gem(Toy.rgb(0.3, 0.95, 1))
                    gem.simdPosition = p + SIMD3(0, 0.95, 0)
                    gem.runAction(.repeatForever(.group([
                        .rotateBy(x: 0, y: .pi * 2, z: 0, duration: 3),
                        .sequence([.moveBy(x: 0, y: 0.15, z: 0, duration: 0.8), .moveBy(x: 0, y: -0.15, z: 0, duration: 0.8)]),
                    ])))
                    scene.rootNode.addChildNode(gem)
                    let light = SCNNode()
                    light.light = SCNLight()
                    light.light?.type = .omni
                    light.light?.color = Toy.rgb(0.4, 0.95, 1)
                    light.light?.intensity = 600
                    light.light?.attenuationEndDistance = 3.5
                    light.simdPosition = p + SIMD3(0, 1.2, 0)
                    scene.rootNode.addChildNode(light)
                default:
                    break
                }
            }
        }

        let startPad = Toy.cyl(0.42, 0.04, Toy.rgb(0.4, 0.95, 0.9))
        startPad.geometry?.materials = [Toy.mat(Toy.rgb(0.4, 0.95, 0.9), rough: 0.4, emission: Toy.rgb(0.1, 0.35, 0.35))]
        startPad.simdPosition = world(center(level.start.c, level.start.r), y: 0.02)
        scene.rootNode.addChildNode(startPad)

        for _ in level.guards {
            let g = Props.robot()
            let cone = Toy.cyl(0.62, 0.02, .red)
            cone.geometry?.materials = [Toy.mat(Toy.rgb(1, 0.25, 0.3), rough: 1, emission: Toy.rgb(0.5, 0.05, 0.1), alpha: 0.35)]
            cone.simdPosition = SIMD3(0, 0.02, 0)
            cone.castsShadow = false
            g.addChildNode(cone)
            scene.rootNode.addChildNode(g)
            guardNodes.append(g)
        }

        player = Props.bean(Toy.rgb(0.98, 0.98, 1.0))
        let ring = Toy.torus(0.42, 0.035, Toy.rgb(0.4, 0.95, 0.9))
        ring.geometry?.materials = [Toy.glow(Toy.rgb(0.4, 0.95, 0.9), intensity: 1)]
        ring.simdPosition = SIMD3(0, 0.03, 0)
        ring.castsShadow = false
        player.addChildNode(ring)
        scene.rootNode.addChildNode(player)
    }

    private func checker() -> UIImage {
        let px: CGFloat = 32
        let w = CGFloat(LoopLevel.rows) * px, h = CGFloat(LoopLevel.cols) * px
        return UIGraphicsImageRenderer(size: CGSize(width: w, height: h)).image { ctx in
            for r in 0..<LoopLevel.rows {
                for c in 0..<LoopLevel.cols {
                    let even = (r + c) % 2 == 0
                    (even ? Toy.rgb(0.96, 0.94, 1.0) : Toy.rgb(0.88, 0.86, 0.98)).setFill()
                    // Textur-Oberkante = hinten (große c)
                    ctx.fill(CGRect(x: CGFloat(r) * px, y: CGFloat(LoopLevel.cols - 1 - c) * px, width: px, height: px))
                }
            }
        }
    }

    // MARK: SceneController

    func attach(_ view: SCNView) {
        self.view = view
        let pan = UIPanGestureRecognizer(target: self, action: #selector(onStick(_:)))
        pan.maximumNumberOfTouches = 1
        view.addGestureRecognizer(pan)
        let press = UILongPressGestureRecognizer(target: self, action: #selector(onPress(_:)))
        press.minimumPressDuration = 0
        press.delegate = self
        view.addGestureRecognizer(press)
        for v in [stickRing, stickKnob] {
            v.isUserInteractionEnabled = false
            v.isHidden = true
            view.addSubview(v)
        }
        stickRing.frame = CGRect(x: 0, y: 0, width: 110, height: 110)
        stickRing.layer.cornerRadius = 55
        stickRing.layer.borderWidth = 3
        stickRing.layer.borderColor = UIColor(white: 1, alpha: 0.55).cgColor
        stickRing.backgroundColor = UIColor(white: 1, alpha: 0.12)
        stickKnob.frame = CGRect(x: 0, y: 0, width: 46, height: 46)
        stickKnob.layer.cornerRadius = 23
        stickKnob.backgroundColor = UIColor(white: 1, alpha: 0.75)
    }

    func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

    @objc private func onPress(_ g: UILongPressGestureRecognizer) {
        guard let v = view else { return }
        switch g.state {
        case .began:
            guard game.phase == .waiting || game.phase == .running else { return }
            let p = g.location(in: v)
            stickOrigin = p
            stickRing.center = p
            stickKnob.center = p
            stickRing.isHidden = false
            stickKnob.isHidden = false
        case .ended, .cancelled, .failed:
            release()
        default:
            break
        }
    }

    @objc private func onStick(_ g: UIPanGestureRecognizer) {
        guard let v = view else { return }
        switch g.state {
        case .began, .changed:
            guard let o = stickOrigin else { return }
            let p = g.location(in: v)
            var d = CGVector(dx: p.x - o.x, dy: p.y - o.y)
            let len = hypot(d.dx, d.dy)
            let maxLen: CGFloat = 50
            if len > maxLen { d = CGVector(dx: d.dx / len * maxLen, dy: d.dy / len * maxLen) }
            stickKnob.center = CGPoint(x: o.x + d.dx, y: o.y + d.dy)
            // Bildschirm hoch = vorwärts (+c), rechts = +r
            input = len < 6 ? .zero : SIMD2(Float(-d.dy / maxLen), Float(d.dx / maxLen))
            if game.phase == .waiting && input != .zero {
                game.phase = .running
                game.message = nil
            }
        default:
            release()
        }
    }

    private func release() {
        stickOrigin = nil
        input = .zero
        stickRing.isHidden = true
        stickKnob.isHidden = true
    }

    // MARK: Schleife

    private func resetLoop(addClone: Bool, message: String?) {
        if addClone {
            clones.append(recording)
            let hue = hues[(clones.count - 1) % hues.count]
            let n = Props.bean(UIColor(hue: hue, saturation: 0.6, brightness: 1, alpha: 1), alpha: 0.6)
            scene.rootNode.addChildNode(n)
            cloneNodes.append(n)
        }
        recording = []
        loopT = 0
        pos = center(level.start.c, level.start.r)
        player.simdPosition = world(pos)
        player.simdEulerAngles = SIMD3(0, .pi, 0)
        for (i, rec) in clones.enumerated() {
            cloneNodes[i].simdPosition = world(rec.first ?? pos)
            cloneNodes[i].simdEulerAngles = SIMD3(0, .pi, 0)
        }
        input = .zero
        game.phase = .waiting
        game.loop = clones.count + 1
        game.timeLeft = level.duration
        game.message = message
        updateMechanisms(force: true)
        positionGuards()
    }

    func undoClone() {
        guard game.phase != .won, !clones.isEmpty else { return }
        clones.removeLast()
        cloneNodes.removeLast().removeFromParentNode()
        resetLoop(addClone: false, message: "Letzter Klon gelöscht.")
    }

    func restartAll() {
        guard game.phase != .won else { return }
        clones.removeAll()
        cloneNodes.forEach { $0.removeFromParentNode() }
        cloneNodes.removeAll()
        resetLoop(addClone: false, message: "Alles auf Anfang.")
    }

    // MARK: Takt

    func step(_ dt: Double) {
        time += dt
        if let r = pendingReset, time >= r.at {
            pendingReset = nil
            resetLoop(addClone: false, message: r.text)
        }
        if game.phase == .running { runLogic(dt) }
        // Kamera folgt sanft
        let target = world(pos)
        camFocus += (target - camFocus) * damp(4, dt)
        cameraNode.simdPosition = camFocus + SIMD3(0, 10.5, 6.2)
        cameraNode.simdLook(at: camFocus + SIMD3(0, 0, -1.6))
    }

    private func runLogic(_ dt: Double) {
        loopT += dt
        for (i, rec) in clones.enumerated() {
            let p = sample(rec, loopT)
            let prev = sample(rec, max(0, loopT - 0.08))
            place(cloneNodes[i], at: p, from: prev)
        }
        positionGuards()
        updateMechanisms(force: false)
        let before = pos
        movePlayer(Float(dt))
        place(player, at: pos, from: before)
        while Double(recording.count) / rate <= loopT { recording.append(pos) }

        if loopT - lastHUD > 0.05 || loopT < lastHUD {
            lastHUD = loopT
            game.timeLeft = max(0, level.duration - loopT)
        }

        if simd_length(pos - treasure) < 0.5 { win(); return }
        let (c, r) = cell(pos)
        if case .laser(let id) = level.tile(c, r), !pressed.contains(id), abs(pos.x - center(c, r).x) < 0.3 {
            caught("Vom Laser erwischt!")
            return
        }
        for (i, g) in guardNodes.enumerated() where i < level.guards.count {
            let gp = g.simdPosition
            if simd_length(SIMD2(gp.x, gp.z) - SIMD2(world(pos).x, world(pos).z)) < 0.62 {
                caught("Die Wache hat dich gesehen!")
                return
            }
        }
        if loopT >= level.duration { timeUp() }
    }

    private func place(_ n: SCNNode, at p: SIMD2<Float>, from prev: SIMD2<Float>) {
        let moving = simd_length(p - prev) > 0.002
        let bob: Float = moving ? abs(sin(Float(time) * 16)) * 0.07 : 0
        n.simdPosition = world(p, y: bob)
        if moving {
            let w = world(p) - world(prev)
            let target = atan2(w.x, w.z)
            var cur = n.simdEulerAngles.y
            var diff = target - cur
            while diff > .pi { diff -= 2 * .pi }
            while diff < -.pi { diff += 2 * .pi }
            cur += diff * 0.35
            n.simdEulerAngles = SIMD3(0, cur, 0)
        }
    }

    private func sample(_ rec: [SIMD2<Float>], _ t: Double) -> SIMD2<Float> {
        guard !rec.isEmpty else { return center(level.start.c, level.start.r) }
        let f = t * rate
        let i = min(rec.count - 1, Int(f))
        let j = min(rec.count - 1, i + 1)
        let a = Float(f - Double(Int(f)))
        return rec[i] + (rec[j] - rec[i]) * a
    }

    private func positionGuards() {
        for (i, g) in level.guards.enumerated() where i < guardNodes.count {
            let cycle = (loopT + g.offset).truncatingRemainder(dividingBy: g.period * 2)
            let f = cycle < g.period ? cycle / g.period : 2 - cycle / g.period
            let eased = Float((1 - cos(f * .pi)) / 2)
            let a = center(g.col, g.rowA), b = center(g.col, g.rowB)
            let p = a + (b - a) * eased
            let goingB = cycle < g.period
            guardNodes[i].simdPosition = world(p)
            guardNodes[i].simdEulerAngles = SIMD3(0, goingB ? .pi / 2 : -.pi / 2, 0)
        }
    }

    private func updateMechanisms(force: Bool) {
        var now = Set<Int>()
        for p in [pos] + cloneNodes.map({ SIMD2(-$0.simdPosition.z, $0.simdPosition.x + Float(LoopLevel.rows) / 2) }) {
            let (c, r) = cell(p)
            if case .plate(let id) = level.tile(c, r) { now.insert(id) }
        }
        guard force || now != pressed else { return }
        let newly = now.subtracting(pressed)
        pressed = now
        if !newly.isEmpty && !force {
            Haptic.tick()
            Sound.play("pop", gap: 0.08)
        }
        for (id, plates) in plateNodes {
            let on = pressed.contains(id)
            for pl in plates {
                pl.removeAllActions()
                pl.runAction(.move(to: SCNVector3(pl.position.x, on ? 0.0 : 0.04, pl.position.z), duration: 0.1))
                pl.geometry?.firstMaterial?.emission.contents = on ? (id >= 10 ? Toy.rgb(0.6, 0.1, 0.15) : Toy.rgb(0.6, 0.45, 0.05)) : UIColor.black
            }
        }
        for (id, doors) in doorNodes {
            let open = pressed.contains(id)
            for d in doors {
                d.removeAllActions()
                let mv = SCNAction.move(to: SCNVector3(d.position.x, open ? -0.45 : 0.425, d.position.z), duration: force ? 0 : 0.18)
                mv.timingMode = .easeInEaseOut
                d.runAction(mv)
                d.geometry?.firstMaterial?.diffuse.contents = open ? Toy.rgb(0.4, 0.9, 0.55) : Toy.rgb(1, 0.4, 0.45)
            }
        }
        for (id, beams) in laserNodes {
            for b in beams { b.isHidden = pressed.contains(id) }
        }
    }

    private func blocks(_ c: Int, _ r: Int) -> Bool {
        switch level.tile(c, r) {
        case .wall: return true
        case .door(let id): return !pressed.contains(id)
        default: return false
        }
    }

    private func overlapsBlocking(_ p: SIMD2<Float>, ignoring: Set<Int>) -> Bool {
        let (c0, r0) = cell(p)
        for dc in -1...1 {
            for dr in -1...1 {
                let c = c0 + dc, r = r0 + dr
                guard blocks(c, r), !ignoring.contains(r * 100 + c) else { continue }
                let nx = max(Float(c), min(p.x, Float(c + 1)))
                let ny = max(Float(r), min(p.y, Float(r + 1)))
                if simd_length(p - SIMD2(nx, ny)) < radius { return true }
            }
        }
        return false
    }

    private func movePlayer(_ dt: Float) {
        guard input != .zero else { return }
        // Kacheln, in denen man gerade steckt (z. B. Tür ging zu), blockieren nicht – sonst steckt man fest
        var stuck = Set<Int>()
        let (c0, r0) = cell(pos)
        for dc in -1...1 { for dr in -1...1 where blocks(c0 + dc, r0 + dr) {
            let ctr = center(c0 + dc, r0 + dr)
            if abs(pos.x - ctr.x) < 0.5 + radius * 0.9 && abs(pos.y - ctr.y) < 0.5 + radius * 0.9 { stuck.insert((r0 + dr) * 100 + c0 + dc) }
        } }
        let v = speed * dt
        var next = pos
        next.x += input.x * v
        if overlapsBlocking(next, ignoring: stuck) {
            next.x = pos.x
            // Ecken-Hilfe: Ist die Kachel in Laufrichtung frei, sanft auf ihre Mitte rutschen (Türen!)
            let dirC = input.x > 0 ? 1 : -1
            if abs(input.x) > 0.3, !blocks(c0 + dirC, r0) {
                next.y += max(-v, min(v, center(c0, r0).y - next.y))
                if overlapsBlocking(next, ignoring: stuck) { next.y = pos.y }
            }
        }
        let afterX = next
        next.y += input.y * v
        if overlapsBlocking(next, ignoring: stuck) {
            next.y = afterX.y
            let dirR = input.y > 0 ? 1 : -1
            if abs(input.y) > 0.3, !blocks(c0, r0 + dirR) {
                next.x += max(-v, min(v, center(c0, r0).x - next.x))
                if overlapsBlocking(next, ignoring: stuck) { next.x = afterX.x }
            }
        }
        pos = next
    }

    private func pulse(_ f: LoopFlash) {
        game.flash = f
        game.flashID += 1
    }

    private func timeUp() {
        Sound.play("whoosh", gap: 0.3)
        Haptic.boom()
        pulse(.rewind)
        Toy.spawnBurst(in: scene, at: world(pos, y: 0.6), Toy.burst(color: Toy.rgb(0.4, 0.95, 1), count: 60, speed: 3, size: 0.12, gravity: 2))
        if clones.count < level.maxClones {
            resetLoop(addClone: true, message: "Zeit zurück! Klon \(clones.count + 1) wiederholt deinen Weg.")
        } else {
            resetLoop(addClone: false, message: "Maximal \(level.maxClones) Klone – lösch einen oder fang neu an.")
        }
    }

    private func caught(_ text: String) {
        game.phase = .caught
        input = .zero
        Haptic.fail()
        Sound.play("boom", gap: 0.3, volume: 0.7)
        pulse(.caught)
        Toy.spawnBurst(in: scene, at: world(pos, y: 0.6), Toy.burst(color: Toy.rgb(1, 0.3, 0.35), count: 70, speed: 4, size: 0.14))
        pendingReset = (time + 0.75, "\(text) Versuch's nochmal – deine Klone bleiben.")
    }

    private func win() {
        game.phase = .won
        input = .zero
        release()
        let loops = clones.count + 1
        let stars = loops <= level.par ? 3 : loops <= level.par + 1 ? 2 : 1
        Toy.spawnBurst(in: scene, at: gem.simdPosition, Toy.burst(color: Toy.rgb(0.4, 0.95, 1), count: 160, speed: 7, size: 0.16, gravity: -5, confetti: true))
        gem.runAction(.group([.moveBy(x: 0, y: 2.5, z: 0, duration: 0.8), .scale(to: 1.8, duration: 0.8), .fadeOut(duration: 0.8)]))
        Sound.play("win", gap: 0.5)
        Haptic.success()
        let r = LoopResult(level: level.number, loops: loops, par: level.par, stars: stars)
        game.result = r
        onWin?(r)
    }
}
