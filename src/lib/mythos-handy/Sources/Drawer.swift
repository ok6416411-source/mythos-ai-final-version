// Seitenleiste wie bei Claude und ChatGPT: Bereiche oben, angepinnte und letzte Chats, unten Einstellungen und „Chat“.
import SwiftUI

/// Eine Zeile der Liste: normaler Chat, Sitzung in einem Repo oder Chat aus Mythos Code am PC.
struct ChatEntry: Identifiable {
    let id: String, title: String, date: Date
    let isCode: Bool
    var conversation: Conversation?
    var pc: RemoteTarget?
    /// Projekt am PC, steht klein unter dem Titel in der Suche.
    var place: String?

    @MainActor
    static func all(_ chat: ChatStore, _ remote: RemoteStore) -> [ChatEntry] {
        let own: [ChatEntry] = chat.conversations.map { (c: Conversation) -> ChatEntry in
            ChatEntry(id: c.id, title: c.displayTitle, date: c.updatedDate ?? .distantPast, isCode: chat.isCode(c), conversation: c)
        }
        var pc: [ChatEntry] = []
        for p in remote.projects {
            for c in p.chats {
                let target = RemoteTarget(project: p.path, chat: c.id, label: p.name + " · " + c.title)
                pc.append(ChatEntry(id: "pc:" + p.path + "|" + c.id, title: c.title, date: c.updated, isCode: true, pc: target, place: p.name))
            }
        }
        return pc.isEmpty ? own : (own + pc).sorted { $0.date > $1.date }
    }

    @MainActor
    func open(_ chat: ChatStore, _ remote: RemoteStore, _ nav: Navigator) {
        if let pc {
            remote.target = pc
            nav.show(.remote)
        } else {
            nav.show(.chat)
            if id != chat.currentId { Task { await chat.open(id) } }
        }
    }
}

/// Das Zeichen für alles, was Code ist.
struct CodeMark: View {
    var body: some View {
        Image(systemName: "chevron.left.forwardslash.chevron.right")
            .font(.system(size: 13, weight: .medium))
            .foregroundStyle(.secondary)
            .accessibilityLabel("Code")
    }
}

