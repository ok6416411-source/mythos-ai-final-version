// Sprache: Diktat ins Eingabefeld, Antworten vorlesen und ein Sprachmodus (sprechen → Mythos antwortet laut).
// Alles mit Apples eigenen Frameworks; die Erkennung läuft wenn möglich direkt auf dem iPhone.
import AVFoundation
import MediaPlayer
import NaturalLanguage
import Speech
import SwiftUI

@MainActor
final class Dictation: ObservableObject {
    @Published private(set) var listening = false
    @Published private(set) var text = ""
    @Published private(set) var level: Float = 0
    @Published var problem: String?

    /// Pro Start neu für die gewählte Sprache; bleibt gehalten, solange die Erkennung läuft.
    private var recognizer: SFSpeechRecognizer?
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var silenceTimer: Timer?
    /// Wird aufgerufen, wenn nach dem Sprechen eine kurze Pause kommt (für den Sprachmodus).
    var onPause: ((String) -> Void)?
    /// Sprachmodus: Audio-Sitzung offen lassen, damit Zuhören und Sprechen auch bei gesperrtem Bildschirm weiterlaufen.
    var keepSession = false

    func start() async {
        guard !listening else { return }
        problem = nil
        let speechOK = await withCheckedContinuation { cont in
            SFSpeechRecognizer.requestAuthorization { cont.resume(returning: $0 == .authorized) }
        }
        let micOK = await AVAudioApplication.requestRecordPermission()
        guard speechOK, micOK else {
            problem = "Bitte erlaube Mikrofon und Spracherkennung in den iPhone-Einstellungen unter Mythos AI."
            return
        }
        if recognizer?.locale.identifier != SpeechLanguage.locale.identifier {
            recognizer = SFSpeechRecognizer(locale: SpeechLanguage.locale)
        }
        guard let recognizer, recognizer.isAvailable else {
            problem = "Die Spracherkennung für \(SpeechLanguage.name(SpeechLanguage.locale)) ist gerade nicht verfügbar."
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            if keepSession {
                try session.setCategory(.playAndRecord, mode: .default, options: Speaker.conversationOptions)
            } else {
                try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker, .allowBluetoothHFP])
            }
            try session.setActive(true, options: .notifyOthersOnDeactivation)

            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true
            if recognizer.supportsOnDeviceRecognition { request.requiresOnDeviceRecognition = true }
            request.addsPunctuation = true
            self.request = request
            text = ""

            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                request.append(buffer)
                let level = Dictation.rms(buffer)
                Task { @MainActor in self?.level = level }
            }
            engine.prepare()
            try engine.start()
            listening = true

            task = recognizer.recognitionTask(with: request) { [weak self] result, error in
                Task { @MainActor in
                    guard let self else { return }
                    if let result {
                        self.text = result.bestTranscription.formattedString
                        self.armSilence()
                        if result.isFinal { self.finish() }
                    }
                    if error != nil { self.finish() }
                }
            }
        } catch {
            problem = "Das Mikrofon konnte nicht gestartet werden."
            stop()
        }
    }

    private func armSilence() {
        silenceTimer?.invalidate()
        guard onPause != nil else { return }
        // Im Sprachmodus kurz warten, beim Diktat etwas länger (dort wird nichts automatisch gesendet).
        // Klingt der Satz fertig, geht es schneller; nach „und …“ oder einem einzelnen Wort lieber noch etwas warten.
        let words = text.split(separator: " ")
        let open = ["und", "oder", "aber", "dass", "weil", "mit", "für", "and", "or", "but", "the"].contains(words.last?.lowercased() ?? "")
        let pause = !keepSession ? 1.6 : open ? 1.4 : text.last.map { ".!?".contains($0) } == true && words.count >= 3 ? 0.5 : words.count >= 4 ? 0.7 : 0.95
        silenceTimer = Timer.scheduledTimer(withTimeInterval: pause, repeats: false) { [weak self] _ in
            Task { @MainActor in self?.finish() }
        }
    }

    private func finish() {
        guard listening else { return }
        let spoken = text.trimmingCharacters(in: .whitespacesAndNewlines)
        stop()
        if !spoken.isEmpty { onPause?(spoken) }
    }

    func stop() {
        silenceTimer?.invalidate()
        silenceTimer = nil
        if engine.isRunning { engine.stop() }
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
        listening = false
        level = 0
        if !keepSession { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }

    nonisolated static func rms(_ buffer: AVAudioPCMBuffer) -> Float {
        guard let data = buffer.floatChannelData?[0] else { return 0 }
        let n = Int(buffer.frameLength)
        guard n > 0 else { return 0 }
        var sum: Float = 0
        for i in 0..<n { sum += data[i] * data[i] }
        return min(1, sqrt(sum / Float(n)) * 12)
    }
}

