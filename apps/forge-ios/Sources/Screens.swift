import SwiftUI
import UIKit
import Charts
import PhotosUI

// MARK: - Quests & Erfolge

struct QuestsView: View {
    @Environment(Store.self) private var store

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack(alignment: .bottom, spacing: 12) {
                        Mascot(mood: .happy, size: 70)
                        SpeechBubble(text: "Tagesquests bringen Funken. Mit 50 Funken kaufst du Streak-Schutz.")
                    }
                    VStack(alignment: .leading, spacing: 14) {
                        Text("Heute").font(.title3.weight(.heavy))
                        ForEach(store.quests) { q in
                            HStack(spacing: 14) {
                                Image(systemName: q.icon).font(.title2).foregroundStyle(q.done ? Theme.good : Theme.ember)
                                    .frame(width: 44, height: 44)
                                    .background(RoundedRectangle(cornerRadius: 12).fill((q.done ? Theme.good : Theme.ember).opacity(0.14)))
                                VStack(alignment: .leading, spacing: 6) {
                                    Text(q.title).font(.subheadline.weight(.bold))
                                    FatProgress(value: Double(q.progress) / Double(q.goal), color: q.done ? Theme.good : Theme.gold, height: 12)
                                }
                                VStack(spacing: 2) {
                                    Image(systemName: q.done ? "checkmark.circle.fill" : "bolt.fill")
                                        .foregroundStyle(q.done ? Theme.good : Theme.gold)
                                    Text("+\(q.reward)").font(.caption2.weight(.heavy)).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    .card()

                    VStack(alignment: .leading, spacing: 10) {
                        Text("Diese Woche").font(.title3.weight(.heavy))
                        WeekDots()
                        Text("\(store.weekDone) von \(store.s.profile.daysPerWeek) Trainingstagen").font(.subheadline).foregroundStyle(.secondary)
                    }
                    .card()

                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Text("Erfolge").font(.title3.weight(.heavy))
                            Spacer()
                            Text("\(store.s.achievements.count)/\(Store.achievements.count)").font(.subheadline.weight(.bold)).foregroundStyle(.secondary)
                        }
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 14) {
                            ForEach(Store.achievements) { a in
                                let got = store.s.achievements[a.id] != nil
                                VStack(spacing: 6) {
                                    Image(systemName: a.icon).font(.title2)
                                        .foregroundStyle(got ? Theme.gold : Color.secondary.opacity(0.5))
                                        .frame(width: 58, height: 58)
                                        .background(Circle().fill(got ? Theme.gold.opacity(0.16) : Theme.background))
                                    Text(a.title).font(.caption.weight(.bold)).multilineTextAlignment(.center).lineLimit(2)
                                    Text(a.detail).font(.caption2).foregroundStyle(.secondary).multilineTextAlignment(.center).lineLimit(2)
                                }
                                .opacity(got ? 1 : 0.6)
                            }
                        }
                    }
                    .card()
                }
                .padding(16)
            }
            .background(Theme.background)
            .navigationTitle("Quests")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { TopStats() } }
        }
    }
}

/// Mo–So mit Häkchen für aktive Tage.
struct WeekDots: View {
    @Environment(Store.self) private var store
    var body: some View {
        let cal = Calendar.current
        let start = cal.dateInterval(of: .weekOfYear, for: .now)?.start ?? .now
        HStack {
            ForEach(0..<7, id: \.self) { i in
                let d = cal.date(byAdding: .day, value: i, to: start) ?? start
                let key = Store.day(d)
                let active = store.s.activeDays.contains(key)
                let frozen = store.s.frozenDays.contains(key)
                let isToday = cal.isDateInToday(d)
                VStack(spacing: 6) {
                    Text(d.formatted(.dateTime.weekday(.narrow))).font(.caption.weight(.bold)).foregroundStyle(isToday ? Theme.ember : .secondary)
                    ZStack {
                        Circle().fill(active ? Theme.ember : (frozen ? Theme.ice : Color.primary.opacity(0.08)))
                        Image(systemName: active ? "flame.fill" : (frozen ? "snowflake" : "circle"))
                            .font(.caption.weight(.bold))
                            .foregroundStyle(active || frozen ? .white : Color.secondary.opacity(0.4))
                    }
                    .frame(width: 36, height: 36)
                    .overlay(Circle().strokeBorder(isToday ? Theme.ember : .clear, lineWidth: 2).padding(-3))
                }
                .frame(maxWidth: .infinity)
            }
        }
    }
}

