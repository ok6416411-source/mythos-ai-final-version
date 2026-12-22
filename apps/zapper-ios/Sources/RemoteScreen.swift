// Hauptbildschirm: eine Fernbedienung, die auf eine Seite passt.
import SwiftUI

struct RemoteScreen: View {
    enum Sheet: String, Identifiable {
        case add, settings, keyboard, numbers
        var id: String { rawValue }
    }

    @EnvironmentObject private var hub: TVHub
    @AppStorage("touchpad") private var touchpad = false
    @AppStorage("awake") private var awake = false
    @State private var sheet: Sheet?
    @State private var repair: TV?

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            if hub.tvs.isEmpty { empty } else { remote }
        }
        .overlay(alignment: .top) { notice }
        .sheet(item: $sheet) { which in
            switch which {
            case .add: AddTVScreen()
            case .settings: SettingsScreen()
            case .keyboard: KeyboardSheet()
            case .numbers: NumbersSheet()
            }
        }
        .sheet(item: $repair) { tv in
            NavigationStack { PairScreen(tv: tv) { repair = nil } }
        }
        .onChange(of: awake, initial: true) { _, on in UIApplication.shared.isIdleTimerDisabled = on }
        .onAppear {
            switch Demo.on ? Demo.screen : "" {
            case "add", "pair", "manual": sheet = .add
            case "settings", "shortcuts": sheet = .settings
            case "keyboard": sheet = .keyboard
            case "numbers": sheet = .numbers
            default: break
            }
        }
    }

    // MARK: Fernbedienung

    private var remote: some View {
        GeometryReader { geo in
            let tight = geo.size.height < 700
            VStack(spacing: 0) {
                header.frame(height: 48)
                Spacer(minLength: 6)
                ZStack {
                    if touchpad || (Demo.on && Demo.screen == "touchpad") { Touchpad() } else { DPad() }
                }
                .frame(height: min(geo.size.width - 48, geo.size.height * (tight ? 0.35 : 0.39)))
                Spacer(minLength: 6)
                HStack(spacing: 12) {
                    pill(.back, "Zurück", "arrow.uturn.backward", .long)
                    pill(.home, "Startseite", "house", .long)
                    pill(.menu, "Menü", "line.3.horizontal", .tap)
                }
                .frame(height: tight ? 48 : 56)
                Spacer(minLength: 6)
                HStack(spacing: 12) {
                    Rocker(up: .volumeUp, down: .volumeDown, upName: "Lauter", downName: "Leiser", upIcon: "plus", downIcon: "minus", title: volumeTitle)
                    VStack(spacing: 12) {
                        pill(.mute, "Stumm", hub.muted ? "speaker.slash.fill" : "speaker.slash", .tap)
                        tool("Zifferntasten", "circle.grid.3x3") { sheet = .numbers }
                    }
                    .frame(maxWidth: .infinity)
                    Rocker(up: .channelUp, down: .channelDown, upName: "Nächster Sender", downName: "Voriger Sender", upIcon: "chevron.up", downIcon: "chevron.down", title: "Sender")
                }
                .frame(height: tight ? 112 : 128)
                Spacer(minLength: 6)
                HStack(spacing: 12) {
                    pill(.rewind, "Zurückspulen", "backward", .repeats)
                    pill(.playPause, "Wiedergabe oder Pause", "playpause", .tap)
                    pill(.forward, "Vorspulen", "forward", .repeats)
                }
                .frame(height: tight ? 48 : 56)
                Spacer(minLength: 6)
                apps.frame(height: 46)
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 8)
        }
    }

    private var volumeTitle: String {
        if hub.muted { return "Stumm" }
        if let v = hub.volume { return "\(Int((v * 100).rounded())) %" }
        return "Ton"
    }

    private func pill(_ key: RemoteKey, _ name: String, _ icon: String, _ style: HoldStyle) -> some View {
        RemoteButton(key: key, name: name, style: style, shape: Capsule()) { KeyIcon(icon) }
    }

    private func tool(_ name: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button { Haptic.tap(); action() } label: {
            KeyIcon(icon)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Capsule().fill(Theme.key))
                .contentShape(Capsule())
        }
        .buttonStyle(PushStyle())
        .accessibilityLabel(name)
    }

    private var header: some View {
        HStack(spacing: 6) {
            Menu {
                ForEach(hub.tvs) { tv in
                    Button { hub.select(tv) } label: {
                        if tv.id == hub.selected?.id { Label(tv.name, systemImage: "checkmark") } else { Text(tv.name) }
                    }
                }
                Divider()
                Button { sheet = .add } label: { Label("Fernseher hinzufügen", systemImage: "plus") }
                Button { sheet = .settings } label: { Label("Einstellungen", systemImage: "gearshape") }
            } label: {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 5) {
                        Text(hub.selected?.name ?? "").font(.headline).lineLimit(1)
                        Image(systemName: "chevron.down").font(.caption2.weight(.bold)).foregroundStyle(Theme.quiet)
                    }
                    status
                }
                .foregroundStyle(.primary)
                .contentShape(Rectangle())
            }
            Spacer(minLength: 8)
            small("Tastatur", "keyboard") { sheet = .keyboard }
            small(touchpad ? "Steuerkreuz zeigen" : "Touchpad zeigen", touchpad ? "dpad" : "hand.draw") { withAnimation(.snappy) { touchpad.toggle() } }
            Button { Haptic.press(); hub.togglePower() } label: {
                Image(systemName: "power")
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 44, height: 44)
                    .background(Circle().fill(Theme.accent))
            }
            .buttonStyle(PushStyle())
            .accessibilityLabel("Fernseher ein- oder ausschalten")
        }
    }

    private func small(_ name: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button { Haptic.tap(); action() } label: {
            KeyIcon(icon, 17).frame(width: 44, height: 44).background(Circle().fill(Theme.key))
        }
        .buttonStyle(PushStyle())
        .accessibilityLabel(name)
    }

    @ViewBuilder
    private var status: some View {
        switch hub.status {
        case .connected: Text("Verbunden").font(.caption).foregroundStyle(Theme.quiet)
        case .connecting: Text("Verbindet …").font(.caption).foregroundStyle(Theme.quiet)
        case .idle: Text("Bereit").font(.caption).foregroundStyle(Theme.quiet)
        case .failed(_, let pair): Text(pair ? "Neu koppeln nötig" : "Nicht erreichbar").font(.caption).foregroundStyle(Theme.accent)
        }
    }

    @ViewBuilder
    private var apps: some View {
        let list = TVApp.available(on: hub.selected?.kind ?? .googleTV)
        if list.isEmpty {
            // Manche Fernseher verraten ihre Apps nicht; dann gibt es hier die Farbtasten.
            HStack(spacing: 12) {
                dot(.red, "Rot", .red); dot(.green, "Grün", .green); dot(.yellow, "Gelb", .yellow); dot(.blue, "Blau", .blue)
            }
        } else {
            ScrollView(.horizontal) {
                HStack(spacing: 10) {
                    ForEach(list) { app in
                        Button { Haptic.tap(); hub.open(app) } label: {
                            Text(app.title)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(.primary)
                                .padding(.horizontal, 18)
                                .frame(height: 46)
                                .background(Capsule().fill(Theme.key))
                        }
                        .buttonStyle(PushStyle())
                        .accessibilityLabel("\(app.title) öffnen")
                    }
                }
                .padding(.horizontal, 24)
            }
            .scrollIndicators(.hidden)
            .padding(.horizontal, -24)
        }
    }

    private func dot(_ key: RemoteKey, _ name: String, _ color: Color) -> some View {
        RemoteButton(key: key, name: name, shape: Capsule()) { Capsule().fill(color).frame(width: 26, height: 8) }
    }

    // MARK: Hinweise

    @ViewBuilder
    private var notice: some View {
        ZStack {
            if case .failed(let text, let pair) = hub.status, !hub.tvs.isEmpty {
                HStack(spacing: 12) {
                    Text(text).font(.footnote).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                    Button(pair ? "Koppeln" : "Erneut") {
                        if pair { repair = hub.selected } else { hub.connectSelected() }
                    }
                    .font(.footnote.weight(.semibold))
                }
                .padding(14)
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(.regularMaterial))
                .padding(.horizontal, 24)
                .transition(.move(edge: .top).combined(with: .opacity))
            } else if let text = hub.notice {
                Text(text)
                    .font(.footnote.weight(.medium))
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 18).padding(.vertical, 12)
                    .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(.regularMaterial))
                    .padding(.horizontal, 24)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .padding(.top, 54)
        .animation(.snappy, value: hub.notice)
        .animation(.snappy, value: hub.status)
    }

    // MARK: Erster Start

    private var empty: some View {
        VStack(alignment: .leading, spacing: 14) {
            Spacer()
            Image(systemName: "av.remote.fill").font(.system(size: 54)).foregroundStyle(Theme.accent)
            Text("Dein iPhone ist jetzt die Fernbedienung").font(.largeTitle.bold()).fixedSize(horizontal: false, vertical: true)
            Text("Samsung, LG, Philips, Sony, Panasonic, Fire TV, Google TV und Roku. Fernseher und iPhone müssen im selben WLAN sein.")
                .foregroundStyle(Theme.quiet)
            Spacer()
            Button { sheet = .add } label: {
                Text("Fernseher suchen")
                    .font(.headline).foregroundStyle(.white)
                    .frame(maxWidth: .infinity).frame(height: 54)
                    .background(Capsule().fill(Theme.accent))
            }
            .buttonStyle(PushStyle())
        }
        .padding(28)
    }
}

