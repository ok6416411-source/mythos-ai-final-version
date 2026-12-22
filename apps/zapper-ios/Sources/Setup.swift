// Fernseher suchen, koppeln und verwalten, dazu die Anleitung für Kurzbefehle.
import AppIntents
import SwiftUI

struct AddTVScreen: View {
    @Environment(\.dismiss) private var dismiss
    @StateObject private var discovery = Discovery()
    @State private var path: [TV] = []
    @State private var host = ""
    @State private var kind: TVKind = .samsung

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section {
                    ForEach(discovery.found) { tv in
                        Button { path = [TV(name: tv.name, kind: tv.kind, host: tv.host)] } label: {
                            HStack(spacing: 14) {
                                Image(systemName: tv.kind == .fireTV || tv.kind == .roku ? "mediastick" : "tv")
                                    .font(.title3).foregroundStyle(Theme.accent).frame(width: 30)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(tv.name).foregroundStyle(.primary)
                                    Text(tv.kind.title).font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    if discovery.searching {
                        HStack(spacing: 14) {
                            ProgressView().frame(width: 30)
                            Text(discovery.found.isEmpty ? "Sucht Fernseher im WLAN …" : "Sucht weiter …").foregroundStyle(.secondary)
                        }
                    }
                } header: { Text("Gefunden") } footer: {
                    Text("Der Fernseher muss eingeschaltet und im selben WLAN sein wie dein iPhone.")
                }
                if discovery.denied {
                    Section {
                        Button("Einstellungen öffnen") {
                            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                        }
                    } footer: { Text("Zapper darf dein lokales Netzwerk nicht nutzen und findet so keinen Fernseher. Schalte dort „Lokales Netzwerk“ ein.") }
                }
                Section {
                    Picker("Marke", selection: $kind) { ForEach(TVKind.allCases) { Text($0.title).tag($0) } }
                    TextField("IP-Adresse, z. B. 192.168.178.31", text: $host)
                        .keyboardType(.decimalPad)
                        .autocorrectionDisabled()
                    Button("Weiter") {
                        let clean = host.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)
                        path = [TV(name: kind == .googleTV ? "Fernseher" : kind.title, kind: kind, host: clean)]
                    }
                    .disabled(!LocalNet.isPrivate(host.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)))
                } header: { Text("Nicht dabei?") } footer: {
                    Text("\(kind.title): \(kind.hint). Die IP-Adresse steht in den Netzwerk-Einstellungen des Fernsehers.")
                }
            }
            .navigationTitle("Fernseher hinzufügen").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } } }
            .navigationDestination(for: TV.self) { tv in PairScreen(tv: tv) { dismiss() } }
        }
        .onAppear {
            discovery.start()
            if Demo.on && Demo.screen == "pair" { path = [TV(id: "demo2", name: "Philips 43PFS6855", kind: .philips, host: "192.168.178.44")] }
        }
        .onDisappear { discovery.stop() }
    }
}

struct PairScreen: View {
    enum Step: Equatable { case working, confirm, code, done, failed(String) }

