// Eigene Skills: Anleitungen, denen Mythos folgt. Selbst schreiben oder aus einem GitHub-Repo laden (SKILL.md),
// mit „/name“ aufrufen oder von Mythos selbst benutzen lassen. Über das Konto auf allen Geräten (SettingsSync, „skills“).
import SwiftUI

struct UserSkill: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var description: String
    var text: String
    var source: String?
    /// nur false wird gespeichert (wie im Web), nil = an.
    var on: Bool?

    var isOn: Bool { on != false }

    init(id: String, name: String, description: String, text: String, source: String? = nil, on: Bool? = nil) {
        self.id = id; self.name = name; self.description = description; self.text = text; self.source = source; self.on = on
    }

    init?(js d: [String: Any]) {
        guard let id = d["id"] as? String, let name = d["name"] as? String, let text = d["text"] as? String, !text.isEmpty else { return nil }
        self.init(id: id, name: name, description: (d["description"] as? String) ?? name, text: text, source: d["source"] as? String,
                  on: (d["on"] as? NSNumber)?.boolValue == false ? false : nil)
    }

    var js: [String: Any] {
        var d: [String: Any] = ["id": id, "name": name, "description": description, "text": text]
        if on == false { d["on"] = false }
        return d
    }
}

@MainActor
final class SkillStore: ObservableObject {
    static let shared = SkillStore()
    /// So viel Text passt in den Konto-Abgleich (Server-Grenze 60.000 Zeichen).
    static let limit = 56_000
    static let textLimit = 24_000
    private static let key = "mythos.skills"

    @Published private(set) var items: [UserSkill] = SkillStore.decode(UserDefaults.standard.string(forKey: SkillStore.key) ?? "") ?? [] {
        didSet { UserDefaults.standard.set(packed, forKey: Self.key) }
    }

    var active: [UserSkill] { items.filter(\.isOn) }
    var packed: String { Self.encode(items) }

    /// Hinzufügen oder ersetzen. Gibt eine Meldung zurück, wenn der Platz nicht reicht.
    func save(_ add: [UserSkill], replacing old: String? = nil) -> String? {
        var list = items
        for s in add {
            if let i = list.firstIndex(where: { $0.id == s.id || $0.id == old }) { list[i] = s } else { list.append(s) }
        }
        if let old, !add.contains(where: { $0.id == old }) { list.removeAll { $0.id == old } }
        guard Self.encode(list).count <= Self.limit else {
            return "So viel Text passt nicht in dein Konto. Entferne einen anderen Skill oder kürze diesen."
        }
        items = list
        Task { await SettingsSync.run() }
        return nil
    }

    func remove(_ id: String) {
        items.removeAll { $0.id == id }
        Task { await SettingsSync.run() }
    }

    func setOn(_ id: String, _ value: Bool) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        items[i].on = value ? nil : false
        Task { await SettingsSync.run() }
    }

    func replace(_ list: [UserSkill]) { if list != items { items = list } }

    /// „/referate Photosynthese“ → Skill und Aufgabe.
    func command(_ message: String) -> (skill: UserSkill, task: String)? {
        guard message.hasPrefix("/") else { return nil }
        let parts = message.dropFirst().split(maxSplits: 1, whereSeparator: \.isWhitespace)
        guard let name = parts.first?.lowercased(), let skill = active.first(where: { $0.id == name }) else { return nil }
        return (skill, parts.count > 1 ? String(parts[1]).trimmingCharacters(in: .whitespacesAndNewlines) : "")
    }

    static func decode(_ text: String) -> [UserSkill]? {
        text.data(using: .utf8).flatMap { try? JSONDecoder().decode([UserSkill].self, from: $0) }
    }

    static func encode(_ list: [UserSkill]) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return (try? encoder.encode(list)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
    }

    /// Erster Abgleich eines Geräts: beide Seiten behalten, das Konto gewinnt bei gleichem Namen.
    static func merge(account: [UserSkill], device: [UserSkill]) -> [UserSkill] {
        account + device.filter { d in !account.contains { $0.id == d.id } }
    }
}

