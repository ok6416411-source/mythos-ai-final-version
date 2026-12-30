// Schlanke Markdown-Darstellung für Antworten: Überschriften, Absätze, Listen, Zitate, Code-Blöcke
// und Tabellen. Inline-Formatierung (fett, kursiv, Code, Links) übernimmt AttributedString.
import AVFoundation
import AVKit
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

enum MDBlock: Hashable {
    case heading(Int, String)
    case paragraph(String)
    case bullet([String])
    case numbered(Int, [String])
    case quote(String)
    case code(String, String)
    case table([String], [[String]])
    case image(String, String)
    case audio(String, String)
    case video(String)
    case rule
}

enum Markdown {
    /// Zeile, die nur aus einem Link auf eine Audiodatei besteht: „[Titel](https://….mp3)“ oder die nackte Adresse.
    static func audioLink(_ line: String) -> (url: String, title: String)? { mediaLink(line, types: "mp3|wav|m4a|aac|flac") }
    static func videoLink(_ line: String) -> String? { mediaLink(line, types: "mp4|m4v|mov")?.url }

    private static func mediaLink(_ line: String, types: String) -> (url: String, title: String)? {
        guard let start = line.range(of: "https://") else { return nil }
        var url = String(line[start.lowerBound...])
        var title = "Audio"
        if url.hasSuffix(")") {
            guard line.hasPrefix("["), let mid = line.range(of: "]("), mid.upperBound == start.lowerBound else { return nil }
            url.removeLast()
            title = String(line[line.index(after: line.startIndex)..<mid.lowerBound])
        } else if start.lowerBound != line.startIndex {
            return nil
        }
        let media = "^https://[^?#\\s()]+\\.(\(types))([?#][^\\s()]*)?$"
        guard url.range(of: media, options: [.regularExpression, .caseInsensitive]) != nil else { return nil }
        return (url, title)
    }

    /// Sieht der Inhalt eines Code-Blocks eher wie formatierter Text aus als wie Code?
    static func looksLikeProse(_ lines: [String]) -> Bool {
        var prose = 0, code = 0
        for raw in lines {
            let l = raw.trimmingCharacters(in: .whitespaces)
            if l.isEmpty { continue }
            if l.range(of: "^#{2,6} \\S", options: .regularExpression) != nil { prose += 2 }
            else if l.range(of: "^(\\*\\*[^*]+\\*\\*|\\*\\([^)]*\\)\\*|---+$|\\d+\\. \\p{L}|[-*] \\*\\*)", options: .regularExpression) != nil { prose += 1 }
            if l.range(of: "[{};]\\s*$|=>|^(def|function|import|from|const|let|var|class|public|private|return|if|for|while)\\b|</?[a-zA-Z][^>]*>|^\\$ |\\(\\)", options: .regularExpression) != nil { code += 1 }
        }
        return prose >= 3 && code * 6 <= prose
    }

    private final class Box { let blocks: [MDBlock]; init(_ b: [MDBlock]) { blocks = b } }
    private static let cache: NSCache<NSString, Box> = { let c = NSCache<NSString, Box>(); c.countLimit = 120; return c }()

    /// Zerlegte Antwort. Fertige Nachrichten werden beim Neuzeichnen nicht noch einmal zerlegt.
    static func blocks(_ text: String) -> [MDBlock] {
        let key = text as NSString
        if let done = cache.object(forKey: key) { return done.blocks }
        let result = parse(SmartUI.stripWork(text))
        cache.setObject(Box(result), forKey: key)
        return result
    }

