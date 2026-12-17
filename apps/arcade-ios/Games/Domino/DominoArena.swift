import SceneKit
import UIKit
import simd

private enum Cat {
    static let ground = 2
    static let wall = 4
    static let piece = 8
    static let target = 16
    static let base = 32
}

/// Domino-Gott in 3D: Strecke im Spielzeug-Look, Steine per Finger zeichnen, echte Physik.
@MainActor
final class DominoArena: NSObject, SceneController, UIGestureRecognizerDelegate {
    let scene = SCNScene()
    let cameraNode = SCNNode()
    let level: DominoLevel
    let game: DominoGame
    let skin: DominoSkin
    var onFinish: ((DominoResult) -> Void)?

    private final class Piece {
        let node: SCNNode
        let kind: DominoKind
        let dir: SIMD3<Float>
        let start: SIMD3<Float>
        let stroke: Int
        var counted = false
        var fired = false
        init(node: SCNNode, kind: DominoKind, dir: SIMD3<Float>, start: SIMD3<Float>, stroke: Int) {
            self.node = node; self.kind = kind; self.dir = dir; self.start = start; self.stroke = stroke
        }
    }

    private final class Target {
        let node: SCNNode
        let value: Int
        let gold: Bool
        let start: SIMD3<Float>
        let radius: Float
        let height: Float
        var counted = false
        init(node: SCNNode, value: Int, gold: Bool, start: SIMD3<Float>, radius: Float, height: Float) {
            self.node = node; self.value = value; self.gold = gold; self.start = start; self.radius = radius; self.height = height
        }
    }

    private weak var view: SCNView?
    private var phase: DominoPhase = .build
    private var pieces: [Piece] = []
    private var targets: [Target] = []
    private var stroke = 0
    private var drawLast: SIMD2<Float>?
    private var drawAnchor: SIMD2<Float>?
    private var touchY: CGFloat?
    private var pieceIndex = 0

    private var camFocus: SIMD3<Float>
    private var camTarget: SIMD3<Float>
    private var camDist: Float = 24
    private var camDistTarget: Float = 15
    private var shake: Float = 0
    private var time: Double = 0
    private var runStart: Double = 0
    private var lastEvent: Double = 0
    private var lastHit: Double = -10
    private var slowUntil: Double = 0
    private var rockets: [(Piece, Double)] = []
    private var focusPoint = SIMD3<Float>(0, 0, 0)
    private var finished = false

    init(level: DominoLevel, game: DominoGame, skin: DominoSkin) {
        self.level = level
        self.game = game
        self.skin = skin
        let end = SIMD3<Float>(0, level.platforms.last?.y ?? 0, level.endZ + 4)
        camFocus = end
        camTarget = SIMD3(0, 0, -1)
        super.init()
        build()
        game.left = level.budget
        game.budget = level.budget
        game.total = targets.count
        game.hint = level.number == 1
            ? "Zieh mit einem Finger eine Linie – dort entstehen Dominosteine. Zwei Finger bewegen die Kamera."
            : nil
    }

    // MARK: Aufbau