/// Skills aus einem öffentlichen GitHub-Repo, einem Ordner darin oder einer einzelnen SKILL.md.
enum SkillLoader {
    static func load(_ input: String) async -> (skills: [UserSkill], error: String?) {
        guard let ref = Kit.githubRef(input), let owner = ref["owner"] as? String, let repo = ref["repo"] as? String else {
            return ([], "Das ist kein GitHub-Link. Beispiel: github.com/name/repo")
        }
        let branch = (ref["ref"] as? String) ?? "HEAD", under = (ref["path"] as? String) ?? ""
        var paths = under.lowercased().hasSuffix(".md") ? [under] : []
        if paths.isEmpty {
            guard let url = URL(string: "https://api.github.com/repos/\(owner)/\(repo)/git/trees/\(GitHub.path(branch))?recursive=1"),
                  let (data, response) = try? await URLSession.shared.data(from: url) else { return ([], "Keine Verbindung zu GitHub.") }
            switch (response as? HTTPURLResponse)?.statusCode ?? 0 {
            case 200: break
            case 404: return ([], "Dieses Repo gibt es nicht oder es ist privat.")
            case 403, 429: return ([], "GitHub lässt gerade keine weiteren Abfragen zu. Versuch es in einer Stunde noch einmal oder nimm den Link direkt zur SKILL.md.")
            default: return ([], "GitHub antwortet gerade nicht.")
            }
            let tree = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["tree"] as? [[String: Any]] ?? []
            paths = Kit.skillPaths(tree.compactMap { $0["path"] as? String }, under: under)
            if paths.isEmpty { return ([], "In diesem Repo gibt es keine SKILL.md.") }
        }
        var found: [Int: UserSkill] = [:]
        await withTaskGroup(of: (Int, String?).self) { group in
            for (i, p) in paths.enumerated() {
                group.addTask {
                    guard let url = URL(string: "https://raw.githubusercontent.com/\(owner)/\(repo)/\(GitHub.path(branch))/\(GitHub.path(p))"),
                          let (data, response) = try? await URLSession.shared.data(from: url),
                          (response as? HTTPURLResponse)?.statusCode == 200 else { return (i, nil) }
                    return (i, String(decoding: data, as: UTF8.self))
                }
            }
            for await (i, text) in group {
                guard let text else { continue }
                let folder = paths[i].split(separator: "/").dropLast().map(String.init)
                guard var skill = Kit.parseSkill(text, fallback: folder.last ?? repo) else { continue }
                skill.source = String((["github.com", owner, repo] + folder).joined(separator: "/").prefix(200))
                found[i] = skill
            }
        }
        let skills = found.sorted { $0.key < $1.key }.map(\.value)
        return (skills, skills.isEmpty ? "Die Skills konnten nicht gelesen werden." : nil)
    }
}

// MARK: - Ansichten

struct SkillsView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = SkillStore.shared
    @State private var editing: UserSkill?
    @State private var loading = false
    var closable = false

    var body: some View {
        MatteList {
            Section {
                Button { editing = UserSkill(id: "", name: "", description: "", text: "") } label: { SettingLabel("Neuer Skill", "square.and.pencil") }
                Button { loading = true } label: { SettingLabel("Aus GitHub laden", "arrow.down.circle") }
            } footer: {
                Text("Ein Skill bringt Mythos bei, wie du etwas haben willst. Passt er zur Frage, benutzt Mythos ihn von selbst, oder du rufst ihn mit „/“ auf. Gilt auf allen Geräten.")
            }
            .foregroundStyle(.primary)
            if !store.items.isEmpty {
                Section("Deine Skills") {
                    ForEach(store.items) { s in
                        HStack(spacing: 12) {
                            Button { editing = s } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(s.name).foregroundStyle(.primary)
                                    Text("/" + s.id).font(.caption.monospaced()).foregroundStyle(Theme.accent)
                                    Text(s.source ?? s.description).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            Toggle(s.name, isOn: Binding(get: { s.isOn }, set: { store.setOn(s.id, $0) })).labelsHidden()
                        }
                        .swipeActions {
                            Button(role: .destructive) { store.remove(s.id) } label: { Label("Löschen", systemImage: "trash") }
                        }
                    }
                }
            }
        }
        .matteList()
        .navigationTitle("Skills")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { if closable { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } } }
        .sheet(item: $editing) { s in NavigationStack { SkillEditView(skill: s) } }
        .sheet(isPresented: $loading) { NavigationStack { SkillImportView() } }
    }
}

