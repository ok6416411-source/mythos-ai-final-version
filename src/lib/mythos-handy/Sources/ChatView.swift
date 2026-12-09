// Chat-Bildschirm: Verlauf mit Live-Antwort, Eingabe unten, Chats und Modell oben.
import SwiftUI
import UIKit

struct ChatView: View {
    @EnvironmentObject private var chat: ChatStore
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("mythos.chatDraft") private var draft = ""
    @State private var showChats = false
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 18) {
                        if chat.loadingChat {
                            ProgressView().frame(maxWidth: .infinity).padding(.top, 60)
                        } else if chat.messages.isEmpty {
                            EmptyChatView { text in send(text) }
                        }
                        ForEach(chat.messages) { message in
                            MessageRowView(message: message)
                                .id(message.id)
                        }
                        Color.clear.frame(height: 1).id("bottom")
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 12)
                    .padding(.bottom, 8)
                }
                .scrollDismissesKeyboard(.interactively)
                .background(Theme.background.ignoresSafeArea())
                .onChange(of: chat.messages.last?.content.count) { _ in
                    proxy.scrollTo("bottom", anchor: .bottom)
                }
                .onChange(of: chat.messages.count) { _ in
                    withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo("bottom", anchor: .bottom) }
                }
                .onChange(of: chat.currentId) { _ in
                    DispatchQueue.main.async { proxy.scrollTo("bottom", anchor: .bottom) }
                }
                .onChange(of: focused) { isFocused in
                    if isFocused {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                            withAnimation { proxy.scrollTo("bottom", anchor: .bottom) }
                        }
                    }
                }
            }
            // Einziger Besitzer der Tastatur-Ausweichung: SwiftUI schiebt die Eingabe mit.
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Composer(text: $draft, focused: $focused, busy: chat.busy, onSend: { send(draft) }, onStop: chat.stop)
            }
            .navigationTitle(chat.currentTitle)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button { showChats = true } label: { Image(systemName: "list.bullet") }
                        .accessibilityLabel("Chats")
                }
                ToolbarItem(placement: .principal) {
                    ModelMenu()
                }
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button {
                        chat.newChat()
                        focused = true
                    } label: { Image(systemName: "square.and.pencil") }
                        .accessibilityLabel("Neuer Chat")
                        .disabled(chat.busy)
                }
            }
            .sheet(isPresented: $showChats) {
                ChatsSheet().environmentObject(chat)
            }
            .alert("Hinweis", isPresented: Binding(get: { chat.error != nil }, set: { if !$0 { chat.error = nil } })) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(chat.error ?? "")
            }
        }
        .task { await chat.loadConversations() }
        .onChange(of: scenePhase) { phase in
            if phase == .active { Task { await chat.refreshCurrent(); await chat.loadConversations() } }
        }
    }

    private func send(_ text: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, !chat.busy else { return }
        chat.send(t)
        draft = ""
    }
}

private struct ModelMenu: View {
    @EnvironmentObject private var chat: ChatStore

    var body: some View {
        Menu {
            Picker("Modell", selection: $chat.model) {
                ForEach(modelOptions) { option in
                    Text(option.name + (option.pro ? " · Pro" : "")).tag(option.id)
                }
            }
        } label: {
            HStack(spacing: 4) {
                Text(chat.modelName).font(.headline)
                Image(systemName: "chevron.down").font(.caption2.bold()).foregroundStyle(.secondary)
            }
            .foregroundStyle(.primary)
        }
        .accessibilityLabel("Modell: \(chat.modelName)")
    }
}

struct Composer: View {
    @Binding var text: String
    var focused: FocusState<Bool>.Binding
    let busy: Bool
    let onSend: () -> Void
    let onStop: () -> Void

    private var canSend: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        HStack(alignment: .bottom, spacing: 10) {
            TextField("Nachricht an Mythos", text: $text, axis: .vertical)
                .lineLimit(1...6)
                .focused(focused)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.border))

            Button {
                if busy { onStop() } else { onSend() }
            } label: {
                Image(systemName: busy ? "stop.fill" : "arrow.up")
                    .font(.system(size: busy ? 14 : 17, weight: .bold))
                    .frame(width: 40, height: 40)
                    .foregroundStyle(Theme.onAccent)
                    .background(Circle().fill(busy || canSend ? Theme.accent : Color.secondary.opacity(0.35)))
            }
            .disabled(!busy && !canSend)
            .accessibilityLabel(busy ? "Stoppen" : "Senden")
        }
        .padding(.horizontal, 12)
        .padding(.top, 8)
        .padding(.bottom, 8)
        .background(.bar)
    }
}

struct EmptyChatView: View {
    let onPick: (String) -> Void
    private let ideas = [
        ("cloud.sun", "Wie wird das Wetter morgen?"),
        ("lightbulb", "Erklär mir etwas Spannendes in 3 Sätzen"),
        ("envelope", "Hilf mir, eine kurze E-Mail zu schreiben"),
        ("chevron.left.forwardslash.chevron.right", "Schreib eine Python-Funktion, die Primzahlen findet"),
    ]