    private func build() {
        let w = level.world
        _ = Toy.stage(scene, skyTop: w.skyTop, skyBottom: w.skyBottom, fog: 34...80, sunAngle: SIMD3(-1.0, 0.55, 0), shadowDistance: 40)
        scene.physicsWorld.gravity = SCNVector3(0, w.gravity * 1.45, 0)

        let cam = SCNCamera()
        cam.fieldOfView = 54
        cam.projectionDirection = .horizontal
        cam.zNear = 0.1
        cam.zFar = 220
        cameraNode.camera = cam
        scene.rootNode.addChildNode(cameraNode)

        let baseY = level.baseY
        let len = CGFloat(level.length + 70)
        let baseBox = SCNBox(width: 90, height: 2, length: len, chamferRadius: 0)
        baseBox.materials = [Toy.mat(w.base, rough: 0.95)]
        let base = SCNNode(geometry: baseBox)
        base.simdPosition = SIMD3(0, baseY - 1, Float(-len / 2) + 30)
        base.physicsBody = SCNPhysicsBody(type: .static, shape: nil)
        base.physicsBody?.friction = 0.9
        base.categoryBitMask = Cat.base
        scene.rootNode.addChildNode(base)

        for (i, p) in level.platforms.enumerated() {
            let h = p.y - baseY
            let box = SCNBox(width: CGFloat(DominoLevel.halfWidth * 2), height: CGFloat(h), length: CGFloat(p.z0 - p.z1), chamferRadius: 0.08)
            box.chamferSegmentCount = 2
            let top = Toy.mat(i % 2 == 0 ? w.ground : w.ground.lighter(0.12), rough: 0.9)
            let side = Toy.mat(w.side, rough: 0.9)
            box.materials = [side, side, side, side, top, side]
            let n = SCNNode(geometry: box)
            n.simdPosition = SIMD3(0, baseY + h / 2, (p.z0 + p.z1) / 2)
            n.physicsBody = SCNPhysicsBody(type: .static, shape: nil)
            n.physicsBody?.friction = 0.8
            n.categoryBitMask = Cat.ground
            scene.rootNode.addChildNode(n)
            // Zierleisten an den Rändern
            for sx: Float in [-1, 1] {
                let rail = Toy.box(0.18, 0.12, CGFloat(p.z0 - p.z1) - 0.1, w.accent, chamfer: 0.05)
                rail.simdPosition = SIMD3(sx * (DominoLevel.halfWidth - 0.09), p.y + 0.06, (p.z0 + p.z1) / 2)
                rail.castsShadow = false
                scene.rootNode.addChildNode(rail)
            }
        }

        // Startmarke
        let pad = Toy.cyl(0.9, 0.04, w.accent.withAlphaComponent(1))
        pad.geometry?.materials = [Toy.mat(w.accent, rough: 0.5, emission: w.accent.withAlphaComponent(0.25))]
        pad.simdPosition = SIMD3(0, 0.02, 3)
        pad.castsShadow = false
        scene.rootNode.addChildNode(pad)

        for wall in level.walls {
            let b = Toy.box(CGFloat(wall.x1 - wall.x0), CGFloat(wall.h), 0.42, w.side.lighter(0.15), chamfer: 0.08)
            b.simdPosition = SIMD3((wall.x0 + wall.x1) / 2, wall.y + wall.h / 2, wall.z)
            b.physicsBody = SCNPhysicsBody(type: .static, shape: nil)
            b.categoryBitMask = Cat.wall
            scene.rootNode.addChildNode(b)
            let cap = Toy.box(CGFloat(wall.x1 - wall.x0) + 0.1, 0.14, 0.52, w.accent, chamfer: 0.05)
            cap.simdPosition = SIMD3(0, wall.h / 2 + 0.07, 0)
            b.addChildNode(cap)
        }

        // Kulisse links und rechts
        var rng = SeededRNG(seed: UInt64(level.number) &* 31 &+ 7)
        var z: Float = 6
        while z > level.endZ - 8 {
            for sx: Float in [-1, 1] where !w.decor.isEmpty {
                let k = Int(rng.next() % UInt64(w.decor.count))
                let n = w.decor[k](&rng)
                let x = sx * (6.6 + Float(rng.next() % 600) / 100)
                let s = 1.0 + Float(rng.next() % 80) / 100
                n.simdScale = SIMD3(repeating: s)
                n.simdPosition = SIMD3(x, baseY, z + Float(rng.next() % 200) / 100)
                n.simdEulerAngles = SIMD3(0, Float(rng.next() % 628) / 100, 0)
                scene.rootNode.addChildNode(n)
            }
            z -= 3.2
        }

        // Ziele
        for t in level.targets {
            var r = SeededRNG(seed: t.seed)
            let node: SCNNode
            var gold = false
            switch t.kind {
            case .prop(let k): node = w.props[k % w.props.count](&r)
            case .crate: node = Props.crate(w.accent)
            case .crown:
                node = Props.crown()
                gold = true
                let ring = Toy.torus(0.85, 0.05, Toy.rgb(1, 0.85, 0.3))
                ring.geometry?.materials = [Toy.glow(Toy.rgb(1, 0.85, 0.3), intensity: 0.8)]
                ring.simdPosition = SIMD3(t.x, t.y + 0.04, t.z)
                ring.runAction(.repeatForever(.sequence([.scale(to: 1.15, duration: 0.7), .scale(to: 0.95, duration: 0.7)])))
                ring.castsShadow = false
                scene.rootNode.addChildNode(ring)
            }
            node.simdScale = SIMD3(repeating: t.scale)
            node.simdEulerAngles = SIMD3(0, t.yaw, 0)
            node.simdPosition = SIMD3(t.x, t.y, t.z)
            node.categoryBitMask = Cat.target
            scene.rootNode.addChildNode(node)
            let (mn, mx) = node.boundingBox
            let ext = SIMD3<Float>(Float(mx.x - mn.x), Float(mx.y - mn.y), Float(mx.z - mn.z)) * t.scale
            targets.append(Target(node: node, value: t.value, gold: gold, start: node.simdPosition,
                                  radius: max(ext.x, ext.z) * 0.5, height: ext.y))
        }
    }

