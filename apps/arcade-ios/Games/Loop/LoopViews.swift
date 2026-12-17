import SwiftUI
import SceneKit

/// Einstieg in Zeitschleife – eigener Spielstand, später einzeln veröffentlichbar.
struct LoopRoot: View {
    var onExit: (() -> Void)?
    @State private var store = LoopStore()
    @State private var playing: Int?

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.36, green: 0.30, blue: 0.80), Color(red: 0.62, green: 0.85, blue: 1.0)],
                           startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 0) {
                ZStack(alignment: .topLeading) {
                    ToyPreview(make: LoopPreview.scene)
                        .frame(height: 300)
                        .mask(LinearGradient(colors: [.black, .black, .clear], startPoint: .top, endPoint: .bottom))
                    if let onExit {
                        RoundIconButton(symbol: "chevron.left", action: onExit).padding(.horizontal, 18).padding(.top, 8)
                    }
                }
                VStack(spacing: 6) {
                    Text("ZEITSCHLEIFE").font(.system(size: 40, weight: .black, design: .rounded))
                        .foregroundStyle(.white)
                        .shadow(color: Color(red: 0.2, green: 0.1, blue: 0.5).opacity(0.5), radius: 0, x: 0, y: 4)
                    Text("Ein paar Sekunden. Dann hilft dir dein vergangenes Ich.").font(.headline)
                        .foregroundStyle(.white.opacity(0.9)).multilineTextAlignment(.center)
                    HStack(spacing: 8) {
                        StatPill(symbol: "diamond.fill", text: "\(store.s.heists)", tint: .cyan)
                        StatPill(symbol: "star.fill", text: "\(store.totalStars)", tint: .arcadeGold)
                        StatPill(symbol: "person.2.fill", text: "\(store.s.clonesUsed)")
                    }
                    .padding(.top, 6)
                }
                .padding(.horizontal, 20)
                .offset(y: -30)

                ScrollViewReader { proxy in
                    ScrollView(showsIndicators: false) {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 4), spacing: 10) {
                            ForEach(1...max(1, store.s.level + 3), id: \.self) { n in
                                let open = n <= store.s.level
                                Button { if open { playing = n } } label: {
                                    VStack(spacing: 4) {
                                        if open {
                                            Text("\(n)").font(.system(.title2, design: .rounded).weight(.black))
                                            StarRow(count: store.stars(n), tint: .cyan)
                                        } else {
                                            Image(systemName: "lock.fill").font(.title3.weight(.bold)).opacity(0.7)
                                        }
                                    }
                                    .frame(maxWidth: .infinity, minHeight: 70)
                                    .background(.white.opacity(open ? 0.28 : 0.12), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(n == store.s.level ? Color.white : .clear, lineWidth: 3))
                                    .foregroundStyle(.white)
                                }
                                .buttonStyle(.plain)
                                .id(n)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                    .onAppear { proxy.scrollTo(store.s.level, anchor: .center) }
                }
                .padding(.horizontal, 18)

                Button { playing = store.s.level } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "play.fill")
                        Text("Tresor \(store.s.level)")
                    }
                    .font(.system(size: 22, weight: .black, design: .rounded))
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(ArcadeButtonStyle(color: Color(red: 0.4, green: 0.95, blue: 0.9)))
                .padding(.horizontal, 24).padding(.vertical, 12)
            }
        }
        .fullScreenCover(item: Binding(get: { playing.map { LoopLevelID(n: $0) } }, set: { playing = $0?.n })) { id in
            LoopPlayView(store: store, levelNumber: id.n) { playing = nil }
        }
    }
}

private struct LoopLevelID: Identifiable { let n: Int; var id: Int { n } }

// MARK: - Menü-Bühne

