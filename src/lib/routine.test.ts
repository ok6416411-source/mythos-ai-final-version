import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";

const now = new Date(2026, 11, 30, 13, 0).getTime(); // Mittwoch
const plan = (t: string, answer = "") => { const r = kit.routineFrom(answer, t, now), d = new Date(r.at); return { ...r, day: d.getDay(), h: d.getHours(), m: d.getMinutes(), date: d.getDate() }; };

describe("Routinen", () => {
  it("erkennt Wünsche", () => {
    for (const t of ["Mach eine Routine für neue Minecraft-Plugins", "Schick mir jeden Morgen um 7 die wichtigsten Nachrichten", "Erstell mir bitte eine Routine, die mir freitags Filmtipps gibt",
      "Kannst du mir jeden Tag um 18 Uhr ein Rezept schicken", "Send me the news every morning", "Jeden Sonntag um 20:15 fass mir die Bundesliga zusammen", "/routine Witz des Tages"]) expect(kit.routineWish(t), t).toBeTruthy();
  });
  it("lässt anderes in Ruhe", () => {
    for (const t of ["Mach mir eine Morgenroutine", "Erstell mir eine Routine fürs Gym", "Bau mir eine App, die mich täglich ans Trinken erinnert", "Ich gehe jeden Tag laufen, ist das gesund?", "Was ist eine Routine in Java?",
      "Wie lerne ich jeden Tag 20 Vokabeln?", "Korrigiere: Ich mache jeden Morgen eine Routine", "Hallo"]) expect(kit.routineWish(t), t).toBeNull();
  });
  it("trifft Zeit und Rhythmus", () => {
    expect(plan("Schick mir jeden Morgen um 7 die Nachrichten")).toMatchObject({ recurrence: "daily", h: 7, date: 31 });
    expect(plan("jeden Abend um 8 ein Witz")).toMatchObject({ h: 20, date: 30 });
    expect(plan("Mach eine Routine für Plugins, immer freitags um 18:30")).toMatchObject({ recurrence: "weekly", day: 5, h: 18, m: 30 });
    expect(plan("werktags um 6 Uhr das Wetter")).toMatchObject({ recurrence: "weekdays", h: 6 });
    expect(plan("every day at 6 pm a joke")).toMatchObject({ recurrence: "daily", h: 18 });
    expect(plan("Schick mir jeden Tag 10 Vokabeln")).toMatchObject({ h: 8 });
  });
  it("Text schlägt Modell, Modell ergänzt Fehlendes, Unsinn schadet nicht", () => {
    const j = JSON.stringify({ titel: "Filmtipps", auftrag: "Suche drei neue Filme und beschreibe sie kurz.", rhythmus: "weekly", wochentag: 5, uhrzeit: "17:00" });
    expect(plan("Mach eine Routine für Filmtipps", j)).toMatchObject({ title: "Filmtipps", recurrence: "weekly", day: 5, h: 17 });
    expect(plan("Mach eine Routine: jeden Tag um 9 Filmtipps", j)).toMatchObject({ recurrence: "daily", h: 9 });
    expect(plan("Mach eine Routine für Filmtipps", "kein JSON")).toMatchObject({ title: "Filmtipps", recurrence: "daily", h: 8 });
    expect(kit.routineSaid(plan("Mach eine Routine für Filmtipps, immer montags um 9"))).toContain("jeden Montag um 9:00 Uhr");
  });
});
it("Computer nur auf Wunsch", () => {
  expect(kit.pcWish("Rechne das bitte auf deinem Computer aus: 2^200")).toBeTruthy();
  expect(kit.pcWish("/cloudpc sortiere die Liste")).toEqual({ task: "sortiere die Liste" });
  for (const t of ["Mein Computer ist langsam", "Welcher PC ist gut?", "Kannst du mit deinem Computer rechnen?"]) expect(kit.pcWish(t), t).toBeNull();
});
it("Rückblick nur vom 6. Dezember bis 5. Januar", () => {
  const at = (y: number, m: number, d: number) => kit.wrappedSeason(new Date(y, m - 1, d, 12).getTime());
  expect([at(2026, 12, 30), at(2027, 1, 5), at(2027, 12, 6)]).toEqual([true, true, true]);
  expect([at(2027, 1, 6), at(2027, 7, 1), at(2027, 12, 5)]).toEqual([false, false, false]);
});
