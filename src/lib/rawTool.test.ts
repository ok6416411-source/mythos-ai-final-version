import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { kit } from "@/lib/mythosKit";

type Tool = Record<string, unknown> & { name: string };
const lib = new Function(`${readFileSync("src/lib/mythos-code-shared/toolparse.js", "utf8")}; return { parseToolBlocks, parseToolBlock, openCall };`)() as {
  parseToolBlocks(t: string): { calls: { tool: Tool | null; error: string }[]; text: string; said: string }; parseToolBlock(t: string): { tool: Tool | null; error: string };
  openCall(t: string): { name: string; path: string; size: number } | null;
};
const CODE = "console.log('\\n' + \"zwei\" + `\\d${1}`);\nif (a) { b(\"}\"); }\n";

describe("Dateien roh schreiben", () => {
  it("übernimmt Code Zeichen für Zeichen", () => {
    const r = lib.parseToolBlocks(`Ich lege die Datei an.\n<tool name="write" path="a.js">\n${CODE}</tool>\n<tool>{"name":"run","cmd":"node a.js"}</tool>\nLäuft!`);
    expect(r.calls.map((c) => c.tool)).toEqual([{ name: "write", path: "a.js", content: CODE }, { name: "run", cmd: "node a.js" }]); expect(r.text).toBe("Ich lege die Datei an."); expect(r.said).not.toContain("Läuft!");
  });
  it("schreibt JSON-Dateien, HTML und Dateien mit Codezaun richtig", () => {
    expect(lib.parseToolBlock('<tool name="write" path="package.json">\n{\n  "name": "x"\n}\n</tool>').tool?.content).toBe('{\n  "name": "x"\n}\n');
    expect(lib.parseToolBlock('<tool name="write" path="i.html">\n<b>x</b></tool>').tool?.content).toBe("<b>x</b>");
    expect(lib.parseToolBlock('<tool name="write" path="a.py">\n```python\nprint(1)\n```\n</tool>').tool?.content).toBe("print(1)\n");
  });
  it("ändert mehrere Stellen auf einmal", () => {
    const b = (a: string, c: string) => `<<<<<<< ALT\n${a}\n=======\n${c}\n>>>>>>> NEU\n`;
    expect(lib.parseToolBlock(`<tool name="edit" path="a.js">\n${b("x = '\\n'", 'x = "\\n"')}${b("weg", "")}</tool>`).tool).toEqual({ name: "edit", path: "a.js", edits: [{ old: "x = '\\n'", new: 'x = "\\n"' }, { old: "weg", new: "" }] });
    expect(lib.parseToolBlock(`<tool name="edit" path="a.js" all="true">\n${b("a", "b")}</tool>`).tool).toEqual({ name: "edit", path: "a.js", old: "a", new: "b", all: true });
    expect(lib.parseToolBlock('<tool name="edit" path="a.js">\nnur Text\n</tool>').error).toContain("ALT");
  });
  it("rettet Code, der roh in der JSON-Hülle steht", () => {
    expect(lib.parseToolBlock(`<tool>{"name":"write","path":"a.js","content":"${CODE}"}</tool>`).tool?.content).toBe(CODE);
    const e = lib.parseToolBlock("<tool>{\"name\":\"edit\",\"path\":\"t.js\",\"old\":\"console.log('\\n' + n);\nif (f) {\n}\",\"new\":\"\nconsole.log('\\n' + n);\nif (f) {\n}\"\n}</tool>").tool!;
    expect(e.old).toBe("console.log('\\n' + n);\nif (f) {\n}"); expect(e.new).toBe("\nconsole.log('\\n' + n);\nif (f) {\n}");
    expect(lib.parseToolBlock(JSON.stringify({ name: "write", path: "a.js", content: CODE }).replace(/^/, "<tool>") + "</tool>").tool?.content).toBe(CODE);
  });
  it("versteht einen JSON-Kopf mit rohem Inhalt dahinter, aber schreibt nie eine leere Datei", () => {
    expect(lib.parseToolBlocks(`<tool>{"name":"write","path":"a.js"\n}${CODE}</tool>`).calls[0].tool).toEqual({ name: "write", path: "a.js", content: CODE });
    expect(lib.parseToolBlocks(`<tool>{"name":"write","path":"a.js"}\n${CODE.slice(0, 20)}`).calls[0].error).toContain("abgeschnitten");
    expect(lib.parseToolBlock('<tool>{"name":"write","path":"a.js"}</tool>').error).toContain("fehlt der Inhalt");
    expect(lib.parseToolBlock('<tool>{"name":"edit","path":"a.js"}\n<<<<<<< ALT\na\n=======\nb\n>>>>>>> NEU\n</tool>').tool).toEqual({ name: "edit", path: "a.js", old: "a", new: "b" });
  });
  it("führt Abgeschnittenes nicht aus und setzt es fort", () => {
    const half = 'Text\n<tool name="write" path="a.js">\nconst a = 1;\nconst b';
    expect(lib.parseToolBlocks(half).calls[0].error).toContain("abgeschnitten"); expect(kit.cutOff(half)).toBe(true); expect(lib.openCall(half)).toMatchObject({ name: "write", path: "a.js" });
    const whole = kit.joinCut(half, " = 2;\n</tool>"); expect(lib.parseToolBlock(whole).tool?.content).toBe("const a = 1;\nconst b = 2;\n"); expect(kit.cutOff(whole)).toBe(false); expect(lib.openCall(whole)).toBeNull();
    expect(lib.parseToolBlock(kit.joinCut(half, '<tool name="write" path="a.js">\nconst a = 1;\nconst b = 3;\n</tool>')).tool?.content).toBe("const a = 1;\nconst b = 3;\n");
  });
  it("erkennt, wenn eine große Datei unnötig neu geschrieben wird", () => {
    const h = [{ role: "user", content: "Mach den Knopf blau" }, { role: "assistant", content: `<tool name="write" path="a.js">\n${"x;\n".repeat(2000)}</tool>` }, { role: "user", content: "Werkzeug-Ergebnis:\nOK" }];
    expect(kit.rewriteOf('<tool name="write" path="a.js">\nx;', h)).toBe("a.js"); expect(kit.rewriteOf('<tool name="write" path="b.js">\nx;', h)).toBe("");
  });
});
