// Intelligente Oberfläche wie auf der Website: Mythos schreibt ```mythos-ui {…JSON…}```, daraus werden echte
// Bedienelemente (Quiz, Auswahl, Rückfragen, Rechner, Diagramme, Karte, Checklisten, Spiele …).
// Gezeichnet wird mit derselben smartui.js wie Website und Mythos Code (wird beim Bauen als Resource mitgeliefert),
// in einem kleinen WKWebView pro Baustein. Klicks, die etwas schicken, landen als neue Nachricht im Chat.
import JavaScriptCore
import SwiftUI
import UIKit
import WebKit

enum SmartUI {
    static let script: String = Bundle.main.url(forResource: "smartui", withExtension: "js")
        .flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""

    /// Ein Kontext für die ganze App: Das Skript ist groß, es sechsmal zu laden kostete beim ersten Senden spürbar Zeit.
    static let shared: JSContext? = {
        guard !script.isEmpty, let ctx = JSContext() else { return nil }
        ctx.evaluateScript(script)
        return ctx
    }()

    /// Anleitung für das Modell, direkt aus smartui.js gelesen (dieselbe wie im Web).
    static let prompt: String? = {
        guard let ctx = shared else { return nil }
        let value = ctx.evaluateScript("globalThis.MythosSmartUI && MythosSmartUI.PROMPT")
        guard let text = value?.toString(), value?.isString == true, !text.isEmpty else { return nil }
        return text
    }()

    static let language = "mythos-ui"

    /// Arbeitsweise (gründlich, selbstständig weiter nur wenn nötig) – dieselbe wie auf der Website und in Mythos Code.
    static let workPrompt: String? = {
        guard let ctx = shared else { return nil }
        let value = ctx.evaluateScript("globalThis.MythosWork && MythosWork.PROMPT")
        guard let text = value?.toString(), value?.isString == true, !text.isEmpty else { return nil }
        return text
    }()
    static let workMaxSteps = 15
    // Auch ohne schließende Klammer am Ende (Antwort abgeschnitten): „[WEITER: nächster Schritt“.
    private static let workMark = "\\[WEITER(?:\\s*[:：-]\\s*([^\\]\\n]{0,300}))?(?:\\]|(?=\\s*$))"

