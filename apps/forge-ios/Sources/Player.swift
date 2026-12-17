import SwiftUI
import UIKit
import AVFoundation
import Combine

/// Sprachansagen (Gerätestimme, Deutsch).
@MainActor
final class Speaker {
    static let shared = Speaker()
    private let synth = AVSpeechSynthesizer()
    var enabled = true

    /// Spricht den Satz – mit der eingebauten Fish-Audio-Coach-Stimme, wenn alle Schnipsel da sind.
    func say(_ text: String, _ keys: [String]? = nil) {
        guard enabled else { return }
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers, .mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        synth.stopSpeaking(at: .immediate)
        if let keys, VoicePack.shared.play(keys) { return }
        VoicePack.shared.stop()
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: "de-DE")
        u.rate = 0.52
        synth.speak(u)
    }

    /// Zufälliger Motivationsspruch aus einem Pool.
    @discardableResult
    func hype(_ pool: String, _ list: [String], then text: String = "", _ keys: [String] = []) -> String {
        let i = Int.random(in: 0..<max(1, list.count))
        let line = list.isEmpty ? "" : list[i]
        say([line, text].filter { !$0.isEmpty }.joined(separator: " "), ["\(pool)_\(i + 1)"] + keys)
        return line
    }

    func stop() { synth.stopSpeaking(at: .immediate); VoicePack.shared.stop() }
}

private struct PlayStep: Identifiable {
    enum Kind { case work, rest }
    let id = UUID()
    let kind: Kind
    let stage: Stage
    let block: Block
    let set: Int
    var exercise: Exercise { Catalog.exercise(block.exerciseId) }
    var seconds: Int { kind == .rest ? block.rest : (exercise.measure == .seconds ? block.amount * (exercise.perSide ? 2 : 1) : 0) }
}

