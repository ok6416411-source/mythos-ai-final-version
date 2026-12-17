import SwiftUI
import SceneKit

/// Einstieg in Domino-Gott. Bringt seinen eigenen Spielstand mit – kann später ohne Launcher als eigene App laufen.
struct DominoRoot: View {
    var onExit: (() -> Void)?
    @State private var store = DominoStore()
    @State private var playing: Int?
    @State private var shop = false

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.45, green: 0.72, blue: 1.0), Color(red: 0.98, green: 0.80, blue: 0.85)],
                           startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 0) {
                ZStack(alignment: .topLeading) {
                    ToyPreview(make: DominoPreview.scene)
                        .frame(height: 300)
                        .mask(LinearGradient(colors: [.black, .black, .clear], startPoint: .top, endPoint: .bottom))
                    HStack {
                        if let onExit { RoundIconButton(symbol: "chevron.left", action: onExit) }
                        Spacer()
                        RoundIconButton(symbol: "bag.fill") { shop = true }
                    }
                    .padding(.horizontal, 18).padding(.top, 8)
                }
                VStack(spacing: 6) {
                    Text("DOMINO-GOTT").font(.system(size: 40, weight: .black, design: .rounded))
                        .foregroundStyle(.white)
                        .shadow(color: Color(red: 0.25, green: 0.2, blue: 0.55).opacity(0.5), radius: 0, x: 0, y: 4)
                    Text("Zeichne die Kette. Ein Schubs. Chaos.").font(.headline).foregroundStyle(.white.opacity(0.9))
                    HStack(spacing: 8) {
                        StatPill(coin: true, text: Num.short(Double(store.s.coins)))
                        StatPill(symbol: "star.fill", text: "\(store.totalStars)", tint: .arcadeGold)
                        StatPill(symbol: "square.split.1x2.fill", text: Num.short(Double(store.s.toppledTotal)))
                    }
                    .padding(.top, 6)
                }
                .offset(y: -30)

                levelGrid
                    .padding(.horizontal, 18)

                Button { playing = store.s.level } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "play.fill")
                        Text("Level \(store.s.level)")
                    }
                    .font(.system(size: 22, weight: .black, design: .rounded))
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(ArcadeButtonStyle())
                .padding(.horizontal, 24).padding(.vertical, 12)
            }
        }
        .fullScreenCover(item: Binding(get: { playing.map { DominoLevelID(n: $0) } }, set: { playing = $0?.n })) { id in
            DominoPlayView(store: store, levelNumber: id.n) { playing = nil }
        }
        .sheet(isPresented: $shop) { DominoShop(store: store) }
    }

    private var levelGrid: some View {
        let maxLevel = store.s.level
        return ScrollViewReader { proxy in
            ScrollView(showsIndicators: false) {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 4), spacing: 10) {
                    ForEach(1...max(1, maxLevel + 3), id: \.self) { n in
                        let open = n <= maxLevel
                        let world = DominoWorld.all[((n - 1) / 4) % DominoWorld.all.count]
                        Button { if open { playing = n } } label: {
                            VStack(spacing: 4) {
                                if open {
                                    Text("\(n)").font(.system(.title2, design: .rounded).weight(.black))
                                    StarRow(count: store.stars(n))
                                } else {
                                    Image(systemName: "lock.fill").font(.title3.weight(.bold)).opacity(0.7)
                                }
                            }
                            .frame(maxWidth: .infinity, minHeight: 70)
                            .background(alignment: .topTrailing) {
                                Image(systemName: world.symbol).font(.system(size: 12, weight: .bold)).opacity(0.45).padding(7)
                            }
                            .background(.white.opacity(open ? 0.32 : 0.14), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(n == maxLevel ? Color.white : .clear, lineWidth: 3))
                            .foregroundStyle(.white)
                        }
                        .buttonStyle(.plain)
                        .id(n)
                    }
                }
                .padding(.vertical, 4)
            }
            .onAppear { proxy.scrollTo(maxLevel, anchor: .center) }
        }
    }
}

private struct DominoLevelID: Identifiable { let n: Int; var id: Int { n } }

// MARK: - Menü-Bühne

