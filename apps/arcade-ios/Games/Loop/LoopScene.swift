import SpriteKit
import UIKit

/// Zeitschleife: Du hast X Sekunden. Danach spult die Zeit zurück und dein letzter Versuch läuft als Klon mit.
final class LoopScene: SKScene {
    let game: LoopGame
    let level: LoopLevel
    var onWin: ((LoopResult) -> Void)?

    private let T: CGFloat = 40
    private let rate: Double = 30            // Aufnahme-Bilder pro Sekunde
    private let speedTiles: CGFloat = 4.4

    private var clones: [[CGPoint]] = []
    private var cloneNodes: [SKNode] = []
    private var recording: [CGPoint] = []
    private var player = SKNode()
    private var playerPos = CGPoint.zero
    private var loopT: Double = 0
    private var lastTime: TimeInterval = 0
    private var input = CGVector.zero
    private var origin: CGPoint?
    private let stick = SKNode()
    private let knob = SKShapeNode(circleOfRadius: 18)
    private var guardNodes: [SKNode] = []
    private var plateNodes: [Int: [SKShapeNode]] = [:]
    private var doorNodes: [Int: [SKSpriteNode]] = [:]
    private var laserNodes: [Int: [SKSpriteNode]] = [:]
    private var pressed: Set<Int> = []
    private var lastHUD: Double = -1
    private var treasureCenter = CGPoint.zero

    private let hues: [CGFloat] = [0.55, 0.85, 0.13, 0.33, 0.72, 0.02, 0.45, 0.62]

    init(level: LoopLevel, game: LoopGame) {
        self.level = level
        self.game = game
        super.init(size: CGSize(width: CGFloat(LoopLevel.cols) * 40, height: CGFloat(LoopLevel.rows) * 40))
        scaleMode = .aspectFit
        backgroundColor = UIColor(red: 0.04, green: 0.03, blue: 0.10, alpha: 1)
    }

    required init?(coder: NSCoder) { fatalError("nicht genutzt") }

    // MARK: Koordinaten

    private func center(_ c: Int, _ r: Int) -> CGPoint {
        CGPoint(x: (CGFloat(c) + 0.5) * T, y: (CGFloat(LoopLevel.rows - 1 - r) + 0.5) * T)
    }

    private func cell(_ p: CGPoint) -> (c: Int, r: Int) {
        (Int(floor(p.x / T)), LoopLevel.rows - 1 - Int(floor(p.y / T)))
    }

    // MARK: Aufbau

    override func didMove(to view: SKView) {
        guard children.isEmpty else { return }
        view.isMultipleTouchEnabled = false
        buildMap()
        buildGuards()
        player = makeActor(hue: 0.5, live: true, label: nil)
        addChild(player)
        stick.zPosition = 80
        let ring = SKShapeNode(circleOfRadius: 46)
        ring.strokeColor = UIColor(white: 1, alpha: 0.35)
        ring.lineWidth = 3
        ring.fillColor = UIColor(white: 1, alpha: 0.06)
        stick.addChild(ring)
        knob.fillColor = UIColor(white: 1, alpha: 0.5)
        knob.strokeColor = .clear
        stick.addChild(knob)
        stick.isHidden = true
        addChild(stick)
        game.duration = level.duration
        game.maxLoops = level.maxClones + 1
        game.par = level.par
        resetLoop(addClone: false, message: level.number == 1
                  ? "Halt den Finger aufs Feld und zieh, um zu laufen. Steh auf der gelben Platte – die Tür geht auf."
                  : "Bewegen startet die Zeit.")
    }

