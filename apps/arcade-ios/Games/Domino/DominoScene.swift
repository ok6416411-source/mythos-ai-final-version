import SpriteKit
import UIKit

private enum Cat {
    static let ground: UInt32 = 1
    static let domino: UInt32 = 2
    static let target: UInt32 = 4
    static let wall: UInt32 = 8
}

final class DominoPiece: SKSpriteNode {
    var kind: DominoKind = .normal
    var counted = false
    var fired = false
    var startY: CGFloat = 0
    var dir: CGFloat = 1
}

final class TargetNode: SKSpriteNode {
    var value = 10
    var gold = false
    var counted = false
    var start = CGPoint.zero
}

/// Domino-Gott: Linie ziehen → Steine entstehen → ein Schubs → Kettenreaktion.
final class DominoScene: SKScene {
    let game: DominoGame
    let level: DominoLevel
    let skin: DominoSkin
    var onFinish: ((DominoResult) -> Void)?

    private let cam = SKCameraNode()
    private let sky = SKSpriteNode()
    private var dominoes: [DominoPiece] = []
    private var strokes: [[DominoPiece]] = []
    private var current: [DominoPiece] = []
    private var lastPlaced: CGPoint?
    private var targets: [TargetNode] = []
    private var phase: DominoPhase = .build
    private var drawing = false
    private var touchInView: CGPoint?
    private var hand: SKLabelNode?
    private var pieceIndex = 0

    private var runStart: TimeInterval = 0
    private var lastEvent: TimeInterval = 0
    private var lastTargetTime: TimeInterval = 0
    private var focus = CGPoint.zero
    private var rockets: [(piece: DominoPiece, until: TimeInterval)] = []
    private var now: TimeInterval = 0
    private var finished = false

    private var pan: UIPanGestureRecognizer?
    private var pinch: UIPinchGestureRecognizer?

    init(level: DominoLevel, game: DominoGame, skin: DominoSkin) {
        self.level = level
        self.game = game
        self.skin = skin
        super.init(size: CGSize(width: 844, height: 390))
        scaleMode = .resizeFill
        backgroundColor = level.world.skyBottom
    }

    required init?(coder: NSCoder) { fatalError("nicht genutzt") }

    // MARK: Aufbau

