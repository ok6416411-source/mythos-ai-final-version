import SwiftUI
import SpriteKit

/// Einstieg in Zeitschleife – eigener Spielstand, später einzeln veröffentlichbar.
struct LoopRoot: View {
    var onExit: (() -> Void)?
    @State private var store = LoopStore()
    @State private var playing: Int?

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.05, green: 0.04, blue: 0.16), Color(red: 0.10, green: 0.30, blue: 0.45)],
                           startPoint: .topLeading, endPoint: .bottomTrailing).ignoresSafeArea()
            HStack(spacing: 24) {
                VStack(alignment: .leading, spacing: 14) {
                    if let onExit {
                        Button(action: onExit) { Image(systemName: "chevron.left").font(.title3.weight(.heavy)) }
                            .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                    }
                    Text("ZEITSCHLEIFE").font(.system(size: 40, weight: .black, design: .rounded)).foregroundStyle(.white)
                        .shadow(color: .cyan.opacity(0.6), radius: 12)
                    Text("Du hast ein paar Sekunden. Dann hilft dir dein vergangenes Ich.")
                        .font(.headline).foregroundStyle(.white.opacity(0.85))
                    HStack(spacing: 10) {
                        chip("💎", "\(store.s.heists)")
                        chip("⭐️", "\(store.totalStars)")
                        chip("👥", "\(store.s.clonesUsed)")
                    }
                    Spacer()
                    Button { playing = store.s.level } label: {
                        Label("Tresor \(store.s.level) knacken", systemImage: "play.fill").padding(.horizontal, 8)
                    }
                    .buttonStyle(ArcadeButtonStyle(color: .cyan))
                }
                .frame(maxWidth: 360, alignment: .leading)

                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 5), spacing: 10) {
                            ForEach(1...max(1, store.s.level + 2), id: \.self) { n in
                                let open = n <= store.s.level
                                Button { if open { playing = n } } label: {
                                    VStack(spacing: 2) {
                                        Text(open ? "\(n)" : "🔒").font(.system(.title3, design: .rounded).weight(.heavy))
                                        Text(String(repeating: "★", count: store.stars(n)) + String(repeating: "☆", count: 3 - store.stars(n)))
                                            .font(.caption2).foregroundStyle(.cyan)
                                    }
                                    .frame(maxWidth: .infinity, minHeight: 58)
                                    .background(.white.opacity(open ? 0.14 : 0.05), in: RoundedRectangle(cornerRadius: 14))
                                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(n == store.s.level ? Color.cyan : .clear, lineWidth: 3))
                                    .foregroundStyle(.white)
                                }
                                .buttonStyle(.plain)
                                .id(n)
                            }
                        }
                        .padding(4)
                    }
                    .onAppear { proxy.scrollTo(store.s.level, anchor: .center) }
                }
            }
            .padding(24)
        }
        .fullScreenCover(item: Binding(get: { playing.map { LoopLevelID(n: $0) } }, set: { playing = $0?.n })) { id in
            LoopPlayView(store: store, levelNumber: id.n) { playing = nil }
        }
    }

    private func chip(_ icon: String, _ text: String) -> some View {
        HStack(spacing: 4) { Text(icon); Text(text).monospacedDigit() }
            .font(.headline.weight(.heavy)).foregroundStyle(.white)
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(.white.opacity(0.12), in: Capsule())
    }
}

private struct LoopLevelID: Identifiable { let n: Int; var id: Int { n } }

struct LoopPlayView: View {
    let store: LoopStore
    @State var levelNumber: Int
    var onClose: () -> Void

    @State private var game = LoopGame()
    @State private var scene: LoopScene?
    @State private var sceneID = UUID()

    var body: some View {
        ZStack {
            Color(red: 0.04, green: 0.03, blue: 0.10).ignoresSafeArea()
            if let scene {
                SpriteView(scene: scene, preferredFramesPerSecond: 120, options: [.ignoresSiblingOrder])
                    .id(sceneID)
                    .padding(.vertical, 44)
                    .ignoresSafeArea(edges: .horizontal)
            }
            hud
            if let r = game.result, game.phase == .won { resultCard(r) }
        }
        .statusBarHidden()
        .onAppear { load(levelNumber) }
    }