/// Der Trainings-Player: Übung für Übung mit Figur, Timer, Wiederholungen und Pausen.
struct PlayerView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let workout: Workout

    @State private var steps: [PlayStep] = []
    @State private var index = 0
    @State private var startedAt: Date?
    @State private var pausedAt: Date?
    @State private var countIn = 0
    @State private var tapped = 0
    @State private var results: [String: Int] = [:]
    @State private var askResult = false
    @State private var resultValue = 0
    @State private var totalReps = 0
    @State private var totalSeconds = 0
    @State private var began = Date.now
    @State private var confirmQuit = false
    @State private var phase: Phase = .playing
    @State private var reward: Reward?
    @State private var lastSpoken = -1
    @State private var extraRest = 0
    @State private var hyped = false
    @State private var saidHalf = false
    @State private var coachLine = ""
    @State private var repPop = 0

    private enum Phase { case playing, feedback, reward }
    private let ticker = Timer.publish(every: 0.2, on: .main, in: .common).autoconnect()

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            switch phase {
            case .playing: playing
            case .feedback: FeedbackView { rating in finish(rating: rating) }
            case .reward:
                if let reward { RewardView(reward: reward) { Speaker.shared.stop(); dismiss() } }
            }
        }
        .onAppear(perform: setup)
        .onDisappear { KeepAwake.apply(); Speaker.shared.stop() }
        .onReceive(ticker) { _ in tick() }
        .confirmationDialog("Lektion abbrechen?", isPresented: $confirmQuit, titleVisibility: .visible) {
            Button("Abbrechen", role: .destructive) { Speaker.shared.stop(); dismiss() }
            Button("Weitermachen", role: .cancel) {}
        } message: {
            Text("Dein Fortschritt in dieser Lektion geht verloren.")
        }
    }

    // MARK: Aufbau

    private func setup() {
        guard steps.isEmpty else { return }
        KeepAwake.apply(training: true)
        Speaker.shared.enabled = store.s.profile.voice
        Haptics.enabled = store.s.profile.haptics
        var list: [PlayStep] = []
        let blocks = workout.blocks
        var i = 0
        while i < blocks.count {
            if blocks[i].block.circuit {
                // Zirkel: Runde für Runde durch alle Übungen, ohne Pause dazwischen.
                var j = i
                while j < blocks.count, blocks[j].block.circuit { j += 1 }
                let group = Array(blocks[i..<j])
                let rounds = group.map(\.block.sets).max() ?? 1
                for round in 1...max(1, rounds) {
                    for (k, item) in group.enumerated() where round <= item.block.sets {
                        list.append(PlayStep(kind: .work, stage: item.stage, block: item.block, set: round))
                        let end = j == blocks.count && round == rounds && k == group.count - 1
                        if !end, item.block.rest > 0 { list.append(PlayStep(kind: .rest, stage: item.stage, block: item.block, set: round)) }
                    }
                }
                i = j
                continue
            }
            let item = blocks[i]
            for set in 1...max(1, item.block.sets) {
                list.append(PlayStep(kind: .work, stage: item.stage, block: item.block, set: set))
                let last = i == blocks.count - 1 && set == item.block.sets
                if !last, item.block.rest > 0 { list.append(PlayStep(kind: .rest, stage: item.stage, block: item.block, set: set)) }
            }
            i += 1
        }
        steps = list
        began = .now
        enter(0)
    }

    private var step: PlayStep? { steps.indices.contains(index) ? steps[index] : nil }

    private func enter(_ i: Int) {
        index = i
        tapped = 0
        extraRest = 0
        lastSpoken = -1
        pausedAt = nil
        hyped = false
        guard let s = step else { return }
        if s.kind == .rest {
            startedAt = .now
            let nextEx = steps.indices.contains(i + 1) ? steps[i + 1].exercise : nil
            let tipIndex = Int.random(in: 0..<Hype.rest.count)
            let tip = s.block.rest >= 30 ? Hype.rest[tipIndex] : ""
            coachLine = tip
            var keys = ["pause"]
            if !tip.isEmpty { keys.append("rest_\(tipIndex + 1)") }
            if let nextEx { keys += ["next", "ex_" + nextEx.id] }
            Speaker.shared.say((["Pause.", tip] + (nextEx.map { ["Als Nächstes: \($0.name)."] } ?? [])).filter { !$0.isEmpty }.joined(separator: " "), keys)
        } else {
            let e = s.exercise
            let workCount = steps.filter { $0.kind == .work }.count
            let workIndex = steps[...i].filter { $0.kind == .work }.count
            var prefixText = "", prefixKeys: [String] = []
            func prefix(_ pool: String, _ list: [String]) {
                let k = Int.random(in: 0..<list.count)
                prefixText = list[k]; prefixKeys = ["\(pool)_\(k + 1)"]
            }
            if workIndex == 1 { prefix("start", Hype.start) }
            else if !saidHalf, workIndex * 2 >= workCount, s.stage == .main { saidHalf = true; prefix("half", Hype.half) }
            else if s.stage == .main, s.set == s.block.sets, s.block.sets > 1,
                    !steps[(i + 1)...].contains(where: { $0.kind == .work && $0.stage == .main }) { prefix("last", Hype.last) }
            coachLine = prefixText
            if s.block.isTest {
                Speaker.shared.say("\(prefixText) Prüfung: \(e.name). Ziel: \(e.amountText(s.block.target)). Gib alles!",
                                   prefixKeys + ["test", "ex_" + e.id, "ziel"] + VoicePack.amount(e, s.block.target) + ["gib_alles"])
                startedAt = e.measure == .seconds ? nil : .now
            } else {
                startedAt = e.measure == .seconds ? nil : .now // Halteübungen starten per Knopf mit 3-2-1
                Speaker.shared.say("\(prefixText) \(e.name). \(e.amountText(s.block.amount)).",
                                   prefixKeys + ["ex_" + e.id] + VoicePack.amount(e, s.block.amount))
            }
        }
    }

    private func elapsed(_ now: Date = .now) -> Double {
        guard let startedAt else { return 0 }
        return (pausedAt ?? now).timeIntervalSince(startedAt)
    }

    private func remaining(_ now: Date = .now) -> Int {
        guard let s = step else { return 0 }
        return max(0, s.seconds + extraRest - Int(elapsed(now)))
    }

    private func tick() {
        guard phase == .playing, let s = step, pausedAt == nil else { return }
        if countIn > 0 { return }
        let timed = s.kind == .rest || s.exercise.measure == .seconds
        // Mitten in der Übung anfeuern – nicht bei jeder, damit es frisch bleibt.
        if s.kind == .work, !hyped, startedAt != nil, !s.block.isTest {
            let mid = timed ? (s.seconds >= 20 && remaining() == s.seconds / 2) : elapsed() > 9
            if mid {
                hyped = true
                if Bool.random() || timed { coachLine = Speaker.shared.hype("work", Hype.work) }
            }
        }
        guard timed, startedAt != nil else { return }
        let left = remaining()
        if left <= 3, left > 0, left != lastSpoken {
            lastSpoken = left
            Haptics.select()
            Speaker.shared.say("\(left)", ["n\(left)"])
        }
        if left == 0 {
            if s.kind == .work {
                totalSeconds += s.seconds
                if s.block.isTest { resultValue = s.block.target; askResult = true; startedAt = nil; return }
                Haptics.success()
            }
            advance()
        }
    }

    private func startTimed() {
        countIn = 3
        Haptics.thud()
        Speaker.shared.say("3", ["n3"])
        Task { @MainActor in
            for n in [2, 1] {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                countIn = n
                Speaker.shared.say("\(n)", ["n\(n)"])
                Haptics.select()
            }
            try? await Task.sleep(nanoseconds: 1_000_000_000)
            countIn = 0
            startedAt = .now
            Speaker.shared.say("Los!", ["los"])
            Haptics.thud()
        }
    }

    private func finishReps() {
        guard let s = step else { return }
        if s.block.isTest {
            resultValue = max(tapped, s.block.target / 2)
            askResult = true
            return
        }
        let done = tapped > 0 ? tapped : s.block.amount
        totalReps += done * (s.exercise.perSide ? 2 : 1)
        if tapped > 0 { results[s.block.id.uuidString] = max(results[s.block.id.uuidString] ?? 0, tapped) }
        Haptics.success()
        advance()
    }

    private func saveTestResult() {
        guard let s = step else { return }
        results[s.block.id.uuidString] = resultValue
        if s.exercise.measure == .reps { totalReps += resultValue }
        askResult = false
        if resultValue >= s.block.target { Haptics.success(); Speaker.shared.say("Bestanden!", ["bestanden"]) }
        else { Haptics.warning(); Speaker.shared.say("Knapp! Nächste Woche packst du das.", ["knapp"]) }
        advance()
    }

    private func advance() {
        if index + 1 < steps.count {
            withAnimation(.snappy) { enter(index + 1) }
        } else {
            Speaker.shared.hype("done", Hype.done)
            if workout.kind == .test || workout.kind == .mini { finish(rating: 0) }
            else { withAnimation(.snappy) { phase = .feedback } }
        }
    }

    private func finish(rating: Int) {
        let r = store.complete(workout: workout, reps: totalReps, seconds: max(totalSeconds, Int(Date.now.timeIntervalSince(began))), rating: rating, results: results)
        reward = r
        withAnimation(.snappy) { phase = .reward }
    }

    // MARK: Ansicht

    private var playing: some View {
        VStack(spacing: 0) {
            HStack(spacing: 14) {
                Button { confirmQuit = true } label: {
                    Image(systemName: "xmark").font(.title3.weight(.bold)).foregroundStyle(.secondary)
                }
                FatProgress(value: steps.isEmpty ? 0 : Double(index) / Double(steps.count), color: workout.kind.color, height: 14)
                Button {
                    Speaker.shared.enabled.toggle()
                    store.s.profile.voice = Speaker.shared.enabled
                    store.save()
                } label: {
                    Image(systemName: Speaker.shared.enabled ? "speaker.wave.2.fill" : "speaker.slash.fill")
                        .font(.title3).foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 20).padding(.top, 10)

            if let s = step {
                if s.kind == .rest { restView(s) } else { workView(s) }
            }
        }
        .sheet(isPresented: $askResult) { resultSheet }
    }

    private func workView(_ s: PlayStep) -> some View {
        let e = s.exercise
        return VStack(spacing: 14) {
            HStack {
                Text(s.block.isTest ? "PRÜFUNG" : s.stage.title.uppercased())
                    .font(.caption.weight(.heavy)).foregroundStyle(workout.kind.color)
                Spacer()
                if s.block.circuit {
                    Text("Runde \(s.set)/\(s.block.sets) · ohne Pause").font(.caption.weight(.heavy)).foregroundStyle(Theme.ember)
                } else if s.block.sets > 1 {
                    Text("Satz \(s.set)/\(s.block.sets)").font(.caption.weight(.heavy)).foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 20).padding(.top, 12)

            ExerciseFigure(motion: e.motion, color: e.pillar.color, animate: e.measure == .reps || startedAt != nil)
                .frame(maxWidth: .infinity)
                .frame(height: 230)
                .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(e.pillar.color.opacity(0.08)))
                .padding(.horizontal, 20)
                .overlay {
                    if countIn > 0 {
                        Text("\(countIn)").font(.system(size: 110, weight: .black, design: .rounded)).foregroundStyle(workout.kind.color)
                            .transition(.scale.combined(with: .opacity)).id(countIn)
                    }
                }

            Text(e.name).font(.title.weight(.heavy)).multilineTextAlignment(.center).padding(.horizontal, 20)
            if !coachLine.isEmpty { CoachBubble(text: coachLine).padding(.horizontal, 20) }

            if s.block.isTest {
                Text("So viele wie möglich · Ziel \(e.amountText(s.block.target))")
                    .font(.headline).foregroundStyle(.secondary)
            }

            if e.measure == .seconds {
                TimelineView(.periodic(from: .now, by: 0.2)) { ctx in
                    let total = max(1, s.seconds + extraRest)
                    let left = startedAt == nil ? total : remaining(ctx.date)
                    TimerRing(progress: Double(total - left) / Double(total), text: "\(left)", color: e.pillar.color)
                        .frame(width: 128, height: 128)
                }
            } else {
                Button {
                    tapped += 1
                    repPop += 1
                    Haptics.tap()
                    if !s.block.isTest, tapped == s.block.amount {
                        Haptics.success()
                        coachLine = "Ziel geschafft! Schaffst du noch eine?"
                        Speaker.shared.say(coachLine, ["noch_eine"])
                    }
                } label: {
                    VStack(spacing: 2) {
                        Text(tapped > 0 ? "\(tapped)" : (s.block.isTest ? "?" : "\(s.block.amount)"))
                            .font(.system(size: 64, weight: .black, design: .rounded)).monospacedDigit()
                            .contentTransition(.numericText())
                            .foregroundStyle(tapped >= s.block.amount && !s.block.isTest ? Theme.good : .primary)
                            .keyframeAnimator(initialValue: 1.0, trigger: repPop) { v, scale in
                                v.scaleEffect(scale)
                            } keyframes: { _ in
                                KeyframeTrack {
                                    SpringKeyframe(1.22, duration: 0.1)
                                    SpringKeyframe(1.0, duration: 0.3, spring: .bouncy)
                                }
                            }
                        Text(tapped > 0 ? "gezählt" : (e.perSide ? "Wdh. je Seite · tippen zum Zählen" : "Wdh. · tippen zum Zählen"))
                            .font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, minHeight: 120)
                    .background(RoundedRectangle(cornerRadius: 24).fill(Theme.card))
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 20)
            }

            CueList(cues: e.cues).padding(.horizontal, 24)
            Spacer(minLength: 0)

            Group {
                if e.measure == .seconds {
                    if startedAt == nil && countIn == 0 {
                        Button("Start") { startTimed() }.buttonStyle(ChunkyButtonStyle(color: e.pillar.color))
                    } else {
                        HStack(spacing: 12) {
                            Button(pausedAt == nil ? "Pause" : "Weiter") { togglePause() }.buttonStyle(OutlineButtonStyle())
                            Button("Fertig") {
                                totalSeconds += Int(elapsed())
                                if s.block.isTest { resultValue = Int(elapsed()); askResult = true } else { advance() }
                            }
                            .buttonStyle(ChunkyButtonStyle(color: e.pillar.color))
                        }
                    }
                } else {
                    Button(s.block.isTest ? "Ergebnis eintragen" : "Geschafft") { finishReps() }
                        .buttonStyle(ChunkyButtonStyle(color: e.pillar.color))
                }
            }
            .padding(.horizontal, 20).padding(.bottom, 12)
        }
    }

    private func togglePause() {
        if let p = pausedAt, let st = startedAt {
            startedAt = st.addingTimeInterval(Date.now.timeIntervalSince(p))
            pausedAt = nil
        } else {
            pausedAt = .now
        }
        Haptics.tap()
    }

    private func restView(_ s: PlayStep) -> some View {
        let next = steps.indices.contains(index + 1) ? steps[index + 1] : nil
        return VStack(spacing: 22) {
            Spacer()
            Text("Pause").font(.largeTitle.weight(.heavy))
            if !coachLine.isEmpty { CoachBubble(text: coachLine).padding(.horizontal, 20) }
            TimelineView(.periodic(from: .now, by: 0.2)) { ctx in
                let total = max(1, s.seconds + extraRest)
                let left = remaining(ctx.date)
                TimerRing(progress: Double(total - left) / Double(total), text: "\(left)", color: Theme.ice)
                    .frame(width: 180, height: 180)
            }
            HStack(spacing: 12) {
                Button("+15 s") { extraRest += 15; Haptics.tap() }.buttonStyle(OutlineButtonStyle()).frame(width: 110)
                Button(pausedAt == nil ? "Pause" : "Weiter") { togglePause() }.buttonStyle(OutlineButtonStyle()).frame(width: 110)
            }
            if let next {
                HStack(spacing: 14) {
                    ExerciseFigure(motion: next.exercise.motion, color: next.exercise.pillar.color)
                        .frame(width: 70, height: 70)
                        .background(RoundedRectangle(cornerRadius: 16).fill(Theme.card))
                    VStack(alignment: .leading, spacing: 3) {
                        Text("ALS NÄCHSTES").font(.caption.weight(.heavy)).foregroundStyle(.secondary)
                        Text(next.exercise.name).font(.headline)
                        Text(next.block.isTest ? "Prüfung" : next.exercise.amountText(next.block.amount)).font(.subheadline).foregroundStyle(.secondary)
                    }
                    Spacer()
                }
                .card()
                .padding(.horizontal, 20)
            }
            Spacer()
            Button("Pause überspringen") { advance() }
                .buttonStyle(ChunkyButtonStyle(color: Theme.ice))
                .padding(.horizontal, 20).padding(.bottom, 12)
        }
    }

    private var resultSheet: some View {
        VStack(spacing: 22) {
            if let s = step {
                Text("Wie viele hast du geschafft?").font(.title2.weight(.heavy)).padding(.top, 24)
                Text(s.exercise.name).foregroundStyle(.secondary)
                HStack(spacing: 24) {
                    Button { resultValue = max(0, resultValue - 1); Haptics.select() } label: { Image(systemName: "minus.circle.fill").font(.system(size: 44)) }
                    Text("\(resultValue)").font(.system(size: 64, weight: .black, design: .rounded)).monospacedDigit().frame(minWidth: 110)
                        .contentTransition(.numericText())
                    Button { resultValue += 1; Haptics.select() } label: { Image(systemName: "plus.circle.fill").font(.system(size: 44)) }
                }
                .tint(Theme.ember)
                Text(resultValue >= s.block.target ? "Ziel erreicht – nächste Stufe! 🎉" : "Ziel: \(s.exercise.amountText(s.block.target))")
                    .font(.headline).foregroundStyle(resultValue >= s.block.target ? Theme.good : .secondary)
                Button("Speichern") { saveTestResult() }.buttonStyle(ChunkyButtonStyle()).padding(.horizontal, 20)
            }
        }
        .presentationDetents([.medium])
        .interactiveDismissDisabled()
    }
}

