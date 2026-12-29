import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";

describe("Spiele", () => {
  it("erkennt Spielwünsche und wählt die Vorlage im passenden Genre", () => {
    expect(kit.gameWish("Bau mir ein cooles snake Game")).toBeTruthy();
    const pairs: [string, string][] = [
      ["Bau mir ein cooles snake Game", "Snake"], ["Flappy Bird mit Weltraum-Thema und Power-ups", "Sternenflug"], ["Tetris", "Blockfall"],
      ["Tycoon Game", "Plätzchenwerk"], ["Autorennen Spiel", "Kirschblüten GP"], ["Autorennen von oben Spiel", "Nachtfahrt"], ["Zombie Spiel wo man Wellen überlebt und Waffen aufrüsten kann", "Nachtwache"],
      ["Tower Defense", "Turmwacht"], ["Memory", "Paare"], ["Breakout", "Steinbruch"], ["Endless Runner", "Dachläufer"], ["Mario Klon", "Pilzwald"], ["Fortnite in 3D", "Letzte Insel"], ["Space Invaders", "Sternenjäger"],
    ];
    for (const [wish, title] of pairs) expect(kit.gamePrompt(wish), wish).toContain(`<title>${title}</title>`);
  });
  it("setzt die Engine fest in die Datei ein", () => {
    const page = '<!doctype html><html><head></head><body><script src="mythos-spiel.js"></script><script>MythosGame({})</script></body></html>';
    const out = kit.inlineGame(page, "var x='</script>';");
    expect(out).not.toContain('src="mythos-spiel.js"');
    expect(out).toContain("<\\/script>");
  });
  it("merkt abgeschnittene Antworten und fügt sie nahtlos zusammen", () => {
    const whole = "Hier:\n```html\n<!doctype html><html><body>eins zwei drei vier fünf</body></html>\n```";
    const cut = whole.slice(0, 48);
    expect(kit.cutOff(cut)).toBe(true);
    expect(kit.cutOff(whole)).toBe(false);
    expect(kit.joinCut(cut, whole.slice(48))).toBe(whole);
    expect(kit.joinCut(cut, whole.slice(30))).toBe(whole);
  });
});

describe("Emojis", () => {
  it("bleiben im Code und in Dateien, verschwinden nur aus Sätzen", () => {
    const code = '```datei:spiel.html\ng.draw("🍎", 1, 2);\n```';
    expect(kit.noEmoji("🚀 Fertig!\n" + code + "\nViel Spaß 🎮")).toBe("Fertig!\n" + code + "\nViel Spaß ");
    expect(kit.noEmoji('```js\nx = "🍎"')).toBe('```js\nx = "🍎"');
    expect(kit.noEmoji("Nutze `🍎` als Apfel 🍎")).toBe("Nutze `🍎` als Apfel ");
  });
});

describe("Sprachmodus", () => {
  it("gibt echte Arbeit sofort weiter, Fragen nicht", () => {
    for (const t of ["Bau mir ein Snake Spiel", "Kannst du mir bitte eine Website für meinen Verein machen", "Programmier mir ein Spiel mit Autos"]) expect(kit.voiceTask(t), t).toBeTruthy();
    for (const t of ["Was ist Neptun?", "Wie geht es dir?", "Erzähl mir einen Witz", "Wie baut man ein Spiel?"]) expect(kit.voiceTask(t), t).toBeNull();
  });
  it("spricht den internen Auftrag nie aus – auch nicht halb gestreamt", () => {
    expect(kit.voiceSplit("Mach ich! [AUFTRAG: Baue eine Uhr]")).toEqual({ text: "Mach ich!", task: "Baue eine Uhr" });
    expect(kit.voiceSplit("Mach ich! [AUFTR").text).toBe("Mach ich!");
  });
});