// MARK: - Tastatur

struct KeyboardSheet: View {
    @EnvironmentObject private var hub: TVHub
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Text("Öffne auf dem Fernseher ein Textfeld, z. B. die Suche. Dann schreibst du hier.")
                    .font(.subheadline).foregroundStyle(Theme.quiet)
                TextField("Text für den Fernseher", text: $text)
                    .focused($focused)
                    .submitLabel(.send)
                    .onSubmit(send)
                    .padding(.horizontal, 16).frame(height: 52)
                    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.key))
                HStack(spacing: 12) {
                    plain("Löschen", "delete.left") { hub.tap(.delete) }
                    plain("Enter", "return") { hub.tap(.enter) }
                    plain("Senden", "arrow.up") { send() }.disabled(text.isEmpty).opacity(text.isEmpty ? 0.45 : 1)
                }
                Spacer(minLength: 0)
            }
            .padding(24)
            .background(Theme.background)
            .navigationTitle("Tastatur").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
        .onAppear { focused = true }
    }

    private func plain(_ title: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button { Haptic.tap(); action() } label: {
            Label(title, systemImage: icon).font(.subheadline.weight(.medium)).foregroundStyle(.primary)
                .frame(maxWidth: .infinity).frame(height: 48)
                .background(Capsule().fill(Theme.key))
        }
        .buttonStyle(PushStyle())
    }

    private func send() {
        guard !text.isEmpty else { return }
        hub.send(text)
        text = ""
        focused = true
    }
}