struct TimerRing: View {
    let progress: Double
    let text: String
    let color: Color
    var body: some View {
        ZStack {
            Circle().stroke(color.opacity(0.18), lineWidth: 14)
            Circle().trim(from: 0, to: min(1, max(0, progress)))
                .stroke(color, style: StrokeStyle(lineWidth: 14, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(.linear(duration: 0.2), value: progress)
            Text(text).font(.system(size: 44, weight: .black, design: .rounded)).monospacedDigit()
        }
    }
}

private struct CueList: View {
    let cues: [String]
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(cues, id: \.self) { c in
                Label(c, systemImage: "checkmark.circle.fill")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .labelStyle(CueLabelStyle())
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct CueLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            configuration.icon.foregroundStyle(Theme.good).font(.caption)
            configuration.title
        }
    }
}

/// Wie war die Lektion? Passt die nächsten Lektionen an.
struct FeedbackView: View {
    let done: (Int) -> Void
    @State private var choice: Int?

    var body: some View {
        VStack(spacing: 20) {
            Spacer()
            Mascot(mood: .proud, size: 130)
            Text("Wie war's?").font(.largeTitle.weight(.heavy))
            Text("Danach passe ich die nächsten Lektionen an.").foregroundStyle(.secondary)
            VStack(spacing: 12) {
                option(-1, "Zu leicht", "tortoise.fill", Theme.good)
                option(0, "Genau richtig", "hand.thumbsup.fill", Theme.ember)
                option(1, "Zu schwer", "flame.fill", Theme.bad)
            }
            .padding(.horizontal, 20)
            Spacer()
            Button("Weiter") { if let choice { done(choice) } }
                .buttonStyle(ChunkyButtonStyle(color: choice == nil ? .gray : Theme.ember))
                .disabled(choice == nil)
                .padding(.horizontal, 20).padding(.bottom, 12)
        }
    }

