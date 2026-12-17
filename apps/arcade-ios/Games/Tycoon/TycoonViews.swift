import SwiftUI
import SceneKit

/// Einstieg in Orbit Inc. – eigener Spielstand, später einzeln veröffentlichbar.
struct TycoonRoot: View {
    var onExit: (() -> Void)?
    @State private var game = TycoonGame()
    @State private var arena: TycoonArena?
    @State private var confirmPrestige = false
    @Environment(\.scenePhase) private var phase

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .top) {
                Color(red: 0.10, green: 0.09, blue: 0.22).ignoresSafeArea()
                VStack(spacing: 0) {
                    ZStack(alignment: .top) {
                        if let arena {
                            SceneHost(controller: arena)
                        }
                        topBar.padding(.top, geo.safeAreaInsets.top + 6)
                    }
                    .frame(height: geo.size.height * 0.46 + geo.safeAreaInsets.top)
                    stations
                        .background(
                            UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous)
                                .fill(Color(red: 0.12, green: 0.11, blue: 0.26))
                                .ignoresSafeArea(edges: .bottom)
                        )
                        .offset(y: -24)
                        .padding(.bottom, -24)
                }
                .ignoresSafeArea(edges: .top)
                if let t = game.toast {
                    Text(t).font(.subheadline.weight(.heavy)).multilineTextAlignment(.center)
                        .padding(.horizontal, 16).padding(.vertical, 10)
                        .background(Color.arcadeViolet, in: Capsule())
                        .foregroundStyle(.white)
                        .shadow(color: .black.opacity(0.3), radius: 10, y: 4)
                        .padding(.top, geo.size.height * 0.36)
                        .transition(.scale.combined(with: .opacity))
                }
            }
        }
        .onAppear { if arena == nil { arena = TycoonArena(game: game) } }
        .animation(.spring(response: 0.35, dampingFraction: 0.75), value: game.toast)
        .task {
            var last = Date()
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(50))
                let now = Date()
                game.tick(min(1, now.timeIntervalSince(last)))
                last = now
            }
        }
        .onChange(of: game.toast) { _, v in
            guard v != nil else { return }
            Task { try? await Task.sleep(for: .seconds(2.6)); game.toast = nil }
        }
        .onChange(of: phase) { _, p in if p != .active { game.save() } }
        .onDisappear { game.save() }
        .alert("Willkommen zurück!", isPresented: Binding(get: { game.offlineGain != nil }, set: { if !$0 { game.offlineGain = nil } })) {
            Button("Einsammeln") { game.offlineGain = nil }
        } message: {
            Text("Deine Fabrik hat weitergearbeitet: +\(Num.short(game.offlineGain ?? 0)) Geld")
        }
        .alert("Neue Galaxie starten?", isPresented: $confirmPrestige) {
            Button("Abbrechen", role: .cancel) {}
            Button("Los!") { game.prestige() }
        } message: {
            Text("Geld, Stationen und Planeten werden zurückgesetzt. Du bekommst \(game.dustOnPrestige) Sternenstaub – jeder bringt dauerhaft +10 % auf alle Einnahmen.")
        }
    }

    // MARK: Kopfzeile

    private var topBar: some View {
        VStack(spacing: 10) {
            HStack(spacing: 10) {
                if let onExit { RoundIconButton(symbol: "chevron.left", action: onExit) }
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 6) {
                        CoinIcon(size: 24)
                        Text(Num.short(game.s.money)).font(.system(size: 28, weight: .black, design: .rounded)).monospacedDigit()
                            .contentTransition(.numericText())
                    }
                    Text("\(Num.short(game.incomeRate)) pro Sekunde · \(Num.short(Double(game.s.launches))) Starts")
                        .font(.caption.weight(.bold)).opacity(0.85)
                }
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.45), radius: 3)
                Spacer()
                Menu {
                    ForEach(0...game.s.unlocked, id: \.self) { i in
                        let p = Planet.at(i)
                        Button("\(p.name) · ×\(Num.short(p.mult))") { game.choosePlanet(i) }
                    }
                } label: {
                    HStack(spacing: 6) {
                        Circle().fill(planetColor(game.planet)).frame(width: 14, height: 14)
                        Text(game.planet.name).font(.subheadline.weight(.heavy))
                        Image(systemName: "chevron.down").font(.caption2.weight(.heavy))
                    }
                    .padding(.horizontal, 12).padding(.vertical, 10)
                    .background(.ultraThinMaterial, in: Capsule())
                    .foregroundStyle(.white)
                }
            }
            HStack(spacing: 8) {
                Button { game.startBoost() } label: {
                    Label(game.boosting ? "2× aktiv" : game.boostReady ? "2× Geld" : "lädt …", systemImage: "bolt.fill")
                        .font(.subheadline.weight(.heavy))
                }
                .buttonStyle(ArcadeButtonStyle(color: game.boosting ? .arcadePink : game.boostReady ? .arcadeGold : .gray))
                .disabled(!game.boostReady)
                if game.dustOnPrestige > 0 {
                    Button { confirmPrestige = true } label: {
                        Label("+\(game.dustOnPrestige)", systemImage: "sparkles").font(.subheadline.weight(.heavy))
                    }
                    .buttonStyle(ArcadeButtonStyle(color: .arcadeViolet, foreground: .white))
                }
                Spacer()
                Text("Gebäude antippen = Turbo").font(.caption2.weight(.bold)).foregroundStyle(.white.opacity(0.75))
                    .shadow(color: .black.opacity(0.4), radius: 2)
            }
        }
        .padding(.horizontal, 16)
    }

    private func planetColor(_ p: Planet) -> Color { Color(red: p.color.0, green: p.color.1, blue: p.color.2) }

    // MARK: Stationen

    private var stations: some View {
        VStack(spacing: 10) {
            Capsule().fill(.white.opacity(0.25)).frame(width: 40, height: 5).padding(.top, 10)
            Picker("Menge", selection: $game.buy) {
                ForEach(BuyAmount.allCases) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 14)
            ScrollView(showsIndicators: false) {
                VStack(spacing: 8) {
                    ForEach(0..<5, id: \.self) { i in StationRow(game: game, index: i) }
                    unlockCard
                    if game.s.dust > 0 {
                        Label("Sternenstaub \(game.s.dust) · +\(game.s.dust * 10) % auf alles", systemImage: "sparkles")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.white.opacity(0.7))
                    }
                }
                .padding(.horizontal, 14).padding(.bottom, 30)
            }
        }
    }

    private var unlockCard: some View {
        let p = game.nextPlanet
        let can = game.s.money >= p.cost
        return Button { game.unlockNext() } label: {
            HStack(spacing: 12) {
                ZStack {
                    Circle().fill(RadialGradient(colors: [planetColor(p), planetColor(p).opacity(0.6)], center: .topLeading,
                                                 startRadius: 2, endRadius: 30))
                    if p.ring {
                        Ellipse().stroke(Color(red: 1, green: 0.9, blue: 0.6), lineWidth: 3)
                            .frame(width: 52, height: 14).rotationEffect(.degrees(-18))
                    }
                }
                .frame(width: 40, height: 40)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Nächstes Ziel: \(p.name)").font(.headline.weight(.heavy))
                    Text("Raketen bringen ×\(Num.short(p.mult))").font(.caption.weight(.bold)).opacity(0.75)
                }
                Spacer()
                HStack(spacing: 4) {
                    CoinIcon(size: 16)
                    Text(Num.short(p.cost)).font(.subheadline.weight(.heavy)).monospacedDigit()
                }
            }
            .padding(12)
            .foregroundStyle(can ? .black : .white)
            .background(can ? Color.arcadeGold : Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Station

private struct StationRow: View {
    let game: TycoonGame
    let index: Int

    private static let tints: [Color] = [
        Color(red: 0.62, green: 0.55, blue: 0.5), Color(red: 0.95, green: 0.5, blue: 0.35), Color(red: 0.45, green: 0.65, blue: 1.0),
        Color(red: 0.95, green: 0.4, blue: 0.45), Color(red: 1.0, green: 0.7, blue: 0.2),
    ]

    var body: some View {
        let k = StationKind.all[index]
        let n = game.buyCount(index)
        let cost = game.cost(index, levels: n)
        let can = cost <= game.s.money
        let neck = game.bottleneck == index
        let tint = Self.tints[index]
        HStack(spacing: 10) {
            Button { game.turbo(index) } label: {
                Image(systemName: k.symbol).font(.system(size: 22, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 52, height: 52)
                    .background(tint.gradient, in: Circle())
                    .overlay(Circle().trim(from: 0, to: CGFloat(game.progress[index]))
                        .stroke(Color.arcadeGold, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                        .rotationEffect(.degrees(-90)).padding(-4))
            }
            .buttonStyle(.plain)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(k.name).font(.subheadline.weight(.heavy))
                    Text("Lv \(game.s.levels[index])").font(.caption.weight(.heavy)).opacity(0.6)
                    if neck {
                        Text("ENGPASS").font(.system(size: 9, weight: .black)).padding(.horizontal, 5).padding(.vertical, 2)
                            .background(Color.arcadePink, in: Capsule())
                    }
                }
                Text(status(k)).font(.caption).opacity(0.7)
                if let ms = game.nextMilestone(index) {
                    ProgressView(value: Double(game.s.levels[index]), total: Double(ms))
                        .tint(Color.arcadeViolet)
                        .overlay(alignment: .trailing) { Text("2× bei \(ms)").font(.system(size: 8, weight: .bold)).opacity(0.6).offset(y: -8) }
                }
            }
            .foregroundStyle(.white)
            Spacer(minLength: 4)
            Button { game.upgrade(index) } label: {
                VStack(spacing: 1) {
                    HStack(spacing: 2) {
                        Image(systemName: "arrow.up").font(.caption.weight(.black))
                        if n > 1 { Text("×\(n)").font(.caption.weight(.black)) }
                    }
                    HStack(spacing: 3) {
                        CoinIcon(size: 12)
                        Text(Num.short(cost)).font(.subheadline.weight(.heavy)).monospacedDigit()
                    }
                }
                .frame(width: 88, height: 48)
                .background(can ? Color.arcadeGold : Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .foregroundStyle(can ? .black : .white.opacity(0.5))
            }
            .buttonStyle(.plain)
        }
        .padding(10)
        .background(Color.white.opacity(neck ? 0.10 : 0.06), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(neck ? Color.arcadePink.opacity(0.6) : .clear, lineWidth: 1.5))
    }

    private func status(_ k: StationKind) -> String {
        if game.waiting[index] { return "wartet auf \(StationKind.all[max(0, index - 1)].product) …" }
        var t = "\(Num.short(game.throughput(index)))/s \(k.product)"
        if index < 4 { t += " · Lager \(Num.short(game.s.buffers[index]))" }
        return t
    }
}

// MARK: - Menü-Bühne für den Launcher

enum TycoonPreview {
    static func scene() -> SCNScene {
        let s = Toy.previewScene(skyTop: Toy.rgb(0.12, 0.1, 0.35), skyBottom: Toy.rgb(0.95, 0.6, 0.5),
                                 distance: 8, height: 4, target: SIMD3(0, 0.8, 0), orbit: 60)
        let top = Toy.cyl(3, 0.5, Toy.rgb(0.58, 0.86, 0.48), segments: 48)
        top.simdPosition = SIMD3(0, -0.25, 0)
        s.rootNode.addChildNode(top)
        let rock = Toy.cone(3, 2.6, Toy.rgb(0.5, 0.4, 0.34), segments: 10)
        rock.simdEulerAngles = SIMD3(.pi, 0, 0)
        rock.simdPosition = SIMD3(0, -1.8, 0)
        s.rootNode.addChildNode(rock)
        let pad = Toy.cyl(0.8, 0.2, Toy.rgb(0.5, 0.5, 0.58))
        pad.simdPosition = SIMD3(0.8, 0.1, 0.4)
        s.rootNode.addChildNode(pad)
        let tower = Toy.box(0.2, 2.2, 0.2, Toy.rgb(0.95, 0.45, 0.35), chamfer: 0.04)
        tower.simdPosition = SIMD3(0.2, 1.1, 0.2)
        s.rootNode.addChildNode(tower)
        let rocket = Props.rocket()
        rocket.simdScale = SIMD3(repeating: 0.8)
        rocket.simdPosition = SIMD3(0.8, 0.2, 0.4)
        let fire = SCNNode()
        fire.addParticleSystem(Toy.trail(color: Toy.rgb(1, 0.6, 0.2), size: 0.35))
        rocket.addChildNode(fire)
        let up = SCNAction.moveBy(x: 0, y: 9, z: 0, duration: 2.2)
        up.timingMode = .easeIn
        rocket.runAction(.repeatForever(.sequence([.wait(duration: 1.2), up, .fadeOut(duration: 0.01),
                                                   .move(to: SCNVector3(0.8, 0.2, 0.4), duration: 0), .fadeIn(duration: 0.4)])))
        s.rootNode.addChildNode(rocket)
        let hall = Toy.box(1.1, 1.0, 0.9, Toy.rgb(0.95, 0.5, 0.35), chamfer: 0.1)
        hall.simdPosition = SIMD3(-1.2, 0.5, -0.4)
        s.rootNode.addChildNode(hall)
        let shop = Toy.box(0.9, 0.8, 0.8, Toy.rgb(0.45, 0.65, 1.0), chamfer: 0.1)
        shop.simdPosition = SIMD3(-0.9, 0.4, 1.2)
        s.rootNode.addChildNode(shop)
        let planet = Props.planet(Toy.rgb(1, 0.75, 0.45))
        planet.simdScale = SIMD3(repeating: 1.6)
        planet.simdPosition = SIMD3(-2.6, 3, -3)
        planet.runAction(.repeatForever(.rotateBy(x: 0, y: .pi * 2, z: 0, duration: 12)))
        s.rootNode.addChildNode(planet)
        return s
    }
}