// MARK: - Fortschritt

struct ProgressScreen: View {
    @Environment(Store.self) private var store
    @State private var logOpen = false
    @State private var pick: PhotosPickerItem?
    @State private var viewing: ProgressPhoto?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    projectionCard
                    MonthlyReview(logOpen: $logOpen)
                    BasicsCard()
                    BalanceCard()
                    levelsCard
                    bodyCard
                    photosCard
                    recordsCard
                }
                .padding(16)
            }
            .background(Theme.background)
            .navigationTitle("Fortschritt")
            .sheet(isPresented: $logOpen) { BodyLogSheet() }
            .sheet(item: $viewing) { p in PhotoViewer(photo: p) }
            .onChange(of: pick) { _, item in
                guard let item else { return }
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self),
                       let img = UIImage(data: data), let jpg = img.jpegData(compressionQuality: 0.8) {
                        store.addPhoto(jpg)
                    }
                    pick = nil
                }
            }
        }
    }

    private var projectionCard: some View {
        let proj = Plan.projection(store.s.profile)
        let start = store.s.profile.startDate, goal = store.s.profile.goalDate
        let done = min(1, max(0, Date.now.timeIntervalSince(start) / max(1, goal.timeIntervalSince(start))))
        let daysLeft = max(0, Int(goal.timeIntervalSince(.now) / 86400))
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Weg zum Sommer").font(.title3.weight(.heavy))
                Spacer()
                Text("noch \(daysLeft) Tage").font(.subheadline.weight(.bold)).foregroundStyle(Theme.ember)
            }
            FatProgress(value: done, color: Theme.ember)
            HStack {
                stat("Lektionen", "\(store.s.sessions.filter { $0.nodeId != Plan.miniNode.id }.count)")
                stat("Wdh. gesamt", "\(store.s.totalReps)")
                stat("Beste Streak", "\(store.s.bestStreak)")
            }
            Text(proj.verdict).font(.footnote).foregroundStyle(.secondary)
        }
        .card()
    }

    private var levelsCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Deine Stufen").font(.title3.weight(.heavy))
            ForEach(Pillar.allCases) { p in
                let lv = store.level(p), count = store.ladderCount(p)
                VStack(alignment: .leading, spacing: 5) {
                    HStack {
                        Image(systemName: p.icon).foregroundStyle(p.color).frame(width: 24)
                        Text(p.title).font(.subheadline.weight(.bold))
                        Spacer()
                        Text("Stufe \(lv + 1)/\(count)").font(.caption.weight(.heavy)).foregroundStyle(.secondary)
                    }
                    FatProgress(value: Double(lv + 1) / Double(count), color: p.color, height: 10)
                    Text(store.currentExercise(p).name).font(.caption).foregroundStyle(.secondary)
                }
            }
        }
        .card()
    }

    private var bodyCard: some View {
        let weights = store.s.body.compactMap { b in b.weight.map { (b.date, $0) } }
        let waists = store.s.body.compactMap { b in b.waist.map { (b.date, $0) } }
        return VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Körper").font(.title3.weight(.heavy))
                Spacer()
                Button { logOpen = true } label: { Label("Eintragen", systemImage: "plus.circle.fill").font(.subheadline.weight(.bold)) }
                    .tint(Theme.ember)
            }
            if weights.count >= 2 {
                Chart {
                    ForEach(Array(weights.enumerated()), id: \.offset) { _, w in
                        LineMark(x: .value("Datum", w.0), y: .value("kg", w.1)).foregroundStyle(Theme.ember).interpolationMethod(.catmullRom)
                        PointMark(x: .value("Datum", w.0), y: .value("kg", w.1)).foregroundStyle(Theme.ember)
                    }
                }
                .chartYScale(domain: .automatic(includesZero: false))
                .frame(height: 160)
            } else {
                Text("Trag einmal pro Woche dein Gewicht ein (morgens, nüchtern) – dann siehst du hier die Kurve.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            HStack {
                stat("Gewicht", weights.last.map { String(format: "%.1f kg", $0.1) } ?? "–")
                stat("Taille", waists.last.map { String(format: "%.0f cm", $0.1) } ?? "–")
                if let first = weights.first, let last = weights.last, weights.count >= 2 {
                    stat("Seit Start", String(format: "%+.1f kg", last.1 - first.1))
                }
            }
            Text("Die Taille (Bauchnabelhöhe) zeigt Fettverlust oft besser als die Waage, weil du gleichzeitig Muskeln aufbaust.")
                .font(.caption).foregroundStyle(.secondary)
        }
        .card()
    }

    private var photosCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Fortschrittsfotos").font(.title3.weight(.heavy))
                Spacer()
                PhotosPicker(selection: $pick, matching: .images) {
                    Label("Foto", systemImage: "camera.fill").font(.subheadline.weight(.bold))
                }
                .tint(Theme.ember)
            }
            if store.s.photos.isEmpty {
                Text("Mach heute ein Vorher-Foto (gleiches Licht, gleiche Pose). Fotos bleiben nur auf deinem iPhone.")
                    .font(.footnote).foregroundStyle(.secondary)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(store.s.photos.reversed()) { p in
                            Button { viewing = p } label: {
                                VStack(spacing: 4) {
                                    PhotoThumb(photo: p).frame(width: 96, height: 128).clipShape(RoundedRectangle(cornerRadius: 14))
                                    Text(p.date.formatted(.dateTime.day().month(.abbreviated))).font(.caption2).foregroundStyle(.secondary)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
        }
        .card()
    }

    private var recordsCard: some View {
        let recs = store.s.records.values.sorted { $0.date > $1.date }
        return VStack(alignment: .leading, spacing: 10) {
            Text("Rekorde").font(.title3.weight(.heavy))
            if recs.isEmpty {
                Text("Zähl in einer Lektion deine Wiederholungen mit (auf die Zahl tippen) – dann entstehen hier deine Rekorde.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(recs.prefix(10), id: \.exerciseId) { r in
                let e = Catalog.exercise(r.exerciseId)
                HStack {
                    Image(systemName: "trophy.fill").foregroundStyle(Theme.gold)
                    Text(e.name).font(.subheadline.weight(.semibold))
                    Spacer()
                    Text(e.measure == .reps ? "\(r.best) Wdh." : "\(r.best) s").font(.subheadline.weight(.heavy)).monospacedDigit()
                }
            }
        }
        .card()
    }

    private func stat(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline.weight(.heavy)).monospacedDigit()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct PhotoThumb: View {
    let photo: ProgressPhoto
    var body: some View {
        if let img = UIImage(contentsOfFile: Store.photoDir.appendingPathComponent(photo.file).path) {
            Image(uiImage: img).resizable().scaledToFill()
        } else {
            Rectangle().fill(Theme.card).overlay(Image(systemName: "photo").foregroundStyle(.secondary))
        }
    }
}

struct PhotoViewer: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let photo: ProgressPhoto
    var body: some View {
        NavigationStack {
            PhotoThumb(photo: photo).scaledToFit().frame(maxWidth: .infinity, maxHeight: .infinity)
                .navigationTitle(photo.date.formatted(date: .long, time: .omitted))
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("Fertig") { dismiss() } }
                    ToolbarItem(placement: .topBarTrailing) {
                        Button(role: .destructive) { store.deletePhoto(photo); dismiss() } label: { Image(systemName: "trash") }
                    }
                }
        }
    }
}

