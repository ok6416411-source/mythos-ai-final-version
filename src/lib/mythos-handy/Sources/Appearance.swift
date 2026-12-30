// Aussehen wie in den Design-Videos: Live-Vorschau oben, darunter Modus, Akzentfarbe und Textgröße.
// Änderungen wirken erst nach „Übernehmen“ – bis dahin zeigt eine Leiste unten „N Änderungen · Verwerfen · Übernehmen“.
import SwiftUI

enum AccentChoice: String, CaseIterable, Identifiable {
    case graphite, olive, orange, red, blue, pink, violet
    static let key = "mythos.accent"
    var id: String { rawValue }

    /// Olivgrün war früher die Voreinstellung: einmal auf das neue Graphit umstellen.
    static func migrate() {
        let defaults = UserDefaults.standard
        guard defaults.integer(forKey: "mythos.look") < 2 else { return }
        defaults.set(2, forKey: "mythos.look")
        if defaults.string(forKey: key) == "olive" { defaults.removeObject(forKey: key) }
    }

    var name: String {
        switch self {
        case .graphite: "Graphit"
        case .olive: "Salbei"
        case .orange: "Ton"
        case .red: "Ziegel"
        case .blue: "Schiefer"
        case .pink: "Altrosa"
        case .violet: "Pflaume"
        }
    }

    /// Name derselben Farbe auf der Website und in Mythos Code (für den Konto-Abgleich).
    var webId: String {
        switch self {
        case .graphite: "graphit"
        case .olive: "olive"
        case .orange: "terracotta"
        case .red: "christmas"
        case .blue: "ocean"
        case .pink: "rose"
        case .violet: "violet"
        }
    }
    init?(webId: String) {
        guard let match = AccentChoice.allCases.first(where: { $0.webId == webId }) else { return nil }
        self = match
    }

    var color: Color {
        func dyn(_ light: UInt32, _ dark: UInt32) -> Color {
            Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: dark) : UIColor(rgb: light) })
        }
        switch self {
        case .graphite: return dyn(0x292724, 0xE5E2DC)
        case .olive: return dyn(0x4C5C42, 0xA0B092)
        case .orange: return dyn(0x884F3A, 0xC89C89)
        case .red: return dyn(0x8F433D, 0xC98D87)
        case .blue: return dyn(0x425B7B, 0x97ACC4)
        case .pink: return dyn(0x88495C, 0xCB9FAC)
        case .violet: return dyn(0x6A5686, 0xB8A8CC)
        }
    }

    /// Schrift auf der Farbe (für die Vorschau, die noch nicht übernommen ist).
    func onColor(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(UIColor(rgb: 0x171613)) : Color(UIColor(rgb: 0xFAF9F6))
    }
}

enum TextSizeChoice: String, CaseIterable, Identifiable {
    case small, standard, large, xlarge
    static let key = "mythos.textSize"
    var id: String { rawValue }
    /// Name derselben Stufe auf der Website (für den Konto-Abgleich).
    var webId: String {
        switch self {
        case .small: "sm"
        case .standard: "md"
        case .large: "lg"
        case .xlarge: "xl"
        }
    }
    init?(webId: String) {
        guard let match = TextSizeChoice.allCases.first(where: { $0.webId == webId }) else { return nil }
        self = match
    }
    var name: String {
        switch self {
        case .small: "Klein"
        case .standard: "Standard"
        case .large: "Groß"
        case .xlarge: "Sehr groß"
        }
    }
    var size: DynamicTypeSize {
        switch self {
        case .small: .medium
        case .standard: .large
        case .large: .xLarge
        case .xlarge: .xxLarge
        }
    }
    /// Größe des „Aa“ in der Auswahl.
    var sample: CGFloat {
        switch self {
        case .small: 13
        case .standard: 16
        case .large: 19
        case .xlarge: 22
        }
    }
}

struct AppearanceView: View {
    @AppStorage("mythos.appearance") private var savedMode = "system"
    @AppStorage(AccentChoice.key) private var savedAccent = AccentChoice.graphite.rawValue
    @AppStorage(TextSizeChoice.key) private var savedText = TextSizeChoice.standard.rawValue
    @Environment(\.colorScheme) private var systemScheme

    @State private var mode = "system"
    @State private var accent = AccentChoice.graphite
    @State private var text = TextSizeChoice.standard
    @State private var loaded = false
    @State private var saved = false

    private var changes: Int {
        (mode != savedMode ? 1 : 0)
            + (accent.rawValue != savedAccent ? 1 : 0)
            + (text.rawValue != savedText ? 1 : 0)
    }

