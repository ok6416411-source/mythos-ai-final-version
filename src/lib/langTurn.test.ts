import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";

describe("Antwort in der Sprache des Nutzers", () => {
  it("erkennt die Sprache", () => {
    for (const [t, l] of [["Build me a snake game", "English"], ["bau mir ein snake game", "Deutsch"], ["Fais-moi un jeu de voiture", "Français"], ["haz un juego de coches", "Español"], ["ok", ""], ["hi", ""], ["Wetter Berlin", ""]]) expect(kit.langOf(t), t).toBe(l);
  });
  it("hängt den Hinweis nur bei anderen Sprachen an und merkt sich das Gespräch", () => {
    const de = [{ role: "user", content: "Wie geht das?" }];
    expect(kit.lastTurn(de)).toEqual(de);
    const en = kit.lastTurn([{ role: "user", content: "How do I cook rice?" }, { role: "assistant", content: "…" }, { role: "user", content: "ok" }]);
    expect(en[2].content).toContain("Answer in English");
    expect(en[0].content).toBe("How do I cook rice?");
  });
  it("Spiele: passende Vorlage und Erinnerung an die Engine", () => {
    expect(kit.gameKind("Mach mir ein Jump and Run mit einer Katze")).toBe("platform");
    expect(kit.gameKind("Endless Runner auf Dächern")).toBe("runner");
    expect(kit.gameKind("Tycoon mit Pizzeria")).toBe("idle");
    expect(kit.lastTurn([{ role: "user", content: "Bau mir ein Snake Spiel" }])[0].content).toContain("mythos-spiel.js");
    expect(kit.lastTurn([{ role: "user", content: "Bau mir ein Snake Spiel in Python mit pygame" }])[0].content).not.toContain("mythos-spiel.js");
  });
});
