import { describe, expect, it } from "vitest";
import { connectorStep, describeStep, stepIconSvg, summarizeSteps } from "@/lib/steps";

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

  it("fasst Schritte zu einer Zeile zusammen", () => {
    expect(summarizeSteps(["edit a.js", "write b.js", "edit a.js", "run npm test", "run npm test", "2 run ls"]).title).toBe("2 Dateien bearbeitet, 3 Befehle ausgeführt");
    expect(summarizeSteps(["Fish Audio / search_voices", "Fish Audio / search_voices"])).toEqual({ title: "In Fish Audio gesucht 2×", detail: "" });
    expect(summarizeSteps(["liest 3 Dateien: a, b, c", "websearch vite"]).title).toBe("3 Dateien gelesen, im Internet gesucht");
    expect(summarizeSteps(["read a.js"])).toEqual({ title: "Gelesen", detail: "a.js" });
  });

  it("lässt freie Texte vom Server stehen und wählt nur das Symbol", () => {
    expect(describeStep("Wetterdaten für Hamburg abrufen")).toMatchObject({ icon: "sun", title: "Wetterdaten für Hamburg abrufen", detail: "" });
    expect(describeStep("Etwas ganz anderes").title).toBe("Etwas ganz anderes");
    expect(connectorStep("Demo", "constructor").title).toBe("In Demo genutzt");
    expect(stepIconSvg("gibtsnicht")).toContain("<svg");
  });
});
