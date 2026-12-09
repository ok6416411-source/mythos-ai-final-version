// Eingabe unten: Glas-Kapsel mit „+“ (Fotos, Kamera, Dateien, Websuche, Grafik, Connectoren), Diktat und Senden/Sprachmodus.
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct Composer: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var connectors: ConnectorStore
    @EnvironmentObject private var nav: Navigator
    @Binding var text: String
    @Binding var pending: [PendingAttachment]
    var focused: FocusState<Bool>.Binding
    let onSend: () -> Void
    let onVoice: () -> Void

    @StateObject private var dictation = Dictation()
    @State private var dictationBase = ""
    @State private var showPhotos = false
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var showCamera = false
    @State private var showFiles = false

    private var hasText: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var uploading: Bool { pending.contains { !$0.ready && $0.failed == nil } }
    private var canSend: Bool { (hasText || pending.contains(where: \.ready)) && !uploading }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if !pending.isEmpty {
                AttachmentStrip(items: $pending)
                    .padding(.horizontal, 10)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
            if chat.webSearch || !connectors.mutedInChat.isEmpty {
                chips.transition(.opacity)
            }
            HStack(alignment: .bottom, spacing: 8) {
                plusMenu
                    .padding(.bottom, 4)
                TextField(dictation.listening ? "Ich höre zu …" : "Mythos fragen", text: $text, axis: .vertical)
                    .lineLimit(1...7)
                    .focused(focused)
                    .padding(.vertical, 13)
                    .submitLabel(.return)
                micButton
                    .padding(.bottom, 4)
                actionButton
                    .padding(.bottom, 4)
            }
            .padding(.leading, 4)
            .padding(.trailing, 4)
            .glass(RoundedRectangle(cornerRadius: 28, style: .continuous))
        }
        .padding(.horizontal, 12)
        .padding(.top, 6)
        .padding(.bottom, 6)
        .animation(.snappy(duration: 0.22), value: pending.count)
        .animation(.snappy(duration: 0.22), value: chat.webSearch)
        .photosPicker(isPresented: $showPhotos, selection: $photoItems, maxSelectionCount: 6, matching: .any(of: [.images, .videos]))
        .onChange(of: photoItems) { _, items in
            guard !items.isEmpty else { return }
            photoItems = []
            for item in items { addPhoto(item) }
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker { image in addImage(image, name: "foto.jpg") }.ignoresSafeArea()
        }
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in
            if case .success(let urls) = result { urls.prefix(6).forEach(addFile) }
        }
        .onChange(of: dictation.text) { _, spoken in
            guard dictation.listening else { return }
            text = dictationBase.isEmpty ? spoken : dictationBase + " " + spoken
        }
        .alert("Diktat", isPresented: Binding(get: { dictation.problem != nil }, set: { if !$0 { dictation.problem = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(dictation.problem ?? "") }
    }

    // MARK: Teile

    private var plusMenu: some View {
        Menu {
            Section {
                Button { showCamera = true } label: { Label("Kamera", systemImage: "camera") }
                Button { showPhotos = true } label: { Label("Fotos", systemImage: "photo.on.rectangle") }
                Button { showFiles = true } label: { Label("Dateien", systemImage: "paperclip") }
            }
            Section {
                Toggle(isOn: $chat.webSearch) { Label("Websuche", systemImage: "globe") }
                Button {
                    if !text.hasPrefix("/grafik") { text = "/grafik " + text }
                    focused.wrappedValue = true
                } label: { Label("Grafik erstellen", systemImage: "paintpalette") }
            }
            Section("Connectoren") {
                ForEach(connectors.items) { c in
                    Toggle(isOn: Binding(
                        get: { c.enabled && !connectors.mutedInChat.contains(c.url) },
                        set: { on in
                            if !c.enabled { Task { await connectors.setEnabled(c.url, true) } }
                            if on { connectors.mutedInChat.remove(c.url) } else { connectors.mutedInChat.insert(c.url) }
                        }
                    )) {
                        Label(c.name + (c.status == .needsLogin ? " – Anmeldung nötig" : ""), systemImage: c.status == .needsLogin ? "exclamationmark.circle" : "square.stack.3d.up")
                    }
                }
                Button { nav.sheet = .connectors } label: {
                    Label(connectors.items.isEmpty ? "Connector hinzufügen" : "Connectoren verwalten", systemImage: "plus.circle")
                }
            }
        } label: {
            Image(systemName: "plus")
                .font(.system(size: 19, weight: .medium))
                .foregroundStyle(.primary)
                .frame(width: 42, height: 42)
                .background(Theme.selected, in: Circle())
                .contentShape(Circle())
        }
        .accessibilityLabel("Hinzufügen")
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                if chat.webSearch {
                    chip("Websuche", "globe") { chat.webSearch = false }
                }
                if !connectors.mutedInChat.isEmpty {
                    chip("\(connectors.mutedInChat.count) Connector\(connectors.mutedInChat.count == 1 ? "" : "en") aus", "square.stack.3d.up.slash") {
                        connectors.mutedInChat = []
                    }
                }
            }
            .padding(.horizontal, 6)
        }
    }

    private func chip(_ title: String, _ icon: String, remove: @escaping () -> Void) -> some View {
        Button(action: remove) {
            HStack(spacing: 6) {
                Image(systemName: icon)
                Text(title)
                Image(systemName: "xmark").font(.caption2.bold())
            }
            .font(.footnote.weight(.medium))
            .foregroundStyle(Theme.accent)
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(Theme.accent.opacity(0.14), in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private var micButton: some View {
        Button {
            if dictation.listening {
                dictation.stop()
            } else {
                dictationBase = text.trimmingCharacters(in: .whitespaces)
                Haptics.tap()
                Task { await dictation.start() }
            }
        } label: {
            Image(systemName: dictation.listening ? "mic.fill" : "mic")
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(dictation.listening ? Theme.accent : .secondary)
                .frame(width: 38, height: 42)
                .scaleEffect(dictation.listening ? 1 + CGFloat(dictation.level) * 0.25 : 1)
                .animation(.easeOut(duration: 0.1), value: dictation.level)
        }
        .accessibilityLabel(dictation.listening ? "Diktat beenden" : "Diktieren")
    }

    @ViewBuilder
    private var actionButton: some View {
        if chat.busy {
            circle("stop.fill", size: 14, filled: true, label: "Stoppen") { chat.stop() }
        } else if canSend || uploading {
            circle("arrow.up", size: 17, filled: canSend, label: "Senden") {
                dictation.stop()
                onSend()
            }
            .overlay { if uploading { ProgressView().tint(Theme.onAccent) } }
            .disabled(!canSend)
        } else {
            circle("waveform", size: 17, filled: true, label: "Sprachmodus") {
                dictation.stop()
                onVoice()
            }
        }
    }

    private func circle(_ icon: String, size: CGFloat, filled: Bool, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.system(size: size, weight: .bold))
                .foregroundStyle(filled ? Theme.onAccent : .secondary)
                .frame(width: 42, height: 42)
                .background(Circle().fill(filled ? Theme.accent : Theme.selected))
                .contentTransition(.symbolEffect(.replace))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(label)
    }

    // MARK: Anhänge laden

    private func addPhoto(_ item: PhotosPickerItem) {
        let isVideo = item.supportedContentTypes.contains { $0.conforms(to: .movie) }
        let entry = PendingAttachment(name: isVideo ? "video.mov" : "bild.jpg", mime: isVideo ? "video/quicktime" : "image/jpeg")
        pending.append(entry)
        let id = entry.id
        Task {
            do {
                if isVideo {
                    guard let movie = try await item.loadTransferable(type: PickedMovie.self) else { throw APIError(message: "Video nicht lesbar.") }
                    defer { try? FileManager.default.removeItem(at: movie.url) }
                    let ext = movie.url.pathExtension.lowercased()
                    let mime = ext == "mp4" ? "video/mp4" : "video/quicktime"
                    let data = try Data(contentsOf: movie.url, options: .mappedIfSafe)
                    let name = "video.\(ext.isEmpty ? "mov" : ext)"
                    let uploaded = try await Uploader.upload(data, name: name, mime: mime)
                    set(id) { $0.uploaded = uploaded; $0.mime = mime; $0.name = name }
                } else {
                    guard let data = try await item.loadTransferable(type: Data.self), let image = UIImage(data: data),
                          let jpeg = Uploader.jpeg(image) else { throw APIError(message: "Bild nicht lesbar.") }
                    set(id) { $0.preview = Uploader.thumbnail(image) }
                    let uploaded = try await Uploader.upload(jpeg, name: "bild.jpg", mime: "image/jpeg")
                    set(id) { $0.uploaded = uploaded }
                }
            } catch {
                set(id) { $0.failed = error.localizedDescription }
                chat.error = error.localizedDescription
            }
        }
    }

    private func addImage(_ image: UIImage, name: String) {
        var entry = PendingAttachment(name: name, mime: "image/jpeg")
        entry.preview = Uploader.thumbnail(image)
        pending.append(entry)
        let id = entry.id
        Task {
            do {
                guard let jpeg = Uploader.jpeg(image) else { throw APIError(message: "Foto nicht lesbar.") }
                let uploaded = try await Uploader.upload(jpeg, name: name, mime: "image/jpeg")
                set(id) { $0.uploaded = uploaded }
            } catch {
                set(id) { $0.failed = error.localizedDescription }
                chat.error = error.localizedDescription
            }
        }
    }

    private func addFile(_ url: URL) {
        let mime = Uploader.mime(for: url)
        let entry = PendingAttachment(name: url.lastPathComponent, mime: mime)
        pending.append(entry)
        let id = entry.id
        Task {
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            do {
                var data = try Data(contentsOf: url, options: .mappedIfSafe)
                var name = url.lastPathComponent
                var type = mime
                if mime.hasPrefix("image/"), let image = UIImage(data: data) {
                    set(id) { $0.preview = Uploader.thumbnail(image) }
                    if !["image/gif", "image/svg+xml"].contains(mime), let jpeg = Uploader.jpeg(image) {
                        data = jpeg
                        type = "image/jpeg"
                        name = (name as NSString).deletingPathExtension + ".jpg"
                    }
                }
                let uploaded = try await Uploader.upload(data, name: name, mime: type)
                set(id) { $0.uploaded = uploaded }
            } catch {
                set(id) { $0.failed = error.localizedDescription }
                chat.error = (error as? APIError)?.message ?? "Datei konnte nicht gelesen werden."
            }
        }
    }

    private func set(_ id: UUID, _ change: (inout PendingAttachment) -> Void) {
        guard let i = pending.firstIndex(where: { $0.id == id }) else { return }
        change(&pending[i])
    }
}