    private func load(_ n: Int) {
        levelNumber = n
        let g = LoopGame()
        game = g
        let sc = LoopScene(level: LoopLevel.make(n), game: g)
        sc.onWin = { r in store.record(r) }
        scene = sc
        sceneID = UUID()
    }

    private var hud: some View {
        VStack {
            HStack(spacing: 12) {
                Button(action: onClose) { Image(systemName: "xmark").font(.headline.weight(.heavy)) }
                    .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                Text("Tresor \(levelNumber)").font(.system(.headline, design: .rounded).weight(.heavy)).foregroundStyle(.white)
                timerBar
                HStack(spacing: 4) {
                    ForEach(1...max(1, game.maxLoops), id: \.self) { i in
                        Circle()
                            .fill(i < game.loop ? Color.cyan : i == game.loop ? .white : .white.opacity(0.18))
                            .frame(width: 10, height: 10)
                            .overlay(Circle().stroke(i == game.par ? Color.arcadeGold : .clear, lineWidth: 2).padding(-3))
                    }
                }
                Spacer(minLength: 0)
                Button { scene?.undoClone() } label: { Image(systemName: "person.fill.xmark").font(.headline.weight(.heavy)) }
                    .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                    .disabled(game.loop <= 1)
                Button { scene?.restartAll() } label: { Image(systemName: "arrow.counterclockwise").font(.headline.weight(.heavy)) }
                    .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
            }
            .padding(.horizontal, 16).padding(.top, 6)
            Spacer()
            if let m = game.message, game.phase != .won {
                Text(m).font(.subheadline.weight(.bold)).multilineTextAlignment(.center)
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .background(.black.opacity(0.65), in: Capsule())
                    .foregroundStyle(.white)
                    .padding(.bottom, 8)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.spring(response: 0.35, dampingFraction: 0.8), value: game.message)
    }

    private var timerBar: some View {
        let f = game.duration > 0 ? game.timeLeft / game.duration : 0
        return ZStack(alignment: .leading) {
            Capsule().fill(.white.opacity(0.15))
            Capsule().fill(f < 0.25 ? Color.arcadePink : .cyan)
                .frame(width: max(8, 160 * f))
        }
        .frame(width: 160, height: 12)
        .overlay(Text(String(format: "%.1f s", game.timeLeft)).font(.caption2.weight(.heavy)).foregroundStyle(.white).offset(x: 104))
    }

    private func resultCard(_ r: LoopResult) -> some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
            VStack(spacing: 12) {
                Text("💎").font(.system(size: 54))
                HStack(spacing: 8) {
                    ForEach(0..<3, id: \.self) { i in
                        Image(systemName: i < r.stars ? "star.fill" : "star")
                            .font(.system(size: 34, weight: .black))
                            .foregroundStyle(i < r.stars ? Color.cyan : .white.opacity(0.35))
                    }
                }
                Text(r.stars == 3 ? "Perfekter Coup!" : "Tresor geknackt!").font(.system(size: 30, weight: .black, design: .rounded))
                Text("\(r.loops) Schleifen · Bestwert \(r.par)").font(.headline).opacity(0.8)
                HStack(spacing: 12) {
                    Button { load(levelNumber) } label: { Label("Nochmal", systemImage: "arrow.counterclockwise") }
                        .buttonStyle(ArcadeButtonStyle(color: .white))
                    Button { load(levelNumber + 1) } label: { Label("Nächster Tresor", systemImage: "arrow.right") }
                        .buttonStyle(ArcadeButtonStyle(color: .cyan))
                    Button { onClose() } label: { Image(systemName: "house.fill") }
                        .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.8)))
                }
            }
            .foregroundStyle(.white)
            .padding(26)
            .background(Color(red: 0.08, green: 0.10, blue: 0.24), in: RoundedRectangle(cornerRadius: 28))
            .padding(30)
        }
    }
}