    // MARK: SceneController

    func attach(_ view: SCNView) {
        self.view = view
        let draw = UIPanGestureRecognizer(target: self, action: #selector(onDraw(_:)))
        draw.maximumNumberOfTouches = 1
        draw.delegate = self
        let move = UIPanGestureRecognizer(target: self, action: #selector(onMove(_:)))
        move.minimumNumberOfTouches = 2
        move.delegate = self
        let pinch = UIPinchGestureRecognizer(target: self, action: #selector(onPinch(_:)))
        pinch.delegate = self
        [draw, move, pinch].forEach(view.addGestureRecognizer)
    }

    func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
        !(g is UIPanGestureRecognizer && other is UIPanGestureRecognizer)
    }

    func step(_ dt: Double) {
        time += dt
        switch phase {
        case .build: autoScroll(dt)
        case .running: runLogic(dt)
        case .done: break
        }
        updateCamera(dt)
    }

    // MARK: Kamera

    private func updateCamera(_ dt: Double) {
        let zMin = level.endZ + 2, zMax: Float = 4
        camTarget.z = max(zMin, min(zMax, camTarget.z))
        camTarget.x = max(-3, min(3, camTarget.x))
        if phase == .build, let gy = level.groundY(0, camTarget.z) { camTarget.y = gy }
        camFocus += (camTarget - camFocus) * damp(phase == .running ? 2.6 : 3.2, dt)
        camDist += (camDistTarget - camDist) * damp(3, dt)
        let dir = simd_normalize(SIMD3<Float>(0, 0.95, 0.6))
        let look = camFocus + SIMD3(0, 0, -3.2)
        var pos = look + dir * camDist
        if shake > 0.001 {
            pos += SIMD3(Float.random(in: -1...1), Float.random(in: -1...1), Float.random(in: -1...1)) * shake
            shake *= pow(0.02, Float(dt))
        }
        cameraNode.simdPosition = pos
        cameraNode.simdLook(at: look)
    }

    private func autoScroll(_ dt: Double) {
        guard let y = touchY else { return }
        if y < 0.2 { camTarget.z -= Float(8 * dt) }
        if y > 0.86 { camTarget.z += Float(8 * dt) }
    }

    @objc private func onMove(_ g: UIPanGestureRecognizer) {
        guard let v = view, phase == .build else { return }
        let t = g.translation(in: v)
        let k = camDist / Float(max(1, v.bounds.height)) * 1.8
        camTarget.z += Float(t.y) * k
        camTarget.x -= Float(t.x) * k
        g.setTranslation(.zero, in: v)
        cancelStroke()
    }

    @objc private func onPinch(_ g: UIPinchGestureRecognizer) {
        camDistTarget = max(8, min(28, camDistTarget / Float(max(0.2, g.scale))))
        g.scale = 1
        cancelStroke()
    }

    // MARK: Zeichnen

    private func groundPoint(_ p: CGPoint) -> SIMD2<Float>? {
        guard let v = view else { return nil }
        let hits = v.hitTest(p, options: [
            SCNHitTestOption.categoryBitMask: Cat.ground,
            SCNHitTestOption.searchMode: SCNHitTestSearchMode.closest.rawValue,
        ])
        guard let h = hits.first, h.worldNormal.y > 0.6 else { return nil }
        let x = max(-DominoLevel.halfWidth + 0.45, min(DominoLevel.halfWidth - 0.45, Float(h.worldCoordinates.x)))
        return SIMD2(x, Float(h.worldCoordinates.z))
    }

    @objc private func onDraw(_ g: UIPanGestureRecognizer) {
        guard phase == .build, let v = view else { return }
        let p = g.location(in: v)
        switch g.state {
        case .began:
            game.hint = nil
            stroke += 1
            drawLast = nil
            let t = g.translation(in: v)
            drawAnchor = groundPoint(CGPoint(x: p.x - t.x, y: p.y - t.y))
            touchY = p.y / max(1, v.bounds.height)
            extend(to: groundPoint(p))
        case .changed:
            if g.numberOfTouches > 1 { cancelStroke(); return }
            touchY = p.y / max(1, v.bounds.height)
            extend(to: groundPoint(p))
        default:
            cancelStroke()
        }
    }

    private func cancelStroke() {
        touchY = nil
        drawLast = nil
        drawAnchor = nil
    }

    private func extend(to point: SIMD2<Float>?) {
        guard let h = point else { return }
        let spacing = game.kind.spacing
        if drawLast == nil {
            guard let a = drawAnchor else { drawAnchor = h; return }
            let d = simd_length(h - a)
            guard d >= spacing * 0.8 else { return }
            let dir = (h - a) / d
            if place(at: a, dir: dir) {
                drawLast = a
            } else {
                drawAnchor = h
                return
            }
        }
        guard var last = drawLast else { return }
        var safety = 0
        while safety < 60 {
            let delta = h - last
            let dist = simd_length(delta)
            guard dist >= spacing else { break }
            let dir = delta / dist
            let next = last + dir * spacing
            _ = place(at: next, dir: dir)
            last = next
            safety += 1
            if game.left < game.kind.cost { break }
        }
        drawLast = last
    }

    @discardableResult
    private func place(at p: SIMD2<Float>, dir: SIMD2<Float>) -> Bool {
        let kind = game.kind
        guard game.left >= kind.cost else {
            if game.flash == nil { game.flash = "Keine Steine mehr" }
            return false
        }
        let d = kind.dims
        guard let gy = level.groundY(p.x, p.y) else { return false }
        let half = d.z / 2 + 0.06
        let perp = SIMD2<Float>(-dir.y, dir.x) * (d.x / 2)
        for q in [p + dir * half, p - dir * half, p + perp, p - perp] {
            guard level.groundY(q.x, q.y) == gy else { return false }
        }
        for o in pieces {
            let minD = min(kind.spacing, o.kind.spacing) * 0.72
            if simd_length(o.start.xz - p) < minD && abs(o.start.y - (gy + d.y / 2)) < 1.2 { return false }
        }
        for w in level.walls where p.x > w.x0 - 0.4 && p.x < w.x1 + 0.4 && abs(p.y - w.z) < 0.5 { return false }
        for t in targets where simd_length(t.start.xz - p) < t.radius + 0.28 { return false }

        let node = makePiece(kind)
        let pos = SIMD3<Float>(p.x, gy + d.y / 2, p.y)
        node.simdPosition = pos
        node.simdEulerAngles = SIMD3(0, atan2(dir.x, dir.y), 0)
        node.categoryBitMask = Cat.piece
        node.simdScale = SIMD3(0.3, 0.3, 0.3)
        let grow = SCNAction.scale(to: 1.08, duration: 0.09)
        grow.timingMode = .easeOut
        node.runAction(.sequence([grow, .scale(to: 1, duration: 0.07)]))
        scene.rootNode.addChildNode(node)
        pieces.append(Piece(node: node, kind: kind, dir: SIMD3(dir.x, 0, dir.y), start: pos, stroke: stroke))
        game.left -= kind.cost
        game.placed += 1
        Haptic.tick()
        Sound.play("place", gap: 0.03, volume: 0.55, pitch: Float.random(in: 0.92...1.12))
        return true
    }

    private func makePiece(_ kind: DominoKind) -> SCNNode {
        let d = kind.dims
        let box = SCNBox(width: CGFloat(d.x), height: CGFloat(d.y), length: CGFloat(d.z), chamferRadius: CGFloat(min(d.x, d.z)) * 0.22)
        box.chamferSegmentCount = 3
        let face = SCNMaterial()
        face.lightingModel = .physicallyBased
        face.roughness.contents = 0.38
        let sideColor: UIColor
        switch kind {
        case .bomb:
            face.diffuse.contents = Self.special(.bomb)
            face.emission.contents = Self.specialGlow(.bomb)
            sideColor = Toy.rgb(0.2, 0.17, 0.24)
        case .rocket:
            face.diffuse.contents = Self.special(.rocket)
            sideColor = Toy.rgb(0.95, 0.95, 1)
        default:
            let c = skin.color(pieceIndex)
            face.diffuse.contents = DominoFace.image(c, key: skin.key(pieceIndex), pipsSeed: pieceIndex)
            sideColor = c.darker(0.08)
            if skin == .gold { face.metalness.contents = 0.7; face.roughness.contents = 0.25 }
            if skin == .neon { face.emission.contents = c.withAlphaComponent(0.35) }
        }
        pieceIndex += 1
        let side = Toy.mat(sideColor, rough: 0.45)
        if skin == .gold && (kind == .normal || kind == .giant) { side.metalness.contents = 0.7 }
        box.materials = [face, side, face, side, side, side]
        return SCNNode(geometry: box)
    }

    private static var specialCache: [String: UIImage] = [:]

    private static func special(_ kind: DominoKind) -> UIImage {
        let key = "s-\(kind.rawValue)"
        if let i = specialCache[key] { return i }
        let w: CGFloat = 104, h: CGFloat = 200
        let img = UIGraphicsImageRenderer(size: CGSize(width: w, height: h)).image { ctx in
            let c = ctx.cgContext
            if kind == .bomb {
                Toy.rgb(0.2, 0.17, 0.24).setFill()
                c.fill(CGRect(x: 0, y: 0, width: w, height: h))
                Toy.rgb(1, 0.35, 0.2).setFill()
                for i in 0..<4 { c.fill(CGRect(x: 0, y: 30 + CGFloat(i) * 40, width: w, height: 14)) }
                Toy.rgb(1, 0.85, 0.25).setFill()
                c.fillEllipse(in: CGRect(x: w / 2 - 16, y: h / 2 - 16, width: 32, height: 32))
            } else {
                Toy.rgb(0.96, 0.96, 1).setFill()
                c.fill(CGRect(x: 0, y: 0, width: w, height: h))
                Toy.rgb(1, 0.3, 0.3).setFill()
                c.fill(CGRect(x: 0, y: 0, width: w, height: 40))
                for i in 0..<3 {
                    let y = 70 + CGFloat(i) * 36
                    let path = UIBezierPath()
                    path.move(to: CGPoint(x: 14, y: y + 24)); path.addLine(to: CGPoint(x: w / 2, y: y))
                    path.addLine(to: CGPoint(x: w - 14, y: y + 24)); path.addLine(to: CGPoint(x: w - 14, y: y + 36))
                    path.addLine(to: CGPoint(x: w / 2, y: y + 12)); path.addLine(to: CGPoint(x: 14, y: y + 36)); path.close()
                    path.fill()
                }
            }
        }
        specialCache[key] = img
        return img
    }

    private static func specialGlow(_ kind: DominoKind) -> UIImage {
        let key = "g-\(kind.rawValue)"
        if let i = specialCache[key] { return i }
        let img = UIGraphicsImageRenderer(size: CGSize(width: 104, height: 200)).image { ctx in
            UIColor.black.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 104, height: 200))
            Toy.rgb(0.6, 0.15, 0.05).setFill()
            for i in 0..<4 { ctx.fill(CGRect(x: 0, y: 30 + CGFloat(i) * 40, width: 104, height: 14)) }
        }
        specialCache[key] = img
        return img
    }

