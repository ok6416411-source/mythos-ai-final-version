import { describe as group, expect, it } from "vitest";
import raw from "@/lib/mythos-code-app/pc.js?raw";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mod: any = { exports: {} };
new Function("module", "exports", "require", "process", raw)(mod, mod.exports, () => ({}), { platform: "linux", env: {} });
const { describe, keyList, RISKY, HELPER, createPc, PC_PROMPT } = mod.exports;

group("PC-Steuerung", () => {
  it("versteht deutsche und englische Tasten", () => {
    expect(keyList("Strg+Umschalt+S")).toEqual(["ctrl", "shift", "s"]);
    expect(keyList("Ctrl++")).toEqual(["ctrl", "plus"]);
    expect(keyList("Entf")).toEqual(["del"]);
  });
  it("beschreibt Fenster kurz und verrät keine Passwörter", () => {
    const t = describe({ title: "Anmelden", app: "chrome", items: [{ id: 1, type: "Edit", name: "Passwort", value: "***", pw: true }, { id: 2, type: "Button", name: "Weiter", on: false }] });
    expect(t).toContain("1 Feld „Passwort“ (Passwort, füllt der Nutzer aus)");
    expect(t).toContain("2 Knopf „Weiter“ [gesperrt]");
    expect(t).not.toContain("***");
  });
  it("fragt bei Kaufen, Bezahlen und Löschen nach, bei normalen Knöpfen nicht", () => {
    for (const n of ["Jetzt kaufen", "Zahlungspflichtig bestellen", "Buy now", "Konto löschen", "Deinstallieren"]) expect(RISKY.test(n), n).toBe(true);
    for (const n of ["Speichern", "Informationen", "Display", "Formatvorlage", "Weiter"]) expect(RISKY.test(n), n).toBe(false);
  });
  it("sagt ehrlich, dass es nur unter Windows geht", async () => {
    expect((await createPc().tool({ do: "see" })).result).toContain("nur unter Windows");
  });
  it("hält den Windows-Teil in reinem ASCII und den Hinweis kurz", () => {
    // eslint-disable-next-line no-control-regex
    expect(/[^\x00-\x7F]/.test(HELPER)).toBe(false);
    expect(PC_PROMPT.length).toBeLessThan(900);
  });
});
