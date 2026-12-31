import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";
import { bank } from "@/lib/werkbank";

describe("Zwischennachrichten und Werkzeug-Felder", () => {
  it("zeigt Empfänger, Betreff und Text auch ohne markierte Pflichtfelder", () => {
    const long = "Optional. " + "Sehr lange Beschreibung ".repeat(12);
    const props = Object.fromEntries(["attachments", "bcc", "body", "cc", "draftId", "htmlBody", "includeSignature", "replyThreadId", "subject", "to"].map(k => [k, { type: k === "to" ? "array" : "string", description: long }]));
    const line = kit.params({ properties: props });
    expect(line.startsWith("to (Liste)")).toBe(true);
    for (const k of Object.keys(props)) expect(line).toContain(k);
    expect(line.length).toBeLessThan(640);
  });
  it("ein Wunsch geht nie verloren, eine Frage stört die Arbeit nicht", () => {
    expect(kit.sideSplit("Klar. [AUFTRAG: Auto rot]", "mach das Auto rot")).toEqual({ text: "Klar.", task: "mach das Auto rot" });
    expect(kit.sideSplit("Mach ich.", "mach es blau").task).toBe("mach es blau");
    expect(kit.sideSplit("Zwei Schritte noch.", "wie weit bist du?").task).toBe("");
    expect(kit.sideSplit("", "mach es blau").text).toContain("nächsten Schritt");
  });
  it("die Werkbank baut die Nachricht ein und ist vorher nicht fertig", () => {
    const S = bank.begin("Bau mir ein Spiel"); S.report = "Läuft ohne Fehlermeldung.";
    bank.hear(S, ["mach das Auto rot"]);
    expect(bank.next(S)).toContain("mach das Auto rot"); expect(S.report).toContain("noch nicht fertig");
  });
  it("lange Beschreibungen und große Dateien laufen in kleinen Schritten", () => {
    expect(kit.bankWish("Baue ein Spiel, in dem du Drohnen fliegst. ".repeat(12))).toBe(true);
    expect(kit.bankWish("Korrigiere diesen Text über ein Spiel, mach ihn schöner. ".repeat(12))).toBe(false);
    const chat = (code: string) => [{ role: "user", content: "bau mir ein Weltraumspiel" }, { role: "assistant", content: "Da:\n```datei:spiel.html\n" + code + "\n```" }];
    const page = "<html><title>Orbit</title>\n" + "<p>x</p>\n".repeat(1500) + "</html>";
    expect(kit.adoptFile(chat(page), "mach die Figur größer")?.files["index.html"]).toContain("Orbit");
    expect(kit.adoptFile(chat(page), "danke")).toBeNull();
    expect(kit.adoptFile(chat(page.replace("<title>", '<script src="mythos-spiel.js"></script><title>')), "mach die Figur größer")).toBeNull();
  });
  it("eine Fehlermeldung wird repariert, nicht nur angekündigt, und in der Sprache des Nutzers", () => {
    const err = "SyntaxError: Unexpected token}. Expected) to end an argument list. (Zeile";
    expect(kit.promised(err, "I'll fix the syntax error and provide the corrected complete file in English.")).toContain("nur angekündigt");
    expect(kit.promised("mach die Figur größer", "Ich ändere die Größe der Figur.")).toContain("nur angekündigt");
    expect(kit.promised("danke", "Ich schaue gern später noch mal drüber.")).toBe("");
    expect(kit.projectTalk(err)).toBe(true);
    expect(kit.chatLang([{ role: "user", content: "Bau mir ein Spiel mit Geldrollen" }, { role: "assistant", content: "ok" }, { role: "user", content: err }], "de")).toBe("Deutsch");
    expect(kit.chatLang([{ role: "user", content: err }], "de")).toBe("Deutsch");
  });
});
