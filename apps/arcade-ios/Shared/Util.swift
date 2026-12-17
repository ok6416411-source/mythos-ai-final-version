import SpriteKit
import SwiftUI
import UIKit
import AVFoundation

/// Wiederholbarer Zufall: gleiches Level = gleiche Welt.
struct SeededRNG: RandomNumberGenerator {
    private var state: UInt64
    init(seed: UInt64) { state = seed &+ 0x9E37_79B9_7F4A_7C15 }
    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}

/// Texturen werden einmal gezeichnet und wiederverwendet.
enum Tex {
    static var cache: [String: SKTexture] = [:]

    static func emoji(_ e: String, size: CGFloat) -> SKTexture {
        let px = (size * 2).rounded()
        let key = "e-\(e)-\(px)"
        if let t = cache[key] { return t }
        let img = UIGraphicsImageRenderer(size: CGSize(width: px, height: px)).image { _ in
            let s = NSAttributedString(string: e, attributes: [.font: UIFont.systemFont(ofSize: px * 0.84)])
            let b = s.size()
            s.draw(at: CGPoint(x: (px - b.width) / 2, y: (px - b.height) / 2))
        }
        let t = SKTexture(image: img)
        cache[key] = t
        return t
    }

    static var dot: SKTexture {
        if let t = cache["dot"] { return t }
        let img = UIGraphicsImageRenderer(size: CGSize(width: 32, height: 32)).image { ctx in
            UIColor.white.setFill()
            ctx.cgContext.fillEllipse(in: CGRect(x: 0, y: 0, width: 32, height: 32))
        }
        let t = SKTexture(image: img)
        cache["dot"] = t
        return t
    }

    static func gradient(top: UIColor, bottom: UIColor) -> SKTexture {
        let k = "g-\(top.description)-\(bottom.description)"
        if let t = cache[k] { return t }
        let img = UIGraphicsImageRenderer(size: CGSize(width: 8, height: 256)).image { ctx in
            let cs = CGColorSpaceCreateDeviceRGB()
            if let g = CGGradient(colorsSpace: cs, colors: [top.cgColor, bottom.cgColor] as CFArray, locations: [0, 1]) {
                ctx.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: 256), options: [])
            }
        }
        let t = SKTexture(image: img)
        cache[k] = t
        return t
    }
}

/// Gemeinsame Einstellungen (Ton, Vibration). Jedes Spiel liest sie nur – so bleibt es später einzeln lauffähig.
enum GameSettings {
    static var sound: Bool {
        get { UserDefaults.standard.object(forKey: "arcade.sound") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "arcade.sound"); Sound.enabled = newValue }
    }
    static var haptics: Bool {
        get { UserDefaults.standard.object(forKey: "arcade.haptics") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "arcade.haptics"); Haptic.enabled = newValue }
    }
}

/// Kurze Vibrationen, gedrosselt, damit lange Ketten nicht zu viel rattern.
enum Haptic {
    private static let light = UIImpactFeedbackGenerator(style: .light)
    private static let heavy = UIImpactFeedbackGenerator(style: .heavy)
    private static let soft = UIImpactFeedbackGenerator(style: .soft)
    private static var last: TimeInterval = 0
    static var enabled = GameSettings.haptics

    static func tick() {
        guard enabled else { return }
        let now = CACurrentMediaTime()
        guard now - last > 0.05 else { return }
        last = now
        light.impactOccurred(intensity: 0.6)
    }
    static func place() { if enabled { soft.impactOccurred(intensity: 0.5) } }
    static func boom() { if enabled { heavy.impactOccurred() } }
    static func success() { if enabled { UINotificationFeedbackGenerator().notificationOccurred(.success) } }
    static func fail() { if enabled { UINotificationFeedbackGenerator().notificationOccurred(.error) } }
}

/// Selbst erzeugte Soundeffekte (Resources/Sounds), gedrosselt pro Sound.
enum Sound {
    static var enabled = GameSettings.sound
    private static var last: [String: TimeInterval] = [:]
    private static var actions: [String: SKAction] = [:]

    static func setup() {
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
    }

    static func play(_ name: String, on node: SKNode, gap: TimeInterval = 0.04) {
        guard enabled else { return }
        let now = CACurrentMediaTime()
        if let l = last[name], now - l < gap { return }
        last[name] = now
        let a = actions[name] ?? SKAction.playSoundFileNamed("\(name).wav", waitForCompletion: false)
        actions[name] = a
        node.run(a)
    }
}

extension Color {
    static let arcadeBg = Color(red: 0.09, green: 0.07, blue: 0.20)
    static let arcadeCard = Color(red: 0.16, green: 0.13, blue: 0.32)
    static let arcadeGold = Color(red: 1.0, green: 0.78, blue: 0.15)
    static let arcadePink = Color(red: 1.0, green: 0.36, blue: 0.55)
    static let arcadeViolet = Color(red: 0.55, green: 0.30, blue: 1.0)
}

/// Dicker, wippender Knopf im Arcade-Stil.
struct ArcadeButtonStyle: ButtonStyle {
    var color: Color = .arcadeGold
    var foreground: Color = .black
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.headline, design: .rounded).weight(.heavy))
            .foregroundStyle(foreground)
            .padding(.horizontal, 20).padding(.vertical, 12)
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(color)
                    .shadow(color: .black.opacity(0.35), radius: 0, x: 0, y: configuration.isPressed ? 1 : 4)
            )
            .offset(y: configuration.isPressed ? 3 : 0)
            .animation(.snappy(duration: 0.12), value: configuration.isPressed)
    }
}

/// Große Zahlen kurz: 1,2 Tsd. · 3,4 Mio. · 5,6 Mrd. …
enum Num {
    static func short(_ v: Double) -> String {
        let units = ["", " Tsd.", " Mio.", " Mrd.", " Bio.", " Brd.", " Trio.", " Trd.", " Qua.", " Qud."]
        var x = v, i = 0
        while abs(x) >= 1000 && i < units.count - 1 { x /= 1000; i += 1 }
        if i == 0 {
            if x < 10 && x.rounded() != x { return String(format: "%.1f", x).replacingOccurrences(of: ".", with: ",") }
            return String(Int(x.rounded(.down)))
        }
        let f = x >= 100 ? "%.0f" : x >= 10 ? "%.1f" : "%.2f"
        return String(format: f, x).replacingOccurrences(of: ".", with: ",") + units[i]
    }
}

/// Partikel-Explosion ohne Asset-Datei.
func burstEmitter(color: UIColor, count: Int, speed: CGFloat = 220, scale: CGFloat = 0.22) -> SKEmitterNode {
    let e = SKEmitterNode()
    e.particleTexture = Tex.dot
    e.particleBirthRate = 5000
    e.numParticlesToEmit = count
    e.particleLifetime = 0.7
    e.particleLifetimeRange = 0.4
    e.particleSpeed = speed
    e.particleSpeedRange = speed * 0.6
    e.emissionAngleRange = .pi * 2
    e.particleScale = scale
    e.particleScaleRange = scale * 0.6
    e.particleScaleSpeed = -scale * 1.1
    e.particleAlphaSpeed = -1.2
    e.particleColor = color
    e.particleColorBlendFactor = 1
    e.yAcceleration = -320
    e.run(.sequence([.wait(forDuration: 1.6), .removeFromParent()]))
    return e
}