    static func parse(_ text: String) -> [MDBlock] {
        var blocks: [MDBlock] = []
        let lines = text.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n")
        var i = 0
        var paragraph: [String] = []

        func flush() {
            let p = paragraph.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            if !p.isEmpty { blocks.append(.paragraph(p)) }
            paragraph = []
        }

        while i < lines.count {
            let line = lines[i]
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            if trimmed.hasPrefix("```") {
                flush()
                let lang = String(trimmed.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                // Eingerückter Block (z. B. in einer Liste): Einrückung der Zaun-Zeile von jeder Code-Zeile abziehen.
                let indent = line.prefix { $0 == " " || $0 == "\t" }.count
                var code: [String] = []
                i += 1
                while i < lines.count, !lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("```") {
                    let l = lines[i]
                    let lead = min(indent, l.prefix { $0 == " " || $0 == "\t" }.count)
                    code.append(String(l.dropFirst(lead))); i += 1
                }
                let closed = i < lines.count
                let body = code.joined(separator: "\n")
                // Verirrter Code-Zaun: Mythos hat normalen Text (Überschriften, Listen, fett) in einen Code-Block
                // gerutscht. Dann als Text zeigen statt als abgeschnittener Code-Kasten.
                let lowered = lang.lowercased()
                if (lowered.isEmpty && looksLikeProse(code)) || (["markdown", "md"].contains(lowered) && !closed && looksLikeProse(code)) {
                    blocks.append(contentsOf: parse(body))
                } else {
                    blocks.append(.code(lang, body))
                }
                i += 1
                continue
            }
            if trimmed.isEmpty { flush(); i += 1; continue }
            // Bild aus dem Internet: ![Beschreibung](https://…)
            if trimmed.hasPrefix("!["), let m = trimmed.range(of: "^!\\[([^\\]]*)\\]\\(((?:https|mythos-bild)://[^)\\s]+)\\)$", options: .regularExpression) {
                flush()
                let t = String(trimmed[m])
                let alt = t.drop(while: { $0 != "[" }).dropFirst().prefix(while: { $0 != "]" })
                let url = t.drop(while: { $0 != "(" }).dropFirst().dropLast()
                blocks.append(.image(String(url), String(alt)))
                i += 1; continue
            }
            if let video = videoLink(trimmed) {
                flush()
                blocks.append(.video(video))
                i += 1; continue
            }
            // Audiodatei in eigener Zeile (z. B. von Fish Audio): als Player zeigen statt nur als Link.
            if let audio = audioLink(trimmed) {
                flush()
                blocks.append(.audio(audio.url, audio.title))
                i += 1; continue
            }
            if let level = headingLevel(trimmed) {
                flush()
                blocks.append(.heading(level, String(trimmed.dropFirst(level)).trimmingCharacters(in: .whitespaces)))
                i += 1; continue
            }
            if let c = trimmed.first, "-*_".contains(c), trimmed.range(of: "^(-{3,}|\\*{3,}|_{3,})$", options: .regularExpression) != nil {
                flush(); blocks.append(.rule); i += 1; continue
            }
            if trimmed.hasPrefix("|"), i + 1 < lines.count, isTableDivider(lines[i + 1]) {
                flush()
                let header = cells(trimmed)
                var rows: [[String]] = []
                i += 2
                while i < lines.count, lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("|") {
                    rows.append(cells(lines[i])); i += 1
                }
                blocks.append(.table(header, rows))
                continue
            }
            if trimmed.hasPrefix(">") {
                flush()
                var quote: [String] = []
                while i < lines.count, lines[i].trimmingCharacters(in: .whitespaces).hasPrefix(">") {
                    quote.append(String(lines[i].trimmingCharacters(in: .whitespaces).dropFirst()).trimmingCharacters(in: .whitespaces)); i += 1
                }
                blocks.append(.quote(quote.joined(separator: "\n")))
                continue
            }
            if bulletText(line) != nil {
                flush()
                var items: [String] = []
                while i < lines.count, !lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("```") {
                    if let item = bulletText(lines[i]) { items.append(item) }
                    else if isContinuation(lines[i]), !items.isEmpty { items[items.count - 1] += " " + lines[i].trimmingCharacters(in: .whitespaces) }
                    else { break }
                    i += 1
                }
                blocks.append(.bullet(items))
                continue
            }
            if let (start, _) = numberedItem(line) {
                flush()
                var items: [String] = []
                while i < lines.count, !lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("```") {
                    if let (_, item) = numberedItem(lines[i]) { items.append(item) }
                    else if isContinuation(lines[i]), !items.isEmpty { items[items.count - 1] += " " + lines[i].trimmingCharacters(in: .whitespaces) }
                    else { break }
                    i += 1
                }
                blocks.append(.numbered(start, items))
                continue
            }
            paragraph.append(line)
            i += 1
        }
        flush()
        return blocks
    }

    private static func headingLevel(_ s: String) -> Int? {
        let hashes = s.prefix { $0 == "#" }.count
        guard (1...6).contains(hashes), s.dropFirst(hashes).first == " " else { return nil }
        return hashes
    }

    private static func bulletText(_ line: String) -> String? {
        let t = line.trimmingCharacters(in: .whitespaces)
        for marker in ["- ", "* ", "• ", "+ "] where t.hasPrefix(marker) {
            var item = String(t.dropFirst(2))
            if item.hasPrefix("[ ] ") { item = "☐ " + item.dropFirst(4) }
            if item.hasPrefix("[x] ") || item.hasPrefix("[X] ") { item = "☑︎ " + item.dropFirst(4) }
            return item
        }
        return nil
    }

    private static func numberedItem(_ line: String) -> (Int, String)? {
        let t = line.trimmingCharacters(in: .whitespaces)
        guard t.first?.isNumber == true, let r = t.range(of: "^\\d{1,3}[.)] ", options: .regularExpression) else { return nil }
        let n = Int(t[r].dropLast(2)) ?? 1
        return (n, String(t[r.upperBound...]))
    }

    /// Eingerückte Folgezeile eines Listenpunkts.
    private static func isContinuation(_ line: String) -> Bool {
        line.hasPrefix("  ") && !line.trimmingCharacters(in: .whitespaces).isEmpty
    }

    private static func isTableDivider(_ line: String) -> Bool {
        let t = line.trimmingCharacters(in: .whitespaces)
        return t.hasPrefix("|") && t.range(of: "^\\|?[\\s:|-]+\\|?$", options: .regularExpression) != nil && t.contains("-")
    }

    private static func cells(_ line: String) -> [String] {
        var t = line.trimmingCharacters(in: .whitespaces)
        if t.hasPrefix("|") { t.removeFirst() }
        if t.hasSuffix("|") { t.removeLast() }
        return t.components(separatedBy: "|").map { $0.trimmingCharacters(in: .whitespaces) }
    }

    static func inline(_ text: String) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace,
                                                              failurePolicy: .returnPartiallyParsedIfPossible)
        return (try? AttributedString(markdown: text, options: options)) ?? AttributedString(text)
    }
}