    // MARK: Befehle aus der Oberfläche

    func undo() {
        guard phase == .build, let last = pieces.map(\.stroke).max() else { return }
        let removed = pieces.filter { $0.stroke == last }
        pieces.removeAll { $0.stroke == last }
        for p in removed {
            game.left += p.kind.cost
            p.node.runAction(.sequence([.scale(to: 0.01, duration: 0.12), .removeFromParentNode()]))
        }
        game.placed = pieces.count
        Haptic.place()
    }

    func clearAll() {
        guard phase == .build else { return }
        for p in pieces { p.node.runAction(.sequence([.scale(to: 0.01, duration: 0.12), .removeFromParentNode()])) }
        pieces.removeAll()
        game.left = level.budget
        game.placed = 0
        Haptic.place()
    }

    func start() {
        guard phase == .build, let first = pieces.first else { return }
        cancelStroke()
        phase = .running
        game.phase = .running
        game.hint = nil
        for p in pieces {
            p.node.removeAllActions()
            p.node.simdScale = SIMD3(repeating: 1)
            let d = p.kind.dims
            let shape = SCNPhysicsShape(geometry: SCNBox(width: CGFloat(d.x), height: CGFloat(d.y), length: CGFloat(d.z), chamferRadius: 0), options: nil)
            let b = SCNPhysicsBody(type: .dynamic, shape: shape)
            b.mass = p.kind.mass
            b.friction = 0.55
            b.restitution = 0.05
            b.rollingFriction = 0.02
            b.angularDamping = 0.12
            b.damping = 0.04
            b.categoryBitMask = Cat.piece
            p.node.physicsBody = b
        }
        for t in targets {
            let (mn, mx) = t.node.boundingBox
            let ext = SIMD3<Float>(Float(mx.x - mn.x), Float(mx.y - mn.y), Float(mx.z - mn.z))
            let center = SIMD3<Float>(Float(mx.x + mn.x), Float(mx.y + mn.y), Float(mx.z + mn.z)) / 2
            let s = t.node.simdScale.x
            let box = SCNBox(width: CGFloat(ext.x * s), height: CGFloat(ext.y * s), length: CGFloat(ext.z * s), chamferRadius: 0)
            let shape = SCNPhysicsShape(shapes: [SCNPhysicsShape(geometry: box, options: nil)],
                                        transforms: [NSValue(scnMatrix4: SCNMatrix4MakeTranslation(center.x * s, center.y * s, center.z * s))])
            let b = SCNPhysicsBody(type: .dynamic, shape: shape)
            let vol = ext.x * ext.y * ext.z * s * s * s
            b.mass = CGFloat(max(0.35, min(4.5, vol * 0.55)))
            b.friction = 0.7
            b.restitution = 0.1
            b.angularDamping = 0.1
            b.centerOfMassOffset = SCNVector3(center.x * s, center.y * s, center.z * s)
            b.categoryBitMask = Cat.target
            t.node.physicsBody = b
        }
        let dir = first.dir
        let axis = SIMD3<Float>(dir.z, 0, -dir.x)
        let m = Float(first.kind.mass)
        first.node.physicsBody?.applyTorque(SCNVector4(axis.x, axis.y, axis.z, 0.9 * m), asImpulse: true)
        first.node.physicsBody?.applyForce(SCNVector3(dir * (0.8 * m)), asImpulse: true)
        runStart = time
        lastEvent = time
        focusPoint = first.start
        camTarget = first.start
        camDistTarget = min(camDistTarget, 14)
        Sound.play("whoosh", gap: 0.2, volume: 0.6)
        Haptic.boom()
    }