struct SkillEditView: View {
    let skill: UserSkill
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var when = ""
    @State private var text = ""
    @State private var error: String?

    private var ready: Bool { [name, when, text].allSatisfy { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } }

    var body: some View {
        MatteForm {
            Section("Name") { TextField("z. B. Referate", text: $name) }
            Section("Wann soll Mythos ihn benutzen?") {
                TextField("Wenn ich ein Referat für die Schule brauche", text: $when, axis: .vertical).lineLimit(1...4)
            }
            Section {
                TextEditor(text: $text).frame(minHeight: 220)
            } header: { Text("Anleitung") } footer: { Text("Schritt für Schritt, was Mythos tun soll.") }
            if let error { Section { Text(error).foregroundStyle(.red) } }
        }
        .matteList()
        .navigationTitle(skill.id.isEmpty ? "Neuer Skill" : "Skill bearbeiten")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Sichern") { save() }.disabled(!ready) }
        }
        .onAppear { name = skill.name; when = skill.description; text = skill.text }
    }

    private func save() {
        let title = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(60))
        let slug = Kit.slug(title), id = slug.isEmpty ? "skill" : slug
        if SlashCommand.all.contains(where: { $0.cmd == "/" + id }) { error = "„/\(id)“ gibt es schon als Befehl. Nimm einen anderen Namen."; return }
        if id != skill.id, SkillStore.shared.items.contains(where: { $0.id == id }) { error = "Einen Skill mit diesem Namen hast du schon."; return }
        let done = UserSkill(id: id, name: title, description: String(when.trimmingCharacters(in: .whitespacesAndNewlines).prefix(400)),
                             text: String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(SkillStore.textLimit)), source: skill.source, on: skill.on)
        error = SkillStore.shared.save([done], replacing: skill.id.isEmpty ? nil : skill.id)
        if error == nil { Haptics.success(); dismiss() }
    }
}

struct SkillImportView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var link = ""
    @State private var busy = false
    @State private var found: [UserSkill] = []
    @State private var chosen = Set<String>()
    @State private var error: String?

    var body: some View {
        MatteForm {
            Section {
                TextField("github.com/name/repo", text: $link)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                    .submitLabel(.search)
                    .onSubmit(search)
                Button(action: search) {
                    HStack { Text("Suchen"); if busy { Spacer(); ProgressView() } }
                }
                .disabled(busy || link.trimmingCharacters(in: .whitespaces).isEmpty)
            } footer: {
                Text("Ein öffentliches Repo, ein Ordner darin oder eine SKILL.md. Ein Skill ist eine Anleitung, der Mythos folgt: Lade nur, was du kennst, und lies vorher hinein.")
            }
            if let error { Section { Text(error).foregroundStyle(.red) } }
            ForEach(found) { s in
                Section {
                    Button {
                        if chosen.contains(s.id) { chosen.remove(s.id) } else { chosen.insert(s.id) }
                        Haptics.select()
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: chosen.contains(s.id) ? "checkmark.circle.fill" : "circle")
                                .foregroundStyle(chosen.contains(s.id) ? Theme.accent : .secondary)
                                .font(.title3)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.name).foregroundStyle(.primary)
                                Text(s.description).font(.caption).foregroundStyle(.secondary).lineLimit(3)
                            }
                        }
                    }
                    DisclosureGroup("Anleitung ansehen") {
                        Text(s.text).font(.caption.monospaced()).textSelection(.enabled)
                    }
                    .font(.footnote)
                }
            }
        }
        .matteList()
        .navigationTitle("Aus GitHub laden")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Hinzufügen") {
                    error = SkillStore.shared.save(found.filter { chosen.contains($0.id) })
                    if error == nil { Haptics.success(); dismiss() }
                }
                .disabled(chosen.isEmpty)
            }
        }
    }

    private func search() {
        guard !busy else { return }
        busy = true
        error = nil
        Task {
            let r = await SkillLoader.load(link)
            var seen = Set<String>()
            found = r.skills.filter { seen.insert($0.id).inserted }
            chosen = found.count == 1 ? [found[0].id] : []
            error = r.error
            busy = false
        }
    }
}
