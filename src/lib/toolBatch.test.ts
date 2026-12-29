import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";

type Call = { tool: Record<string, unknown> | null; error: string };
type Msg = { role: string; content: string; batch?: boolean };
const lib = new Function(`${readFileSync("src/lib/mythos-code-shared/toolparse.js", "utf8")}; return { parseToolBlocks, stopsBatch, foldResults };`)() as {
  parseToolBlocks(t: string): { calls: Call[]; text: string; said: string }; stopsBatch(t: { name: string }, r: string): boolean; foldResults(h: Msg[]): void;
};
const call = (o: object) => `<tool>${JSON.stringify(o)}</tool>`;

describe("mehrere Werkzeuge in einer Antwort", () => {
  it("führt alle in Reihenfolge aus und verwirft vorschnelle Erfolge dahinter", () => {
    const r = lib.parseToolBlocks("Ich lege beide Dateien an.\n" + call({ name: "write", path: "a.js", content: "// </tool> im Text\nx" }) + "\n" + call({ name: "write", path: "b.js", content: "y" }) + "\nUnd starten.\n" + call({ name: "run", cmd: "node a.js" }) + "\nAlles getestet ✓ 100 %");
    expect(r.calls.map((c) => c.tool?.name)).toEqual(["write", "write", "run"]);
    expect(r.calls[0].tool?.content).toContain("</tool> im Text");
    expect(r.text).toBe("Ich lege beide Dateien an.\n\nUnd starten.");
    expect(r.said).not.toContain("100 %");
  });
  it("lässt normale Antworten in Ruhe und meldet abgeschnittene Aufrufe", () => {
    expect(lib.parseToolBlocks("Fertig, läuft.")).toEqual({ calls: [], text: "Fertig, läuft.", said: "Fertig, läuft." });
    const r = lib.parseToolBlocks(call({ name: "ls", path: "." }) + '<tool>{"name":"write","path":"c.js","content":"halb');
    expect(r.calls).toHaveLength(2); expect(r.calls[1].tool).toBeNull(); expect(r.calls[1].error).toMatch(/abgeschnitten/);
  });
  it("hält bei Fehlern an und fasst Ergebnisse zusammen", () => {
    expect(lib.stopsBatch({ name: "edit" }, "FEHLER: nicht gefunden")).toBe(true);
    expect(lib.stopsBatch({ name: "write" }, "OK angelegt")).toBe(false);
    const h: Msg[] = [{ role: "assistant", content: "x" }, { role: "user", content: "Werkzeug-Ergebnis:\n1" }, { role: "user", content: "Werkzeug-Ergebnis:\n2", batch: true }, { role: "user", content: "Werkzeug-Ergebnis:\n3", batch: true }];
    lib.foldResults(h); expect(h).toHaveLength(2); expect(h[1].content).toContain("1\n\nWerkzeug-Ergebnis:\n2\n\nWerkzeug-Ergebnis:\n3");
  });
});

describe("Sprache bei eingefügtem Text", () => {
  const eng = "The server is not responding to requests and we should build this with care for you.\n".repeat(40);
  const u = (...t: string[]) => t.map((content) => ({ role: "user", content }));
  it("folgt den eigenen Worten und Wünschen, nicht dem Eingefügten", () => {
    for (const m of [u("Fass das zusammen:\n\n" + eng), u(eng, "bitte auf Deutsch"), u(eng, "bitte auf Deutsch", eng), u("kurz erklären\n" + kit.PASTE_MARK + "\n" + eng), u(eng), u("behebe das: TypeError: cannot read the property of undefined")]) expect(kit.chatLang(m, "de"), m[0].content.slice(0, 30)).toBe("Deutsch");
    expect(kit.chatLang(u("moin", "antworte auf Englisch"), "de")).toBe("English");
    // Langer deutscher Auftrag mit Dateinamen, Gerät auf Englisch: bleibt Deutsch.
    const lang = "Baue mir in diesem Ordner einen Taschenrechner, der ganze Ausdrücke versteht.\n\n1. rechner.js exportiert rechne(text) und gibt eine Zahl zurück. " + "Sie kann Klammern und Variablen. ".repeat(20) + "\n\n4. test.js: eigene Tests, die mit \"node test.js\" laufen.";
    expect(kit.chatLang(u(lang), "en")).toBe("Deutsch");
    expect(kit.chatLang([...u(lang), { role: "assistant", content: "I will" }, { role: "user", content: "Werkzeug-Ergebnis:\nthe error is not a function" }], "en")).toBe("Deutsch");
    expect(kit.chatLang(u("Build me a calculator that understands expressions. " + "It should handle brackets and variables. ".repeat(20)), "de")).toBe("English");
    expect(kit.chatLang(u("Can you build me a website?"), "de")).toBe("English");
    expect(kit.chatLang(u("Schreib mir eine Mail auf Englisch"), "de")).toBe("Deutsch");
  });
});
