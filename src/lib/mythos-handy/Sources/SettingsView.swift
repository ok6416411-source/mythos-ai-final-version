// Einstellungen als Blatt (wie bei Claude/ChatGPT): Profil, Nutzung, KI, Connectoren, Erinnerungen, Wetter,
// Darstellung, PC, Konto. Dazu die eigenen Bildschirme für Connectoren, Erinnerungen und Anweisungen.
import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var backend: Backend
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var remote: RemoteStore
    @EnvironmentObject private var connectors: ConnectorStore
    @Environment(\.dismiss) private var dismiss
    @AppStorage(AccentChoice.key) private var accentRaw = AccentChoice.graphite.rawValue
    @AppStorage("mythos.haptics") private var haptics = true
    @AppStorage(Notifier.enabledKey) private var notifyLong = true
    @AppStorage(WeatherPrefs.locationKey) private var useLocation = false
    @State private var place = WeatherPrefs.place
    @State private var web: WebPage?
    @State private var confirmLogout = false
    @State private var profileName = ""
    @State private var usage: Usage?
    @State private var deleteText = ""
    @State private var showDelete = false
    @State private var deleting = false
    @State private var message: String?

    @ObservedObject private var updater = Updater.shared
    private var version: String {
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "–"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 14) {
                        Text(initials)
                            .font(.title3.weight(.semibold))
                            .foregroundStyle(Theme.onAccent)
                            .frame(width: 52, height: 52)
                            .background(Circle().fill(Theme.accent))
                        VStack(alignment: .leading, spacing: 3) {
                            TextField("Dein Name", text: $profileName)
                                .font(.headline)
                                .submitLabel(.done)
                                .onSubmit { saveName() }
                            Text(backend.session?.email ?? "").font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 4)
                }

                if let release = updater.release {
                    Section {
                        Button { updater.install() } label: { SettingLabel("Version \(release.version) installieren", "arrow.down.circle") }
                    } footer: { Text(release.notes) }
                }

                if let usage {
                    Section {
                        UsageRow(label: "Letzte Stunde", used: usage.hour, limit: usage.limitHour)
                        UsageRow(label: "Letzte 7 Tage", used: usage.week, limit: usage.limitWeek)
                        UsageRow(label: "Letzte 30 Tage", used: usage.month, limit: usage.limitMonth)
                        Button { web = WebPage(title: "Tarif", path: "/settings/tarif") } label: {
                            SettingLabel(usage.tier == "free" ? "Auf Pro upgraden" : "Tarif verwalten", "sparkles")
                        }
                    } header: {
                        Text("Nutzung · \(usage.tierName)")
                    } footer: {
                        Text("MythosAI-Tokens über Website, App, Mythos Code und API zusammen.")
                    }
                }

                Section("KI") {
                    Picker(selection: $chat.model) {
                        ForEach(modelOptions) { option in
                            Label { Text(option.name + (option.pro ? " (Pro)" : "")) } icon: { ModelLogo.image(option.family) }.tag(option.id)
                        }
                    } label: { SettingLabel("Modell", "cpu") }
                    NavigationLink { VoiceSettingsView() } label: {
                        LabeledContent {
                            Text(MythosVoice.name(MythosVoice.selected))
                        } label: { SettingLabel("Stimme", "waveform") }
                    }
                    NavigationLink { InstructionsView() } label: { SettingLabel("Anpassen", "slider.horizontal.3") }
                    NavigationLink { SkillsView() } label: { SettingLabel("Skills", "book.closed") }
                    NavigationLink { MemoriesView() } label: { SettingLabel("Erinnerungen", "brain.head.profile") }
                    NavigationLink { ConnectorsView() } label: {
                        LabeledContent {
                            Text("\(connectors.items.filter(\.enabled).count) aktiv")
                        } label: { SettingLabel("Connectoren", "square.stack.3d.up") }
                    }
                }

                Section {
                    TextField("Ort, z. B. Chemnitz", text: $place)
                        .textContentType(.addressCity)
                        .submitLabel(.done)
                    Toggle(isOn: Binding(get: { useLocation }, set: { on in
                        if on { Task { useLocation = await LocationOnce.shared.requestPermission() } } else { useLocation = false }
                    })) { SettingLabel("Standort verwenden", "location") }
                } header: {
                    Text("Wetter")
                } footer: {
                    Text("Frag „Wie wird das Wetter morgen?“. Ohne Ort in der Frage nimmt Mythos diesen Ort oder, wenn erlaubt, deinen ungefähren Standort (auf ~1 km gerundet).")
                }
                .onChange(of: place) { _, value in WeatherPrefs.place = value }

                Section {
                    NavigationLink { AppearanceView() } label: {
                        LabeledContent {
                            Text(AccentChoice(rawValue: accentRaw)?.name ?? "Graphit")
                        } label: { SettingLabel("Aussehen", "paintbrush") }
                    }
                    NavigationLink { WidgetsListView() } label: { SettingLabel("Meine Widgets", "rectangle.3.group") }
                    Toggle(isOn: $haptics) { SettingLabel("Vibrieren beim Antworten", "iphone.radiowaves.left.and.right") }
                    Toggle(isOn: $notifyLong) { SettingLabel("Mitteilung bei langen Antworten", "bell.badge") }
                        .onChange(of: notifyLong) { _, on in if on { Task { await Notifier.askOnce() } } }
                } header: {
                    Text("Darstellung")
                } footer: {
                    Text("Dauert eine Antwort länger als 30 Sekunden, meldet sich Mythos, sobald sie fertig ist – auch wenn du kurz in eine andere App wechselst.")
                }

                Section("Mythos Code") {
                    LabeledContent {
                        Text(remote.paired ? (remote.online ? "Online" : "Verbunden") : "Nicht verbunden")
                    } label: { SettingLabel("PC", "desktopcomputer") }
                }

                Section("Konto") {
                    NavigationLink { InviteView() } label: { SettingLabel("Freunde einladen", "gift") }
                    Button { web = WebPage(title: "Konto", path: "/settings/konto") } label: { SettingLabel("Konto auf der Website", "person.crop.circle") }
                    Link(destination: Config.page("/")) { SettingLabel("Website öffnen", "safari") }
                    Button { web = WebPage(title: "Datenschutz", path: "/datenschutz") } label: { SettingLabel("Datenschutz", "hand.raised") }
                    Button { web = WebPage(title: "Impressum", path: "/impressum") } label: { SettingLabel("Impressum", "doc.text") }
                }

                Section {
                    Button("Abmelden", role: .destructive) { confirmLogout = true }
                    Button("Konto löschen …", role: .destructive) { showDelete = true }
                } footer: {
                    Text("Mythos AI \(version)")
                        .frame(maxWidth: .infinity)
                        .padding(.top, 10)
                }
            }
            .matteList()
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("Einstellungen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { saveName(); dismiss() } } }
            .sheet(item: $web) { page in WebSheet(page: page) }
            .confirmationDialog("Abmelden?", isPresented: $confirmLogout, titleVisibility: .visible) {
                Button("Abmelden", role: .destructive) {
                    dismiss()
                    Task {
                        chat.newChat()
                        await backend.signOut()
                    }
                }
            }
            .alert("Konto endgültig löschen?", isPresented: $showDelete) {
                TextField("KONTO LÖSCHEN", text: $deleteText)
                Button("Abbrechen", role: .cancel) { deleteText = "" }
                Button("Löschen", role: .destructive) { deleteAccount() }
            } message: {
                Text("Alle Chats, Erinnerungen und Einstellungen werden gelöscht. Tippe zur Bestätigung KONTO LÖSCHEN ein.")
            }
            .alert("Hinweis", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) {
                Button("OK", role: .cancel) {}
            } message: { Text(message ?? "") }
            .overlay { if deleting { ProgressView().controlSize(.large) } }
        }
        .task { await loadProfile() }
        .task { await updater.check(force: true) }
    }

    private var initials: String {
        let source = profileName.isEmpty ? (backend.session?.email ?? "M") : profileName
        return String(source.prefix(1)).uppercased()
    }

    private func loadProfile() async {
        place = WeatherPrefs.place
        if Demo.on { profileName = "Luan" }
        if let uid = backend.session?.userId,
           let data = try? await Backend.shared.rest("profiles?select=display_name&user_id=eq.\(uid)&limit=1"),
           let rows = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] {
            profileName = (rows.first?["display_name"] as? String) ?? ""
        }
        if let json = try? await Backend.shared.call("cli-auth", ["action": "usage_me"]), let t = json["tokens"] as? [String: Any] {
            usage = Usage(t)
        }
    }

    private func saveName() {
        let name = profileName.trimmingCharacters(in: .whitespaces)
        guard let uid = backend.session?.userId else { return }
        Task { _ = try? await Backend.shared.rest("profiles?user_id=eq.\(uid)", method: "PATCH", json: ["display_name": String(name.prefix(60))]) }
    }

    private func deleteAccount() {
        guard deleteText.trimmingCharacters(in: .whitespaces).uppercased() == "KONTO LÖSCHEN" else {
            message = "Bitte genau KONTO LÖSCHEN eingeben."
            return
        }
        deleting = true
        Task {
            defer { deleting = false }
            do {
                _ = try await Backend.shared.call("delete-account", ["confirm": "KONTO LÖSCHEN"])
                dismiss()
                await backend.signOut()
            } catch {
                message = error.localizedDescription
            }
        }
    }
}

