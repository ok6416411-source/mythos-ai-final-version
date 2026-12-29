// HTML-Dateien und -Spiele von Mythos richtig benutzen, nicht nur ansehen: Vollbild, eigener Speicher (Highscores
// bleiben), Ton, und für Spiele mit Tastatursteuerung ein Steuerkreuz, das echte Tastendrücke in die Seite schickt.
import SwiftUI
import WebKit

/// Verbindung zur Web-Ansicht: Tasten senden, neu laden, Fehler melden.
final class WebBridge: NSObject, ObservableObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    @Published var error: String?
    @Published var saved: SavedFile?
    let save = PageSave()

    override init() {
        super.init()
        save.done = { [weak self] file in DispatchQueue.main.async { self?.saved = file } }
    }

    func key(_ type: String, _ key: PadKey) {
        let js = "window.__mythosKey&&window.__mythosKey('\(type)','\(key.key)','\(key.code)',\(key.keyCode))"
        web?.evaluateJavaScript(js, completionHandler: nil)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let text = (message.body as? String) ?? "\(message.body)"
        DispatchQueue.main.async { self.error = String(text.prefix(300)) }
    }
}

struct PadKey: Hashable {
    let key: String
    let code: String
    let keyCode: Int
    let label: String

    static let up = PadKey(key: "ArrowUp", code: "ArrowUp", keyCode: 38, label: "↑")
    static let down = PadKey(key: "ArrowDown", code: "ArrowDown", keyCode: 40, label: "↓")
    static let left = PadKey(key: "ArrowLeft", code: "ArrowLeft", keyCode: 37, label: "←")
    static let right = PadKey(key: "ArrowRight", code: "ArrowRight", keyCode: 39, label: "→")
    static let w = PadKey(key: "w", code: "KeyW", keyCode: 87, label: "W")
    static let a = PadKey(key: "a", code: "KeyA", keyCode: 65, label: "A")
    static let s = PadKey(key: "s", code: "KeyS", keyCode: 83, label: "S")
    static let d = PadKey(key: "d", code: "KeyD", keyCode: 68, label: "D")
    static let space = PadKey(key: " ", code: "Space", keyCode: 32, label: "Sprung")
    static let enter = PadKey(key: "Enter", code: "Enter", keyCode: 13, label: "Enter")
}

struct HTMLPlayer: View {
    let title: String
    let html: String
    @Environment(\.dismiss) private var dismiss
    @StateObject private var bridge = WebBridge()
    @State private var showPad: Bool
    @State private var reload = 0

    init(title: String, html: String) {
        self.title = title
        self.html = html
        _showPad = State(initialValue: HTMLPlayer.usesKeyboard(html) && !HTMLPlayer.usesTouch(html))
    }

    static func usesKeyboard(_ html: String) -> Bool { html.contains("keydown") || html.contains("keyup") || html.contains("keypress") }
    static func usesTouch(_ html: String) -> Bool { html.contains("touchstart") || html.contains("pointerdown") || html.contains("ontouch") || html.contains("mythos-spiel.js") || html.contains("mythos-film.js") || html.contains("mythos-web.js") }
    /// WASD statt Pfeiltasten, wenn das Spiel nur WASD kennt.
    private var wasd: Bool { !html.contains("Arrow") && (html.contains("KeyW") || html.contains("'w'") || html.contains("\"w\"")) }

    var body: some View {
        ZStack(alignment: .bottom) {
            Color.black.ignoresSafeArea()
            PlayerWebView(html: HTMLPlayer.prepared(html), reload: reload, bridge: bridge)
                .ignoresSafeArea(edges: .bottom)
            if showPad {
                GamePad(bridge: bridge, wasd: wasd)
                    .padding(.horizontal, 18)
                    .padding(.bottom, 10)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) { topBar }
        .overlay(alignment: .top) {
            if let error = bridge.error {
                Button { bridge.error = nil } label: {
                    Label(error, systemImage: "exclamationmark.triangle.fill")
                        .font(.caption)
                        .lineLimit(3)
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(.red.opacity(0.88), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .foregroundStyle(.white)
                }
                .padding(.horizontal, 14)
                .padding(.top, 64)
            }
        }
        .animation(.snappy, value: showPad)
        .statusBarHidden(showPad)
        .environment(\.colorScheme, .dark)
        .sheet(item: $bridge.saved) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
    }

    private var topBar: some View {
        HStack(spacing: 10) {
            GlassIconButton(systemImage: "xmark", size: 40, label: "Schließen") { dismiss() }
            Text(title).font(.subheadline.weight(.semibold)).lineLimit(1).foregroundStyle(.white)
            Spacer()
            GlassIconButton(systemImage: "arrow.clockwise", size: 40, label: "Neu starten") {
                bridge.error = nil
                reload += 1
            }
            GlassIconButton(systemImage: showPad ? "gamecontroller.fill" : "gamecontroller", size: 40, label: "Steuerung") {
                Haptics.select()
                showPad.toggle()
            }
            ShareLink(item: SharedFile(name: title.hasSuffix(".html") ? title : "seite.html", content: html),
                      preview: SharePreview(title)) {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 15, weight: .semibold))
                    .frame(width: 40, height: 40)
                    .glass(Circle(), interactive: true)
            }
            .tint(.white)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(Color.black.opacity(0.85))
    }

    /// Fehlendes Viewport-Tag ergänzen, damit die Seite auf dem iPhone nicht winzig ist.
    static func prepared(_ source: String) -> String {
        let html = GameEngine.complete(source)
        guard !html.lowercased().contains("name=\"viewport\""), !html.lowercased().contains("name='viewport'") else { return html }
        let meta = "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover\">"
        if let r = html.range(of: "<head>", options: .caseInsensitive) { return html.replacingCharacters(in: r, with: "<head>" + meta) }
        return meta + html
    }
}

/// Web-Ansicht mit dauerhaftem Speicher (localStorage), Ton ohne extra Tippen und Fehlermeldungen aus der Seite.
struct PlayerWebView: UIViewRepresentable {
    let html: String
    let reload: Int
    let bridge: WebBridge