    func finishNow() { if phase == .running { finish() } }

    // MARK: Ablauf

    private func runLogic(_ dt: Double) {
        let now = time
        scene.physicsWorld.speed = now < slowUntil ? 0.32 : 1
        for p in pieces where !p.counted {
            let pn = p.node.presentation
            let up = pn.simdWorldUp
            let pos = pn.simdWorldPosition
            if p.kind == .bomb && !p.fired && up.y < 0.9 { p.fired = true; explode(p, at: pos); continue }
            if p.kind == .rocket && !p.fired && up.y < 0.88 { p.fired = true; ignite(p) }
            if up.y < 0.7 || pos.y < p.start.y - 0.8 {
                p.counted = true
                lastEvent = now
                focusPoint = pos
                game.score += 1
                Haptic.tick()
                Sound.play("click", gap: 0.03, volume: 0.5, pitch: Float.random(in: 0.9...1.18))
            }
        }
        for t in targets where !t.counted {
            let pn = t.node.presentation
            let pos = pn.simdWorldPosition
            if simd_length(pos - t.start) > 0.35 || pn.simdWorldUp.y < 0.8 {
                t.counted = true
                hitTarget(t, at: pos)
            }
        }
        rockets.removeAll { entry in
            let (p, until) = entry
            guard now < until, p.node.parent != nil, let body = p.node.physicsBody else { return true }
            let up = p.node.presentation.simdWorldUp
            let f = (up * 30 + SIMD3<Float>(0, 9, 0)) * Float(body.mass) * Float(dt)
            body.applyForce(SCNVector3(f), asImpulse: true)
            lastEvent = now
            focusPoint = p.node.presentation.simdWorldPosition
            return false
        }
        var f = focusPoint
        f.y = level.groundY(0, f.z) ?? f.y
        camTarget = f

        let allDone = !targets.isEmpty && targets.allSatisfy(\.counted)
        if (now - lastEvent > 3.2 && now - runStart > 2.5) || (allDone && now - lastEvent > 1.6) || now - runStart > 120 {
            finish()
        }
    }