    private func buildMap() {
        // Boden-Raster
        for r in 0..<LoopLevel.rows {
            for c in 0..<LoopLevel.cols {
                let p = center(c, r)
                switch level.tile(c, r) {
                case .wall:
                    let glow = SKSpriteNode(texture: Tex.dot, size: CGSize(width: T * 1.6, height: T * 1.6))
                    glow.color = UIColor(red: 0.55, green: 0.3, blue: 1, alpha: 1)
                    glow.colorBlendFactor = 1
                    glow.alpha = 0.12
                    glow.position = p
                    glow.zPosition = 0
                    addChild(glow)
                    let w = SKSpriteNode(color: UIColor(red: 0.30, green: 0.18, blue: 0.62, alpha: 1), size: CGSize(width: T, height: T))
                    w.position = p
                    w.zPosition = 2
                    let top = SKSpriteNode(color: UIColor(red: 0.62, green: 0.45, blue: 1, alpha: 1), size: CGSize(width: T - 8, height: T - 8))
                    top.zPosition = 0.1
                    w.addChild(top)
                    addChild(w)
                default:
                    let f = SKSpriteNode(color: (r + c) % 2 == 0 ? UIColor(red: 0.08, green: 0.07, blue: 0.18, alpha: 1)
                                                                 : UIColor(red: 0.10, green: 0.09, blue: 0.22, alpha: 1),
                                         size: CGSize(width: T, height: T))
                    f.position = p
                    f.zPosition = 1
                    addChild(f)
                }
                switch level.tile(c, r) {
                case .door(let id):
                    let d = SKSpriteNode(color: UIColor(red: 1, green: 0.25, blue: 0.35, alpha: 1), size: CGSize(width: T * 0.5, height: T))
                    d.position = p
                    d.zPosition = 3
                    addChild(d)
                    doorNodes[id, default: []].append(d)
                case .plate(let id):
                    let pl = SKShapeNode(circleOfRadius: T * 0.34)
                    pl.position = p
                    pl.zPosition = 3
                    pl.lineWidth = 4
                    pl.strokeColor = id >= 10 ? UIColor(red: 1, green: 0.35, blue: 0.4, alpha: 1) : UIColor(red: 1, green: 0.82, blue: 0.2, alpha: 1)
                    pl.fillColor = pl.strokeColor.withAlphaComponent(0.15)
                    addChild(pl)
                    plateNodes[id, default: []].append(pl)
                    let icon = SKLabelNode(text: id >= 10 ? "⚡︎" : "◆")
                    icon.fontSize = 14
                    icon.fontColor = pl.strokeColor
                    icon.verticalAlignmentMode = .center
                    icon.zPosition = 1
                    pl.addChild(icon)
                case .laser(let id):
                    let beam = SKSpriteNode(color: UIColor(red: 1, green: 0.15, blue: 0.25, alpha: 1), size: CGSize(width: 5, height: T))
                    beam.position = p
                    beam.zPosition = 4
                    beam.run(.repeatForever(.sequence([.fadeAlpha(to: 0.6, duration: 0.08), .fadeAlpha(to: 1, duration: 0.08)])))
                    addChild(beam)
                    laserNodes[id, default: []].append(beam)
                case .treasure:
                    treasureCenter = p
                    let glow = SKSpriteNode(texture: Tex.dot, size: CGSize(width: T * 2, height: T * 2))
                    glow.color = .cyan
                    glow.colorBlendFactor = 1
                    glow.alpha = 0.3
                    glow.position = p
                    glow.zPosition = 3
                    glow.run(.repeatForever(.sequence([.scale(to: 1.2, duration: 0.6), .scale(to: 0.9, duration: 0.6)])))
                    addChild(glow)
                    let gem = SKSpriteNode(texture: Tex.emoji("💎", size: T), size: CGSize(width: T * 0.9, height: T * 0.9))
                    gem.position = p
                    gem.zPosition = 5
                    gem.run(.repeatForever(.sequence([.moveBy(x: 0, y: 4, duration: 0.5), .moveBy(x: 0, y: -4, duration: 0.5)])))
                    addChild(gem)
                default: break
                }
            }
        }
    }

    private func buildGuards() {
        for _ in level.guards {
            let n = SKNode()
            let cone = SKSpriteNode(texture: Tex.dot, size: CGSize(width: T * 1.5, height: T * 1.5))
            cone.color = .red
            cone.colorBlendFactor = 1
            cone.alpha = 0.25
            n.addChild(cone)
            let bot = SKSpriteNode(texture: Tex.emoji("🤖", size: T), size: CGSize(width: T * 0.85, height: T * 0.85))
            bot.zPosition = 1
            n.addChild(bot)
            n.zPosition = 20
            addChild(n)
            guardNodes.append(n)
        }
    }