    override func didMove(to view: SKView) {
        guard children.isEmpty else { return }
        physicsWorld.gravity = CGVector(dx: 0, dy: level.world.gravity)
        addChild(cam)
        camera = cam
        sky.texture = Tex.gradient(top: level.world.skyTop, bottom: level.world.skyBottom)
        sky.zPosition = -100
        sky.size = CGSize(width: size.width + 4, height: size.height + 4)
        cam.addChild(sky)
        buildDecor()
        buildGround()
        buildItems()
        game.budget = level.budget
        game.left = level.budget
        game.total = targets.count
        game.hint = level.number == 1 ? "Zieh mit dem Finger eine Linie – dort entstehen Dominosteine. Dann tipp auf LOS!" : nil
        layoutCamera(intro: true)

        let p = UIPanGestureRecognizer(target: self, action: #selector(onPan(_:)))
        p.minimumNumberOfTouches = 2
        view.addGestureRecognizer(p)
        pan = p
        let z = UIPinchGestureRecognizer(target: self, action: #selector(onPinch(_:)))
        view.addGestureRecognizer(z)
        pinch = z
    }

    override func willMove(from view: SKView) {
        if let pan { view.removeGestureRecognizer(pan) }
        if let pinch { view.removeGestureRecognizer(pinch) }
    }

    override func didChangeSize(_ oldSize: CGSize) {
        sky.size = CGSize(width: size.width + 4, height: size.height + 4)
        // Echte Bildschirmgröße kommt manchmal erst nach dem Start – Kamera dann neu ausrichten.
        if cam.parent != nil, phase == .build, dominoes.isEmpty, oldSize != size { layoutCamera(intro: true) }
    }

    private func buildDecor() {
        // Hügel/Wolken im Hintergrund, ziehen langsamer mit (Parallaxe über die Kamera-Kinder wäre teuer – hier fest in der Welt, groß und blass)
        var rng = SeededRNG(seed: UInt64(level.number) &+ 99)
        let deco = level.world.gravity > -5 ? ["✨", "⭐️", "🌙"] : ["☁️", "☁️", "🌤️"]
        for i in 0..<Int(level.width / 260) + 3 {
            let n = SKSpriteNode(texture: Tex.emoji(deco.randomElement(using: &rng) ?? "☁️", size: 90))
            let s = CGFloat(Int.random(in: 50...110, using: &rng))
            n.size = CGSize(width: s, height: s)
            n.alpha = 0.55
            n.position = CGPoint(x: CGFloat(i) * 260 - 200 + CGFloat(Int.random(in: 0...120, using: &rng)),
                                 y: level.maxHeight + CGFloat(Int.random(in: 40...220, using: &rng)))
            n.zPosition = -50
            addChild(n)
        }
    }

    private func buildGround() {
        let top = CGMutablePath()
        top.addLines(between: level.ground)
        let fill = top.mutableCopy() ?? CGMutablePath()
        if let last = level.ground.last, let first = level.ground.first {
            fill.addLine(to: CGPoint(x: last.x, y: -900))
            fill.addLine(to: CGPoint(x: first.x, y: -900))
            fill.closeSubpath()
        }
        let shape = SKShapeNode(path: fill)
        shape.fillColor = level.world.ground
        shape.strokeColor = level.world.groundEdge
        shape.lineWidth = 6
        shape.zPosition = 1
        shape.physicsBody = SKPhysicsBody(edgeChainFrom: top)
        shape.physicsBody?.categoryBitMask = Cat.ground
        shape.physicsBody?.friction = 0.9
        addChild(shape)

        for w in level.walls {
            let n = SKSpriteNode(color: UIColor(red: 0.62, green: 0.30, blue: 0.22, alpha: 1), size: w.size)
            n.position = CGPoint(x: w.midX, y: w.midY)
            n.zPosition = 2
            let edge = SKShapeNode(rect: CGRect(x: -w.width / 2, y: -w.height / 2, width: w.width, height: w.height), cornerRadius: 4)
            edge.strokeColor = UIColor(white: 0.1, alpha: 0.6)
            edge.lineWidth = 3
            n.addChild(edge)
            for row in stride(from: 12.0, to: w.height, by: 18) {
                let line = SKSpriteNode(color: UIColor(white: 0, alpha: 0.18), size: CGSize(width: w.width, height: 2))
                line.position = CGPoint(x: 0, y: -w.height / 2 + row)
                n.addChild(line)
            }
            let body = SKPhysicsBody(rectangleOf: w.size)
            body.isDynamic = false
            body.categoryBitMask = Cat.wall
            body.friction = 0.9
            n.physicsBody = body
            addChild(n)
        }
    }

    private func buildItems() {
        for it in level.items {
            let n = TargetNode(texture: Tex.emoji(it.emoji, size: it.size), color: .clear, size: CGSize(width: it.size, height: it.size))
            n.position = CGPoint(x: it.x, y: it.baseY + it.size * 0.46)
            n.value = it.value
            n.gold = it.gold
            n.zPosition = 5
            let body = SKPhysicsBody(rectangleOf: CGSize(width: it.size * 0.72, height: it.size * 0.92))
            body.isDynamic = false
            body.categoryBitMask = Cat.target
            body.collisionBitMask = Cat.ground | Cat.domino | Cat.target | Cat.wall
            body.density = 0.5
            body.friction = 0.6
            body.restitution = 0.1
            n.physicsBody = body
            if it.gold {
                n.run(.repeatForever(.sequence([.scale(to: 1.1, duration: 0.5), .scale(to: 1.0, duration: 0.5)])))
                let glow = SKSpriteNode(texture: Tex.dot, size: CGSize(width: it.size * 1.8, height: it.size * 1.8))
                glow.color = .yellow
                glow.colorBlendFactor = 1
                glow.alpha = 0.35
                glow.zPosition = -1
                n.addChild(glow)
            }
            addChild(n)
            targets.append(n)
        }
    }

    // MARK: Kamera

    private var fitScale: CGFloat {
        guard size.width > 0, size.height > 0 else { return 2 }
        return max(1, min(3.2, max((level.width + 300) / size.width, level.maxHeight * 1.5 / size.height)))
    }

    private var buildScale: CGFloat { max(1.0, min(1.6, 520 / max(1, size.height))) }

    private func clampCamera() {
        let s = cam.xScale
        let halfW = size.width * s / 2, halfH = size.height * s / 2
        let minX = -250 + halfW, maxX = level.width + 250 - halfW
        cam.position.x = minX < maxX ? min(max(cam.position.x, minX), maxX) : level.width / 2
        let minY = -140 + halfH
        cam.position.y = max(cam.position.y, minY)
        cam.position.y = min(cam.position.y, level.maxHeight + 300)
    }

    private func layoutCamera(intro: Bool) {
        let fit = fitScale
        if intro {
            cam.setScale(fit)
            cam.position = CGPoint(x: level.width / 2, y: -140 + size.height * fit / 2)
            let target = buildScale
            let startPos = CGPoint(x: 150 + size.width * target / 2 - 120, y: -140 + size.height * target / 2)
            cam.run(.sequence([
                .wait(forDuration: 1.3),
                .group([.scale(to: target, duration: 0.9), .move(to: startPos, duration: 0.9)])
            ]))
        }
    }

    @objc private func onPan(_ g: UIPanGestureRecognizer) {
        guard phase == .build, let v = g.view else { return }
        cancelStroke()
        let t = g.translation(in: v)
        cam.removeAllActions()
        cam.position.x -= t.x * cam.xScale
        cam.position.y += t.y * cam.yScale
        g.setTranslation(.zero, in: v)
        clampCamera()
    }

    @objc private func onPinch(_ g: UIPinchGestureRecognizer) {
        guard phase == .build else { return }
        cancelStroke()
        cam.removeAllActions()
        let s = min(max(cam.xScale / g.scale, 0.8), fitScale)
        cam.setScale(s)
        g.scale = 1
        clampCamera()
    }

    // MARK: Zeichnen

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard phase == .build, let t = touches.first, (event?.allTouches?.count ?? 1) == 1 else { return }
        drawing = true
        current = []
        lastPlaced = nil
        touchInView = t.location(in: view)
        game.hint = nil
        place(at: t.location(in: self))
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard drawing, let t = touches.first else { return }
        if (event?.allTouches?.count ?? 1) > 1 { cancelStroke(); return }
        touchInView = t.location(in: view)
        let p = t.location(in: self)
        // Zwischenpunkte, damit bei schnellem Wischen keine Lücken entstehen
        if let last = lastPlaced {
            let dist = hypot(p.x - last.x, p.y - last.y)
            let step = game.kind.spacing
            if dist > step * 2 {
                let n = Int(dist / step)
                for i in 1..<n {
                    let f = CGFloat(i) / CGFloat(n)
                    place(at: CGPoint(x: last.x + (p.x - last.x) * f, y: last.y + (p.y - last.y) * f))
                }
            }
        }
        place(at: p)
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { endStroke() }
    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { endStroke() }

    private func endStroke() {
        guard drawing else { return }
        drawing = false
        touchInView = nil
        if !current.isEmpty { strokes.append(current) }
        current = []
        updateHand()
    }

    private func cancelStroke() {
        if drawing { endStroke() }
    }

    private func surfaceY(below p: CGPoint) -> CGFloat? {
        var best: CGFloat?
        physicsWorld.enumerateBodies(alongRayStart: CGPoint(x: p.x, y: p.y + 2), end: CGPoint(x: p.x, y: -900)) { body, point, normal, _ in
            guard body.categoryBitMask & (Cat.ground | Cat.wall | Cat.target) != 0, normal.dy > 0.85 else { return }
            if best == nil || point.y > (best ?? -10_000) { best = point.y }
        }
        return best
    }

    private func place(at p: CGPoint) {
        let kind = game.kind
        guard game.left >= kind.cost else {
            if game.flash == nil { game.flash = "Keine Steine mehr" }
            return
        }
        if let last = lastPlaced, abs(p.x - last.x) < kind.spacing { return }
        // Nicht zu dicht an schon stehende Steine
        if dominoes.contains(where: { abs($0.position.x - p.x) < kind.spacing * 0.8 && abs($0.position.y - p.y) < 120 }) { return }
        guard let y = surfaceY(below: p), p.y - y < 260 else { return }
        let sz = kind.size
        let rect = CGRect(x: p.x - sz.width / 2 + 1, y: y + 2, width: sz.width - 2, height: sz.height - 3)
        var blocked = false
        physicsWorld.enumerateBodies(in: rect) { body, stop in
            if body.categoryBitMask & (Cat.target | Cat.wall | Cat.domino) != 0 {
                blocked = true
                stop.pointee = true
            }
        }
        if blocked { return }

        let piece = DominoPiece(texture: Tex.domino(kind, color: skin.color(pieceIndex), key: skin.key(pieceIndex)), color: .clear, size: sz)
        pieceIndex += 1
        piece.kind = kind
        piece.position = CGPoint(x: p.x, y: y + sz.height / 2)
        piece.startY = piece.position.y
        piece.zPosition = 10
        let body = SKPhysicsBody(rectangleOf: sz)
        body.isDynamic = false
        body.categoryBitMask = Cat.domino
        body.collisionBitMask = Cat.ground | Cat.domino | Cat.target | Cat.wall
        body.friction = 0.55
        body.restitution = 0.02
        body.density = kind == .giant ? 2.2 : 1.0
        body.angularDamping = 0.1
        piece.physicsBody = body
        piece.setScale(0.2)
        piece.run(.scale(to: 1, duration: 0.12))
        addChild(piece)

        if let first = current.first {
            piece.dir = p.x >= first.position.x ? 1 : -1
            if current.count == 1 { first.dir = piece.dir }
        }
        current.append(piece)
        dominoes.append(piece)
        lastPlaced = p
        game.left -= kind.cost
        game.placed = dominoes.count
        Haptic.place()
        Sound.play("place", on: self, gap: 0.03)
    }

    private func updateHand() {
        hand?.removeFromParent()
        guard phase == .build, let first = dominoes.first else { return }
        let h = SKLabelNode(text: first.dir >= 0 ? "👉" : "👈")
        h.fontSize = 30
        h.position = CGPoint(x: first.position.x - first.dir * 26, y: first.position.y + 18)
        h.zPosition = 30
        h.run(.repeatForever(.sequence([.moveBy(x: first.dir * 8, y: 0, duration: 0.35), .moveBy(x: -first.dir * 8, y: 0, duration: 0.35)])))
        addChild(h)
        hand = h
    }

    // MARK: Aktionen aus der Oberfläche

    func undo() {
        guard phase == .build, let last = strokes.popLast() else { return }
        for p in last {
            game.left += p.kind.cost
            p.removeFromParent()
        }
        let removed = Set(last.map { ObjectIdentifier($0) })
        dominoes.removeAll { removed.contains(ObjectIdentifier($0)) }
        game.placed = dominoes.count
        updateHand()
    }

    func clearAll() {
        guard phase == .build else { return }
        dominoes.forEach { $0.removeFromParent() }
        dominoes = []
        strokes = []
        game.left = level.budget
        game.placed = 0
        updateHand()
    }

    func start() {
        guard phase == .build, let first = dominoes.first else { return }
        phase = .running
        game.phase = .running
        hand?.removeFromParent()
        cam.removeAllActions()
        for d in dominoes { d.physicsBody?.isDynamic = true }
        for t in targets {
            t.physicsBody?.isDynamic = true
            t.start = t.position
        }
        first.physicsBody?.angularVelocity = -first.dir * 3.2
        focus = first.position
        runStart = 0
    }

    /// Runde sofort beenden (Knopf „Fertig“).
    func finishNow() {
        guard phase == .running else { return }
        finish()
    }

    // MARK: Spielschleife

    override func update(_ currentTime: TimeInterval) {
        now = currentTime
        if phase == .build {
            autoScroll()
            return
        }
        guard phase == .running else { return }
        if runStart == 0 {
            runStart = currentTime
            lastEvent = currentTime
        }

        for d in dominoes where !d.counted {
            let rot = abs(d.zRotation)
            if d.kind == .bomb, !d.fired, rot > 0.3 {
                d.fired = true
                explode(d)
            }
            if d.kind == .rocket, !d.fired, rot > 0.25 {
                d.fired = true
                ignite(d)
            }
            if rot > 0.7 || d.position.y < d.startY - 30 || d.parent == nil {
                d.counted = true
                lastEvent = currentTime
                focus = d.position
                game.score += 1
                Haptic.tick()
                Sound.play("click", on: self, gap: 0.035)
            }
        }

        for t in targets where !t.counted {
            let moved = hypot(t.position.x - t.start.x, t.position.y - t.start.y)
            if moved > 22 || abs(t.zRotation) > 0.5 {
                t.counted = true
                hitTarget(t)
            }
        }

        rockets.removeAll { r in
            guard currentTime < r.until, r.piece.parent != nil, let body = r.piece.physicsBody else { return true }
            body.applyForce(CGVector(dx: r.piece.dir * body.mass * 22, dy: body.mass * 30))
            lastEvent = currentTime
            focus = r.piece.position
            return false
        }

        followFocus()

        if currentTime - lastEvent > 3.0 && currentTime - runStart > 2.5 { finish() }
        // Nichts mehr zu tun, wenn alles umgefallen ist
        if game.toppled == targets.count && targets.count > 0 && currentTime - lastEvent > 1.2 { finish() }
    }

    private func autoScroll() {
        guard drawing, let p = touchInView else { return }
        let edge: CGFloat = 70
        var dx: CGFloat = 0
        if p.x > size.width - edge { dx = 7 }
        if p.x < edge { dx = -7 }
        guard dx != 0 else { return }
        cam.removeAllActions()
        cam.position.x += dx * cam.xScale
        clampCamera()
    }

    private func followFocus() {
        let target = max(1.0, min(1.5, 540 / max(1, size.height)))
        let s = cam.xScale + (target - cam.xScale) * 0.04
        cam.setScale(s)
        let ty = max(focus.y + 70, -140 + size.height * s / 2)
        cam.position.x += (focus.x + size.width * s * 0.12 - cam.position.x) * 0.07
        cam.position.y += (ty - cam.position.y) * 0.05
        clampCamera()
    }

    private func hitTarget(_ t: TargetNode) {
        if now - lastTargetTime < 1.1 { game.combo = min(25, game.combo + 1) } else { game.combo = 1 }
        lastTargetTime = now
        lastEvent = now
        focus = t.position
        let points = t.value * game.combo
        game.score += points
        game.toppled += 1
        popLabel(t.gold ? "👑 +\(points)" : "+\(points)", at: t.position, big: t.gold || game.combo >= 5)
        let e = burstEmitter(color: t.gold ? .yellow : UIColor(hue: CGFloat.random(in: 0...1), saturation: 0.7, brightness: 1, alpha: 1), count: t.gold ? 80 : 26)
        e.position = t.position
        e.zPosition = 40
        addChild(e)
        Sound.play("pop", on: self, gap: 0.05)
        if t.gold || game.combo == 8 || game.combo == 15 { slowMotion(0.9) }
        if game.combo >= 5 && game.combo % 5 == 0 { game.flash = "COMBO ×\(game.combo)!" }
    }

    private func popLabel(_ text: String, at p: CGPoint, big: Bool) {
        let l = SKLabelNode(fontNamed: "AvenirNext-Heavy")
        l.text = text
        l.fontSize = big ? 30 : 20
        l.fontColor = big ? UIColor(red: 1, green: 0.85, blue: 0.2, alpha: 1) : .white
        l.position = CGPoint(x: p.x, y: p.y + 30)
        l.zPosition = 50
        let shadow = SKLabelNode(fontNamed: "AvenirNext-Heavy")
        shadow.text = text
        shadow.fontSize = l.fontSize
        shadow.fontColor = UIColor(white: 0, alpha: 0.5)
        shadow.position = CGPoint(x: 2, y: -2)
        shadow.zPosition = -1
        l.addChild(shadow)
        addChild(l)
        l.setScale(0.4)
        l.run(.sequence([
            .group([.scale(to: 1, duration: 0.15), .moveBy(x: 0, y: 50, duration: 0.8), .sequence([.wait(forDuration: 0.5), .fadeOut(withDuration: 0.3)])]),
            .removeFromParent()
        ]))
    }

    private func explode(_ d: DominoPiece) {
        let center = d.position
        let radius: CGFloat = 170
        physicsWorld.enumerateBodies(in: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)) { body, _ in
            guard body.isDynamic, let n = body.node, n !== d else { return }
            let dx = n.position.x - center.x, dy = n.position.y - center.y
            let dist = max(20, hypot(dx, dy))
            guard dist < radius else { return }
            let f = (1 - dist / radius) * 5.5 * body.mass
            body.applyImpulse(CGVector(dx: dx / dist * f, dy: abs(dy / dist) * f + f * 0.6))
            body.applyAngularImpulse(CGFloat.random(in: -0.02...0.02) * body.mass)
        }
        let flash = SKSpriteNode(texture: Tex.dot, size: CGSize(width: 40, height: 40))
        flash.color = .orange
        flash.colorBlendFactor = 1
        flash.position = center
        flash.zPosition = 45
        addChild(flash)
        flash.run(.sequence([.group([.scale(to: 9, duration: 0.25), .fadeOut(withDuration: 0.35)]), .removeFromParent()]))
        let e = burstEmitter(color: .orange, count: 120, speed: 380, scale: 0.3)
        e.position = center
        e.zPosition = 46
        addChild(e)
        d.run(.sequence([.wait(forDuration: 0.02), .removeFromParent()]))
        d.counted = true
        game.score += 25
        lastEvent = now
        focus = center
        shake(14)
        slowMotion(1.0)
        Haptic.boom()
        Sound.play("boom", on: self, gap: 0.1)
    }

    private func ignite(_ d: DominoPiece) {
        rockets.append((d, now + 1.4))
        let fire = SKEmitterNode()
        fire.particleTexture = Tex.dot
        fire.particleBirthRate = 220
        fire.particleLifetime = 0.35
        fire.particleSpeed = 160
        fire.emissionAngle = -.pi / 2
        fire.emissionAngleRange = 0.5
        fire.particleScale = 0.18
        fire.particleScaleSpeed = -0.4
        fire.particleColor = .orange
        fire.particleColorBlendFactor = 1
        fire.particleAlphaSpeed = -2.5
        fire.position = CGPoint(x: 0, y: -d.size.height / 2)
        fire.targetNode = self
        fire.run(.sequence([.wait(forDuration: 1.4), .run { fire.particleBirthRate = 0 }, .wait(forDuration: 0.5), .removeFromParent()]))
        d.addChild(fire)
        Sound.play("whoosh", on: self, gap: 0.2)
        Haptic.boom()
    }

    private func shake(_ amount: CGFloat) {
        let a = amount * cam.xScale
        cam.run(.sequence([
            .moveBy(x: a, y: a * 0.4, duration: 0.03), .moveBy(x: -a * 2, y: -a * 0.8, duration: 0.05),
            .moveBy(x: a * 1.5, y: a * 0.6, duration: 0.04), .moveBy(x: -a * 0.5, y: -a * 0.2, duration: 0.04)
        ]), withKey: "shake")
    }

    private func slowMotion(_ seconds: TimeInterval) {
        physicsWorld.speed = 0.3
        removeAction(forKey: "slowmo")
        run(.sequence([.wait(forDuration: seconds), .run { [weak self] in self?.physicsWorld.speed = 1 }]), withKey: "slowmo")
    }

    private func finish() {
        guard !finished else { return }
        finished = true
        phase = .done
        physicsWorld.speed = 1
        let total = targets.count
        let pct = total == 0 ? 0 : Double(game.toppled) / Double(total)
        let stars = pct >= 0.9 ? 3 : pct >= 0.65 ? 2 : pct >= 0.35 ? 1 : 0
        let coins = game.score / 4 + stars * 15
        let r = DominoResult(level: level.number, score: game.score, toppled: game.toppled, total: total, stars: stars, coins: coins)
        if stars > 0 { Sound.play("win", on: self, gap: 0.5); Haptic.success() } else { Haptic.fail() }
        game.result = r
        game.phase = .done
        onFinish?(r)
    }
}