    private func hitTarget(_ t: Target, at pos: SIMD3<Float>) {
        if time - lastHit < 1.1 { game.combo = min(25, game.combo + 1) } else { game.combo = 1 }
        lastHit = time
        lastEvent = time
        focusPoint = pos
        let points = t.value * game.combo
        game.score += points
        game.toppled += 1
        let big = t.gold || game.combo >= 5
        FloatText.spawn("+\(points)", in: scene, at: pos + SIMD3(0, t.height, 0),
                        color: big ? Toy.rgb(1, 0.82, 0.2) : .white, big: big)
        let hue = CGFloat.random(in: 0...1)
        Toy.spawnBurst(in: scene, at: pos + SIMD3(0, 0.6, 0),
                       Toy.burst(color: t.gold ? Toy.rgb(1, 0.85, 0.3) : UIColor(hue: hue, saturation: 0.65, brightness: 1, alpha: 1),
                                 count: t.gold ? 140 : 46, speed: t.gold ? 8 : 5, size: 0.16, gravity: -7, confetti: true))
        Sound.play("pop", gap: 0.05, pitch: 0.9 + Float(min(game.combo, 10)) * 0.04)
        if t.gold || game.combo == 8 || game.combo == 15 { slowUntil = time + 0.9 }
        if game.combo >= 5 && game.combo % 5 == 0 { game.flash = "COMBO ×\(game.combo)!" }
        if t.gold { shake = max(shake, 0.25); Haptic.success() }
    }

