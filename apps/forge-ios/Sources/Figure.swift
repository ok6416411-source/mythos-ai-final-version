import SwiftUI

/// Bewegungsablauf einer Übung – die Strichfigur pendelt zwischen zwei Haltungen.
enum Motion: String, Hashable {
    case wallPush, inclinePush, kneePush, pushup, declinePush
    case superman, row, hang, pullup
    case plank, deadBug, sidePlank, legRaise, hollow, lsit, dragonFlag, crunch, mountain
    case squat, lunge, jumpingJack, highKnees, jump, burpee, bridge, calf
    case pike, handstand, benchDip, dip
    case armCircle, stretch, forwardFold, childPose, cobra
    case elbowLever, frogStand, planche, hangKnee, grip, kneeChest
}

/// Haltung in einem 100×100-Feld (Seitenansicht, Blick nach rechts, Boden bei y = 90).
struct Pose {
    var head: CGPoint, neck: CGPoint, hip: CGPoint
    var elbow1: CGPoint, hand1: CGPoint, elbow2: CGPoint, hand2: CGPoint
    var knee1: CGPoint, foot1: CGPoint, knee2: CGPoint, foot2: CGPoint

    init(head: CGPoint, neck: CGPoint, hip: CGPoint, elbow: CGPoint, hand: CGPoint, knee: CGPoint, foot: CGPoint,
         elbow2: CGPoint? = nil, hand2: CGPoint? = nil, knee2: CGPoint? = nil, foot2: CGPoint? = nil) {
        self.head = head; self.neck = neck; self.hip = hip
        self.elbow1 = elbow; self.hand1 = hand; self.elbow2 = elbow2 ?? elbow; self.hand2 = hand2 ?? hand
        self.knee1 = knee; self.foot1 = foot; self.knee2 = knee2 ?? knee; self.foot2 = foot2 ?? foot
    }

    static func mix(_ a: Pose, _ b: Pose, _ t: CGFloat) -> Pose {
        func m(_ p: CGPoint, _ q: CGPoint) -> CGPoint { CGPoint(x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t) }
        return Pose(head: m(a.head, b.head), neck: m(a.neck, b.neck), hip: m(a.hip, b.hip),
                    elbow: m(a.elbow1, b.elbow1), hand: m(a.hand1, b.hand1), knee: m(a.knee1, b.knee1), foot: m(a.foot1, b.foot1),
                    elbow2: m(a.elbow2, b.elbow2), hand2: m(a.hand2, b.hand2), knee2: m(a.knee2, b.knee2), foot2: m(a.foot2, b.foot2))
    }

    func shifted(dy: CGFloat) -> Pose {
        func s(_ p: CGPoint) -> CGPoint { CGPoint(x: p.x, y: p.y + dy) }
        return Pose(head: s(head), neck: s(neck), hip: s(hip), elbow: s(elbow1), hand: s(hand1), knee: s(knee1), foot: s(foot1),
                    elbow2: s(elbow2), hand2: s(hand2), knee2: s(knee2), foot2: s(foot2))
    }
}

private func P(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }

/// Stehend, Arme locker.
private let standing = Pose(head: P(50, 14), neck: P(50, 26), hip: P(50, 54), elbow: P(52, 40), hand: P(53, 53),
                            knee: P(51, 72), foot: P(51, 90), knee2: P(49, 72), foot2: P(48, 90))

extension Motion {
    /// Requisite, die zur Übung gezeichnet wird.
    enum Prop { case none, bar(y: CGFloat), wall, box(x: CGFloat, w: CGFloat, h: CGFloat), bars }

    var prop: Prop {
        switch self {
        case .wallPush, .handstand: return .wall
        case .hang, .pullup, .hangKnee: return .bar(y: 10)
        case .row: return .bar(y: 44)
        case .inclinePush, .benchDip: return .box(x: 64, w: 26, h: 26)
        case .declinePush: return .box(x: 0, w: 22, h: 22)
        case .dip: return .bars
        default: return .none
        }
    }

