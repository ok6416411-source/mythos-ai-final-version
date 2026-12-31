// Werkbank (mythos-code-shared/werkbank.js): Große Wünsche baut Mythos selbst, Schritt für Schritt, in mehreren Dateien.
// Nach jedem Schritt läuft das Projekt unsichtbar, und ein Bericht darüber geht in den nächsten Schritt. Dieselben Regeln wie auf der Website.
import JavaScriptCore
import SwiftUI
import WebKit

/// Dateien eines Schritts und ob es danach lief.
struct BankStepInfo: Codable, Equatable {
    struct File: Codable, Equatable { var path: String; var kind: String; var lines: Int; var n: Int? }
    /// Ein einzelner Arbeitsschritt zum Aufklappen: Datei mit Code oder Lauf mit Ausgabe.
    struct Act: Codable, Equatable { var kind: String; var title: String; var code: String?; var out: String?; var ok: Bool?; var pass: Int?; var all: Int? }
    var n: Int
    var changed: [File]
    var ok: Bool?
    var note: String?
    var acts: [Act]?

    var json: [String: Any] { BankProject.object(self) }
}

struct BankProject: Codable, Equatable {
    var title: String
    var files: [String: String]
    var wish: String
    var log: [String]

    var json: [String: Any] { Self.object(self) }
    static func object<T: Encodable>(_ value: T) -> [String: Any] {
        ((try? JSONEncoder().encode(value)).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]) ?? [:]
    }
    /// Alle Dateien als eine Seite, die überall läuft.
    @MainActor var page: String { Bench.kit?.invokeMethod("bundle", withArguments: [files])?.toString() ?? "" }
}

/// Der laufende Bau. Der Zustand lebt im JavaScript-Kontext der App.
@MainActor
final class Bench {
    static let kit: JSValue? = {
        guard let v = SmartUI.shared?.objectForKeyedSubscript("MythosBank"), v.isObject else { return nil }
        return v
    }()

    private let kit: JSValue
    private let state: JSValue

    init?(wish: String, project: BankProject?) {
        guard let kit = Self.kit, let state = kit.invokeMethod("begin", withArguments: [project?.wish ?? wish]), state.isObject else { return nil }
        self.kit = kit
        self.state = state
        guard let project else { return }
        state.setValue(project.files, forProperty: "files")
        state.setValue(project.files, forProperty: "good")
        state.setValue(project.log, forProperty: "log")
        state.setValue(4, forProperty: "n")
        state.setValue(project.wish + "\n\nNEUE NACHRICHT DES NUTZERS (hat jetzt Vorrang): " + wish, forProperty: "wish")
        state.setValue("Das Projekt lief zuletzt ohne Fehler. Setz jetzt die neue Nachricht um.", forProperty: "report")
    }

    var system: String { kit.invokeMethod("system", withArguments: [state])?.toString() ?? "" }
    var next: String { kit.invokeMethod("next", withArguments: [state])?.toString() ?? "" }
    var isGame: Bool { kit.invokeMethod("isGame", withArguments: [state])?.toBool() ?? false }
    private func text(_ key: String) -> String { state.forProperty(key)?.toString() ?? "" }
    private func files(_ key: String) -> [String: String]? { state.forProperty(key)?.toObject() as? [String: String] }

    /// Der letzte Stand, der lief, sonst der aktuelle.
    var project: BankProject? {
        guard let files = files("good") ?? files("files"), let html = files["index.html"] else { return nil }
        let title = html.range(of: "(?<=<title>)[^<]{1,60}", options: .regularExpression).map { String(html[$0]) } ?? "Projekt"
        let log = (state.forProperty("log")?.toObject() as? [String]) ?? []
        return BankProject(title: title.trimmingCharacters(in: .whitespacesAndNewlines), files: files, wish: text("wish"), log: Array(log.suffix(20)))
    }

    private var steps: [Any] = []

    /// Antwort übernehmen. finished = wirklich fertig, early = zu früh aufgehört.
    func take(_ answer: String) -> (say: String, info: BankStepInfo, finished: Bool, early: Bool) {
        let r = kit.invokeMethod("take", withArguments: [state, answer])
        let changed = ((r?.forProperty("changed")?.toObject() as? [[String: Any]]) ?? []).map {
            BankStepInfo.File(path: $0["path"] as? String ?? "", kind: $0["kind"] as? String ?? "write",
                              lines: ($0["lines"] as? NSNumber)?.intValue ?? 0, n: ($0["n"] as? NSNumber)?.intValue)
        }
        steps = (r?.forProperty("check")?.toObject() as? [Any]) ?? []
        problems = (r?.forProperty("problems")?.toObject() as? [String]) ?? []
        let n = Int(state.forProperty("n")?.toInt32() ?? 0), idle = Int(state.forProperty("idle")?.toInt32() ?? 0)
        let done = r?.forProperty("done")?.toBool() ?? false
        let early = done && (n < 4 || text("report").contains("FEHLER:")) && idle < 2
        if early { state.setValue(idle + 1, forProperty: "idle") }
        let say = r?.forProperty("say")?.toString() ?? ""
        return (say, BankStepInfo(n: n, changed: changed), done && !early, early)
    }

