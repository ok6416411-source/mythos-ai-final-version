// „/“-Befehle in der App: dieselben wie im Web, soweit sie auf dem iPhone Sinn ergeben, plus App-Befehle
// (neuer Chat, Connectoren, Sprachmodus …). Tippt man „/“, erscheint die Liste über dem Eingabefeld.
import SwiftUI

struct SlashCommand: Identifiable, Hashable {
    let cmd: String
    let args: String
    let icon: String
    let desc: String
    /// Braucht der Befehl Text dahinter? Dann setzt ein Tipp nur den Befehl ein, sonst wird er sofort ausgeführt.
    var needsArg: Bool { args.hasPrefix("<") }
    var id: String { cmd }

    static let all: [SlashCommand] = [
        // An die KI (wie auf der Website)
        SlashCommand(cmd: "/image", args: "<beschreibung>", icon: "photo.artframe", desc: "KI-Bild erstellen – mit angehängtem Foto: das Foto bearbeiten"),
        SlashCommand(cmd: "/music", args: "<stil>", icon: "music.note", desc: "Song komponieren – sofort, ohne Download"),
        SlashCommand(cmd: "/grafik", args: "<motiv>", icon: "paintpalette", desc: "Grafik zeichnen lassen – erscheint direkt als Bild"),
        SlashCommand(cmd: "/pixelbild", args: "<motiv> [hd]", icon: "square.grid.3x3.fill", desc: "Pixelbild 1024×1024 (hd: 1920×1080) – als PNG oder P6 sichern"),
        SlashCommand(cmd: "/widget", args: "<wunsch>", icon: "rectangle.3.group", desc: "Eigenes Widget für den Home-Bildschirm entwerfen lassen"),
        SlashCommand(cmd: "/animation", args: "<produkt/idee>", icon: "wand.and.stars", desc: "Animation oder Video mit Musik: Countdown, Gruß, Werbeclip – als MP4 sichern"),
        SlashCommand(cmd: "/goal", args: "<ziel>", icon: "target", desc: "Ziel setzen – Mythos arbeitet Schritt für Schritt selbstständig"),
        SlashCommand(cmd: "/research", args: "<thema>", icon: "doc.text.magnifyingglass", desc: "Gründliche Recherche mit Websuche"),
        SlashCommand(cmd: "/wetter", args: "[ort]", icon: "cloud.sun", desc: "Live-Wetter mit 7-Tage-Vorhersage"),
        SlashCommand(cmd: "/translate", args: "<sprache> [text]", icon: "character.bubble", desc: "Übersetzen – ohne Text die letzte Antwort"),
        SlashCommand(cmd: "/summarize", args: "", icon: "text.redaction", desc: "Diesen Chat zusammenfassen"),
        SlashCommand(cmd: "/quiz", args: "[thema]", icon: "questionmark.bubble", desc: "Interaktives Quiz zum Antippen"),
        SlashCommand(cmd: "/spiel", args: "", icon: "gamecontroller", desc: "Party-Spiel: Imposter, Wer bin ich?, 20-€-Draft"),
        SlashCommand(cmd: "/identity", args: "<name>", icon: "person.crop.circle.badge.questionmark", desc: "Persona in diesem Chat wechseln"),
        // App
        SlashCommand(cmd: "/code", args: "", icon: "chevron.left.forwardslash.chevron.right", desc: "Code: auf dem PC oder in einem GitHub-Repo arbeiten"),
        SlashCommand(cmd: "/koppeln", args: "", icon: "desktopcomputer", desc: "Mythos Code auf deinem PC steuern – mit demselben Konto schon verbunden"),
        SlashCommand(cmd: "/sprache", args: "", icon: "waveform", desc: "Sprachmodus: sprechen und vorlesen lassen"),
        SlashCommand(cmd: "/neu", args: "", icon: "square.and.pencil", desc: "Neuen Chat beginnen"),
        SlashCommand(cmd: "/suche", args: "", icon: "magnifyingglass", desc: "Alte Chats durchsuchen"),
        SlashCommand(cmd: "/connectoren", args: "", icon: "square.stack.3d.up", desc: "Connectoren verwalten und hinzufügen"),
        SlashCommand(cmd: "/skills", args: "", icon: "book.closed", desc: "Eigene Skills schreiben oder aus GitHub laden"),
        SlashCommand(cmd: "/erinnerungen", args: "", icon: "brain", desc: "Was Mythos sich über dich merkt"),
        SlashCommand(cmd: "/projekte", args: "", icon: "folder", desc: "Chats bündeln, mit eigenen Anweisungen je Projekt"),
        SlashCommand(cmd: "/anpassen", args: "", icon: "slider.horizontal.3", desc: "Eigene Anweisungen für Mythos – gelten auf allen Geräten"),
        SlashCommand(cmd: "/einstellungen", args: "", icon: "gearshape", desc: "Einstellungen öffnen"),
        SlashCommand(cmd: "/codeprogramm", args: "", icon: "arrow.down.circle", desc: "Mythos Code für Windows herunterladen"),
        SlashCommand(cmd: "/widgets", args: "", icon: "square.grid.2x2", desc: "Meine Widgets ansehen und verwalten"),
        SlashCommand(cmd: "/einladen", args: "", icon: "gift", desc: "Freunde einladen: 7 Tage Light für sie, 7 Tage Pro für dich"),
        SlashCommand(cmd: "/rückblick", args: "", icon: "sparkles.rectangle.stack", desc: "Dein Mythos-Jahresrückblick: dein Jahr in Zahlen, Themen und Rekorden"),
        SlashCommand(cmd: "/hilfe", args: "", icon: "list.bullet", desc: "Alle Befehle anzeigen"),
    ]

