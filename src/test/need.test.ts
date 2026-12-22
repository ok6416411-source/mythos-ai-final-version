import { describe, expect, it } from "vitest";
import { asksAboutMythos, needOf, shortHints, wantsWebExplicitly } from "../../supabase/functions/_shared/need.ts";
import { SMART_UI_PROMPT, work } from "@/components/chat/SmartUI";
import { FILE_PROMPT } from "@/lib/chatFiles";
import { capabilitiesPrompt } from "@/lib/mythosCapabilities";

const game = "Hier ist es:\n```html\n" + "<div>x</div>\n".repeat(120) + "```";

describe("Bedarf einer Nachricht", () => {
  it.each(["Hallo", "Danke dir!", "Wie rechnet man 13 in eine Binärzahl um?", "Was ist eine Funktion in Mathe?", "Wer ist Lionel Messi?", "Wie sieht ein Rotmilan aus?", "Was bedeutet abstrakt?"])(
    "kurze Frage: %s", (t) => expect(needOf(t)).toBe("simple"));
  it.each(["Bau mir ein Snake Spiel", "Erstelle eine Webseite für meinen Verein", "programmier einen discord bot", "Behebe den Fehler in der Datei", "Analysiere gründlich die Ursachen des Ersten Weltkriegs",
    "TypeError: x is not a function\n at run (app.js:12:3)", "mach ein Minecraft Plugin", "Schreib mir einen ausführlichen Aufsatz über Bienen"])(
    "schwere Aufgabe: %s", (t) => expect(needOf(t)).toBe("hard"));
  it.each(["Mach mir ein Quiz über Tiere", "Schreib ein Gedicht", "/wetter Berlin", "<tool_result name=\"a\">\n" + "x".repeat(3000)])(
    "normal: %s", (t) => expect(needOf(t)).toBe("normal"));
  it("„mach es blau“ nach einem Spiel ist eine Code-Aufgabe, sonst nicht", () => {
    expect(needOf("mach den Hintergrund blau", { lastAnswer: game })).toBe("hard");
    expect(needOf("geht nicht", { lastAnswer: game })).toBe("hard");
    expect(needOf("Danke, super", { lastAnswer: game })).toBe("simple");
    expect(needOf("mach es kürzer", { lastAnswer: "Kurzer Text" })).toBe("normal");
  });
  it("Bilder sind nie eine einfache Frage", () => expect(needOf("Was ist das?", { hasMedia: true })).toBe("normal"));
  it("Fragen über Mythos und Suchwünsche werden erkannt", () => {
    expect(asksAboutMythos("Was kannst du alles?")).toBe(true);
    expect(asksAboutMythos("Wie hoch ist der Eiffelturm?")).toBe(false);
    expect(wantsWebExplicitly("Bau ein Spiel mit einer Figur")).toBe(false);
    expect(wantsWebExplicitly("Bau eine Seite mit den aktuellen Bundesliga-Ergebnissen")).toBe(true);
  });
});

describe("Kurze Hinweise", () => {
  const hints = ["## Anweisungen des Nutzers\nImmer per Du.", "## Werkzeuge (Connectoren)\n- notion: Suche", FILE_PROMPT, SMART_UI_PROMPT, work.PROMPT, capabilitiesPrompt([{ cmd: "/x", desc: "y" } as never])].join("\n\n");
  it("behält Anweisungen und Werkzeuge, lässt lange Anleitungen weg", () => {
    const [m] = shortHints([{ role: "system", content: hints }]);
    const t = String(m.content);
    expect(t).toContain("Immer per Du.");
    expect(t).toContain("- notion: Suche");
    expect(t).toContain('"type":"image"');
    expect(t).not.toContain("Selbstständig weiterarbeiten");
    expect(t.length).toBeLessThan(hints.length * 0.2);
  });
  it("lässt Nutzer-Nachrichten unverändert", () => {
    const u = { role: "user", content: "## Arbeitsweise\nWas heißt das?" };
    expect(shortHints([u])[0]).toBe(u);
  });
});
