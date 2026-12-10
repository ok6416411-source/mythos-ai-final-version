// Sprache: Diktat ins Eingabefeld, Antworten vorlesen und ein Sprachmodus (sprechen → Mythos antwortet laut).
// Alles mit Apples eigenen Frameworks; die Erkennung läuft wenn möglich direkt auf dem iPhone.
import AVFoundation
import Speech
import SwiftUI

@MainActor
final class Dictation: ObservableObject {
    @Published private(set) var listening = false
    @Published private(set) var text = ""
    @Published private(set) var level: Float = 0
    @Published var problem: String?

    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "de-DE"))
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var silenceTimer: Timer?
    /// Wird aufgerufen, wenn nach dem Sprechen eine kurze Pause kommt (für den Sprachmodus).
    var onPause: ((String) -> Void)?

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
        guard let recognizer, recognizer.isAvailable else {
            problem = "Die Spracherkennung ist gerade nicht verfügbar."
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker, .allowBluetoothHFP])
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
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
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

/// Liest Antworten vor (ohne Markdown-Zeichen und Code).
@MainActor
final class Speaker: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    static let shared = Speaker()
    @Published private(set) var speakingId: String?
    private let synth = AVSpeechSynthesizer()
    var onFinish: (() -> Void)?

    override init() {
        super.init()
        synth.delegate = self
    }

    func toggle(_ text: String, id: String) {
        if speakingId == id { stop() } else { speak(text, id: id) }
    }

    func speak(_ text: String, id: String) {
        synth.stopSpeaking(at: .immediate)
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        let utterance = AVSpeechUtterance(string: Speaker.plain(text))
        utterance.voice = Speaker.bestVoice()
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 1.04
        speakingId = id
        synth.speak(utterance)
    }

    func stop() {
        synth.stopSpeaking(at: .immediate)
        speakingId = nil
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.speakingId = nil
            self.onFinish?()
        }
    }

    static func bestVoice() -> AVSpeechSynthesisVoice? {
        let german = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("de") }
        return german.first { $0.quality == .premium } ?? german.first { $0.quality == .enhanced }
            ?? AVSpeechSynthesisVoice(language: "de-DE")
    }

    static func plain(_ text: String) -> String {
        var t = SmartUI.strip(text).replacingOccurrences(of: "```[\\s\\S]*?```", with: " (Code siehe Chat) ", options: .regularExpression)
        t = t.replacingOccurrences(of: "\\[([^\\]]+)\\]\\([^)]+\\)", with: "$1", options: .regularExpression)
        t = t.replacingOccurrences(of: "[*_#`>|]", with: "", options: .regularExpression)
        return t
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
            dictation.onPause = { text in send(text) }
            speaker.onFinish = { listen() }
            listen()
        }
        .onDisappear {
            dictation.stop()
            speaker.stop()
            speaker.onFinish = nil
        }
        .onChange(of: chat.busy) { _, busy in
            guard !busy, let last = chat.messages.last, last.role == .assistant, last.id != lastAnswerId else { return }
            lastAnswerId = last.id
            if last.failed || last.content.isEmpty { phase = last.content.isEmpty ? "Keine Antwort" : last.content; listen(); return }
            phase = "Mythos spricht …"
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
        speaker.stop()
        dismiss()
    }
}
