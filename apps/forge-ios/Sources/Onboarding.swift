import SwiftUI

/// Einrichten in kleinen Schritten: Daten, Ziel, Ausrüstung, Einstufungstest, Erinnerung, Prognose.
struct OnboardingView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    /// true: Neu einstufen (Ausrüstung, Haltung, Können) – ohne Name, Körperdaten usw.
    var reassess = false
    @State private var step = Demo.onboardingStep
    @State private var p = Demo.on ? Demo.state().profile : Profile()
    @State private var t = LevelTest()
    @State private var forward = true
    @State private var loaded = false
    @State private var result: [(Pillar, String)]?

    private enum Step: Int, CaseIterable {
        case welcome, reassessIntro, name, basics, body, fat, gear, posture, schedule, focus, skills, testIntro,
             pushups, plank, squats, hang, pullups, dips, reminder, summary, reassessDone
    }

    private var steps: [Step] {
        let bar = Equipment.has(.bar, in: p.equipment)
        let all = Step.allCases.filter { st in
            switch st {
            case .hang: return bar && t.pullups == 0 && !t.skills.contains("pullup1")
            case .pullups: return bar
            case .dips: return p.equipment.contains(.dips)
            default: return true
            }
        }
        if reassess {
            return all.filter { [.reassessIntro, .gear, .posture, .skills, .pushups, .plank, .squats, .hang, .pullups, .dips, .reassessDone].contains($0) }
        }
        return all.filter { $0 != .reassessIntro && $0 != .reassessDone }
    }
    private var current: Step { steps[min(step, steps.count - 1)] }

    var body: some View {
        VStack(spacing: 0) {
            if current != .welcome && current != .reassessIntro {
                HStack(spacing: 14) {
                    Button { go(-1) } label: {
                        Image(systemName: "chevron.left").font(.title3.weight(.bold)).foregroundStyle(.secondary)
                    }
                    FatProgress(value: Double(step) / Double(steps.count - 1), height: 14)
                }
                .padding(.horizontal, 20).padding(.top, 8)
            }
            ZStack {
                content
                    .id(current)
                    .transition(.asymmetric(insertion: .move(edge: forward ? .trailing : .leading).combined(with: .opacity),
                                            removal: .move(edge: forward ? .leading : .trailing).combined(with: .opacity)))
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            Button(buttonTitle) { next() }
                .buttonStyle(ChunkyButtonStyle(color: canContinue ? Theme.ember : .gray))
                .disabled(!canContinue)
                .padding(.horizontal, 20).padding(.bottom, 12)
        }
        .background(Theme.background)
        .onAppear {
            guard reassess, !loaded else { return }
            loaded = true
            p = store.s.profile
            t = store.s.test
        }
    }

    private var buttonTitle: String {
        switch current {
        case .welcome: return "Los geht's"
        case .reassessIntro: return "Los geht's"
        case .reassessDone: return result == nil ? "Plan anpassen" : "Weiter trainieren"
        case .testIntro: return "Test starten"
        case .summary: return "Mein Plan starten"
        default: return "Weiter"
        }
    }

    private var canContinue: Bool {
        switch current {
        case .name: return !p.name.trimmingCharacters(in: .whitespaces).isEmpty
        case .focus: return !p.focus.isEmpty
        default: return true
        }
    }

    private func go(_ d: Int) {
        Haptics.select()
        forward = d > 0
        withAnimation(.snappy) { step = min(steps.count - 1, max(0, step + d)) }
    }

    private func next() {
        if current == .reassessDone {
            if result == nil {
                Haptics.success()
                withAnimation(.snappy) { result = store.reassess(profile: p, test: t) }
                Speaker.shared.say("Plan angepasst! Jetzt geht's richtig los.", ["plan_neu"])
            } else {
                dismiss()
            }
            return
        }
        if current == .summary {
            Haptics.success()
            store.finishOnboarding(profile: p, test: t)
            return
        }
        if current == .reminder {
            Task { _ = await Reminders.requestPermission() }
        }
        go(1)
    }

    @ViewBuilder private var content: some View {
        switch current {
        case .welcome:
            VStack(spacing: 22) {
                Spacer()
                Mascot(mood: .cheer, size: 170)
                Text("Hi, ich bin Funke!").font(.largeTitle.weight(.heavy))
                Text("In ein paar Minuten am Tag bauen wir dir Körperspannung, Kraft und Form – Lektion für Lektion, ganz ohne Studio.")
                    .font(.title3).multilineTextAlignment(.center).foregroundStyle(.secondary).padding(.horizontal, 28)
                Spacer()
            }
        case .name:
            Question(title: "Wie soll ich dich nennen?", mood: .happy) {
                TextField("Dein Name", text: $p.name)
                    .font(.title2.weight(.bold))
                    .padding(18)
                    .background(RoundedRectangle(cornerRadius: 18).fill(Theme.card))
                    .textInputAutocapitalization(.words)
                    .submitLabel(.next)
                    .onSubmit { if canContinue { next() } }
            }
        case .basics:
            Question(title: "Ein bisschen über dich", subtitle: "Damit Plan und Ernährung zu dir passen.") {
                VStack(spacing: 16) {
                    NumberField(title: "Alter", value: Binding(get: { Double(p.age) }, set: { p.age = Int($0) }), range: 12...80, unit: "Jahre")
                    Picker("Geschlecht", selection: $p.sex) {
                        ForEach(Sex.allCases) { Text($0.title).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    if p.age < 18 {
                        Label("Unter 18 zeigt dir Forge keine Kalorienziele – nur gesunde Gewohnheiten. Wachsen braucht Energie!", systemImage: "info.circle.fill")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
        case .body:
            Question(title: "Größe und Gewicht") {
                VStack(spacing: 16) {
                    NumberField(title: "Größe", value: $p.heightCm, range: 130...215, unit: "cm")
                    NumberField(title: "Gewicht", value: $p.weightKg, range: 35...180, unit: "kg", step: 0.5)
                }
            }
        case .fat:
            Question(title: "Wie viel Körperfett schätzt du?", subtitle: "Ehrlich schätzen reicht – wir passen später an.") {
                FatPicker(value: $p.bodyFat, sex: p.sex)
            }
        case .reassessIntro:
            VStack(spacing: 20) {
                Spacer()
                Mascot(mood: .proud, size: 150)
                Text("Kurzer Check-up!").font(.largeTitle.weight(.heavy))
                Text("Du bist stärker geworden – lass uns schauen, was du jetzt kannst. Hast du neue Ausrüstung? Schaffst du schon mehr?\n\nDanach passe ich deinen Plan an, damit er dich wieder richtig fordert.")
                    .multilineTextAlignment(.center).foregroundStyle(.secondary).padding(.horizontal, 28)
                Button("Später") { store.snoozeReassess(); dismiss() }
                    .font(.subheadline.weight(.bold)).foregroundStyle(.secondary)
                Spacer()
            }
        case .gear:
            Question(title: "Was hast du zu Hause?", subtitle: "Ohne alles geht auch – dann trainierst du Rücken mit Tisch-Rudern und Bodenübungen. Eine Sprossenwand zählt wie eine Klimmzugstange.") {
                VStack(spacing: 12) {
                    ForEach(Equipment.allCases) { e in
                        ToggleCard(title: e.title, icon: e.icon, on: p.equipment.contains(e), detail: e.detail) {
                            if p.equipment.contains(e) { p.equipment.remove(e) } else { p.equipment.insert(e) }
                        }
                    }
                    ToggleCard(title: "Nichts davon", icon: "figure.stand", on: p.equipment.isEmpty) { p.equipment = [] }
                }
            }
        case .posture:
            Question(title: "Mach kurz den Wand-Test!", subtitle: "Stell dich gerade mit Fersen, Po und Schultern an eine Wand. Passt mehr als eine flache Hand zwischen unteren Rücken und Wand – oder kippt dein Bauch nach vorn?") {
                VStack(spacing: 14) {
                    ExerciseFigure(motion: .stretch, color: NodeKind.posture.color).frame(height: 130)
                    ToggleCard(title: "Ja – Hohlkreuz, der Bauch wirkt größer", icon: "exclamationmark.circle.fill", on: p.posture,
                               detail: "Oft ist der Bauch gar nicht so groß – das Becken kippt nur nach vorn. Ich baue Haltungsübungen ein.") { p.posture = true }
                    ToggleCard(title: "Nein – passt nur die Hand rein", icon: "checkmark.circle.fill", on: !p.posture) { p.posture = false }
                }
            }
        case .skills:
            Question(title: "Was kannst du schon?", subtitle: "Alles antippen, was du sauber schaffst – dann startest du nicht zu leicht.") {
                VStack(spacing: 10) {
                    ForEach(Skill.available(p.equipment)) { sk in
                        ToggleCard(title: sk.title, icon: sk.icon, on: t.skills.contains(sk.id), detail: sk.detail) {
                            if t.skills.contains(sk.id) { t.skills.remove(sk.id) } else { t.skills.insert(sk.id) }
                        }
                    }
                    ToggleCard(title: "Noch nichts davon", icon: "sparkles", on: t.skills.isEmpty) { t.skills = [] }
                }
            }
        case .hang:
            TestStep(title: "An der Stange hängen", detail: "Einfach hängen, Arme gestreckt, Schultern aktiv. Wie lange hältst du durch?",
                     motion: .hang, value: $t.hangSeconds, range: 0...180, unit: "s", timer: true)
        case .dips:
            TestStep(title: "Dips", detail: "So viele saubere Dips wie möglich – bis 90° runter.",
                     motion: .dip, value: $t.dips, range: 0...60, unit: "Wdh.")
        case .reassessDone:
            ReassessDone(p: p, t: t, result: result)
        case .schedule:
            Question(title: "Wie oft und wie lange?", subtitle: "Lieber regelmäßig kurz als selten lang.") {
                VStack(alignment: .leading, spacing: 18) {
                    Text("Tage pro Woche").font(.headline)
                    HStack(spacing: 8) {
                        ForEach(2...6, id: \.self) { d in
                            Chip(text: "\(d)", on: p.daysPerWeek == d) { p.daysPerWeek = d }
                        }
                    }
                    Text("Minuten pro Lektion").font(.headline)
                    HStack(spacing: 8) {
                        ForEach([10, 15, 20, 30], id: \.self) { m in
                            Chip(text: "\(m)", on: p.minutes == m) { p.minutes = m }
                        }
                    }
                    Text("An den übrigen Tagen hält ein 3-Minuten-Mini deine Streak am Leben.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
        case .focus:
            Question(title: "Worauf hast du am meisten Lust?", subtitle: "Mehrfachauswahl – bekommt etwas mehr Volumen.") {
                VStack(spacing: 12) {
                    ForEach(Focus.allCases) { f in
                        ToggleCard(title: f.title, icon: f.icon, on: p.focus.contains(f)) {
                            if p.focus.contains(f) { p.focus.remove(f) } else { p.focus.insert(f) }
                        }
                    }
                }
            }
        case .testIntro:
            VStack(spacing: 20) {
                Spacer()
                Mascot(mood: .proud, size: 140)
                Text("Kurzer Einstufungstest").font(.title.weight(.heavy))
                Text("3–4 Übungen, jeweils so viel wie sauber geht. Danach weiß ich genau, wo dein Pfad startet.\n\nKein Stress – es gibt kein falsches Ergebnis.")
                    .multilineTextAlignment(.center).foregroundStyle(.secondary).padding(.horizontal, 28)
                Spacer()
            }
        case .pushups:
            TestStep(title: "Liegestütze", detail: "So viele saubere Liegestütze wie möglich. Knie am Boden zählen nicht.",
                     motion: .pushup, value: $t.pushups, range: 0...80, unit: "Wdh.")
        case .plank:
            TestStep(title: "Unterarmstütz", detail: "Halte den Plank so lange wie möglich – Körper gerade.",
                     motion: .plank, value: $t.plankSeconds, range: 0...300, unit: "s", timer: true)
        case .squats:
            TestStep(title: "Kniebeugen in 60 s", detail: "So viele tiefe Kniebeugen wie in einer Minute möglich.",
                     motion: .squat, value: $t.squats60, range: 0...90, unit: "Wdh.", countdown: 60)
        case .pullups:
            TestStep(title: "Klimmzüge", detail: "Kinn über die Stange, ganz runter, ohne Schwung. 0 ist völlig okay – dann bauen wir ihn zusammen auf.",
                     motion: .pullup, value: $t.pullups, range: 0...30, unit: "Wdh.")
        case .reminder:
            Question(title: "Wann soll ich dich erinnern?", subtitle: "Feste Zeit = feste Gewohnheit.") {
                VStack(spacing: 16) {
                    DatePicker("Uhrzeit", selection: Binding(get: {
                        Calendar.current.date(bySettingHour: p.reminderHour, minute: p.reminderMinute, second: 0, of: .now) ?? .now
                    }, set: {
                        p.reminderHour = Calendar.current.component(.hour, from: $0)
                        p.reminderMinute = Calendar.current.component(.minute, from: $0)
                    }), displayedComponents: .hourAndMinute)
                    .datePickerStyle(.wheel)
                    .labelsHidden()
                    Label("Abends um 20:30 kommt nur dann ein Streak-Retter, wenn du noch nichts gemacht hast.", systemImage: "bell.badge.fill")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
        case .summary:
            SummaryStep(p: p, t: t)
        }
    }
}

// MARK: - Bausteine

private struct Question<Content: View>: View {
    let title: String
    var subtitle: String? = nil
    var mood: Mascot.Mood = .happy
    @ViewBuilder let content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .bottom, spacing: 12) {
                    Mascot(mood: mood, size: 64)
                    SpeechBubble(text: title)
                    Spacer(minLength: 0)
                }
                if let subtitle { Text(subtitle).foregroundStyle(.secondary) }
                content
            }
            .padding(20)
        }
        .scrollDismissesKeyboard(.interactively)
    }
}

struct NumberField: View {
    let title: String
    @Binding var value: Double
    let range: ClosedRange<Double>
    let unit: String
    var step: Double = 1

    var body: some View {
        VStack(spacing: 8) {
            HStack {
                Text(title).font(.headline)
                Spacer()
                Button { value = max(range.lowerBound, value - step); Haptics.select() } label: { Image(systemName: "minus.circle.fill").font(.title2) }
                Text(step < 1 ? String(format: "%.1f", value) : "\(Int(value))")
                    .font(.title2.weight(.heavy)).monospacedDigit().frame(minWidth: 64)
                    .contentTransition(.numericText())
                Text(unit).foregroundStyle(.secondary).frame(width: 46, alignment: .leading)
                Button { value = min(range.upperBound, value + step); Haptics.select() } label: { Image(systemName: "plus.circle.fill").font(.title2) }
            }
            Slider(value: $value, in: range, step: step)
        }
        .tint(Theme.ember)
        .card()
    }
}

struct ToggleCard: View {
    let title: String
    let icon: String
    let on: Bool
    var detail: String? = nil
    let action: () -> Void
    var body: some View {
        Button { Haptics.select(); withAnimation(.snappy) { action() } } label: {
            HStack(spacing: 14) {
                Image(systemName: icon).font(.title2).frame(width: 34).foregroundStyle(on ? Theme.ember : .secondary)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.headline).foregroundStyle(.primary).multilineTextAlignment(.leading)
                    if let detail { Text(detail).font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.leading) }
                }
                Spacer()
                Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(on ? Theme.ember : Color.secondary.opacity(0.5))
            }
            .padding(16)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(on ? Theme.ember.opacity(0.12) : Theme.card))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(on ? Theme.ember : .clear, lineWidth: 2))
        }
        .buttonStyle(.plain)
    }
}

struct Chip: View {
    let text: String
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button { Haptics.select(); withAnimation(.snappy) { action() } } label: {
            Text(text).font(.title3.weight(.heavy))
                .frame(maxWidth: .infinity, minHeight: 52)
                .foregroundStyle(on ? .white : .primary)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(on ? Theme.ember : Theme.card))
        }
        .buttonStyle(.plain)
    }
}

