// Mythos-Stimme (Fish Audio) für HTML-Animationen und -Seiten: Die Seite ruft window.mythosVoice.speak(text) auf,
// die App vertont den Satz über den Server (mit Anmeldung, ohne der Seite einen Schlüssel zu geben) und spielt ihn ab.
// Geht das nicht, spricht die Seite selbst mit der Gerätestimme weiter.
import AVFoundation
import WebKit

@MainActor
final class AnimationVoice: NSObject, WKScriptMessageHandler, AVAudioPlayerDelegate {
    static let name = "mythosSpeak"

    /// JS-Schnittstelle, die vor jeder Seite geladen wird.
    static let script = """
    (function(){if(window.mythosVoice)return;var n=0,cb={};\
    window.__mythosVoiceDone=function(id,ok){var f=cb[id];delete cb[id];if(f)f(ok)};\
    function call(m){return new Promise(function(r){var id=++n;cb[id]=r;try{webkit.messageHandlers.mythosSpeak.postMessage(Object.assign({id:id},m))}catch(e){delete cb[id];r(false)}})}\
    function sys(t){return new Promise(function(r){try{var u=new SpeechSynthesisUtterance(t);u.lang=document.documentElement.lang||'de-DE';u.onend=u.onerror=function(){r()};speechSynthesis.speak(u)}catch(e){r()}})}\
    window.mythosVoice={fish:true,\
    prepare:function(lines){return call({op:'prepare',lines:(lines||[]).map(String)})},\
    speak:function(t){t=String(t||'').trim();if(!t)return Promise.resolve();return call({op:'speak',text:t}).then(function(ok){if(!ok)return sys(t)})},\
    stop:function(){try{speechSynthesis.cancel()}catch(e){}return call({op:'stop'})}};})();
    """

    weak var web: WKWebView?
    private var cache: [String: Task<Data?, Never>] = [:]
    private var player: AVAudioPlayer?
    private var pending: Int?

    static func attach(to controller: WKUserContentController) -> AnimationVoice {
        let voice = AnimationVoice()
        controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(voice, name: name)
        return voice
    }

    func detach(from controller: WKUserContentController) {
        controller.removeScriptMessageHandler(forName: Self.name)
        stop()
        cache.values.forEach { $0.cancel() }
        cache = [:]
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let id = (body["id"] as? NSNumber)?.intValue else { return }
        let op = body["op"] as? String ?? ""
        let text = body["text"] as? String ?? ""
        let lines = (body["lines"] as? [Any])?.compactMap { $0 as? String } ?? []
        handle(op: op, id: id, text: text, lines: lines)
    }

    private func handle(op: String, id: Int, text: String, lines: [String]) {
        switch op {
        case "prepare":
            // Die ersten Sätze vorladen, damit die Animation ohne Pause startet.
            let tasks = lines.prefix(12).map { audio(for: $0) }
            Task {
                for t in tasks.prefix(2) { _ = await t.value }
                done(id, true)
            }
        case "speak":
            stop()
            let task = audio(for: text)
            pending = id
            Task {
                guard let data = await task.value, pending == id, let p = try? AVAudioPlayer(data: data) else {
                    if pending == id { pending = nil }
                    done(id, false)
                    return
                }
                try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
                try? AVAudioSession.sharedInstance().setActive(true)
                p.delegate = self
                player = p
                if !p.play() { player = nil; pending = nil; done(id, false) }
            }
        default:
            stop()
            done(id, true)
        }
    }

    private func audio(for text: String) -> Task<Data?, Never> {
        let key = String(text.prefix(800))
        if let t = cache[key] { return t }
        let voice = MythosVoice.selected
        let t = Task<Data?, Never> {
            guard voice != MythosVoice.system, !key.isEmpty else { return nil }
            return try? await Backend.shared.speech(text: key, voice: voice, speed: MythosVoice.speed, language: Speaker.language(of: key))
        }
        cache[key] = t
        return t
    }

    private func stop() {
        player?.stop()
        player = nil
        if let id = pending { pending = nil; done(id, true) }
    }

    private func done(_ id: Int, _ ok: Bool) {
        web?.evaluateJavaScript("window.__mythosVoiceDone&&window.__mythosVoiceDone(\(id),\(ok))", completionHandler: nil)
    }

    nonisolated func audioPlayerDidFinishPlaying(_ p: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            guard self.player === p else { return }
            self.player = nil
            if let id = self.pending { self.pending = nil; self.done(id, true) }
        }
    }
}
