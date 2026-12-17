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

/// Selbst erzeugte Soundeffekte (Resources/Sounds), gedrosselt pro Sound, mit kleinem Spieler-Pool.
enum Sound {
    static var enabled = GameSettings.sound
    private static var last: [String: TimeInterval] = [:]
    private static var pool: [String: [AVAudioPlayer]] = [:]

    static func setup() {
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        for n in ["click", "boom", "pop", "whoosh", "win", "place"] { _ = player(n) }
    }

    private static func player(_ name: String) -> AVAudioPlayer? {
        var list = pool[name] ?? []
        if let free = list.first(where: { !$0.isPlaying }) { return free }
        guard list.count < 6, let url = Bundle.main.url(forResource: name, withExtension: "wav"),
              let p = try? AVAudioPlayer(contentsOf: url) else { return list.first }
        p.prepareToPlay()
        list.append(p)
        pool[name] = list
        return p
    }

    static func play(_ name: String, gap: TimeInterval = 0.04, volume: Float = 1, pitch: Float = 1) {
        guard enabled else { return }
        let now = CACurrentMediaTime()
        if let l = last[name], now - l < gap { return }
        last[name] = now
        guard let p = player(name) else { return }
        p.volume = volume
        p.enableRate = pitch != 1
        p.rate = pitch
        p.currentTime = 0
        p.play()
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


/// Goldmünze als Symbol – statt Emoji.
struct CoinIcon: View {
    var size: CGFloat = 18
    var body: some View {
        ZStack {
            Circle().fill(LinearGradient(colors: [Color(red: 1, green: 0.88, blue: 0.35), Color(red: 0.95, green: 0.62, blue: 0.1)],
                                         startPoint: .top, endPoint: .bottom))
            Circle().stroke(Color(red: 0.8, green: 0.45, blue: 0.05), lineWidth: size * 0.09).padding(size * 0.16)
            Image(systemName: "star.fill").font(.system(size: size * 0.38, weight: .black)).foregroundStyle(Color(red: 0.85, green: 0.5, blue: 0.05))
        }
        .frame(width: size, height: size)
        .shadow(color: .black.opacity(0.25), radius: 0, x: 0, y: size * 0.06)
    }
}

/// Runde Info-Pille mit SF-Symbol oder Münze.
struct StatPill: View {
    var symbol: String?
    var coin = false
    var text: String
    var tint: Color = .white
    var body: some View {
        HStack(spacing: 6) {
            if coin { CoinIcon(size: 18) }
            if let symbol { Image(systemName: symbol).font(.system(size: 14, weight: .heavy)).foregroundStyle(tint) }
            Text(text).font(.system(.subheadline, design: .rounded).weight(.heavy)).monospacedDigit()
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 12).padding(.vertical, 7)
        .background(.black.opacity(0.28), in: Capsule())
    }
}

/// Runder Glas-Knopf mit SF-Symbol.
struct RoundIconButton: View {
    let symbol: String
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 17, weight: .heavy))
                .frame(width: 44, height: 44)
                .background(.ultraThinMaterial, in: Circle())
                .overlay(Circle().stroke(.white.opacity(0.25), lineWidth: 1))
                .foregroundStyle(.white)
        }
        .buttonStyle(.plain)
    }
}

/// Sterne-Reihe für Level-Karten.
struct StarRow: View {
    let count: Int
    var size: CGFloat = 10
    var tint: Color = .arcadeGold
    var body: some View {
        HStack(spacing: 2) {
            ForEach(0..<3, id: \.self) { i in
                Image(systemName: "star.fill").font(.system(size: size, weight: .black))
                    .foregroundStyle(i < count ? tint : .white.opacity(0.22))
            }
        }
    }
}
