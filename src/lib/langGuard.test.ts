import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";
import { dropWrongLang } from "../../supabase/functions/_shared/langGuard.ts";

const u = (...t: string[]) => t.map((content) => ({ role: "user", content }));
const note = (l: string) => `\n\n(Answer in ${l}, the language of my message – including headings, buttons and every text inside files or games. Do not answer in German.)`;

describe("kurze Sätze kippen nicht in eine fremde Sprache", () => {
  it("Umgangssprache bleibt Deutsch", () => {
    for (const t of ["Na klar, bei dir?", "Na klar", "ne lass mal", "Na dann", "na gut", "jo passt", "du bist da", "echt jetzt"]) expect(["Deutsch", ""], t).toContain(kit.langOf(t));
    expect(kit.chatLang(u("Hallo", "Moin", "Na klar, bei dir?"), "de")).toBe("Deutsch");
  });
  it("andere Sprachen werden weiter erkannt", () => {
    for (const [t, l] of [["Co jest?", "Polski"], ["Cześć, jak się masz?", "Polski"], ["bana bir oyun yap", "Türkçe"], ["Merhaba", "Türkçe"], ["Fais du pain avec moi", "Français"], ["Hola", "Español"], ["What is this?", "English"], ["Explain gravity", "English"], ["Maak een spel voor mij", "Nederlands"]]) expect(kit.langOf(t), t).toBe(l);
  });
  it("der Server entfernt den falschen Hinweis älterer Apps, den richtigen nicht", () => {
    expect(dropWrongLang(u("Moin", "Na klar, bei dir?" + note("Polski")))[1].content).toBe("Na klar, bei dir?");
    for (const m of [u("Co jest?" + note("Polski")), u("How are you?" + note("English")), u("Fais du pain" + note("Français"))]) expect(dropWrongLang(m)).toBe(m);
    const parts = [{ role: "user", content: [{ type: "text", text: "Na klar, bei dir?" }, { type: "text", text: note("Polski").trim() }] }];
    expect(dropWrongLang(parts)[0].content).toEqual([{ type: "text", text: "Na klar, bei dir?" }]);
  });
});