    /// „[WEITER: …]“ am Ende einer Antwort: Mythos braucht noch Schritte → nächster Schritt, sonst nil.
    static func workNext(_ text: String) -> String? {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let re = try? NSRegularExpression(pattern: workMark + "$", options: [.caseInsensitive]),
              let m = re.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)) else { return nil }
        let step = Range(m.range(at: 1), in: t).map { String(t[$0]).trimmingCharacters(in: .whitespaces) } ?? ""
        return step.isEmpty ? "nächster Schritt" : step
    }

    /// Marker aus der Anzeige entfernen.
    static func stripWork(_ text: String) -> String {
        guard text.contains("[") else { return text }
        return text.replacingOccurrences(of: "\\n?[ \\t]*" + workMark + "[ \\t]*(?=\\n|$)", with: "", options: [.regularExpression, .caseInsensitive])
    }

    /// mythos-ui-Blöcke entfernen (Kopieren, Vorlesen, Teilen).
    static func strip(_ text: String) -> String {
        stripWork(text).replacingOccurrences(of: "```mythos-(?:ui|widget)[\\s\\S]*?(```|$)", with: "", options: .regularExpression)
            .replacingOccurrences(of: "\\n{3,}", with: "\n\n", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static var jsc: JSContext? { shared }

    /// Abgeschnittenen oder leicht kaputten Block retten (dieselbe Reparatur wie im Web): gültiges JSON oder nil.
    static func repaired(_ raw: String) -> String? {
        guard let ctx = jsc else { return nil }
        ctx.setObject(raw, forKeyedSubscript: "msuiRaw" as NSString)
        let v = ctx.evaluateScript("(function(){try{var r=MythosSmartUI.repair(msuiRaw);return r?JSON.stringify(r):null}catch(e){return null}})()")
        guard let v, v.isString, let text = v.toString(), text.count > 2 else { return nil }
        return text
    }

    /// Lesbarer Text aus einem Block, der gar nicht mehr zu retten ist (Titel fett, Texte darunter).
    static func readable(_ raw: String) -> String {
        let pattern = "\"(title|subtitle|question|text|label|value|caption|description|name|note|hint|time)\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)"
        guard let re = try? NSRegularExpression(pattern: pattern) else { return "" }
        var lines: [String] = []
        for m in re.matches(in: raw, range: NSRange(raw.startIndex..., in: raw)) {
            guard let k = Range(m.range(at: 1), in: raw), let v = Range(m.range(at: 2), in: raw) else { continue }
            var value = String(raw[v])
            if let d = ("\"" + value + "\"").data(using: .utf8), let s = try? JSONSerialization.jsonObject(with: d, options: [.fragmentsAllowed]) as? String { value = s }
            value = value.replacingOccurrences(of: "\\n", with: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !value.isEmpty else { continue }
            lines.append(raw[k] == "title" || raw[k] == "question" ? "**\(value)**" : value)
        }
        return lines.joined(separator: "\n\n")
    }

    /// Ist der Block schon fertig geschriebenes JSON? (Wie smartui.js: Kommentare und letzte Kommas werden verziehen.)
    static func isComplete(_ raw: String) -> Bool {
        let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return false }
        if let d = t.data(using: .utf8), (try? JSONSerialization.jsonObject(with: d)) != nil { return true }
        let cleaned = t.replacingOccurrences(of: "(?m)^\\s*//.*$", with: "", options: .regularExpression)
            .replacingOccurrences(of: ",\\s*([}\\]])", with: "$1", options: .regularExpression)
        if let d = cleaned.data(using: .utf8), (try? JSONSerialization.jsonObject(with: d)) != nil { return true }
        return false
    }
}

// MARK: - Was ein Klick in der Oberfläche auslöst

private struct SmartSendKey: EnvironmentKey { static let defaultValue: ((String) -> Void)? = nil }

extension EnvironmentValues {
    /// Text als neue Nachricht schicken (Antwort auf Rückfrage, Quiz-Ergebnis, „Mehr dazu“ …).
    var smartSend: ((String) -> Void)? {
        get { self[SmartSendKey.self] }
        set { self[SmartSendKey.self] = newValue }
    }
}

// MARK: - Baustein im Chat

struct SmartUIBlockView: View {
    let raw: String
    @Environment(\.smartSend) private var send
    @Environment(\.colorScheme) private var scheme
    @State private var height: CGFloat
    @State private var settled = false
    @State private var showCode = false
    @State private var rescued: String?

    init(raw: String) {
        self.raw = raw
        _height = State(initialValue: SmartUIPool.shared.height(for: raw) ?? 120)
    }

    private var complete: Bool { SmartUI.isComplete(raw) }

    var body: some View {
        Group {
            if complete && !SmartUI.script.isEmpty {
                SmartUIWeb(raw: raw, dark: scheme == .dark, height: $height, send: send)
                    .frame(height: height)
                    .frame(maxWidth: .infinity)
            } else if settled, let rescued {
                // Abgeschnittener Block, aber zu retten: zeigen, was da ist.
                SmartUIWeb(raw: rescued, dark: scheme == .dark, height: $height, send: send)
                    .frame(height: height)
                    .frame(maxWidth: .infinity)
            } else if complete || settled {
                // Gar nicht zu retten: den lesbaren Inhalt zeigen statt nur einer Fehlermeldung.
                let text = SmartUI.readable(raw)
                VStack(alignment: .leading, spacing: 10) {
                    if !text.isEmpty { MarkdownView(text: text) }
                    HStack(spacing: 6) {
                        Image(systemName: "chevron.left.forwardslash.chevron.right")
                        Text(showCode ? "Rohdaten ausblenden" : text.isEmpty ? "Inhalt anzeigen" : "Rohdaten anzeigen")
                    }
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(Theme.accent)
                    .padding(.vertical, 6)
                    .contentShape(Rectangle())
                    .onTapGesture { Haptics.select(); showCode.toggle() }
                    .accessibilityAddTraits(.isButton)
                    if showCode {
                        ScrollView(.horizontal) {
                            Text(raw).font(.system(.caption, design: .monospaced)).textSelection(.enabled)
                        }
                    }
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.codeBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            } else {
                HStack(spacing: 10) {
                    ProgressView().controlSize(.small)
                    Text("Oberfläche wird gebaut …").font(.subheadline).foregroundStyle(.secondary)
                }
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [5, 4])).foregroundStyle(Theme.border))
            }
        }
        // Bleibt ein unfertiger Block 4 s gleich, ist er kaputt (statt ewig „wird gebaut“).
        .task(id: raw) {
            settled = false
            rescued = nil
            guard !complete else { return }
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            guard !Task.isCancelled else { return }
            rescued = SmartUI.repaired(raw)
            settled = true
        }
    }
}

