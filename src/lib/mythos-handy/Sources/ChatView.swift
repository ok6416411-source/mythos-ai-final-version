// Chat-Bildschirm im Stil von iOS 26: schwebende Glas-Knöpfe oben, Verlauf in der Mitte, Glas-Eingabe unten.
import SwiftUI
import UIKit

struct ChatView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var nav: Navigator
    @EnvironmentObject private var backend: Backend
    @EnvironmentObject private var remote: RemoteStore
    @AppStorage("mythos.chatDraft") private var draft = ""
    @State private var pending: [PendingAttachment] = []
    @State private var atBottom = true
    @State private var jumpRequest = 0
    /// Folgt die Ansicht der Antwort nach unten? Aus, sobald man selbst scrollt; wieder an, wenn man unten ist.
    @State private var follow = true
    @State private var renaming = false
    @State private var newTitle = ""
    @State private var confirmDelete = false
    @State private var voiceMode = false
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            chatBody
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { toolbarContent }
        }
    }

    private var chatBody: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 20) {
                    if chat.loadingChat {
                        ProgressView().frame(maxWidth: .infinity).padding(.top, 120)
                    }
                    ForEach(chat.messages) { message in
                        MessageRowView(message: message, isLast: message.id == chat.messages.last?.id)
                            .id(message.id)
                            .transition(.asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .opacity))
                    }
                    if !chat.suggestions.isEmpty && !chat.busy {
                        SuggestionsView(items: chat.suggestions) { send($0) }
                            .transition(.opacity.combined(with: .move(edge: .bottom)))
                    }
                    Color.clear.frame(height: 1).id("bottom")
                        .onAppear { atBottom = true; follow = true }
                        .onDisappear { atBottom = false }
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
            .onUserScroll({ follow = false }, ended: { if atBottom { follow = true } })
            .ownBottomEdge()
            .overlay {
                if chat.messages.isEmpty && !chat.loadingChat {
                    EmptyChatView(name: firstName) { starter in apply(starter) }
                        .transition(.opacity)
                }
            }
            .onChange(of: jumpRequest) { _, _ in
                follow = true
                withAnimation(.snappy) { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            // Während Mythos schreibt nur mitlaufen, wenn man nicht selbst hochgescrollt hat.
            .onChange(of: chat.messages.last?.content.count) { _, _ in
                if follow { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            .onChange(of: chat.messages.count) { _, _ in
                // Eigene neue Nachricht: immer nach unten. Sonst (Werkzeug, /goal-Schritt) nur, wenn man unten ist.
                if chat.messages.last?.role == .user { follow = true }
                guard follow else { return }
                withAnimation(.snappy(duration: 0.25)) { proxy.scrollTo("bottom", anchor: .bottom) }
            }
            .onChange(of: chat.currentId) { _, _ in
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
            Composer(text: $draft, pending: $pending, focused: $focused, onSend: { send(draft) }, onVoice: { voiceMode = true })
                // „Nach unten“ schwebt über der weichen Kante, ohne die Leiste höher zu machen.
                .overlay(alignment: .top) {
                    if !atBottom && !chat.messages.isEmpty {
                        GlassIconButton(systemImage: "arrow.down", size: 40, label: "Nach unten") { jumpRequest += 1 }
                            .offset(y: -52)
                            .transition(.scale.combined(with: .opacity))
                    }
                }
                .animation(.snappy, value: atBottom)
        }
        .background(Theme.background.ignoresSafeArea())
        .onAppear {
            // Nur Vorschau-Modus: Anhang im Eingabefeld zeigen.
            if Demo.on && Demo.screen == "slash" { draft = "/" }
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
                            Label(option.name + (option.pro ? " · Pro" : "") + " – " + option.note, systemImage: option.symbol).tag(option.id)
                        }
                    }
                }
            } label: {
                VStack(spacing: 1) {
                    Text(chat.currentTitle)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    HStack(spacing: 3) {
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
                    .disabled(chat.busy)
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
                        .disabled(chat.busy)
                }
            } label: {
                Image(systemName: chat.currentId == nil ? "square.and.pencil" : "ellipsis")
            }
            .tint(.primary)
            .accessibilityLabel("Mehr")
    }

    // MARK: Aktionen

    private func send(_ text: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.hasPrefix("/"), pending.isEmpty, runAppCommand(t) {
            draft = ""
            return
        }
        // Eingefügter /koppeln-Link: direkt mit dem PC verbinden statt ihn an die KI zu schicken.
        if pending.isEmpty, !t.contains(" "), t.range(of: "(/code#|koppeln#)k=[A-Za-z0-9_-]{40,}", options: .regularExpression) != nil,
           remote.pair(fromText: t) {
            draft = ""
            return
        }
        let files = pending.compactMap(\.uploaded)
        guard !chat.busy, !t.isEmpty || !files.isEmpty, pending.allSatisfy({ $0.ready || $0.failed != nil }) else { return }
        chat.send(t, attachments: files)
        draft = ""
        withAnimation(.snappy) { pending = [] }
    }

    /// /-Befehle, die die App selbst erledigt. false = an die KI schicken (z. B. /grafik, /research, /goal).
    private func runAppCommand(_ text: String) -> Bool {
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
        case "/erinnerungen", "/memory":
            nav.sheet = .memories
        case "/anpassen":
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
        case "/hilfe", "/help", "/befehle":
            chat.localReply(SlashCommand.helpText)
        case "/quiz":
            guard !chat.busy else { return true }
            chat.send("Mach mir ein kurzes interaktives Quiz über \(arg.isEmpty ? "ein spannendes Thema deiner Wahl" : arg).")
        case "/spiel", "/game":
            guard !chat.busy else { return true }
            chat.send("Lass uns ein Spiel spielen!")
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
    let onPick: (Starter) -> Void

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: Date())
        let base = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : "Guten Abend"
        return name.isEmpty ? base : "\(base), \(name)"
    }

    private let starters = [
        Starter(icon: "cloud.sun", title: "Wie wird das Wetter heute?", action: .send("Wie wird das Wetter heute?")),
        Starter(icon: "paintpalette", title: "Erstelle eine Grafik", action: .fill("/grafik ")),
        Starter(icon: "pencil.line", title: "Schreiben oder bearbeiten", action: .fill("Hilf mir, diesen Text zu verbessern: ")),
        Starter(icon: "globe", title: "Im Internet suchen", action: .search),
        Starter(icon: "graduationcap", title: "Etwas lernen", action: .fill("Erklär mir einfach: ")),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer()
            VStack(alignment: .leading, spacing: 10) {
                Image("Logo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 44, height: 44)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                Text(greeting)
                    .font(.system(size: 32, weight: .semibold, design: .serif))
                Text("Wobei kann ich helfen?")
                    .font(.title3)
                    .foregroundStyle(.secondary)
            }
            .padding(.horizontal, 26)
            Spacer()
            VStack(alignment: .leading, spacing: 4) {
                ForEach(starters) { s in
                    Button { onPick(s) } label: {
                        HStack(spacing: 16) {
                            Image(systemName: s.icon).font(.system(size: 19)).frame(width: 26)
                            Text(s.title).font(.body)
                            Spacer()
                        }
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 26)
                        .frame(height: 50)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.bottom, 8)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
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

    var body: some View {
        switch message.role {
        case .user: userRow
        case .tool: ToolResultView(message: message)
        case .assistant: assistantRow
        }
    }

    private var userRow: some View {
        VStack(alignment: .trailing, spacing: 6) {
            if !message.attachments.isEmpty {
                HStack(spacing: 6) {
                    Spacer(minLength: 40)
                    // Ein einzelnes Bild groß wie bei Claude, mehrere als Reihe.
                    let single = message.attachments.count == 1 && message.attachments[0].isImage
                    ForEach(message.attachments) { a in
                        AttachmentThumb(attachment: a, size: single ? 200 : 92).onTapGesture { viewer = a }
                    }
                }
            }
            if !message.content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                HStack {
                    Spacer(minLength: 48)
                    Text(message.content)
                        .textSelection(.enabled)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 11)
                        .background(Theme.bubble, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
            }
        }
        .contextMenu {
            Button { UIPasteboard.general.string = SmartUI.strip(message.content) } label: { Label("Kopieren", systemImage: "doc.on.doc") }
        }
        .sheet(item: $viewer) { a in AttachmentViewer(attachment: a) }
    }

    private var assistantRow: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !message.steps.isEmpty {
                StepsView(steps: message.steps, running: message.streaming)
            }
            if let weather = message.weather {
                WeatherCardView(data: weather)
            }
            if let url = message.imageURL.flatMap(URL.init(string:)) {
                AsyncImage(url: url) { image in
                    image.resizable().scaledToFit()
                } placeholder: {
                    RoundedRectangle(cornerRadius: 16).fill(Theme.bubble).frame(height: 240).overlay(ProgressView())
                }
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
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
                .background(Color.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            } else if !message.content.isEmpty {
                MarkdownView(text: message.content)
            }
            if message.streaming, let status = message.status {
                ThinkingView(text: status)
                    .transition(.opacity)
            }
            if !message.streaming && !message.failed && !message.content.isEmpty {
                actions
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var actions: some View {
        HStack(spacing: 18) {
            Button {
                UIPasteboard.general.string = SmartUI.strip(message.content)
                copied = true
                Haptics.success()
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { copied = false }
            } label: { Image(systemName: copied ? "checkmark" : "doc.on.doc") }
                .accessibilityLabel("Kopieren")
            Button { speaker.toggle(message.content, id: message.id) } label: {
                Image(systemName: speaker.speakingId == message.id ? "stop.circle" : "speaker.wave.2")
            }
            .accessibilityLabel(speaker.speakingId == message.id ? "Vorlesen stoppen" : "Vorlesen")
            Button {
                vote = true
                chat.feedback(message, up: true)
            } label: { Image(systemName: vote == true ? "hand.thumbsup.fill" : "hand.thumbsup") }
                .accessibilityLabel("Gute Antwort")
            Button {
                vote = false
                chat.feedback(message, up: false)
            } label: { Image(systemName: vote == false ? "hand.thumbsdown.fill" : "hand.thumbsdown") }
                .accessibilityLabel("Schlechte Antwort")
            if isLast {
                Button { chat.regenerate() } label: { Image(systemName: "arrow.clockwise") }
                    .accessibilityLabel("Neu erzeugen")
                    .disabled(chat.busy)
            }
            ShareLink(item: SmartUI.strip(message.content)) { Image(systemName: "square.and.arrow.up") }
                .accessibilityLabel("Teilen")
        }
        .font(.system(size: 15))
        .foregroundStyle(.secondary)
        .buttonStyle(.borderless)
        .padding(.top, 2)
    }
}

/// „Denkt nach …“ mit sanft pulsierendem Punkt.
struct ThinkingView: View {
    let text: String
    @State private var pulse = false

    var body: some View {
        HStack(spacing: 10) {
            Circle()
                .fill(Theme.accent)
                .frame(width: 9, height: 9)
                .scaleEffect(pulse ? 1.25 : 0.75)
                .opacity(pulse ? 1 : 0.5)
                .animation(.easeInOut(duration: 0.7).repeatForever(autoreverses: true), value: pulse)
            Text(text)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(2)
        }
        .onAppear { pulse = true }
    }
}

/// Sichtbare Arbeitsschritte (Websuche, Wetter …), nie Rohgedanken des Modells.
private struct StepsView: View {
    let steps: [String]
    let running: Bool
    @State private var open = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { withAnimation(.snappy) { open.toggle() } } label: {
                HStack(spacing: 8) {
                    Image(systemName: "list.bullet.indent")
                    Text(running ? "Arbeitet …" : "\(steps.count) \(steps.count == 1 ? "Schritt" : "Schritte")")
                    Image(systemName: "chevron.right").font(.caption2.bold()).rotationEffect(.degrees(open ? 90 : 0))
                }
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
            }
            .buttonStyle(.plain)
            if open {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(Array(steps.enumerated()), id: \.offset) { _, step in
                        Label(step, systemImage: "checkmark.circle").font(.footnote).foregroundStyle(.secondary)
                    }
                }
                .padding(.leading, 4)
            }
        }
    }
}

/// Ergebnis eines Connector-Werkzeugs: kompakt, aufklappbar.
struct ToolResultView: View {
    let message: ChatMessage
    @State private var open = false

    private var title: String {
        let parts = (message.toolName ?? "Werkzeug").components(separatedBy: "__")
        return parts.count == 2 ? "\(parts[0].capitalized) · \(parts[1].replacingOccurrences(of: "_", with: " "))" : (message.toolName ?? "Werkzeug")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { withAnimation(.snappy) { open.toggle() } } label: {
                HStack(spacing: 8) {
                    Image(systemName: message.content.hasPrefix("Fehler") ? "exclamationmark.triangle" : "square.stack.3d.up")
                        .foregroundStyle(message.content.hasPrefix("Fehler") ? Color.orange : Theme.accent)
                    Text(message.streaming ? (message.status ?? "Nutzt Werkzeug …") : title)
                        .lineLimit(1)
                    if message.streaming { ProgressView().controlSize(.mini) }
                    Spacer(minLength: 0)
                    if !message.streaming {
                        Image(systemName: "chevron.right").font(.caption2.bold()).rotationEffect(.degrees(open ? 90 : 0))
                    }
                }
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
                .padding(.horizontal, 12)
                .padding(.vertical, 9)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if open {
                ScrollView {
                    Text(message.content)
                        .font(.system(.caption, design: .monospaced))
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 12)
                        .padding(.bottom, 10)
                }
                .frame(maxHeight: 220)
            }
        }
        .background(Theme.codeBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.border))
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
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.border))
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