private struct BodyLogSheet: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var weight: Double = 80
    @State private var waist: Double = 90
    @State private var withWaist = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    NumberField(title: "Gewicht", value: $weight, range: 35...180, unit: "kg", step: 0.1)
                    Toggle("Taille messen (Höhe Bauchnabel)", isOn: $withWaist).tint(Theme.ember).card()
                    if withWaist { NumberField(title: "Taille", value: $waist, range: 50...160, unit: "cm") }
                    Button("Speichern") {
                        store.logBody(weight: weight, waist: withWaist ? waist : nil)
                        Haptics.success()
                        dismiss()
                    }
                    .buttonStyle(ChunkyButtonStyle())
                }
                .padding(16)
            }
            .navigationTitle("Eintragen")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                weight = store.s.profile.weightKg
                if let w = store.s.body.last(where: { $0.waist != nil })?.waist { waist = w; withWaist = true }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

// MARK: - Ernährung

struct NutritionView: View {
    @Environment(Store.self) private var store

    var body: some View {
        let p = store.s.profile
        let n = Plan.nutrition(p)
        let done = store.habitsToday()
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if p.isMinor {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Dein Körper wächst noch").font(.title3.weight(.heavy))
                            Text("Darum keine Kalorienziele. Iss regelmäßig und genug, viel Eiweiß, Obst und Gemüse – und trink Wasser statt Softdrinks. Das Training macht den Rest.")
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                        .card()
                    } else {
                        HStack(spacing: 12) {
                            target("Kalorien", "\(n.kcal)", "kcal", Theme.ember)
                            target("Eiweiß", "\(n.protein)", "g", Pillar.legs.color)
                            target("Wasser", String(format: "%.1f", n.waterLiters), "L", Theme.ice)
                        }
                        Text("≈ \(n.deficit) kcal unter deinem Bedarf – so verlierst du Fett, ohne Muskeln zu verlieren. Nicht weniger essen als das: Zu wenig bremst Kraft und Laune.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Text("Wasser heute").font(.title3.weight(.heavy))
                            Spacer()
                            Text("\(store.waterToday)/8 Gläser").font(.subheadline.weight(.bold)).foregroundStyle(Theme.ice)
                        }
                        HStack(spacing: 6) {
                            ForEach(0..<8, id: \.self) { i in
                                Image(systemName: i < store.waterToday ? "drop.fill" : "drop")
                                    .font(.title2).foregroundStyle(Theme.ice)
                                    .frame(maxWidth: .infinity)
                                    .onTapGesture { store.addWater(i < store.waterToday ? -1 : 1); Haptics.tap() }
                            }
                        }
                        HStack(spacing: 10) {
                            Button("− Glas") { store.addWater(-1); Haptics.tap() }.buttonStyle(OutlineButtonStyle())
                            Button("+ Glas") { store.addWater(1); Haptics.tap() }.buttonStyle(ChunkyButtonStyle(color: Theme.ice, height: 46))
                        }
                    }
                    .card()

                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Text("Gewohnheiten").font(.title3.weight(.heavy))
                            Spacer()
                            Text("\(done.count)/\(Habit.list(for: p).count)").font(.subheadline.weight(.bold)).foregroundStyle(.secondary)
                        }
                        Text("Training ist nur ein Teil – Schlaf, Essen, Bewegung und Haltung machen den Rest.")
                            .font(.footnote).foregroundStyle(.secondary)
                        ForEach(Habit.list(for: p)) { h in
                            let on = done.contains(h)
                            Button { store.toggle(h); Haptics.select() } label: {
                                HStack(spacing: 12) {
                                    Image(systemName: h.icon).foregroundStyle(h.color).frame(width: 28)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(h == .protein && !p.isMinor ? "\(n.protein) g Eiweiß erreicht" : h.title)
                                            .font(.subheadline.weight(.semibold)).foregroundStyle(.primary)
                                        if let hint = h.hint, !on {
                                            Text(hint).font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.leading)
                                        }
                                    }
                                    Spacer()
                                    Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title3)
                                        .foregroundStyle(on ? Theme.good : Color.secondary.opacity(0.5))
                                }
                                .padding(.vertical, 4)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .card()

                    VStack(alignment: .leading, spacing: 12) {
                        Text("Einfache Ideen mit viel Eiweiß").font(.title3.weight(.heavy))
                        ForEach(Self.meals.indices, id: \.self) { i in
                            let m = Self.meals[i]
                            HStack(alignment: .top, spacing: 12) {
                                Text(m.0).font(.title)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(m.1).font(.subheadline.weight(.bold))
                                    Text(m.2).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    .card()

                    VStack(alignment: .leading, spacing: 8) {
                        Text("Die 5 Regeln für den Sixpack").font(.title3.weight(.heavy))
                        ForEach(Array(Self.rules.enumerated()), id: \.offset) { i, r in
                            HStack(alignment: .top, spacing: 10) {
                                Text("\(i + 1)").font(.headline.weight(.heavy)).foregroundStyle(.white)
                                    .frame(width: 28, height: 28).background(Circle().fill(Theme.ember))
                                Text(r).font(.subheadline)
                            }
                        }
                    }
                    .card()
                }
                .padding(16)
            }
            .background(Theme.background)
            .navigationTitle("Ernährung")
        }
    }

    private func target(_ title: String, _ value: String, _ unit: String, _ color: Color) -> some View {
        VStack(spacing: 4) {
            Text(title).font(.caption.weight(.bold)).foregroundStyle(.secondary)
            Text(value).font(.title2.weight(.heavy)).foregroundStyle(color).monospacedDigit().minimumScaleFactor(0.7)
            Text(unit).font(.caption).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 14)
        .background(RoundedRectangle(cornerRadius: 18).fill(Theme.card))
    }

    static let meals: [(String, String, String)] = [
        ("🥣", "Skyr mit Beeren & Haferflocken", "≈ 35 g Eiweiß – perfektes Frühstück"),
        ("🍳", "3 Eier + Vollkornbrot + Gurke", "≈ 25 g Eiweiß, macht lange satt"),
        ("🍗", "Hähnchen, Reis & Brokkoli", "≈ 45 g Eiweiß – Klassiker zum Vorkochen"),
        ("🌯", "Wrap mit Thunfisch & Salat", "≈ 30 g Eiweiß in 5 Minuten"),
        ("🫘", "Chili mit Bohnen & Hack", "≈ 40 g Eiweiß, gut für mehrere Tage"),
        ("🥛", "Magerquark mit Apfel & Zimt", "≈ 30 g Eiweiß – Snack am Abend"),
    ]

    static let rules = [
        "Fett verlierst du in der Küche: kleines Kaloriendefizit, jeden Tag.",
        "Eiweiß zu jeder Mahlzeit – es schützt deine Muskeln und macht satt.",
        "Getränke ohne Zucker. Softdrinks und Säfte sind die größte Falle.",
        "7–9 Stunden Schlaf. Zu wenig Schlaf = mehr Hunger und weniger Kraft.",
        "Dranbleiben schlägt Perfektion. Ein schlechter Tag ruiniert nichts.",
    ]
}

