// Einstellungen als Blatt (wie bei Claude/ChatGPT): Profil, Nutzung, KI, Connectoren, Erinnerungen, Wetter,
// Darstellung, PC, Konto. Dazu die eigenen Bildschirme für Connectoren, Erinnerungen und Anweisungen.
import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var backend: Backend
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var remote: RemoteStore
    @EnvironmentObject private var connectors: ConnectorStore
    @Environment(\.dismiss) private var dismiss
    @AppStorage("mythos.appearance") private var appearance = "system"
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

                if let usage {
                    Section {
                        UsageRow(label: "Letzte Stunde", used: usage.hour, limit: usage.limitHour)
                        UsageRow(label: "Letzte 7 Tage", used: usage.week, limit: usage.limitWeek)
                        UsageRow(label: "Letzte 30 Tage", used: usage.month, limit: usage.limitMonth)
                        Button { web = WebPage(title: "Tarif", path: "/settings/tarif") } label: {
                            Label(usage.tier == "free" ? "Auf Pro upgraden" : "Tarif verwalten", systemImage: "sparkles")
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
                            Text(option.name + (option.pro ? " (Pro)" : "")).tag(option.id)
                        }
                    } label: { Label("Modell", systemImage: "cpu") }
                    NavigationLink { InstructionsView() } label: { Label("Anpassen", systemImage: "slider.horizontal.3") }
                    NavigationLink { MemoriesView() } label: { Label("Erinnerungen", systemImage: "brain.head.profile") }
                    NavigationLink { ConnectorsView() } label: {
                        LabeledContent {
                            Text("\(connectors.items.filter(\.enabled).count) aktiv")
                        } label: { Label("Connectoren", systemImage: "square.stack.3d.up") }
                    }
                }

                Section {
                    TextField("Ort, z. B. Chemnitz", text: $place)
                        .textContentType(.addressCity)
                        .submitLabel(.done)
                    Toggle(isOn: Binding(get: { useLocation }, set: { on in
                        if on { Task { useLocation = await LocationOnce.shared.requestPermission() } } else { useLocation = false }
                    })) { Label("Standort verwenden", systemImage: "location") }
                } header: {
                    Text("Wetter")
                } footer: {
                    Text("Frag „Wie wird das Wetter morgen?“. Ohne Ort in der Frage nimmt Mythos diesen Ort oder, wenn erlaubt, deinen ungefähren Standort (auf ~1 km gerundet).")
                }
                .onChange(of: place) { _, value in WeatherPrefs.place = value }

                Section("Darstellung") {
                    Picker("Design", selection: $appearance) {
                        Text("System").tag("system")
                        Text("Hell").tag("light")
                        Text("Dunkel").tag("dark")
                    }
                    .pickerStyle(.segmented)
                }

                Section("Mythos Code") {
                    LabeledContent {
                        Text(remote.paired ? (remote.online ? "Online" : "Gekoppelt") : "Nicht gekoppelt")
                    } label: { Label("PC", systemImage: "desktopcomputer") }
                }

                Section("Konto") {
                    Button { web = WebPage(title: "Konto", path: "/settings/konto") } label: { Label("Konto auf der Website", systemImage: "person.crop.circle") }
                    Link(destination: Config.page("/")) { Label("Website öffnen", systemImage: "safari") }
                    Button { web = WebPage(title: "Datenschutz", path: "/datenschutz") } label: { Label("Datenschutz", systemImage: "hand.raised") }
                    Button { web = WebPage(title: "Impressum", path: "/impressum") } label: { Label("Impressum", systemImage: "doc.text") }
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
                Button { adding = true } label: { Label("Connector hinzufügen", systemImage: "plus.circle.fill") }
            } footer: {
                Text("Connectoren hängen an deinem Konto: Was du hier, auf der Website oder in Mythos Code verbindest, ist überall verbunden. Mythos nutzt ihre Werkzeuge im Chat selbst, wenn sie helfen.")
            }
            Section("Beliebt") {
                ForEach(PopularConnector.all.filter { p in !connectors.items.contains { $0.url == p.url } }) { p in
                    Button {
                        Task { _ = await connectors.add(url: p.url, name: p.name, apiKey: "") }
                    } label: {
                        HStack(spacing: 12) {
                            ConnectorLogo(connector: Connector(url: p.url, name: p.name, enabled: true, config: [:]), size: 34)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(p.name).foregroundStyle(.primary)
                                Text(p.note).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "plus.circle.fill").font(.title3).foregroundStyle(Theme.accent)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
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

struct PopularConnector: Identifiable {
    let name: String, url: String, note: String
    var id: String { url }

    static let all = [
        PopularConnector(name: "Context7", url: "https://mcp.context7.com/mcp", note: "Aktuelle Doku zu Bibliotheken · ohne Konto"),
        PopularConnector(name: "DeepWiki", url: "https://mcp.deepwiki.com/mcp", note: "Fragen zu GitHub-Projekten · ohne Konto"),
        PopularConnector(name: "Exa Websuche", url: "https://mcp.exa.ai/mcp", note: "Websuche · ohne Konto"),
        PopularConnector(name: "Notion", url: "https://mcp.notion.com/mcp", note: "Seiten und Datenbanken"),
        PopularConnector(name: "Linear", url: "https://mcp.linear.app/mcp", note: "Issues und Projekte"),
        PopularConnector(name: "Canva", url: "https://mcp.canva.com/mcp", note: "Designs erstellen und bearbeiten"),
        PopularConnector(name: "GitHub", url: "https://api.githubcopilot.com/mcp/", note: "Repos, Issues, Pull Requests"),
        PopularConnector(name: "Atlassian", url: "https://mcp.atlassian.com/v1/mcp", note: "Jira und Confluence"),
    ]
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
                Text("Gilt für alle neuen Antworten in dieser App.")
            }
            Section("Ideen") {
                ForEach(examples, id: \.self) { e in
                    Button {
                        text = text.isEmpty ? e : text + "\n" + e
                    } label: { Label(e, systemImage: "plus") }
                }
            }
        }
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
        .onDisappear { Instructions.text = text }
    }
}