    private func explode(_ p: Piece, at c: SIMD3<Float>) {
        let radius: Float = 3.8
        let bodies: [SCNNode] = pieces.filter { $0 !== p }.map(\.node) + targets.map(\.node)
        for n in bodies {
            guard let body = n.physicsBody else { continue }
            let d = n.presentation.simdWorldPosition - c
            let dist = max(0.3, simd_length(d))
            guard dist < radius else { continue }
            let f = (1 - dist / radius) * 10 * Float(body.mass)
            var dir = d / dist
            dir.y = abs(dir.y) + 0.7
            body.applyForce(SCNVector3(simd_normalize(dir) * f), asImpulse: true)
            let axis = simd_normalize(SIMD3<Float>(Float.random(in: -1...1), Float.random(in: -1...1), Float.random(in: -1...1)) + 0.01)
            body.applyTorque(SCNVector4(axis.x, axis.y, axis.z, f * 0.15), asImpulse: true)
        }
        p.counted = true
        p.node.removeFromParentNode()
        game.score += 25
        lastEvent = time
        focusPoint = c
        let flash = Toy.sphere(0.5, .orange)
        flash.geometry?.materials = [Toy.glow(Toy.rgb(1, 0.6, 0.2), intensity: 1.4)]
        flash.simdPosition = c
        flash.castsShadow = false
        scene.rootNode.addChildNode(flash)
        let grow = SCNAction.scale(to: 7, duration: 0.25)
        grow.timingMode = .easeOut
        flash.runAction(.sequence([.group([grow, .fadeOut(duration: 0.3)]), .removeFromParentNode()]))
        Toy.spawnBurst(in: scene, at: c, Toy.burst(color: Toy.rgb(1, 0.55, 0.15), count: 160, speed: 10, size: 0.3, gravity: -6))
        Toy.spawnBurst(in: scene, at: c, Toy.burst(color: Toy.rgb(0.5, 0.48, 0.55), count: 50, speed: 3, size: 0.6, gravity: 1.5))
        FloatText.spawn("BUMM!", in: scene, at: c + SIMD3(0, 1, 0), color: Toy.rgb(1, 0.55, 0.2), big: true)
        shake = max(shake, 0.6)
        slowUntil = time + 1.0
        Haptic.boom()
        Sound.play("boom", gap: 0.1)
    }