// MARK: - Profil

struct ProfileView: View {
    @Environment(Store.self) private var store
    @State private var edit = Profile()
    @State private var confirmReset = false
    @State private var shopMessage: String?
    @AppStorage(KeepAwake.key) private var keepAwake = true
    @State private var reassessOpen = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 14) {
                        Mascot(mood: .proud, size: 64)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(store.s.profile.name.isEmpty ? "Du" : store.s.profile.name).font(.title2.weight(.heavy))
                            Text("Level \(store.userLevel) · \(store.s.xp) XP").font(.subheadline).foregroundStyle(.secondary)
                            FatProgress(value: store.levelProgress, color: Pillar.skill.color, height: 10)
                        }
                    }
                    .padding(.vertical, 6)
                }

                Section("Shop") {
                    HStack {
                        Label("Streak-Schutz", systemImage: "snowflake").foregroundStyle(Theme.ice)
                        Spacer()
                        Text("\(store.s.freezes)/2").foregroundStyle(.secondary)
                        Button("50 ⚡︎") {
                            if store.buyFreeze() { Haptics.success(); shopMessage = "Gekauft! Ein verpasster Tag wird automatisch geschützt." }
                            else { Haptics.warning(); shopMessage = store.s.freezes >= 2 ? "Du hast schon 2 Streak-Schutze." : "Dafür brauchst du 50 Funken." }
                        }
                        .buttonStyle(.borderedProminent).tint(Theme.gold)
                    }
                    if let shopMessage { Text(shopMessage).font(.footnote).foregroundStyle(.secondary) }
                }

                Section {
                    Button {
                        reassessOpen = true
                    } label: {
                        Label("Neu einstufen – was kannst du jetzt?", systemImage: "arrow.triangle.2.circlepath")
                            .font(.headline)
                    }
                } footer: {
                    Text("Neue Ausrüstung, mehr Klimmzüge, Wand-Test wiederholen: Ich passe deinen Plan an. Alle 4 Wochen frage ich automatisch.")
                }

                Section("Training") {
                    Stepper("Tage pro Woche: \(edit.daysPerWeek)", value: $edit.daysPerWeek, in: 2...6)
                    Picker("Minuten pro Lektion", selection: $edit.minutes) {
                        ForEach([10, 15, 20, 30], id: \.self) { Text("\($0) Min").tag($0) }
                    }
                    ForEach(Equipment.allCases) { e in
                        Toggle(e.title, isOn: Binding(get: { edit.equipment.contains(e) },
                                                      set: { if $0 { edit.equipment.insert(e) } else { edit.equipment.remove(e) } }))
                    }
                    Toggle("Haltungsübungen (Hohlkreuz)", isOn: $edit.posture)
                    Toggle("Coach-Stimme", isOn: $edit.voice)
                    Toggle("Vibration", isOn: $edit.haptics)
                    Toggle("Bildschirm bleibt an", isOn: $keepAwake)
                        .onChange(of: keepAwake) { _, _ in KeepAwake.apply() }
                }

                Section("Erinnerung") {
                    DatePicker("Uhrzeit", selection: Binding(get: {
                        Calendar.current.date(bySettingHour: edit.reminderHour, minute: edit.reminderMinute, second: 0, of: .now) ?? .now
                    }, set: {
                        edit.reminderHour = Calendar.current.component(.hour, from: $0)
                        edit.reminderMinute = Calendar.current.component(.minute, from: $0)
                    }), displayedComponents: .hourAndMinute)
                }

                Section("Körper") {
                    Stepper("Alter: \(edit.age)", value: $edit.age, in: 12...80)
                    Stepper(String(format: "Körperfett: ~%.0f %%", edit.bodyFat), value: $edit.bodyFat, in: 6...45, step: 1)
                    Stepper(String(format: "Größe: %.0f cm", edit.heightCm), value: $edit.heightCm, in: 130...215)
                }

                Section {
                    Button("Änderungen speichern") {
                        store.updateProfile(edit)
                        Haptics.enabled = edit.haptics
                        Haptics.success()
                    }
                    .disabled(edit == store.s.profile)
                }

                Section("Hinweis") {
                    Text("Forge ersetzt keine ärztliche oder ernährungsfachliche Beratung. Bei Schmerzen sofort aufhören. Mit Vorerkrankungen oder unter 16 Jahren das Training vorher mit einer Ärztin oder einem Arzt besprechen.")
                        .font(.footnote).foregroundStyle(.secondary)
                }

                Section {
                    Button("Alles zurücksetzen", role: .destructive) { confirmReset = true }
                }
            }
            .navigationTitle("Profil")
            .onAppear { edit = store.s.profile }
            .fullScreenCover(isPresented: $reassessOpen, onDismiss: { edit = store.s.profile }) {
                OnboardingView(reassess: true).environment(store)
            }
            .confirmationDialog("Wirklich alles löschen?", isPresented: $confirmReset, titleVisibility: .visible) {
                Button("Alles löschen", role: .destructive) { store.reset() }
            } message: {
                Text("Streak, Fortschritt, Fotos und Plan werden gelöscht.")
            }
        }
    }
}

