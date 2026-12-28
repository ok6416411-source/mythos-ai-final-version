import { describe, expect, it } from "vitest";
import { MODEL_FAMILIES, familyLabel } from "../../supabase/functions/_shared/modelCatalog";
import "../lib/mythos-code-shared/agentkit.js";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const K = (globalThis as any).MythosKit;
const note = (t: string) => K.playNote([{ role: "user", content: t }]);

describe("Gedankenspiele und Modellnummern", () => {
  it("spielt bei „Was wäre wenn“ und Rollen mit", () => {
    for (const t of ["wenn du ein Mensch wärst, was würdest du machen?", "Wenn du ein Mensch wärst", "Stell dir vor, du wärst einen Tag lang unsichtbar", "Was würdest du essen, wenn du könntest?", "Tu so, als wärst du mein Lehrer", "Spiel mal einen Piraten", "Spiel mal einen Piraten und verkauf mir ein Boot", "Spiel bitte eine strenge Lehrerin", "If you were human, what would you do?", "Wie würdest du heißen, wenn du ein Mensch wärst?"]) expect(note(t), t).toContain("Spiel mit");
  });
  it("lässt ernste Fragen und Aufträge in Ruhe", () => {
    for (const t of ["Bist du ein Mensch?", "Was wäre, wenn die Erde stillstände?", "Bau mir ein Spiel mit Piraten", "Spiel mir ein Lied vor", "Spiel ein Lied von Piraten", "Was würdest du an der Funktion ändern, wenn du könntest?", "Wenn ich 18 bin, darf ich dann wählen?", "Wie wird das Wetter?"]) expect(note(t), t).toBe("");
  });
  it("„Spiel mal einen Piraten“ baut kein Spiel", () => {
    expect(K.gameWish("Spiel mal einen Piraten und verkauf mir ein Boot")).toBe(false);
    expect(K.gameWish("Bau mir ein Piraten Spiel")).toBe(true);
    expect(K.gameWish("Snake Spiel mit Neon")).toBe(true);
  });
  it("zeigt immer die aktuelle Modellnummer", () => {
    for (const f of MODEL_FAMILIES) { const l = familyLabel(f), n = l.replace(/^Mythos /, "").split(" "); expect(K.VERSIONS[n[0].toLowerCase()], l).toBe(n[1]); }
    expect(K.cleanReply("Als Mythos Spark 1 bin ich da. Mythos Atlas 1.6!")).toBe("Als Mythos Spark 4 bin ich da. Mythos Atlas 5.8!");
    expect(K.cleanReply("`Mythos Spark 1` bleibt")).toBe("`Mythos Spark 1` bleibt");
  });
});
