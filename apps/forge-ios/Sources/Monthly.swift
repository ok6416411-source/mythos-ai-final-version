import SwiftUI
import Charts

// MARK: - Monatsrückblick: was in jedem Monat geschafft wurde, im Vergleich zum Vormonat.

struct MonthStats {
    let month: Date
    var lessons = 0
    var activeDays = 0
    var reps = 0
    var minutes = 0
    var xp = 0
    var weightFirst: Double?
    var weightLast: Double?
    var waistFirst: Double?
    var waistLast: Double?
    var levelEvents: [LevelEvent] = []
    var records: [Record] = []
    var photos: [ProgressPhoto] = []
}

extension Store {
    private static var cal: Calendar { Calendar.current }

    static func monthStart(_ d: Date) -> Date {
        cal.date(from: cal.dateComponents([.year, .month], from: d)) ?? d
    }

    /// Alle Monate seit dem Start, neuester zuerst.
    var months: [Date] {
        let first = Self.monthStart(min(s.profile.startDate, s.sessions.map(\.date).min() ?? .now))
        var list: [Date] = []
        var m = Self.monthStart(.now)
        while m >= first, list.count < 60 {
            list.append(m)
            guard let prev = Self.cal.date(byAdding: .month, value: -1, to: m) else { break }
            m = prev
        }
        return list
    }

    func stats(for month: Date) -> MonthStats {
        let cal = Self.cal
        let inMonth: (Date) -> Bool = { cal.isDate($0, equalTo: month, toGranularity: .month) }
        var st = MonthStats(month: month)
        let sessions = s.sessions.filter { inMonth($0.date) }
        st.lessons = sessions.filter { $0.nodeId != Plan.miniNode.id }.count
        st.reps = sessions.reduce(0) { $0 + $1.reps }
        st.minutes = sessions.reduce(0) { $0 + $1.seconds } / 60
        st.xp = sessions.reduce(0) { $0 + $1.xp }
        let prefix = String(Store.day(month).prefix(7))
        st.activeDays = s.activeDays.filter { $0.hasPrefix(prefix) }.count
        let body = s.body.filter { inMonth($0.date) }.sorted { $0.date < $1.date }
        st.weightFirst = body.compactMap(\.weight).first
        st.weightLast = body.compactMap(\.weight).last
        st.waistFirst = body.compactMap(\.waist).first
        st.waistLast = body.compactMap(\.waist).last
        st.levelEvents = s.levelLog.filter { inMonth($0.date) }.sorted { $0.date < $1.date }
        st.records = s.records.values.filter { inMonth($0.date) }.sorted { $0.date > $1.date }
        st.photos = s.photos.filter { inMonth($0.date) }.sorted { $0.date < $1.date }
        return st
    }

    /// Letzter bekannter Wert vor diesem Monat – Basis für „seit letztem Monat“.
    func lastBefore(_ month: Date, _ value: (BodyLog) -> Double?) -> Double? {
        s.body.filter { $0.date < month }.sorted { $0.date < $1.date }.compactMap(value).last
    }

    var monthCheckDone: Bool {
        s.body.contains { Calendar.current.isDate($0.date, equalTo: .now, toGranularity: .month) }
    }
}

struct MonthlyReview: View {
    @Environment(Store.self) private var store
    @Binding var logOpen: Bool
    @State private var selected: Date?
    @State private var viewing: ProgressPhoto?

    private var months: [Date] { store.months }
    private var month: Date { selected ?? months.first ?? Store.monthStart(.now) }

    var body: some View {
        let st = store.stats(for: month)
        let prevMonth = Calendar.current.date(byAdding: .month, value: -1, to: month) ?? month
        let prev = months.contains(prevMonth) ? store.stats(for: prevMonth) : nil
        let running = Calendar.current.isDate(month, equalTo: .now, toGranularity: .month)

        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Monatsrückblick").font(.title3.weight(.heavy))
                Spacer()
                if running { Text("läuft noch").font(.caption.weight(.bold)).foregroundStyle(Theme.ember) }
            }

            if months.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(months, id: \.self) { m in
                            let on = Calendar.current.isDate(m, equalTo: month, toGranularity: .month)
                            Button { withAnimation(.snappy) { selected = m } } label: {
                                Text(m.formatted(.dateTime.month(.abbreviated).year(.twoDigits)))
                                    .font(.subheadline.weight(.bold))
                                    .padding(.horizontal, 12).padding(.vertical, 7)
                                    .background(on ? Theme.ember : Theme.background, in: Capsule())
                                    .foregroundStyle(on ? .white : .primary)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }

            Text(headline(st, prev: prev, running: running))
                .font(.subheadline.weight(.semibold))

            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                tile("Lektionen", st.lessons, prev?.lessons, icon: "checkmark.seal.fill", color: Theme.ember)
                tile("Trainingstage", st.activeDays, prev?.activeDays, icon: "flame.fill", color: Theme.gold)
                tile("Minuten", st.minutes, prev?.minutes, icon: "stopwatch.fill", color: Theme.ice)
                tile("Wiederholungen", st.reps, prev?.reps, icon: "arrow.triangle.2.circlepath", color: Theme.good)
                tile("XP", st.xp, prev?.xp, icon: "star.fill", color: Theme.gold)
                tile("Aufstiege", st.levelEvents.count, prev?.levelEvents.count, icon: "arrow.up.circle.fill", color: Theme.ember)
            }

            bodyRow(st)

