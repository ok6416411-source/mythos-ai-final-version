import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";

describe("Kein Anbieter antwortet", () => {
  it("erkennt die Fehlerzeilen des Servers, aber keine normale Antwort", () => {
    for (const t of ["❌ Antwort fehlgeschlagen. Bitte nochmal versuchen.", "\n\n❌ Verbindung zur KI unterbrochen.", "⏳ Gerade sehr viele Anfragen – bitte gleich nochmal senden.", "⚠️ KI-Guthaben aufgebraucht und die Reserve hat nicht geantwortet.", kit.NO_ANSWER_TEXT]) expect(kit.noAnswer(t), t).toBe(true);
    for (const t of ["", "Lima.", "Die Meldung „❌ Antwort fehlgeschlagen“ kommt vom Server.", "❌ Falsch: Der Test schlägt fehl."]) expect(kit.noAnswer(t), t).toBe(false);
  });
  it("versucht es fast zwei Minuten lang, wechselt das Modell und gibt nur bei normalen Fragen auf", () => {
    const steps = []; for (let n = 0, s; (s = kit.noAnswerNext(n, "code15:high")); n++) steps.push(s);
    expect(steps[0].model).toBe("code15:high"); expect(steps[0].lean).toBe(false);
    expect(new Set(steps.slice(1).map((s) => s.model))).toEqual(new Set(["pebble:normal", "v1:normal"]));
    const total = steps.reduce((a, s) => a + s.wait, 0); expect(total).toBeGreaterThan(90_000); expect(total).toBeLessThan(120_000);
    expect(kit.noAnswerNext(500, "v2:high", true)?.wait).toBe(60_000); expect(kit.noAnswerNext(501, "v2:high", true)?.model).toBe("v2:high");
  });
  it("schickt Fehlerzeilen nie als Antwort ans Modell zurück", () => {
    const h = [{ role: "user", content: "Frage 1" }, { role: "assistant", content: "❌ Antwort fehlgeschlagen. Bitte nochmal versuchen." }, { role: "user", content: "Weiter" }];
    for (const out of [kit.slimHistory(h), kit.leanTurn(h), kit.lastTurn(h, {})]) expect(JSON.stringify(out)).not.toContain("❌ Antwort fehlgeschlagen");
  });
  it("macht nach einem Abriss mitten in der Antwort dort weiter", () => {
    expect(kit.dropBroken("Der erste Teil ist\n\n❌ Verbindung zur KI unterbrochen.")).toEqual({ text: "Der erste Teil ist", broken: true });
    expect(kit.dropBroken("Alles gut.")).toEqual({ text: "Alles gut.", broken: false });
  });
});
