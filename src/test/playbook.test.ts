import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MYTHOS_PLAYBOOK, PLAYBOOK_SHORT } from "../../supabase/functions/_shared/playbook";
import { MYTHOS_WORK_RULES, workRules } from "../../supabase/functions/_shared/craftKnowledge";
import { digestOlder, longMemoryBlock, messageText } from "../../supabase/functions/_shared/longMemory";

const src = (p: string) => readFileSync(p, "utf8");

describe("Arbeitsweise in allen Clients", () => {
  it("Website und iPhone: volle bzw. kurze Fassung vor den Chat-Regeln", () => {
    expect(workRules()).toContain(MYTHOS_PLAYBOOK);
    expect(workRules()).toContain(MYTHOS_WORK_RULES);
    expect(workRules({}, true)).toContain(PLAYBOOK_SHORT);
    expect(workRules({}, true)).not.toContain(MYTHOS_PLAYBOOK);
    expect(PLAYBOOK_SHORT.length).toBeLessThan(1200);
  });
  it("Mythos Code und CLI: Platzhalter steht in tools.js und wird in beiden Paketierern gefüllt", () => {
    const mark = '/*@@PLAYBOOK@@*/ ""';
    expect(src("src/lib/mythos-code-shared/tools.js").split(mark).length).toBe(2);
    for (const f of ["src/lib/mythosCli.ts", "scripts/build-desktop.mjs"]) expect(src(f)).toContain("/*@@PLAYBOOK@@*/");
  });
});

describe("Langes Gedächtnis", () => {
  const older = [
    { role: "user", content: "Bau mir einen Plan für meinen Garten in Leipzig" },
    { role: "assistant", content: "Klar.\n```js\n" + "x".repeat(5000) + "\n```" },
    ...Array.from({ length: 80 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `Nachricht ${i} über Wetter und anderes Zeug ` + "bla ".repeat(60) })),
    { role: "user", content: "Die Tomaten dürfen nicht neben die Kartoffeln" },
  ];
  it("hält das Budget ein und behält Auftrag und passende Stellen", () => {
    const d = digestOlder(older, "Wohin mit den Tomaten?", 1200);
    expect(d.length).toBeLessThanOrEqual(1200);
    expect(d).toContain("Garten in Leipzig");
    expect(d).toContain("Kartoffeln");
    expect(d.indexOf("Garten")).toBeLessThan(d.indexOf("Kartoffeln"));
  });
  it("lässt Code, Werkzeug-Blöcke und Bilddaten weg", () => {
    expect(messageText({ role: "assistant", content: "Da:\n```datei:a.html\n<b>\n```\nok<tool_call>{}</tool_call>" })).toBe("Da: [Code: datei:a.html] ok");
    expect(messageText({ role: "user", content: [{ type: "text", text: "Schau" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }] })).toBe("Schau [Bild]");
  });
  it("ist leer ohne ältere Nachrichten", () => {
    expect(longMemoryBlock([], "x", 1000)).toBe("");
  });
});