    private func option(_ v: Int, _ title: String, _ icon: String, _ color: Color) -> some View {
        ToggleCard(title: title, icon: icon, on: choice == v) { choice = v }
            .tint(color)
    }
}

/// Belohnung: XP, Streak, Stufenaufstiege, Erfolge.
struct RewardView: View {
    let reward: Reward
    let close: () -> Void
    @State private var shownXP = 0
    @State private var appear = false

    var body: some View {
        ZStack {
            ScrollView {
                VStack(spacing: 18) {
                    Mascot(mood: .cheer, size: 150).padding(.top, 30)
                        .scaleEffect(appear ? 1 : 0.4).rotationEffect(.degrees(appear ? 0 : -20))
                    Text(reward.levelUps.isEmpty ? (reward.testResults.isEmpty ? "Lektion geschafft!" : "Prüfung abgeschlossen!") : "LEVEL UP!")
                        .font(.largeTitle.weight(.heavy)).multilineTextAlignment(.center)
                        .foregroundStyle(reward.levelUps.isEmpty ? AnyShapeStyle(.primary) : AnyShapeStyle(Theme.gold.gradient))
                    Text(Self.praise(reward)).font(.headline).foregroundStyle(.secondary)
                        .multilineTextAlignment(.center).padding(.horizontal, 30)
                    HStack(spacing: 12) {
                        RewardTile(title: "XP", value: "+\(shownXP)", icon: "star.fill", color: Theme.gold)
                        RewardTile(title: "Streak", value: "\(reward.streak)", icon: "flame.fill", color: Theme.ember)
                        RewardTile(title: "Funken", value: "+\(reward.sparks)", icon: "bolt.fill", color: Theme.ice)
                    }
                    .padding(.horizontal, 20)
                    .scaleEffect(appear ? 1 : 0.7).opacity(appear ? 1 : 0)
                    if reward.streakGrew {
                        Label(reward.streak == 1 ? "Deine Streak hat begonnen!" : "\(reward.streak) Tage am Stück – weiter so!", systemImage: "flame.fill")
                            .font(.headline).foregroundStyle(Theme.ember)
                    }
                    ForEach(Array(reward.testResults.enumerated()), id: \.offset) { _, r in
                        HStack {
                            Image(systemName: r.3 ? "checkmark.seal.fill" : "xmark.seal.fill").foregroundStyle(r.3 ? Theme.good : Theme.bad)
                            Text(r.0).font(.subheadline.weight(.semibold))
                            Spacer()
                            Text("\(r.1) / \(r.2)").font(.subheadline.weight(.heavy)).monospacedDigit()
                        }
                        .card().padding(.horizontal, 20)
                    }
                    ForEach(Array(reward.levelUps.enumerated()), id: \.offset) { _, l in
                        HStack(spacing: 12) {
                            Image(systemName: "arrow.up.circle.fill").font(.title).foregroundStyle(l.0.color)
                            VStack(alignment: .leading) {
                                Text("Neue Stufe: \(l.0.title)").font(.headline)
                                Text("Ab jetzt: \(l.1)").font(.subheadline).foregroundStyle(.secondary)
                            }
                            Spacer()
                        }
                        .card().padding(.horizontal, 20)
                    }
                    if reward.testResults.contains(where: { !$0.3 }) {
                        Text("Nicht bestanden ist kein Problem: Du bleibst auf deiner Stufe und wirst jede Woche stärker. Die nächste Prüfung kommt bestimmt.")
                            .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center).padding(.horizontal, 30)
                    }
                    ForEach(reward.newAchievements) { a in
                        HStack(spacing: 12) {
                            Image(systemName: a.icon).font(.title2).foregroundStyle(Theme.gold)
                                .frame(width: 48, height: 48).background(Circle().fill(Theme.gold.opacity(0.15)))
                            VStack(alignment: .leading) {
                                Text("Erfolg: \(a.title)").font(.headline)
                                Text(a.detail).font(.subheadline).foregroundStyle(.secondary)
                            }
                            Spacer()
                        }
                        .card().padding(.horizontal, 20)
                    }
                    ForEach(reward.questsDone) { q in
                        Label("Quest erledigt: \(q.title) (+\(q.reward) Funken)", systemImage: q.icon)
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.good)
                    }
                    Spacer(minLength: 100)
                }
            }
            VStack {
                Spacer()
                Button("Weiter") { close() }.buttonStyle(ChunkyButtonStyle()).padding(.horizontal, 20).padding(.bottom, 12)
            }
            Confetti()
        }
        .onAppear {
            Haptics.success()
            withAnimation(.spring(response: 0.55, dampingFraction: 0.55).delay(0.1)) { appear = true }
            if !reward.levelUps.isEmpty {
                DispatchQueue.main.asyncAfter(deadline: .now() + 2.2) {
                    Speaker.shared.say("Neue Stufe freigeschaltet! Du wirst richtig stark.", ["levelup"])
                }
            }
            let steps = 20
            for i in 1...steps {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.04 * Double(i)) {
                    shownXP = reward.xp * i / steps
                }
            }
        }
    }
}

