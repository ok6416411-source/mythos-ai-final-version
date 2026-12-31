// Eingabe unten: Glas-Kapsel mit „+“ (Fotos, Kamera, Dateien, Websuche, Grafik, Connectoren), Diktat und Senden/Sprachmodus.
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct Composer: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var connectors: ConnectorStore
    @EnvironmentObject private var nav: Navigator
    @ObservedObject private var skills = SkillStore.shared
    @Binding var text: String
    @Binding var pending: [PendingAttachment]
    /// Schon abgeschickt, wartet nur noch auf den Upload.
    @Binding var waiting: Bool
    var focused: FocusState<Bool>.Binding
    let onSend: () -> Void
    let onVoice: () -> Void

    @StateObject private var dictation = Dictation()
    @State private var dictationBase = ""
    @State private var showPhotos = false
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var showCamera = false
    @State private var showFiles = false
    @State private var showAdd = false
    @State private var afterAdd: AddAction?

    private var hasText: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var uploading: Bool { pending.contains(where: \.uploading) }
    private var slash: [SlashCommand] {
        SlashCommand.matches(for: text) { SlashCommand.own(skills: skills.active, connectors: chat.connectorCommands()) }
    }
    private var canSend: Bool { (hasText || pending.contains(where: \.ready)) && !uploading }

    var body: some View {
        // Wie bei Claude: Anhänge und Schalter stecken im Eingabefeld selbst, nicht als eigener Block darüber.
        VStack(alignment: .leading, spacing: 0) {
            let slash = self.slash
            if !slash.isEmpty {
                SlashListView(items: slash) { c in
                    Haptics.tap()
                    if c.args.isEmpty {
                        text = c.cmd
                        onSend()
                    } else {
                        text = c.cmd + " "
                        focused.wrappedValue = true
                    }
                }
                .padding(.horizontal, 4)
                .padding(.top, 6)
                .transition(.opacity.combined(with: .move(edge: .bottom)))
                Divider().padding(.horizontal, 12)
            }
            if let goal = chat.goal {
                goalChip(goal)
                    .padding(.horizontal, 8)
                    .padding(.top, 8)
                    .transition(.opacity)
            }
            if !pending.isEmpty {
                AttachmentStrip(items: $pending)
                    .padding(.horizontal, 8)
                    .padding(.top, 10)
                    .transition(.opacity.combined(with: .scale(scale: 0.9, anchor: .bottomLeading)))
                if waiting {
                    Text("Geht von selbst raus, sobald der Upload fertig ist. Du kannst weiterschreiben.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 14)
                        .padding(.top, 6)
                        .transition(.opacity)
                }
            }
            if chat.webSearch || !connectors.mutedInChat.isEmpty {
                chips
                    .padding(.top, 8)
                    .transition(.opacity)
            }
            // Oben schreiben, darunter alles zum Antippen: links Plus und Modell, rechts Diktat und Senden.
            VStack(alignment: .leading, spacing: 4) {
                TextField(dictation.listening ? "Ich höre zu …" : "Mythos fragen", text: $text, axis: .vertical)
                    .lineLimit(1...7)
                    .focused(focused)
                    .padding(.horizontal, 14)
                    .padding(.top, 15)
                    .padding(.bottom, 5)
                    .submitLabel(.return)
                    .onChange(of: text) { old, new in
                        guard let cut = Pasted.taken(from: old, to: new) else { return }
                        text = cut.rest
                        var entry = PendingAttachment(name: "\(Pasted.lines(cut.pasted)) Zeilen", mime: "text/plain")
                        entry.pasted = cut.pasted
                        pending.append(entry)
                        Haptics.select()
                    }
                HStack(spacing: 4) {
                    plusButton
                    modelMenu
                    Spacer(minLength: 4)
                    micButton
                    actionButton
                }
                .padding(.horizontal, 3)
                .padding(.bottom, 7)
            }
        }
        .padding(.horizontal, 4)
        .glass(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .padding(.horizontal, 12)
        .padding(.top, 6)
        .padding(.bottom, 6)
        .animation(.snappy(duration: 0.22), value: pending.count)
        .animation(.snappy(duration: 0.22), value: chat.webSearch)
        .animation(.snappy(duration: 0.2), value: slash.count)
        .animation(.snappy(duration: 0.2), value: chat.goal)
        .onAppear { if Demo.on && Demo.screen == "add" { showAdd = true } }
        .sheet(isPresented: $showAdd, onDismiss: runAfterAdd) {
            AddSheet(text: $text) { action in
                afterAdd = action
                showAdd = false
            }
            .environmentObject(chat)
            .environmentObject(connectors)
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
            .presentationCornerRadius(34)
            .presentationBackground(Theme.background)
            .toggleStyle(SwitchToggleStyle(tint: Theme.toggle))
        }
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
        // Aus anderen Apps geteilte Dateien landen direkt als Anhang im Eingabefeld.
        .onReceive(Inbox.shared.$files.filter { !$0.isEmpty }.receive(on: RunLoop.main)) { urls in
            guard !Inbox.shared.files.isEmpty else { return }
            Inbox.shared.files = []
            urls.prefix(6).forEach(addFile)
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

    private var plusButton: some View {
        Button {
            Haptics.tap()
            focused.wrappedValue = false
            showAdd = true
        } label: {
            Image(systemName: "plus")
                .font(.system(size: 20, weight: .regular))
                .foregroundStyle(.primary)
                .frame(width: 40, height: 40)
                .contentShape(Circle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel("Hinzufügen")
    }

    /// Das Modell steht dort, wo man schreibt – mit eigenem Zeichen und Namen.
    private var modelMenu: some View {
        Menu {
            Picker("Modell", selection: $chat.model) {
                ForEach(modelOptions) { option in
                    Label {
                        Text(option.name + (option.pro ? " · Pro" : ""))
                        Text(option.note)
                    } icon: { ModelLogo.image(option.family) }
                    .tag(option.id)
                }
            }
        } label: {
            HStack(spacing: 6) {
                ModelLogo(family: chat.modelFamily, size: 16)
                Text(chat.modelName).font(.subheadline.weight(.medium)).lineLimit(1)
                Image(systemName: "chevron.down").font(.system(size: 9, weight: .bold)).foregroundStyle(.secondary)
            }
            .foregroundStyle(.primary)
            .padding(.horizontal, 10)
            .frame(height: 40)
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Modell: \(chat.modelName)")
    }

    /// Erst wenn das Blatt zu ist, Kamera/Fotos/Dateien öffnen (zwei Fenster gleichzeitig mag iOS nicht).
    private func runAfterAdd() {
        guard let action = afterAdd else { return }
        afterAdd = nil
        switch action {
        case .camera: showCamera = true
        case .photos: showPhotos = true
        case .files: showFiles = true
        case .grafik:
            if !text.hasPrefix("/image") { text = "/image " + text }
            focused.wrappedValue = true
        case .connectors: nav.sheet = .connectors
        }
    }

    private func goalStatus(_ goal: ChatStore.Goal) -> String {
        if goal.auto {
            switch goal.status {
            case .running: return "Arbeitet selbstständig · Schritt \(goal.step)"
            case .done: return "Fertig nach \(goal.step) Schritten"
            case .stopped: return "Gestoppt"
            case .limit: return "Pause nach \(goal.step) Schritten – schreib „weiter“"
            }
        }
        if goal.stuck { return "Pause nach \(goal.step) Schritten: kam nicht mehr voran" }
        return goal.status == .running ? "Schritt \(goal.step) von höchstens \(ChatStore.goalMaxSteps)" : "Ziel \(goal.status.rawValue)"
    }

    /// /goal-Anzeige: Ziel, Schritt und Stopp – wie die Ziel-Leiste im Web.
    private func goalChip(_ goal: ChatStore.Goal) -> some View {
        HStack(spacing: 8) {
            Image(systemName: goal.status == .done ? "checkmark.seal.fill" : "target")
                .foregroundStyle(Theme.accent)
            VStack(alignment: .leading, spacing: 0) {
                Text(goal.text).font(.footnote.weight(.semibold)).lineLimit(1)
                Text(goalStatus(goal))
                    .font(.caption2).foregroundStyle(.secondary)
            }
            Spacer(minLength: 4)
            Button {
                if goal.status == .running { chat.stopGoal() } else { chat.goal = nil }
            } label: {
                Text(goal.status == .running ? "Stopp" : "Ausblenden").font(.caption.weight(.semibold))
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Theme.selected, in: Capsule())
            }
            .buttonStyle(PressStyle())
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(Theme.accent.opacity(0.1), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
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
                .frame(width: 40, height: 40)
                .scaleEffect(dictation.listening ? 1 + CGFloat(dictation.level) * 0.25 : 1)
                .animation(.easeOut(duration: 0.1), value: dictation.level)
        }
        .accessibilityLabel(dictation.listening ? "Diktat beenden" : "Diktieren")
    }

    @ViewBuilder
    private var actionButton: some View {
        if chat.busy, !canSend, !uploading {
            circle("stop.fill", size: 14, filled: true, label: "Stoppen") { chat.stop() }
        } else if canSend || uploading {
            // Während des Uploads schon abschicken: Die Nachricht wartet, nochmal antippen hält sie zurück.
            circle(waiting ? "clock" : "arrow.up", size: 17, filled: !waiting, label: waiting ? "Wartet auf den Upload. Antippen zum Zurückhalten" : "Senden") {
                dictation.stop()
                if waiting { waiting = false } else { onSend() }
            }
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
                .frame(width: 40, height: 40)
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
                    try await sendVideo(movie.url, id: id, name: "video")
                } else {
                    guard let data = try await item.loadTransferable(type: Data.self),
                          let small = await Uploader.shrink(data) else { throw APIError(message: "Bild nicht lesbar.") }
                    set(id) { $0.preview = Uploader.thumbnail(small.image) }
                    let uploaded = try await Uploader.upload(small.jpeg, name: "bild.jpg", mime: "image/jpeg", progress: progress(id))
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
                let uploaded = try await Uploader.upload(jpeg, name: name, mime: "image/jpeg", progress: progress(id))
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
                if mime.hasPrefix("video/") {
                    try await sendVideo(url, id: id, name: url.deletingPathExtension().lastPathComponent)
                    return
                }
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
                let uploaded = try await Uploader.upload(data, name: name, mime: type, progress: progress(id))
                set(id) { $0.uploaded = uploaded }
            } catch {
                set(id) { $0.failed = error.localizedDescription }
                chat.error = (error as? APIError)?.message ?? "Datei konnte nicht gelesen werden."
            }
        }
    }

    /// Video verkleinern und hochladen; nebenher entstehen Vorschau und Standbilder.
    private func sendVideo(_ url: URL, id: UUID, name: String) async throws {
        let stills = Task { () -> String? in
            guard let shots = await Uploader.stills(url) else { return nil }
            set(id) { $0.preview = Uploader.thumbnail(shots.first) }
            return try? await Uploader.upload(shots.sheet, name: "standbilder.jpg", mime: "image/jpeg").url
        }
        let file = await Uploader.shrinkVideo(url)
        defer { if file != url { try? FileManager.default.removeItem(at: file) } }
        let ext = file.pathExtension.lowercased()
        let mime = ext == "mov" || ext.isEmpty ? "video/quicktime" : Uploader.mime(for: file)
        let data = try Data(contentsOf: file, options: .mappedIfSafe)
        let full = "\(name).\(ext.isEmpty ? "mov" : ext)"
        var uploaded = try await Uploader.upload(data, name: full, mime: mime, progress: progress(id))
        uploaded.stills = await stills.value
        set(id) { $0.uploaded = uploaded; $0.mime = mime; $0.name = full }
    }

    private func progress(_ id: UUID) -> (Double) -> Void {
        { share in DispatchQueue.main.async { set(id) { $0.progress = share } } }
    }

    private func set(_ id: UUID, _ change: (inout PendingAttachment) -> Void) {
        guard let i = pending.firstIndex(where: { $0.id == id }) else { return }
        change(&pending[i])
    }
}

enum AddAction { case camera, photos, files, grafik, connectors }

/// Blatt hinter dem „+“ wie bei Claude: Kamera, Fotos, Dateien als große Kacheln, darunter Websuche,
/// Bilder und die Connectoren mit Logo und Schalter. Der Chat bleibt dahinter sichtbar.
struct AddSheet: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var connectors: ConnectorStore
    @Binding var text: String
    let done: (AddAction?) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                HStack(spacing: 10) {
                    tile("Kamera", "camera") { done(.camera) }
                    tile("Fotos", "photo.on.rectangle") { done(.photos) }
                    tile("Dateien", "paperclip") { done(.files) }
                }

                VStack(spacing: 0) {
                    Toggle(isOn: $chat.webSearch) {
                        row("Websuche", "globe", detail: "Aktuelle Infos aus dem Internet")
                    }
                    .padding(.vertical, 10)
                    Divider().padding(.leading, 44)
                    Button { done(.grafik) } label: {
                        row("Bild erstellen", "photo.artframe", detail: "Beschreib es – oder häng ein Foto an, um es zu ändern")
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .padding(.vertical, 10)
                }
                .padding(.horizontal, 16)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))

                VStack(alignment: .leading, spacing: 10) {
                    Text("Connectoren").font(.footnote.weight(.semibold)).foregroundStyle(.secondary).padding(.leading, 6)
                    VStack(spacing: 0) {
                        ForEach(connectors.items) { c in
                            Toggle(isOn: Binding(
                                get: { c.enabled && !connectors.mutedInChat.contains(c.url) },
                                set: { on in
                                    Haptics.tap()
                                    if !c.enabled { Task { await connectors.setEnabled(c.url, true) } }
                                    if on { connectors.mutedInChat.remove(c.url) } else { connectors.mutedInChat.insert(c.url) }
                                }
                            )) {
                                HStack(spacing: 12) {
                                    ConnectorLogo(connector: c, size: 30)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(c.name).font(.body)
                                        Text(c.statusText).font(.caption)
                                            .foregroundStyle(c.status == .needsLogin ? .orange : .secondary)
                                    }
                                }
                            }
                            .padding(.vertical, 9)
                            Divider().padding(.leading, 42)
                        }
                        Button { done(.connectors) } label: {
                            HStack(spacing: 12) {
                                Image(systemName: connectors.items.isEmpty ? "plus.circle.fill" : "slider.horizontal.3")
                                    .font(.title3)
                                    .foregroundStyle(Theme.accent)
                                    .frame(width: 30)
                                Text(connectors.items.isEmpty ? "Connector hinzufügen" : "Connectoren verwalten")
                                Spacer()
                                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .padding(.vertical, 12)
                    }
                    .padding(.horizontal, 16)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
            }
            .padding(.horizontal, 18)
            .padding(.top, 26)
            .padding(.bottom, 20)
        }
        .scrollBounceBehavior(.basedOnSize)
    }

    private func tile(_ title: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 8) {
                Image(systemName: icon).font(.system(size: 22, weight: .medium))
                Text(title).font(.subheadline.weight(.medium))
            }
            .foregroundStyle(.primary)
            .frame(maxWidth: .infinity)
            .frame(height: 86)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }

    private func row(_ title: String, _ icon: String, detail: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(.title3).foregroundStyle(Theme.accent).frame(width: 30)
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.body)
                Text(detail).font(.caption).foregroundStyle(.secondary)
            }
        }
    }
}
