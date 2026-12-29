import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { kit } from "@/lib/mythosKit";

const ENGINE = readFileSync("src/lib/mythos-code-shared/gamekit.js", "utf8");
const page = (code: string) => `<!doctype html><html><head></head><body><script src="mythos-spiel.js"></script><script>${code}</script></body></html>`;

describe("Große 3D-Welten", () => {
  it("erkennt die vier Spielarten", () => {
    expect(kit.gameKind("Bau mir ein Autorennen")).toBe("race");
    expect(kit.gameKind("Baue ein Top Gun Jet Spiel")).toBe("jet");
    expect(kit.gameKind("Mach ein Snowboard Spiel")).toBe("ski");
    expect(kit.gameKind("Bau ein Freistoß Spiel")).toBe("kick");
    expect(kit.gameWish("Bau ein Elfmeterschießen mit 5 Schüssen")).toBe(true);
  });
  it("lässt 2D-Wünsche und andere Spiele in Ruhe", () => {
    expect(kit.gameKind("Bau ein Rennspiel von oben")).toBe("drive");
    expect(kit.gameKind("Mach mir ein Jetpack Spiel")).toBe("fly");
    expect(kit.gameKind("Bau mir ein cooles snake Game")).toBe("board");
    expect(kit.gameKind("Mach jetzt ein Spiel mit Katzen")).toBe("board");
    expect(kit.gameKind("Fortnite Klon")).toBe("three");
  });
  it("gibt die Vorlage samt Anleitung mit", () => {
    const p = kit.gamePrompt("Autorennen Spiel");
    expect(p).toContain("g.world.landscape(");
    expect(p).toContain("g.race({ laps: 3");
    expect(kit.gamePrompt("Snake Spiel")).not.toContain("g.rival(");
  });
  it("lässt die 3D-Welten aus Seiten weg, die sie nicht brauchen", () => {
    const small = kit.inlineGame(page("MythosGame({ start(g) { g.platformer(); } })"), ENGINE);
    const big = kit.inlineGame(page("MythosGame({ start(g) { g.world.landscape({}); } })"), ENGINE);
    expect(small).not.toContain("function vista(");
    expect(big).toContain("function vista(");
    const code = /<script>\n([\s\S]*?)\n<\/script>/.exec(small)![1];
    expect(() => new Function(code)).not.toThrow();
  });
});

describe("Rätsel und Rechnen", () => {
  const last = (q: string) => String(kit.lastTurn([{ role: "user", content: q }])[0].content);
  it("lässt erst prüfen und dann antworten", () => {
    expect(last("Cem ist vor Ada, aber nicht Erster. Dana ist direkt hinter Ben. Wie ist die Reihenfolge?")).toContain("widersprechen");
    expect(last("Ein Zug fährt 120 km in 1,5 Stunden. Wie viele Kilometer schafft er in 4 Stunden?")).toContain("Rechne zuerst");
  });
  it("hängt an normale Fragen nichts an", () => {
    for (const q of ["Wie viele Tage bleibst du wach?", "Wer ist der Kanzler von Deutschland?", "Bau mir ein Quiz Spiel mit 10 Fragen", "Schreib mir eine Bewerbung als Koch", "Erklär mir Photosynthese"]) {
      expect(last(q)).not.toMatch(/Rechne zuerst|Arbeite zuerst/);
    }
  });
});