/// Stimmen zum Vorlesen: fünf natürliche Mythos-Stimmen (Fish Audio) und die iPhone-Stimme als Ersatz.
enum MythosVoice {
    struct Option: Identifiable, Hashable {
        let id: String
        let name: String
        let note: String
        var english: String? = nil
    }

    static let system = "system"
    static let options: [Option] = [
        Option(id: "90042f762dbf49baa2e7776d011eee6b", name: "Jonas", note: "ruhig, klar – Erzähler", english: "Adrian"),
        Option(id: "c5b66a80d90749fc914c714e793d1a2f", name: "Katrin", note: "sanft, im Gespräch", english: "Sarah"),
        Option(id: "d83fade735f4447698a08986de772c82", name: "Max", note: "tief, gelassen", english: "Ethan"),
        Option(id: "693f341f13af4242947e174a58b3baaa", name: "Lena", note: "sachlich, freundlich", english: "Selene"),
        Option(id: "88b18e0d81474a0ca08e2ea6f9df5ff4", name: "Mia", note: "hell, lebendig", english: "Ezzy"),
        Option(id: system, name: "iPhone-Stimme", note: "ohne Internet, direkt auf dem Gerät"),
    ]

    static var selected: String {
        get { UserDefaults.standard.string(forKey: "mythos.voice") ?? options[0].id }
        set { UserDefaults.standard.set(newValue, forKey: "mythos.voice") }
    }

    static var speed: Double {
        get { let v = UserDefaults.standard.double(forKey: "mythos.voiceSpeed"); return v == 0 ? 1 : v }
        set { UserDefaults.standard.set(newValue, forKey: "mythos.voiceSpeed") }
    }

    static func name(_ id: String) -> String { options.first { $0.id == id }?.name ?? "Mythos" }
}

/// Hält die App im Hintergrund wach (Bildschirm gesperrt), solange vorgelesen oder im Sprachmodus gesprochen wird:
/// iOS lässt Apps mit Audio-Hintergrundmodus nur laufen, während wirklich Ton läuft – hier ein stummer Ton.
@MainActor
enum KeepAlive {
    private static var player: AVAudioPlayer?

    static func start() {
        guard player == nil else { if player?.isPlaying == false { player?.play() }; return }
        let p = try? AVAudioPlayer(data: silentWAV())
        p?.numberOfLoops = -1
        p?.volume = 0
        p?.play()
        player = p
    }

    static func stop() {
        player?.stop()
        player = nil
    }

    /// 1 s Stille als WAV (16 kHz, 16 Bit, mono).
    private static func silentWAV() -> Data {
        let rate: UInt32 = 16_000, samples = rate
        var d = Data()
        func u32(_ v: UInt32) { var x = v.littleEndian; d.append(Data(bytes: &x, count: 4)) }
        func u16(_ v: UInt16) { var x = v.littleEndian; d.append(Data(bytes: &x, count: 2)) }
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + samples * 2); d.append(contentsOf: Array("WAVE".utf8))
        d.append(contentsOf: Array("fmt ".utf8)); u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(samples * 2); d.append(Data(count: Int(samples * 2)))
        return d
    }
}