struct MarkdownView: View, Equatable {
    let text: String
    /// Entsteht die Antwort gerade noch (oder wird sie getestet)?
    var live = false
    static func == (a: MarkdownView, b: MarkdownView) -> Bool { a.text == b.text && a.live == b.live }
    private var blocks: [MDBlock] { Markdown.blocks(text) }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
                view(for: block)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func view(for block: MDBlock) -> some View {
        switch block {
        case let .heading(level, text):
            Text(Markdown.inline(text))
                .font(level <= 1 ? .title3.bold() : level == 2 ? .headline : .subheadline.bold())
                .padding(.top, 4)
        case let .paragraph(text):
            Text(Markdown.inline(text)).textSelection(.enabled)
        case let .bullet(items):
            VStack(alignment: .leading, spacing: 5) {
                ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("•").foregroundStyle(Theme.accent)
                        Text(Markdown.inline(item)).textSelection(.enabled)
                    }
                }
            }
        case let .numbered(start, items):
            VStack(alignment: .leading, spacing: 5) {
                ForEach(Array(items.enumerated()), id: \.offset) { index, item in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("\(start + index).").monospacedDigit().foregroundStyle(.secondary)
                        Text(Markdown.inline(item)).textSelection(.enabled)
                    }
                }
            }
        case let .quote(text):
            Text(Markdown.inline(text))
                .foregroundStyle(.secondary)
                .padding(.leading, 12)
                .overlay(alignment: .leading) { Rectangle().fill(Theme.accent.opacity(0.6)).frame(width: 3) }
        case let .code(lang, code):
            if lang.lowercased() == SmartUI.language {
                SmartUIBlockView(raw: code)
            } else if lang.lowercased() == WidgetSpec.language {
                WidgetCardView(raw: code, live: live)
            } else if let file = ResultCard.file(lang, code, live: live) {
                ResultCard(file: file, html: code, live: live)
            } else if lang.lowercased().hasPrefix("datei:") {
                FileCardView(spec: String(lang.dropFirst(6)), content: code)
            } else {
                CodeBlockView(language: lang, code: code)
            }
        case let .table(header, rows):
            TableBlockView(header: header, rows: rows)
        case let .image(url, alt):
            WebImageView(url: url, alt: alt)
        case let .audio(url, title):
            AudioLinkView(url: url, title: title)
        case let .video(url):
            if let link = URL(string: url) {
                VStack(alignment: .leading, spacing: 8) {
                    InlineVideo(url: link)
                        .aspectRatio(16 / 9, contentMode: .fit)
                        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    ShareLink(item: link) { Label("Teilen", systemImage: "square.and.arrow.up").font(.footnote) }
                        .foregroundStyle(.secondary)
                }
            }
        case .rule:
            Divider()
        }
    }
}

