// Seitenleiste wie bei Claude und ChatGPT: Bereiche oben, angepinnte und letzte Chats, unten Einstellungen und „Chat“.
import SwiftUI

struct DrawerView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @EnvironmentObject private var remote: RemoteStore
    @EnvironmentObject private var connectors: ConnectorStore
    @ObservedObject private var projects = ProjectStore.shared
    @State private var pinnedOpen = true
    @State private var renaming: Conversation?
    @State private var newTitle = ""

    var body: some View {
        ZStack(alignment: .bottom) {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    HStack {
                        Text("Mythos")
                            .font(.system(size: 28, weight: .bold))
                        Spacer()
                        GlassIconButton(systemImage: "magnifyingglass", size: 48, label: "Chats durchsuchen") {
                            nav.sheet = .search
                        }
                    }
                    .padding(.top, 8)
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
                        item("square.stack.3d.up", "Connectoren", badge: connectors.items.isEmpty ? nil : "\(connectors.items.filter(\.enabled).count)") {
                            nav.sheet = .connectors
                        }
                        item("brain.head.profile", "Erinnerungen") { nav.sheet = .memories }
                        item("book.closed", "Skills") { nav.sheet = .skills }
                        item("slider.horizontal.3", "Anpassen") { nav.sheet = .instructions }
                    }

                    Divider().padding(.vertical, 14)

                    if !chat.pinnedChats.isEmpty {
                        Button {
                            withAnimation(.snappy) { pinnedOpen.toggle() }
                        } label: {
                            HStack {
                                Text("Angepinnt")
                                Spacer()
                                Image(systemName: "chevron.up").rotationEffect(.degrees(pinnedOpen ? 0 : 180))
                            }
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                        }
                        .buttonStyle(.plain)
                        if pinnedOpen {
                            ForEach(chat.pinnedChats) { row($0, pinned: true) }
                        }
                        Spacer().frame(height: 14)
                    }

                    Text("Zuletzt verwendet")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)

                    if chat.loadingList {
                        ProgressView().frame(maxWidth: .infinity).padding(.top, 20)
                    } else if chat.recentChats.isEmpty {
                        Text("Noch keine Chats. Schreib einfach los.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, 12)
                    }
                    ForEach(chat.recentChats.prefix(60)) { row($0, pinned: false) }
                    Spacer().frame(height: 110)
                }
                .padding(.horizontal, 14)
            }
            .scrollIndicators(.hidden)
            .refreshable { await chat.loadConversations() }
            .mask(
                LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.86), .init(color: .clear, location: 0.97)],
                               startPoint: .top, endPoint: .bottom)
            )

            HStack {
                GlassIconButton(systemImage: "gearshape", size: 54, label: "Einstellungen") { nav.sheet = .settings }
                Spacer()
                Button {
                    chat.newChat()
                    nav.show(.chat)
                    Haptics.tap()
                } label: {
                    Label("Chat", systemImage: "square.and.pencil")
                        .font(.headline)
                        .foregroundStyle(Theme.onAccent)
                        .padding(.horizontal, 22)
                        .frame(height: 54)
                        .contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
                .glass(Capsule(), tint: Theme.accent, interactive: true)
                .disabled(chat.busy)
                .accessibilityLabel("Neuer Chat")
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 8)
        }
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
            HStack(spacing: 16) {
                Image(systemName: icon)
                    .font(.system(size: 19, weight: .regular))
                    .frame(width: 28)
                Text(title).font(.body.weight(.medium))
                Spacer()
                if let badge {
                    Text(badge)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(badge == "online" ? Theme.accent : .secondary)
                }
            }
            .foregroundStyle(.primary)
            .padding(.horizontal, 12)
            .frame(height: 48)
            .background(selected ? Theme.selected : .clear, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func row(_ c: Conversation, pinned: Bool) -> some View {
        let active = c.id == chat.currentId && nav.screen == .chat
        return Button {
            nav.show(.chat)
            if c.id != chat.currentId { Task { await chat.open(c.id) } }
        } label: {
            HStack(spacing: 10) {
                Text(c.displayTitle)
                    .font(.body)
                    .lineLimit(1)
                    .foregroundStyle(.primary)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .frame(height: 46)
            .background(active ? Theme.selected : .clear, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(chat.busy)
        .contextMenu {
            Button { chat.togglePin(c.id) } label: {
                Label(pinned ? "Nicht mehr anpinnen" : "Anpinnen", systemImage: pinned ? "pin.slash" : "pin")
            }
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
}

/// Suche über alle Chats (Titel).
struct SearchChatsView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private var results: [Conversation] {
        let q = query.trimmingCharacters(in: .whitespaces)
        return q.isEmpty ? chat.conversations : chat.conversations.filter { $0.displayTitle.localizedCaseInsensitiveContains(q) }
    }

    var body: some View {
        NavigationStack {
            List(results) { c in
                Button {
                    dismiss()
                    nav.show(.chat)
                    Task { await chat.open(c.id) }
                } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(c.displayTitle).foregroundStyle(.primary).lineLimit(1)
                        if let d = c.updatedDate {
                            Text(ISODate.relative(d)).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
                .buttonStyle(.plain)
                .swipeActions {
                    Button(role: .destructive) { Task { await chat.delete(c) } } label: { Label("Löschen", systemImage: "trash") }
                }
            }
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