/// Liest Antworten vor (ohne Markdown-Zeichen und Code) – mit der gewählten Mythos-Stimme, sonst der iPhone-Stimme.
/// Spricht live: Sätze werden vorgelesen, sobald sie fertig geschrieben sind, während der Rest der Antwort noch kommt.
/// Läuft auch im Hintergrund und bei gesperrtem Bildschirm weiter; Steuerung auf dem Sperrbildschirm.
@MainActor
final class Speaker: NSObject, ObservableObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    static let shared = Speaker()
    @Published private(set) var speakingId: String?
    @Published private(set) var loading = false
    /// Letzter Hinweis, warum die Mythos-Stimme nicht ging (z. B. kein Schlüssel) – die App nutzt dann die iPhone-Stimme.
    @Published private(set) var notice: String?
    private let synth = AVSpeechSynthesizer()
    private var player: AVAudioPlayer?
    private var playDone: CheckedContinuation<Void, Never>?
    private var generation = 0
    /// Nach „kein Schlüssel“ / „Kontingent leer“ eine Weile direkt die iPhone-Stimme nehmen statt jedes Mal zu warten.
    private var fishPausedUntil = Date.distantPast
    /// Erkannte Sprache des aktuellen Textes (z. B. "de", "en", "fr") – Stimme und Aussprache passen sich an.
    private var language: String?
    /// Sprachmodus aktiv: Audio-Sitzung bleibt für Mikrofon + Lautsprecher offen.
    var conversation = false
    var onFinish: (() -> Void)?

    // Live-Vorlesen: Warteschlange fertiger Sätze, Stand im (bereinigten) Text, kommt noch etwas nach?
    private var queue: [String] = []
    private var consumed = 0
    private var moreComing = false
    private var voice = MythosVoice.selected
    private var worker: Task<Void, Never>?
    /// Mythos-Stimme kam in dieser Antwort zu spät: Rest mit der iPhone-Stimme, damit die Stimme nicht hin und her springt.
    private var lateIn = -1
    private var lateCount = 0

    override init() {
        super.init()
        synth.delegate = self
        setupRemoteCommands()
    }

    func toggle(_ text: String, id: String) {
        if speakingId == id { stop() } else { speak(text, id: id) }
    }

    /// Ganzen Text vorlesen.
    func speak(_ text: String, id: String, voice: String = MythosVoice.selected) {
        begin(id: id, voice: voice)
        feed(text, id: id, final: true)
    }

    /// Live-Vorlesen starten (Text kommt mit `feed` nach und nach).
    func begin(id: String, voice: String = MythosVoice.selected) {
        stopPlayback()
        generation += 1
        queue = []
        consumed = 0
        moreComing = true
        language = nil
        self.voice = voice
        configureSession()
        KeepAlive.start()
        speakingId = id
        loading = true
        nowPlaying(title: "Mythos spricht", voice: voice)
        let gen = generation
        worker = Task { await self.work(gen) }
    }

    /// Neuer Stand des Textes. Fertige Sätze kommen sofort in die Warteschlange; `final` = Antwort ist komplett.
    func feed(_ text: String, id: String, final: Bool = false) {
        guard speakingId == id else { return }
        var plain = Speaker.plain(text)
        // Noch offener Code-Block: alles ab dem öffnenden ``` weglassen, bis er fertig ist.
        if !final, plain.components(separatedBy: "```").count % 2 == 0, let open = plain.range(of: "```", options: .backwards) {
            plain = String(plain[..<open.lowerBound])
        }
        if language == nil, plain.count >= 40 || final { language = Speaker.language(of: plain) }
        guard plain.count > consumed else { if final { moreComing = false }; return }
        let rest = String(plain.dropFirst(consumed))
        if final {
            queue.append(contentsOf: Speaker.chunks(rest))
            consumed = plain.count
            moreComing = false
            return
        }
        // Bis zum letzten Satzende nehmen; der erste Satz darf kurz sein (schneller Start), danach etwas längere Stücke.
        let first = queue.isEmpty && consumed == 0
        guard let cut = Speaker.lastBoundary(in: rest, minLength: first ? 12 : 60) ?? (first && conversation ? Speaker.firstPause(in: rest) : nil) else { return }
        let piece = String(rest[..<cut])
        consumed += piece.count
        queue.append(contentsOf: Speaker.chunks(piece))
    }

    func stop() {
        generation += 1
        worker?.cancel()
        worker = nil
        queue = []
        moreComing = false
        stopPlayback()
        loading = false
        speakingId = nil
        if !conversation { endSession() }
    }

    private func stopPlayback() {
        synth.stopSpeaking(at: .immediate)
        player?.stop()
        player = nil
        playDone?.resume()
        playDone = nil
    }

    // MARK: Abspielen: nächstes Stück schon laden, während das aktuelle läuft

    private func work(_ gen: Int) async {
        var prefetched: (text: String, task: Task<Data?, Never>)?
        while gen == generation {
            guard let next = prefetched ?? takeNext(gen) else {
                if !moreComing && queue.isEmpty { break }
                try? await Task.sleep(nanoseconds: 50_000_000)
                continue
            }
            prefetched = nil
            let data = await audio(next.task, gen)
            guard gen == generation else { return }
            prefetched = takeNext(gen)
            loading = false
            if let data, let p = try? AVAudioPlayer(data: data) {
                notice = nil
                p.delegate = self
                p.prepareToPlay()
                player = p
                await withCheckedContinuation { cont in
                    playDone = cont
                    if !p.play() { playDone = nil; cont.resume() }
                }
            } else {
                await speakSystem(next.text)
            }
        }
        prefetched?.task.cancel()
        finished(gen)
    }

    /// Audio holen – im Gespräch höchstens kurz warten, dann spricht die iPhone-Stimme sofort.
    private func audio(_ task: Task<Data?, Never>, _ gen: Int) async -> Data? {
        if lateIn == gen { return nil }
        final class Box { var data: Data?; var done = false }
        let box = Box()
        Task { @MainActor in box.data = await task.value; box.done = true }
        let end = Date().addingTimeInterval(conversation ? 1.3 : 7)
        while !box.done, Date() < end, gen == generation { try? await Task.sleep(nanoseconds: 15_000_000) }
        if box.done { if box.data != nil { lateCount = 0 }; return box.data }
        task.cancel()
        lateIn = gen
        lateCount += 1
        if lateCount >= 2 { fishPausedUntil = Date().addingTimeInterval(120); lateCount = 0 }
        return nil
    }

    /// Nächstes Stück aus der Warteschlange holen und sein Audio laden (Mythos-Stimme) – nil, wenn gerade keins da ist.
    private func takeNext(_ gen: Int) -> (text: String, task: Task<Data?, Never>)? {
        guard gen == generation, !queue.isEmpty else { return nil }
        let text = queue.removeFirst()
        let voice = voice, speed = MythosVoice.speed, language = language
        if voice == MythosVoice.system || Date() < fishPausedUntil || lateIn == gen {
            return (text, Task<Data?, Never> { nil })
        }
        return (text, Task { [weak self] in
            for attempt in 0..<2 {
                do { return try await Backend.shared.speech(text: text, voice: voice, speed: speed, language: language) }
                catch {
                    self?.fishFailed(error)
                    if let api = error as? APIError, [401, 502, 503].contains(api.status) { return nil }
                    if attempt == 0 { try? await Task.sleep(nanoseconds: 300_000_000) }
                }
            }
            return nil
        })
    }

    private func fishFailed(_ error: Error) {
        notice = error.localizedDescription
        if let api = error as? APIError, [401, 502, 503].contains(api.status) {
            fishPausedUntil = Date().addingTimeInterval(300)
        }
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            self.playDone?.resume()
            self.playDone = nil
        }
    }

    // MARK: iPhone-Stimme

    private func speakSystem(_ text: String) async {
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = Speaker.bestVoice(for: language)
        utterance.rate = min(AVSpeechUtteranceMaximumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * 1.04 * Float(MythosVoice.speed))
        await withCheckedContinuation { cont in
            playDone = cont
            synth.speak(utterance)
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.playDone?.resume()
            self.playDone = nil
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.playDone?.resume()
            self.playDone = nil
        }
    }

    private func finished(_ gen: Int) {
        guard gen == generation, speakingId != nil else { return }
        speakingId = nil
        loading = false
        worker = nil
        if !conversation { endSession() }
        onFinish?()
    }

    // MARK: Audio-Sitzung, Hintergrund, Sperrbildschirm

    static let conversationOptions: AVAudioSession.CategoryOptions = [.defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP, .duckOthers]

    /// Sprachmodus starten/beenden: Sitzung bleibt offen, ein stummer Ton hält die App bei gesperrtem Bildschirm wach.
    func beginConversation() {
        conversation = true
        configureSession()
        KeepAlive.start()
    }

    func endConversation() {
        conversation = false
        stop()
        endSession()
    }

    private func configureSession() {
        let session = AVAudioSession.sharedInstance()
        if conversation {
            try? session.setCategory(.playAndRecord, mode: .default, options: Speaker.conversationOptions)
        } else {
            try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        }
        try? session.setActive(true)
    }

    private func endSession() {
        KeepAlive.stop()
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func nowPlaying(title: String, voice: String) {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: "Mythos AI · " + MythosVoice.name(voice),
            MPNowPlayingInfoPropertyPlaybackRate: 1.0,
        ]
    }

    private func setupRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()
        for command in [center.pauseCommand, center.stopCommand, center.togglePlayPauseCommand] {
            command.isEnabled = true
            command.addTarget { [weak self] _ in
                Task { @MainActor in self?.stop() }
                return .success
            }
        }
        center.playCommand.isEnabled = false
    }

    // MARK: Text

    static func bestVoice(for language: String? = nil) -> AVSpeechSynthesisVoice? {
        let lang = language ?? "de"
        let all = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(lang) }
        // Bei mehreren Regionen die des iPhones bevorzugen (z. B. en-GB statt en-US).
        let region = Locale.current.region?.identifier
        let matching = all.filter { region != nil && $0.language.hasSuffix(region!) }
        for pool in [matching, all] {
            if let v = pool.first(where: { $0.quality == .premium }) ?? pool.first(where: { $0.quality == .enhanced }) { return v }
        }
        return matching.first ?? all.first ?? AVSpeechSynthesisVoice(language: lang) ?? AVSpeechSynthesisVoice(language: "de-DE")
    }

    /// Sprache eines Textes (ISO-Code wie "de", "en", "fr"); bei kurzen/unklaren Texten nil.
    static func language(of text: String) -> String? {
        let r = NLLanguageRecognizer()
        r.processString(String(text.prefix(1200)))
        guard let best = r.languageHypotheses(withMaximum: 1).first, best.value > 0.5 else { return nil }
        let code = best.key.rawValue
        if code.hasPrefix("zh") { return "zh" }
        return String(code.prefix(2))
    }

    static func plain(_ text: String) -> String {
        var t = SmartUI.strip(text).replacingOccurrences(of: "```[\\s\\S]*?```", with: " (Code siehe Chat) ", options: .regularExpression)
        t = t.replacingOccurrences(of: "\\[([^\\]]+)\\]\\([^)]+\\)", with: "$1", options: .regularExpression)
        t = t.replacingOccurrences(of: "https?://\\S+", with: "", options: .regularExpression)
        t = t.replacingOccurrences(of: "[*_#`>|]", with: "", options: .regularExpression)
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Langer erster Satz: schon beim ersten Komma nach 30 Zeichen anfangen zu sprechen.
    static func firstPause(in text: String) -> String.Index? {
        guard text.count > 60 else { return nil }
        let from = text.index(text.startIndex, offsetBy: 30)
        guard let comma = text[from...].firstIndex(where: { $0 == "," || $0 == "–" }) else { return nil }
        let next = text.index(after: comma)
        return next < text.endIndex && text[next].isWhitespace ? next : nil
    }

    /// Ende des letzten vollständigen Satzes (nach . ! ? … : oder Zeilenumbruch), frühestens nach `minLength` Zeichen.
    static func lastBoundary(in text: String, minLength: Int) -> String.Index? {
        var best: String.Index?
        var i = text.startIndex
        var count = 0
        while i < text.endIndex {
            let c = text[i]
            let next = text.index(after: i)
            count += 1
            if count >= minLength {
                if c == "\n" { best = next }
                else if ".!?…:;".contains(c), next == text.endIndex ? false : text[next].isWhitespace {
                    // „z. B.“, „ca.“ und Zahlen wie „3.5“ nicht als Satzende werten.
                    let before = text[..<i].suffix(4).lowercased()
                    if !(c == "." && (before.hasSuffix(" z") || before.hasSuffix(" b") || before.hasSuffix("ca") || before.hasSuffix("bzw") || before.last?.isNumber == true)) {
                        best = next
                    }
                }
            }
            i = next
        }
        return best
    }

    /// In Sätze zerlegen und zu Stücken bündeln: das erste kurz (schneller Start), die weiteren bis ~450 Zeichen.
    static func chunks(_ text: String) -> [String] {
        var sentences: [String] = []
        text.enumerateSubstrings(in: text.startIndex..., options: [.bySentences, .localized]) { s, _, _, _ in
            if let s = s?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty { sentences.append(s) }
        }
        if sentences.isEmpty, !text.isEmpty { sentences = [text] }
        var out: [String] = []
        var current = ""
        for s in sentences {
            // Sehr lange Sätze hart teilen (Server nimmt höchstens 2000 Zeichen).
            let pieces = s.count > 1500 ? stride(from: 0, to: s.count, by: 1400).map { String(s.dropFirst($0).prefix(1400)) } : [s]
            for piece in pieces {
                let limit = out.isEmpty ? 180 : 450
                if !current.isEmpty, current.count + piece.count + 1 > limit {
                    out.append(current)
                    current = piece
                } else {
                    current = current.isEmpty ? piece : current + " " + piece
                }
            }
        }
        if !current.isEmpty { out.append(current) }
        return out
    }
}