    /// Statische Halteübungen atmen nur leicht statt sich zu bewegen.
    var isHold: Bool {
        switch self {
        case .plank, .sidePlank, .hollow, .lsit, .pike, .handstand, .hang, .stretch, .forwardFold, .childPose, .cobra, .superman,
             .frogStand, .kneeChest: return true
        default: return false
        }
    }

    var poses: (Pose, Pose) {
        switch self {
        case .pushup, .kneePush:
            let knee = self == .kneePush
            let up = Pose(head: P(87, 50), neck: P(78, 55), hip: P(48, 68), elbow: P(79, 72), hand: P(79, 89),
                          knee: knee ? P(32, 89) : P(31, 79), foot: knee ? P(14, 82) : P(13, 88))
            let down = Pose(head: P(88, 72), neck: P(79, 76), hip: P(48, 80), elbow: P(66, 79), hand: P(79, 89),
                            knee: knee ? P(32, 89) : P(31, 85), foot: knee ? P(14, 82) : P(13, 89))
            return (up, down)
        case .inclinePush:
            let up = Pose(head: P(80, 34), neck: P(72, 40), hip: P(44, 62), elbow: P(72, 52), hand: P(72, 64),
                          knee: P(27, 76), foot: P(12, 89))
            let down = Pose(head: P(82, 50), neck: P(73, 54), hip: P(44, 70), elbow: P(60, 58), hand: P(72, 64),
                            knee: P(27, 80), foot: P(12, 89))
            return (up, down)
        case .declinePush:
            let up = Pose(head: P(88, 64), neck: P(79, 66), hip: P(46, 60), elbow: P(80, 77), hand: P(80, 89),
                          knee: P(30, 66), foot: P(12, 68))
            let down = Pose(head: P(90, 80), neck: P(80, 81), hip: P(46, 70), elbow: P(66, 83), hand: P(80, 89),
                            knee: P(30, 69), foot: P(12, 68))
            return (up, down)
        case .wallPush:
            let a = Pose(head: P(74, 18), neck: P(70, 28), hip: P(55, 55), elbow: P(80, 30), hand: P(90, 30),
                         knee: P(46, 72), foot: P(38, 90))
            let b = Pose(head: P(82, 18), neck: P(77, 28), hip: P(58, 55), elbow: P(80, 40), hand: P(90, 30),
                         knee: P(47, 72), foot: P(38, 90))
            return (a, b)
        case .squat:
            let down = Pose(head: P(57, 32), neck: P(54, 42), hip: P(36, 66), elbow: P(64, 46), hand: P(76, 46),
                            knee: P(58, 70), foot: P(52, 90))
            return (standing.withArms(forward: true), down)
        case .burpee:
            let crouch = Pose(head: P(66, 56), neck: P(60, 62), hip: P(42, 70), elbow: P(64, 76), hand: P(66, 89),
                              knee: P(54, 74), foot: P(44, 90))
            return (crouch, Motion.jumpUp)
        case .jump:
            let down = Pose(head: P(57, 32), neck: P(54, 42), hip: P(36, 66), elbow: P(44, 56), hand: P(34, 62),
                            knee: P(58, 70), foot: P(52, 90))
            return (down, Motion.jumpUp)
        case .lunge:
            let down = Pose(head: P(48, 30), neck: P(48, 42), hip: P(46, 68), elbow: P(50, 54), hand: P(50, 66),
                            knee: P(64, 72), foot: P(66, 90), knee2: P(36, 88), foot2: P(24, 90))
            let up = Pose(head: P(48, 14), neck: P(48, 26), hip: P(47, 54), elbow: P(50, 40), hand: P(51, 53),
                          knee: P(58, 72), foot: P(64, 90), knee2: P(38, 72), foot2: P(28, 90))
            return (up, down)
        case .jumpingJack:
            let a = Pose(head: P(50, 14), neck: P(50, 26), hip: P(50, 54), elbow: P(44, 40), hand: P(42, 54),
                         knee: P(52, 72), foot: P(52, 90), elbow2: P(56, 40), hand2: P(58, 54), knee2: P(48, 72), foot2: P(48, 90))
            let b = Pose(head: P(50, 12), neck: P(50, 24), hip: P(50, 52), elbow: P(36, 16), hand: P(34, 4),
                         knee: P(60, 70), foot: P(66, 88), elbow2: P(64, 16), hand2: P(66, 4), knee2: P(40, 70), foot2: P(34, 88))
            return (a, b)
        case .highKnees:
            let a = Pose(head: P(52, 12), neck: P(51, 24), hip: P(50, 52), elbow: P(58, 34), hand: P(64, 26),
                         knee: P(64, 54), foot: P(58, 70), elbow2: P(44, 38), hand2: P(42, 48), knee2: P(50, 72), foot2: P(50, 90))
            let b = Pose(head: P(52, 12), neck: P(51, 24), hip: P(50, 52), elbow: P(44, 38), hand: P(42, 48),
                         knee: P(50, 72), foot: P(50, 90), elbow2: P(58, 34), hand2: P(64, 26), knee2: P(64, 54), foot2: P(58, 70))
            return (a, b)
        case .plank:
            let a = Pose(head: P(85, 66), neck: P(77, 70), hip: P(49, 76), elbow: P(76, 89), hand: P(90, 89),
                         knee: P(31, 82), foot: P(13, 88))
            return (a, a.shifted(dy: -1.2))
        case .sidePlank:
            let a = Pose(head: P(84, 52), neck: P(76, 58), hip: P(48, 72), elbow: P(78, 76), hand: P(80, 89),
                         knee: P(30, 80), foot: P(13, 88), elbow2: P(72, 44), hand2: P(70, 30))
            return (a, a.shifted(dy: -1.5))
        case .mountain:
            let a = Pose(head: P(87, 50), neck: P(78, 55), hip: P(50, 66), elbow: P(79, 72), hand: P(79, 89),
                         knee: P(62, 76), foot: P(48, 86), knee2: P(32, 78), foot2: P(14, 88))
            let b = Pose(head: P(87, 50), neck: P(78, 55), hip: P(50, 66), elbow: P(79, 72), hand: P(79, 89),
                         knee: P(32, 78), foot: P(14, 88), knee2: P(62, 76), foot2: P(48, 86))
            return (a, b)
        case .hollow:
            let a = Pose(head: P(76, 78), neck: P(70, 82), hip: P(48, 88), elbow: P(84, 76), hand: P(94, 72),
                         knee: P(30, 84), foot: P(12, 78))
            let b = Pose(head: P(78, 74), neck: P(71, 79), hip: P(48, 88), elbow: P(86, 72), hand: P(96, 68),
                         knee: P(30, 82), foot: P(13, 74))
            return (a, b)
        case .deadBug:
            let a = Pose(head: P(82, 84), neck: P(74, 86), hip: P(48, 88), elbow: P(74, 74), hand: P(74, 62),
                         knee: P(46, 70), foot: P(32, 70), elbow2: P(82, 76), hand2: P(92, 72), knee2: P(32, 82), foot2: P(14, 82))
            let b = Pose(head: P(82, 84), neck: P(74, 86), hip: P(48, 88), elbow: P(82, 76), hand: P(92, 72),
                         knee: P(32, 82), foot: P(14, 82), elbow2: P(74, 74), hand2: P(74, 62), knee2: P(46, 70), foot2: P(32, 70))
            return (a, b)
        case .legRaise:
            let a = Pose(head: P(86, 84), neck: P(77, 86), hip: P(50, 88), elbow: P(62, 89), hand: P(54, 89),
                         knee: P(32, 86), foot: P(14, 84))
            let b = Pose(head: P(86, 84), neck: P(77, 86), hip: P(50, 88), elbow: P(62, 89), hand: P(54, 89),
                         knee: P(46, 70), foot: P(42, 52))
            return (a, b)
        case .crunch:
            let a = Pose(head: P(82, 82), neck: P(74, 86), hip: P(50, 88), elbow: P(84, 76), hand: P(80, 80),
                         knee: P(38, 72), foot: P(28, 88))
            let b = Pose(head: P(72, 68), neck: P(66, 76), hip: P(50, 88), elbow: P(74, 64), hand: P(70, 66),
                         knee: P(38, 72), foot: P(28, 88))
            return (a, b)
        case .dragonFlag:
            let a = Pose(head: P(86, 84), neck: P(78, 86), hip: P(56, 60), elbow: P(90, 80), hand: P(94, 88),
                         knee: P(46, 40), foot: P(40, 20))
            let b = Pose(head: P(86, 84), neck: P(78, 86), hip: P(56, 78), elbow: P(90, 80), hand: P(94, 88),
                         knee: P(38, 76), foot: P(20, 74))
            return (a, b)
        case .lsit:
            let a = Pose(head: P(48, 46), neck: P(48, 56), hip: P(48, 80), elbow: P(46, 70), hand: P(46, 89),
                         knee: P(60, 72), foot: P(68, 82))
            return (a, a.shifted(dy: -1.5))
        case .bridge:
            let a = Pose(head: P(86, 86), neck: P(78, 88), hip: P(54, 88), elbow: P(66, 89), hand: P(58, 89),
                         knee: P(38, 72), foot: P(28, 89))
            let b = Pose(head: P(86, 86), neck: P(78, 86), hip: P(54, 70), elbow: P(66, 89), hand: P(58, 89),
                         knee: P(36, 66), foot: P(28, 89))
            return (a, b)
        case .calf:
            let up = standing.shifted(dy: -5)
            var upFixed = up
            upFixed.foot1 = P(51, 90); upFixed.foot2 = P(48, 90)
            return (standing, upFixed)
        case .superman:
            let a = Pose(head: P(84, 82), neck: P(76, 86), hip: P(48, 88), elbow: P(88, 84), hand: P(96, 82),
                         knee: P(30, 88), foot: P(12, 87))
            let b = Pose(head: P(84, 76), neck: P(76, 82), hip: P(48, 88), elbow: P(88, 76), hand: P(96, 72),
                         knee: P(30, 85), foot: P(13, 80))
            return (a, b)
        case .row:
            let a = Pose(head: P(80, 62), neck: P(72, 66), hip: P(44, 76), elbow: P(74, 56), hand: P(76, 44),
                         knee: P(28, 82), foot: P(12, 89))
            let b = Pose(head: P(80, 48), neck: P(72, 52), hip: P(44, 70), elbow: P(62, 50), hand: P(76, 44),
                         knee: P(28, 80), foot: P(12, 89))
            return (a, b)
        case .hang:
            let a = Pose(head: P(50, 28), neck: P(50, 36), hip: P(50, 62), elbow: P(44, 22), hand: P(42, 10),
                         knee: P(51, 76), foot: P(51, 90), elbow2: P(56, 22), hand2: P(58, 10))
            return (a, a.shifted(dy: -1))
        case .pullup:
            let low = Pose(head: P(50, 28), neck: P(50, 36), hip: P(50, 62), elbow: P(44, 22), hand: P(42, 10),
                           knee: P(51, 76), foot: P(50, 88), elbow2: P(56, 22), hand2: P(58, 10))
            let high = Pose(head: P(50, 4), neck: P(50, 14), hip: P(50, 40), elbow: P(36, 18), hand: P(42, 10),
                            knee: P(51, 54), foot: P(50, 66), elbow2: P(64, 18), hand2: P(58, 10))
            return (low, high)
        case .dip:
            let top = Pose(head: P(50, 22), neck: P(50, 32), hip: P(49, 58), elbow: P(50, 42), hand: P(50, 52),
                           knee: P(44, 70), foot: P(52, 80))
            let bottom = Pose(head: P(52, 34), neck: P(51, 44), hip: P(47, 68), elbow: P(38, 48), hand: P(50, 52),
                              knee: P(42, 80), foot: P(50, 90))
            return (top, bottom)
        case .benchDip:
            let top = Pose(head: P(66, 26), neck: P(64, 36), hip: P(62, 60), elbow: P(70, 50), hand: P(74, 64),
                           knee: P(40, 62), foot: P(22, 89))
            let bottom = Pose(head: P(64, 42), neck: P(63, 52), hip: P(61, 76), elbow: P(78, 52), hand: P(74, 64),
                              knee: P(40, 70), foot: P(22, 89))
            return (top, bottom)
        case .pike:
            let a = Pose(head: P(66, 76), neck: P(62, 68), hip: P(48, 40), elbow: P(66, 79), hand: P(70, 89),
                         knee: P(38, 64), foot: P(28, 89))
            let b = Pose(head: P(68, 82), neck: P(63, 72), hip: P(48, 42), elbow: P(60, 82), hand: P(70, 89),
                         knee: P(38, 65), foot: P(28, 89))
            return (a, b)
        case .handstand:
            let a = Pose(head: P(62, 74), neck: P(62, 66), hip: P(64, 38), elbow: P(62, 78), hand: P(62, 89),
                         knee: P(66, 22), foot: P(68, 6))
            return (a, a.shifted(dy: -1))
        case .armCircle:
            let a = Pose(head: P(50, 14), neck: P(50, 26), hip: P(50, 54), elbow: P(38, 24), hand: P(26, 22),
                         knee: P(52, 72), foot: P(52, 90), elbow2: P(62, 24), hand2: P(74, 22), knee2: P(48, 72), foot2: P(48, 90))
            let b = Pose(head: P(50, 14), neck: P(50, 26), hip: P(50, 54), elbow: P(38, 30), hand: P(26, 34),
                         knee: P(52, 72), foot: P(52, 90), elbow2: P(62, 30), hand2: P(74, 34), knee2: P(48, 72), foot2: P(48, 90))
            return (a, b)
        case .stretch:
            let a = Pose(head: P(48, 14), neck: P(48, 26), hip: P(50, 54), elbow: P(36, 26), hand: P(24, 24),
                         knee: P(51, 72), foot: P(51, 90), knee2: P(49, 72), foot2: P(48, 90))
            return (a, a.shifted(dy: -0.8))
        case .forwardFold:
            let a = Pose(head: P(62, 70), neck: P(62, 60), hip: P(46, 50), elbow: P(64, 72), hand: P(64, 86),
                         knee: P(47, 70), foot: P(47, 90))
            return (a, a.shifted(dy: 1))
        case .childPose:
            let a = Pose(head: P(72, 84), neck: P(64, 82), hip: P(38, 78), elbow: P(80, 88), hand: P(92, 89),
                         knee: P(46, 89), foot: P(28, 89))
            return (a, a.shifted(dy: -0.6))
        case .cobra:
            let a = Pose(head: P(82, 56), neck: P(76, 64), hip: P(46, 86), elbow: P(74, 78), hand: P(76, 89),
                         knee: P(28, 88), foot: P(10, 88))
            return (a, a.shifted(dy: -0.8))
        case .elbowLever:
            // Ellbogen in den Bauch, langsam nach vorn kippen, bis die Füße abheben.
            let lean = Pose(head: P(76, 66), neck: P(68, 70), hip: P(46, 76), elbow: P(58, 76), hand: P(62, 89),
                            knee: P(30, 82), foot: P(14, 88))
            let lever = Pose(head: P(84, 72), neck: P(75, 74), hip: P(52, 76), elbow: P(60, 77), hand: P(62, 89),
                             knee: P(34, 75), foot: P(16, 74))
            return (lean, lever)
        case .frogStand:
            let a = Pose(head: P(76, 78), neck: P(68, 72), hip: P(44, 58), elbow: P(60, 76), hand: P(62, 89),
                         knee: P(60, 70), foot: P(44, 74))
            return (a, a.shifted(dy: -1.2))
        case .planche:
            let back = Pose(head: P(84, 52), neck: P(76, 57), hip: P(48, 69), elbow: P(70, 74), hand: P(70, 89),
                            knee: P(31, 80), foot: P(13, 88))
            let lean = Pose(head: P(94, 50), neck: P(85, 55), hip: P(55, 66), elbow: P(72, 74), hand: P(70, 89),
                            knee: P(37, 78), foot: P(19, 88))
            return (back, lean)
        case .hangKnee:
            let low = Pose(head: P(50, 28), neck: P(50, 36), hip: P(50, 62), elbow: P(44, 22), hand: P(42, 10),
                           knee: P(51, 76), foot: P(51, 90), elbow2: P(56, 22), hand2: P(58, 10))
            let high = Pose(head: P(50, 28), neck: P(50, 36), hip: P(48, 60), elbow: P(44, 22), hand: P(42, 10),
                            knee: P(64, 52), foot: P(60, 68), elbow2: P(56, 22), hand2: P(58, 10))
            return (low, high)
        case .grip:
            let open = Pose(head: P(50, 14), neck: P(50, 26), hip: P(50, 54), elbow: P(56, 42), hand: P(68, 40),
                            knee: P(51, 72), foot: P(51, 90), knee2: P(49, 72), foot2: P(48, 90))
            var closed = open
            closed.hand1 = P(66, 37); closed.hand2 = P(66, 37); closed.elbow1 = P(55, 43); closed.elbow2 = P(55, 43)
            return (open, closed)
        case .kneeChest:
            let a = Pose(head: P(86, 84), neck: P(77, 86), hip: P(52, 88), elbow: P(64, 74), hand: P(58, 66),
                         knee: P(56, 62), foot: P(40, 70))
            return (a, a.shifted(dy: -0.6))
        }
    }

