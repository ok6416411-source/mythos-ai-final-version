// Chat-Bildschirm im Stil von iOS 26: schwebende Glas-Knöpfe oben, Verlauf in der Mitte, Glas-Eingabe unten.
import SwiftUI
import UIKit

struct ChatView: View {
    @EnvironmentObject private var chat: ChatStore
    /// Welche Unterhaltung der Entwurf gerade meint.
    @State private var shown: ObjectIdentifier?
    @EnvironmentObject private var nav: Navigator
    @EnvironmentObject private var backend: Backend
    @EnvironmentObject private var remote: RemoteStore
    /// Wird pro Chat gemerkt (Drafts), auch wenn die App geschlossen wird.
    @State private var draft = ""
    @State private var pending: [PendingAttachment] = []
    @State private var waitingForUpload = false
    @State private var atBottom = true
    @State private var jumpRequest = 0
    /// Folgt die Ansicht der Antwort nach unten? Aus, sobald man selbst scrollt; wieder an, wenn man unten ist.
    @State private var follow = true
    @State private var renaming = false
    @State private var newTitle = ""
    @State private var confirmDelete = false
    @State private var voiceMode = false
    /// Änderungen in der Repo-Kopie, die noch nicht auf GitHub sind.
    @State private var openChanges = 0
    @State private var showFiles = false
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            chatBody
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { toolbarContent }
        }
        .sheet(isPresented: $showFiles) {
            if let repo = chat.repo { NavigationStack { RepoFilesView(repo: repo) } }
        }
        .task(id: "\(chat.busy)\(chat.repo?.fullName ?? "")") {
            if let repo = chat.repo { openChanges = await RepoWorkspace.shared.openChanges(repo) } else { openChanges = 0 }
        }
    }

    /// Ab iOS 18 hält das System die Ansicht am Ende fest (staysAtBottom); davor springt sie bei neuem Text selbst nach unten.
    private static let systemFollows: Bool = { if #available(iOS 18.0, *) { return true } else { return false } }()

    private var chatBody: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 20) {
                    if chat.loadingChat {
                        ProgressView().frame(maxWidth: .infinity).padding(.top, 120)
                    }
                    let rows = chat.messages.filter { !$0.hidden }
                    ForEach(rows) { message in
                        MessageRowView(message: message, isLast: message.id == rows.last?.id)
                            .id(message.id)
                            .transition(.asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .opacity))
                    }
                    if !chat.suggestions.isEmpty && !chat.busy {
                        SuggestionsView(items: chat.suggestions) { send($0) }
                            .transition(.opacity.combined(with: .move(edge: .bottom)))
                    }
                    Color.clear.frame(height: 1).id("bottom")
                        .onAppear { if !Self.systemFollows { atBottom = true; follow = true } }
                        .onDisappear { if !Self.systemFollows { atBottom = false } }
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 12)
                .animation(.snappy(duration: 0.25), value: chat.messages.count)
                // Klicks in intelligenten Oberflächen (Rückfragen, Quiz, „Mehr dazu“ …) schicken eine neue Nachricht.
                .environment(\.smartSend) { text in
                    guard !chat.busy else { Haptics.warning(); return }
                    chat.send(text)
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .startAtBottom()
            .staysAtBottom(follow, atBottom: $atBottom)
            .onUserScroll({ follow = false }, ended: { if atBottom { follow = true } })
            .ownBottomEdge()
            .overlay {
                if chat.messages.isEmpty && !chat.loadingChat {
                    EmptyChatView(name: firstName, repo: chat.repo, typing: !draft.isEmpty) { starter in apply(starter) }
                        .transition(.opacity)
                }
            }
            .onChange(of: jumpRequest) { _, _ in
                follow = true
                withAnimation(.snappy) { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            // Während Mythos schreibt nur mitlaufen, wenn man nicht selbst hochgescrollt hat.
            .onChange(of: chat.messages.last?.content.count) { _, _ in
                if follow, !Self.systemFollows { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            .onChange(of: chat.messages.count) { _, _ in
                // Eigene neue Nachricht: immer nach unten. Sonst (Werkzeug, /goal-Schritt) nur, wenn man unten ist.
                if chat.messages.last?.role == .user { follow = true }
                guard follow else { return }
                withAnimation(.snappy(duration: 0.25)) { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            .onChange(of: chat.currentId) { old, new in
                // Entwurf gehört zum Chat. Wird gerade aus der ersten Nachricht ein Chat, bleibt das Getippte stehen.
                if chat.busy, shown == ObjectIdentifier(chat) { Drafts.save("", for: old); Drafts.save(draft, for: new) } else { draft = Drafts.text(for: new) }
                follow = true
                DispatchQueue.main.async { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            // Andere Unterhaltung nach vorne geholt (die alte arbeitet im Hintergrund weiter).
            .onChange(of: ObjectIdentifier(chat)) { _, now in
                shown = now
                draft = Drafts.text(for: chat.currentId)
                follow = true
                DispatchQueue.main.async { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            .onChange(of: focused) { _, isFocused in
                guard isFocused else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                    withAnimation { proxy.scrollTo("bottom", anchor: .bottom) }
                }
            }
        }
        // Einziger Besitzer der Tastatur-Ausweichung: SwiftUI schiebt die Eingabe mit.
        .bottomBar {
            Composer(text: $draft, pending: $pending, waiting: $waitingForUpload, focused: $focused, onSend: { send(draft) }, onVoice: { voiceMode = true })
                .onChange(of: pending) { _, items in
                    guard waitingForUpload else { return }
                    if items.contains(where: { $0.failed != nil }) { waitingForUpload = false; return }
                    if !items.contains(where: \.uploading), !chat.busy { waitingForUpload = false; send(draft) }
                }
                .onChange(of: chat.currentId) { _, _ in waitingForUpload = false }
                // „Nach unten“ schwebt über der weichen Kante, ohne die Leiste höher zu machen.
                .overlay(alignment: .top) {
                    if !atBottom && !follow && !chat.messages.isEmpty {
                        GlassIconButton(systemImage: "arrow.down", size: 40, label: "Nach unten") { jumpRequest += 1 }
                            .offset(y: -52)
                            .transition(.scale.combined(with: .opacity))
                    }
                }
                .animation(.snappy, value: atBottom || follow)
        }
        .background(Theme.background.ignoresSafeArea())
        .onChange(of: draft) { _, text in Drafts.save(text, for: chat.currentId) }
        .onAppear {
            shown = ObjectIdentifier(chat)
            if draft.isEmpty && !Demo.on { draft = Drafts.text(for: chat.currentId) }
            // Nur Vorschau-Modus: Anhang im Eingabefeld zeigen.
            if Demo.on && Demo.screen == "slash" { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { draft = "/" } }
            if Demo.on && Demo.screen == "attach" && pending.isEmpty {
                var a = PendingAttachment(name: "bild.jpg", mime: "image/jpeg")
                a.preview = UIImage(named: "Logo")
                a.uploaded = ChatAttachment(url: "https://example.com/bild.jpg", name: "bild.jpg", mime: "image/jpeg")
                pending = [a]
                draft = "Was ist auf dem Bild?"
            }
        }
        .alert("Hinweis", isPresented: Binding(get: { chat.error != nil }, set: { if !$0 { chat.error = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(chat.error ?? "")
        }
        .alert("Chat umbenennen", isPresented: $renaming) {
            TextField("Titel", text: $newTitle)
            Button("Abbrechen", role: .cancel) {}
            Button("Sichern") { if let id = chat.currentId { Task { await chat.rename(id, to: newTitle) } } }
        }
        .confirmationDialog("Diesen Chat löschen?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                if let id = chat.currentId, let c = chat.conversations.first(where: { $0.id == id }) { Task { await chat.delete(c) } }
            }
        }
        .fullScreenCover(isPresented: $voiceMode) {
            VoiceModeView().environmentObject(chat)
        }
    }

    private var firstName: String {
        let mail = backend.session?.email ?? ""
        let raw = mail.split(separator: "@").first.map(String.init) ?? ""
        let word = raw.split(whereSeparator: { ".-_0123456789".contains($0) }).first.map(String.init) ?? ""
        return word.count >= 2 ? word.prefix(1).uppercased() + word.dropFirst() : ""
    }

    // MARK: Leiste oben (ab iOS 26 automatisch Liquid Glass mit weicher Kante)

    @ToolbarContentBuilder
    private var toolbarContent: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button { nav.toggleDrawer() } label: { Image(systemName: "line.3.horizontal") }
                .accessibilityLabel("Seitenleiste")
        }
        ToolbarItem(placement: .principal) { titleMenu }
        ToolbarItem(placement: .topBarTrailing) { moreMenu }
    }

    private var titleMenu: some View {
            Menu {
                Section("Modell") {
                    Picker("Modell", selection: $chat.model) {
                        ForEach(modelOptions) { option in
                            Label {
                                Text(option.name + (option.pro ? " · Pro" : ""))
                                Text(option.note)
                            } icon: { ModelLogo.image(option.family) }
                            .tag(option.id)
                        }
                    }
                }
            } label: {
                VStack(spacing: 1) {
                    Text(chat.currentTitle)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    HStack(spacing: 3) {
                        if let repo = chat.repo {
                            Image(systemName: "arrow.triangle.branch").font(.system(size: 9, weight: .semibold))
                            Text(repo.name).lineLimit(1)
                            Text("·")
                        }
                        ModelLogo(family: chat.modelFamily, size: 13)
                        Text(chat.modelName)
                        Image(systemName: "chevron.down").font(.system(size: 8, weight: .bold))
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }
                .foregroundStyle(.primary)
                .padding(.horizontal, 18)
                .frame(height: 44)
                .frame(maxWidth: 230)
                .contentShape(Capsule())
            }
            .tint(.primary)
            .glass(Capsule(), interactive: true)
            .accessibilityLabel("Modell: \(chat.modelName)")
    }

    private var moreMenu: some View {
            Menu {
                Button {
                    chat.newChat()
                    focused = true
                } label: { Label("Neuer Chat", systemImage: "square.and.pencil") }
                if let repo = chat.repo {
                    Button { showFiles = true } label: { Label("Dateien im Repo", systemImage: "folder") }
                    if openChanges > 0 {
                        Button { chat.send("Lade die Änderungen jetzt hoch.") } label: {
                            Label(openChanges == 1 ? "1 Änderung hochladen" : "\(openChanges) Änderungen hochladen", systemImage: "arrow.up.circle")
                        }
                        .disabled(chat.busy)
                    }
                    if let url = URL(string: "https://github.com/\(repo.fullName)/tree/\(repo.readBranch)") {
                        Link(destination: url) { Label("Auf GitHub öffnen", systemImage: "arrow.up.right.square") }
                    }
                    Divider()
                }
                if let id = chat.currentId {
                    Button { chat.togglePin(id) } label: {
                        Label(chat.pinned.contains(id) ? "Nicht mehr anpinnen" : "Anpinnen", systemImage: chat.pinned.contains(id) ? "pin.slash" : "pin")
                    }
                    Button {
                        newTitle = chat.currentTitle
                        renaming = true
                    } label: { Label("Umbenennen", systemImage: "pencil") }
                    ShareLink(item: chat.transcript()) { Label("Chat teilen", systemImage: "square.and.arrow.up") }
                    Divider()
                    Button(role: .destructive) { confirmDelete = true } label: { Label("Löschen", systemImage: "trash") }
                }
            } label: {
                Image(systemName: chat.currentId == nil ? "square.and.pencil" : "ellipsis")
            }
            .tint(.primary)
            .accessibilityLabel("Mehr")
    }

    // MARK: Aktionen

    private func send(_ text: String) {
        var t = Kit.keepToken(in: text.trimmingCharacters(in: .whitespacesAndNewlines))
        // Befehle in normaler Sprache („Erstelle mir ein Widget mit …“, „Öffne die Einstellungen“): im Chat steht der eigene Satz.
        var display: String?
        if pending.isEmpty, let cmd = CommandIntent.detect(t) {
            display = t
            t = cmd
        }
        if t.hasPrefix("/"), pending.isEmpty, runAppCommand(t, display: display) {
            draft = ""
            return
        }
        // Eingefügter /koppeln-Link: direkt mit dem PC verbinden statt ihn an die KI zu schicken.
        if pending.isEmpty, !t.contains(" "), t.range(of: "(/code#|koppeln#)k=[A-Za-z0-9_-]{40,}", options: .regularExpression) != nil,
           remote.pair(fromText: t) {
            draft = ""
            return
        }
        guard !chat.busy else { return }
        // Upload läuft noch: vormerken, die Nachricht geht danach von selbst raus .
        if pending.contains(where: \.uploading) {
            Haptics.tap()
            withAnimation(.snappy) { waitingForUpload = true }
            return
        }
        let files = pending.compactMap(\.uploaded)
        let pasted = pending.compactMap(\.pasted).map(Kit.keepToken)
        if !pasted.isEmpty { t = (t + "\n\n" + Pasted.mark + "\n" + pasted.joined(separator: "\n\n")).trimmingCharacters(in: .whitespacesAndNewlines) }
        guard !t.isEmpty || !files.isEmpty else { return }
        chat.send(t, attachments: files, display: display)
        draft = ""
        withAnimation(.snappy) { pending = [] }
    }

    /// /-Befehle, die die App selbst erledigt. false = an die KI schicken (z. B. /grafik, /research, /goal).
    private func runAppCommand(_ text: String, display: String? = nil) -> Bool {
        let parts = text.split(maxSplits: 1, whereSeparator: \.isWhitespace)
        let cmd = parts.first.map { $0.lowercased() } ?? ""
        let arg = parts.count > 1 ? String(parts[1]).trimmingCharacters(in: .whitespacesAndNewlines) : ""
        switch cmd {
        case "/neu", "/new":
            chat.newChat()
            focused = true
        case "/suche", "/search":
            nav.sheet = .search
        case "/connectoren", "/connectors", "/konnektoren":
            nav.sheet = .connectors
        case "/code", "/repo":
            nav.show(.code)
        case "/erinnerungen", "/memory":
            nav.sheet = .memories
        case "/projekte", "/projekt":
            nav.sheet = .projects
        case "/skills", "/skill":
            nav.sheet = .skills
        case "/anpassen", "/anweisungen":
            nav.sheet = .instructions
        case "/einstellungen", "/settings":
            nav.sheet = .settings
        case "/sprache", "/voice":
            voiceMode = true
        case "/koppeln", "/pc":
            if arg.isEmpty || remote.pair(fromText: arg) {
                nav.show(.remote)
            } else {
                chat.error = "Der Link passt nicht. Gib am PC in Mythos Code /koppeln ein und füge den Link hier oder unter „PC fernsteuern“ ein."
            }
        case "/codeprogramm":
            UIApplication.shared.open(Config.page("/downloads"))
        case "/widgets":
            nav.sheet = .widgets
        case "/rückblick", "/rueckblick", "/wrapped", "/jahresrückblick":
            nav.sheet = .wrapped
        case "/einladen", "/invite":
            nav.sheet = .invite
        case "/hilfe", "/help", "/befehle":
            chat.localReply(SlashCommand.helpText(own: SlashCommand.own(skills: SkillStore.shared.active, connectors: chat.connectorCommands())))
        case "/quiz":
            guard !chat.busy else { return true }
            chat.send("Mach mir ein kurzes interaktives Quiz über \(arg.isEmpty ? "ein spannendes Thema deiner Wahl" : arg).", display: display)
        case "/spiel", "/game":
            guard !chat.busy else { return true }
            chat.send("Lass uns ein Spiel spielen!", display: display)
        default:
            return false
        }
        Haptics.tap()
        return true
    }

    private func apply(_ starter: Starter) {
        Haptics.tap()
        switch starter.action {
        case .send(let text): send(text)
        case .fill(let text):
            draft = text
            focused = true
        case .search:
            chat.webSearch = true
            focused = true
        }
    }
}

// MARK: Leerer Chat

struct Starter: Identifiable {
    enum Action { case send(String), fill(String), search }
    let icon: String
    let title: String
    let action: Action
    var id: String { title }
}

struct EmptyChatView: View {
    let name: String
    var repo: RepoBinding? = nil
    /// Beim Tippen treten die Vorschläge zurück.
    var typing = false
    let onPick: (Starter) -> Void

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: Date())
        let base = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : "Guten Abend"
        return name.isEmpty ? base : "\(base), \(name)"
    }

    private var starters: [Starter] { repo == nil ? chatStarters : codeStarters }

    private let codeStarters = [
        Starter(icon: "doc.text.magnifyingglass", title: "Projekt erklären", action: .send("Verschaff dir einen Überblick über das Repo und erklär mir kurz, was das Projekt macht, wie es aufgebaut ist und wo die wichtigsten Teile liegen.")),
        Starter(icon: "ladybug", title: "Fehler beheben", action: .fill("Finde und behebe diesen Fehler: ")),
        Starter(icon: "plus.square.on.square", title: "Neue Funktion", action: .fill("Baue diese Funktion ein: ")),
        Starter(icon: "checkmark.seal", title: "Tests schreiben", action: .send("Schau dir an, welche Teile ungetestet sind, und schreib sinnvolle Tests dafür. Prüf danach mit den GitHub Actions, ob sie durchlaufen.")),
        Starter(icon: "text.book.closed", title: "README verbessern", action: .send("Lies das Projekt und schreib eine bessere, vollständige README.md.")),
    ]

    private let chatStarters = [
        Starter(icon: "cloud.sun", title: "Wetter heute", action: .send("Wie wird das Wetter heute?")),
        Starter(icon: "photo.artframe", title: "Bild erstellen", action: .fill("/image ")),
        Starter(icon: "pencil.line", title: "Text verbessern", action: .fill("Hilf mir, diesen Text zu verbessern: ")),
        Starter(icon: "globe", title: "Im Internet suchen", action: .search),
        Starter(icon: "graduationcap", title: "Etwas lernen", action: .fill("Erklär mir einfach: ")),
    ]

    /// Ruhig wie auf der Website: Logo und Begrüßung in der Mitte, kleine Vorschläge direkt über dem Eingabefeld.
    var body: some View {
        VStack(spacing: 0) {
            Spacer()
            VStack(spacing: 16) {
                MythosMark(active: false).scaleEffect(1.25)
                Text(repo == nil ? greeting : "Was soll ich im Repo machen?")
                    .font(.system(size: 28, weight: .medium))
                    .tracking(-0.7)
                    .multilineTextAlignment(.center)
                    .minimumScaleFactor(0.7)
                    .lineLimit(2)
                if let repo {
                    Label(repo.fullName + " · " + (repo.directPush ? repo.defaultBranch : "eigener Branch"), systemImage: "arrow.triangle.branch")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }
            .padding(.horizontal, 26)
            Spacer()
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(starters) { s in
                        Button { onPick(s) } label: {
                            HStack(spacing: 7) {
                                Image(systemName: s.icon).font(.system(size: 14))
                                Text(s.title).font(.subheadline)
                            }
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, 14)
                            .frame(height: 38)
                            .overlay(Capsule().strokeBorder(Color.primary.opacity(0.12), lineWidth: 1))
                            .contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(.horizontal, 16)
            }
            .opacity(typing ? 0 : 1)
            .allowsHitTesting(!typing)
            .animation(.easeOut(duration: 0.15), value: typing)
            .padding(.bottom, 10)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

// MARK: Vorschläge nach der Antwort

struct SuggestionsView: View {
    let items: [String]
    let onPick: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(items, id: \.self) { item in
                Button { onPick(item) } label: {
                    HStack(alignment: .top, spacing: 10) {
                        Image(systemName: "arrow.turn.down.right").font(.footnote).foregroundStyle(Theme.accent).padding(.top, 2)
                        Text(item).font(.subheadline).multilineTextAlignment(.leading).foregroundStyle(.primary)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .glass(RoundedRectangle(cornerRadius: 18, style: .continuous), interactive: true)
            }
        }
    }
}

// MARK: Nachrichten

struct MessageRowView: View {
    @EnvironmentObject private var chat: ChatStore
    @ObservedObject private var speaker = Speaker.shared
    let message: ChatMessage
    let isLast: Bool
    @State private var copied = false
    @State private var vote: Bool?
    @State private var viewer: ChatAttachment?
    @State private var reading: String?

    var body: some View {
        switch message.role {
        case .user:
            if message.isAutoStep { autoStepRow } else { userRow }
        case .tool: ToolResultView(message: message)
        case .assistant: assistantRow
        }
    }

    /// „Weiter: …“ – Mythos arbeitet selbstständig am nächsten Schritt (wie bei Claude ohne eigene Sprechblase).
    private var autoStepRow: some View {
        HStack(spacing: 8) {
            Image(systemName: "arrow.turn.down.right").font(.caption.weight(.semibold)).foregroundStyle(Theme.accent)
            Text(message.stepTitle)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .lineLimit(2)
            Spacer(minLength: 0)
        }
        .padding(.vertical, 2)
        .accessibilityLabel("Nächster Schritt: " + message.stepTitle)
    }

    private var userRow: some View {
        VStack(alignment: .trailing, spacing: 6) {
            if !message.attachments.isEmpty {
                // Ein einzelnes Bild groß wie bei Claude; mehrere als Reihe, die bei vielen seitlich scrollt
                // statt aus dem Bildschirm zu ragen.
                let single = message.attachments.count == 1 && message.attachments[0].isImage
                let size: CGFloat = single ? 200 : (message.attachments.count > 3 ? 76 : 92)
                if message.attachments.count > 3 {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(message.attachments) { a in
                                AttachmentThumb(attachment: a, size: size).onTapGesture { viewer = a }
                            }
                        }
                        .padding(.leading, 40)
                    }
                    .defaultScrollAnchor(.trailing)
                    .scrollClipDisabled()
                    .frame(maxWidth: .infinity, alignment: .trailing)
                } else {
                    HStack(spacing: 6) {
                        Spacer(minLength: 40)
                        ForEach(message.attachments) { a in
                            AttachmentThumb(attachment: a, size: size).onTapGesture { viewer = a }
                        }
                    }
                }
            }
            if !message.content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                let parts = Pasted.split(message.content)
                if !parts.pasted.isEmpty { pastedCard(parts.pasted, title: "Eingefügter Text") }
                if !parts.own.isEmpty {
                    HStack {
                        Spacer(minLength: 48)
                        VStack(alignment: .leading, spacing: 8) {
                            Text(Pasted.short(parts.own))
                                .fixedSize(horizontal: false, vertical: true)
                                .textSelection(.enabled)
                            if Pasted.isLong(parts.own) {
                                Button("Alles anzeigen") { reading = parts.own }.font(.footnote.weight(.semibold))
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 11)
                        .background(Theme.userBubble, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .trailing)
        .contextMenu {
            Button { UIPasteboard.general.string = GameEngine.complete(SmartUI.strip(message.content)) } label: { Label("Kopieren", systemImage: "doc.on.doc") }
        }
        .sheet(item: $viewer) { a in AttachmentViewer(attachment: a) }
        .sheet(isPresented: Binding(get: { reading != nil }, set: { if !$0 { reading = nil } })) { TextReader(title: "Text", text: reading ?? "") }
    }

    private func pastedCard(_ text: String, title: String) -> some View {
        Button { Haptics.select(); reading = text } label: {
            HStack(spacing: 10) {
                Image(systemName: "doc.plaintext").foregroundStyle(Theme.accent)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.subheadline.weight(.medium)).foregroundStyle(.primary)
                    Text("\(Pasted.lines(text)) Zeilen").font(.caption).foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(Theme.userBubble, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityHint("Öffnet den ganzen Text")
    }

    private var assistantRow: some View {
        VStack(alignment: .leading, spacing: 10) {
            if ThinkingPanel.shows(message) {
                ThinkingPanel(message: message)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
            if let weather = message.weather {
                WeatherCardView(data: weather)
            }
            if let song = message.song, let spec = song.spec ?? Music.spec(song.prompt, seconds: song.duration) {
                // Eine neue Version rechnet der Player selbst, deshalb bleibt die Ansicht dieselbe.
                SongCard(spec: spec, fresh: message.songFresh) { chat.keepSong(message.id, $0) }
            }
            if let url = message.imageURL.flatMap(URL.init(string:)) {
                Button {
                    Haptics.select()
                    viewer = ChatAttachment(url: url.absoluteString, name: "Bild", mime: "image/png")
                } label: {
                    AsyncImage(url: url) { image in
                        image.resizable().scaledToFit()
                    } placeholder: {
                        RoundedRectangle(cornerRadius: 18).fill(Theme.bubble).aspectRatio(1, contentMode: .fit).overlay(ProgressView())
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
                }
                .buttonStyle(PressStyle())
                .frame(maxWidth: 420, alignment: .leading)
                .accessibilityLabel("Bild vergrößern")
            }
            if message.failed {
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange)
                    VStack(alignment: .leading, spacing: 8) {
                        Text(message.content).font(.subheadline)
                        if isLast {
                            Button("Erneut versuchen") { chat.regenerate() }
                                .font(.subheadline.weight(.semibold))
                                .disabled(chat.busy)
                        }
                    }
                }
                .padding(14)
                .background(Color.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            } else if !message.content.isEmpty {
                MarkdownView(text: message.content, live: message.streaming).equatable()
            }
            if let step = message.bank { BankStepLine(step: step) }
            if let project = message.projekt { BankProjectCard(project: project) }
            if message.streaming, !message.content.isEmpty {
                WritingLine(content: message.content, status: message.status, since: message.startedAt)
                    .transition(.opacity)
            }
            if isLast, !message.streaming, !message.failed, !chat.busy, message.content.contains("mythos-web.js") {
                SiteServicesCard(ask: chat.messages.filter { $0.role == .user }.suffix(6).map { $0.content }.joined(separator: "\n"), answer: message.content)
            }
            if !message.streaming && !message.failed && !message.content.isEmpty && message.bank == nil {
                actions
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .sheet(item: $viewer) { a in AttachmentViewer(attachment: a) }
    }

    private var actions: some View {
        HStack(spacing: 18) {
            Button {
                UIPasteboard.general.string = GameEngine.complete(SmartUI.strip(message.content))
                copied = true
                Haptics.success()
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { copied = false }
            } label: {
                Image(systemName: copied ? "checkmark" : "doc.on.doc")
                    .contentTransition(.symbolEffect(.replace))
                    .foregroundStyle(copied ? Theme.accent : .secondary)
            }
                .accessibilityLabel(copied ? "Kopiert" : "Kopieren")
            Button { speaker.toggle(message.content, id: message.id) } label: {
                if speaker.speakingId == message.id && speaker.loading {
                    ProgressView().controlSize(.mini)
                } else {
                    Image(systemName: speaker.speakingId == message.id ? "stop.circle" : "speaker.wave.2")
                }
            }
            .accessibilityLabel(speaker.speakingId == message.id ? "Vorlesen stoppen" : "Vorlesen")
            Button {
                vote = true; Haptics.select()
                chat.feedback(message, up: true)
            } label: {
                Image(systemName: vote == true ? "hand.thumbsup.fill" : "hand.thumbsup")
                    .contentTransition(.symbolEffect(.replace))
                    .symbolEffect(.bounce, value: vote == true)
                    .foregroundStyle(vote == true ? Theme.accent : .secondary)
            }
                .accessibilityLabel("Gute Antwort")
            Button {
                vote = false; Haptics.select()
                chat.feedback(message, up: false)
            } label: {
                Image(systemName: vote == false ? "hand.thumbsdown.fill" : "hand.thumbsdown")
                    .contentTransition(.symbolEffect(.replace))
                    .symbolEffect(.bounce, value: vote == false)
            }
                .accessibilityLabel("Schlechte Antwort")
            if isLast {
                Button { chat.regenerate() } label: { Image(systemName: "arrow.clockwise") }
                    .accessibilityLabel("Neu erzeugen")
                    .disabled(chat.busy)
            }
            Button { Self.share(GameEngine.complete(SmartUI.strip(message.content))) } label: { Image(systemName: "square.and.arrow.up") }
                .accessibilityLabel("Teilen")
        }
        .font(.system(size: 15))
        .foregroundStyle(.secondary)
        .buttonStyle(.borderless)
        .padding(.top, 2)
    }

    /// Teilen erst beim Antippen vorbereiten. (ShareLink baut den Inhalt bei jedem Neuzeichnen, bei Spielen samt Engine.)
    private static func share(_ text: String) {
        guard let root = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow?.rootViewController }).first else { return }
        var top = root
        while let next = top.presentedViewController { top = next }
        let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = top.view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.maxY - 80, width: 1, height: 1)
        top.present(sheet, animated: true)
    }
}

/// Große Einfügungen: eigener Baustein statt tausend Zeilen im Eingabefeld. Mythos sieht, was du selbst geschrieben hast und was eingefügt ist.
enum Pasted {
    static let mark = Kit.value("PASTE_MARK") ?? "--- Eingefügter Text ---"
    static let limit = 1500

    static func split(_ text: String) -> (own: String, pasted: String) {
        guard let r = text.range(of: mark) else { return (text, "") }
        return (text[..<r.lowerBound].trimmingCharacters(in: .whitespacesAndNewlines), text[r.upperBound...].trimmingCharacters(in: .whitespacesAndNewlines))
    }
    static func lines(_ text: String) -> Int { text.utf8.reduce(1) { $0 + ($1 == 10 ? 1 : 0) } }
    static func isLong(_ text: String) -> Bool { text.utf8.count > 2400 || lines(text) > 40 }
    static func short(_ text: String) -> String {
        guard isLong(text) else { return text }
        return String(text.split(separator: "\n", omittingEmptySubsequences: false).prefix(20).joined(separator: "\n").prefix(1200)) + " …"
    }
    /// Kam mit einem Schlag viel Text dazu? Dann den eingefügten Teil herauslösen.
    static func taken(from old: String, to new: String) -> (rest: String, pasted: String)? {
        guard new.utf8.count - old.utf8.count > limit else { return nil }
        let head = zip(old, new).prefix { $0 == $1 }.count
        let tail = min(zip(old.reversed(), new.reversed()).prefix { $0 == $1 }.count, old.count - head)
        let start = new.index(new.startIndex, offsetBy: head), end = new.index(new.endIndex, offsetBy: -tail)
        guard start < end else { return nil }
        return (old, String(new[start..<end]))
    }
}

/// Nachdenk-Anzeige wie bei Claude: animiertes Mythos-Logo, schimmernder Status, Laufzeit und die
/// Arbeitsschritte live. Sobald die Antwort kommt, wird sie zu „Nachgedacht 6 s · 2 Schritte ›“ (aufklappbar).
/// Zeigt nur sichere Arbeitsschritte, nie Rohgedanken des Modells.
struct ThinkingPanel: View {
    let message: ChatMessage
    @State private var open = false

    static func shows(_ m: ChatMessage) -> Bool {
        if m.failed { return false }
        if m.streaming && m.content.isEmpty { return true }
        return !m.steps.isEmpty || (m.thought ?? 0) >= 2
    }

    private var thinking: Bool { message.streaming && message.content.isEmpty }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button {
                guard !thinking, !message.steps.isEmpty else { return }
                Haptics.select()
                withAnimation(.snappy) { open.toggle() }
            } label: {
                HStack(spacing: 9) {
                    MythosMark(active: thinking)
                    if thinking {
                        TimelineView(.periodic(from: message.startedAt ?? .now, by: 1)) { ctx in
                            let secs = max(0, Int(ctx.date.timeIntervalSince(message.startedAt ?? ctx.date)))
                            HStack(spacing: 6) {
                                Text(Self.status(message.status, secs))
                                    .font(.subheadline.weight(.medium))
                                    .foregroundStyle(.secondary)
                                    .shimmer()
                                    .contentTransition(.opacity)
                                    .animation(.easeInOut(duration: 0.25), value: message.status)
                                if secs >= 2 {
                                    Text("\(secs) s").font(.caption.monospacedDigit()).foregroundStyle(.tertiary)
                                }
                            }
                        }
                    } else {
                        Text(summary).font(.footnote.weight(.medium)).foregroundStyle(.secondary)
                        if !message.steps.isEmpty {
                            Image(systemName: "chevron.right")
                                .font(.caption2.bold())
                                .foregroundStyle(.tertiary)
                                .rotationEffect(.degrees(open ? 90 : 0))
                        }
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(thinking ? (message.status ?? "Denkt nach") : summary)

            if (thinking || open), !visibleSteps.isEmpty {
                StepList(steps: visibleSteps)
                .animation(.snappy, value: message.steps.count)
            }
        }
        .onChange(of: thinking) { _, now in if !now { withAnimation(.snappy) { open = false } } }
    }

    /// Während Mythos arbeitet, steht der aktuelle Schritt schon oben in der Kopfzeile –
    /// darunter nur die erledigten, damit nichts doppelt dasteht.
    private var visibleSteps: [String] {
        guard thinking, let last = message.steps.last else { return message.steps }
        let status = (message.status ?? "").trimmingCharacters(in: .whitespaces)
        return status.isEmpty || last == status || status.hasPrefix(String(last.prefix(12))) ? Array(message.steps.dropLast()) : message.steps
    }

    private var summary: String {
        var parts: [String] = []
        if let t = message.thought, t >= 2 { parts.append("Nachgedacht \(Int(t.rounded())) s") }
        let n = message.steps.count
        if n > 0 { parts.append("\(n) \(n == 1 ? "Schritt" : "Schritte")") }
        return parts.isEmpty ? "Fertig" : parts.joined(separator: " · ")
    }

    /// Ehrlicher Status: der aktuelle Schritt; dauert das Nachdenken länger, wird das gesagt statt still zu warten.
    static func status(_ s: String?, _ secs: Int) -> String {
        let base = s ?? "Denkt nach …"
        guard base == "Denkt nach …" || base == "Plant die Lösung …" else { return base }
        if secs >= 40 { return "Arbeitet an einer langen Antwort …" }
        if secs >= 15 { return "Denkt gründlich nach …" }
        if secs >= 6, base == "Plant die Lösung …" { return "Überlegt den besten Ansatz …" }
        return base
    }
}

/// Unter einer Antwort, die gerade entsteht: was Mythos schreibt („Schreibt Code · 84 Zeilen“).
struct WritingLine: View {
    let content: String
    let status: String?
    var since: Date?

    private var text: String {
        if let status, !status.isEmpty { return status }
        let fences = content.components(separatedBy: "```").count - 1
        guard fences % 2 == 1, let start = content.range(of: "```", options: .backwards) else { return "Schreibt …" }
        let code = content[start.upperBound...]
        let firstLine = code.prefix { $0 != "\n" }
        let lines = code.split(separator: "\n", omittingEmptySubsequences: false).count - 1
        let lang = firstLine.trimmingCharacters(in: .whitespaces)
        let what = lang.hasPrefix("datei:") ? String(lang.dropFirst(6)) : lang.isEmpty ? "Code" : lang.uppercased()
        return "Schreibt \(what) · \(max(1, lines)) \(lines == 1 ? "Zeile" : "Zeilen")"
    }

    var body: some View {
        HStack(spacing: 9) {
            MythosMark(active: true)
            Text(text).font(.subheadline).foregroundStyle(.secondary).lineLimit(1).shimmer()
            if let since {
                Text(since, style: .timer).font(.footnote.monospacedDigit()).foregroundStyle(.tertiary).fixedSize()
            }
        }
        .padding(.top, 4)
    }
}

/// Lichtschimmer über Text, wie bei „Denkt nach …“ in Claude und ChatGPT.
struct Shimmer: ViewModifier {
    @State private var phase: CGFloat = -0.6
    func body(content: Content) -> some View {
        content
            .overlay {
                GeometryReader { g in
                    LinearGradient(colors: [.clear, Color.primary.opacity(0.55), .clear], startPoint: .leading, endPoint: .trailing)
                        .frame(width: max(40, g.size.width * 0.45))
                        .offset(x: phase * g.size.width)
                }
                .mask(content)
                .allowsHitTesting(false)
            }
            .onAppear { withAnimation(.linear(duration: 1.5).repeatForever(autoreverses: false)) { phase = 1.2 } }
    }
}

extension View {
    func shimmer() -> some View { modifier(Shimmer()) }
}

/// Ein Werkzeug (Connector) im Chat – schlicht wie bei Claude: „••• Erstellen in Canva ›“, danach
/// „In Canva erstellt ›“ bzw. „Konnte nicht in Canva erstellen ⚠ ›“. Antippen zeigt Eingabe und Ergebnis.
struct ToolResultView: View {
    let message: ChatMessage
    @EnvironmentObject private var connectors: ConnectorStore
    @State private var details = false
    @State private var bigImage: ChatAttachment?

    private var failed: Bool { !message.streaming && message.content.hasPrefix("Fehler") }
    private var state: ToolText.State { message.streaming ? .running : failed ? .failed : .done }
    private var label: String { ToolText.phrase(message.toolName ?? "Werkzeug", state: state, args: message.toolArgs) }

    private var images: [URL] { state == .done ? ToolText.imageURLs(message.content) : [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                Haptics.select()
                details = true
            } label: {
                HStack(spacing: 8) {
                    if message.streaming { WorkingDots() }
                    Text(label)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .modifier(ShimmerIf(active: message.streaming))
                    if failed { Image(systemName: "exclamationmark.triangle").font(.footnote).foregroundStyle(.secondary) }
                    Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(.tertiary)
                    Spacer(minLength: 0)
                }
                .padding(.vertical, 4)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(label)

            // Bilder aus dem Ergebnis (z. B. Canva-Entwurf, erzeugtes Bild) direkt zeigen – wie bei Claude.
            if !images.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(images, id: \.self) { url in
                            Button { Haptics.select(); bigImage = ChatAttachment(url: url.absoluteString, name: ToolText.title(message.toolName ?? "Bild").service, mime: "image/png") } label: {
                                LoadedImage(url: url)
                                .frame(width: images.count == 1 ? 260 : 150, height: images.count == 1 ? 260 : 150)
                                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
        }
        .sheet(item: $bigImage) { a in AttachmentViewer(attachment: a) }
        .sheet(isPresented: $details) {
            ToolDetailSheet(message: message, title: label, state: state,
                            connector: connectors.items.first { $0.prefix == ((message.toolName ?? "").components(separatedBy: "__").first ?? "") })
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }
}

/// Drei Punkte, die nacheinander aufleuchten (läuft gerade).
struct WorkingDots: View {
    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.25)) { ctx in
            let step = Int(ctx.date.timeIntervalSinceReferenceDate * 4) % 4
            HStack(spacing: 3) {
                ForEach(0..<3, id: \.self) { i in
                    Circle().fill(Theme.accent).frame(width: 5, height: 5).opacity(i == step % 3 ? 1 : 0.3)
                }
            }
            .animation(.easeInOut(duration: 0.2), value: step)
        }
        .frame(width: 22)
        .accessibilityHidden(true)
    }
}

struct ShimmerIf: ViewModifier {
    let active: Bool
    func body(content: Content) -> some View {
        if active { content.shimmer() } else { content }
    }
}

/// Details eines Werkzeugs: Logo, Status, Eingabe (jedes Feld einzeln) und Ergebnis bzw. Fehler.
struct ToolDetailSheet: View {
    let message: ChatMessage
    let title: String
    let state: ToolText.State
    let connector: Connector?
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    private var fields: [(String, String)] { ToolText.fields(message.toolArgs) }
    private var toolId: String { (message.toolName ?? "").components(separatedBy: "__").dropFirst().joined(separator: "__") }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    HStack(alignment: .top, spacing: 12) {
                        Group {
                            if let connector { ConnectorLogo(connector: connector, size: 30) }
                            else { Image(systemName: "square.stack.3d.up.fill").foregroundStyle(Theme.accent) }
                        }
                        .frame(width: 30, height: 30)
                        .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
                        VStack(alignment: .leading, spacing: 4) {
                            Text(title).font(.body.weight(.medium))
                            HStack(spacing: 5) {
                                switch state {
                                case .running: ProgressView().controlSize(.mini); Text("Läuft …")
                                case .failed: Image(systemName: "exclamationmark.triangle"); Text("Fehlgeschlagen")
                                case .done: Image(systemName: "checkmark.circle"); Text("Erfolgreich")
                                }
                                if let t = message.toolSeconds {
                                    Text("· " + (t < 10 ? String(format: "%.1f s", t).replacingOccurrences(of: ".", with: ",") : "\(Int(t)) s"))
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .font(.subheadline)
                            .foregroundStyle(state == .failed ? Color.red.opacity(0.85) : state == .done ? Theme.accent : .secondary)
                            if !toolId.isEmpty {
                                Text("Werkzeug: \(toolId)")
                                    .font(.caption.monospaced())
                                    .foregroundStyle(.tertiary)
                            }
                        }
                    }

                    if !fields.isEmpty {
                        section("Eingabe") {
                            VStack(alignment: .leading, spacing: 0) {
                                ForEach(Array(fields.enumerated()), id: \.offset) { k, f in
                                    if k > 0 { Divider().padding(.vertical, 12) }
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(f.0).font(.footnote).foregroundStyle(.secondary)
                                        Text(f.1).font(.body).textSelection(.enabled)
                                    }
                                }
                            }
                        }
                    }

                    if state != .running {
                        section(state == .failed ? "Fehler" : "Ergebnis", warning: state == .failed) {
                            VStack(alignment: .leading, spacing: 10) {
                                let text = state == .failed
                                    ? message.content.replacingOccurrences(of: "^Fehler:?\\s*", with: "", options: .regularExpression)
                                    : ToolText.formatted(message.content)
                                Text(text.isEmpty ? "(kein Inhalt)" : text)
                                    .font(ToolText.isJSON(message.content) ? .system(.footnote, design: .monospaced) : .body)
                                    .textSelection(.enabled)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                if state == .done, !message.content.isEmpty {
                                    Button {
                                        UIPasteboard.general.string = message.content
                                        copied = true
                                        Haptics.success()
                                    } label: { Label(copied ? "Kopiert" : "Kopieren", systemImage: copied ? "checkmark" : "doc.on.doc") }
                                        .font(.footnote)
                                }
                            }
                        }
                    }
                }
                .padding(20)
            }
            .background(Theme.background.ignoresSafeArea())
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Schließen")
                }
            }
        }
    }

    @ViewBuilder
    private func section<Content: View>(_ title: String, warning: Bool = false, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Label {
                Text(title)
            } icon: {
                if warning { Image(systemName: "exclamationmark.triangle") }
            }
            .font(.subheadline.weight(.medium))
            .foregroundStyle(warning ? Color.red.opacity(0.85) : .secondary)
            content()
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
        }
    }
}

/// Werkzeug-Namen und -Ergebnisse menschlich lesbar machen.
enum ToolText {
    enum State { case running, done, failed }

    /// Wie bei Claude: „Erstellen in Canva“ (läuft), „In Canva erstellt“ (fertig), „Konnte nicht in Canva erstellen“.
    static func phrase(_ key: String, state: State, args: String? = nil) -> String {
        if key.hasPrefix(RepoTools.prefix) { return repoPhrase(String(key.dropFirst(RepoTools.prefix.count)), state: state, args: args) }
        let parts = key.components(separatedBy: "__")
        let service = pretty(parts.first ?? key)
        var tool = (parts.count > 1 ? parts[1] : key).lowercased()
        let svc = (parts.first ?? "").lowercased()
        if !svc.isEmpty, tool.hasPrefix(svc) { tool = String(tool.dropFirst(svc.count)) }
        let words = tool.split(whereSeparator: { "_- .".contains($0) }).map(String.init)
        let verbs: [(String, String, String)] = [ // englisch, Infinitiv, Partizip
            ("search", "Suchen", "gesucht"), ("find", "Suchen", "gesucht"), ("query", "Abfragen", "abgefragt"),
            ("fetch", "Lesen", "gelesen"), ("get", "Lesen", "gelesen"), ("read", "Lesen", "gelesen"), ("retrieve", "Lesen", "gelesen"),
            ("view", "Ansehen", "angesehen"), ("list", "Auflisten", "aufgelistet"), ("create", "Erstellen", "erstellt"),
            ("generate", "Erstellen", "erstellt"), ("new", "Erstellen", "erstellt"), ("add", "Hinzufügen", "hinzugefügt"),
            ("insert", "Einfügen", "eingefügt"), ("update", "Ändern", "geändert"), ("edit", "Bearbeiten", "bearbeitet"),
            ("patch", "Ändern", "geändert"), ("set", "Setzen", "gesetzt"), ("delete", "Löschen", "gelöscht"),
            ("remove", "Entfernen", "entfernt"), ("send", "Senden", "gesendet"), ("post", "Veröffentlichen", "veröffentlicht"),
            ("publish", "Veröffentlichen", "veröffentlicht"), ("run", "Ausführen", "ausgeführt"), ("execute", "Ausführen", "ausgeführt"),
            ("upload", "Hochladen", "hochgeladen"), ("download", "Herunterladen", "heruntergeladen"), ("export", "Exportieren", "exportiert"),
            ("import", "Importieren", "importiert"), ("move", "Verschieben", "verschoben"), ("copy", "Kopieren", "kopiert"),
            ("resize", "Anpassen", "angepasst"), ("comment", "Kommentieren", "kommentiert"), ("merge", "Zusammenführen", "zusammengeführt"),
        ]
        let verb = words.lazy.compactMap { w in verbs.first { $0.0 == w } }.first ?? ("", "Nutzen", "genutzt")
        switch state {
        case .running: return "\(verb.1) in \(service)"
        case .done: return "In \(service) \(verb.2)"
        case .failed: return "Konnte nicht in \(service) \(verb.1.lowercased())"
        }
    }

    /// Repo-Werkzeuge wie bei Claude Code: „Liest src/App.tsx“, „Schreibt README.md“, „Sucht „login““.
    static func repoPhrase(_ tool: String, state: State, args: String?) -> String {
        let obj = args.flatMap { (try? JSONSerialization.jsonObject(with: Data($0.utf8))) as? [String: Any] } ?? [:]
        let path = (obj["pfad"] as? String) ?? (obj["path"] as? String) ?? ""
        let text = (obj["text"] as? String) ?? ""
        let what: (String, String, String) // läuft, fertig, fehlgeschlagen
        switch tool.lowercased() {
        case "baum", "tree", "liste", "list": what = ("Liest die Dateistruktur", "Dateistruktur gelesen", "Dateistruktur nicht lesbar")
        case "lesen", "read": what = ("Liest \(path)", "\(path) gelesen", "\(path) nicht lesbar")
        case "suchen", "search": what = ("Sucht „\(text)“", "Nach „\(text)“ gesucht", "Suche nach „\(text)“ fehlgeschlagen")
        case "schreiben", "write": what = ("Schreibt \(path)", "\(path) geschrieben", "\(path) nicht geschrieben")
        case "ersetzen", "replace", "edit": what = ("Ändert \(path)", "\(path) geändert", "\(path) nicht geändert")
        case "loeschen", "löschen", "delete": what = ("Löscht \(path)", "\(path) gelöscht", "\(path) nicht gelöscht")
        case "aenderungen", "änderungen", "changes", "diff": what = ("Prüft die Änderungen", "Änderungen geprüft", "Änderungen nicht lesbar")
        case "hochladen", "push", "commit": what = ("Lädt auf GitHub hoch", "Auf GitHub hochgeladen", "Hochladen fehlgeschlagen")
        case "verwerfen", "reset", "discard": what = ("Verwirft die Änderungen", "Änderungen verworfen", "Verwerfen fehlgeschlagen")
        case "ci", "actions", "checks": what = ("Prüft GitHub Actions", "GitHub Actions geprüft", "GitHub Actions nicht lesbar")
        case "pull_request", "pr", "pullrequest": what = ("Öffnet Pull Request", "Pull Request geöffnet", "Pull Request fehlgeschlagen")
        default: what = ("Arbeitet im Repo", "Im Repo gearbeitet", "Im Repo fehlgeschlagen")
        }
        switch state {
        case .running: return what.0
        case .done: return what.1
        case .failed: return what.2
        }
    }

    /// Eingabe als beschriftete Felder: "user_intent" → „User intent“, Objekte eingerückt als JSON.
    static func fields(_ json: String?) -> [(String, String)] {
        guard let json, let obj = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] else { return [] }
        func label(_ k: String) -> String {
            let spaced = k.replacingOccurrences(of: "([a-z])([A-Z])", with: "$1 $2", options: .regularExpression)
                .replacingOccurrences(of: "[_\\-.]+", with: " ", options: .regularExpression).lowercased()
            return spaced.prefix(1).uppercased() + spaced.dropFirst()
        }
        func value(_ v: Any) -> String {
            if let s = v as? String { return s }
            if let n = v as? NSNumber { return CFGetTypeID(n) == CFBooleanGetTypeID() ? (n.boolValue ? "Ja" : "Nein") : n.stringValue }
            if let a = v as? [Any], a.allSatisfy({ $0 is String || $0 is NSNumber }) { return a.map { value($0) }.joined(separator: ", ") }
            if let d = try? JSONSerialization.data(withJSONObject: v, options: [.prettyPrinted, .withoutEscapingSlashes]), let s = String(data: d, encoding: .utf8) { return s }
            return String(describing: v)
        }
        let order = ["query", "q", "search", "brief", "prompt", "title", "name", "text", "url"]
        return obj.sorted { a, b in
            let ia = order.firstIndex(of: a.key) ?? 99, ib = order.firstIndex(of: b.key) ?? 99
            return ia == ib ? a.key < b.key : ia < ib
        }.map { (label($0.key), value($0.value)) }
    }

    /// Bild-Adressen in einem Werkzeug-Ergebnis (Vorschaubilder, Exporte, erzeugte Bilder).
    static func imageURLs(_ result: String) -> [URL] {
        var seen = Set<String>(), out: [URL] = []
        // 1. Bilder, die das Werkzeug als Daten geschickt hat (im Gerät gesichert).
        if result.contains(ToolImages.scheme), let re = try? NSRegularExpression(pattern: "mythos-bild://[A-Za-z0-9.-]+") {
            for m in re.matches(in: result, range: NSRange(result.startIndex..., in: result)) {
                guard let r = Range(m.range, in: result), let file = ToolImages.fileURL(String(result[r])) else { continue }
                if seen.insert(file.absoluteString).inserted { out.append(file) }
            }
        }
        // 2. Vorschaubilder in JSON-Ergebnissen (Canva: thumbnail.url, Entwürfe, Seiten) – auch ohne Dateiendung.
        for url in jsonImageURLs(result) where out.count < 4 {
            if seen.insert(url.absoluteString).inserted { out.append(url) }
        }
        guard result.contains("http"), out.count < 4 else { return out }
        let pattern = "https://[^\\s\"'<>)\\\\]+"
        guard let re = try? NSRegularExpression(pattern: pattern) else { return out }
        for m in re.matches(in: result, range: NSRange(result.startIndex..., in: result)) {
            guard let r = Range(m.range, in: result) else { continue }
            let s = String(result[r]).replacingOccurrences(of: "\\u0026", with: "&")
            let lower = s.lowercased()
            let path = lower.components(separatedBy: "?").first ?? lower
            let looksImage = [".png", ".jpg", ".jpeg", ".webp", ".gif"].contains { path.hasSuffix($0) }
                || lower.contains("thumbnail") || lower.contains("/preview")
                || result.contains("Bild: " + s)
            guard looksImage, !seen.contains(s), let url = URL(string: s) else { continue }
            seen.insert(s); out.append(url)
            if out.count == 4 { break }
        }
        return out
    }

    /// https-Adressen unter Schlüsseln wie thumbnail, preview, image (auch verschachtelt: thumbnail.url).
    static func jsonImageURLs(_ result: String) -> [URL] {
        guard result.contains("http"), let start = result.firstIndex(where: { $0 == "{" || $0 == "[" }),
              let json = try? JSONSerialization.jsonObject(with: Data(result[start...].utf8)) else { return [] }
        var out: [URL] = []
        func isImageKey(_ k: String) -> Bool {
            let l = k.lowercased()
            return l.contains("thumbnail") || l.contains("preview") || l == "image" || l.hasSuffix("image_url") || l.hasSuffix("imageurl")
        }
        func walk(_ v: Any, imageContext: Bool, depth: Int) {
            guard depth < 8, out.count < 4 else { return }
            if let d = v as? [String: Any] {
                for (k, x) in d.sorted(by: { $0.key < $1.key }) {
                    let ctx = imageContext || isImageKey(k)
                    if let str = x as? String, str.hasPrefix("https://"), ctx || (imageContext && k.lowercased() == "url"),
                       let u = URL(string: str), !out.contains(u) { out.append(u) }
                    else { walk(x, imageContext: ctx, depth: depth + 1) }
                }
            } else if let a = v as? [Any] {
                for x in a { walk(x, imageContext: imageContext, depth: depth + 1) }
            }
        }
        walk(json, imageContext: false, depth: 0)
        return out
    }

    static func isJSON(_ s: String) -> Bool {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        return (t.hasPrefix("{") || t.hasPrefix("[")) && (try? JSONSerialization.jsonObject(with: Data(t.utf8))) != nil
    }

    /// "notion__notion-search" → ("Notion", "Sucht", "Notion · Sucht")
    static func title(_ key: String) -> (service: String, action: String, full: String) {
        let parts = key.components(separatedBy: "__")
        let service = pretty(parts.first ?? key)
        var tool = (parts.count > 1 ? parts[1] : key).lowercased()
        let svc = (parts.first ?? "").lowercased()
        if !svc.isEmpty, tool.hasPrefix(svc) { tool = String(tool.dropFirst(svc.count)) }
        let words = tool.split(whereSeparator: { "_- .".contains($0) }).map(String.init)
        let verbs: [(String, String)] = [
            ("search", "Sucht"), ("query", "Fragt ab"), ("find", "Sucht"), ("fetch", "Liest"), ("get", "Liest"), ("read", "Liest"),
            ("retrieve", "Liest"), ("view", "Liest"), ("list", "Listet auf"), ("create", "Erstellt"), ("add", "Fügt hinzu"),
            ("insert", "Fügt ein"), ("new", "Erstellt"), ("update", "Ändert"), ("edit", "Ändert"), ("patch", "Ändert"),
            ("set", "Setzt"), ("delete", "Löscht"), ("remove", "Entfernt"), ("send", "Sendet"), ("post", "Veröffentlicht"),
            ("publish", "Veröffentlicht"), ("run", "Führt aus"), ("execute", "Führt aus"), ("generate", "Erzeugt"),
            ("upload", "Lädt hoch"), ("download", "Lädt herunter"), ("move", "Verschiebt"), ("comment", "Kommentiert"),
        ]
        var action = ""
        var rest = words
        if let i = words.firstIndex(where: { w in verbs.contains { $0.0 == w } }), let v = verbs.first(where: { $0.0 == words[i] }) {
            action = v.1
            rest.remove(at: i)
        }
        let object = rest.joined(separator: " ")
        if action.isEmpty { action = object.isEmpty ? "Arbeitet" : pretty(object) }
        else if !object.isEmpty { action += " " + object }
        return (service, action, service + " · " + action)
    }

    /// Wichtigstes Argument als kurzer Text: Suchbegriff, Adresse, Titel …
    static func detail(_ args: [String: Any]) -> String? {
        let preferred = ["query", "q", "search", "searchTerm", "prompt", "url", "title", "name", "path", "pfad", "text", "message", "id", "page_id", "libraryName", "topic", "repoName"]
        func show(_ v: Any) -> String? {
            if let s = v as? String { let t = s.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces); return t.isEmpty ? nil : t }
            if let n = v as? NSNumber { return n.stringValue }
            if let a = v as? [Any] { return "\(a.count) Einträge" }
            return nil
        }
        for k in preferred { if let v = args[k], let s = show(v) { return "„" + String(s.prefix(80)) + (s.count > 80 ? "…" : "") + "“" } }
        let rest = args.compactMap { k, v in show(v).map { "\(k): \(String($0.prefix(40)))" } }.sorted().prefix(2)
        return rest.isEmpty ? nil : rest.joined(separator: " · ")
    }

    /// Kurzfassung des Ergebnisses.
    static func summary(_ result: String, detail: String?) -> String {
        let r = result.trimmingCharacters(in: .whitespacesAndNewlines)
        if r.hasPrefix("Fehler") { return String(r.prefix(140)) }
        if r.isEmpty { return "Fertig, ohne Ergebnis" }
        var count: Int?
        if let obj = try? JSONSerialization.jsonObject(with: Data(r.utf8)) {
            if let a = obj as? [Any] { count = a.count }
            else if let d = obj as? [String: Any] {
                for k in ["results", "items", "data", "pages", "issues", "documents", "files", "records", "entries"] { if let a = d[k] as? [Any] { count = a.count; break } }
            }
        }
        let prefix = detail.map { $0 + " · " } ?? ""
        if let count { return prefix + "\(count) \(count == 1 ? "Ergebnis" : "Ergebnisse")" }
        let line = r.split(separator: "\n").first.map(String.init) ?? r
        if r.count <= 90 { return prefix + line }
        return prefix + (r.count >= 1000 ? String(format: "%.1f", Double(r.count) / 1000).replacingOccurrences(of: ".", with: ",") + " Tsd. Zeichen" : "\(r.count) Zeichen") + " gelesen"
    }

    /// JSON hübsch eingerückt, sonst der Text.
    static func formatted(_ result: String) -> String {
        let r = result.trimmingCharacters(in: .whitespacesAndNewlines)
        if let obj = try? JSONSerialization.jsonObject(with: Data(r.utf8)),
           let data = try? JSONSerialization.data(withJSONObject: obj, options: [.prettyPrinted, .withoutEscapingSlashes]),
           let s = String(data: data, encoding: .utf8) { return String(s.prefix(12000)) }
        return String(r.prefix(12000))
    }

    static func pretty(_ s: String) -> String {
        s.replacingOccurrences(of: "[_-]+", with: " ", options: .regularExpression).split(separator: " ").map { $0.prefix(1).uppercased() + $0.dropFirst() }.joined(separator: " ")
    }
}

/// Vorschaubild eines Anhangs in der eigenen Nachricht.
struct AttachmentThumb: View {
    let attachment: ChatAttachment
    var size: CGFloat = 92

    var body: some View {
        Group {
            if attachment.isImage, let url = URL(string: attachment.url) {
                AsyncImage(url: url) { image in image.resizable().scaledToFill() } placeholder: { Theme.bubble }
            } else {
                VStack(spacing: 4) {
                    Image(systemName: attachment.isVideo ? "film" : "doc.text").font(.title3)
                    Text(attachment.name).font(.caption2).lineLimit(2).multilineTextAlignment(.center)
                }
                .padding(6)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Theme.bubble)
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
    }
}

/// Anhang groß ansehen (Bilder) oder im Browser öffnen (Videos, Dateien).
struct AttachmentViewer: View {
    let attachment: ChatAttachment
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Group {
                if attachment.isImage, let url = URL(string: attachment.url) {
                    AsyncImage(url: url) { image in image.resizable().scaledToFit() } placeholder: { ProgressView() }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Color.black)
                } else if let url = URL(string: attachment.url) {
                    WebTab(url: url, scrollable: true)
                }
            }
            .navigationTitle(attachment.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
                if let url = URL(string: attachment.url) {
                    ToolbarItem(placement: .topBarLeading) { ShareLink(item: url) { Image(systemName: "square.and.arrow.up") } }
                }
            }
        }
    }
}


/// Bild aus dem Netz oder aus dem Gerät laden – mit eigenem Cache und sichtbarem Fehler statt endlosem Laden.
struct LoadedImage: View {
    let url: URL
    @State private var image: UIImage?
    @State private var failed = false
    private static let cache = NSCache<NSURL, UIImage>()

    var body: some View {
        ZStack {
            Rectangle().fill(Theme.surface)
            if let image {
                Image(uiImage: image).resizable().scaledToFill()
            } else if failed {
                VStack(spacing: 6) {
                    Image(systemName: "photo").font(.title2)
                    Text("Vorschau nicht ladbar").font(.caption2)
                }
                .foregroundStyle(.secondary)
            } else {
                ProgressView()
            }
        }
        .task(id: url) { await load() }
    }

    private func load() async {
        if let hit = Self.cache.object(forKey: url as NSURL) { image = hit; return }
        failed = false
        for attempt in 0..<3 {
            do {
                let data: Data
                if url.isFileURL {
                    data = try Data(contentsOf: url)
                } else {
                    var req = URLRequest(url: url, timeoutInterval: 25)
                    req.setValue("MythosAI/3 (iOS)", forHTTPHeaderField: "User-Agent")
                    let (d, response) = try await URLSession.shared.data(for: req)
                    if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) { throw URLError(.badServerResponse) }
                    data = d
                }
                guard let img = UIImage(data: data) else { throw URLError(.cannotDecodeContentData) }
                Self.cache.setObject(img, forKey: url as NSURL)
                image = img
                return
            } catch {
                if Task.isCancelled { return }
                if attempt < 2 { try? await Task.sleep(nanoseconds: 800_000_000) }
            }
        }
        failed = true
    }
}