    private func makeActor(hue: CGFloat, live: Bool, label: String?) -> SKNode {
        let n = SKNode()
        let color = UIColor(hue: hue, saturation: live ? 0.5 : 0.75, brightness: 1, alpha: 1)
        let glow = SKSpriteNode(texture: Tex.dot, size: CGSize(width: T * 1.3, height: T * 1.3))
        glow.color = color
        glow.colorBlendFactor = 1
        glow.alpha = live ? 0.45 : 0.25
        n.addChild(glow)
        let body = SKShapeNode(circleOfRadius: T * 0.3)
        body.fillColor = live ? .white : color.withAlphaComponent(0.55)
        body.strokeColor = color
        body.lineWidth = 4
        n.addChild(body)
        if let label {
            let l = SKLabelNode(fontNamed: "AvenirNext-Heavy")
            l.text = label
            l.fontSize = 14
            l.fontColor = .white
            l.verticalAlignmentMode = .center
            l.zPosition = 1
            n.addChild(l)
        } else {
            let trail = SKEmitterNode()
            trail.particleTexture = Tex.dot
            trail.particleBirthRate = 50
            trail.particleLifetime = 0.45
            trail.particleScale = 0.18
            trail.particleScaleSpeed = -0.35
            trail.particleAlphaSpeed = -2
            trail.particleColor = color
            trail.particleColorBlendFactor = 1
            trail.targetNode = self
            trail.zPosition = -1
            n.addChild(trail)
        }
        n.zPosition = live ? 30 : 25
        return n
    }

    // MARK: Schleife

    private func resetLoop(addClone: Bool, message: String?) {
        if addClone {
            clones.append(recording)
            let node = makeActor(hue: hues[(clones.count - 1) % hues.count], live: false, label: "\(clones.count)")
            addChild(node)
            cloneNodes.append(node)
        }
        recording = []
        loopT = 0
        playerPos = center(level.start.c, level.start.r)
        player.position = playerPos
        for (i, rec) in clones.enumerated() { cloneNodes[i].position = rec.first ?? playerPos }
        input = .zero
        origin = nil
        stick.isHidden = true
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
        cloneNodes.removeLast().removeFromParent()
        resetLoop(addClone: false, message: "Letzter Klon gelöscht.")
    }

    func restartAll() {
        guard game.phase != .won else { return }
        clones.removeAll()
        cloneNodes.forEach { $0.removeFromParent() }
        cloneNodes.removeAll()
        resetLoop(addClone: false, message: "Alles auf Anfang.")
    }