// MARK: - Ziffern und Sondertasten

struct NumbersSheet: View {
    @Environment(\.dismiss) private var dismiss
    private let digits: [RemoteKey] = [.n1, .n2, .n3, .n4, .n5, .n6, .n7, .n8, .n9]

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 3), spacing: 12) {
                    ForEach(digits, id: \.self) { digit($0) }
                    icon(.info, "Info", "info.circle")
                    digit(.n0)
                    icon(.guide, "Programmübersicht", "list.bullet.rectangle")
                }
                HStack(spacing: 12) {
                    color(.red, "Rot", .red); color(.green, "Grün", .green); color(.yellow, "Gelb", .yellow); color(.blue, "Blau", .blue)
                }
                HStack(spacing: 12) {
                    icon(.input, "Quelle", "rectangle.on.rectangle"); icon(.previous, "Voriges", "backward.end")
                    icon(.next, "Nächstes", "forward.end"); icon(.settings, "Einstellungen", "gearshape")
                }
                Spacer(minLength: 0)
            }
            .padding(24)
            .background(Theme.background)
            .navigationTitle("Weitere Tasten").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .presentationDetents([.fraction(0.72), .large])
    }

    private func digit(_ key: RemoteKey) -> some View {
        RemoteButton(key: key, name: key.digit ?? "", shape: Capsule()) {
            Text(key.digit ?? "").font(.title2.weight(.medium))
        }
        .frame(height: 56)
    }

    private func icon(_ key: RemoteKey, _ name: String, _ symbol: String) -> some View {
        RemoteButton(key: key, name: name, shape: Capsule()) { KeyIcon(symbol, 19) }.frame(height: 56)
    }

    private func color(_ key: RemoteKey, _ name: String, _ color: Color) -> some View {
        RemoteButton(key: key, name: name, shape: Capsule()) { Capsule().fill(color).frame(width: 26, height: 8) }.frame(height: 44)
    }
}