    let tv: TV
    let finished: () -> Void
    @EnvironmentObject private var hub: TVHub
    @State private var step: Step = .working
    @State private var code = ""
    @State private var wrong = 0
    @State private var checking = false
    @State private var hint: String?
    @State private var pairing: CodePairing?
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            switch step {
            case .working:
                line("Verbindet mit \(tv.name) …", "Das dauert nur einen Moment.")
                ProgressView()
            case .confirm:
                line("Schau auf den Fernseher", "Bestätige dort die Anfrage von Zapper mit der alten Fernbedienung (Zulassen oder Ja). Das ist nur einmal nötig.")
                ProgressView()
            case .code:
                line("Code vom Fernseher eingeben", "\(tv.name) zeigt jetzt einen Code mit \(length) Zeichen.")
                codeField
                if checking { ProgressView() } else if let hint { Text(hint).font(.footnote).foregroundStyle(Theme.accent) }
            case .done:
                Image(systemName: "checkmark.circle.fill").font(.system(size: 56)).foregroundStyle(Theme.accent)
                    .transition(.scale.combined(with: .opacity))
                line("Verbunden", "\(tv.name) hört jetzt auf dein iPhone.")
            case .failed(let text):
                line("Das hat nicht geklappt", text)
                Button { start() } label: {
                    Text("Noch einmal versuchen").font(.headline).foregroundStyle(.white)
                        .frame(maxWidth: .infinity).frame(height: 52).background(Capsule().fill(Theme.accent))
                }
                .buttonStyle(PushStyle())
            }
            Spacer()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(28)
        .background(Theme.background.ignoresSafeArea())
        .navigationTitle(tv.kind.title).navigationBarTitleDisplayMode(.inline)
        .animation(.snappy, value: step)
        .onAppear { start() }
        .onDisappear { pairing?.cancel() }
    }

    private func line(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.title2.bold())
            Text(text).foregroundStyle(Theme.quiet).fixedSize(horizontal: false, vertical: true)
        }
    }

    private var length: Int { pairing?.codeLength ?? 4 }

    private var codeField: some View {
        ZStack {
            TextField("", text: $code)
                .keyboardType(pairing?.digitsOnly ?? true ? .numberPad : .asciiCapable)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                .focused($focused)
                .opacity(0.02)
                .accessibilityLabel("Code")
            HStack(spacing: 10) {
                ForEach(0..<length, id: \.self) { i in
                    let chars = Array(code)
                    Text(i < chars.count ? String(chars[i]) : "")
                        .font(.title.weight(.semibold).monospaced())
                        .frame(maxWidth: 58).frame(height: 62)
                        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.key))
                        .overlay {
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .stroke(Theme.accent, lineWidth: i == chars.count && focused ? 2 : 0)
                        }
                }
            }
            .allowsHitTesting(false)
        }
        .frame(height: 62)
        .contentShape(Rectangle())
        .onTapGesture { focused = true }
        .modifier(Shake(times: CGFloat(wrong)))
        .onChange(of: code) { _, new in
            let digits = pairing?.digitsOnly ?? true
            let clean = String(new.uppercased().filter { digits ? $0.isNumber : $0.isHexDigit }.prefix(length))
            if clean != new { code = clean } else if clean.count == length, !checking, !Demo.on { check(clean) }
        }
    }

    private func start() {
        if Demo.on { step = .code; code = "48"; return }
        step = .working
        code = ""
        Task {
            do {
                if let pairing = try await makePairing(tv) {
                    self.pairing = pairing
                    try await pairing.begin()
                    step = .code
                    focused = true
                } else {
                    if tv.kind == .samsung || tv.kind == .lg { step = .confirm }
                    try await connectOnce()
                    finish()
                }
            } catch { step = .failed(error.localizedDescription) }
        }
    }

    private func check(_ clean: String) {
        guard let pairing else { return }
        checking = true
        Task {
            defer { checking = false }
            do {
                try await pairing.finish(clean)
                finish()
            } catch {
                withAnimation(.linear(duration: 0.4)) { wrong += 1 }
                code = ""
                hint = error.localizedDescription
                // Google TV schließt nach einem falschen Code und zeigt dann einen neuen.
                if tv.kind == .googleTV { start() }
            }
        }
    }

    /// Verbindet zur Probe, damit nur Fernseher in die Liste kommen, die wirklich antworten.
    private func connectOnce() async throws {
        let driver = makeDriver(tv, DriverEvents())
        do { try await driver.connect() } catch { driver.close(); throw error }
        driver.close()
    }

    private func finish() {
        focused = false
        step = .done
        Haptic.success()
        hub.add(tv)
        Task {
            try? await Task.sleep(nanoseconds: 1_100_000_000)
            finished()
        }
    }
}

/// Kurzes Schütteln bei falschem Code.
struct Shake: GeometryEffect {
    var times: CGFloat
    var animatableData: CGFloat { get { times } set { times = newValue } }
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 9 * sin(times * .pi * 6), y: 0))
    }
}

// MARK: - Einstellungen