enum LoopPreview {
    static func scene() -> SCNScene {
        let s = Toy.previewScene(skyTop: Toy.rgb(0.36, 0.3, 0.8), skyBottom: Toy.rgb(0.75, 0.72, 1.0),
                                 distance: 8, height: 5.5, target: SIMD3(0, 0.4, 0), orbit: 45)
        let floor = Toy.box(7, 0.3, 7, Toy.rgb(0.93, 0.91, 1.0), chamfer: 0.12)
        floor.simdPosition = SIMD3(0, -0.15, 0)
        s.rootNode.addChildNode(floor)
        for i in 0..<7 {
            for (x, z) in [(Float(i) - 3, Float(-3)), (Float(-3), Float(i) - 3)] {
                let w = Toy.box(1, 0.9, 1, Toy.rgb(0.6, 0.48, 0.95), chamfer: 0.06)
                w.simdPosition = SIMD3(x, 0.45, z)
                s.rootNode.addChildNode(w)
            }
        }
        let plate = Toy.cyl(0.36, 0.08, Toy.rgb(1, 0.82, 0.25))
        plate.simdPosition = SIMD3(-1.5, 0.04, 1)
        s.rootNode.addChildNode(plate)
        let laser = Toy.box(4, 0.05, 0.05, .red)
        laser.geometry?.materials = [Toy.glow(Toy.rgb(1, 0.2, 0.3), intensity: 1.6)]
        laser.simdPosition = SIMD3(0.5, 0.5, -0.5)
        laser.runAction(.repeatForever(.sequence([.fadeOpacity(to: 0.15, duration: 0.6), .wait(duration: 0.6), .fadeOpacity(to: 1, duration: 0.2), .wait(duration: 1)])))
        s.rootNode.addChildNode(laser)
        let gem = Props.gem(Toy.rgb(0.3, 0.95, 1))
        gem.simdPosition = SIMD3(1.8, 1.0, -1.8)
        gem.runAction(.repeatForever(.group([
            .rotateBy(x: 0, y: .pi * 2, z: 0, duration: 3),
            .sequence([.moveBy(x: 0, y: 0.2, z: 0, duration: 0.8), .moveBy(x: 0, y: -0.2, z: 0, duration: 0.8)]),
        ])))
        s.rootNode.addChildNode(gem)
        let ped = Toy.cyl(0.38, 0.35, Toy.rgb(0.95, 0.92, 1))
        ped.simdPosition = SIMD3(1.8, 0.175, -1.8)
        s.rootNode.addChildNode(ped)
        // Spieler und zwei Klone laufen versetzt im Kreis
        let colors: [(UIColor, CGFloat)] = [(Toy.rgb(0.98, 0.98, 1), 1), (UIColor(hue: 0.55, saturation: 0.6, brightness: 1, alpha: 1), 0.6),
                                            (UIColor(hue: 0.88, saturation: 0.6, brightness: 1, alpha: 1), 0.6)]
        for (i, c) in colors.enumerated() {
            let holder = SCNNode()
            holder.simdEulerAngles = SIMD3(0, Float(i) * 2.1, 0)
            let b = Props.bean(c.0, alpha: c.1)
            b.simdPosition = SIMD3(1.3, 0, 0)
            b.simdEulerAngles = SIMD3(0, .pi, 0)
            holder.addChildNode(b)
            holder.runAction(.repeatForever(.rotateBy(x: 0, y: .pi * 2, z: 0, duration: 5)))
            b.runAction(.repeatForever(.sequence([.moveBy(x: 0, y: 0.08, z: 0, duration: 0.12), .moveBy(x: 0, y: -0.08, z: 0, duration: 0.12)])))
            s.rootNode.addChildNode(holder)
        }
        return s
    }
}

// MARK: - Spielbildschirm

struct LoopPlayView: View {
    let store: LoopStore
    @State var levelNumber: Int
    var onClose: () -> Void