    static let featured = ["/image", "/goal", "/research", "/sprache", "/projekte", "/connectoren", "/skills", "/hilfe"]

    /// Passende Befehle, solange der Nutzer noch den Befehl selbst tippt („/gr“ → /grafik).
    static func matches(for text: String, own: () -> [SlashCommand] = { [] }) -> [SlashCommand] {
        guard text.hasPrefix("/"), !text.contains(where: \.isWhitespace) else { return [] }
        let q = text.lowercased()
        let mine = own().filter { $0.cmd.hasPrefix(q) }
        // Beim bloßen „/“ stehen nur die wichtigsten Befehle und die eigenen – alles andere erscheint beim Weitertippen.
        let base = all.filter { $0.cmd.hasPrefix(q) }
        let list = q == "/" ? featured.compactMap { f in all.first { $0.cmd == f } } + mine.filter { !$0.cmd.contains(":") }.prefix(12)
            : base + mine.filter { !$0.cmd.contains(":") || q.contains(":") || mine.count < 80 }
        return list.count == 1 && list[0].cmd == q && list[0].needsArg ? [] : list
    }

    /// Befehle aus eigenen Skills und verbundenen Connectoren.
    static func own(skills: [UserSkill], connectors: [Kit.Command]) -> [SlashCommand] {
        skills.map { SlashCommand(cmd: "/" + $0.id, args: "[aufgabe]", icon: "book.closed", desc: $0.description) }
            + connectors.map { SlashCommand(cmd: $0.cmd, args: "[aufgabe]", icon: $0.tool.isEmpty ? "square.stack.3d.up" : "wrench.and.screwdriver", desc: $0.desc) }
    }

    static func helpText(own: [SlashCommand]) -> String {
        let mine = own.filter { !$0.cmd.contains(":") }
        return "**Befehle in der App**\n\n" + all.map { "- `\($0.cmd)\($0.args.isEmpty ? "" : " " + $0.args)` – \($0.desc)" }.joined(separator: "\n")
            + (mine.isEmpty ? "" : "\n\n**Deine Skills und Connectoren**\n\n" + mine.map { "- `\($0.cmd)` – \($0.desc)" }.joined(separator: "\n"))
            + "\n\nTipp einfach `/` ins Eingabefeld, dann erscheint die Liste. Du musst die Befehle aber nicht tippen: Schreib einfach normal, z. B. „Erstelle mir ein Widget mit …“, „Mach ein Silvester-Video“, „Bau mir eine Website für …“, „Recherchiere gründlich zu …“ oder „Öffne die Einstellungen“ – Mythos erkennt das selbst."
    }
}

/// Liste über dem Eingabefeld.
struct SlashListView: View {
    let items: [SlashCommand]
    let pick: (SlashCommand) -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                ForEach(items) { c in
                    Button { pick(c) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: c.icon)
                                .font(.system(size: 16, weight: .medium))
                                .foregroundStyle(Theme.accent)
                                .frame(width: 30, height: 30)
                                .background(Theme.accent.opacity(0.13), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                            VStack(alignment: .leading, spacing: 1) {
                                HStack(spacing: 6) {
                                    Text(c.cmd).font(.subheadline.weight(.semibold)).foregroundStyle(.primary)
                                    if !c.args.isEmpty {
                                        Text(c.args).font(.caption.monospaced()).foregroundStyle(.secondary)
                                    }
                                }
                                Text(c.desc).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 7)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.vertical, 4)
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxHeight: min(CGFloat(items.count) * 50 + 8, 260))
    }
}