/// Video aus dem Netz direkt im Chat, mit Vollbild. Hält an, sobald es verschwindet.
struct InlineVideo: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> AVPlayerViewController {
        // Ton auch bei stummgeschaltetem iPhone – außer ein Gespräch läuft gerade.
        let session = AVAudioSession.sharedInstance()
        if session.category != .playAndRecord { try? session.setCategory(.playback) }
        let screen = AVPlayerViewController()
        let player = AVPlayer()
        screen.player = player
        screen.updatesNowPlayingInfoCenter = false
        Task { @MainActor in
            if let spare = Kit.editBackup(url), await !Self.reachable(url) {
                player.replaceCurrentItem(with: AVPlayerItem(asset: AVURLAsset(url: spare, options: [AVURLAssetOverrideMIMETypeKey: "video/mp4"])))
            } else {
                player.replaceCurrentItem(with: AVPlayerItem(url: url))
            }
        }
        return screen
    }

    private static func reachable(_ url: URL) async -> Bool {
        var req = URLRequest(url: url, timeoutInterval: 6)
        req.httpMethod = "HEAD"
        guard let (_, response) = try? await URLSession.shared.data(for: req) else { return false }
        return (response as? HTTPURLResponse)?.statusCode == 200
    }

    func updateUIViewController(_ screen: AVPlayerViewController, context: Context) {}

    static func dismantleUIViewController(_ screen: AVPlayerViewController, coordinator: ()) { screen.player?.pause() }
}

/// Audiodatei aus dem Netz mit Abspielen und Teilen. Geladen wird erst beim Antippen.
struct AudioLinkView: View {
    let url: String
    let title: String
    @State private var player: AVPlayer?
    @State private var playing = false