/// Körperfett-Auswahl mit gezeichneter Silhouette.
private struct FatPicker: View {
    @Binding var value: Double
    let sex: Sex
    private let options: [(Double, String)] = [(11, "Sehr definiert"), (16, "Sportlich"), (21, "Normal"), (26, "Etwas Bauch"), (31, "Deutlich Bauch"), (37, "Viel Bauch")]

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
            ForEach(options.indices, id: \.self) { i in
                let opt = options[i]
                let on = abs(value - opt.0) < 2.5
                Button { Haptics.select(); withAnimation(.snappy) { value = opt.0 } } label: {
                    VStack(spacing: 6) {
                        Torso(fat: opt.0).frame(height: 70)
                        Text("~\(Int(opt.0)) %").font(.headline.weight(.heavy))
                        Text(opt.1).font(.caption2).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity)
                    .background(RoundedRectangle(cornerRadius: 16).fill(on ? Theme.ember.opacity(0.14) : Theme.card))
                    .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(on ? Theme.ember : .clear, lineWidth: 2))
                }
                .buttonStyle(.plain)
            }
        }
    }
}

/// Einfache Oberkörper-Silhouette, je nach Körperfett breiter und mit/ohne Bauchmuskeln.
struct Torso: View {
    let fat: Double
    var body: some View {
        Canvas { gc, size in
            let w = size.width, h = size.height
            let belly = CGFloat(min(1, max(0, (fat - 10) / 28)))
            var body = Path()
            let top = CGPoint(x: w / 2, y: h * 0.06)
            body.addEllipse(in: CGRect(x: top.x - h * 0.1, y: 0, width: h * 0.2, height: h * 0.2))
            var torso = Path()
            let shoulder = h * 0.3, waist = h * (0.2 + 0.16 * belly)
            torso.move(to: CGPoint(x: w / 2 - shoulder, y: h * 0.28))
            torso.addLine(to: CGPoint(x: w / 2 + shoulder, y: h * 0.28))
            torso.addQuadCurve(to: CGPoint(x: w / 2 + waist * 0.9, y: h), control: CGPoint(x: w / 2 + waist * (1 + belly * 0.5), y: h * 0.7))
            torso.addLine(to: CGPoint(x: w / 2 - waist * 0.9, y: h))
            torso.addQuadCurve(to: CGPoint(x: w / 2 - shoulder, y: h * 0.28), control: CGPoint(x: w / 2 - waist * (1 + belly * 0.5), y: h * 0.7))
            gc.fill(body, with: .color(Theme.ember.opacity(0.85)))
            gc.fill(torso, with: .color(Theme.ember.opacity(0.85)))
            if fat < 18 {
                for row in 0..<3 {
                    for col in 0..<2 {
                        let r = CGRect(x: w / 2 + (col == 0 ? -h * 0.1 : h * 0.01), y: h * (0.5 + 0.13 * CGFloat(row)), width: h * 0.09, height: h * 0.1)
                        gc.fill(Path(roundedRect: r, cornerRadius: 2), with: .color(.white.opacity(fat < 14 ? 0.45 : 0.25)))
                    }
                }
            }
        }
    }
}

