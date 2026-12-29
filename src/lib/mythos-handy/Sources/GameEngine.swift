// Spiele, Filme, Websites: Mythos schreibt nur Regeln und Inhalt und bindet mythos-spiel.js, mythos-film.js oder
// mythos-web.js ein. Hier wird die fertige Engine (mythos-code-shared, liegt als Resource bei) eingesetzt – fürs
// Öffnen, Kopieren und Teilen.
// PageTest startet eine fertige Seite unsichtbar, drückt Start und Tasten und meldet Probleme, bevor du sie öffnest.
import Foundation
import UIKit
import WebKit

enum GameEngine {
    private static func resource(_ name: String) -> String {
        Bundle.main.url(forResource: name, withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
    }
    private static let game = resource("gamekit")
    private static let film = resource("musikkit") + "\n" + resource("filmkit")
    private static let site = resource("sitekit")
    private static let cache = NSCache<NSString, NSString>()

    /// Text oder Datei vollständig machen (ohne Engine unverändert).
    static func complete(_ text: String) -> String {
        let usesFilm = text.contains("mythos-film.js"), usesSite = text.contains("mythos-web.js")
        guard usesFilm || usesSite || text.contains("mythos-spiel.js") else { return text }
        if let done = cache.object(forKey: text as NSString) { return done as String }
        guard let full = Kit.call("inlineGame", [text, game, usesFilm ? film : "", usesSite ? site : ""]) as? String else { return text }
        cache.setObject(full as NSString, forKey: text as NSString)
        return full
    }

    /// Webseite in einer Antwort (Datei-Karte oder Codeblock), nur wenn sie ganz da ist.
    static func page(in answer: String) -> String? {
        guard let start = answer.range(of: "<!doctype html", options: .caseInsensitive) ?? answer.range(of: "<html", options: .caseInsensitive),
              let end = answer.range(of: "</html>", options: [.caseInsensitive, .backwards]), start.lowerBound < end.lowerBound else { return nil }
        return String(answer[start.lowerBound..<end.upperBound])
    }
}

@MainActor
final class PageTest: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    private var done: (([String]) -> Void)?
    private var web: WKWebView?

    /// Seite ausprobieren. Leere Liste = alles in Ordnung (oder nicht prüfbar, z. B. App im Hintergrund).
    static func run(_ html: String) async -> [String] {
        guard UIApplication.shared.applicationState == .active,
              let window = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first,
              let script = Kit.value("PAGE_TEST") else { return [] }
        let test = PageTest()
        return await withCheckedContinuation { next in
            test.start(html, script: script, in: window) { next.resume(returning: $0) }
        }
    }

    private func start(_ html: String, script: String, in window: UIWindow, done: @escaping ([String]) -> Void) {
        self.done = done
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name: "mythosPlay")
        config.userContentController.addUserScript(WKUserScript(
            source: "window.__mythosPlay=function(e){webkit.messageHandlers.mythosPlay.postMessage(e)};" + script,
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // Hinter der App, aber im Fenster: Sonst hält iOS die Animation an und die Seite wirkt eingefroren.
        let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 700), configuration: config)
        view.isUserInteractionEnabled = false
        view.accessibilityElementsHidden = true
        view.navigationDelegate = self
        window.insertSubview(view, at: 0)
        web = view
        view.loadHTMLString(HTMLPlayer.prepared(html), baseURL: URL(string: "https://test.mythos.local/"))
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 20_000_000_000)
            self.finish([])
        }
    }

    private func finish(_ problems: [String]) {
        guard let done else { return }
        self.done = nil
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "mythosPlay")
        web?.stopLoading()
        web?.removeFromSuperview()
        web = nil
        done(problems)
    }

    nonisolated func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        MainActor.assumeIsolated { finish((message.body as? [Any])?.map { "\($0)" } ?? []) }
    }

    nonisolated func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        MainActor.assumeIsolated { finish(["Die Seite ist beim Starten abgestürzt (zu viel Speicher oder Endlosschleife)."]) }
    }
}
