import { describe, expect, it } from "vitest";
import { repairView } from "./repairView";
import { splitFiles } from "./chatFileParts";
const file = "Fertig.\n```html\n<!doctype html><title>Sternenjäger</title></html>\n```", a = (content: string) => ({ role: "assistant", content }), u = { role: "user", content: "Bau ein Spiel" }, fix = { role: "user", content: "Prüfung", metadata: { selfCheck: true } };
const seen = (rows: Parameters<typeof repairView>[0], sending: boolean) => { const r = repairView(rows, sending); return { rows: rows.map((_, i) => i).filter((i) => !r.hide.has(i)), live: r.live }; };
describe("Nur eine geprüfte Fassung zeigen", () => {
  it("blendet Zwischenversionen und Prüfberichte aus", () => { expect(seen([u, a(file), fix, a(file), fix, a(file)], false)).toEqual({ rows: [0, 5], live: -1 }); });
  it("lässt die Karte stehen, während im Hintergrund die nächste Fassung entsteht", () => { expect(seen([u, a(file), fix, a("Halbe Datei ```html")], true)).toEqual({ rows: [0, 1], live: 1 }); });
  it("behält das Ergebnis, wenn die Nachbesserung nur Text war oder ausfiel", () => { expect(seen([u, a(file), fix, a("Alles gut.")], false).rows).toEqual([0, 1, 3]); expect(seen([u, a(file), fix], false).rows).toEqual([0, 1]); });
  it("macht aus einer ganzen HTML-Seite eine Datei, aus einem Schnipsel nicht", () => {
    expect(splitFiles(file, true)).toMatchObject({ text: "Fertig.", files: [{ name: "sternenjaeger.html" }] });
    expect(splitFiles("```html\n<b>fett</b>\n```", true).files).toEqual([]);
    expect(splitFiles("Los geht es.\n```html").writing).toEqual({ name: "index.html", lines: 0 });
  });
});
