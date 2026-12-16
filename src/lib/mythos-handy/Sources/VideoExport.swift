// „Als Video“: HTML-Animation von Mythos als MP4 (1080p, mit Mythos-Stimme) rendern lassen.
// Gerendert wird auf dem Server (GitHub Actions über die Funktion render-video); die App startet den Auftrag,
// zeigt den Fortschritt und bietet das fertige Video zum Sichern/Teilen an.
import SwiftUI

@MainActor
final class VideoExport: ObservableObject {
    enum State: Equatable { case idle, working(String, Double), failed(String) }
    @Published var state: State = .idle
    @Published var file: SharedURL?
    private var task: Task<Void, Never>?

    var busy: Bool { if case .working = state { return true }; return false }

    func start(html: String, title: String) {
        guard !busy else { return }
        Haptics.select()
        state = .working("Video wird vorbereitet …", 0)
        task = Task { await run(html: html, title: title) }
    }

    func cancel() { task?.cancel(); task = nil; state = .idle }

    private func run(html: String, title: String) async {
        do {
            let voice = MythosVoice.selected == MythosVoice.system ? "" : MythosVoice.selected
            let started = try await Backend.shared.call("render-video", ["action": "start", "html": html, "title": title, "voice": voice], timeout: 45)
            guard let id = started["id"] as? String else { throw APIError(message: "Auftrag wurde nicht angenommen.") }
            let begin = Date()
            while !Task.isCancelled {
                try await Task.sleep(nanoseconds: 4_000_000_000)
                let s = try await Backend.shared.call("render-video", ["action": "status", "id": id])
                let status = s["status"] as? String ?? ""
                if status == "done", let link = s["url"] as? String, let url = URL(string: link) {
                    state = .working("Video wird geladen …", 1)
                    let (tmp, _) = try await URLSession.shared.download(from: url)
                    let name = (title.replacingOccurrences(of: "/", with: "-").trimmingCharacters(in: .whitespaces).isEmpty ? "mythos-video" : title) + ".mp4"
                    let dest = FileManager.default.temporaryDirectory.appendingPathComponent(name)
                    try? FileManager.default.removeItem(at: dest)
                    try FileManager.default.moveItem(at: tmp, to: dest)
                    state = .idle
                    Haptics.success()
                    file = SharedURL(url: dest)
                    return
                }
                if status == "error" { throw APIError(message: s["error"] as? String ?? "Rendern fehlgeschlagen.") }
                let p = (s["progress"] as? NSNumber)?.doubleValue ?? 0
                state = .working(status == "queued" ? "Warte auf den Video-Renderer …" : "Video wird aufgenommen …", p)
                if Date().timeIntervalSince(begin) > 25 * 60 { throw APIError(message: "Das dauert ungewöhnlich lange. Bitte später erneut versuchen.") }
            }
        } catch is CancellationError {
            state = .idle
        } catch {
            state = .failed((error as? APIError)?.message ?? error.localizedDescription)
        }
    }
}

/// Fortschritts-Kapsel über dem Player.
struct VideoExportBadge: View {
    @ObservedObject var export: VideoExport

    var body: some View {
        switch export.state {
        case .idle: EmptyView()
        case let .working(text, progress):
            HStack(spacing: 10) {
                ProgressView().tint(.white)
                VStack(alignment: .leading, spacing: 2) {
                    Text(text).font(.footnote.weight(.semibold))
                    Text(progress > 0.02 && progress < 1 ? "\(Int(progress * 100)) % · 1080p mit Mythos-Stimme" : "1080p mit Mythos-Stimme · dauert 1–3 Minuten")
                        .font(.caption2).foregroundStyle(.white.opacity(0.7))
                }
                Spacer(minLength: 0)
                Button("Abbrechen") { export.cancel() }.font(.caption.weight(.semibold))
            }
            .foregroundStyle(.white)
            .padding(12)
            .glass(RoundedRectangle(cornerRadius: 16, style: .continuous))
        case let .failed(message):
            Button { export.state = .idle } label: {
                Label(message, systemImage: "exclamationmark.triangle.fill")
                    .font(.caption).lineLimit(3)
                    .padding(10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(.red.opacity(0.88), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .foregroundStyle(.white)
            }
        }
    }
}
