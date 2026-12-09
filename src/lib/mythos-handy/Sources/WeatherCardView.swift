// Wetterkarte im Chat: echte Daten (Open-Meteo), die der Server zur Frage abgerufen hat.
import SwiftUI

struct WeatherCardView: View {
    let data: WeatherData

    private var focus: WeatherData.Day? {
        let i = data.focusDay ?? 0
        return data.days.indices.contains(i) ? data.days[i] : data.days.first
    }

    private var week: [WeatherData.Day] { Array(data.days.prefix(7)) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Jetzt
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(data.place).font(.headline).lineLimit(1)
                    let whereText = [data.region, data.country].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
                    if !whereText.isEmpty {
                        Text(whereText).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                    HStack(alignment: .lastTextBaseline, spacing: 10) {
                        Text("\(Int(data.current.temp.rounded()))°")
                            .font(.system(size: 52, weight: .light))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(data.current.label ?? "").font(.subheadline.weight(.medium))
                            Text(subline).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    .padding(.top, 6)
                }
                Spacer(minLength: 8)
                WeatherIcon(name: Self.symbol(Int(data.current.code), day: data.current.isDay ?? true))
                    .font(.system(size: 46))
            }
            .padding(14)
            .background(LinearGradient(colors: [Theme.accent.opacity(0.16), .clear], startPoint: .topLeading, endPoint: .bottomTrailing))

            Divider()
            // Kennzahlen
            HStack {
                stat("thermometer.medium", "Gefühlt", data.current.feels.map { "\(Int($0.rounded()))°" })
                stat("humidity", "Feuchte", data.current.humidity.map { "\(Int($0.rounded())) %" })
                stat("wind", "Wind", data.current.wind.map { "\(Int($0.rounded())) km/h" })
                stat("umbrella", "Regen", focus?.rainChance.map { "\(Int($0.rounded())) %" })
            }
            .padding(.vertical, 10)
            .padding(.horizontal, 6)

            if !data.hours.isEmpty {
                Divider()
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 18) {
                        ForEach(Array(data.hours.prefix(24).enumerated()), id: \.offset) { index, hour in
                            VStack(spacing: 6) {
                                Text(index == 0 ? "Jetzt" : String(hour.time.dropFirst(11).prefix(5)))
                                    .font(.caption2).foregroundStyle(.secondary)
                                WeatherIcon(name: Self.symbol(Int(hour.code), day: hour.isDay ?? true))
                                    .frame(height: 20)
                                Text("\(Int(hour.temp.rounded()))°").font(.footnote.weight(.medium))
                            }
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                }
            }

            if !week.isEmpty {
                Divider()
                let lo = week.map(\.min).min() ?? 0
                let hi = week.map(\.max).max() ?? 1
                VStack(spacing: 8) {
                    ForEach(Array(week.enumerated()), id: \.offset) { index, day in
                        HStack(spacing: 10) {
                            Text(Self.dayLabel(day.date, index))
                                .font(.subheadline)
                                .fontWeight(index == (data.focusDay ?? 0) ? .semibold : .regular)
                                .frame(width: 58, alignment: .leading)
                            WeatherIcon(name: Self.symbol(Int(day.code), day: true))
                                .frame(width: 24)
                            Text("\(Int(day.min.rounded()))°").font(.footnote).foregroundStyle(.secondary).frame(width: 32, alignment: .trailing)
                            TemperatureBar(lo: lo, hi: hi, min: day.min, max: day.max)
                            Text("\(Int(day.max.rounded()))°").font(.footnote.weight(.medium)).frame(width: 32, alignment: .leading)
                        }
                    }
                }
                .padding(14)
            }

            Text("Daten: Open-Meteo")
                .font(.caption2)
                .foregroundStyle(.secondary)
                .padding(.horizontal, 14)
                .padding(.bottom, 10)
        }
        .background(Theme.surface)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.border))
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Wetter für \(data.place)")
    }

    private var subline: String {
        var parts: [String] = []
        if let f = focus {
            let prefix = (data.focusDay ?? 0) > 0 ? Self.dayLabel(f.date, data.focusDay ?? 0) + ": " : ""
            parts.append("\(prefix)H \(Int(f.max.rounded()))° T \(Int(f.min.rounded()))°")
        }
        return parts.joined()
    }

    private func stat(_ icon: String, _ label: String, _ value: String?) -> some View {
        VStack(spacing: 3) {
            Image(systemName: icon).font(.caption).foregroundStyle(Theme.accent)
            Text(value ?? "–").font(.footnote.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
            Text(label).font(.caption2).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity)
    }

    private static let weekday: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "EE"
        f.timeZone = TimeZone(identifier: "UTC")
        return f
    }()

    private static let isoDay: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        f.timeZone = TimeZone(identifier: "UTC")
        return f
    }()

    static func dayLabel(_ iso: String, _ index: Int) -> String {
        if index == 0 { return "Heute" }
        if index == 1 { return "Morgen" }
        guard let date = isoDay.date(from: String(iso.prefix(10))) else { return iso }
        return weekday.string(from: date).replacingOccurrences(of: ".", with: "")
    }

    /// SF Symbol zum WMO-Wettercode (nachts Mond statt Sonne).
    static func symbol(_ code: Int, day: Bool) -> String {
        switch code {
        case 0, 1: return day ? "sun.max.fill" : "moon.stars.fill"
        case 2: return day ? "cloud.sun.fill" : "cloud.moon.fill"
        case 3: return "cloud.fill"
        case 45, 48: return "cloud.fog.fill"
        case 51...57: return "cloud.drizzle.fill"
        case 61...67, 80...82: return "cloud.rain.fill"
        case 71...77, 85, 86: return "cloud.snow.fill"
        case 95...: return "cloud.bolt.rain.fill"
        default: return "cloud.fill"
        }
    }
}

private struct TemperatureBar: View {
    let lo: Double, hi: Double, min: Double, max: Double

    var body: some View {
        GeometryReader { geo in
            let span = Swift.max(1, hi - lo)
            let start = (min - lo) / span * geo.size.width
            let width = Swift.max(6, (max - min) / span * geo.size.width)
            ZStack(alignment: .leading) {
                Capsule().fill(Color.secondary.opacity(0.15))
                Capsule()
                    .fill(LinearGradient(colors: [Color.blue.opacity(0.7), Theme.accent, Color.orange], startPoint: .leading, endPoint: .trailing))
                    .frame(width: width)
                    .offset(x: start)
            }
        }
        .frame(height: 5)
    }
}

/// Wettersymbol: im Dunkeln Apples Mehrfarben-Symbole; im Hellen graue Wolken, damit sie auf hellem Grund sichtbar bleiben.
struct WeatherIcon: View {
    let name: String
    @Environment(\.colorScheme) private var scheme

    private var accent: Color {
        if name.contains("bolt") { return .yellow }
        if name.contains("snow") || name.contains("sleet") { return .cyan }
        if name.contains("rain") || name.contains("drizzle") { return .blue }
        if name.contains("sun") { return .orange }
        if name.contains("moon") { return .indigo }
        return Color(white: 0.55)
    }

    var body: some View {
        if scheme == .dark || name.hasPrefix("sun") {
            Image(systemName: name).symbolRenderingMode(.multicolor)
        } else {
            Image(systemName: name)
                .symbolRenderingMode(.palette)
                .foregroundStyle(Color(white: 0.6), accent)
        }
    }
}
