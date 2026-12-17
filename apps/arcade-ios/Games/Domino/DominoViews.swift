import SwiftUI
import SpriteKit

/// Einstieg in Domino-Gott. Bringt seinen eigenen Spielstand mit – kann später ohne Launcher als eigene App laufen.
struct DominoRoot: View {
    var onExit: (() -> Void)?
    @State private var store = DominoStore()
    @State private var playing: Int?
    @State private var shop = false

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.98, green: 0.45, blue: 0.35), Color(red: 0.45, green: 0.20, blue: 0.75)],
                           startPoint: .topLeading, endPoint: .bottomTrailing).ignoresSafeArea()
            HStack(spacing: 24) {
                VStack(alignment: .leading, spacing: 14) {
                    HStack {
                        if let onExit {
                            Button(action: onExit) { Image(systemName: "chevron.left").font(.title3.weight(.heavy)) }
                                .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                        }
                        Spacer()
                    }
                    Text("DOMINO-GOTT").font(.system(size: 40, weight: .black, design: .rounded)).foregroundStyle(.white)
                        .shadow(color: .black.opacity(0.3), radius: 0, x: 0, y: 4)
                    Text("Zeichne die Kette. Ein Schubs. Chaos.").font(.headline).foregroundStyle(.white.opacity(0.85))
                    HStack(spacing: 10) {
                        chip("🪙", Num.short(Double(store.s.coins)))
                        chip("⭐️", "\(store.totalStars)")
                        chip("💥", Num.short(Double(store.s.toppledTotal)))
                    }
                    Spacer()
                    HStack(spacing: 12) {
                        Button { playing = store.s.level } label: {
                            Label("Level \(store.s.level) spielen", systemImage: "play.fill").padding(.horizontal, 8)
                        }
                        .buttonStyle(ArcadeButtonStyle())
                        Button { shop = true } label: { Label("Shop", systemImage: "cart.fill") }
                            .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                    }
                }
                .frame(maxWidth: 360, alignment: .leading)

                levelGrid
            }
            .padding(24)
        }
        .fullScreenCover(item: Binding(get: { playing.map { LevelID(n: $0) } }, set: { playing = $0?.n })) { id in
            DominoPlayView(store: store, levelNumber: id.n) { playing = nil }
        }
        .sheet(isPresented: $shop) { DominoShop(store: store) }
    }

    private var levelGrid: some View {
        let maxLevel = store.s.level
        return ScrollViewReader { proxy in
            ScrollView {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 5), spacing: 10) {
                    ForEach(1...max(1, maxLevel + 2), id: \.self) { n in
                        let open = n <= maxLevel
                        Button { if open { playing = n } } label: {
                            VStack(spacing: 2) {
                                Text(open ? "\(n)" : "🔒").font(.system(.title3, design: .rounded).weight(.heavy))
                                Text(String(repeating: "★", count: store.stars(n)) + String(repeating: "☆", count: 3 - store.stars(n)))
                                    .font(.caption2).foregroundStyle(Color.arcadeGold)
                            }
                            .frame(maxWidth: .infinity, minHeight: 58)
                            .background(.white.opacity(open ? 0.22 : 0.08), in: RoundedRectangle(cornerRadius: 14))
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(n == maxLevel ? Color.arcadeGold : .clear, lineWidth: 3))
                            .foregroundStyle(.white)
                        }
                        .buttonStyle(.plain)
                        .id(n)
                    }
                }
                .padding(4)
            }
            .onAppear { proxy.scrollTo(maxLevel, anchor: .center) }
        }
    }

    private func chip(_ icon: String, _ text: String) -> some View {
        HStack(spacing: 4) { Text(icon); Text(text).monospacedDigit() }
            .font(.headline.weight(.heavy))
            .foregroundStyle(.white)
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(.black.opacity(0.25), in: Capsule())
    }
}

private struct LevelID: Identifiable { let n: Int; var id: Int { n } }

// MARK: - Spielbildschirm

struct DominoPlayView: View {
    let store: DominoStore
    @State var levelNumber: Int
    var onClose: () -> Void

    @State private var game = DominoGame()
    @State private var scene: DominoScene?
    @State private var sceneID = UUID()

    var body: some View {
        ZStack {
            if let scene {
                SpriteView(scene: scene, preferredFramesPerSecond: 120, options: [.ignoresSiblingOrder])
                    .id(sceneID)
                    .ignoresSafeArea()
            }
            hud
            if let r = game.result, game.phase == .done { resultCard(r) }
        }
        .statusBarHidden()
        .onAppear { load(levelNumber) }
        .onChange(of: game.flash) { _, v in
            guard v != nil else { return }
            Task { try? await Task.sleep(for: .seconds(1.2)); game.flash = nil }
        }
    }