    private var problems: [String] = []

    func report(_ run: BenchRun.Result, unfinished: Bool) {
        var r: [String: Any] = ["errors": run.errors, "look": run.look]
        if let m = run.measured { r["m"] = m }
        _ = kit.invokeMethod("report", withArguments: [state, r, problems])
        if unfinished { state.setValue(text("report") + "\nEs ist noch nicht fertig.", forProperty: "report") }
    }

    /// Was im letzten Schritt wirklich passiert ist (Dateien, danach der Lauf).
    var acts: [BankStepInfo.Act] {
        guard let list = state.forProperty("acts")?.toObject() as? [[String: Any]], let data = try? JSONSerialization.data(withJSONObject: list) else { return [] }
        return (try? JSONDecoder().decode([BankStepInfo.Act].self, from: data)) ?? []
    }

    /// Seite mit Augen: startet das Projekt, bedient es und beschreibt, was zu sehen ist.
    var testPage: String? {
        guard let files = files("files"), files["index.html"] != nil, let eyes = kit.forProperty("EYES")?.toString() else { return nil }
        let data = (try? JSONSerialization.data(withJSONObject: steps)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        let go = "<script>addEventListener('load',function(){setTimeout(function(){__augen.run(" + data.replacingOccurrences(of: "<", with: "\\u003c")
            + "," + (isGame ? "true" : "false") + ").then(function(r){webkit.messageHandlers.mythosBank.postMessage(JSON.stringify(r))})},2200)})</script>"
        return kit.invokeMethod("bundle", withArguments: [files, eyes + go])?.toString()
    }

    /// Neues vom Nutzer während der Arbeit.
    func hear(_ tasks: [String]) { if !tasks.isEmpty { _ = kit.invokeMethod("hear", withArguments: [state, tasks]) } }
    /// Schreibt Mythos gerade eine große fertige Datei komplett neu? Dann abbrechen und nur die Änderung holen.
    func heavy(_ partial: String) -> Bool { !(kit.invokeMethod("heavy", withArguments: [state, partial])?.toString() ?? "").isEmpty }
    /// Die übernommene Datei lief gar nicht: kein letzter guter Stand.
    func forgetGood() { state.setValue(NSNull(), forProperty: "good") }

    /// Während der Text ankommt: die Sätze zeigen, den Code nur als Statuszeile.
    static func view(_ answer: String) -> (say: String, status: String) {
        let cut = answer.range(of: "<tool|```", options: .regularExpression)
        let say = String(cut.map { answer[..<$0.lowerBound] } ?? answer[...]).trimmingCharacters(in: .whitespacesAndNewlines)
        guard cut != nil else { return (say, "Überlegt den nächsten Schritt …") }
        guard let open = answer.range(of: "<tool name=\"(write|edit)\" path=\"[^\"]+\"", options: [.regularExpression, .backwards]) else {
            return (say, "Schreibt Code …")
        }
        let parts = answer[open].split(separator: "\"", omittingEmptySubsequences: false).map(String.init)
        guard parts.count > 3 else { return (say, "Schreibt Code …") }
        let lines = answer[open.upperBound...].reduce(1) { $1 == "\n" ? $0 + 1 : $0 }
        return (say, parts[1] == "edit" ? "Ändert \(parts[3]) …" : "Schreibt \(parts[3]) (\(lines) Zeilen) …")
    }
}

/// Startet das Projekt unsichtbar hinter der App und liefert den Bericht der Seite.
@MainActor
final class BenchRun: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    struct Result { var errors: [String] = []; var look = ""; var measured: [String: Any]? }

    private var done: ((Result) -> Void)?
    private var web: WKWebView?

    static func run(_ bench: Bench) async -> Result {
        guard let page = bench.testPage else { return Result(errors: ["index.html fehlt noch."]) }
        // Im Hintergrund zeichnet iOS nicht: warten, bis die App wieder vorne ist.
        while UIApplication.shared.applicationState != .active {
            if Task.isCancelled { return Result() }
            try? await Task.sleep(nanoseconds: 700_000_000)
        }
        guard let window = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first else { return Result() }
        let size = bench.isGame ? CGSize(width: 700, height: 394) : CGSize(width: 390, height: 760)
        let test = BenchRun()
        return await withTaskCancellationHandler {
            await withCheckedContinuation { next in test.start(page, size: size, in: window) { next.resume(returning: $0) } }
        } onCancel: {
            Task { @MainActor in test.finish(Result()) }
        }
    }

