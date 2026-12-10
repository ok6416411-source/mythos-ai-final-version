// /image: echte Pixelbilder (PNG oder P6/.ppm) aus Mythos' Zeichen-Code – wie auf der Website und in Mythos Code.
// Eine Text-KI kann 1024×1024 Pixel nicht Zahl für Zahl ausgeben (≈ 3 Mio. Werte), deshalb schreibt Mythos das Bild
// als SVG-Code und das iPhone rechnet daraus das Pixelbild in voller Größe. Größe, Auftrag und P6-Format kommen aus
// derselben smartui.js (MythosPixel) wie im Web, damit überall dasselbe Ergebnis entsteht.
import JavaScriptCore
import SwiftUI
import UIKit
import WebKit

enum PixelImage {
    enum Kind: String { case png, ppm }

    private static let context: JSContext? = {
        guard !SmartUI.script.isEmpty, let ctx = JSContext() else { return nil }
        ctx.evaluateScript(SmartUI.script)
        return ctx
    }()

    /// `/image …`, `/bild …`: Auftrag für ein Pixelbild in fester Größe (1024×1024, „hd“ 1920×1080) – sonst nil.
    static func prompt(for text: String) -> String? {
        guard let pixel = context?.objectForKeyedSubscript("MythosPixel"), !pixel.isUndefined,
              let cmd = pixel.invokeMethod("command", withArguments: [text]), cmd.isObject,
              let motif = cmd.objectForKeyedSubscript("motif")?.toString(), !motif.isEmpty else { return nil }
        let w = cmd.objectForKeyedSubscript("w")?.toInt32() ?? 1024
        let h = cmd.objectForKeyedSubscript("h")?.toInt32() ?? 1024
        return pixel.invokeMethod("prompt", withArguments: [motif, w, h])?.toString()
    }

    /// Pixelgröße, in der eine Grafik gespeichert wird.
    static func size(of svg: String) -> (w: Int, h: Int) {
        guard let s = context?.objectForKeyedSubscript("MythosPixel")?.invokeMethod("size", withArguments: [svg]), s.isObject else { return (1024, 1024) }
        return (Int(s.objectForKeyedSubscript("w")?.toInt32() ?? 1024), Int(s.objectForKeyedSubscript("h")?.toInt32() ?? 1024))
    }

    /// Grafik in ein Pixelbild umrechnen und als Datei ablegen (zum Teilen oder Sichern).
    @MainActor
    static func render(_ svg: String, as kind: Kind) async throws -> URL {
        let data = try await Engine.shared.render(svg, kind: kind)
        let size = size(of: svg)
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("mythos-bilder", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent("mythos-bild-\(size.w)x\(size.h).\(kind.rawValue)")
        try data.write(to: url, options: .atomic)
        return url
    }

    /// Eine unsichtbare Seite mit smartui.js, die das Umrechnen übernimmt (Canvas im WebKit).
    @MainActor
    final class Engine {
        static let shared = Engine()
        private let waiter = LoadWaiter()
        private var web: WKWebView?
        private var ready: [CheckedContinuation<Void, Never>] = []
        private var loaded = false

        private func page() async -> WKWebView {
            if let web, loaded { return web }
            if web == nil {
                let config = WKWebViewConfiguration()
                config.websiteDataStore = .nonPersistent()
                config.userContentController.addUserScript(WKUserScript(source: SmartUI.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
                let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 10, height: 10), configuration: config)
                waiter.onFinish = { MainActor.assumeIsolated { self.finished() } }
                view.navigationDelegate = waiter
                view.loadHTMLString("<!doctype html><html><body></body></html>", baseURL: nil)
                web = view
            }
            await withCheckedContinuation { ready.append($0) }
            return web!
        }

        private func finished() {
            loaded = true
            let waiting = ready
            ready = []
            waiting.forEach { $0.resume() }
        }

        func render(_ svg: String, kind: Kind) async throws -> Data {
            let web = await page()
            let body = """
            const c = await MythosPixel.rasterize(svg);
            if (kind === "png") return c.toDataURL("image/png").split(",")[1];
            const b = MythosPixel.toP6(c);
            let s = "";
            for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
            return btoa(s);
            """
            let result = try await web.callAsyncJavaScript(body, arguments: ["svg": svg, "kind": kind.rawValue], contentWorld: .page)
            guard let b64 = result as? String, let data = Data(base64Encoded: b64), !data.isEmpty else {
                throw URLError(.cannotDecodeContentData)
            }
            return data
        }
    }
}

/// Meldet, wenn die unsichtbare Rechen-Seite geladen ist.
final class LoadWaiter: NSObject, WKNavigationDelegate {
    var onFinish: (() -> Void)?
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { onFinish?() }
}

/// Teilen-Blatt für fertige Dateien (Bild sichern, AirDrop, Dateien …).
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: items, applicationActivities: nil) }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// „Pixelbild 1024 × 1024 · PNG · P6“ unter einer fertigen Grafik.
struct PixelBar: View {
    let svg: String
    @State private var busy: PixelImage.Kind?
    @State private var file: SharedURL?
    @State private var failed = false

    var body: some View {
        let size = PixelImage.size(of: svg)
        HStack(spacing: 10) {
            Label(String(size.w) + " × " + String(size.h) + " px", systemImage: "square.grid.3x3")
                .labelStyle(.titleAndIcon)
                .foregroundStyle(.secondary)
            Spacer(minLength: 4)
            button("PNG", .png)
            button("P6", .ppm)
        }
        .font(.footnote)
        .sheet(item: $file) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .alert("Das Bild konnte nicht erzeugt werden.", isPresented: $failed) { Button("OK", role: .cancel) {} }
    }

    private func button(_ title: String, _ kind: PixelImage.Kind) -> some View {
        Button {
            busy = kind
            Task {
                defer { busy = nil }
                do { file = SharedURL(url: try await PixelImage.render(svg, as: kind)) } catch { failed = true }
            }
        } label: {
            HStack(spacing: 5) {
                if busy == kind { ProgressView().controlSize(.mini) } else { Image(systemName: "arrow.down.circle") }
                Text(title).fontWeight(.semibold)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(Capsule().fill(Theme.codeBackground))
            .overlay(Capsule().stroke(Theme.border))
        }
        .buttonStyle(.plain)
        .disabled(busy != nil)
        .accessibilityLabel(kind == .png ? "Als PNG speichern" : "Als P6-Bild speichern")
    }
}

struct SharedURL: Identifiable {
    let url: URL
    var id: String { url.absoluteString }
}
