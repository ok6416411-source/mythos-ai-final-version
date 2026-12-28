// Projekte wie auf der Website: Chats bündeln, alle Chats darin bekommen dieselben Anweisungen.
// Liegen im Konto (SettingsSync) und sind damit auf Website und iPhone gleich.
import SwiftUI

struct ChatProject: Codable, Identifiable, Equatable {
    var id: String
    var name: String
    var instructions: String
    var chatIds: [String]
    var createdAt: Double

    init(name: String, instructions: String) {
        id = UUID().uuidString.lowercased()
        self.name = name
        self.instructions = instructions
        chatIds = []
        createdAt = (Date().timeIntervalSince1970 * 1000).rounded()
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        instructions = (try? c.decode(String.self, forKey: .instructions)) ?? ""
        chatIds = (try? c.decode([String].self, forKey: .chatIds)) ?? []
        createdAt = (try? c.decode(Double.self, forKey: .createdAt)) ?? 0
    }
}

@MainActor
final class ProjectStore: ObservableObject {
    static let shared = ProjectStore()
    nonisolated static let key = "mythos.projects"

    @Published private(set) var items: [ChatProject]
    /// Im geöffneten Projekt angelegte Chats gehören automatisch dazu.
    @Published var activeId: String?

    private init() {
        if Demo.on {
            var a = ChatProject(name: "Schule", instructions: "Erkläre Schritt für Schritt."), b = ChatProject(name: "Pixel Quest", instructions: "")
            a.chatIds = ["demo-0", "demo-1"]; b.chatIds = ["demo-7"]
            items = [a, b]
        } else {
            items = Self.decode(UserDefaults.standard.string(forKey: Self.key) ?? "") ?? []
        }
    }

    var active: ChatProject? { items.first { $0.id == activeId } }
    func project(of chatId: String?) -> ChatProject? {
        guard let chatId else { return nil }
        return items.first { $0.chatIds.contains(chatId) }
    }

    /// Text fürs Konto, immer in derselben Form (sonst gälte jede Runde als Änderung).
    var packed: String { Self.encode(items) }

    func replace(_ list: [ChatProject]) {
        items = list
        UserDefaults.standard.set(Self.encode(list), forKey: Self.key)
        if active == nil { activeId = nil }
    }

    func save(_ project: ChatProject) {
        var list = items
        if let i = list.firstIndex(where: { $0.id == project.id }) { list[i] = project } else { list.insert(project, at: 0) }
        replace(list)
    }

    func remove(_ id: String) { replace(items.filter { $0.id != id }) }

    /// Chat einem Projekt zuordnen; nil nimmt ihn heraus.
    func assign(_ chatId: String, to projectId: String?) {
        replace(items.map { p in
            var q = p
            q.chatIds.removeAll { $0 == chatId }
            if p.id == projectId { q.chatIds.insert(chatId, at: 0) }
            return q
        })
    }

    static func decode(_ text: String) -> [ChatProject]? {
        guard let data = text.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode([ChatProject].self, from: data)
    }

    static func encode(_ list: [ChatProject]) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return (try? encoder.encode(list)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
    }

    /// Erster Abgleich: beide Seiten behalten (Konto zuerst), wie mergeProjects in accountPrefs.ts.
    static func merge(account: [ChatProject], device: [ChatProject]) -> [ChatProject] {
        var out = account.map { p -> ChatProject in
            guard let d = device.first(where: { $0.id == p.id }) else { return p }
            var q = p
            if q.instructions.isEmpty { q.instructions = d.instructions }
            q.chatIds += d.chatIds.filter { !p.chatIds.contains($0) }
            return q
        }
        out += device.filter { d in !account.contains { $0.id == d.id } }
        return out
    }
}

// MARK: Ansichten

