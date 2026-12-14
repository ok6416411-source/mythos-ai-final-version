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
        silenceTimer = Timer.scheduledTimer(withTimeInterval: 1.6, repeats: false) { [weak self] _ in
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
    /// Erkannte Sprache des aktuellen Textes (z. B. "de", "en", "fr") – Stimme und Aussprache passen sich an.
    private var language: String?
    /// Nach „kein Schlüssel“ / „Kontingent leer“ eine Weile direkt die iPhone-Stimme nehmen statt jedes Mal zu warten.
    private var fishPausedUntil = Date.distantPast
    /// Sprachmodus aktiv: Audio-Sitzung bleibt für Mikrofon + Lautsprecher offen.
    var conversation = false
    var onFinish: (() -> Void)?

    override init() {
        super.init()
        synth.delegate = self
        setupRemoteCommands()
    }

    func toggle(_ text: String, id: String) {
        if speakingId == id { stop() } else { speak(text, id: id) }
    }

    func speak(_ text: String, id: String, voice: String = MythosVoice.selected) {
        stopPlayback()
        generation += 1
        let gen = generation
        configureSession()
        KeepAlive.start()
        speakingId = id
        nowPlaying(title: "Mythos liest vor", voice: voice)
        let plain = Speaker.plain(text)
        language = Speaker.language(of: plain)
        if voice == MythosVoice.system || Date() < fishPausedUntil {
            speakSystem(plain)
        } else {
            Task { await speakFish(plain, voice: voice, gen: gen) }
        }
    }

    func stop() {
        generation += 1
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

    // MARK: Mythos-Stimme (Fish Audio), Stück für Stück mit Vorladen

    private func speakFish(_ text: String, voice: String, gen: Int) async {
        let parts = Speaker.chunks(text)
        guard !parts.isEmpty else { finished(gen); return }
        let speed = MythosVoice.speed
        func fetch(_ i: Int) -> Task<Data?, Never> {
            Task { [language] in try? await Backend.shared.speech(text: parts[i], voice: voice, speed: speed, language: language) }
        }
        loading = true
        var next: Task<Data?, Never>? = fetch(0)
        for i in parts.indices {
            guard gen == generation, let current = next else { return }
            var data = await current.value
            if data == nil, gen == generation {
                // Einmal erneut versuchen (z. B. kurz ausgelastet), dann auf die iPhone-Stimme wechseln.
                do { data = try await Backend.shared.speech(text: parts[i], voice: voice, speed: speed, language: language) }
                catch {
                    notice = error.localizedDescription
                    if let api = error as? APIError, [401, 502, 503].contains(api.status) {
                        fishPausedUntil = Date().addingTimeInterval(300)
                    }
                }
            }
            guard gen == generation else { return }
            next = i + 1 < parts.count ? fetch(i + 1) : nil
            loading = false
            guard let data, let p = try? AVAudioPlayer(data: data) else {
                next?.cancel()
                speakSystem(parts[i...].joined(separator: " "))
                return
            }
            notice = nil
            p.delegate = self
            p.prepareToPlay()
            player = p
            await withCheckedContinuation { cont in
                playDone = cont
                if !p.play() { playDone = nil; cont.resume() }
            }
        }
        finished(gen)
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            self.playDone?.resume()
            self.playDone = nil
        }
    }

    // MARK: iPhone-Stimme

    private func speakSystem(_ text: String) {
        loading = false
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = Speaker.bestVoice(for: language)
        utterance.rate = min(AVSpeechUtteranceMaximumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * 1.04 * Float(MythosVoice.speed))
        synth.speak(utterance)
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            guard !self.synth.isSpeaking else { return }
            self.finished(self.generation)
        }
    }

    private func finished(_ gen: Int) {
        guard gen == generation, speakingId != nil else { return }
        speakingId = nil
        loading = false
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
    @Environment(\.dismiss) private var dismiss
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
                    .fill(LinearGradient(colors: [Theme.accent, Theme.accent.opacity(0.6)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 150, height: 150)
                    .scaleEffect(speaker.speakingId != nil ? 1.06 : 1)
                    .animation(speaker.speakingId != nil ? .easeInOut(duration: 0.7).repeatForever(autoreverses: true) : .default, value: speaker.speakingId)
                Image(systemName: dictation.listening ? "waveform" : speaker.speakingId != nil ? "speaker.wave.2.fill" : "ellipsis")
                    .font(.system(size: 44, weight: .semibold))
                    .foregroundStyle(Theme.onAccent)
                    .contentTransition(.symbolEffect(.replace))
            }
            .animation(.easeOut(duration: 0.12), value: dictation.level)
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
            HStack(spacing: 18) {
                GlassIconButton(systemImage: dictation.listening ? "mic.fill" : "mic.slash", size: 64, label: "Mikrofon") {
                    if dictation.listening { dictation.stop(); phase = "Pausiert – tippe aufs Mikrofon" } else { listen() }
                }
                GlassIconButton(systemImage: "stop.fill", size: 64, label: "Antwort stoppen") {
                    speaker.stop()
                    chat.stop()
                    listen()
                }
            }
            .padding(.bottom, 24)
        }
        .padding()
        .background(Theme.background.ignoresSafeArea())
        .onAppear {
            dictation.keepSession = true
            speaker.beginConversation()
            dictation.onPause = { text in send(text) }
            speaker.onFinish = { listen() }
            listen()
        }
        .onDisappear {
            dictation.stop()
            speaker.onFinish = nil
            speaker.endConversation()
        }
        .onChange(of: chat.busy) { _, busy in
            guard !busy, let last = chat.messages.last, last.role == .assistant, last.id != lastAnswerId else { return }
            lastAnswerId = last.id
            if last.failed || last.content.isEmpty { phase = last.content.isEmpty ? "Keine Antwort" : last.content; listen(); return }
            phase = speaker.loading ? "Stimme lädt …" : "Mythos spricht …"
            speaker.speak(last.content, id: last.id)
        }
    }

    private func listen() {
        guard !chat.busy else { return }
        phase = "Ich höre zu …"
        Task { await dictation.start() }
    }

    private func send(_ text: String) {
        phase = "Denkt nach …"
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