    var body: some View {
        HStack(spacing: 12) {
            Button(action: toggle) {
                Image(systemName: playing ? "pause.circle.fill" : "play.circle.fill").font(.system(size: 34))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(playing ? "Pause" : "Abspielen")
            Text(title).font(.subheadline).lineLimit(2)
            Spacer(minLength: 0)
            if let link = URL(string: url) {
                ShareLink(item: link) { Image(systemName: "square.and.arrow.up") }
                    .accessibilityLabel("Teilen")
            }
        }
        .padding(12)
        .background(Theme.codeBackground, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .onReceive(NotificationCenter.default.publisher(for: .AVPlayerItemDidPlayToEndTime)) { note in
            guard let item = player?.currentItem, (note.object as? AVPlayerItem) === item else { return }
            playing = false
            player?.seek(to: .zero)
        }
        .onDisappear { player?.pause(); playing = false }
    }

    private func toggle() {
        if playing { player?.pause(); playing = false; return }
        if player == nil, let link = URL(string: url) { player = AVPlayer(url: link) }
        guard let player else { return }
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        try? AVAudioSession.sharedInstance().setActive(true)
        player.play()
        playing = true
    }
}

struct CodeBlockView: View {
    let language: String
    let code: String
    @State private var copied = false
    @State private var showCode = false
    @State private var preview = false
    @State private var showAll = false

    /// Tausende Zeilen in einem Stück zu setzen friert die App ein: im Chat steht der Anfang, alles zeigt der Leser.
    private static let maxLines = 60
    private var head: (text: String, lines: Int) {
        var lines = 1
        var cut: String.Index?
        for i in code.utf8.indices where code.utf8[i] == 10 {
            if lines == Self.maxLines { cut = i }
            lines += 1
        }
        let start = cut.map { String(code[..<$0]) } ?? code
        return (start.utf8.count > 6000 ? String(start.prefix(6000)) : start, lines)
    }

    private var isSVG: Bool {
        language.lowercased() == "svg" || (language.isEmpty || language.lowercased() == "xml") && code.trimmingCharacters(in: .whitespacesAndNewlines).hasPrefix("<svg")
    }
    private var isHTML: Bool { ["html", "htm"].contains(language.lowercased()) }

    var body: some View {
        if isSVG {
            // Grafiken (/grafik) erscheinen direkt als Bild, der Code nur auf Wunsch.
            VStack(alignment: .leading, spacing: 8) {
                Group {
                    if code.contains("</svg>") {
                        HTMLPreview(html: Self.svgPage(code), scrolls: false)
                    } else {
                        ZStack {
                            Theme.codeBackground
                            Label("Zeichnet …", systemImage: "paintbrush.pointed").foregroundStyle(.secondary)
                        }
                    }
                }
                    .aspectRatio(Self.aspect(of: code), contentMode: .fit)
                    .frame(maxWidth: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
                    .onTapGesture { preview = true }
                HStack(spacing: 16) {
                    Button { withAnimation(.snappy) { showCode.toggle() } } label: {
                        Label(showCode ? "Code ausblenden" : "Code anzeigen", systemImage: "chevron.left.forwardslash.chevron.right")
                    }
                    ShareLink(item: code, preview: SharePreview("grafik.svg")) { Label("SVG", systemImage: "square.and.arrow.up") }
                }
                .font(.footnote)
                .foregroundStyle(.secondary)
                .buttonStyle(.borderless)
                // Als echtes Pixelbild sichern: PNG oder P6 (.ppm), mindestens 1024 px an der langen Seite.
                if code.contains("</svg>") { PixelBar(svg: code) }
                if showCode { codeBox }
            }
            .sheet(isPresented: $preview) { PreviewSheet(title: "Grafik", html: Self.svgPage(code)) }
        } else {
            codeBox
                .fullScreenCover(isPresented: $preview) { HTMLPlayer(title: "Vorschau", html: code) }
        }
    }

    private var codeBox: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(language.isEmpty ? "Code" : language).font(.caption.monospaced()).foregroundStyle(.secondary)
                Spacer()
                if isHTML {
                    Button { preview = true } label: { Label("Vorschau", systemImage: "play.fill").font(.caption) }
                        .buttonStyle(.borderless)
                        .padding(.trailing, 10)
                }
                Button {
                    UIPasteboard.general.string = GameEngine.complete(code)
                    copied = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { copied = false }
                } label: {
                    Label(copied ? "Kopiert" : "Kopieren", systemImage: copied ? "checkmark" : "doc.on.doc").font(.caption)
                }
                .buttonStyle(.borderless)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            Divider()
            ScrollView(.horizontal, showsIndicators: false) {
                Text(head.text)
                    .font(.system(.footnote, design: .monospaced))
                    .textSelection(.enabled)
                    .padding(12)
            }
            if head.text.utf8.count < code.utf8.count {
                Divider()
                Button { showAll = true } label: {
                    Label("Alle \(head.lines) Zeilen ansehen", systemImage: "arrow.up.left.and.arrow.down.right")
                        .font(.caption.weight(.medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.borderless)
            }
        }
        .background(Theme.codeBackground)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
        .sheet(isPresented: $showAll) { TextReader(title: language.isEmpty ? "Code" : language, text: code, mono: true) }
    }
}

extension CodeBlockView {
    static func svgPage(_ svg: String) -> String {
        """
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>html,body{margin:0;height:100%;background:transparent}body{display:flex;align-items:center;justify-content:center}
        svg{width:100%;height:100%;display:block}</style></head><body>\(svg)</body></html>
        """
    }

    /// Seitenverhältnis aus der viewBox („0 0 1600 900“ → 16:9).
    static func aspect(of svg: String) -> CGFloat {
        guard let r = svg.range(of: "viewBox=\"[^\"]+\"", options: .regularExpression) else { return 16.0 / 9.0 }
        let nums = svg[r].dropFirst(9).dropLast().split(whereSeparator: { $0 == " " || $0 == "," }).compactMap { Double($0) }
        guard nums.count == 4, nums[2] > 0, nums[3] > 0 else { return 16.0 / 9.0 }
        return CGFloat(max(0.4, min(3, nums[2] / nums[3])))
    }
}

/// HTML/SVG anzeigen, ohne Zugriff auf andere Seiten.
struct HTMLPreview: UIViewRepresentable {
    let html: String
    var scrolls = true
    /// Nur für die kleine Vorschau im Chat: nach kurzer Zeit anhalten und als Standbild abliefern.
    var still: ((UIImage) -> Void)?

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .nonPersistent()
        let controller = WKUserContentController()
        let voice = AnimationVoice.attach(to: controller)
        config.userContentController = controller
        let view = WKWebView(frame: .zero, configuration: config)
        voice.web = view
        context.coordinator.voice = voice
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.isScrollEnabled = scrolls
        view.scrollView.bounces = scrolls
        view.loadHTMLString(html, baseURL: nil)
        context.coordinator.last = html
        if let still { context.coordinator.freeze = Task { @MainActor [weak view] in await Self.freeze(view, still) } }
        return view
    }

    /// Ein Spiel in der Chatliste darf nicht dauerhaft rechnen: erst die Animation anhalten, dann durch ein Bild ersetzen.
    @MainActor
    private static func freeze(_ view: WKWebView?, _ still: (UIImage) -> Void) async {
        try? await Task.sleep(nanoseconds: 2_600_000_000)
        guard !Task.isCancelled, let view else { return }
        _ = try? await view.evaluateJavaScript("window.requestAnimationFrame=function(){return 0};(function(){var n=setTimeout(function(){},0);while(n--){clearTimeout(n);clearInterval(n)}})();document.querySelectorAll('audio,video').forEach(function(m){m.pause()});0")
        guard !Task.isCancelled, let image = try? await view.takeSnapshot(configuration: nil), image.hasContent else { return }
        still(image)
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        guard context.coordinator.last != html else { return }
        context.coordinator.last = html
        view.loadHTMLString(html, baseURL: nil)
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        coordinator.freeze?.cancel()
        coordinator.voice?.detach(from: view.configuration.userContentController)
    }

    func makeCoordinator() -> Coordinator { Coordinator() }
    final class Coordinator { var last = ""; var voice: AnimationVoice?; var freeze: Task<Void, Never>? }
}

extension UIImage {
    /// Ist mehr als eine einzige Fläche zu sehen? (Manche 3D-Seiten liefern beim Abfotografieren nur Schwarz.)
    var hasContent: Bool {
        let side = 12
        var px = [UInt8](repeating: 0, count: side * side * 4)
        guard let cg = cgImage, let ctx = CGContext(data: &px, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
                                                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: side, height: side))
        let light = stride(from: 0, to: px.count, by: 4).map { Int(px[$0]) + Int(px[$0 + 1]) + Int(px[$0 + 2]) }
        return (light.max() ?? 0) - (light.min() ?? 0) > 30
    }
}

/// Langer Text am Stück, flüssig auch bei zehntausenden Zeilen (UITextView setzt nur, was man sieht).
struct TextReader: View {
    let title: String
    let text: String
    var mono = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Reader(text: text, mono: mono)
                .ignoresSafeArea(edges: .bottom)
                .background(Theme.background.ignoresSafeArea())
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("Kopieren") { UIPasteboard.general.string = GameEngine.complete(text); Haptics.success() } }
                    ToolbarItem(placement: .topBarTrailing) { Button("Fertig") { dismiss() } }
                }
        }
    }

    private struct Reader: UIViewRepresentable {
        let text: String
        let mono: Bool
        func makeUIView(context: Context) -> UITextView {
            let v = UITextView()
            v.isEditable = false
            v.backgroundColor = .clear
            v.textContainerInset = UIEdgeInsets(top: 12, left: 12, bottom: 40, right: 12)
            v.layoutManager.allowsNonContiguousLayout = true
            v.font = mono ? .monospacedSystemFont(ofSize: 12, weight: .regular) : .preferredFont(forTextStyle: .body)
            v.textColor = .label
            v.text = text
            return v
        }
        func updateUIView(_ view: UITextView, context: Context) {}
    }
}