    private var previewScheme: ColorScheme {
        mode == "light" ? .light : mode == "dark" ? .dark : systemScheme
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                preview
                group("Modus", value: modeName) {
                    HStack(spacing: 10) {
                        modeTile("system", "Automatisch", "circle.lefthalf.filled")
                        modeTile("light", "Hell", "sun.max")
                        modeTile("dark", "Dunkel", "moon")
                    }
                }
                group("Akzentfarbe", value: accent.name) {
                    HStack(spacing: 0) {
                        ForEach(AccentChoice.allCases) { c in
                            Button {
                                withAnimation(.spring(response: 0.3, dampingFraction: 0.6)) { accent = c }
                                Haptics.select()
                            } label: {
                                ZStack {
                                    Circle().fill(c.color.opacity(1)).environment(\.colorScheme, previewScheme)
                                        .frame(width: 33, height: 33)
                                    if accent == c {
                                        Image(systemName: "checkmark")
                                            .font(.system(size: 15, weight: .bold))
                                            .foregroundStyle(c.onColor(previewScheme))
                                            .transition(.scale.combined(with: .opacity))
                                    }
                                }
                                .padding(4)
                                .overlay(Circle().strokeBorder(accent == c ? c.color : .clear, lineWidth: 2))
                                .frame(maxWidth: .infinity)
                                .contentShape(Circle())
                            }
                            .buttonStyle(PressStyle())
                            .accessibilityLabel(c.name)
                            .accessibilityAddTraits(accent == c ? .isSelected : [])
                        }
                    }
                }
                group("Textgröße", value: text.name) {
                    HStack(spacing: 10) {
                        ForEach(TextSizeChoice.allCases) { t in
                            Button {
                                withAnimation(.snappy) { text = t }
                                Haptics.select()
                            } label: {
                                Text("Aa")
                                    .font(.system(size: t.sample, weight: .semibold))
                                    .frame(maxWidth: .infinity, minHeight: 52)
                                    .foregroundStyle(text == t ? .primary : .secondary)
                                    .background(tileBackground(text == t))
                            }
                            .buttonStyle(PressStyle())
                            .accessibilityLabel(t.name)
                        }
                    }
                }
                Text("Die Textgröße gilt für die ganze App. Die Größe aus den iPhone-Einstellungen wird dabei ersetzt.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .padding(20)
            .padding(.bottom, 80)
        }
        .background(Theme.background)
        .navigationTitle("Aussehen")
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) { pendingBar }
        .onAppear {
            guard !loaded else { return }
            loaded = true
            mode = savedMode
            accent = AccentChoice(rawValue: savedAccent) ?? .graphite
            text = TextSizeChoice(rawValue: savedText) ?? .standard
        }
    }

    private var modeName: String {
        mode == "light" ? "Hell" : mode == "dark" ? "Dunkel" : "Automatisch"
    }

    // MARK: Live-Vorschau

    private var preview: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image("Logo").resizable().scaledToFit().frame(width: 22, height: 22)
                    .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                Text("Mythos").font(.subheadline.weight(.semibold))
                Spacer()
                Circle().fill(.green).frame(width: 7, height: 7)
                Text("online").font(.caption).foregroundStyle(.secondary)
            }
            Text("Morgen 14 °C und Sonne. Soll ich dein Training auf 17 Uhr legen?")
                .font(.system(size: 15 * scale))
                .fixedSize(horizontal: false, vertical: true)
            HStack {
                Spacer()
                Text("Ja, gern")
                    .font(.system(size: 15 * scale))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(Capsule().fill(Color(.tertiarySystemFill)))
            }
            HStack {
                Text("Frag Mythos …").font(.system(size: 15 * scale)).foregroundStyle(.secondary)
                Spacer()
                Image(systemName: "arrow.up")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(accent.onColor(previewScheme))
                    .frame(width: 28, height: 28)
                    .background(Circle().fill(accent.color))
            }
            .padding(.leading, 14)
            .padding(.trailing, 6)
            .padding(.vertical, 6)
            .background(Capsule().fill(Color(.secondarySystemFill)))
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Theme.surface))
        .environment(\.colorScheme, previewScheme)
        .animation(.snappy, value: previewScheme)
        .animation(.snappy, value: text)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Vorschau")
    }

    private var scale: CGFloat { text.sample / 16 }

    // MARK: Bausteine

    private func group<Content: View>(_ title: String, value: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(title).font(.footnote.weight(.semibold)).foregroundStyle(.secondary)
                Spacer()
                Text(value).font(.footnote).foregroundStyle(Theme.accent)
            }
            content()
        }
    }

    private func modeTile(_ id: String, _ title: String, _ icon: String) -> some View {
        Button {
            withAnimation(.snappy) { mode = id }
            Haptics.select()
        } label: {
            VStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: 18))
                Text(title).font(.footnote)
            }
            .frame(maxWidth: .infinity, minHeight: 64)
            .foregroundStyle(mode == id ? .primary : .secondary)
            .background(tileBackground(mode == id))
        }
        .buttonStyle(PressStyle())
    }

    private func tileBackground(_ on: Bool) -> some View {
        RoundedRectangle(cornerRadius: 18, style: .continuous)
            .fill(Theme.surface)
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(on ? Theme.accent : .clear, lineWidth: 1.5)
            )
    }

    // MARK: Leiste „Änderungen · Verwerfen · Übernehmen“

    @ViewBuilder private var pendingBar: some View {
        if changes > 0 || saved {
            HStack(spacing: 12) {
                if saved {
                    Label("Gespeichert", systemImage: "checkmark.circle.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.accent)
                        .transition(.opacity)
                    Spacer()
                } else {
                    Circle().fill(accent.color).frame(width: 7, height: 7)
                    Text(changes == 1 ? "1 Änderung" : "\(changes) Änderungen")
                        .font(.subheadline.weight(.medium))
                        .contentTransition(.numericText())
                    Spacer()
                    Button("Verwerfen") {
                        withAnimation(.snappy) {
                            mode = savedMode
                            accent = AccentChoice(rawValue: savedAccent) ?? .graphite
                            text = TextSizeChoice(rawValue: savedText) ?? .standard
                        }
                    }
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    Button {
                        savedMode = mode
                        savedAccent = accent.rawValue
                        savedText = text.rawValue
                        Task { await SettingsSync.run() }
                        Haptics.success()
                        withAnimation(.snappy) { saved = true }
                        DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { withAnimation(.snappy) { saved = false } }
                    } label: {
                        Text("Übernehmen")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(accent.onColor(systemScheme))
                            .padding(.horizontal, 16)
                            .padding(.vertical, 9)
                            .background(Capsule().fill(accent.color))
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, 16)
            .frame(height: 56)
            .glass(Capsule())
            .padding(.horizontal, 16)
            .padding(.bottom, 8)
            .transition(.move(edge: .bottom).combined(with: .opacity))
            .animation(.snappy, value: changes)
        }
    }
}