    private func start(_ html: String, size: CGSize, in window: UIWindow, done: @escaping (Result) -> Void) {
        self.done = done
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name: "mythosBank")
        let view = WKWebView(frame: CGRect(origin: .zero, size: size), configuration: config)
        view.isUserInteractionEnabled = false
        view.accessibilityElementsHidden = true
        view.navigationDelegate = self
        window.insertSubview(view, at: 0)
        web = view
        view.loadHTMLString(html, baseURL: URL(string: "https://test.mythos.local/"))
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 45_000_000_000)
            self.finish(Result(errors: ["Die Seite antwortet nicht mehr (Endlosschleife oder viel zu langsam)."]))
        }
    }

    private func finish(_ result: Result) {
        guard let done else { return }
        self.done = nil
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "mythosBank")
        web?.stopLoading()
        web?.removeFromSuperview()
        web = nil
        done(result)
    }

    nonisolated func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        MainActor.assumeIsolated {
            let raw = (message.body as? String).flatMap { try? JSONSerialization.jsonObject(with: Data($0.utf8)) } as? [String: Any]
            finish(Result(errors: Array(((raw?["errors"] as? [Any]) ?? []).prefix(10)).map { "\($0)" },
                          look: String(((raw?["look"] as? String) ?? "").prefix(12_000)), measured: raw?["m"] as? [String: Any]))
        }
    }

    nonisolated func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        MainActor.assumeIsolated { finish(Result(errors: ["Die Seite ist abgestürzt (zu viel Speicher oder Endlosschleife)."])) }
    }
}

/// Eine leise Zeile unter jedem Schritt: welche Dateien, und ob es danach lief.
struct BankStepLine: View {
    let step: BankStepInfo
    @State private var open = false

    private var acts: [BankStepInfo.Act] { step.acts ?? [] }
    private var run: BankStepInfo.Act? { acts.first { $0.kind == "run" } }

    var body: some View {
        if !line.isEmpty {
            Button { Haptics.tap(); open = true } label: {
                HStack(spacing: 10) {
                    Text(line).lineLimit(1).truncationMode(.tail)
                    if let run, let all = run.all, all > 0 { BankRules(pass: run.pass ?? 0, all: all) }
                    if !acts.isEmpty { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary) }
                }
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .frame(minHeight: 44, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(acts.isEmpty)
            .accessibilityHint(acts.isEmpty ? "" : "Zeigt die einzelnen Arbeitsschritte")
            .sheet(isPresented: $open) {
                BankStepSheet(acts: acts)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
    }

    private var line: String {
        let files = acts.filter { $0.kind != "run" }
        if !acts.isEmpty {
            let head = files.count == 1 ? files[0].title : files.isEmpty ? "" : "\(files.count) Dateien"
            return [head, (run?.title ?? "").replacingOccurrences(of: " bestanden", with: "")].filter { !$0.isEmpty }.joined(separator: " · ")
        }
        var parts = step.changed.prefix(4).map { $0.path }
        if let note = step.note { parts.append(note) }
        return parts.joined(separator: " · ")
    }
}

/// Arbeitsschritte in Ruhe ansehen: Liste mit dünner Verbindungslinie, ein Tipp zeigt Code oder Befehl und Ausgabe.
struct BankStepSheet: View {
    let acts: [BankStepInfo.Act]
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(acts.enumerated()), id: \.offset) { index, act in
                        NavigationLink { BankActDetail(act: act) } label: { row(act) }
                            .buttonStyle(.plain)
                        if index < acts.count - 1 {
                            Rectangle().fill(Color.secondary.opacity(0.3)).frame(width: 1.5, height: 16).padding(.leading, 15)
                        }
                    }
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 8)
            }
            .background(Theme.background)
            .navigationTitle(acts.count == 1 ? "1 Schritt" : "\(acts.count) Schritte")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel("Schließen")
                }
            }
        }
    }

    private func row(_ act: BankStepInfo.Act) -> some View {
        HStack(spacing: 16) {
            Image(systemName: act.kind == "run" ? "terminal" : act.kind == "edit" ? "pencil" : "doc.text")
                .foregroundStyle(.secondary)
                .frame(width: 32)
            Text(act.title).lineLimit(1).truncationMode(.tail).frame(maxWidth: .infinity, alignment: .leading)
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
        }
        .frame(minHeight: 48)
        .contentShape(Rectangle())
    }
}