    private func load(_ n: Int) {
        levelNumber = n
        let g = DominoGame()
        if let first = store.ownedKinds.first { g.kind = first }
        game = g
        let sc = DominoScene(level: DominoLevel.make(n), game: g, skin: store.skin)
        sc.onFinish = { r in store.record(r) }
        scene = sc
        sceneID = UUID()
    }

    // MARK: Anzeige

    private var hud: some View {
        VStack {
            HStack(alignment: .top) {
                Button(action: onClose) { Image(systemName: "xmark").font(.headline.weight(.heavy)) }
                    .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Level \(levelNumber)").font(.system(.headline, design: .rounded).weight(.heavy))
                    Text(DominoWorld.all[((max(1, levelNumber) - 1) / 4) % DominoWorld.all.count].name).font(.caption.weight(.bold)).opacity(0.8)
                }
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.4), radius: 2)
                Spacer()
                if game.phase == .build {
                    pill("🁢 \(game.left)", highlight: game.left < 5)
                } else {
                    VStack(alignment: .trailing, spacing: 2) {
                        Text("\(game.score)").font(.system(size: 34, weight: .black, design: .rounded)).monospacedDigit()
                            .contentTransition(.numericText())
                            .animation(.snappy, value: game.score)
                        Text("💥 \(game.toppled)/\(game.total)").font(.subheadline.weight(.heavy))
                        if game.combo > 1 {
                            Text("COMBO ×\(game.combo)").font(.system(.headline, design: .rounded).weight(.black))
                                .foregroundStyle(Color.arcadeGold)
                                .scaleEffect(1 + min(0.5, CGFloat(game.combo) * 0.03))
                                .animation(.spring(response: 0.25, dampingFraction: 0.4), value: game.combo)
                        }
                    }
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.5), radius: 2)
                }
            }
            .padding(.horizontal, 20).padding(.top, 12)

            if let hint = game.hint {
                Text(hint).font(.subheadline.weight(.bold)).multilineTextAlignment(.center)
                    .padding(12).background(.black.opacity(0.55), in: RoundedRectangle(cornerRadius: 14))
                    .foregroundStyle(.white).padding(.top, 6)
            }
            Spacer()
            if let f = game.flash {
                Text(f).font(.system(size: 34, weight: .black, design: .rounded)).foregroundStyle(Color.arcadeGold)
                    .shadow(color: .black.opacity(0.6), radius: 0, x: 0, y: 3)
                    .transition(.scale.combined(with: .opacity))
            }
            Spacer()

            if game.phase == .build {
                HStack(spacing: 10) {
                    ForEach(store.ownedKinds) { k in
                        Button { game.kind = k } label: {
                            VStack(spacing: 0) {
                                Text(k.emoji).font(.title3)
                                Text("\(k.title) · \(k.cost)").font(.caption2.weight(.heavy))
                            }
                            .frame(width: 74, height: 48)
                            .background(game.kind == k ? Color.arcadeGold : .white.opacity(0.85), in: RoundedRectangle(cornerRadius: 12))
                            .foregroundStyle(.black)
                        }
                        .buttonStyle(.plain)
                    }
                    Spacer()
                    Button { scene?.undo() } label: { Image(systemName: "arrow.uturn.backward").font(.headline.weight(.heavy)) }
                        .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                    Button { scene?.clearAll() } label: { Image(systemName: "trash").font(.headline.weight(.heavy)) }
                        .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                    Button { scene?.start() } label: { Text("LOS!").font(.system(size: 24, weight: .black, design: .rounded)).padding(.horizontal, 14) }
                        .buttonStyle(ArcadeButtonStyle(color: game.placed > 0 ? .arcadeGold : .gray))
                        .disabled(game.placed == 0)
                }
                .padding(.horizontal, 20).padding(.bottom, 14)
            } else if game.phase == .running {
                HStack {
                    Spacer()
                    Button("Fertig") { scene?.finishNow() }.buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.85)))
                }
                .padding(.horizontal, 20).padding(.bottom, 14)
            }
        }
        .animation(.spring(response: 0.3, dampingFraction: 0.6), value: game.flash)
    }

    private func pill(_ text: String, highlight: Bool) -> some View {
        Text(text).font(.system(.title3, design: .rounded).weight(.heavy)).monospacedDigit()
            .padding(.horizontal, 14).padding(.vertical, 8)
            .background(highlight ? Color.arcadePink : .black.opacity(0.45), in: Capsule())
            .foregroundStyle(.white)
    }

    private func resultCard(_ r: DominoResult) -> some View {
        ZStack {
            Color.black.opacity(0.5).ignoresSafeArea()
            VStack(spacing: 12) {
                HStack(spacing: 8) {
                    ForEach(0..<3, id: \.self) { i in
                        Image(systemName: i < r.stars ? "star.fill" : "star")
                            .font(.system(size: i == 1 ? 50 : 40, weight: .black))
                            .foregroundStyle(i < r.stars ? Color.arcadeGold : .white.opacity(0.4))
                            .offset(y: i == 1 ? -8 : 0)
                    }
                }
                Text(r.stars == 3 ? "TOTALES CHAOS!" : r.stars == 2 ? "Stark!" : r.stars == 1 ? "Geschafft!" : "Fast!")
                    .font(.system(size: 30, weight: .black, design: .rounded))
                HStack(spacing: 18) {
                    stat("Punkte", "\(r.score)")
                    stat("Umgehauen", "\(r.percent) %")
                    stat("Münzen", "+\(r.coins) 🪙")
                }
                HStack(spacing: 12) {
                    Button { load(levelNumber) } label: { Label("Nochmal", systemImage: "arrow.counterclockwise") }
                        .buttonStyle(ArcadeButtonStyle(color: .white))
                    if r.stars > 0 {
                        Button { load(levelNumber + 1) } label: { Label("Weiter", systemImage: "arrow.right") }
                            .buttonStyle(ArcadeButtonStyle())
                    }
                    Button { onClose() } label: { Image(systemName: "house.fill") }
                        .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.8)))
                }
                if r.stars == 0 {
                    Text("Ab 35 % umgehauen geht's weiter. Tipp: Bau über Mauern drüber oder nimm Spezialsteine.")
                        .font(.footnote).foregroundStyle(.white.opacity(0.8)).multilineTextAlignment(.center)
                }
            }
            .foregroundStyle(.white)
            .padding(26)
            .background(Color.arcadeCard, in: RoundedRectangle(cornerRadius: 28))
            .padding(30)
            .transition(.scale.combined(with: .opacity))
        }
    }

    private func stat(_ t: String, _ v: String) -> some View {
        VStack(spacing: 2) {
            Text(v).font(.system(.title2, design: .rounded).weight(.heavy)).monospacedDigit()
            Text(t).font(.caption.weight(.bold)).opacity(0.7)
        }
    }
}