// MARK: - Basis-5 & Balance

/// Die 5 Calisthenics-Grundlagen: 20 Liegestütze, 10 Klimmzüge, 15 Dips, 10 s Planche Lean, Frog Stand.
struct BasicsCard: View {
    @Environment(Store.self) private var store
    var body: some View {
        let list = store.basics
        let done = list.filter(\.done).count
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Basis-5").font(.title3.weight(.heavy))
                Spacer()
                Text("\(done)/5").font(.subheadline.weight(.heavy)).foregroundStyle(done == 5 ? Theme.good : Theme.ember)
            }
            Text(done == 5 ? "Alle Grundlagen sitzen – jetzt kommen Front Lever, Handstand & Co.!"
                 : "Schaff alle fünf – dann bist du bereit für die großen Skills.")
                .font(.footnote).foregroundStyle(.secondary)
            ForEach(list) { b in
                HStack(spacing: 10) {
                    Image(systemName: b.done ? "checkmark.seal.fill" : "seal").foregroundStyle(b.done ? Theme.good : .secondary)
                    Text(b.title).font(.subheadline.weight(.semibold))
                    Spacer()
                    Text("\(min(b.best, b.target))/\(b.target) \(b.unit)").font(.caption.weight(.heavy)).monospacedDigit().foregroundStyle(.secondary)
                }
                FatProgress(value: Double(min(b.best, b.target)) / Double(b.target), color: b.done ? Theme.good : Theme.ember, height: 8)
            }
        }
        .card()
    }
}