struct BankActDetail: View {
    let act: BankStepInfo.Act

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text(act.title).fixedSize(horizontal: false, vertical: true)
                if let code = act.code, !code.isEmpty { BankOutput(title: act.kind == "run" ? "Ausgeführt" : "Code", text: code) }
                if let out = act.out, !out.isEmpty { BankOutput(title: "Ausgabe", text: out) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(20)
        }
        .background(Theme.background)
        .navigationTitle(act.kind == "run" ? "Testlauf" : act.kind == "edit" ? "Änderung" : "Datei")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Bestandene Regeln: ein Ring, der sich füllt und am Ende zum Haken wird.
struct BankRules: View {
    let pass: Int
    let all: Int

    var body: some View {
        Group {
            if pass >= all {
                Image(systemName: "checkmark").font(.caption.weight(.bold)).foregroundStyle(Theme.accent)
            } else {
                Circle().stroke(Color.secondary.opacity(0.28), lineWidth: 2)
                    .overlay(Circle().trim(from: 0, to: Double(pass) / Double(max(all, 1))).stroke(Theme.accent, style: StrokeStyle(lineWidth: 2, lineCap: .round)).rotationEffect(.degrees(-90)))
                    .frame(width: 14, height: 14)
            }
        }
        .accessibilityHidden(true)
    }
}

struct BankOutput: View {
    let title: String
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(title).font(.caption).foregroundStyle(.secondary)
                Spacer()
                Button { UIPasteboard.general.string = text; Haptics.tap() } label: {
                    Image(systemName: "doc.on.doc").font(.caption).frame(width: 44, height: 36)
                }
                .foregroundStyle(.secondary)
                .accessibilityLabel("\(title) kopieren")
            }
            ScrollView {
                Text(text)
                    .font(.system(.caption, design: .monospaced))
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.bottom, 12)
                    .padding(.trailing, 12)
            }
            .frame(maxHeight: 260)
            .fixedSize(horizontal: false, vertical: text.count < 600)
        }
        .padding(.leading, 12)
        .background(Color.secondary.opacity(0.09), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .padding(.bottom, 8)
    }
}

/// Fertiges Projekt: spielen, Link erstellen, Dateien ansehen.
struct BankProjectCard: View {
    let project: BankProject
    @State private var page: String?
    @State private var busy = false
    @State private var link: URL?
    @State private var problem: String?
    @State private var file: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { Haptics.tap(); page = project.page } label: {
                HStack(spacing: 12) {
                    Image(systemName: "play.fill")
                        .foregroundStyle(Theme.background)
                        .frame(width: 44, height: 44)
                        .background(Color.primary, in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text(project.title).font(.headline).foregroundStyle(.primary).lineLimit(1)
                        Text("\(project.files.count) Dateien · antippen zum Öffnen").font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                }
                .padding(14)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            Divider()
            HStack(spacing: 18) {
                if let link {
                    ShareLink(item: link) { Label("Link teilen", systemImage: "square.and.arrow.up") }
                    Link(destination: link) { Label("Im Browser", systemImage: "safari") }
                } else {
                    Button { Task { await share() } } label: {
                        if busy { ProgressView().controlSize(.small) } else { Label("Link erstellen", systemImage: "link") }
                    }
                    .disabled(busy)
                }
                Spacer(minLength: 0)
                Menu {
                    ForEach(project.files.keys.sorted(), id: \.self) { name in Button(name) { file = name } }
                } label: { Label("Dateien", systemImage: "folder") }
            }
            .font(.subheadline.weight(.medium))
            .padding(.horizontal, 14)
            .frame(minHeight: 48)
            if let problem { Text(problem).font(.caption).foregroundStyle(.secondary).padding([.horizontal, .bottom], 14) }
        }
        .background(Theme.bubble, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.border, lineWidth: 0.5))
        .fullScreenCover(isPresented: Binding(get: { page != nil }, set: { if !$0 { page = nil } })) { HTMLPlayer(title: project.title, html: page ?? "") }
        .sheet(isPresented: Binding(get: { file != nil }, set: { if !$0 { file = nil } })) { TextReader(title: file ?? "", text: project.files[file ?? ""] ?? "") }
    }

    private func share() async {
        busy = true
        problem = nil
        defer { busy = false }
        do {
            link = try await Backend.shared.shareLink(name: "index.html", content: project.page, title: project.title, prompt: String(project.wish.prefix(400)))
            Haptics.success()
        } catch { problem = "Der Link konnte nicht erstellt werden: \(error.localizedDescription)" }
    }
}