    static let script = """
    window.__mythosKey=function(t,k,c,kc){var e=new KeyboardEvent(t,{key:k,code:c,bubbles:true,cancelable:true});\
    try{Object.defineProperty(e,'keyCode',{get:function(){return kc}});Object.defineProperty(e,'which',{get:function(){return kc}});}catch(_){}\
    var el=document.activeElement&&document.activeElement!==document.body?document.activeElement:(document.querySelector('canvas')||document.body||document);\
    el.dispatchEvent(e);};\
    window.addEventListener('error',function(e){try{webkit.messageHandlers.mythosError.postMessage((e.message||'Fehler')+(e.lineno?' (Zeile '+e.lineno+')':''))}catch(_){}});\
    document.addEventListener('gesturestart',function(e){e.preventDefault()});
    """

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()
        let controller = WKUserContentController()
        controller.addUserScript(WKUserScript(source: Self.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(bridge, name: "mythosError")
        controller.addUserScript(WKUserScript(source: PageSave.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(bridge.save, name: PageSave.name)
        let voice = AnimationVoice.attach(to: controller)
        config.userContentController = controller
        let view = WKWebView(frame: .zero, configuration: config)
        voice.web = view
        context.coordinator.voice = voice
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.bounces = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        if #available(iOS 16.4, *) { view.isInspectable = true }
        view.navigationDelegate = bridge.save
        view.uiDelegate = bridge.save
        bridge.web = view
        view.loadHTMLString(html, baseURL: URL(string: "https://app.mythos.local/"))
        context.coordinator.reload = reload
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        guard context.coordinator.reload != reload else { return }
        context.coordinator.reload = reload
        view.loadHTMLString(html, baseURL: URL(string: "https://app.mythos.local/"))
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "mythosError")
        view.configuration.userContentController.removeScriptMessageHandler(forName: PageSave.name)
        coordinator.voice?.detach(from: view.configuration.userContentController)
    }

    func makeCoordinator() -> Coordinator { Coordinator() }
    final class Coordinator { var reload = 0; var voice: AnimationVoice? }
}

/// Steuerkreuz links, zwei Aktionstasten rechts. Gedrückt halten = Taste gedrückt halten.
struct GamePad: View {
    let bridge: WebBridge
    let wasd: Bool

    var body: some View {
        HStack(alignment: .bottom) {
            VStack(spacing: 6) {
                PadButton(key: wasd ? .w : .up, bridge: bridge, symbol: "chevron.up")
                HStack(spacing: 6) {
                    PadButton(key: wasd ? .a : .left, bridge: bridge, symbol: "chevron.left")
                    Color.clear.frame(width: 58, height: 58)
                    PadButton(key: wasd ? .d : .right, bridge: bridge, symbol: "chevron.right")
                }
                PadButton(key: wasd ? .s : .down, bridge: bridge, symbol: "chevron.down")
            }
            Spacer()
            VStack(spacing: 14) {
                PadButton(key: .enter, bridge: bridge, symbol: "return", size: 54)
                PadButton(key: .space, bridge: bridge, symbol: "space", size: 76)
            }
        }
    }
}

struct PadButton: View {
    let key: PadKey
    let bridge: WebBridge
    let symbol: String
    var size: CGFloat = 58
    @State private var pressed = false

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.34, weight: .bold))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(Circle().fill(.white.opacity(pressed ? 0.35 : 0.14)))
            .overlay(Circle().stroke(.white.opacity(0.25)))
            .scaleEffect(pressed ? 0.92 : 1)
            .contentShape(Circle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { _ in
                        guard !pressed else { return }
                        pressed = true
                        Haptics.select()
                        bridge.key("keydown", key)
                    }
                    .onEnded { _ in
                        pressed = false
                        bridge.key("keyup", key)
                    }
            )
            .accessibilityLabel(key.label)
            .accessibilityAddTraits(.isButton)
    }
}

/// Kleine Live-Vorschau einer HTML-Datei im Chat (wie ein Artefakt bei Claude); Antippen öffnet den Player.
struct HTMLThumbnail: View {
    let html: String
    let open: () -> Void
    @State private var image: UIImage?
    private static let shots: NSCache<NSString, UIImage> = { let c = NSCache<NSString, UIImage>(); c.countLimit = 24; return c }()

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            if let image = image ?? Self.shots.object(forKey: html as NSString) {
                Image(uiImage: image).resizable().scaledToFill()
                    .frame(height: 210).frame(maxWidth: .infinity).clipped()
            } else {
                HTMLPreview(html: HTMLPlayer.prepared(html), scrolls: false, still: { shot in
                    Self.shots.setObject(shot, forKey: html as NSString)
                    image = shot
                })
                .allowsHitTesting(false)
            }
            Label(html.contains("mythos-film.js") ? "Ansehen" : html.contains("mythos-web.js") ? "Öffnen" : HTMLPlayer.usesKeyboard(html) || html.contains("<canvas") || html.contains("mythos-spiel.js") ? "Spielen" : "Öffnen", systemImage: "play.fill")
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .glass(Capsule())
                .padding(10)
        }
        .frame(height: 210)
        .frame(maxWidth: .infinity)
        .background(Color.black)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .contentShape(Rectangle())
        .onTapGesture { open() }
    }
}
