import AVFoundation
import Foundation

/// Vorab erzeugte Coach-Stimme (Fish Audio, liegt als MP3 in der App – kein Internet nötig).
/// Fehlt ein Schnipsel, spricht die Gerätestimme den ganzen Satz.
@MainActor
final class VoicePack: NSObject, AVAudioPlayerDelegate {
    static let shared = VoicePack()

    private var queue: [URL] = []
    private var player: AVAudioPlayer?
    private var cache: [String: URL?] = [:]
    private var pools: [String: Int] = [:]

    /// Gibt es überhaupt eine eingebaute Stimme?
    lazy var available: Bool = url("ex_pushup") != nil && url("n10") != nil

    func url(_ key: String) -> URL? {
        if let hit = cache[key] { return hit }
        let u = Bundle.main.url(forResource: "fv_" + key, withExtension: "mp3")
        cache[key] = u
        return u
    }

    /// Spielt die Schnipsel nacheinander. false, wenn einer fehlt (dann spricht die Gerätestimme).
    func play(_ keys: [String]) -> Bool {
        guard available, !keys.isEmpty else { return false }
        let urls = keys.compactMap(url)
        guard urls.count == keys.count else { return false }
        stop()
        queue = urls
        next()
        return true
    }

    var isPlaying: Bool { player?.isPlaying == true || !queue.isEmpty }

    func stop() {
        queue.removeAll()
        player?.stop()
        player = nil
    }

    private func next() {
        guard !queue.isEmpty else { player = nil; return }
        let u = queue.removeFirst()
        player = try? AVAudioPlayer(contentsOf: u)
        player?.delegate = self
        player?.prepareToPlay()
        if player?.play() != true { next() }
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.next() }
    }

    /// Zufälliger Spruch aus einem Pool (hype_1 … hype_N).
    func pick(_ pool: String) -> String? {
        let n: Int
        if let known = pools[pool] { n = known } else {
            var i = 0
            while url("\(pool)_\(i + 1)") != nil { i += 1 }
            pools[pool] = i
            n = i
        }
        guard n > 0 else { return nil }
        return "\(pool)_\(Int.random(in: 1...n))"
    }

    // MARK: Satzbausteine

    static func number(_ n: Int) -> [String] {
        if n <= 120 { return ["n\(max(0, n))"] }
        return ["n\(n / 60)", "minuten"]
    }

    static func amount(_ e: Exercise, _ n: Int) -> [String] {
        number(n) + [e.measure == .reps ? "wdh" : "sek"] + (e.perSide ? ["je_seite"] : [])
    }
}

/// Motivierende Texte – dieselben Sätze, die als Fish-Audio-Schnipsel vorliegen (scripts/forge-voice.py).
enum Hype {
    static let work = [
        "Komm schon, du schaffst das!", "Saubere Technik – genau so!", "Jede Wiederholung zählt!",
        "Das ist dein Sommer, der gerade entsteht!", "Atmen nicht vergessen – weiter!", "Stark! Nicht nachlassen!",
        "Du bist stärker als du denkst!", "Spür das Brennen – das ist Fortschritt!", "Noch ein bisschen – dranbleiben!",
        "Genau dafür machst du das!", "Kopf hoch, Brust raus – weiter!", "Fokus! Du bist im Flow!",
    ]
    static let rest = [
        "Kurz durchatmen. Schultern locker.", "Trink einen Schluck Wasser.", "Gut gemacht – gleich geht's weiter.",
        "Schüttel die Arme kurz aus.", "Pause ist Teil des Trainings.", "Tief einatmen – und langsam aus.",
        "Der nächste Satz wird genauso stark.", "Lockern, aber nicht kalt werden.",
    ]
    static let start = [
        "Auf geht's! Heute wirst du ein Stück stärker.", "Los geht's – volle Konzentration!",
        "Willkommen zurück! Zeig mir, was du drauf hast.", "Heute zählt. Lass uns loslegen!",
    ]
    static let last = [
        "Letzter Satz! Alles rein!", "Der letzte – mach ihn zum besten!", "Finale! Gib alles!",
    ]
    static let half = [
        "Halbzeit! Du machst das richtig gut.", "Die Hälfte ist geschafft – weiter so!",
    ]
    static let done = [
        "Geschafft! Stark gemacht.", "Lektion erledigt – du bist eine Maschine!",
        "Wieder ein Schritt Richtung Sommerform!", "Das war richtig stark. Ich bin stolz auf dich!",
        "Erledigt! Morgen bist du noch stärker.",
    ]
    static let record = ["Neuer Rekord! Wahnsinn!", "Persönliche Bestleistung!"]

    static func random(_ list: [String]) -> String { list.randomElement() ?? "" }
}
