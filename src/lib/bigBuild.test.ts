import { describe, expect, it } from "vitest";
import "@/lib/mythos-code-shared/agentkit.js";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const kit = (globalThis as any).MythosKit;
const note = (t: string) => kit.lastTurn([{ role: "user", content: t }]).at(-1).content as string;

describe("Große Bauwünsche", () => {
  it("bekommen einen Plan, kleine nur einen Satz", () => {
    expect(note("Baue mir ein realistisches 3D Rennspiel mit Wetter")).toContain("3 bis 5 kurze Sätze");
    expect(note("bau mir ein snake spiel")).not.toContain("3 bis 5 kurze Sätze");
  });
  it("machen aus einem bekannten Vorbild ein eigenes Spiel", () => {
    const t = "Mach mir ein 3D Game wie spiderman 2 fürs Handy";
    expect(kit.gameKind(t)).toBe("city");
    expect(note(t)).toContain("EIGENES Spiel");
    expect(kit.buildStatus(t)).toBe("Baut dir ein eigenes Spiel …");
    expect(note("bau mir ein autorennen")).not.toContain("EIGENES Spiel");
    expect(kit.gameKind("bau mir stickman hook in 2d")).toBe("swing");
  });
  it("zeigen beim Nachbessern, was behoben wird, statt wieder „Baut …“", () => {
    expect(kit.fixStatus(["g.canSee is not a function"], 1)).toBe("Behebt einen Fehler im Code …");
    expect(kit.fixStatus(["Das Spiel reagiert nicht auf Tasten"], 2)).toBe("Behebt die Steuerung (Versuch 2) …");
  });
});

describe("Fragen nach Ideen", () => {
  it("bauen noch nichts, sondern schlagen vor", () => {
    const t = "Mir ist langweilig, was könntest du mir für ein Game bauen";
    expect(kit.ideaWish(t)).toBeTruthy();
    expect(kit.buildStatus(t)).toBe("");
    expect(kit.ideaWish("bau mir ein snake spiel")).toBeFalsy();
  });
});

describe("Verzeiht Fehler schwacher Modelle", () => {
  it("setzt einen fehlenden Dateirahmen", () => {
    const a = "Ich baue dir ein Spiel.\n\ndatei:spiel.html\n<!doctype html><html><body>x</body></html>\n\nViel Spaß.";
    expect(kit.dropBroken(a)).toEqual({ broken: false, text: "Ich baue dir ein Spiel.\n\n```datei:spiel.html\n<!doctype html><html><body>x</body></html>\n```\n\n\nViel Spaß." });
    const ok = "So:\n```html\n<!doctype html><html></html>\n```";
    expect(kit.dropBroken(ok).text).toBe(ok);
    expect(kit.dropBroken("Der Text <html> ist ein Tag.").text).toBe("Der Text <html> ist ein Tag.");
  });
  it("macht aus „status(g) => …“ gültigen Code und lässt async-Funktionen in Ruhe", () => {
    const h = '<html><script src="mythos-spiel.js"></script>\n<script>\nMythosGame({\n  status(g) => g.score,\n  start(g) {}\n});\nasync (x) => x;\n</script></html>';
    const out = kit.inlineGame(h, "/*ENGINE*/");
    expect(out).toContain("  status: (g) => g.score,");
    expect(out).toContain("\nasync (x) => x;");
  });
  it("gibt der Schwing-Stadt den großen 3D-Teil mit", () => {
    const eng = "a/*VISTA*/welt/*ENDVISTA*/b", page = (c: string) => '<html><script src="mythos-spiel.js"></script><script>MythosGame({start(g){' + c + "}})</script></html>";
    expect(kit.inlineGame(page("g.world.skyline({})"), eng)).toContain("welt");
    expect(kit.inlineGame(page("g.add({})"), eng)).not.toContain("welt");
  });
});