struct DrawerView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var hub: ChatHub
    @EnvironmentObject private var nav: Navigator
    @EnvironmentObject private var remote: RemoteStore
    @ObservedObject private var projects = ProjectStore.shared
    @AppStorage("mythos.pinnedOpen") private var pinnedOpen = true
    @AppStorage("mythos.drawerFilter") private var filter = "all"
    @State private var shown = 60
    @State private var renaming: Conversation?
    @State private var newTitle = ""

    var body: some View {
        ZStack(alignment: .bottom) {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Mythos")
                        .font(Theme.hero(30))
                        .tracking(-0.4)
                        .padding(.horizontal, 12)
                        .padding(.top, 10)
                    .padding(.bottom, 18)

                    VStack(spacing: 2) {
                        item("bubble.left.and.text.bubble.right", "Chat", selected: nav.screen == .chat) {
                            nav.show(.chat)
                        }
                        item("chevron.left.forwardslash.chevron.right", "Code", selected: nav.screen == .code || nav.screen == .remote,
                             badge: remote.unread > 0 ? "\(remote.unread)" : remote.paired ? (remote.online ? "PC online" : nil) : nil) {
                            nav.show(.code)
                        }
                        item("folder", "Projekte", badge: projects.items.isEmpty ? nil : "\(projects.items.count)") { nav.sheet = .projects }
                    }

                    Divider().padding(.vertical, 14)

                    let entries = ChatEntry.all(chat, remote)
                    let pins = chat.pinned.compactMap { id in entries.first { $0.id == id } }
                    let recent = entries.filter { e in !chat.pinned.contains(e.id) && (filter == "all" || e.isCode == (filter == "code")) }

                    if !entries.isEmpty {
                        Button {
                            withAnimation(.snappy) { pinnedOpen.toggle() }
                        } label: {
                            HStack {
                                Text("Angepinnt")
                                Spacer()
                                Image(systemName: "chevron.up").rotationEffect(.degrees(pinnedOpen ? 0 : 180)).frame(width: 24)
                            }
                            .sectionTitle()
                        }
                        .buttonStyle(.plain)
                        if pinnedOpen {
                            if pins.isEmpty {
                                Text("Halte einen Chat gedrückt, um ihn hier anzupinnen.")
                                    .font(.footnote).foregroundStyle(.secondary)
                                    .padding(.horizontal, 12).padding(.bottom, 6)
                            }
                            ForEach(pins) { row($0, pinned: true) }
                        }
                        Spacer().frame(height: 14)
                    }

                    HStack {
                        Text("Zuletzt verwendet")
                        Spacer()
                        Menu {
                            Picker("Zeigen", selection: $filter) {
                                Label("Alle", systemImage: "tray.full").tag("all")
                                Label("Nur Chats", systemImage: "bubble.left").tag("chat")
                                Label("Nur Code", systemImage: "chevron.left.forwardslash.chevron.right").tag("code")
                            }
                        } label: {
                            Image(systemName: filter == "all" ? "line.3.horizontal.decrease" : "line.3.horizontal.decrease.circle.fill")
                                .foregroundStyle(filter == "all" ? Color.secondary : Theme.accent)
                                .frame(width: 24, height: 32)
                                .contentShape(Rectangle())
                        }
                        .accessibilityLabel("Liste filtern")
                    }
                    .sectionTitle()

                    if chat.loadingList {
                        ProgressView().frame(maxWidth: .infinity).padding(.top, 20)
                    } else if recent.isEmpty {
                        Text(filter == "code" ? "Noch keine Code-Chats. Starte einen unter „Code“." : "Noch keine Chats. Schreib einfach los.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, 12)
                    }
                    ForEach(recent.prefix(shown)) { row($0, pinned: false) }
                    if recent.count > shown {
                        Button("Mehr anzeigen") { shown += 60 }
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, 12)
                            .frame(height: 44)
                    }
                    Spacer().frame(height: 110)
                }
                .padding(.horizontal, 14)
            }
            .scrollIndicators(.hidden)
            .refreshable { await chat.loadConversations(); await remote.loadProjects() }
            .mask(
                LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.86), .init(color: .clear, location: 0.97)],
                               startPoint: .top, endPoint: .bottom)
            )

            HStack(spacing: 10) {
                GlassIconButton(systemImage: "gearshape", size: 48, label: "Einstellungen") { nav.sheet = .settings }
                Button { nav.sheet = .search } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "magnifyingglass").font(.system(size: 15, weight: .medium))
                        Text("Suchen").font(.body)
                        Spacer(minLength: 0)
                    }
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 16)
                    .frame(height: 48)
                    .contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
                .glass(Capsule(), interactive: true)
                .accessibilityLabel("Chats durchsuchen")
                Button {
                    chat.newChat()
                    nav.show(.chat)
                    Haptics.tap()
                } label: {
                    Image(systemName: "square.and.pencil")
                        .font(.system(size: 19, weight: .medium))
                        .foregroundStyle(Theme.onAccent)
                        .frame(width: 48, height: 48)
                        .contentShape(Circle())
                }
                .buttonStyle(PressStyle())
                .glass(Circle(), tint: Theme.accent, interactive: true)
                .accessibilityLabel("Neuer Chat")
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 8)
        }
        .onChange(of: nav.drawerOpen) { _, open in if open { Task { await remote.loadProjects() } } }
        .task { await remote.loadProjects() }
        .background(Theme.drawer.ignoresSafeArea())
        .alert("Chat umbenennen", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Titel", text: $newTitle)
            Button("Abbrechen", role: .cancel) {}
            Button("Sichern") {
                if let c = renaming { Task { await chat.rename(c.id, to: newTitle) } }
            }
        }
    }

    private func item(_ icon: String, _ title: String, selected: Bool = false, badge: String? = nil, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 13) {
                Image(systemName: icon)
                    .font(.system(size: 17, weight: .regular))
                    .frame(width: 24)
                Text(title).font(.body)
                Spacer()
                if let badge {
                    Text(badge)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(badge == "online" ? Theme.accent : .secondary)
                }
            }
            .foregroundStyle(.primary)
            .padding(.horizontal, 12)
            .frame(height: 44)
            .background(selected ? Theme.selected : .clear, in: Capsule())
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func isActive(_ e: ChatEntry) -> Bool {
        if let pc = e.pc { return nav.screen == .remote && remote.target == pc }
        return e.id == chat.currentId && nav.screen == .chat
    }

    /// Angepinnt: Zeichen vorn. Zuletzt verwendet: Code-Zeichen hinten, normale Chats ohne Zeichen.
    private func row(_ e: ChatEntry, pinned: Bool) -> some View {
        Button { e.open(chat, remote, nav) } label: {
            HStack(spacing: 12) {
                if pinned {
                    Group { if e.isCode { CodeMark() } else { Image(systemName: "bubble.left").font(.system(size: 15)).foregroundStyle(.secondary) } }
                        .frame(width: 24)
                }
                Text(e.title)
                    .font(.body)
                    .lineLimit(1)
                    .foregroundStyle(.primary)
                Spacer(minLength: 0)
                if hub.isWorking(e.id) {
                    ProgressView().controlSize(.mini).frame(width: 24).accessibilityLabel("Mythos arbeitet hier")
                } else if e.isCode, !pinned {
                    CodeMark().frame(width: 24)
                }
            }
            .padding(.horizontal, 12)
            .frame(height: 46)
            .background(isActive(e) ? Theme.selected : .clear, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button { withAnimation(.snappy) { chat.togglePin(e.id) } } label: {
                Label(pinned ? "Nicht mehr anpinnen" : "Anpinnen", systemImage: pinned ? "pin.slash" : "pin")
            }
            if let c = e.conversation { chatActions(c) }
        }
    }

    @ViewBuilder private func chatActions(_ c: Conversation) -> some View {
            Button {
                newTitle = c.displayTitle
                renaming = c
            } label: { Label("Umbenennen", systemImage: "pencil") }
            if !projects.items.isEmpty {
                let mine = projects.project(of: c.id)?.id
                Menu {
                    ForEach(projects.items) { p in
                        Button { projects.assign(c.id, to: p.id) } label: { Label(p.name, systemImage: p.id == mine ? "checkmark" : "folder") }
                    }
                    if mine != nil {
                        Divider()
                        Button("Aus Projekt entfernen") { projects.assign(c.id, to: nil) }
                    }
                } label: { Label("Projekt", systemImage: "folder") }
            }
            Button(role: .destructive) {
                Task { await chat.delete(c) }
            } label: { Label("Löschen", systemImage: "trash") }
    }
}

