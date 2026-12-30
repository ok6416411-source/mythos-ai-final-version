// Neue Version der App: Die Website nennt die aktuelle Nummer (/ios/apps.json, zugleich Quelle für AltStore und SideStore).
// Installieren muss das Installationsprogramm, denn Apple erlaubt einer App nicht, sich selbst auszutauschen.
import SwiftUI

@MainActor
final class Updater: ObservableObject {
    static let shared = Updater()
    struct Release: Equatable { let version: String; let notes: String; let url: URL }

    @Published private(set) var release: Release?
    @Published var asking = false
    private var checked = Date.distantPast

    static var current: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0" }

    /// Beim Öffnen nachsehen, höchstens alle drei Stunden. Jede Version meldet sich nur einmal, danach steht sie in den Einstellungen.
    func check(force: Bool = false) async {
        guard !Demo.on, force || Date().timeIntervalSince(checked) > 3 * 3600 else { return }
        checked = Date()
        var request = URLRequest(url: Config.page("/ios/apps.json"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        guard let (data, _) = try? await URLSession.shared.data(for: request),
              let root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let app = (root["apps"] as? [[String: Any]])?.first,
              let newest = (app["versions"] as? [[String: Any]])?.first,
              let version = newest["version"] as? String,
              let url = (newest["downloadURL"] as? String).flatMap({ URL(string: $0) }), url.host == Config.site.host else { return }
        guard version.compare(Self.current, options: .numeric) == .orderedDescending else { release = nil; return }
        release = Release(version: version, notes: newest["localizedDescription"] as? String ?? "", url: url)
        if UserDefaults.standard.string(forKey: "mythos.update.seen") != version {
            UserDefaults.standard.set(version, forKey: "mythos.update.seen")
            asking = true
        }
    }

    /// An SideStore oder AltStore übergeben; ist keins davon da, lädt der Browser die Datei.
    func install() {
        guard let release else { return }
        let address = release.url.absoluteString.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        open([URL(string: "sidestore://install?url=" + address), URL(string: "altstore://install?url=" + address), release.url].compactMap { $0 })
    }

    private func open(_ urls: [URL]) {
        guard let first = urls.first else { return }
        UIApplication.shared.open(first) { done in
            if !done { Task { @MainActor in self.open(Array(urls.dropFirst())) } }
        }
    }
}

/// Fragt einmal je Version, ob installiert werden soll.
struct UpdateNotice: ViewModifier {
    @ObservedObject private var updater = Updater.shared
    @Environment(\.scenePhase) private var phase

    func body(content: Content) -> some View {
        content
            .task { await updater.check() }
            .onChange(of: phase) { _, now in if now == .active { Task { await updater.check() } } }
            .alert("Neue Version \(updater.release?.version ?? "")", isPresented: $updater.asking) {
                Button("Installieren") { updater.install() }
                Button("Später", role: .cancel) {}
            } message: { Text(updater.release?.notes ?? "") }
    }
}