/// Testschritt mit Figur, Eingabe und optionalem Timer.
private struct TestStep: View {
    let title: String
    let detail: String
    let motion: Motion
    @Binding var value: Int
    let range: ClosedRange<Int>
    let unit: String
    var timer = false
    var countdown: Int? = nil
    @State private var running = false
    @State private var started = Date.now
    @State private var elapsed = 0

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                ExerciseFigure(motion: motion, color: Theme.ember).frame(height: 170)
                Text(title).font(.title.weight(.heavy))
                Text(detail).multilineTextAlignment(.center).foregroundStyle(.secondary)
                if timer || countdown != nil {
                    TimelineView(.periodic(from: started, by: 0.2)) { ctx in
                        let secs = running ? Int(ctx.date.timeIntervalSince(started)) : elapsed
                        let shown = countdown.map { max(0, $0 - secs) } ?? secs
                        VStack(spacing: 10) {
                            Text("\(shown) s").font(.system(size: 46, weight: .heavy, design: .rounded)).monospacedDigit()
                            Button(running ? "Stopp" : "Timer starten") {
                                if running {
                                    running = false
                                    elapsed = Int(Date.now.timeIntervalSince(started))
                                    if timer { value = min(range.upperBound, elapsed) }
                                    Haptics.success()
                                } else {
                                    started = .now; elapsed = 0; running = true; Haptics.thud()
                                }
                            }
                            .buttonStyle(OutlineButtonStyle(color: running ? Theme.bad : Theme.ember))
                            .frame(maxWidth: 220)
                        }
                        .onChange(of: shown) { _, now in
                            if countdown != nil, running, now == 0 { running = false; elapsed = countdown ?? 0; Haptics.success() }
                        }
                    }
                }
                NumberField(title: "Ergebnis", value: Binding(get: { Double(value) }, set: { value = Int($0) }),
                            range: Double(range.lowerBound)...Double(range.upperBound), unit: unit)
            }
            .padding(20)
        }
    }
}

