// Speichern und Links aus Seiten, die Mythos gebaut hat: Filme (MP4), CSV-Listen und Sicherungen kommen als echte Datei
// ins Teilen-Menü (Fotos, Dateien, AirDrop …), fremde Links öffnen in Safari statt die Seite zu verlassen.
import SwiftUI
import UIKit
import WebKit

struct SavedFile: Identifiable {
    let url: URL
    var id: String { url.path }
}

final class PageSave: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    static let name = "mythosSave"
    /// Wird vor jeder Seite geladen. Große Filme kommen in Stücken, damit der Speicher nicht vollläuft.
    static let script = """
    window.mythosSave=function(blob,name){var id=Date.now()+'-'+Math.random().toString(36).slice(2,8),step=3145728,n=blob.size;\
    function part(i){return new Promise(function(ok,no){var f=new FileReader();f.onerror=function(){no(f.error)};\
    f.onload=function(){try{webkit.messageHandlers.mythosSave.postMessage({id:id,name:String(name||'datei'),part:String(f.result).split(',')[1]||'',last:i+step>=n});ok()}catch(e){no(e)}};\
    f.readAsDataURL(blob.slice(i,i+step))}).then(function(){if(i+step<n)return new Promise(function(r){setTimeout(r,0)}).then(function(){return part(i+step)})})}\
    return part(0)};
    """

    /// Fertige Datei (auf dem Hauptthread).
    var done: ((SavedFile) -> Void)?
    private var open: [String: (url: URL, handle: FileHandle)] = [:]

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let m = message.body as? [String: Any], let id = m["id"] as? String, let part = m["part"] as? String,
              let data = Data(base64Encoded: part) else { return }
        if open[id] == nil {
            let raw = ((m["name"] as? String) ?? "datei") as NSString
            let clean = raw.lastPathComponent.replacingOccurrences(of: ":", with: "-")
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent("mythos-gespeichert/\(UUID().uuidString)", isDirectory: true)
            let url = folder.appendingPathComponent(clean.isEmpty || clean == "/" ? "datei" : String(clean.suffix(80)))
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            FileManager.default.createFile(atPath: url.path, contents: nil)
            guard let handle = try? FileHandle(forWritingTo: url) else { return }
            open[id] = (url, handle)
        }
        guard let file = open[id] else { return }
        do { try file.handle.write(contentsOf: data) } catch { try? file.handle.close(); open[id] = nil; return }
        guard (m["last"] as? Bool) == true else { return }
        try? file.handle.close()
        open[id] = nil
        done?(SavedFile(url: file.url))
    }

    // MARK: Links

    private static func outside(_ url: URL?) -> URL? {
        guard let url, let scheme = url.scheme?.lowercased() else { return nil }
        if ["mailto", "tel", "sms", "facetime", "maps"].contains(scheme) { return url }
        guard scheme == "https" || scheme == "http", let host = url.host?.lowercased(), !host.hasSuffix("mythos.local") else { return nil }
        return url
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Nur echte Klicks verlassen die App; eingebettete Rahmen (Karten, Videos) dürfen laden.
        if action.navigationType == .linkActivated, let url = Self.outside(action.request.url) {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = Self.outside(action.request.url) { UIApplication.shared.open(url) }
        return nil
    }
}

/// Unter einer fertigen Website: Dienste, die ihr helfen (Login, Zahlungen, eigene Adresse). Ein Tipp verbindet oder richtet ein.
struct SiteServicesCard: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var connectors: ConnectorStore
    let ask: String
    let answer: String
    @State private var gone = false
    @State private var busy: String?

    @State private var items: [Kit.SiteService] = []
    private var connected: [String] { connectors.items.filter { $0.enabled }.map { $0.name } }

    var body: some View {
        content.task(id: connected) { items = Kit.siteServices(ask, connected: connected, html: answer) }
    }

    @ViewBuilder private var content: some View {
        if items.isEmpty || gone { Color.clear.frame(height: 0) } else {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text("Passt zu deiner Website").font(.caption).foregroundStyle(.secondary)
                    Spacer()
                    Button { withAnimation(.snappy) { gone = true } } label: {
                        Image(systemName: "xmark").font(.caption.weight(.semibold)).foregroundStyle(.secondary).frame(width: 32, height: 32)
                    }
                    .accessibilityLabel("Vorschläge ausblenden")
                }
                .padding(.leading, 14).padding(.trailing, 4)
                ForEach(items) { s in
                    Divider()
                    HStack(spacing: 12) {
                        if let entry = CatalogEntry.all.first(where: { $0.id == s.id }) { ConnectorLogo(url: entry.url, name: entry.name, size: 32) }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(s.name).font(.subheadline.weight(.medium))
                            Text(s.why).font(.caption).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                        }
                        Spacer(minLength: 4)
                        Button { tap(s) } label: {
                            Group {
                                if busy == s.id { ProgressView() } else { Text(s.connected ? "Einrichten" : "Verbinden") }
                            }
                            .font(.footnote.weight(.semibold))
                            .padding(.horizontal, 12).padding(.vertical, 8)
                            .foregroundStyle(Theme.onAccent)
                            .background(Theme.accent, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                        .disabled(busy != nil || chat.busy)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 10)
                }
            }
            .background(Theme.bubble, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
        }
    }

    private func tap(_ s: Kit.SiteService) {
        Haptics.tap()
        if s.connected { chat.send(s.ask, display: s.name + " einrichten"); return }
        guard let entry = CatalogEntry.all.first(where: { $0.id == s.id }) else { return }
        busy = s.id
        Task {
            _ = await connectors.add(url: entry.url, name: entry.name, apiKey: "")
            busy = nil
        }
    }
}
