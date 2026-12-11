import { describe, it, expect } from "vitest";
import "@/lib/mythos-code-shared/smartui.js";

const ui = (window as any).MythosSmartUI;

describe("Kaputte Oberflächen retten", () => {
  it("schließt abgeschnittenes JSON bis zum letzten vollständigen Eintrag", () => {
    const cut = '{"type":"steps","items":[{"title":"Einleitung","text":"Liebe Mama,\nich brauche"},{"title":"Grund 2","text":"Ich hab';
    const fixed = ui.repair(cut);
    expect(fixed.type).toBe("steps");
    expect(fixed.items[0].text).toContain("Liebe Mama");
  });

  it("ignoriert Text nach dem Block", () => {
    expect(ui.repair('{"type":"cards","items":[{"title":"A"}]} und noch Text').items).toHaveLength(1);
  });

  it("zeigt fertige, aber abgeschnittene Blöcke statt einer Fehlermeldung", () => {
    const el: HTMLElement = ui.render('{"type":"stats","items":[{"label":"Kosten","value":"10 €"},{"label":"Nut', { streaming: false });
    expect(el.textContent).toContain("Kosten");
    expect(el.textContent).not.toContain("konnte nicht angezeigt");
  });

  it("rendert während des Schreibens noch nichts Halbes", () => {
    const el: HTMLElement = ui.render('{"type":"stats","items":[{"label":"Kosten"', { streaming: true });
    expect(el.textContent).toContain("wird gebaut");
  });

  it("gibt bei reinem Text auf", () => {
    expect(ui.repair("kein json")).toBeNull();
  });
});