private struct SummaryStep: View {
    let p: Profile
    let t: LevelTest

    var body: some View {
        let proj = Plan.projection(p)
        let lv = Plan.levels(from: t, equipment: p.equipment)
        let nut = Plan.nutrition(p)
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .bottom, spacing: 12) {
                    Mascot(mood: .cheer, size: 70)
                    SpeechBubble(text: "Dein Plan steht, \(p.name)!")
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text("\(proj.weeks) Wochen bis \(p.goalDate.formatted(.dateTime.day().month(.wide)))").font(.title2.weight(.heavy))
                    HStack {
                        stat("Körperfett", String(format: "%.0f → ~%.0f %%", proj.startFat, proj.endFat))
                        stat("Fett weg", String(format: "~%.0f kg", proj.fatLossKg))
                    }
                    Text(proj.verdict).font(.subheadline).foregroundStyle(.secondary)
                }
                .card()
                VStack(alignment: .leading, spacing: 10) {
                    Text("Hier startest du").font(.headline)
                    ForEach(Pillar.allCases.filter { $0 != .skill }) { pillar in
                        let ladder = Catalog.ladder(pillar, equipment: p.equipment)
                        let e = ladder[min(ladder.count - 1, lv[pillar] ?? 0)]
                        HStack {
                            Image(systemName: pillar.icon).foregroundStyle(pillar.color).frame(width: 28)
                            Text(pillar.title).font(.subheadline.weight(.semibold))
                            Spacer()
                            Text(e.name).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                .card()
                VStack(alignment: .leading, spacing: 8) {
                    Text("Ernährung – der halbe Sixpack").font(.headline)
                    if p.isMinor {
                        Text("Iss genug und ausgewogen, viel Eiweiß (Milchprodukte, Eier, Fleisch/Fisch, Hülsenfrüchte) und Wasser statt Softdrinks. Kein Kalorienzählen.")
                            .font(.subheadline).foregroundStyle(.secondary)
                    } else {
                        Text("≈ \(nut.kcal) kcal und \(nut.protein) g Eiweiß am Tag (\(nut.deficit) kcal unter deinem Bedarf).")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .card()
                Text("Forge ersetzt keine ärztliche Beratung. Bei Schmerzen, Vorerkrankungen oder Unsicherheit vorher ärztlich abklären.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            .padding(20)
        }
    }

    private func stat(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline.weight(.heavy))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Ergebnis des Neu-Einstufens.
private struct ReassessDone: View {
    let p: Profile
    let t: LevelTest
    let result: [(Pillar, String)]?

    var body: some View {
        let lv = Plan.levels(from: t, equipment: p.equipment)
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .bottom, spacing: 12) {
                    Mascot(mood: .cheer, size: 70)
                    SpeechBubble(text: result == nil ? "So sieht dein neuer Plan aus:" : "Plan angepasst – auf geht's!")
                }
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(Pillar.allCases) { pillar in
                        let ladder = Catalog.ladder(pillar, equipment: p.equipment)
                        let e = ladder[min(ladder.count - 1, lv[pillar] ?? 0)]
                        HStack {
                            Image(systemName: pillar.icon).foregroundStyle(pillar.color).frame(width: 28)
                            Text(pillar.title).font(.subheadline.weight(.semibold))
                            Spacer()
                            Text(e.name).font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.trailing)
                        }
                    }
                }
                .card()
                if p.posture {
                    Label("Haltungsübungen gegen Hohlkreuz sind jetzt in jeder Lektion – das macht den Bauch sichtbar flacher.", systemImage: "figure.stand")
                        .font(.subheadline).card()
                }
                if Equipment.has(.bar, in: p.equipment) {
                    Label("Klimmzüge werden jede Woche geprüft – und die Klimmzug-Snacks über den Tag bringen dich schneller zu 10.", systemImage: "figure.climbing")
                        .font(.subheadline).card()
                }
                if p.equipment.contains(.grip) {
                    Label("Unterarmtrainer ist an Zugtagen dabei – Griffkraft ist der heimliche Klimmzug-Booster.", systemImage: "hand.raised.fingers.spread.fill")
                        .font(.subheadline).card()
                }
            }
            .padding(20)
        }
    }
}