struct Usage {
    let tier: String
    let hour: Double, week: Double, month: Double
    let limitHour: Double?, limitWeek: Double?, limitMonth: Double?

    init(_ json: [String: Any]) {
        tier = (json["tier"] as? String) ?? "free"
        let u = (json["usage"] as? [String: Any]) ?? [:]
        let l = (json["limits"] as? [String: Any]) ?? [:]
        hour = (u["hour"] as? Double) ?? 0
        week = (u["week"] as? Double) ?? 0
        month = (u["month"] as? Double) ?? 0
        limitHour = l["hour"] as? Double
        limitWeek = l["week"] as? Double
        limitMonth = l["month"] as? Double
    }

    var tierName: String {
        ["free": "Free", "plus": "Plus", "pro": "Pro", "max": "Max", "admin": "Admin"][tier] ?? tier.capitalized
    }
}

private struct UsageRow: View {
    let label: String
    let used: Double
    let limit: Double?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(label)
                Spacer()
                Text(limit.map { "\(Self.short(used)) / \(Self.short($0))" } ?? Self.short(used))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
            }
            .font(.subheadline)
            if let limit, limit > 0 {
                ProgressView(value: min(1, used / limit))
                    .tint(used / limit > 0.9 ? .orange : Theme.accent)
            }
        }
        .padding(.vertical, 2)
    }

    static func short(_ n: Double) -> String {
        n >= 1_000_000 ? String(format: "%.1f Mio.", n / 1_000_000) : n >= 1000 ? String(format: "%.0fk", n / 1000) : String(Int(n))
    }
}