// MARK: - Shop

struct DominoShop: View {
    let store: DominoStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("Spezialsteine").font(.title2.weight(.heavy))
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        ForEach(DominoKind.allCases) { k in
                            card(emoji: k.emoji, title: k.title, info: k.info + " Kostet \(k.cost) Steine.",
                                 owned: store.owns(k), selected: false, price: k.price) { store.buy(k) }
                        }
                    }
                    Text("Aussehen").font(.title2.weight(.heavy))
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        ForEach(DominoSkin.allCases) { k in
                            card(emoji: "🁢", title: k.title, info: nil, owned: store.owns(k), selected: store.s.skin == k.rawValue,
                                 price: k.price, tint: Color(uiColor: k.color(3))) { store.choose(k) }
                        }
                    }
                }
                .padding(20)
            }
            .background(Color.arcadeBg)
            .navigationTitle("Shop · 🪙 \(Num.short(Double(store.s.coins)))")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .preferredColorScheme(.dark)
    }

    private func card(emoji: String, title: String, info: String?, owned: Bool, selected: Bool, price: Int,
                      tint: Color = .white, action: @escaping () -> Bool) -> some View {
        Button {
            if action() { Haptic.success() } else { Haptic.fail() }
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(emoji).font(.largeTitle).foregroundStyle(tint)
                    Spacer()
                    if selected { Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.arcadeGold) }
                }
                Text(title).font(.headline.weight(.heavy))
                if let info { Text(info).font(.caption).foregroundStyle(.secondary) }
                Text(owned ? (selected ? "Ausgewählt" : "Gekauft") : "🪙 \(price)")
                    .font(.subheadline.weight(.heavy))
                    .foregroundStyle(owned ? Color.green : (store.s.coins >= price ? Color.arcadeGold : .secondary))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(Color.arcadeCard, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(selected ? Color.arcadeGold : .clear, lineWidth: 2))
        }
        .buttonStyle(.plain)
    }
}