/// Zeigt, ob alle Körperbereiche genug bekommen – nur Arme reicht nicht.
struct BalanceCard: View {
    @Environment(Store.self) private var store
    var body: some View {
        let sets = store.areaSets
        let weak = store.weakArea
        VStack(alignment: .leading, spacing: 10) {
            Text("Ganzkörper-Balance").font(.title3.weight(.heavy))
            Text("Sätze pro Woche (letzte 14 Tage). Ein starker Körper braucht alles – nicht nur Arme.")
                .font(.footnote).foregroundStyle(.secondary)
            ForEach(Area.allCases) { a in
                let v = sets[a] ?? 0
                HStack(spacing: 10) {
                    Image(systemName: a.icon).frame(width: 22).foregroundStyle(a == weak ? Theme.bad : Theme.ember)
                    Text(a.title).font(.caption.weight(.semibold)).frame(width: 150, alignment: .leading)
                    FatProgress(value: min(1, v / Double(a.weeklyTarget)), color: a == weak ? Theme.bad : Theme.good, height: 8)
                    Text(String(format: "%.0f", v)).font(.caption.weight(.heavy)).monospacedDigit().frame(width: 26, alignment: .trailing)
                }
            }
            if let weak {
                Label("\(weak.title) kommt gerade zu kurz – ich baue in deine nächsten Lektionen einen Ausgleichs-Satz ein.", systemImage: "scalemass.fill")
                    .font(.footnote.weight(.semibold)).foregroundStyle(Theme.bad)
            } else {
                Text("Nach ein paar Lektionen siehst du hier, wo du noch nachlegen solltest.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
        }
        .card()
    }
}