    fileprivate static let jumpUp = Pose(head: P(50, 4), neck: P(50, 16), hip: P(50, 42), elbow: P(44, 8), hand: P(42, 0),
                                         knee: P(51, 58), foot: P(52, 74), elbow2: P(56, 8), hand2: P(58, 0))
}

private extension Pose {
    func withArms(forward: Bool) -> Pose {
        var p = self
        if forward { p.elbow1 = P(58, 30); p.hand1 = P(68, 32); p.elbow2 = p.elbow1; p.hand2 = p.hand1 }
        return p
    }
}

/// Animierte Strichfigur – eigene Zeichnung, kein Video nötig.
struct ExerciseFigure: View {
    let motion: Motion
    var color: Color = .orange
    var animate: Bool = true
    var tempo: Double = 1.6

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 45, paused: !animate)) { ctx in
            Canvas { gc, size in
                let (a, b) = motion.poses
                let t0 = ctx.date.timeIntervalSinceReferenceDate
                let period = motion.isHold ? 2.8 : tempo
                let phase = animate ? (1 - cos(2 * .pi * t0 / period)) / 2 : 0
                let eased = CGFloat(phase * phase * (3 - 2 * phase))
                let pose = Pose.mix(a, b, eased)
                let s = min(size.width, size.height) / 100
                let ox = (size.width - 100 * s) / 2, oy = (size.height - 100 * s) / 2
                func p(_ q: CGPoint) -> CGPoint { CGPoint(x: ox + q.x * s, y: oy + q.y * s) }

                // Matte + weicher Schatten unter dem Körper
                let mat = CGRect(origin: p(P(6, 89.5)), size: CGSize(width: 88 * s, height: 3.2 * s))
                gc.fill(Path(roundedRect: mat, cornerRadius: 1.6 * s), with: .color(color.opacity(0.16)))
                let lowY = max(pose.foot1.y, pose.foot2.y, pose.hand1.y, pose.hip.y)
                let near = CGFloat(max(0.25, min(1, 1 - (90 - lowY) / 60)))
                let cx = (pose.hip.x + pose.neck.x) / 2
                let shadow = CGRect(x: p(P(cx, 90)).x - 26 * s * near, y: p(P(cx, 90)).y - 2.2 * s, width: 52 * s * near, height: 4.4 * s)
                gc.fill(Path(ellipseIn: shadow), with: .color(.black.opacity(0.12 * Double(near))))
                drawProp(gc, p: p, s: s)

                func line(_ pts: [CGPoint], _ c: Color, _ w: CGFloat) {
                    var path = Path()
                    path.move(to: p(pts[0]))
                    if pts.count == 3 {
                        // weich gerundete Gelenke
                        path.addQuadCurve(to: p(pts[2]), control: p(CGPoint(x: pts[1].x * 2 - (pts[0].x + pts[2].x) / 2,
                                                                          y: pts[1].y * 2 - (pts[0].y + pts[2].y) / 2)))
                    } else {
                        for q in pts.dropFirst() { path.addLine(to: p(q)) }
                    }
                    gc.stroke(path, with: .color(c), style: StrokeStyle(lineWidth: w * s, lineCap: .round, lineJoin: .round))
                }
                func limbs(_ q: Pose, _ c: Color, _ back: Color) {
                    line([q.neck, q.elbow2, q.hand2], back, 5.4)
                    line([q.hip, q.knee2, q.foot2], back, 6.2)
                    line([q.hip, q.neck], c, 9.5)
                    line([q.hip, q.knee1, q.foot1], c, 6.4)
                    line([q.neck, q.elbow1, q.hand1], c, 5.6)
                    let r = 7 * s
                    let h = p(q.head)
                    gc.fill(Path(ellipseIn: CGRect(x: h.x - r, y: h.y - r, width: 2 * r, height: 2 * r)), with: .color(c))
                }
                // Bewegungsspur: leicht versetzter Schatten der Bewegung
                if animate && !motion.isHold {
                    let trail = CGFloat(max(0, min(1, Double(eased) - 0.18 * sin(2 * .pi * t0 / period))))
                    limbs(Pose.mix(a, b, trail), color.opacity(0.10), color.opacity(0.06))
                }
                limbs(pose, color, color.opacity(0.45))
                // Glanzpunkt + Auge
                let h = p(pose.head)
                gc.fill(Path(ellipseIn: CGRect(x: h.x - 3.4 * s, y: h.y - 4.6 * s, width: 3 * s, height: 2.2 * s)), with: .color(.white.opacity(0.35)))
                let facing: CGFloat = pose.head.x >= pose.neck.x ? 1 : -1
                gc.fill(Path(ellipseIn: CGRect(x: h.x + facing * 2.6 * s - 1.1 * s, y: h.y - 1.6 * s, width: 2.2 * s, height: 2.2 * s)),
                        with: .color(.white.opacity(0.9)))
            }
        }
        .accessibilityHidden(true)
    }

    private func drawProp(_ gc: GraphicsContext, p: (CGPoint) -> CGPoint, s: CGFloat) {
        let propColor = Color.secondary.opacity(0.55)
        switch motion.prop {
        case .none: break
        case .wall:
            var w = Path()
            let x: CGFloat = motion == .handstand ? 72 : 92
            w.move(to: p(P(x, 0))); w.addLine(to: p(P(x, 91)))
            gc.stroke(w, with: .color(propColor), style: StrokeStyle(lineWidth: 3 * s, lineCap: .round))
        case .bar(let y):
            var bar = Path()
            bar.move(to: p(P(motion == .row ? 62 : 22, y))); bar.addLine(to: p(P(motion == .row ? 92 : 78, y)))
            gc.stroke(bar, with: .color(propColor), style: StrokeStyle(lineWidth: 3.2 * s, lineCap: .round))
        case .box(let x, let w, let h):
            let rect = CGRect(origin: p(P(x, 91 - h)), size: CGSize(width: w * s, height: h * s))
            gc.fill(Path(roundedRect: rect, cornerRadius: 2 * s), with: .color(propColor.opacity(0.5)))
        case .bars:
            var bars = Path()
            bars.move(to: p(P(36, 52))); bars.addLine(to: p(P(64, 52)))
            bars.move(to: p(P(40, 52))); bars.addLine(to: p(P(40, 91)))
            bars.move(to: p(P(60, 52))); bars.addLine(to: p(P(60, 91)))
            gc.stroke(bars, with: .color(propColor), style: StrokeStyle(lineWidth: 3 * s, lineCap: .round))
        }
    }
}