struct PreviewSheet: View {
    let title: String
    let html: String
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            HTMLPreview(html: html)
                .ignoresSafeArea(edges: .bottom)
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
    }
}

struct TableBlockView: View {
    let header: [String]
    let rows: [[String]]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leading, horizontalSpacing: 14, verticalSpacing: 8) {
                GridRow {
                    ForEach(Array(header.enumerated()), id: \.offset) { _, cell in
                        Text(Markdown.inline(cell)).font(.subheadline.bold())
                    }
                }
                Divider().gridCellUnsizedAxes(.horizontal)
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    GridRow {
                        ForEach(0..<header.count, id: \.self) { c in
                            Text(Markdown.inline(c < row.count ? row[c] : "")).font(.subheadline)
                        }
                    }
                }
            }
            .padding(12)
        }
        .background(Theme.codeBackground)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
    }
}

// MARK: - Fertige Seite, App oder fertiges Spiel

/// Ruhige Karte statt eines langen Code-Blocks: Name, Vorschau, „Öffnen“. Den Code gibt es auf Wunsch dahinter.
/// Solange Mythos schreibt oder testet, bleibt die Karte klein und gleich hoch; der Stand steht in der einen Zeile darunter.
struct ResultCard: View {
    let file: String
    let html: String
    let live: Bool
    @State private var open = false
    @State private var showCode = false