    @State private var game = LoopGame()
    @State private var arena: LoopArena?
    @State private var arenaID = UUID()
    @State private var flashOpacity = 0.0

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if let arena {
                SceneHost(controller: arena)
                    .id(arenaID)
                    .ignoresSafeArea()
            }
            (game.flash == .caught ? Color.red : Color.cyan)
                .opacity(flashOpacity)
                .ignoresSafeArea()
                .allowsHitTesting(false)
            hud
            if let r = game.result, game.phase == .won { resultCard(r) }
        }
        .statusBarHidden()
        .onAppear { if arena == nil { load(levelNumber) } }
        .onChange(of: game.flashID) { _, _ in
            flashOpacity = 0.4
            withAnimation(.easeOut(duration: 0.5)) { flashOpacity = 0 }
        }
    }

    private func load(_ n: Int) {
        levelNumber = n
        let g = LoopGame()
        game = g
        let a = LoopArena(level: LoopLevel.make(n), game: g)
        a.onWin = { r in store.record(r) }
        arena = a
        arenaID = UUID()
    }

    private var hud: some View {
        VStack(spacing: 10) {
            HStack(spacing: 10) {
                RoundIconButton(symbol: "xmark", action: onClose)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Tresor \(levelNumber)").font(.system(.title3, design: .rounded).weight(.black))
                    HStack(spacing: 5) {
                        ForEach(1...max(1, game.maxLoops), id: \.self) { i in
                            Circle()
                                .fill(i < game.loop ? Color.cyan : i == game.loop ? .white : .white.opacity(0.25))
                                .frame(width: 9, height: 9)
                                .overlay(Circle().stroke(i == game.par ? Color.arcadeGold : .clear, lineWidth: 2).padding(-3))
                        }
                    }
                }
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.3), radius: 3)
                Spacer()
                RoundIconButton(symbol: "person.fill.xmark") { arena?.undoClone() }
                    .opacity(game.loop <= 1 ? 0.4 : 1)
                    .disabled(game.loop <= 1)
                RoundIconButton(symbol: "arrow.counterclockwise") { arena?.restartAll() }
            }
            .padding(.horizontal, 18).padding(.top, 8)
            timerBar.padding(.horizontal, 18)
            Spacer()
            if let m = game.message, game.phase != .won {
                Text(m).font(.subheadline.weight(.bold)).multilineTextAlignment(.center)
                    .padding(.horizontal, 18).padding(.vertical, 12)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .padding(.horizontal, 24).padding(.bottom, 24)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .allowsHitTesting(false)
            }
        }
        .animation(.spring(response: 0.35, dampingFraction: 0.8), value: game.message)
    }

    private var timerBar: some View {
        let f = game.duration > 0 ? game.timeLeft / game.duration : 0
        return HStack(spacing: 10) {
            Image(systemName: "clock.arrow.circlepath").font(.system(size: 15, weight: .heavy))
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(.white.opacity(0.25))
                    Capsule().fill(f < 0.25 ? Color.arcadePink : Color(red: 0.4, green: 0.95, blue: 0.9))
                        .frame(width: max(10, geo.size.width * f))
                }
            }
            .frame(height: 12)
            Text(String(format: "%.1f s", game.timeLeft)).font(.system(.subheadline, design: .rounded).weight(.heavy)).monospacedDigit()
                .frame(width: 54, alignment: .trailing)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 14).padding(.vertical, 9)
        .background(.black.opacity(0.28), in: Capsule())
    }

    private func resultCard(_ r: LoopResult) -> some View {
        ZStack {
            Color.black.opacity(0.45).ignoresSafeArea()
            VStack(spacing: 14) {
                Image(systemName: "diamond.fill").font(.system(size: 56, weight: .black))
                    .foregroundStyle(LinearGradient(colors: [.cyan, Color(red: 0.3, green: 0.5, blue: 1)], startPoint: .top, endPoint: .bottom))
                    .shadow(color: .cyan.opacity(0.5), radius: 12)
                HStack(spacing: 8) {
                    ForEach(0..<3, id: \.self) { i in
                        Image(systemName: "star.fill")
                            .font(.system(size: i == 1 ? 46 : 36, weight: .black))
                            .foregroundStyle(i < r.stars ? Color.arcadeGold : Color.black.opacity(0.15))
                            .offset(y: i == 1 ? -8 : 0)
                    }
                }
                Text(r.stars == 3 ? "Perfekter Coup!" : "Tresor geknackt!").font(.system(size: 30, weight: .black, design: .rounded))
                Text("\(r.loops) Schleifen · Bestwert \(r.par)").font(.headline).opacity(0.7)
                HStack(spacing: 10) {
                    Button { load(levelNumber) } label: { Image(systemName: "arrow.counterclockwise").frame(width: 30) }
                        .buttonStyle(ArcadeButtonStyle(color: Color(white: 0.92)))
                    Button { load(levelNumber + 1) } label: {
                        Label("Nächster Tresor", systemImage: "arrow.right").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(ArcadeButtonStyle(color: Color(red: 0.4, green: 0.95, blue: 0.9)))
                    Button { onClose() } label: { Image(systemName: "house.fill").frame(width: 30) }
                        .buttonStyle(ArcadeButtonStyle(color: Color(white: 0.92)))
                }
            }
            .foregroundStyle(Color(red: 0.15, green: 0.12, blue: 0.3))
            .padding(24)
            .background(.white, in: RoundedRectangle(cornerRadius: 32, style: .continuous))
            .shadow(color: .black.opacity(0.25), radius: 30, y: 10)
            .padding(24)
        }
    }
}