    private func ignite(_ p: Piece) {
        rockets.append((p, time + 1.5))
        let fire = SCNNode()
        let ps = Toy.trail(color: Toy.rgb(1, 0.55, 0.15), size: 0.35)
        ps.emittingDirection = SCNVector3(0, -1, 0)
        ps.particleVelocity = 4
        fire.addParticleSystem(ps)
        fire.simdPosition = SIMD3(0, -p.kind.dims.y / 2, 0)
        p.node.addChildNode(fire)
        fire.runAction(.sequence([.wait(duration: 1.5), .run { n in n.particleSystems?.forEach { $0.birthRate = 0 } },
                                  .wait(duration: 0.6), .removeFromParentNode()]))
        Sound.play("whoosh", gap: 0.2)
        Haptic.boom()
    }

    private func finish() {
        guard !finished else { return }
        finished = true
        phase = .done
        scene.physicsWorld.speed = 1
        let total = targets.count
        let pct = total == 0 ? 0 : Double(game.toppled) / Double(total)
        let stars = pct >= 0.9 ? 3 : pct >= 0.65 ? 2 : pct >= 0.35 ? 1 : 0
        let coins = game.score / 4 + stars * 15
        let r = DominoResult(level: level.number, score: game.score, toppled: game.toppled, total: total, stars: stars, coins: coins)
        if stars > 0 { Sound.play("win", gap: 0.5); Haptic.success() } else { Haptic.fail() }
        game.result = r
        game.phase = .done
        onFinish?(r)
    }
}
