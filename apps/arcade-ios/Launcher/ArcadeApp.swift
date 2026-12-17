import SwiftUI
import SceneKit

@main
struct ArcadeApp: App {
    init() { Sound.setup() }
    var body: some Scene {
        WindowGroup {
            LauncherView()
                .preferredColorScheme(.dark)
                .tint(.arcadeGold)
        }
    }
}

/// Startbildschirm: drei Spiele, jedes in sich geschlossen (eigener Ordner, eigener Spielstand).
struct LauncherView: View {
    enum GameID: String, Identifiable { case domino, loop, tycoon; var id: String { rawValue } }
    @State private var open: GameID?
    @State private var settings = false
    @State private var appear = false

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.10, green: 0.08, blue: 0.24), Color(red: 0.22, green: 0.12, blue: 0.38)],
                           startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            ScrollView(showsIndicators: false) {
                VStack(spacing: 16) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("CHAOS ARCADE").font(.system(size: 32, weight: .black, design: .rounded))
                                .foregroundStyle(LinearGradient(colors: [.arcadeGold, .arcadePink], startPoint: .leading, endPoint: .trailing))
                            Text("Drei Spiele. Kein Ende.").font(.subheadline.weight(.semibold)).foregroundStyle(.white.opacity(0.6))
                        }
                        Spacer()
                        RoundIconButton(symbol: "gearshape.fill") { settings = true }
                    }
                    .padding(.horizontal, 4)
                    card(.domino, title: "Domino-Gott", line: "Zeichne die Kette. Ein Schubs. Chaos.", symbol: "square.split.1x2.fill",
                         colors: [Color(red: 0.45, green: 0.72, blue: 1.0), Color(red: 0.98, green: 0.62, blue: 0.70)], scene: DominoPreview.scene, delay: 0)
                    card(.loop, title: "Zeitschleife", line: "Dein vergangenes Ich hilft dir beim Coup.", symbol: "clock.arrow.circlepath",
                         colors: [Color(red: 0.36, green: 0.30, blue: 0.80), Color(red: 0.55, green: 0.80, blue: 1.0)], scene: LoopPreview.scene, delay: 0.08)
                    card(.tycoon, title: "Orbit Inc.", line: "Bau einen Raketen-Konzern bis ans Ende des Alls.", symbol: "globe.europe.africa.fill",
                         colors: [Color(red: 0.20, green: 0.14, blue: 0.45), Color(red: 0.98, green: 0.58, blue: 0.45)], scene: TycoonPreview.scene, delay: 0.16)
                }
                .padding(18)
            }
        }
        .onAppear { appear = true }
        .fullScreenCover(item: $open) { g in
            switch g {
            case .domino: DominoRoot { open = nil }
            case .loop: LoopRoot { open = nil }
            case .tycoon: TycoonRoot { open = nil }
            }
        }
        .sheet(isPresented: $settings) { SettingsSheet() }
    }

    private func card(_ id: GameID, title: String, line: String, symbol: String, colors: [Color],
                      scene: @escaping () -> SCNScene, delay: Double) -> some View {
        Button { open = id } label: {
            ZStack(alignment: .bottomLeading) {
                LinearGradient(colors: colors, startPoint: .top, endPoint: .bottom)
                ToyPreview(make: scene)
                    .frame(height: 200)
                    .frame(maxHeight: .infinity, alignment: .top)
                LinearGradient(colors: [.clear, .black.opacity(0.45)], startPoint: .center, endPoint: .bottom)
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 4) {
                        Label(title, systemImage: symbol).font(.system(size: 26, weight: .black, design: .rounded))
                        Text(line).font(.subheadline.weight(.semibold)).opacity(0.9).fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer()
                    Image(systemName: "play.fill").font(.system(size: 20, weight: .black))
                        .foregroundStyle(.black)
                        .frame(width: 52, height: 52)
                        .background(Color.arcadeGold, in: Circle())
                        .shadow(color: .black.opacity(0.3), radius: 0, x: 0, y: 3)
                }
                .foregroundStyle(.white)
                .padding(18)
            }
            .frame(height: 280)
            .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 30, style: .continuous).stroke(.white.opacity(0.15), lineWidth: 1))
            .shadow(color: colors[0].opacity(0.35), radius: 18, y: 10)
        }
        .buttonStyle(CardPress())
        .scaleEffect(appear ? 1 : 0.9)
        .opacity(appear ? 1 : 0)
        .animation(.spring(response: 0.5, dampingFraction: 0.75).delay(delay), value: appear)
    }
}

private struct CardPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.snappy(duration: 0.15), value: configuration.isPressed)
    }
}

private struct SettingsSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var sound = GameSettings.sound
    @State private var haptics = GameSettings.haptics

    var body: some View {
        NavigationStack {
            Form {
                Toggle("Töne", isOn: $sound).onChange(of: sound) { _, v in GameSettings.sound = v }
                Toggle("Vibration", isOn: $haptics).onChange(of: haptics) { _, v in GameSettings.haptics = v }
                Section {
                    Text("Alle drei Spiele speichern ihren Fortschritt nur auf diesem iPhone. Kein Konto, keine Werbung.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Einstellungen")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
    }
}
