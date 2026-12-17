import SwiftUI

/// Startseite: der Lernpfad mit Einheiten, Lektionen und Prüfungen.
struct PathView: View {
    @Environment(Store.self) private var store
    @State private var selected: PathNode?
    @State private var playing: Workout?
    @State private var reassessOpen = false

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(spacing: 18) {
                        todayCard
                        CheckInCard()
                        ForEach(store.units) { unit in
                            UnitSection(unit: unit, selected: $selected)
                                .id(unit.id)
                        }
                        Text("Ziel erreicht – der Sommer kann kommen ☀️")
                            .font(.headline).foregroundStyle(.secondary).padding(.vertical, 30)
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 30)
                }
                .onAppear {
                    if let u = store.nextNode?.unit, u > 0 { proxy.scrollTo(u, anchor: .top) }
                }
            }
            .background(Theme.background)
            .toolbar { ToolbarItem(placement: .principal) { TopStats() } }
            .navigationBarTitleDisplayMode(.inline)
        }
        .sheet(item: $selected) { node in
            LessonSheet(node: node) { w in
                selected = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { playing = w }
            }
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
        .fullScreenCover(item: $playing) { w in
            PlayerView(workout: w)
        }
        .fullScreenCover(isPresented: $reassessOpen) {
            OnboardingView(reassess: true).environment(store)
        }
        .task {
            // Nach einem Update mit neuen Fragen oder alle 4 Wochen: neu einstufen.
            try? await Task.sleep(nanoseconds: 700_000_000)
            if store.needsReassess, !Demo.on { reassessOpen = true }
        }
    }

    /// Heute-Karte: nächste Lektion, Wochenziel, Mini-Retter.
    private var todayCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 12) {
                Mascot(mood: store.activeToday ? .proud : .happy, size: 64)
                VStack(alignment: .leading, spacing: 4) {
                    Text(greeting).font(.title3.weight(.heavy))
                    Text(store.activeToday ? "Heute erledigt – stark! 🔥" : Motivation.today(streak: store.streak))
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
            }
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Wochenziel").font(.footnote.weight(.bold)).foregroundStyle(.secondary)
                    Spacer()
                    Text("\(store.weekDone)/\(store.s.profile.daysPerWeek)").font(.footnote.weight(.heavy)).monospacedDigit()
                }
                FatProgress(value: Double(store.weekDone) / Double(max(1, store.s.profile.daysPerWeek)), color: Theme.good, height: 12)
            }
            if let next = store.nextWorkout, let node = store.nextNode {
                Button { selected = node } label: {
                    HStack(spacing: 8) {
                        Image(systemName: next.kind.icon)
                        Text(store.activeToday ? "Noch eine: \(next.title)" : "\(next.title) · \(next.minutes) Min")
                    }
                }
                .buttonStyle(ChunkyButtonStyle(color: next.kind.color))
            }
            if !store.activeToday {
                Button {
                    playing = store.workout(Plan.miniNode)
                } label: {
                    Label("Keine Zeit? 3-Minuten-Mini rettet die Streak", systemImage: "leaf.fill")
                        .font(.subheadline.weight(.bold))
                }
                .buttonStyle(OutlineButtonStyle(color: NodeKind.mini.color))
            }
        }
        .card()
        .padding(.top, 6)
    }

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: .now)
        let name = store.s.profile.name.isEmpty ? "" : ", \(store.s.profile.name)"
        switch h {
        case 5..<11: return "Guten Morgen\(name)"
        case 11..<17: return "Hey\(name)"
        case 17..<22: return "Guten Abend\(name)"
        default: return "Noch wach\(name)?"
        }
    }
}

/// Streak, Funken, Streak-Schutz, Level.
struct TopStats: View {
    @Environment(Store.self) private var store
    var body: some View {
        HStack(spacing: 8) {
            StatPill(icon: "flame.fill", value: "\(store.streak)", color: store.activeToday ? Theme.ember : .secondary)
            StatPill(icon: "bolt.fill", value: "\(store.s.sparks)", color: Theme.gold)
            StatPill(icon: "snowflake", value: "\(store.s.freezes)", color: Theme.ice)
            StatPill(icon: "star.fill", value: "Lv \(store.userLevel)", color: Pillar.skill.color)
        }
    }
}

private struct UnitSection: View {
    @Environment(Store.self) private var store
    let unit: PathUnit
    @Binding var selected: PathNode?