    /// Dateiname, wenn der Block eine ganze Seite ist, sonst nil.
    static func file(_ lang: String, _ code: String, live: Bool) -> String? {
        let l = lang.lowercased()
        let path = l.hasPrefix("datei:") ? String(lang.dropFirst(6)).trimmingCharacters(in: .whitespaces) : ""
        guard ["html", "htm"].contains(l) || path.lowercased().hasSuffix(".html") || path.lowercased().hasSuffix(".htm") else { return nil }
        let start = code.prefix(400).lowercased()
        guard start.contains("<!doctype") || start.contains("<html") || (live && code.count < 16) else { return nil }
        return path.isEmpty ? "index.html" : (path as NSString).lastPathComponent
    }

    private var title: String {
        guard let r = html.prefix(6000).range(of: "<title>[^<]{1,80}</title>", options: [.regularExpression, .caseInsensitive]) else {
            return live ? "Neues Projekt" : file
        }
        return String(html[r]).replacingOccurrences(of: "</?title>", with: "", options: [.regularExpression, .caseInsensitive])
            .replacingOccurrences(of: "&amp;", with: "&").trimmingCharacters(in: .whitespacesAndNewlines)
    }
    private var kind: String {
        html.contains("mythos-spiel.js") ? "Spiel" : html.contains("mythos-film.js") ? "Film" : html.contains("mythos-web.js") ? "Website" : "Web-App"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.headline).lineLimit(1)
                    Text(live ? "Entsteht gerade" : kind).font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                if !live {
                    Menu {
                        Button { showCode = true } label: { Label("Code ansehen", systemImage: "chevron.left.forwardslash.chevron.right") }
                        Button { UIPasteboard.general.string = GameEngine.complete(html); Haptics.success() } label: { Label("Code kopieren", systemImage: "doc.on.doc") }
                        ShareLink(item: SharedFile(name: file, content: html, base64: false), preview: SharePreview(title)) {
                            Label("Datei teilen", systemImage: "square.and.arrow.up")
                        }
                    } label: {
                        Image(systemName: "ellipsis").font(.body.weight(.semibold)).foregroundStyle(.secondary)
                            .frame(width: 34, height: 34).contentShape(Circle())
                    }
                    .accessibilityLabel("Mehr")
                    Button { Haptics.tap(); open = true } label: {
                        Text("Öffnen").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.onAccent)
                            .padding(.horizontal, 16).frame(height: 34).background(Theme.accent, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            if !live, html.range(of: "</html>", options: [.caseInsensitive, .backwards]) != nil {
                HTMLThumbnail(html: html) { open = true }
                    .padding(.horizontal, 8)
                    .padding(.bottom, 8)
            }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .fullScreenCover(isPresented: $open) { HTMLPlayer(title: title, html: html) }
        .sheet(isPresented: $showCode) { TextReader(title: file, text: html, mono: true) }
    }
}

// MARK: - Dateien, die Mythos schickt (```datei:name.endung)

struct FileCardView: View {
    /// „ordner/name.ext“ oder „name.png;base64“
    let spec: String
    let content: String
    @State private var showCode = false
    @State private var preview = false