// MARK: - Fertig gebaute Oberflächen aufheben
// Der Chat baut Zeilen beim Scrollen und Streamen ständig neu. Ohne Aufheben würden Quiz, Spiele und Regler
// dabei jedes Mal zurückgesetzt – deshalb bleibt jede Oberfläche als WebView erhalten (die letzten 12; mehr kostet zu viel Speicher).

@MainActor
final class SmartUIPool {
    static let shared = SmartUIPool()

    final class Entry {
        let web: WKWebView
        let handler: Handler
        var height: CGFloat?
        init(web: WKWebView, handler: Handler) { self.web = web; self.handler = handler }
    }

    private var entries: [String: Entry] = [:]
    private var order: [String] = []
    private let maxEntries = 12

    func height(for raw: String) -> CGFloat? { entries[raw]?.height }

    func entry(for raw: String, dark: Bool) -> Entry {
        if let e = entries[raw] {
            order.removeAll { $0 == raw }; order.append(raw)
            return e
        }
        let handler = Handler()
        let controller = WKUserContentController()
        controller.add(WeakHandler(handler), name: "msui")
        controller.addUserScript(WKUserScript(source: SmartUI.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.addUserScript(WKUserScript(source: Self.bootScript(raw: raw, dark: dark), injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        let config = WKWebViewConfiguration()
        config.userContentController = controller
        config.allowsInlineMediaPlayback = true
        config.websiteDataStore = .default()
        config.dataDetectorTypes = []
        let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 360, height: 120), configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = handler
        web.uiDelegate = handler
        web.loadHTMLString(Self.page(dark: dark), baseURL: Config.site)
        let e = Entry(web: web, handler: handler)
        handler.onHeight = { [weak e] h in e?.height = h }
        entries[raw] = e
        order.append(raw)
        while order.count > maxEntries {
            let old = order.removeFirst()
            if let gone = entries.removeValue(forKey: old) {
                gone.web.configuration.userContentController.removeAllScriptMessageHandlers()
                gone.web.removeFromSuperview()
            }
        }
        return e
    }

    private static func page(dark: Bool) -> String {
        """
        <!doctype html><html class="\(dark ? "" : "light")"><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
        <style>
        html,body{margin:0;padding:0;background:transparent;-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent;
          font-family:-apple-system,system-ui,sans-serif;color:\(dark ? "#F3F1EC" : "#1B1A17")}
        #root{padding:1px 0}
        .msui{--msui-accent:\(dark ? "#9BB561" : "#5F7436");margin:0!important;max-width:100%!important;font-size:15px}
        .msui-box{overflow:hidden}
        .msui input,.msui textarea{max-width:100%;box-sizing:border-box;font-size:16px}
        .msui-btn,.msui-q-send,.msui-opt,.msui-q-opt{min-height:36px}
        .msui-pinref{align-self:flex-start}
        </style></head><body><div id="root"></div></body></html>
        """
    }

    private static func bootScript(raw: String, dark: Bool) -> String {
        let literal = (try? JSONSerialization.data(withJSONObject: [raw], options: [.fragmentsAllowed]))
            .flatMap { String(data: $0, encoding: .utf8) } ?? "[\"\"]"
        return """
        (function(){
          var post=function(t,v){try{webkit.messageHandlers.msui.postMessage({t:t,v:String(v)})}catch(e){}};
          var root=document.getElementById('root');
          window.msuiScheme=function(dark){
            document.documentElement.classList.toggle('light',!dark);document.body.classList.toggle('light',!dark);
            document.body.style.color=dark?'#F3F1EC':'#1B1A17';
            var m=root.querySelectorAll('.msui');for(var i=0;i<m.length;i++)m[i].style.setProperty('--msui-accent',dark?'#9BB561':'#5F7436');
          };
          document.body.classList.toggle('light',\(dark ? "false" : "true"));
          try{
            var el=MythosSmartUI.render(\(literal)[0],{streaming:false,pinChecklists:false,
              send:function(t){post('send',t)},openLink:function(u){post('open',u)},copy:function(t){post('copy',t)}});
            root.appendChild(el);
          }catch(e){root.textContent='Diese Oberfläche konnte nicht angezeigt werden.'}
          // Bilder sofort laden: „lazy“ wartet in einer eingebetteten WebView ohne eigenes Scrollen sonst ewig.
          var eager=function(){var l=root.querySelectorAll('img');for(var i=0;i<l.length;i++){if(l[i].loading!=='eager')l[i].loading='eager'}};
          new MutationObserver(eager).observe(root,{subtree:true,childList:true});eager();
          var last=0;var report=function(){var h=Math.ceil(root.getBoundingClientRect().height);if(h!==last){last=h;post('h',h)}};
          new ResizeObserver(report).observe(root);report();
          window.addEventListener('load',report);setTimeout(report,400);setTimeout(report,1500);
        })();
        """
    }

    /// Nimmt Nachrichten aus der Oberfläche entgegen und öffnet Links außerhalb der App.
    final class Handler: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        var send: ((String) -> Void)?
        var onHeight: ((CGFloat) -> Void)?
        var heightChanged: ((CGFloat) -> Void)?

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let kind = body["t"] as? String else { return }
            let value = body["v"] as? String ?? ""
            switch kind {
            case "h":
                guard let h = Double(value), h > 0 else { return }
                let height = CGFloat(min(h, 4000))
                onHeight?(height)
                heightChanged?(height)
            case "send":
                let text = value.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !text.isEmpty else { return }
                Haptics.tap()
                if let send { send(text) } else { UIPasteboard.general.string = text }
            case "open":
                if let url = URL(string: value), ["http", "https"].contains(url.scheme?.lowercased() ?? "") {
                    UIApplication.shared.open(url)
                }
            case "copy":
                UIPasteboard.general.string = value
                Haptics.success()
            default: break
            }
        }

        // Nur die eigene Seite und eingebettete Karten laden; echte Link-Klicks gehen in Safari.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
            if action.navigationType == .linkActivated, let url = action.request.url {
                if ["http", "https"].contains(url.scheme?.lowercased() ?? "") { UIApplication.shared.open(url) }
                decisionHandler(.cancel); return
            }
            decisionHandler(action.navigationType == .other ? .allow : .cancel)
        }

        // window.open(...) aus der Oberfläche
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, ["http", "https"].contains(url.scheme?.lowercased() ?? "") { UIApplication.shared.open(url) }
            return nil
        }
    }

    /// WKUserContentController hält seinen Handler fest; so entsteht kein Kreis.
    final class WeakHandler: NSObject, WKScriptMessageHandler {
        weak var target: WKScriptMessageHandler?
        init(_ target: WKScriptMessageHandler) { self.target = target }
        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
            target?.userContentController(c, didReceive: m)
        }
    }
}