// MARK: Connectoren

struct ConnectorsView: View {
    @EnvironmentObject private var connectors: ConnectorStore
    @State private var adding = false
    @State private var query = ""
    @State private var tokenFor: CatalogEntry?
    @State private var manualInfo: CatalogEntry?

    var body: some View {
        List {
            Section {
                ForEach(connectors.items) { c in
                    ConnectorRow(connector: c)
                }
                .onDelete { idx in
                    let urls = idx.map { connectors.items[$0].url }
                    Task { for u in urls { await connectors.remove(u) } }
                }
                Button { adding = true } label: { Label("Eigenen Connector hinzufügen", systemImage: "plus.circle.fill") }
            } header: {
                Text(connectors.items.isEmpty ? "Deine Connectoren" : "Verbunden · \(connectors.items.count)")
            } footer: {
                Text(connectors.localOnly
                     ? "Dein Konto kann Connectoren gerade noch nicht speichern. Bis dahin merkt sich dieses iPhone sie und übernimmt sie später automatisch ins Konto."
                     : "Connectoren hängen an deinem Konto: Was du hier, auf der Website oder in Mythos Code verbindest, ist überall verbunden. Mythos nutzt ihre Werkzeuge im Chat selbst, wenn sie helfen.")
            }
            ConnectorDirectoryView(query: query, tokenFor: $tokenFor, manualInfo: $manualInfo)
        }
        .matteList()
        .searchable(text: $query, prompt: "Connector suchen")
        .sheet(item: $tokenFor) { e in TokenSheet(entry: e).environmentObject(connectors) }
        .alert(manualInfo?.name ?? "", isPresented: Binding(get: { manualInfo != nil }, set: { if !$0 { manualInfo = nil } })) {
            Button("Website öffnen") { UIApplication.shared.open(Config.page("/chat")) }
            Button("OK", role: .cancel) {}
        } message: {
            Text(manualInfo?.app == "google" ? "Google ist für Mythos noch nicht freigeschaltet." : "Dieser Anbieter erlaubt keine automatische Anmeldung. Richte ihn einmal auf der Website mit eigenem OAuth-Zugang ein – danach ist er auch hier verbunden.")
        }
        .navigationTitle("Connectoren")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable {
            await connectors.load()
            await connectors.checkAll(force: true)
        }
        .sheet(isPresented: $adding) { AddConnectorView().environmentObject(connectors) }
        .alert("Connector", isPresented: Binding(get: { connectors.notice != nil }, set: { if !$0 { connectors.notice = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(connectors.notice ?? "") }
        .task { if connectors.items.isEmpty { await connectors.load() } }
    }
}

private struct ConnectorRow: View {
    @EnvironmentObject private var connectors: ConnectorStore
    let connector: Connector

    private var statusColor: Color {
        switch connector.status {
        case .ready: return .green
        case .needsLogin: return .orange
        case .offline: return .red
        default: return .secondary
        }
    }

    var body: some View {
        HStack(spacing: 12) {
            ConnectorLogo(connector: connector, size: 36)
            VStack(alignment: .leading, spacing: 3) {
                Text(connector.name).lineLimit(1)
                if connector.status == .needsLogin {
                    Button { Task { await connectors.login(connector.url) } } label: {
                        HStack(spacing: 5) {
                            Circle().fill(statusColor).frame(width: 7, height: 7)
                            Text("Jetzt anmelden").fontWeight(.semibold)
                            Image(systemName: "chevron.right").font(.caption2.bold())
                        }
                        .font(.caption)
                        .foregroundStyle(Color.orange)
                    }
                    .buttonStyle(.borderless)
                } else {
                    HStack(spacing: 5) {
                        Circle().fill(statusColor).frame(width: 7, height: 7)
                        Text(connector.statusText).lineLimit(1)
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 4)
            Toggle("", isOn: Binding(get: { connector.enabled }, set: { on in Task { await connectors.setEnabled(connector.url, on) } }))
                .labelsHidden()
        }
        .contextMenu {
            Button { Task { await connectors.check(connector.url) } } label: { Label("Neu prüfen", systemImage: "arrow.clockwise") }
            Button { Task { await connectors.login(connector.url) } } label: { Label("Neu anmelden", systemImage: "person.badge.key") }
            Button(role: .destructive) { Task { await connectors.remove(connector.url) } } label: { Label("Entfernen", systemImage: "trash") }
        }
    }
}

private struct AddConnectorView: View {
    @EnvironmentObject private var connectors: ConnectorStore
    @Environment(\.dismiss) private var dismiss
    @State private var url = ""
    @State private var name = ""
    @State private var key = ""
    @State private var saving = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("https://…/mcp", text: $url)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    TextField("Name (optional)", text: $name)
                } footer: {
                    Text("Die Adresse des MCP-Servers. Wenn er eine Anmeldung braucht, öffnet sich danach das Anmeldefenster.")
                }
                Section {
                    SecureField("API-Schlüssel (optional)", text: $key)
                } footer: {
                    Text("Nur nötig, wenn der Anbieter einen Schlüssel statt einer Anmeldung verlangt.")
                }
            }
            .matteList()
            .navigationTitle("Connector hinzufügen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if saving { ProgressView() } else {
                        Button("Hinzufügen") {
                            saving = true
                            Task {
                                let ok = await connectors.add(url: url, name: name, apiKey: key)
                                saving = false
                                if ok { dismiss() }
                            }
                        }
                        .disabled(url.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

// MARK: Erinnerungen

struct MemoriesView: View {
    struct Memory: Identifiable { let id: String; var content: String; let category: String }

    @State private var items: [Memory] = []
    @State private var loading = true
    @State private var draft = ""
    @FocusState private var focused: Bool

    var body: some View {
        List {
            Section {
                HStack {
                    TextField("Neue Erinnerung, z. B. „Ich wohne in Chemnitz“", text: $draft, axis: .vertical)
                        .focused($focused)
                    Button { Task { await add() } } label: { Image(systemName: "plus.circle.fill").font(.title2) }
                        .disabled(draft.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            } footer: {
                Text("Mythos merkt sich wichtige Dinge aus euren Chats von selbst. Hier siehst und bearbeitest du alles.")
            }
            Section {
                ForEach(items) { m in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(m.content)
                        Text(Self.categoryName(m.category)).font(.caption).foregroundStyle(.secondary)
                    }
                }
                .onDelete { idx in
                    let ids = idx.map { items[$0].id }
                    items.remove(atOffsets: idx)
                    Task { for id in ids { _ = try? await Backend.shared.rest("user_memories?id=eq.\(id)", method: "DELETE") } }
                }
            } footer: {
                if !loading && items.isEmpty { Text("Noch keine Erinnerungen.") }
            }
        }
        .matteList()
        .overlay { if loading { ProgressView() } }
        .navigationTitle("Erinnerungen")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { EditButton() }
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        defer { loading = false }
        guard let data = try? await Backend.shared.rest("user_memories?select=id,content,category&order=created_at.desc&limit=200"),
              let rows = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else { return }
        items = rows.compactMap { r in
            guard let id = r["id"] as? String, let c = r["content"] as? String else { return nil }
            return Memory(id: id, content: c, category: (r["category"] as? String) ?? "other")
        }
    }

    private func add() async {
        let text = String(draft.trimmingCharacters(in: .whitespacesAndNewlines).prefix(280))
        guard !text.isEmpty, let uid = await Backend.shared.session?.userId else { return }
        draft = ""
        focused = false
        _ = try? await Backend.shared.rest("user_memories", method: "POST",
                                           json: ["user_id": uid, "content": text, "category": "personal", "source": "manual"])
        Haptics.success()
        await load()
    }

    static func categoryName(_ c: String) -> String {
        ["personal": "Persönlich", "preference": "Vorliebe", "work": "Arbeit", "project": "Projekt", "skill": "Können", "goal": "Ziel"][c] ?? c.capitalized
    }
}

// MARK: Anpassen

struct InstructionsView: View {
    @State private var text = Instructions.text
    @State private var saved = false

    private let examples = [
        "Antworte kurz und auf den Punkt.",
        "Sprich mich mit Du an und sei locker.",
        "Erkläre Technik so, dass ein Anfänger es versteht.",
        "Nutze Beispiele aus Minecraft, wenn es passt.",
    ]

    var body: some View {
        Form {
            Section {
                TextEditor(text: $text)
                    .frame(minHeight: 180)
            } header: {
                Text("Was soll Mythos beachten?")
            } footer: {
                Text("Gilt für alle neuen Antworten – auch auf der Website, in Mythos Code und im Terminal.")
            }
            Section("Ideen") {
                ForEach(examples, id: \.self) { e in
                    Button {
                        text = text.isEmpty ? e : text + "\n" + e
                    } label: { Label(e, systemImage: "plus") }
                }
            }
        }
        .matteList()
        .navigationTitle("Anpassen")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button(saved ? "Gesichert" : "Sichern") {
                    Instructions.text = text
                    saved = true
                    Haptics.success()
                }
                .disabled(text == Instructions.text && !saved)
            }
        }
        .onChange(of: text) { _, _ in saved = false }
        .onDisappear {
            Instructions.text = text
            Task { await SettingsSync.run() }
        }
    }
}

/// Zeile wie in den iOS-Einstellungen: ein Icon-Set, Icon in einer ruhigen Kachel in der Akzentfarbe.
struct SettingLabel: View {
    let title: String
    let icon: String
    init(_ title: String, _ icon: String) { self.title = title; self.icon = icon }

    var body: some View {
        Label {
            Text(title)
        } icon: {
            Image(systemName: icon)
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(Theme.accent)
                .frame(width: 29, height: 29)
                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Theme.accent.opacity(0.14)))
        }
    }
}