    private var path: String { spec.components(separatedBy: ";").first?.trimmingCharacters(in: .whitespaces) ?? spec }
    private var isBase64: Bool { spec.lowercased().hasSuffix(";base64") }
    private var name: String { (path as NSString).lastPathComponent.isEmpty ? "datei.txt" : (path as NSString).lastPathComponent }
    private var ext: String { (name as NSString).pathExtension.lowercased() }
    private var canPreview: Bool { ["html", "htm", "svg"].contains(ext) && !isBase64 }
    private var icon: String {
        switch ext {
        case "html", "htm", "js", "ts", "py", "java", "swift", "css", "json", "sh": return "chevron.left.forwardslash.chevron.right"
        case "csv", "xlsx", "tsv": return "tablecells"
        case "svg", "png", "jpg", "jpeg", "gif", "webp": return "photo"
        case "ics": return "calendar"
        case "md", "txt", "doc", "docx", "pdf": return "doc.text"
        default: return "doc"
        }
    }
    private var sizeText: String { ByteCountFormatter.string(fromByteCount: Int64(isBase64 ? content.utf8.count * 3 / 4 : content.utf8.count), countStyle: .file) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.title3)
                    .foregroundStyle(Theme.accent)
                    .frame(width: 42, height: 42)
                    .background(Theme.accent.opacity(0.14), in: RoundedRectangle(cornerRadius: 13, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(path).font(.subheadline.weight(.semibold)).lineLimit(1).truncationMode(.middle)
                    Text("\(ext.uppercased()) · \(sizeText)").font(.caption).foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                ShareLink(item: SharedFile(name: name, content: content, base64: isBase64), preview: SharePreview(name)) {
                    Image(systemName: "square.and.arrow.down")
                        .font(.body.weight(.semibold))
                        .frame(width: 38, height: 38)
                        .glass(Circle(), interactive: true)
                }
                .accessibilityLabel("Datei sichern oder teilen")
            }
            .padding(12)
            if canPreview && ext != "svg" && content.range(of: "</html>", options: .caseInsensitive) != nil {
                HTMLThumbnail(html: content) { preview = true }
                    .padding(.horizontal, 12)
                    .padding(.bottom, 10)
            }
            HStack(spacing: 18) {
                if canPreview {
                    Button { preview = true } label: { Label(ext == "svg" ? "Ansehen" : "Vollbild", systemImage: ext == "svg" ? "eye" : "arrow.up.left.and.arrow.down.right") }
                }
                if !isBase64 {
                    Button { withAnimation(.snappy) { showCode.toggle() } } label: {
                        Label(showCode ? "Inhalt ausblenden" : "Inhalt anzeigen", systemImage: "text.alignleft")
                    }
                }
            }
            .font(.footnote)
            .buttonStyle(.borderless)
            .padding(.horizontal, 14)
            .padding(.bottom, 12)
            if showCode {
                CodeBlockView(language: ext, code: content)
                    .padding([.horizontal, .bottom], 10)
            }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
        .fullScreenCover(isPresented: $preview) {
            if ext == "svg" { PreviewSheet(title: name, html: CodeBlockView.svgPage(content)) }
            else { HTMLPlayer(title: name, html: content) }
        }
    }
}

/// Datei für das Teilen-Menü („In Dateien sichern“, AirDrop, Mail …).
struct SharedFile: Transferable {
    let name: String
    let content: String
    var base64 = false

    /// Erst beim Teilen zusammensetzen, nicht bei jedem Neuzeichnen des Chats.
    var data: Data {
        if base64 { return Data(base64Encoded: content.filter { !$0.isWhitespace }) ?? Data() }
        return Data(GameEngine.complete(content).utf8)
    }

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .data) { file in
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent("mythos-dateien", isDirectory: true)
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let url = folder.appendingPathComponent(file.name)
            try? FileManager.default.removeItem(at: url)
            try file.data.write(to: url)
            return SentTransferredFile(url)
        }
    }
}

/// Foto aus dem Internet in einer Antwort (Markdown-Bild).
struct WebImageView: View {
    let url: String
    let alt: String
    @State private var full = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            AsyncImage(url: ToolImages.fileURL(url) ?? URL(string: url)) { phase in
                switch phase {
                case .success(let image):
                    image.resizable().scaledToFit()
                        .onTapGesture { full = true }
                case .failure:
                    Label(alt.isEmpty ? "Bild nicht verfügbar" : alt, systemImage: "photo")
                        .font(.footnote).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, minHeight: 80)
                default:
                    Theme.codeBackground.frame(height: 200).overlay(ProgressView())
                }
            }
            .frame(maxWidth: .infinity, maxHeight: 360)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            if !alt.isEmpty {
                Text(alt).font(.caption).foregroundStyle(.secondary)
            }
        }
        .sheet(isPresented: $full) {
            AttachmentViewer(attachment: ChatAttachment(url: url, name: alt.isEmpty ? "Bild" : alt, mime: "image/jpeg"))
        }
    }
}
