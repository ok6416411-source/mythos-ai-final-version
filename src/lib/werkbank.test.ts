import { describe, expect, it } from "vitest";
import { bank, bankView, projectTitle } from "@/lib/werkbank";
import { kit } from "@/lib/mythosKit";

const M = (globalThis as unknown as { MythosMuster: { M: Record<string, { text: string }>; pick(w: string, three?: boolean): string[] } }).MythosMuster;
const page = '<html><head><title>Dachwind</title></head><body><script type="module" src="main.js"></script></body></html>';
const w = (path: string, text: string) => `<tool name="write" path="${path}">\n${text}\n</tool>`;

describe("Werkbank", () => {
  it("nimmt Sätze, Dateien, Änderungen und Prüfschritte aus einer Antwort", () => {
    const S = bank.begin("Bau mir ein 3D Spiel");
    const a = bank.take(S, `Erst das Gerüst.\n${w("index.html", page)}\n${w("main.js", "const a = 1;\nconst b = 2;")}\n<tool>{"name":"check","steps":[{"keys":["KeyW"],"ms":900}]}</tool>`);
    expect(a.say).toBe("Erst das Gerüst."); expect(a.changed.map((c) => c.path)).toEqual(["index.html", "main.js"]); expect(a.check).toHaveLength(1); expect(a.done).toBe(false);
    const b = bank.take(S, 'Jetzt schneller.\n<tool name="edit" path="main.js">\n<<<<<<< ALT\nconst b = 2;\n=======\nconst b = 3;\n>>>>>>> NEU\n</tool>');
    expect(b.changed[0].kind).toBe("edit"); expect(S.files["main.js"]).toContain("const b = 3;");
  });
  it("liest auch Codeblöcke mit Dateinamen und legt eingebundene Muster dazu", () => {
    const S = bank.begin("Bau mir ein 3D Spiel");
    const a = bank.take(S, "Los geht's.\n\n### 1. `index.html`\n```html\n" + page + "\n```\n\n### 2. `main.js`\n```js\nimport { himmel } from \"./himmel.js\";\nhimmel();\n```");
    expect(a.changed.map((c) => c.path)).toEqual(expect.arrayContaining(["index.html", "main.js"])); expect(S.files["himmel.js"]).toBe(M.M.himmel.text); expect(a.say).not.toMatch(/###|```/);
  });
  it("versteht falsch geschlossene Änderungen und holt vergessene Importe nach", () => {
    const S = bank.begin("x"); S.files = { "index.html": page, "main.js": "const a = 1;\nconst b = 2;", "seil.js": "export function seilAnzeige(s) { return s; }" };
    const r = bank.take(S, 'Seil.\n<tool name="edit" path="main.js">\n<<<<<<< ALT\nconst b = 2;\n=======\nconst b = seilAnzeige(1);\n=======\n</tool>');
    expect(r.problems).toEqual([]); expect(S.files["main.js"]).toBe('import { seilAnzeige } from "./seil.js";\nconst a = 1;\nconst b = seilAnzeige(1);');
  });
  it("meldet Rückschritt, zu kleine Figur und fremde Namen", () => {
    const S = bank.begin("Bau mir ein 3D Spiel"); S.files = { "index.html": page };
    bank.report(S, { errors: [], look: "", m: { dark: 0.1, edge: 0.2, hero: 0.2 } }); expect(S.good).toBeTruthy();
    S.files["index.html"] = page.replace("Dachwind", "Spider-Man 2");
    const r = bank.report(S, { errors: [], look: "", m: { dark: 0.9, edge: 0.01, hero: 0.03 } });
    expect(r).toContain("RÜCKSCHRITT"); expect(r).toContain("FIGUR ZU KLEIN"); expect(r).toContain("FREMDER NAME");
  });
  it("geht nach drei kaputten Schritten auf den letzten laufenden Stand zurück", () => {
    const S = bank.begin("x"); S.files = { "index.html": page, "main.js": "gut" }; bank.report(S, { errors: [], look: "" });
    S.files["main.js"] = "kaputt"; for (let i = 0; i < 3; i++) bank.report(S, { errors: ["x is not defined"], look: "" });
    expect(S.files["main.js"]).toBe("gut"); expect(S.report).toContain("ZURÜCKGESETZT");
  });
  it("jedes Muster ist gültiges Modul und exportiert etwas", () => {
    for (const k of Object.keys(M.M)) { const t = M.M[k].text; expect(t, k).toMatch(/\bexport (?:function|class|const)/); expect(t, k).not.toContain("`"); }
    expect(M.pick("Bau mir ein 3D Spiel mit Seil in der Stadt", true)).toEqual(expect.arrayContaining(["himmel", "stadt", "figur", "seil"]));
    expect(M.pick("Bau mir einen Haushaltsplaner als App", false)).toEqual([]);
  });
  it("zeigt beim Schreiben nur Sätze und eine Statuszeile", () => {
    expect(bankView('Die Stadt fehlt.\n<tool name="write" path="stadt.js">\na\nb').status).toBe("Schreibt stadt.js (3 Zeilen) …");
    expect(bankView("Die Stadt fehlt.").say).toBe("Die Stadt fehlt."); expect(projectTitle({ "index.html": page })).toBe("Dachwind");
  });
  it("bündelt viele Dateien in eine Seite", () => {
    const html = bank.bundle({ "index.html": page, "main.js": 'import "./a.js";', "a.js": "1" });
    expect(html).toContain("mythos/main.js"); expect(html).not.toContain("Datei fehlt");
  });
  it("erkennt, welche Nachricht zum Projekt gehört", () => {
    for (const t of ["weiter", "mach die Figur größer", "der Bildschirm ist schwarz", "füge Gegner hinzu", "make it faster"]) expect(kit.projectTalk(t), t).toBe(true);
    for (const t of ["danke", "hallo", "wer ist Bundeskanzler", "Was kostet ein iPhone"]) expect(kit.projectTalk(t), t).toBe(false);
  });
});
