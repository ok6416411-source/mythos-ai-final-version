import { describe, expect, it } from "vitest";
import "../lib/mythos-code-shared/agentkit.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const k = (globalThis as any).MythosKit;

describe("Rätsel-Spiele", () => {
  it("wählt für Strahl, Rohre und andere Rätsel das passende Grundgerüst", () => {
    expect(k.gamePrompt("Bau mir ein Puzzle-Spiel mit Laser und Spiegeln")).toContain("Lichtpost");
    expect(k.gamePrompt("Bau ein Rohr-Puzzle mit Wasser")).toContain("Wasserwerk");
    expect(k.gamePrompt("Bau ein Sokoban Rätsel")).toContain("Nachtlichter");
    expect(k.gamePrompt("Bau ein Snake Spiel")).not.toContain("Rätsel-Modus");
  });
  it("setzt in jede Schleife einen Wächter und lässt Texte in Ruhe", () => {
    const out = k.guardLoops('while (true) { x++; } const t = "while (1) {";');
    expect(out).toContain("MythosGame.loop()");
    expect(out).toContain('"while (1) {"');
    expect(() => new Function(out)).not.toThrow();
  });
});

describe("Bild zu 3D ohne PC", () => {
  it("liefert sofort die fertige Seite mit dem echten Bild", () => {
    const a = k.modelAnswer("Mach die Frau zu einem 3D Modell", ["https://x/alt.jpg", "https://x/neu.jpg"]);
    expect(a).toContain('image: "https://x/neu.jpg"');
    expect(a).toContain("```datei:3d-modell.html");
  });
  it("greift nicht bei Fragen, Spielen oder ohne Bild", () => {
    expect(k.modelAnswer("Was ist ein 3D Modell?", ["a"])).toBeNull();
    expect(k.modelAnswer("Bau ein 3D Spiel", ["a"])).toBeNull();
    expect(k.modelAnswer("Mach das zu 3D", [])).toBeNull();
  });
});
