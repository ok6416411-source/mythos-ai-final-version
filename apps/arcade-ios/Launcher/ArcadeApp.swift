import SwiftUI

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
            LinearGradient(colors: [Color(red: 0.07, green: 0.05, blue: 0.18), Color(red: 0.18, green: 0.08, blue: 0.30)],
                           startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 16) {
                HStack {
                    Text("CHAOS ARCADE").font(.system(size: 34, weight: .black, design: .rounded))
                        .foregroundStyle(LinearGradient(colors: [.arcadeGold, .arcadePink], startPoint: .leading, endPoint: .trailing))
                    Spacer()
                    Button { settings = true } label: { Image(systemName: "gearshape.fill").font(.title3) }
                        .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.15), foreground: .white))
                }
                HStack(spacing: 16) {
                    card(.domino, title: "Domino-Gott", line: "Zeichne die Kette. Ein Schubs. Chaos.", emoji: "🁢💥",
                         colors: [Color(red: 1.0, green: 0.45, blue: 0.35), Color(red: 0.50, green: 0.20, blue: 0.80)], delay: 0)
                    card(.loop, title: "Zeitschleife", line: "Dein vergangenes Ich hilft dir beim Coup.", emoji: "⏪💎",
                         colors: [Color(red: 0.05, green: 0.55, blue: 0.75), Color(red: 0.08, green: 0.10, blue: 0.35)], delay: 0.08)
                    card(.tycoon, title: "Orbit Inc.", line: "Bau einen Raketen-Konzern bis ans Ende des Alls.", emoji: "🚀🪐",
                         colors: [Color(red: 0.95, green: 0.70, blue: 0.20), Color(red: 0.80, green: 0.25, blue: 0.30)], delay: 0.16)
                }
            }
            .padding(24)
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

    private func card(_ id: GameID, title: String, line: String, emoji: String, colors: [Color], delay: Double) -> some View {
        Button { open = id } label: {
            VStack(alignment: .leading, spacing: 8) {
                Text(emoji).font(.system(size: 54))
                Spacer()
                Text(title).font(.system(size: 26, weight: .black, design: .rounded))
                Text(line).font(.subheadline.weight(.semibold)).opacity(0.85).fixedSize(horizontal: false, vertical: true)
                HStack {
                    Spacer()
                    Image(systemName: "play.circle.fill").font(.system(size: 36))
                }
            }
            .foregroundStyle(.white)
            .padding(18)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .background(LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            .shadow(color: colors[0].opacity(0.45), radius: 16, y: 8)
        }
        .buttonStyle(CardPress())
        .scaleEffect(appear ? 1 : 0.85)
        .opacity(appear ? 1 : 0)
        .animation(.spring(response: 0.5, dampingFraction: 0.7).delay(delay), value: appear)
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