enum DominoPreview {
    static func scene() -> SCNScene {
        let s = Toy.previewScene(skyTop: Toy.rgb(0.45, 0.72, 1.0), skyBottom: Toy.rgb(0.85, 0.92, 1.0),
                                 distance: 8.5, height: 4.6, target: SIMD3(0, 0.5, 0), orbit: 50)
        let ground = Toy.cyl(4.6, 0.5, Toy.rgb(0.6, 0.85, 0.45), segments: 48)
        ground.simdPosition = SIMD3(0, -0.25, 0)
        s.rootNode.addChildNode(ground)
        let rim = Toy.cyl(4.75, 0.4, Toy.rgb(0.62, 0.45, 0.32), segments: 48)
        rim.simdPosition = SIMD3(0, -0.45, 0)
        s.rootNode.addChildNode(rim)
        let skin = DominoSkin.rainbow
        let count = 16
        let cycle = 4.2
        for i in 0..<count {
            let a = -2.4 + Float(i) / Float(count - 1) * 3.6
            let holder = SCNNode()
            holder.simdPosition = SIMD3(cos(a) * 2.8, 0, sin(a) * 2.8)
            holder.simdEulerAngles = SIMD3(0, -a, 0)
            let c = skin.color(i)
            let box = SCNBox(width: 0.5, height: 1, length: 0.16, chamferRadius: 0.04)
            let face = Toy.mat(.white, rough: 0.4)
            face.diffuse.contents = DominoFace.image(c, key: skin.key(i), pipsSeed: i)
            let side = Toy.mat(c.darker(0.08), rough: 0.45)
            box.materials = [face, side, face, side, side, side]
            let d = SCNNode(geometry: box)
            d.pivot = SCNMatrix4MakeTranslation(0, -0.5, 0)
            holder.addChildNode(d)
            s.rootNode.addChildNode(holder)
            let fall = SCNAction.rotateBy(x: 1.25, y: 0, z: 0, duration: 0.22)
            fall.timingMode = .easeIn
            let back = SCNAction.rotateBy(x: -1.25, y: 0, z: 0, duration: 0.35)
            back.timingMode = .easeInEaseOut
            let start = Double(i) * 0.12
            d.runAction(.repeatForever(.sequence([
                .wait(duration: 0.6 + start), fall, .wait(duration: cycle - start - 0.22 - 0.35 - 0.6), back,
            ])))
        }
        let house = Props.house(Toy.rgb(1, 0.85, 0.7), Toy.rgb(0.9, 0.35, 0.3))
        house.simdPosition = SIMD3(cos(1.6) * 2.4, 0, sin(1.6) * 2.4)
        s.rootNode.addChildNode(house)
        let tree = Props.tree()
        tree.simdPosition = SIMD3(-1.2, 0, -1.6)
        s.rootNode.addChildNode(tree)
        let car = Props.car(Toy.rgb(1, 0.4, 0.4))
        car.simdPosition = SIMD3(0.6, 0, 0.2)
        car.simdEulerAngles = SIMD3(0, 0.8, 0)
        s.rootNode.addChildNode(car)
        let crown = Props.crown()
        crown.simdPosition = SIMD3(0, 2.6, 0)
        crown.runAction(.repeatForever(.group([
            .rotateBy(x: 0, y: .pi * 2, z: 0, duration: 4),
            .sequence([.moveBy(x: 0, y: 0.25, z: 0, duration: 1), .moveBy(x: 0, y: -0.25, z: 0, duration: 1)]),
        ])))
        s.rootNode.addChildNode(crown)
        return s
    }
}

// MARK: - Spielbildschirm

struct DominoPlayView: View {
    let store: DominoStore
    @State var levelNumber: Int
    var onClose: () -> Void

