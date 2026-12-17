import SwiftUI

/// Einstieg in Orbit Inc. – eigener Spielstand, später einzeln veröffentlichbar.
struct TycoonRoot: View {
    var onExit: (() -> Void)?
    @State private var game = TycoonGame()
    @State private var confirmPrestige = false
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ZStack {
            Color(red: 0.05, green: 0.05, blue: 0.12).ignoresSafeArea()
            HStack(spacing: 0) {
                LaunchPanel(game: game)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .layoutPriority(0)
                stations
                    .frame(width: 430)
            }
            .ignoresSafeArea(edges: .vertical)
            VStack {
                topBar
                Spacer()
                if let t = game.toast {
                    Text(t).font(.subheadline.weight(.heavy)).multilineTextAlignment(.center)
                        .padding(.horizontal, 16).padding(.vertical, 10)
                        .background(Color.arcadeViolet, in: Capsule())
                        .foregroundStyle(.white)
                        .padding(.bottom, 10)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            if let m = game.meteor { MeteorView(meteor: m, game: game).id(m.id) }
        }
        .animation(.spring(response: 0.35, dampingFraction: 0.8), value: game.toast)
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
            Text("Deine Fabrik hat weitergearbeitet: +\(Num.short(game.offlineGain ?? 0)) 💰")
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
        HStack(spacing: 10) {
            if let onExit {
                Button(action: onExit) { Image(systemName: "chevron.left").font(.headline.weight(.heavy)) }
                    .buttonStyle(ArcadeButtonStyle(color: .white.opacity(0.9)))
            }
            VStack(alignment: .leading, spacing: 0) {
                Text("💰 \(Num.short(game.s.money))").font(.system(size: 26, weight: .black, design: .rounded)).monospacedDigit()
                    .contentTransition(.numericText())
                Text("\(Num.short(game.incomeRate))/s · 🚀 \(Num.short(Double(game.s.launches)))")
                    .font(.caption.weight(.bold)).opacity(0.75)
            }
            .foregroundStyle(.white)
            .shadow(color: .black.opacity(0.5), radius: 2)
            Spacer()
            Menu {
                ForEach(0...game.s.unlocked, id: \.self) { i in
                    let p = Planet.at(i)
                    Button("\(p.emoji) \(p.name) · ×\(Num.short(p.mult))") { game.choosePlanet(i) }
                }
            } label: {
                Text("\(game.planet.emoji) \(game.planet.name)").font(.subheadline.weight(.heavy))
                    .padding(.horizontal, 12).padding(.vertical, 9)
                    .background(.white.opacity(0.15), in: Capsule())
                    .foregroundStyle(.white)
            }
            Button { game.startBoost() } label: {
                Text(game.boosting ? "⚡️ 2× aktiv" : game.boostReady ? "⚡️ 2× Geld" : "⚡️ lädt …").font(.subheadline.weight(.heavy))
            }
            .buttonStyle(ArcadeButtonStyle(color: game.boosting ? .arcadePink : game.boostReady ? .arcadeGold : .gray))
            .disabled(!game.boostReady)
            if game.dustOnPrestige > 0 {
                Button { confirmPrestige = true } label: { Text("🌌 +\(game.dustOnPrestige)").font(.subheadline.weight(.heavy)) }
                    .buttonStyle(ArcadeButtonStyle(color: .arcadeViolet, foreground: .white))
            }
        }
        .padding(.horizontal, 16).padding(.top, 8)
    }

    // MARK: Stationen

    private var stations: some View {
        VStack(spacing: 8) {
            Spacer().frame(height: 58)
            Picker("Menge", selection: $game.buy) {
                ForEach(BuyAmount.allCases) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 12)
            ScrollView {
                VStack(spacing: 8) {
                    ForEach(0..<5, id: \.self) { i in StationRow(game: game, index: i) }
                    unlockCard
                    if game.s.dust > 0 {
                        Text("🌌 Sternenstaub \(game.s.dust) · +\(game.s.dust * 10) % auf alles").font(.caption.weight(.bold))
                            .foregroundStyle(.white.opacity(0.7))
                    }
                }
                .padding(.horizontal, 12).padding(.bottom, 16)
            }
        }
        .background(Color(red: 0.09, green: 0.08, blue: 0.18))
    }

    private var unlockCard: some View {
        let p = game.nextPlanet
        let can = game.s.money >= p.cost
        return Button { game.unlockNext() } label: {
            HStack {
                Text(p.emoji).font(.largeTitle)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Nächstes Ziel: \(p.name)").font(.headline.weight(.heavy))
                    Text("Raketen bringen ×\(Num.short(p.mult))").font(.caption.weight(.bold)).opacity(0.75)
                }
                Spacer()
                Text("💰 \(Num.short(p.cost))").font(.subheadline.weight(.heavy))
            }
            .padding(12)
            .foregroundStyle(can ? .black : .white)
            .background(can ? Color.arcadeGold : Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Station

private struct StationRow: View {
    let game: TycoonGame
    let index: Int

    var body: some View {
        let k = StationKind.all[index]
        let n = game.buyCount(index)
        let cost = game.cost(index, levels: n)
        let can = cost <= game.s.money
        let neck = game.bottleneck == index
        HStack(spacing: 10) {
            Button { game.turbo(index) } label: {
                Text(k.emoji).font(.system(size: 30))
                    .frame(width: 54, height: 54)
                    .background(Color.white.opacity(0.08), in: Circle())
                    .overlay(Circle().trim(from: 0, to: CGFloat(game.progress[index])).stroke(Color.arcadeGold, style: StrokeStyle(lineWidth: 4, lineCap: .round)).rotationEffect(.degrees(-90)))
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
                VStack(spacing: 0) {
                    Text("⬆︎ \(n > 1 ? "×\(n)" : "")").font(.caption.weight(.black))
                    Text(Num.short(cost)).font(.subheadline.weight(.heavy)).monospacedDigit()
                }
                .frame(width: 84, height: 46)
                .background(can ? Color.arcadeGold : Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
                .foregroundStyle(can ? .black : .white.opacity(0.5))
            }
            .buttonStyle(.plain)
        }
        .padding(10)
        .background(Color.white.opacity(neck ? 0.10 : 0.05), in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(neck ? Color.arcadePink.opacity(0.6) : .clear, lineWidth: 1.5))
    }

    private func status(_ k: StationKind) -> String {
        if game.waiting[index] { return "wartet auf \(StationKind.all[max(0, index - 1)].product) …" }
        var t = "\(Num.short(game.throughput(index)))/s \(k.product)"
        if index < 4 { t += " · Lager \(Num.short(game.s.buffers[index]))" }
        return t
    }
}

// MARK: - Startrampe & Himmel

private struct LaunchPanel: View {
    let game: TycoonGame

    var body: some View {
        let sky = game.planet.sky
        GeometryReader { geo in
            ZStack(alignment: .bottom) {
                LinearGradient(colors: [Color(red: sky.0 * 0.4, green: sky.1 * 0.4, blue: sky.2 * 0.6), Color(red: sky.0, green: sky.1, blue: sky.2)],
                               startPoint: .top, endPoint: .bottom)
                StarField().opacity(0.7)
                Text(game.planet.emoji).font(.system(size: 90))
                    .shadow(color: .white.opacity(0.3), radius: 20)
                    .position(x: geo.size.width * 0.7, y: 110)
                ForEach(game.launchesShown) { e in
                    FlyingRocket(event: e, height: geo.size.height)
                }
                VStack(spacing: 0) {
                    Text("🚀").font(.system(size: 54)).rotationEffect(.degrees(-45))
                    Rectangle().fill(Color.gray.opacity(0.7)).frame(width: 120, height: 14)
                    Rectangle().fill(Color(red: 0.15, green: 0.14, blue: 0.2)).frame(height: 40)
                }
            }
        }
    }
}

private struct FlyingRocket: View {
    let event: LaunchEvent
    let height: CGFloat
    @State private var up = false

    var body: some View {
        ZStack {
            VStack(spacing: -6) {
                Text("🚀").font(.system(size: 46)).rotationEffect(.degrees(-45))
                Text("🔥").font(.system(size: 26)).rotationEffect(.degrees(180)).opacity(0.9)
            }
            .offset(y: up ? -height : -40)
            .opacity(up ? 0.2 : 1)
            Text("+\(Num.short(event.value))\(event.rockets > 1 ? " · ×\(event.rockets)" : "")")
                .font(.system(.title3, design: .rounded).weight(.black))
                .foregroundStyle(Color.arcadeGold)
                .shadow(color: .black.opacity(0.6), radius: 2)
                .offset(x: 70, y: up ? -170 : -60)
                .opacity(up ? 0 : 1)
        }
        .padding(.bottom, 60)
        .onAppear {
            withAnimation(.easeIn(duration: 1.4)) { up = true }
        }
    }
}

private struct StarField: View {
    var body: some View {
        Canvas { ctx, size in
            var rng = SeededRNG(seed: 42)
            for _ in 0..<90 {
                let x = Double(rng.next() % 1000) / 1000 * size.width
                let y = Double(rng.next() % 1000) / 1000 * size.height * 0.8
                let r = Double(rng.next() % 3) * 0.6 + 0.6
                ctx.fill(Path(ellipseIn: CGRect(x: x, y: y, width: r, height: r)), with: .color(.white))
            }
        }
        .allowsHitTesting(false)
    }
}

private struct MeteorView: View {
    let meteor: Meteor
    let game: TycoonGame
    @State private var x: CGFloat = -0.1

    var body: some View {
        GeometryReader { geo in
            Button { game.catchMeteor() } label: {
                Text("☄️").font(.system(size: 56)).padding(14).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .position(x: geo.size.width * x, y: geo.size.height * meteor.y)
            .onAppear {
                withAnimation(.linear(duration: 7)) { x = 1.1 }
                let id = meteor.id
                Task { try? await Task.sleep(for: .seconds(7.2)); game.missMeteor(id) }
            }
        }
    }
}