    var body: some View {
        let color = unit.deload ? NodeKind.mini.color : unitColor
        VStack(spacing: 14) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("EINHEIT \(unit.index + 1) · WOCHE \(unit.index + 1)").font(.caption.weight(.heavy)).opacity(0.85)
                    Text(unit.title).font(.title2.weight(.heavy))
                    Text(unit.subtitle).font(.footnote.weight(.semibold)).opacity(0.9).lineLimit(2)
                }
                Spacer()
                Image(systemName: unit.deload ? "leaf.fill" : "book.closed.fill").font(.title2)
            }
            .foregroundStyle(.white)
            .padding(16)
            .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(color.gradient))

            ForEach(Array(unit.nodes.enumerated()), id: \.element.id) { i, node in
                NodeButton(node: node, state: state(node), color: node.kind == .test ? NodeKind.test.color : color) {
                    Haptics.tap()
                    selected = node
                }
                .offset(x: CGFloat(sin(Double(i) * 1.1)) * 70)
                .overlay(alignment: i % 2 == 0 ? .trailing : .leading) {
                    if store.nextNode == node {
                        Mascot(mood: .happy, size: 64).padding(.horizontal, 6)
                    }
                }
            }
        }
    }

    private var unitColor: Color {
        let colors: [Color] = [Theme.ember, Pillar.legs.color, Pillar.pull.color, Pillar.skill.color, Color(red: 0.95, green: 0.35, blue: 0.55)]
        return colors[unit.index % colors.count]
    }

    private func state(_ n: PathNode) -> NodeButton.State {
        if store.isDone(n) { return .done }
        if store.nextNode == n { return .current }
        return .locked
    }
}

private struct NodeButton: View {
    enum State { case done, current, locked }
    let node: PathNode
    let state: State
    let color: Color
    let action: () -> Void
    @SwiftUI.State private var pulse = false

    var body: some View {
        Button(action: action) {
            ZStack {
                Circle().fill(fill.blend(with: .black, by: 0.25)).offset(y: 6)
                Circle().fill(fill)
                Image(systemName: state == .done && node.kind != .test ? "checkmark" : node.kind.icon)
                    .font(.system(size: 30, weight: .heavy))
                    .foregroundStyle(state == .locked ? Color.secondary : .white)
            }
            .frame(width: 78, height: 72)
            .background(alignment: .center) {
                if state == .current {
                    Circle().stroke(color.opacity(0.35), lineWidth: 8)
                        .frame(width: 98, height: 98)
                        .scaleEffect(pulse ? 1.08 : 0.94)
                        .offset(y: 3)
                }
            }
            .overlay(alignment: .top) {
                if state == .current {
                    Text(node.kind == .test ? "PRÜFUNG" : "START")
                        .font(.caption.weight(.heavy)).foregroundStyle(color)
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Capsule().fill(Theme.background))
                        .overlay(Capsule().strokeBorder(Color.primary.opacity(0.12), lineWidth: 2))
                        .offset(y: -36)
                }
            }
        }
        .buttonStyle(.plain)
        .padding(.top, state == .current ? 22 : 0)
        .accessibilityLabel("\(node.kind.title), \(state == .done ? "erledigt" : (state == .current ? "als Nächstes" : "gesperrt"))")
        .onAppear { withAnimation(.easeInOut(duration: 1).repeatForever(autoreverses: true)) { pulse = true } }
    }

    private var fill: Color {
        switch state {
        case .done: return color
        case .current: return color
        case .locked: return Color.secondary.opacity(0.22)
        }
    }
}

/// Vorschau einer Lektion vor dem Start.
struct LessonSheet: View {
    @Environment(Store.self) private var store
    let node: PathNode
    let start: (Workout) -> Void