    @State private var game = DominoGame()
    @State private var arena: DominoArena?
    @State private var arenaID = UUID()

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if let arena {
                SceneHost(controller: arena)
                    .id(arenaID)
                    .ignoresSafeArea()
            }
            hud
            if let r = game.result, game.phase == .done { resultCard(r) }
        }
        .statusBarHidden()
        .onAppear { if arena == nil { load(levelNumber) } }
        .onChange(of: game.flash) { _, v in
            guard v != nil else { return }
            Task { try? await Task.sleep(for: .seconds(1.3)); game.flash = nil }
        }
    }

    private func load(_ n: Int) {
        levelNumber = n
        let g = DominoGame()
        if let first = store.ownedKinds.first { g.kind = first }
        game = g
        let a = DominoArena(level: DominoLevel.make(n), game: g, skin: store.skin)
        a.onFinish = { r in store.record(r) }
        arena = a
        arenaID = UUID()
    }

    private var world: DominoWorld { DominoWorld.all[((max(1, levelNumber) - 1) / 4) % DominoWorld.all.count] }

    // MARK: Anzeige

    private var hud: some View {
        VStack(spacing: 10) {
            HStack(alignment: .top) {
                RoundIconButton(symbol: "xmark", action: onClose)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Level \(levelNumber)").font(.system(.title3, design: .rounded).weight(.black))
                    Label(world.name, systemImage: world.symbol).font(.caption.weight(.bold)).opacity(0.85)
                }
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.35), radius: 3)
                .padding(.leading, 4)
                Spacer()
                if game.phase == .build {
                    stonePill
                } else {
                    VStack(alignment: .trailing, spacing: 2) {
                        Text("\(game.score)").font(.system(size: 40, weight: .black, design: .rounded)).monospacedDigit()
                            .contentTransition(.numericText())
                            .animation(.snappy, value: game.score)
                        Label("\(game.toppled)/\(game.total)", systemImage: "target").font(.subheadline.weight(.heavy))
                        if game.combo > 1 {
                            Text("COMBO ×\(game.combo)").font(.system(.headline, design: .rounded).weight(.black))
                                .foregroundStyle(Color.arcadeGold)
                                .scaleEffect(1 + min(0.5, CGFloat(game.combo) * 0.03))
                                .animation(.spring(response: 0.25, dampingFraction: 0.4), value: game.combo)
                        }
                    }
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.45), radius: 3)
                }
            }
            .padding(.horizontal, 18).padding(.top, 8)

            if let hint = game.hint {
                Text(hint).font(.subheadline.weight(.bold)).multilineTextAlignment(.center)
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .foregroundStyle(.primary)
                    .padding(.horizontal, 24)
                    .transition(.opacity)
            }
            Spacer()
            if let f = game.flash {
                Text(f).font(.system(size: 36, weight: .black, design: .rounded)).foregroundStyle(Color.arcadeGold)
                    .shadow(color: .black.opacity(0.5), radius: 0, x: 0, y: 3)
                    .transition(.scale.combined(with: .opacity))
            }
            Spacer()

            if game.phase == .build {
                buildBar
            } else if game.phase == .running {
                HStack {
                    Spacer()
                    Button { arena?.finishNow() } label: { Label("Fertig", systemImage: "flag.checkered") }
                        .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
                }
                .padding(.horizontal, 20).padding(.bottom, 14)
            }
        }
        .animation(.spring(response: 0.3, dampingFraction: 0.65), value: game.flash)
        .animation(.easeInOut(duration: 0.25), value: game.hint)
    }

    private var stonePill: some View {
        HStack(spacing: 6) {
            Image(systemName: "square.split.1x2.fill")
            Text("\(game.left)").monospacedDigit().contentTransition(.numericText())
        }
        .font(.system(.title3, design: .rounded).weight(.black))
        .padding(.horizontal, 14).padding(.vertical, 9)
        .background(game.left < 6 ? Color.arcadePink : Color.black.opacity(0.35), in: Capsule())
        .foregroundStyle(.white)
        .animation(.snappy, value: game.left)
    }

    private var buildBar: some View {
        VStack(spacing: 10) {
            if store.ownedKinds.count > 1 {
                HStack(spacing: 8) {
                    ForEach(store.ownedKinds) { k in
                        Button { game.kind = k; Haptic.place() } label: {
                            VStack(spacing: 3) {
                                Image(systemName: k.symbol).font(.system(size: 18, weight: .bold))
                                Text(k.title).font(.caption2.weight(.heavy))
                                Text("\(k.cost)×").font(.system(size: 9, weight: .heavy)).opacity(0.6)
                            }
                            .frame(maxWidth: .infinity, minHeight: 62)
                            .background(game.kind == k ? Color.arcadeGold : Color.white.opacity(0.85),
                                        in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                            .foregroundStyle(.black)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            HStack(spacing: 10) {
                RoundIconButton(symbol: "arrow.uturn.backward") { arena?.undo() }
                RoundIconButton(symbol: "trash") { arena?.clearAll() }
                Button { arena?.start() } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "hand.point.up.left.fill")
                        Text("LOS!")
                    }
                    .font(.system(size: 24, weight: .black, design: .rounded))
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(ArcadeButtonStyle(color: game.placed > 0 ? .arcadeGold : .gray))
                .disabled(game.placed == 0)
            }
        }
        .padding(12)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .padding(.horizontal, 12).padding(.bottom, 8)
    }

    private func resultCard(_ r: DominoResult) -> some View {
        ZStack {
            Color.black.opacity(0.45).ignoresSafeArea()
            VStack(spacing: 14) {
                HStack(spacing: 8) {
                    ForEach(0..<3, id: \.self) { i in
                        Image(systemName: "star.fill")
                            .font(.system(size: i == 1 ? 54 : 42, weight: .black))
                            .foregroundStyle(i < r.stars ? Color.arcadeGold : Color.black.opacity(0.15))
                            .shadow(color: i < r.stars ? .orange.opacity(0.5) : .clear, radius: 8)
                            .offset(y: i == 1 ? -10 : 0)
                    }
                }
                Text(r.stars == 3 ? "TOTALES CHAOS!" : r.stars == 2 ? "Stark!" : r.stars == 1 ? "Geschafft!" : "Fast!")
                    .font(.system(size: 30, weight: .black, design: .rounded))
                HStack(spacing: 0) {
                    stat("Punkte", Text("\(r.score)"))
                    stat("Umgehauen", Text("\(r.percent) %"))
                    stat("Münzen", Text("+\(r.coins)"), coin: true)
                }
                HStack(spacing: 10) {
                    Button { load(levelNumber) } label: { Image(systemName: "arrow.counterclockwise").frame(width: 30) }
                        .buttonStyle(ArcadeButtonStyle(color: Color(white: 0.92)))
                    if r.stars > 0 {
                        Button { load(levelNumber + 1) } label: {
                            Label("Weiter", systemImage: "arrow.right").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(ArcadeButtonStyle())
                    }
                    Button { onClose() } label: { Image(systemName: "house.fill").frame(width: 30) }
                        .buttonStyle(ArcadeButtonStyle(color: Color(white: 0.92)))
                }
                if r.stars == 0 {
                    Text("Ab 35 % umgehauen geht's weiter. Tipp: Führ die Kette um Mauern herum oder nimm Spezialsteine.")
                        .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
            }
            .foregroundStyle(Color(red: 0.15, green: 0.12, blue: 0.3))
            .padding(24)
            .background(.white, in: RoundedRectangle(cornerRadius: 32, style: .continuous))
            .shadow(color: .black.opacity(0.25), radius: 30, y: 10)
            .padding(24)
            .transition(.scale.combined(with: .opacity))
        }
    }

    private func stat(_ t: String, _ v: Text, coin: Bool = false) -> some View {
        VStack(spacing: 3) {
            HStack(spacing: 5) {
                v.font(.system(.title2, design: .rounded).weight(.black)).monospacedDigit()
                if coin { CoinIcon(size: 20) }
            }
            Text(t).font(.caption.weight(.bold)).opacity(0.6)
        }
        .frame(maxWidth: .infinity)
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
                    HStack(spacing: 8) {
                        CoinIcon(size: 26)
                        Text(Num.short(Double(store.s.coins))).font(.system(.title, design: .rounded).weight(.black)).monospacedDigit()
                    }
                    Text("Spezialsteine").font(.title3.weight(.heavy))
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        ForEach(DominoKind.allCases) { k in
                            card(symbol: k.symbol, title: k.title, info: k.info + " Kostet \(k.cost) Steine.",
                                 owned: store.owns(k), selected: false, price: k.price, tint: .arcadeGold) { store.buy(k) }
                        }
                    }
                    Text("Aussehen").font(.title3.weight(.heavy))
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        ForEach(DominoSkin.allCases) { k in
                            card(symbol: "square.split.1x2.fill", title: k.title, info: nil, owned: store.owns(k),
                                 selected: store.s.skin == k.rawValue, price: k.price, tint: Color(uiColor: k.color(3))) { store.choose(k) }
                        }
                    }
                }
                .padding(20)
            }
            .background(Color.arcadeBg)
            .navigationTitle("Shop")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .preferredColorScheme(.dark)
    }

    private func card(symbol: String, title: String, info: String?, owned: Bool, selected: Bool, price: Int,
                      tint: Color, action: @escaping () -> Bool) -> some View {
        Button {
            if action() { Haptic.success() } else { Haptic.fail() }
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Image(systemName: symbol).font(.system(size: 28, weight: .bold)).foregroundStyle(tint)
                        .shadow(color: tint.opacity(0.5), radius: 6)
                    Spacer()
                    if selected { Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.arcadeGold) }
                }
                Text(title).font(.headline.weight(.heavy))
                if let info { Text(info).font(.caption).foregroundStyle(.secondary) }
                HStack(spacing: 4) {
                    if owned {
                        Text(selected ? "Ausgewählt" : "Gekauft").foregroundStyle(.green)
                    } else {
                        CoinIcon(size: 16)
                        Text("\(price)").foregroundStyle(store.s.coins >= price ? Color.arcadeGold : .secondary)
                    }
                }
                .font(.subheadline.weight(.heavy))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(Color.arcadeCard, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(selected ? Color.arcadeGold : .clear, lineWidth: 2))
        }
        .buttonStyle(.plain)
    }
}