    var body: some View {
        VStack(spacing: 20) {
            Image("Logo")
                .resizable()
                .scaledToFit()
                .frame(width: 56, height: 56)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            Text("Wobei kann ich helfen?").font(.title2.bold())
            VStack(spacing: 10) {
                ForEach(ideas.indices, id: \.self) { i in
                    Button { onPick(ideas[i].1) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: ideas[i].0).frame(width: 22).foregroundStyle(Theme.accent)
                            Text(ideas[i].1).multilineTextAlignment(.leading).foregroundStyle(.primary)
                            Spacer(minLength: 0)
                        }
                        .padding(14)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.border))
                    }
                }
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 48)
    }
}

struct MessageRowView: View {
    let message: ChatMessage
    @State private var copied = false

    var body: some View {
        if message.role == .user {
            HStack {
                Spacer(minLength: 48)
                Text(message.content)
                    .textSelection(.enabled)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(Theme.bubble, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            }
            .contextMenu { copyButton }
        } else {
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
                        RoundedRectangle(cornerRadius: 14).fill(Theme.bubble).frame(height: 240).overlay(ProgressView())
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                if message.failed {
                    Label(message.content, systemImage: "exclamationmark.triangle")
                        .foregroundStyle(.red)
                        .font(.subheadline)
                } else if !message.content.isEmpty {
                    MarkdownView(text: message.content)
                }
                if message.streaming, let status = message.status {
                    HStack(spacing: 8) {
                        ProgressView().controlSize(.small)
                        Text(status).font(.subheadline).foregroundStyle(.secondary)
                    }
                    .transition(.opacity)
                }
                if !message.streaming && !message.failed && !message.content.isEmpty {
                    HStack(spacing: 16) {
                        Button {
                            UIPasteboard.general.string = message.content
                            copied = true
                            UINotificationFeedbackGenerator().notificationOccurred(.success)
                            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { copied = false }
                        } label: { Image(systemName: copied ? "checkmark" : "doc.on.doc") }
                            .accessibilityLabel("Kopieren")
                        ShareLink(item: message.content) { Image(systemName: "square.and.arrow.up") }
                            .accessibilityLabel("Teilen")
                    }
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .buttonStyle(.borderless)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var copyButton: some View {
        Button { UIPasteboard.general.string = message.content } label: { Label("Kopieren", systemImage: "doc.on.doc") }
    }
}

/// Sichtbare Arbeitsschritte (Websuche, Wetter …), nie Rohgedanken des Modells.
private struct StepsView: View {
    let steps: [String]
    let running: Bool
    @State private var open = false

    var body: some View {
        DisclosureGroup(isExpanded: $open) {
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(steps.enumerated()), id: \.offset) { _, step in
                    Label(step, systemImage: "checkmark.circle").font(.footnote).foregroundStyle(.secondary)
                }
            }
            .padding(.top, 6)
        } label: {
            Label(running ? "Arbeitet …" : "\(steps.count) \(steps.count == 1 ? "Schritt" : "Schritte")", systemImage: "sparkles")
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
        }
        .tint(.secondary)
    }
}

struct ChatsSheet: View {
    @EnvironmentObject private var chat: ChatStore
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private var filtered: [Conversation] {
        let q = query.trimmingCharacters(in: .whitespaces)
        return q.isEmpty ? chat.conversations : chat.conversations.filter { $0.displayTitle.localizedCaseInsensitiveContains(q) }
    }

    var body: some View {
        NavigationStack {
            List {
                Button {
                    chat.newChat()
                    dismiss()
                } label: {
                    Label("Neuer Chat", systemImage: "square.and.pencil").foregroundStyle(Theme.accent)
                }
                .disabled(chat.busy)
                Section {
                    ForEach(filtered) { conversation in
                        Button {
                            dismiss()
                            Task { await chat.open(conversation.id) }
                        } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(conversation.displayTitle)
                                    .foregroundStyle(.primary)
                                    .fontWeight(conversation.id == chat.currentId ? .semibold : .regular)
                                    .lineLimit(1)
                                if let date = conversation.updatedDate {
                                    Text(date, format: .relative(presentation: .named))
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                        }
                        .disabled(chat.busy)
                        .swipeActions {
                            Button(role: .destructive) {
                                Task { await chat.delete(conversation) }
                            } label: { Label("Löschen", systemImage: "trash") }
                        }
                    }
                } header: {
                    if !chat.conversations.isEmpty { Text("Verlauf") }
                } footer: {
                    if chat.loadingList {
                        ProgressView().frame(maxWidth: .infinity)
                    } else if chat.conversations.isEmpty {
                        Text("Noch keine Chats.")
                    }
                }
            }
            .searchable(text: $query, prompt: "Chats durchsuchen")
            .refreshable { await chat.loadConversations() }
            .navigationTitle("Chats")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            }
        }
        .presentationDetents([.large])
    }
}
