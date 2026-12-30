import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { kit } from "@/lib/mythosKit";

const at = new Date(2026, 11, 29, 14, 5).getTime();
describe("Gespräch mit der Stimme", () => {
  it("bleibt in einer Sprache, bis jemand ausdrücklich wechselt", () => {
    expect(kit.voiceLang("Sí, claro, vamos", "de")).toBe("de");
    expect(kit.voiceLang("Rede bitte Englisch mit mir", "de")).toBe("en");
    expect(kit.voiceRules("de")).toContain("nur Deutsch");
  });
  it("antwortet erst nach echter Stille und wartet nach einem offenen Satz länger", () => {
    expect(kit.voicePause("Wie wird das Wetter morgen")).toBe(500);
    for (const t of ["Ich will ein Spiel und", "Mach das, weil", "Also ähm", "I need the"]) expect(kit.voicePause(t)).toBe(1200);
    expect(kit.voicePause("Baue mir einen Hund")).toBe(500);
  });
  it("beantwortet Einfaches sofort und lässt den Rest der KI", () => {
    expect(kit.voiceQuick("Hallo Mythos!", "de")?.key).toBe("hello");
    expect(kit.voiceQuick("Welcher Tag ist heute?", "de", at)?.say).toBe("Heute ist Dienstag, der 29. Dezember 2026.");
    expect(kit.voiceQuick("Wie spät ist es?", "de", at)?.say).toBe("Es ist 14 Uhr 5.");
    for (const t of ["Hallo, wie wird das Wetter?", "Wie viel Uhr ist es in Tokio?", "Was ist heute passiert?", "Danke, und jetzt mach es blau"]) expect(kit.voiceQuick(t, "de")).toBeNull();
  });
  it("sagt bei der ersten Frage „Einen Moment bitte“ und vor dem Nachschauen „Moment“", () => {
    expect(kit.voiceFiller("Erzähl mir was", "de", true)?.say).toBe("Einen Moment bitte.");
    expect(kit.voiceFiller("Wie wird das Wetter morgen?", "de")?.key).toBe("web");
    expect(kit.voiceFiller("Erzähl mir was", "de")).toBeNull();
  });
  it("hört Menschen, aber nicht sich selbst", () => {
    expect(kit.voiceHeard("ich schau kurz nach", "Moment, ich schau kurz nach.")).toBe("");
    expect(kit.voiceHeard("ich schau kurz nach nein warte was ist mit morgen", "Moment, ich schau kurz nach.")).toContain("was ist mit morgen");
  });
  it("schickt Arbeit an den Coder und kennt dessen Stand", () => {
    expect(kit.voiceTask("Mach die Schlange schneller", { coding: true, lang: "de" })?.clip).toBe("order");
    expect(kit.voiceAsk("Wie lange dauert das noch?", true)).toBe("status");
    expect(kit.voiceStatus({ active: true, seconds: 130, step: "schreibt den Code" }, "de")).toContain("2 Minuten");
  });
  it("hat zu jedem festen Satz eine Aufnahme in jeder Stimme", () => {
    const voices = ["90042f762dbf49ba", "c5b66a80d90749fc", "d83fade735f44476", "693f341f13af4242", "88b18e0d81474a0c"];
    for (const v of voices) for (const lang of ["de", "en"]) for (const key of ["web", "coder", "order", "wait", "first", "hello", "how", "thanks", "bye", "hear", "who", "can"])
      expect(existsSync("public" + kit.voiceClipPath(v, { lang, key })), `${v} ${lang} ${key}`).toBe(true);
  });
  it("spricht schneller, ohne den Ton zu verändern", () => {
    const a = Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 24000 * 2 * Math.PI * 200)), b = kit.stretch(a, 24000, 1.2);
    expect(b.length / a.length).toBeCloseTo(1 / 1.2, 1);
    let z = 0; for (let i = 2001; i < 14000; i++) if (b[i - 1] < 0 && b[i] >= 0) z++;
    expect(z / 11999 * 24000).toBeGreaterThan(190); expect(z / 11999 * 24000).toBeLessThan(210);
  });
});