    var body: some View {
        let w = store.workout(node)
        let locked = !store.isDone(node) && store.nextNode != node
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    Image(systemName: w.kind.icon).font(.title).foregroundStyle(.white)
                        .frame(width: 58, height: 58).background(Circle().fill(w.kind.color))
                    VStack(alignment: .leading, spacing: 3) {
                        Text(w.title).font(.title2.weight(.heavy))
                        Text("\(w.subtitle) · ~\(w.minutes) Min").font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                if locked {
                    Label("Noch gesperrt – schließe erst die vorherigen Lektionen ab.", systemImage: "lock.fill")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
                } else {
                    Button(store.isDone(node) ? "Nochmal trainieren" : "Starten") { start(w) }
                        .buttonStyle(ChunkyButtonStyle(color: w.kind.color))
                }
                ForEach(Stage.allStages, id: \.self) { stage in
                    let items = w.blocks.filter { $0.stage == stage }
                    if !items.isEmpty {
                        Text(stage.title.uppercased()).font(.caption.weight(.heavy)).foregroundStyle(.secondary)
                        ForEach(items.map { $0.block }) { block in
                            let e = Catalog.exercise(block.exerciseId)
                            HStack(spacing: 12) {
                                ExerciseFigure(motion: e.motion, color: e.pillar.color, animate: false)
                                    .frame(width: 48, height: 48)
                                    .background(RoundedRectangle(cornerRadius: 12).fill(Theme.card))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(e.name).font(.subheadline.weight(.bold))
                                    Text(block.isTest ? "Ziel: \(e.amountText(block.target)) am Stück"
                                         : "\(block.sets) × \(e.amountText(block.amount))")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                            }
                        }
                    }
                }
            }
            .padding(20)
        }
    }
}

extension Stage {
    static let allStages: [Stage] = [.warmup, .main, .finisher, .cooldown]
}

/// Tagessprüche – jeden Tag ein anderer.
enum Motivation {
    static let lines = [
        "Disziplin schlägt Motivation. Fang einfach an.",
        "In 4 Wochen spürst du es, in 8 siehst du es, in 12 sehen es alle.",
        "Du musst nicht perfekt sein – nur dranbleiben.",
        "Der Sommerkörper wird im Winter gebaut.",
        "Jede Lektion ist eine Stimme für die Person, die du sein willst.",
        "Heute 15 Minuten. Morgen stolz.",
        "Stark sein ist ein Skill – und Skills lernt man.",
        "Klein anfangen ist besser als nie anfangen.",
        "Niemand bereut ein Training. Ehrlich.",
        "Der härteste Teil ist der erste Liegestütz. Danach läuft's.",
    ]
    static func today(streak: Int) -> String {
        if streak >= 3 { return "\(streak) Tage Streak – lass sie heute nicht abreißen!" }
        let day = Int(Date.now.timeIntervalSince1970 / 86400)
        return lines[day % lines.count]
    }
}

/// Kurzer Tages-Check: Schlaf, Muskelkater, Energie – passt die heutige Lektion an.
struct CheckInCard: View {
    @Environment(Store.self) private var store
    @State private var draft = CheckIn()
    @State private var editing = false

    var body: some View {
        if let c = store.checkInToday, !editing {
            HStack(spacing: 12) {
                Image(systemName: c.factor < 0.95 ? "bed.double.fill" : (c.factor > 1.02 ? "bolt.fill" : "checkmark.circle.fill"))
                    .font(.title2).foregroundStyle(c.factor < 0.95 ? Theme.ice : Theme.good)
                Text(c.advice).font(.subheadline)
                Spacer(minLength: 0)
                Button { draft = c; editing = true } label: { Image(systemName: "pencil.circle.fill").font(.title2) }
                    .tint(.secondary)
            }
            .card()
        } else {
            VStack(alignment: .leading, spacing: 12) {
                Text("Wie geht's dir heute?").font(.headline)
                row("Schlaf", ["Schlecht", "Okay", "Gut"], $draft.sleep)
                row("Muskelkater", ["Keiner", "Etwas", "Stark"], $draft.sore)
                row("Energie", ["Platt", "Normal", "Voll da"], $draft.energy)
                Button("Lektion anpassen") {
                    store.setCheckIn(draft)
                    editing = false
                    Haptics.success()
                }
                .buttonStyle(ChunkyButtonStyle(color: Theme.ice, height: 46))
            }
            .card()
        }
    }

    private func row(_ title: String, _ options: [String], _ value: Binding<Int>) -> some View {
        HStack(spacing: 6) {
            Text(title).font(.caption.weight(.bold)).foregroundStyle(.secondary).frame(width: 86, alignment: .leading)
            ForEach(options.indices, id: \.self) { i in
                Button { value.wrappedValue = i; Haptics.select() } label: {
                    Text(options[i]).font(.caption.weight(.heavy))
                        .frame(maxWidth: .infinity, minHeight: 32)
                        .foregroundStyle(value.wrappedValue == i ? .white : .primary)
                        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(value.wrappedValue == i ? Theme.ice : Theme.background))
                }
                .buttonStyle(.plain)
            }
        }
    }
}