            if !st.levelEvents.isEmpty || !st.records.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(st.levelEvents) { e in
                        let p = Pillar(rawValue: e.pillar)
                        Label {
                            Text("\(p?.title ?? e.pillar): Stufe \(e.level + 1) – \(e.name)").font(.footnote.weight(.semibold))
                        } icon: {
                            Image(systemName: p?.icon ?? "arrow.up").foregroundStyle(p?.color ?? Theme.ember)
                        }
                    }
                    ForEach(st.records.prefix(4), id: \.exerciseId) { r in
                        let e = Catalog.exercise(r.exerciseId)
                        Label {
                            Text("Rekord \(e.name): \(e.measure == .reps ? "\(r.best) Wdh." : "\(r.best) s")").font(.footnote.weight(.semibold))
                        } icon: {
                            Image(systemName: "trophy.fill").foregroundStyle(Theme.gold)
                        }
                    }
                }
            }

            if let a = st.photos.first {
                let b = st.photos.count > 1 ? st.photos.last : nil
                HStack(spacing: 10) {
                    photo(a)
                    if let b { photo(b) }
                    Spacer(minLength: 0)
                }
            }

            if months.count > 1 { chart }

            if running && !store.monthCheckDone {
                Button { logOpen = true } label: {
                    Label("Monatscheck machen: wiegen & Taille messen", systemImage: "ruler.fill")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(ChunkyButtonStyle(color: Theme.ember))
            }
        }
        .card()
        .sheet(item: $viewing) { p in PhotoViewer(photo: p) }
    }

    // MARK: Teile

    private func headline(_ st: MonthStats, prev: MonthStats?, running: Bool) -> String {
        let name = st.month.formatted(.dateTime.month(.wide))
        if st.lessons == 0 && st.activeDays == 0 {
            return running ? "Im \(name) geht's los – deine erste Lektion wartet." : "Im \(name) war Pause. Kein Problem – weiter geht's."
        }
        guard let prev, prev.lessons > 0 else {
            return "\(st.lessons) Lektionen im \(name) – stark für den Anfang!"
        }
        let diff = st.lessons - prev.lessons
        if diff > 0 { return "\(diff) Lektionen mehr als im Vormonat – du wirst immer konstanter. 🔥" }
        if diff == 0 { return "Genauso konstant wie im Vormonat – genau so entsteht Fortschritt." }
        return running ? "Noch \(-diff) Lektionen bis zum Vormonat – du schaffst das." : "Etwas weniger als im Vormonat – nächsten Monat holst du's dir zurück."
    }

    private func tile(_ title: String, _ value: Int, _ previous: Int?, icon: String, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Image(systemName: icon).font(.caption.weight(.bold)).foregroundStyle(color)
            Text("\(value)").font(.title3.weight(.heavy)).monospacedDigit()
                .contentTransition(.numericText())
            Text(title).font(.caption2.weight(.semibold)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
            if let previous {
                let d = value - previous
                Text(d == 0 ? "±0" : String(format: "%+d", d))
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(d > 0 ? Theme.good : d < 0 ? Theme.bad : .secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(Theme.background, in: RoundedRectangle(cornerRadius: 14))
    }

    @ViewBuilder private func bodyRow(_ st: MonthStats) -> some View {
        let wBase = store.lastBefore(st.month, \.weight) ?? st.weightFirst
        let tBase = store.lastBefore(st.month, \.waist) ?? st.waistFirst
        if st.weightLast != nil || st.waistLast != nil {
            HStack(spacing: 10) {
                if let w = st.weightLast {
                    change("Gewicht", String(format: "%.1f kg", w), delta: wBase.map { w - $0 }, unit: "kg", goodDown: true)
                }
                if let t = st.waistLast {
                    change("Taille", String(format: "%.0f cm", t), delta: tBase.map { t - $0 }, unit: "cm", goodDown: true)
                }
            }
        }
    }

    private func change(_ title: String, _ value: String, delta: Double?, unit: String, goodDown: Bool) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline.weight(.heavy)).monospacedDigit()
            if let d = delta, abs(d) >= 0.05 {
                let good = goodDown ? d < 0 : d > 0
                Text(String(format: "%+.1f %@ im Monat", d, unit))
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(good ? Theme.good : Theme.bad)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(Theme.background, in: RoundedRectangle(cornerRadius: 14))
    }

    private func photo(_ p: ProgressPhoto) -> some View {
        Button { viewing = p } label: {
            VStack(spacing: 4) {
                PhotoThumb(photo: p).frame(width: 96, height: 128).clipShape(RoundedRectangle(cornerRadius: 14))
                Text(p.date.formatted(.dateTime.day().month(.abbreviated))).font(.caption2).foregroundStyle(.secondary)
            }
        }
        .buttonStyle(.plain)
    }

    private var chart: some View {
        let data = months.prefix(12).reversed().map { ($0, store.stats(for: $0).lessons) }
        return VStack(alignment: .leading, spacing: 6) {
            Text("Lektionen pro Monat").font(.caption.weight(.bold)).foregroundStyle(.secondary)
            Chart {
                ForEach(data, id: \.0) { m, n in
                    BarMark(x: .value("Monat", m, unit: .month), y: .value("Lektionen", n))
                        .foregroundStyle(Calendar.current.isDate(m, equalTo: month, toGranularity: .month) ? Theme.ember : Theme.ember.opacity(0.35))
                        .cornerRadius(6)
                }
            }
            .chartXAxis {
                AxisMarks(values: .stride(by: .month)) { _ in
                    AxisValueLabel(format: .dateTime.month(.narrow))
                }
            }
            .frame(height: 120)
        }
    }
}