private struct SmartUIWeb: UIViewRepresentable {
    let raw: String
    let dark: Bool
    @Binding var height: CGFloat
    let send: ((String) -> Void)?

    func makeUIView(context: Context) -> UIView {
        let box = UIView()
        box.backgroundColor = .clear
        box.clipsToBounds = false
        attach(to: box, context: context)
        return box
    }

    func updateUIView(_ box: UIView, context: Context) {
        attach(to: box, context: context)
    }

    private func attach(to box: UIView, context: Context) {
        let entry = SmartUIPool.shared.entry(for: raw, dark: dark)
        entry.handler.send = send
        let binding = $height
        entry.handler.heightChanged = { h in
            DispatchQueue.main.async { if abs(binding.wrappedValue - h) > 0.5 { binding.wrappedValue = h } }
        }
        if entry.web.superview !== box {
            entry.web.removeFromSuperview()
            entry.web.frame = box.bounds
            entry.web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            box.addSubview(entry.web)
        }
        if context.coordinator.dark != dark {
            context.coordinator.dark = dark
            entry.web.evaluateJavaScript("window.msuiScheme && msuiScheme(\(dark))")
        }
        if let h = entry.height, abs(h - height) > 0.5 {
            DispatchQueue.main.async { binding.wrappedValue = h }
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }
    final class Coordinator { var dark: Bool? }
}
