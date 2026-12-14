import { describe, expect, it } from "vitest";
import "@/lib/mythos-code-shared/smartui.js";

type WorkApi = { PROMPT: string; next(t: string): string | null; strip(t: string): string };
const work = (globalThis as unknown as { MythosWork: WorkApi }).MythosWork;

describe("Arbeitsweise – selbstständig weiter nur wenn nötig", () => {
  it("erkennt den Marker nur am Ende", () => {
    expect(work.next("Kapitel 1 ist fertig.\n\n[WEITER: Kapitel 2 schreiben]")).toBe("Kapitel 2 schreiben");
    expect(work.next("Teil 1\n[WEITER]\n")).toBe("nächster Schritt");
    expect(work.next("Die Antwort ist 42.")).toBeNull();
    expect(work.next("Schreib [WEITER: x] ans Ende, dann geht es weiter. Fertig.")).toBeNull();
  });
  it("entfernt den Marker aus der Anzeige", () => {
    expect(work.strip("Teil 1 fertig.\n[WEITER: Teil 2]")).toBe("Teil 1 fertig.");
    expect(work.strip("Ohne Marker")).toBe("Ohne Marker");
  });
  it("erklärt, wann weitergearbeitet wird", () => {
    expect(work.PROMPT).toMatch(/nur wenn nötig/);
    expect(work.PROMPT).toMatch(/\[WEITER: nächster konkreter Schritt\]/);
  });
});

describe("Abgeschnittener Weiter-Marker", () => {
  it("erkennt [WEITER ohne schließende Klammer am Ende und blendet ihn aus", () => {
    const W = (window as any).MythosWork;
    const text = "Schritt 1: Analyse.\n\n[WEITER: Analyse der Provider-Konfiguration und Erstellung des";
    expect(W.next(text)).toContain("Analyse der Provider");
    expect(W.strip(text)).not.toContain("WEITER");
  });
});