/// Sprachmodus: Kreis pulsiert beim Zuhören, Mythos antwortet laut, danach hört er wieder zu.
struct VoiceModeView: View {
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var remote: RemoteStore
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var jobs = VoiceJobs.shared
    @StateObject private var dictation = Dictation()
    @ObservedObject private var speaker = Speaker.shared
    @State private var phase = "Sprich einfach los"
    @State private var lastAnswerId: String?

    var body: some View {
        VStack(spacing: 28) {
            HStack {
                Spacer()
                GlassIconButton(systemImage: "xmark", size: 44, label: "Schließen") { close() }
            }
            Spacer()
            ZStack {
                Circle()
                    .fill(Theme.accent.opacity(0.18))
                    .frame(width: 220, height: 220)
                    .scaleEffect(1 + CGFloat(dictation.level) * 0.35)
                Circle()
                    .fill(Theme.accent)
                    .frame(width: 150, height: 150)
                    .scaleEffect(speaker.speakingId != nil ? 1.06 : 1)
                    .animation(speaker.speakingId != nil ? .easeInOut(duration: 0.7).repeatForever(autoreverses: true) : .default, value: speaker.speakingId)
                Image(systemName: dictation.listening ? "waveform" : speaker.speakingId != nil ? "speaker.wave.2.fill" : "ellipsis")
                    .font(.system(size: 44, weight: .semibold))
                    .foregroundStyle(Theme.onAccent)
                    .contentTransition(.symbolEffect(.replace))
            }
            .animation(.easeOut(duration: 0.12), value: dictation.level)
            .contentShape(Circle())
            .onTapGesture { interrupt() }
            .accessibilityLabel("Unterbrechen und sprechen")
            .accessibilityAddTraits(.isButton)
            Text(dictation.listening && !dictation.text.isEmpty ? dictation.text : phase)
                .font(.title3.weight(.medium))
                .multilineTextAlignment(.center)
                .foregroundStyle(.secondary)
                .padding(.horizontal, 24)
                .frame(minHeight: 90)
            if let problem = dictation.problem {
                Text(problem).font(.footnote).foregroundStyle(.red).multilineTextAlignment(.center).padding(.horizontal)
            }
            Spacer()
            ForEach(jobs.running) { job in
                HStack(spacing: 10) {
                    ProgressView().controlSize(.small)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(job.title).font(.subheadline.weight(.medium)).lineLimit(1)
                        Text(job.onPC ? "Mythos Code arbeitet am PC" : "Mythos arbeitet im Hintergrund").font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                }
                .padding(12)
                .background(Color.secondary.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            HStack(spacing: 18) {
                GlassIconButton(systemImage: dictation.listening ? "mic.fill" : "mic.slash", size: 64, label: "Mikrofon") {
                    if dictation.listening { dictation.stop(); phase = "Pausiert – tippe aufs Mikrofon" } else { listen() }
                }
                GlassIconButton(systemImage: "stop.fill", size: 64, label: "Antwort stoppen") { interrupt() }
            }
            .padding(.bottom, 24)
        }
        .padding()
        .background(Theme.background.ignoresSafeArea())
        .onAppear {
            dictation.keepSession = true
            speaker.beginConversation()
            dictation.onPause = { text in send(text) }
            speaker.onFinish = { afterSpeaking() }
            jobs.forgetNews()
            listen()
        }
        .onDisappear {
            dictation.stop()
            speaker.onFinish = nil
            speaker.endConversation()
        }
        // Live: Sätze vorlesen, sobald sie geschrieben sind – nicht erst am Ende der Antwort.
        .onChange(of: chat.messages.last?.content) { _, _ in liveFeed(final: false) }
        // Auftrag fertig, während gerade niemand spricht: gleich Bescheid sagen.
        .onChange(of: jobs.news.count) { _, count in
            if count > 0, speaker.speakingId == nil, !chat.busy, dictation.text.isEmpty { afterSpeaking() }
        }
        .onChange(of: chat.busy) { _, busy in
            guard !busy else { return }
            liveFeed(final: true)
            // Mythos hat gemerkt, dass echte Arbeit nötig ist: an die Coding-KI geben.
            if !chat.voiceOrder.isEmpty { jobs.start(chat.voiceOrder, chat: chat, remote: remote); chat.voiceOrder = "" }
            if speaker.speakingId == nil, !dictation.listening { listen() }
        }
    }

    /// Dazwischenreden: Mythos verstummt sofort und hört zu.
    private func interrupt() {
        if dictation.listening { return }
        lastAnswerId = chat.messages.last(where: { $0.role == .assistant })?.id
        speaker.stop()
        chat.stop()
        Task {
            // Kurz warten, bis der Chat die abgebrochene Antwort abgeschlossen hat.
            for _ in 0..<40 where chat.busy { try? await Task.sleep(nanoseconds: 25_000_000) }
            listen()
        }
    }

    /// Fertig gesprochen: erst Neuigkeiten aus dem Hintergrund sagen, dann wieder zuhören.
    private func afterSpeaking() {
        if let text = jobs.takeNews() { say(text) } else { listen() }
    }

    private func say(_ text: String) {
        dictation.stop()
        phase = text
        speaker.speak(text, id: "say-" + UUID().uuidString)
    }

    private func liveFeed(final: Bool) {
        guard let last = chat.messages.last, last.role == .assistant, last.id != lastAnswerId else { return }
        if last.failed {
            lastAnswerId = last.id
            speaker.stop()
            phase = last.content.isEmpty ? "Keine Antwort" : last.content
            return
        }
        let done = final || !last.streaming
        if speaker.speakingId != last.id {
            guard !last.content.isEmpty else {
                if done { lastAnswerId = last.id; phase = "Keine Antwort" }
                return
            }
            speaker.begin(id: last.id)
            phase = "Mythos spricht …"
        }
        speaker.feed(last.content, id: last.id, final: done)
        if done { lastAnswerId = last.id }
    }

    private func listen() {
        guard !chat.busy else { return }
        phase = "Ich höre zu …"
        Task { await dictation.start() }
    }

    private func send(_ text: String) {
        // „Bau mir …“: sofort bestätigen, die Coding-KI arbeitet im Hintergrund, das Gespräch geht weiter.
        if let work = Kit.voiceTask(text) {
            jobs.start(work.task, chat: chat, remote: remote)
            chat.noteVoice(text, reply: work.say)
            lastAnswerId = chat.messages.last?.id
            say(work.say)
            return
        }
        phase = "…"
        chat.send(text, voice: true)
    }

    private func close() {
        dictation.stop()
        speaker.endConversation()
        dismiss()
    }
}

/// Einstellungen → Stimme: eine der fünf Mythos-Stimmen (oder die iPhone-Stimme) wählen, Tempo, Probe hören.
struct VoiceSettingsView: View {
    @AppStorage("mythos.voice") private var voice = MythosVoice.options[0].id
    @AppStorage("mythos.voiceSpeed") private var speed = 1.0
    @ObservedObject private var speaker = Speaker.shared
    @AppStorage(SpeechLanguage.key) private var speechLocale = SpeechLanguage.auto
    private static let sample = "Hallo, ich bin Mythos. So klinge ich, wenn ich dir etwas vorlese oder wir miteinander reden."
    private static let sampleEnglish = "Hi, I'm Mythos. This is how I sound when I read to you or when we talk in English."

    private func probeButton(id: String, title: String, text: String) -> some View {
        Button {
            speaker.speakingId == id ? speaker.stop() : speaker.speak(text, id: id, voice: voice)
        } label: {
            Label(speaker.speakingId == id ? "Probe stoppen" : title,
                  systemImage: speaker.speakingId == id ? "stop.fill" : "play.fill")
        }
    }

    var body: some View {
        List {
            Section {
                ForEach(MythosVoice.options) { option in
                    Button {
                        voice = option.id
                        Haptics.tap()
                        speaker.speak(Self.sample, id: "probe-" + option.id, voice: option.id)
                    } label: {
                        HStack(spacing: 12) {
                            ZStack {
                                Circle().fill(option.id == voice ? Theme.accent : Color.secondary.opacity(0.15))
                                    .frame(width: 36, height: 36)
                                if speaker.speakingId == "probe-" + option.id {
                                    if speaker.loading {
                                        ProgressView().controlSize(.small).tint(option.id == voice ? Theme.onAccent : .primary)
                                    } else {
                                        Image(systemName: "waveform").symbolEffect(.variableColor.iterative)
                                            .foregroundStyle(option.id == voice ? Theme.onAccent : .primary)
                                    }
                                } else {
                                    Image(systemName: option.id == MythosVoice.system ? "iphone" : "person.wave.2")
                                        .foregroundStyle(option.id == voice ? Theme.onAccent : .primary)
                                }
                            }
                            VStack(alignment: .leading, spacing: 2) {
                                Text(option.name).font(.body.weight(.medium)).foregroundStyle(.primary)
                                Text(option.note + (option.english.map { " · Englisch: \($0)" } ?? ""))
                                    .font(.footnote).foregroundStyle(.secondary)
                            }
                            Spacer()
                            if option.id == voice {
                                Image(systemName: "checkmark").font(.body.weight(.semibold)).foregroundStyle(Theme.accent)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            } header: {
                Text("Stimme")
            } footer: {
                Text("Antippen wählt die Stimme und spielt eine Probe ab. Mythos erkennt die Sprache jeder Antwort: Englisch spricht die englische Partnerstimme, alle anderen Sprachen (z. B. Französisch, Spanisch, Türkisch, Japanisch) die gewählte Stimme selbst. Läuft auch im Hintergrund und bei gesperrtem Bildschirm.")
            }

            Section {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text("Tempo")
                        Spacer()
                        Text(String(format: "%.1f×", speed).replacingOccurrences(of: ".", with: ","))
                            .foregroundStyle(.secondary).monospacedDigit()
                    }
                    Slider(value: $speed, in: 0.8...1.4, step: 0.1)
                }
                probeButton(id: "probe", title: "Probe hören", text: Self.sample)
                probeButton(id: "probe-en", title: "Englische Probe", text: Self.sampleEnglish)
            }

            Section {
                Picker(selection: $speechLocale) {
                    Text("Automatisch (\(SpeechLanguage.name(SpeechLanguage.deviceLocale)))").tag(SpeechLanguage.auto)
                    ForEach(SpeechLanguage.options, id: \.identifier) { locale in
                        Text(SpeechLanguage.name(locale)).tag(locale.identifier)
                    }
                } label: { Label("Ich spreche", systemImage: "mic") }
            } header: {
                Text("Sprachmodus und Diktat")
            } footer: {
                Text("In dieser Sprache hört Mythos dir zu (\(SpeechLanguage.options.count) Sprachen auf diesem iPhone). Antworten kommen in der Sprache, in der du fragst.")
            }

            if let notice = speaker.notice {
                Section {
                    Label(notice, systemImage: "exclamationmark.triangle")
                        .font(.footnote).foregroundStyle(.orange)
                } footer: {
                    Text("Solange die Mythos-Stimme nicht erreichbar ist, liest die iPhone-Stimme vor.")
                }
            }
        }
        .matteList()
        .navigationTitle("Stimme")
        .navigationBarTitleDisplayMode(.inline)
        .onDisappear { if speaker.speakingId?.hasPrefix("probe") == true { speaker.stop() } }
    }
}

/// Sprache, in der Mythos im Sprachmodus und beim Diktat zuhört: automatisch die iPhone-Sprache oder eine feste Wahl.
enum SpeechLanguage {
    static let key = "mythos.speechLocale"
    static let auto = "auto"

    /// Alle Sprachen, die die Spracherkennung auf diesem iPhone kann – nach Namen sortiert.
    static let options: [Locale] = SFSpeechRecognizer.supportedLocales()
        .sorted { name($0).localizedCompare(name($1)) == .orderedAscending }

    /// iPhone-Sprache, wenn die Erkennung sie kann; sonst Deutsch.
    static var deviceLocale: Locale {
        let supported = SFSpeechRecognizer.supportedLocales()
        for id in Locale.preferredLanguages {
            let wanted = Locale(identifier: id)
            if let exact = supported.first(where: { $0.identifier.replacingOccurrences(of: "_", with: "-") == id }) { return exact }
            if let lang = wanted.language.languageCode?.identifier,
               let same = supported.first(where: { $0.language.languageCode?.identifier == lang }) { return same }
        }
        return Locale(identifier: "de-DE")
    }

    static var locale: Locale {
        let chosen = UserDefaults.standard.string(forKey: key) ?? auto
        return chosen == auto ? deviceLocale : Locale(identifier: chosen)
    }

    static func name(_ locale: Locale) -> String {
        Locale(identifier: "de-DE").localizedString(forIdentifier: locale.identifier) ?? locale.identifier
    }
}
