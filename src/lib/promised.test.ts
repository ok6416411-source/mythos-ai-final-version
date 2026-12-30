import { describe, expect, it } from "vitest";
import { kit } from "./mythosKit";

const EDIT = "Make an edit about Mythos Amber 4, yourself, the small brother from Atlas 5.8\nLETS go, choose your own Audio";

describe("nur angekündigt statt geliefert", () => {
  it("erkennt den Edit-Wunsch auch mit einer zweiten Zeile", () => {
    expect(kit.editFilm(EDIT)).toBe(true);
    expect(kit.enginePrompt(EDIT, "", false)).toContain("mythos-film.js");
    expect(kit.editFilm("Hey\nMach einen Edit zu Mythos\nmit viel Bass")).toBe(true);
  });
  it("lässt eingefügten Text in Ruhe", () => {
    for (const t of ["Make an edit\nHello how are you, I am a student", "edit this text:\nMake an edit about cats", "Kannst du das editieren\nIch habe einen Edit über Autos gesehen"]) expect(kit.editFilm(t), t).toBe(false);
  });
  it("fasst nach, wenn nur versprochen wurde", () => {
    expect(kit.promised(EDIT, "I'll create a fun interactive \"character profile\" page for Mythos Amber 4. Let me build this as a polished single-file experience.")).toContain("geliefert ist noch nichts");
    expect(kit.promised("Mach mir ein Snake-Spiel", "Ich baue dir ein Snake-Spiel mit Neonlook.")).not.toBe("");
    expect(kit.promised("Mach einen Edit über Atlas", "Los geht’s! Ich schneide dir einen Edit im Takt.")).not.toBe("");
  });
  it("schweigt bei Ergebnissen, Rückfragen, Absagen und normalen Antworten", () => {
    for (const [q, a] of [
      ["Bau mir einen Timer als Website", "Ich baue dir einen Timer.\n```html\n<!doctype html>\n```"],
      ["Bau mir eine Website für Oma", "Ich erstelle dir gern eine. Wie heißt deine Oma?"],
      ["Mach mir ein Snake-Spiel", "Ich baue es, sobald du mir das Bild schickst."],
      ["Schreib ein Gedicht", "Der Wind geht leise,\nich mache eine Reise."],
      ["Was ist Photosynthese?", "Ich mache es kurz: Pflanzen machen Zucker aus Licht."],
    ]) expect(kit.promised(q, a), a).toBe("");
  });
});
