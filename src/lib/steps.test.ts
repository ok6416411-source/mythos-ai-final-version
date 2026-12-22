import { describe, expect, it } from "vitest";
import { connectorStep, describeStep, stepIconSvg } from "@/lib/steps";

describe("Arbeitsschritte", () => {
  it.each([
    ["⚙ run npm run build", "terminal", "Befehl ausgeführt", "npm run build"],
    ["run npm test", "terminal", "Befehl ausgeführt", "npm test"],
    ["✎ write src/a.js", "pencil", "Geschrieben", "src/a.js"],
    ["read src/a.js", "file", "Gelesen", "src/a.js"],
    ["liest 3 Dateien: a, b, c", "file", "3 Dateien gelesen", "a, b, c"],
    ["websearch vite 8", "globe", "Im Internet gesucht", "vite 8"],
    ["Fish Audio / search_voices", "plug", "In Fish Audio gesucht", "search voices"],
  ])("%s", (text, icon, title, detail) => expect(describeStep(text)).toMatchObject({ icon, title, detail }));

  it("lässt freie Texte vom Server stehen und wählt nur das Symbol", () => {
    expect(describeStep("Wetterdaten für Hamburg abrufen")).toMatchObject({ icon: "sun", title: "Wetterdaten für Hamburg abrufen", detail: "" });
    expect(describeStep("Etwas ganz anderes").title).toBe("Etwas ganz anderes");
    expect(connectorStep("Demo", "constructor").title).toBe("In Demo genutzt");
    expect(stepIconSvg("gibtsnicht")).toContain("<svg");
  });
});