    // MARK: Steuerung

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let t = touches.first, game.phase == .waiting || game.phase == .running else { return }
        let p = t.location(in: self)
        origin = p
        stick.position = p
        knob.position = .zero
        stick.isHidden = false
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let t = touches.first, let o = origin else { return }
        let p = t.location(in: self)
        var d = CGVector(dx: p.x - o.x, dy: p.y - o.y)
        let len = hypot(d.dx, d.dy)
        let maxLen: CGFloat = 46
        if len > maxLen { d = CGVector(dx: d.dx / len * maxLen, dy: d.dy / len * maxLen) }
        knob.position = CGPoint(x: d.dx, y: d.dy)
        input = len < 6 ? .zero : CGVector(dx: d.dx / maxLen, dy: d.dy / maxLen)
        if game.phase == .waiting && input != .zero {
            game.phase = .running
            game.message = nil
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { release() }
    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { release() }

    private func release() {
        origin = nil
        input = .zero
        stick.isHidden = true
    }

    // MARK: Spielschleife

    override func update(_ currentTime: TimeInterval) {
        let dt = lastTime == 0 ? 1.0 / 60 : min(1.0 / 30, currentTime - lastTime)
        lastTime = currentTime
        guard game.phase == .running else { return }

        loopT += dt
        for (i, rec) in clones.enumerated() {
            cloneNodes[i].position = sample(rec, loopT)
        }
        positionGuards()
        updateMechanisms(force: false)
        movePlayer(CGFloat(dt))
        while Double(recording.count) / rate <= loopT { recording.append(playerPos) }

        if loopT - lastHUD > 0.05 || loopT < lastHUD {
            lastHUD = loopT
            game.timeLeft = max(0, level.duration - loopT)
        }

        // Schatz erreicht?
        if hypot(playerPos.x - treasureCenter.x, playerPos.y - treasureCenter.y) < T * 0.5 {
            win()
            return
        }
        // Laser oder Wache?
        let (c, r) = cell(playerPos)
        if case .laser(let id) = level.tile(c, r), !pressed.contains(id), abs(playerPos.x - center(c, r).x) < T * 0.3 {
            caught("Vom Laser erwischt!")
            return
        }
        for g in guardNodes where hypot(g.position.x - playerPos.x, g.position.y - playerPos.y) < T * 0.62 {
            caught("Die Wache hat dich gesehen!")
            return
        }
        if loopT >= level.duration { timeUp() }
    }

    private func sample(_ rec: [CGPoint], _ t: Double) -> CGPoint {
        guard !rec.isEmpty else { return center(level.start.c, level.start.r) }
        let f = t * rate
        let i = min(rec.count - 1, Int(f))
        let j = min(rec.count - 1, i + 1)
        let a = CGFloat(f - Double(Int(f)))
        return CGPoint(x: rec[i].x + (rec[j].x - rec[i].x) * a, y: rec[i].y + (rec[j].y - rec[i].y) * a)
    }

    private func positionGuards() {
        for (i, g) in level.guards.enumerated() where i < guardNodes.count {
            let cycle = (loopT + g.offset).truncatingRemainder(dividingBy: g.period * 2)
            let f = cycle < g.period ? cycle / g.period : 2 - cycle / g.period
            let eased = CGFloat((1 - cos(f * .pi)) / 2)
            let a = center(g.col, g.rowA), b = center(g.col, g.rowB)
            guardNodes[i].position = CGPoint(x: a.x, y: a.y + (b.y - a.y) * eased)
        }
    }

    private func updateMechanisms(force: Bool) {
        var now = Set<Int>()
        let actors = [playerPos] + cloneNodes.map(\.position)
        for p in actors {
            let (c, r) = cell(p)
            if case .plate(let id) = level.tile(c, r) { now.insert(id) }
        }
        guard force || now != pressed else { return }
        let newly = now.subtracting(pressed)
        pressed = now
        if !newly.isEmpty && !force {
            Haptic.tick()
            Sound.play("pop", on: self, gap: 0.08)
        }
        for (id, plates) in plateNodes {
            for pl in plates { pl.fillColor = pl.strokeColor.withAlphaComponent(pressed.contains(id) ? 0.75 : 0.15) }
        }
        for (id, doors) in doorNodes {
            let open = pressed.contains(id)
            for d in doors {
                d.run(.group([.fadeAlpha(to: open ? 0.12 : 1, duration: 0.15), .scaleY(to: open ? 0.15 : 1, duration: 0.15)]))
                d.color = open ? UIColor(red: 0.2, green: 1, blue: 0.5, alpha: 1) : UIColor(red: 1, green: 0.25, blue: 0.35, alpha: 1)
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

    private func overlapsBlocking(_ p: CGPoint, ignoring: Set<Int>) -> Bool {
        let rad = T * 0.3
        let (c0, r0) = cell(p)
        for dc in -1...1 {
            for dr in -1...1 {
                let c = c0 + dc, r = r0 + dr
                guard blocks(c, r), !ignoring.contains(r * 100 + c) else { continue }
                let ctr = center(c, r)
                let nx = max(ctr.x - T / 2, min(p.x, ctr.x + T / 2))
                let ny = max(ctr.y - T / 2, min(p.y, ctr.y + T / 2))
                if hypot(p.x - nx, p.y - ny) < rad { return true }
            }
        }
        return false
    }

    private func movePlayer(_ dt: CGFloat) {
        guard input != .zero else { return }
        // Kacheln, in denen man gerade steckt (z. B. Tür ging zu), blockieren nicht – sonst steckt man fest
        var stuck = Set<Int>()
        let (c0, r0) = cell(playerPos)
        for dc in -1...1 { for dr in -1...1 where blocks(c0 + dc, r0 + dr) {
            let ctr = center(c0 + dc, r0 + dr)
            if abs(playerPos.x - ctr.x) < T / 2 + T * 0.28 && abs(playerPos.y - ctr.y) < T / 2 + T * 0.28 { stuck.insert((r0 + dr) * 100 + c0 + dc) }
        } }
        let v = speedTiles * T * dt
        var next = playerPos
        next.x += input.dx * v
        if overlapsBlocking(next, ignoring: stuck) {
            next.x = playerPos.x
            // Ecken-Hilfe: Ist die Kachel in Laufrichtung frei, sanft auf ihre Mitte rutschen (Türen!)
            let dirC = input.dx > 0 ? 1 : -1
            if abs(input.dx) > 0.3, !blocks(c0 + dirC, r0) {
                next.y += max(-v, min(v, center(c0, r0).y - next.y))
                if overlapsBlocking(next, ignoring: stuck) { next.y = playerPos.y }
            }
        }
        let afterX = next
        next.y += input.dy * v
        if overlapsBlocking(next, ignoring: stuck) {
            next.y = afterX.y
            let dirR = input.dy > 0 ? -1 : 1
            if abs(input.dy) > 0.3, !blocks(c0, r0 + dirR) {
                next.x += max(-v, min(v, center(c0, r0).x - next.x))
                if overlapsBlocking(next, ignoring: stuck) { next.x = afterX.x }
            }
        }
        playerPos = next
        player.position = next
    }

    private func timeUp() {
        Sound.play("whoosh", on: self, gap: 0.3)
        Haptic.boom()
        rewindFlash()
        if clones.count < level.maxClones {
            resetLoop(addClone: true, message: "⏪ Zeit zurück! Klon \(clones.count + 1) wiederholt deinen Weg.")
        } else {
            resetLoop(addClone: false, message: "Maximal \(level.maxClones) Klone – lösch einen oder fang neu an.")
        }
    }

    private func caught(_ text: String) {
        game.phase = .caught
        Haptic.fail()
        Sound.play("boom", on: self, gap: 0.3)
        let flash = SKSpriteNode(color: .red, size: size)
        flash.position = CGPoint(x: size.width / 2, y: size.height / 2)
        flash.zPosition = 100
        flash.alpha = 0.45
        addChild(flash)
        flash.run(.sequence([.fadeOut(withDuration: 0.5), .removeFromParent()]))
        run(.sequence([.wait(forDuration: 0.7), .run { [weak self] in
            self?.resetLoop(addClone: false, message: "\(text) Versuch's nochmal – deine Klone bleiben.")
        }]))
    }

    private func rewindFlash() {
        let flash = SKSpriteNode(color: .cyan, size: size)
        flash.position = CGPoint(x: size.width / 2, y: size.height / 2)
        flash.zPosition = 100
        flash.alpha = 0.35
        addChild(flash)
        flash.run(.sequence([.fadeOut(withDuration: 0.45), .removeFromParent()]))
    }

    private func win() {
        game.phase = .won
        let loops = clones.count + 1
        let stars = loops <= level.par ? 3 : loops <= level.par + 1 ? 2 : 1
        let e = burstEmitter(color: .cyan, count: 140, speed: 300, scale: 0.3)
        e.position = treasureCenter
        e.zPosition = 90
        addChild(e)
        Sound.play("win", on: self, gap: 0.5)
        Haptic.success()
        let r = LoopResult(level: level.number, loops: loops, par: level.par, stars: stars)
        game.result = r
        onWin?(r)
    }
}