extension RewardView {
    /// Ein persönlicher Satz, der zeigt, was die Lektion gebracht hat.
    static func praise(_ r: Reward) -> String {
        if let l = r.levelUps.first { return "Du hast \(l.0.title) gemeistert – ab jetzt: \(l.1). Das ist echter Fortschritt!" }
        if r.testResults.contains(where: { $0.3 }) { return "Prüfung bestanden. Dein Körper kann jetzt mehr als letzte Woche." }
        switch r.streak {
        case 1: return "Der erste Tag ist der schwerste – und den hast du geschafft."
        case 2...6: return "\(r.streak) Tage am Stück. Genau so entstehen Gewohnheiten."
        case 7...29: return "\(r.streak) Tage Streak – du bist schon weiter als die meisten, die anfangen."
        default: return "\(r.streak) Tage! Du bist ein Vorbild. Der Sommer gehört dir."
        }
    }
}

private struct RewardTile: View {
    let title: String
    let value: String
    let icon: String
    let color: Color
    var body: some View {
        VStack(spacing: 6) {
            Text(title.uppercased()).font(.caption.weight(.heavy)).foregroundStyle(.white)
                .frame(maxWidth: .infinity).padding(.vertical, 5).background(color)
            HStack(spacing: 4) {
                Image(systemName: icon)
                Text(value).monospacedDigit().contentTransition(.numericText())
            }
            .font(.title3.weight(.heavy)).foregroundStyle(color)
            .padding(.bottom, 10)
        }
        .background(RoundedRectangle(cornerRadius: 16).fill(Theme.card))
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(color, lineWidth: 2))
    }
}

/// Funke feuert an: kleiner Fuchs mit Sprechblase.
struct CoachBubble: View {
    let text: String
    @State private var shown = false
    var body: some View {
        HStack(alignment: .bottom, spacing: 8) {
            Mascot(mood: .cheer, size: 40)
            Text(text)
                .font(.subheadline.weight(.bold))
                .padding(.horizontal, 12).padding(.vertical, 8)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.ember.opacity(0.14)))
            Spacer(minLength: 0)
        }
        .scaleEffect(shown ? 1 : 0.85, anchor: .bottomLeading)
        .opacity(shown ? 1 : 0)
        .onAppear { withAnimation(.spring(response: 0.35, dampingFraction: 0.6)) { shown = true } }
        .id(text)
    }
}