private extension View {
    /// Überschrift eines Abschnitts in der Seitenleiste.
    func sectionTitle() -> some View {
        font(.subheadline.weight(.semibold)).foregroundStyle(.secondary).padding(.horizontal, 12).frame(minHeight: 36)
    }
}

/// Suche über alle Chats (Titel).
struct SearchChatsView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @EnvironmentObject private var remote: RemoteStore
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private var results: [ChatEntry] {
        let q = query.trimmingCharacters(in: .whitespaces)
        let all = ChatEntry.all(chat, remote)
        return q.isEmpty ? all : all.filter { $0.title.localizedCaseInsensitiveContains(q) || ($0.place ?? "").localizedCaseInsensitiveContains(q) }
    }

    var body: some View {
        NavigationStack {
            List(results) { e in
                Button {
                    dismiss()
                    e.open(chat, remote, nav)
                } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(e.title).foregroundStyle(.primary).lineLimit(1)
                            if e.date != .distantPast {
                                Text([e.place, ISODate.relative(e.date)].compactMap { $0 }.joined(separator: " · ")).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Spacer(minLength: 0)
                        if e.isCode { CodeMark() }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .swipeActions(edge: .leading) {
                    Button { chat.togglePin(e.id) } label: {
                        Label(chat.pinned.contains(e.id) ? "Lösen" : "Anpinnen", systemImage: chat.pinned.contains(e.id) ? "pin.slash" : "pin")
                    }
                    .tint(Theme.accent)
                }
                .swipeActions {
                    if let c = e.conversation {
                        Button(role: .destructive) { Task { await chat.delete(c) } } label: { Label("Löschen", systemImage: "trash") }
                    }
                }
            }
            .matteList()
            .listStyle(.plain)
            .overlay {
                if results.isEmpty { ContentUnavailableView.search(text: query) }
            }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Chats durchsuchen")
            .navigationTitle("Suchen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
    }
}