struct SettingsScreen: View {
    @EnvironmentObject private var hub: TVHub
    @Environment(\.dismiss) private var dismiss
    @AppStorage("haptics") private var haptics = true
    @AppStorage("awake") private var awake = false
    @AppStorage("look") private var look = "auto"
    @State private var renaming: TV?
    @State private var name = ""
    @State private var repair: TV?
    @State private var adding = false
    @State private var path: [String] = []

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section("Fernseher") {
                    ForEach(hub.tvs) { tv in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(tv.name)
                                Text("\(tv.kind.title), \(tv.host)").font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Menu {
                                Button { name = tv.name; renaming = tv } label: { Label("Umbenennen", systemImage: "pencil") }
                                Button { repair = tv } label: { Label("Neu koppeln", systemImage: "arrow.triangle.2.circlepath") }
                                Button(role: .destructive) { hub.remove(tv) } label: { Label("Entfernen", systemImage: "trash") }
                            } label: { Image(systemName: "ellipsis").frame(width: 44, height: 36).contentShape(Rectangle()) }
                            .accessibilityLabel("\(tv.name) bearbeiten")
                        }
                    }
                    Button { adding = true } label: { Label("Fernseher hinzufügen", systemImage: "plus") }
                }
                Section {
                    NavigationLink(value: "shortcuts") { Label("Kurzbefehle und Siri", systemImage: "square.stack.3d.up") }
                }
                Section("Bedienung") {
                    Toggle("Vibration beim Drücken", isOn: $haptics)
                    Toggle("Bildschirm bleibt an", isOn: $awake)
                    Picker("Aussehen", selection: $look) {
                        Text("Automatisch").tag("auto"); Text("Hell").tag("light"); Text("Dunkel").tag("dark")
                    }
                }
                Section {
                    LabeledContent("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
                } footer: {
                    Text("Zapper spricht nur mit deinem Fernseher im WLAN. Es gibt kein Konto, keine Werbung und keine Daten im Internet.")
                }
            }
            .navigationTitle("Einstellungen").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
            .navigationDestination(for: String.self) { _ in ShortcutsScreen() }
        }
        .alert("Fernseher umbenennen", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Name", text: $name)
            Button("Abbrechen", role: .cancel) { renaming = nil }
            Button("Sichern") { if let tv = renaming { hub.rename(tv, name) }; renaming = nil }
        }
        .sheet(item: $repair) { tv in NavigationStack { PairScreen(tv: tv) { repair = nil } } }
        .sheet(isPresented: $adding) { AddTVScreen() }
        .onAppear { if Demo.on && Demo.screen == "shortcuts" { path = ["shortcuts"] } }
    }
}

struct ShortcutsScreen: View {
    private let actions: [(String, String, String)] = [
        ("power", "Ein, aus oder umschalten", "„Schalte den Fernseher mit Zapper“"),
        ("play.tv", "App öffnen", "„Öffne Netflix mit Zapper“"),
        ("playpause", "Wiedergabe oder Pause", "„Pause mit Zapper“"),
        ("speaker.wave.2", "Lauter, leiser, stumm", "„Lauter mit Zapper“"),
        ("dpad", "Beliebige Taste, auch mehrmals", "„Drücke OK mit Zapper“"),
        ("keyboard", "Text eingeben", "„Schreibe mit Zapper“"),
    ]
    private let ideas: [(String, String)] = [
        ("Filmabend", "Fernseher einschalten → 5 Sekunden warten → Netflix öffnen → Licht dimmen"),
        ("Gute Nacht", "Uhrzeit-Automation um 23:30 → Fernseher ausschalten"),
        ("Ich bin zu Hause", "Automation „Ankommen“ → Fernseher einschalten → YouTube öffnen"),
        ("Lieblingssender", "Taste 1, Taste 7, dann OK"),
    ]

    var body: some View {
        List {
            Section {
                ForEach(actions, id: \.1) { icon, title, phrase in
                    HStack(spacing: 14) {
                        Image(systemName: icon).foregroundStyle(Theme.accent).frame(width: 28)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(title)
                            Text(phrase).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
                ShortcutsLink().shortcutsLinkStyle(.automaticOutline)
            } header: { Text("Bausteine und Siri-Sätze") } footer: {
                Text("In der Kurzbefehle-App findest du alle Bausteine unter Zapper. Sie laufen im Hintergrund, Zapper geht dabei nicht auf.")
            }
            Section("Ideen") {
                ForEach(ideas, id: \.0) { title, steps in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(title).font(.headline)
                        Text(steps).font(.subheadline).foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 2)
                }
            }
            Section("Mit einem Griff") {
                Text("Kurzbefehle kannst du auf den Home-Bildschirm, ins Kontrollzentrum und auf die Aktionstaste legen, zum Beispiel „Ein / Aus“ oder „Pause“.")
                    .font(.subheadline)
            }
        }
        .navigationTitle("Kurzbefehle und Siri").navigationBarTitleDisplayMode(.inline)
    }
}