struct ProjectsView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = ProjectStore.shared
    @State private var creating = false

    var body: some View {
        List {
            ForEach(store.items) { p in
                NavigationLink { ProjectDetailView(projectId: p.id) } label: {
                    HStack(spacing: 14) {
                        Image(systemName: "folder")
                            .font(.system(size: 17, weight: .medium))
                            .foregroundStyle(Theme.accent)
                            .frame(width: 38, height: 38)
                            .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(Theme.accent.opacity(0.14)))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.name).font(.body.weight(.medium)).lineLimit(1)
                            Text(p.chatIds.count == 1 ? "1 Chat" : "\(p.chatIds.count) Chats")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 3)
                }
                .swipeActions {
                    Button(role: .destructive) { store.remove(p.id) } label: { Label("Löschen", systemImage: "trash") }
                }
            }
        }
        .matteList()
        .overlay {
            if store.items.isEmpty {
                ContentUnavailableView {
                    Label("Noch keine Projekte", systemImage: "folder")
                } description: {
                    Text("Bündle Chats zu einem Thema. Mythos beachtet darin immer dieselben Anweisungen.")
                } actions: {
                    Button("Projekt anlegen") { creating = true }.buttonStyle(.borderedProminent).foregroundStyle(Theme.onAccent)
                }
            }
        }
        .navigationTitle("Projekte")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Fertig") { dismiss() } }
            ToolbarItem(placement: .primaryAction) {
                Button { creating = true } label: { Image(systemName: "plus") }.accessibilityLabel("Neues Projekt")
            }
        }
        .sheet(isPresented: $creating) {
            NavigationStack { ProjectEditView(project: ChatProject(name: "", instructions: ""), isNew: true) }
        }
    }
}

struct ProjectDetailView: View {
    let projectId: String
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @ObservedObject private var store = ProjectStore.shared
    @State private var editing = false

    private var project: ChatProject? { store.items.first { $0.id == projectId } }
    private var chats: [Conversation] {
        guard let project else { return [] }
        return chat.conversations.filter { project.chatIds.contains($0.id) }
    }

    var body: some View {
        List {
            Section {
                Button {
                    chat.newChat()
                    store.activeId = projectId
                    nav.sheet = nil
                    nav.show(.chat)
                } label: { SettingLabel("Neuer Chat in diesem Projekt", "square.and.pencil") }
                    .disabled(chat.busy)
            }
            Section("Anweisungen") {
                Button { editing = true } label: {
                    Text((project?.instructions).flatMap { $0.isEmpty ? nil : $0 } ?? "Hinzufügen: Ziel, Stil, Hintergrundwissen")
                        .foregroundStyle((project?.instructions ?? "").isEmpty ? .secondary : .primary)
                        .lineLimit(6)
                }
            }
            Section("Chats") {
                if chats.isEmpty { Text("Noch keine Chats.").foregroundStyle(.secondary) }
                ForEach(chats) { c in
                    Button {
                        nav.sheet = nil
                        nav.show(.chat)
                        Task { await chat.open(c.id) }
                    } label: { Text(c.displayTitle).lineLimit(1).foregroundStyle(.primary) }
                        .disabled(chat.busy)
                        .swipeActions {
                            Button("Entfernen") { store.assign(c.id, to: nil) }.tint(.orange)
                        }
                }
            }
        }
        .matteList()
        .navigationTitle(project?.name ?? "Projekt")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .primaryAction) { Button("Bearbeiten") { editing = true } } }
        .sheet(isPresented: $editing) {
            if let project { NavigationStack { ProjectEditView(project: project, isNew: false) } }
        }
    }
}

struct ProjectEditView: View {
    @State var project: ChatProject
    let isNew: Bool
    @Environment(\.dismiss) private var dismiss

    private var name: String { project.name.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        Form {
            Section("Name") { TextField("z. B. Schule", text: $project.name) }
            Section {
                TextEditor(text: $project.instructions).frame(minHeight: 160)
            } header: { Text("Anweisungen") } footer: { Text("Gelten in jedem Chat dieses Projekts.") }
        }
        .matteList()
        .navigationTitle(isNew ? "Neues Projekt" : "Projekt bearbeiten")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Sichern") {
                    project.name = String(name.prefix(80))
                    project.instructions = String(project.instructions.prefix(4000))
                    ProjectStore.shared.save(project)
                    Haptics.success()
                    dismiss()
                }
                .disabled(name.isEmpty)
            }
        }
    }
}
