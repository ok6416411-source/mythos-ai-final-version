// Musik in der App: Mythos komponiert den Song auf dem iPhone, ohne Download und ohne Server. Rechnen und Abspielen
// übernimmt derselbe Player wie auf der Website (musikkit.js + musikui.js) in einer kleinen Web-Ansicht.
import AVFoundation
import JavaScriptCore
import SwiftUI
import WebKit

/// Bauplan eines Songs. Aus demselben Plan entsteht auf jedem Gerät derselbe Song (metadata.song wie auf der Website).
struct SongSpec: Codable, Equatable {
    var v: Int?
    var genre: String
    var label: String
    var bpm: Double
    var key: Int
    var mode: String
    var keyName: String
    var seconds: Double
    var seed: UInt32
    var title: String
    var noDrums: Bool?
    var wantsVocals: Bool?

    var json: [String: Any] {
        guard let data = try? JSONEncoder().encode(self) else { return [:] }
        return ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any]) ?? [:]
    }

    init?(json: Any?) {
        guard let json, JSONSerialization.isValidJSONObject(json), let data = try? JSONSerialization.data(withJSONObject: json),
              let spec = try? JSONDecoder().decode(SongSpec.self, from: data) else { return nil }
        self = spec
    }
}

struct Song: Codable, Equatable {
    var prompt: String
    var spec: SongSpec?
    var duration: Double?
}

enum Music {
    static func resource(_ name: String) -> String {
        Bundle.main.url(forResource: name, withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
    }
    private static let engine: JSValue? = {
        guard let ctx = JSContext() else { return nil }
        ctx.evaluateScript(resource("musikkit"))
        return ctx.objectForKeyedSubscript("MythosMusik")
    }()

    /// Wunsch in normaler Sprache → Bauplan. `from`: Diesen Song ändern („schneller“, „als Techno“).
    static func spec(_ wish: String, from: SongSpec? = nil, seconds: Double? = nil) -> SongSpec? {
        var options: [String: Any] = ["salt": "\(Date().timeIntervalSince1970)"]
        if let from { options["from"] = from.json }
        if let seconds { options["seconds"] = seconds }
        return SongSpec(json: engine?.invokeMethod("spec", withArguments: [wish, options])?.toObject())
    }
}

struct SongCard: View {
    let spec: SongSpec
    /// Gerade erst gewünscht: startet von selbst. Ältere Songs erst beim Antippen.
    let fresh: Bool
    let onSpec: (SongSpec) -> Void
    @State private var file: SongFile?

    var body: some View {
        SongWebView(spec: spec, fresh: fresh, onSpec: onSpec, onFile: { file = SongFile(url: $0) })
            .frame(height: 186)
            .frame(maxWidth: 480)
            .sheet(item: $file) { ShareSheet(items: [$0.url]) }
    }
}

struct SongFile: Identifiable {
    let url: URL
    var id: String { url.path }
}

private struct SongWebView: UIViewRepresentable {
    let spec: SongSpec
    let fresh: Bool
    let onSpec: (SongSpec) -> Void
    let onFile: (URL) -> Void
    @Environment(\.colorScheme) private var scheme

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(WeakHandler(context.coordinator), name: "song")
        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.isScrollEnabled = false
        view.scrollView.backgroundColor = .clear
        view.accessibilityLabel = "Song \(spec.title)"
        view.loadHTMLString(page, baseURL: URL(string: "https://musik.mythos.local/"))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.parent = self
        view.evaluateJavaScript("window.paintTheme&&paintTheme('\(css(.label))','\(css(UIColor(Theme.accent)))','\(css(UIColor(Theme.background)))')", completionHandler: nil)
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "song")
        view.loadHTMLString("", baseURL: nil)
    }

    private func css(_ color: UIColor) -> String {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        color.resolvedColor(with: UITraitCollection(userInterfaceStyle: scheme == .dark ? .dark : .light)).getRed(&r, green: &g, blue: &b, alpha: &a)
        let n = { (x: CGFloat) in Int((min(1, max(0, x)) * 255).rounded()) }
        return "rgb(\(n(r)) \(n(g)) \(n(b)))"
    }

    private var page: String {
        let plan = (try? JSONSerialization.data(withJSONObject: spec.json)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return """
        <!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
        <style>html,body{margin:0;background:transparent;font:-apple-system-body;font-family:-apple-system,system-ui;overflow:hidden}body{padding:1px}</style>
        <body><div id="s"></div>
        <script>\(Music.resource("musikkit").replacingOccurrences(of: "</script", with: "<\\/script"))</script>
        <script>\(Music.resource("musikui").replacingOccurrences(of: "</script", with: "<\\/script"))</script>
        <script>
        const send=(m)=>webkit.messageHandlers.song.postMessage(m);
        window.paintTheme=(fg,ac,on)=>{const s=document.documentElement.style;s.color=fg;s.setProperty('--mk-accent',ac);s.setProperty('--mk-on',on)};
        paintTheme('\(css(.label))','\(css(UIColor(Theme.accent)))','\(css(UIColor(Theme.background)))');
        MythosMusikUI.mount(document.getElementById('s'),{spec:\(plan.replacingOccurrences(of: "</", with: "<\\/")),fresh:\(fresh),lazy:\(!fresh),
          onPlay:(on)=>send({play:on}),onSpec:(spec)=>send({spec}),
          onSave:(wav,name)=>{const r=new FileReader();r.onload=()=>send({name,wav:String(r.result).split(',')[1]});r.readAsDataURL(new Blob([wav]))}});
        </script>
        """
    }

    /// WebKit hält Empfänger fest; dieser hier lässt die Karte wieder los.
    final class WeakHandler: NSObject, WKScriptMessageHandler {
        weak var target: Coordinator?
        init(_ target: Coordinator) { self.target = target }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            target?.receive(message.body as? [String: Any] ?? [:])
        }
    }

    final class Coordinator {
        var parent: SongWebView
        init(_ parent: SongWebView) { self.parent = parent }

        func receive(_ m: [String: Any]) {
            if (m["play"] as? Bool) == true {
                // Läuft wie Musik weiter: auch bei Stummschalter und gesperrtem iPhone.
                try? AVAudioSession.sharedInstance().setCategory(.playback)
                try? AVAudioSession.sharedInstance().setActive(true)
            }
            if let spec = SongSpec(json: m["spec"]) { parent.onSpec(spec) }
            if let name = m["name"] as? String, let text = m["wav"] as? String, let data = Data(base64Encoded: text) {
                let url = FileManager.default.temporaryDirectory.appendingPathComponent(name.replacingOccurrences(of: "/", with: "-"))
                if (try? data.write(to: url)) != nil { parent.onFile(url) }
            }
        }
    }
}
