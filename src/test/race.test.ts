import { describe, expect, it } from "vitest";
import { rankedRace, strongWindow } from "../../supabase/functions/_shared/race.ts";

const after = (ms: number, body: string | null, status = 200) => (signal: AbortSignal) => new Promise<Response | null>((res) => {
  const t = setTimeout(() => res(body === null ? null : new Response(body, { status })), ms);
  signal.addEventListener("abort", () => { clearTimeout(t); res(null); });
});
const text = async (p: Promise<Response | null>) => (await p)?.text();

describe("Rennen mit Vorrang", () => {
  it("ohne Fenster gewinnt der Schnellste", async () => {
    expect(await text(rankedRace([{ rank: 0, run: after(60, "stark") }, { rank: 2, run: after(5, "schnell") }], 0))).toBe("schnell");
  });
  it("im Fenster gewinnt das stärkere Modell, auch wenn es später kommt", async () => {
    expect(await text(rankedRace([{ rank: 0, run: after(40, "stark") }, { rank: 2, run: after(5, "schnell") }], 300))).toBe("stark");
  });
  it("kommt das starke nicht rechtzeitig, schreibt das beste bereite", async () => {
    const t0 = Date.now();
    expect(await text(rankedRace([{ rank: 0, run: after(2000, "stark") }, { rank: 2, run: after(5, "groq") }, { rank: 1, run: after(20, "auto") }], 80))).toBe("auto");
    expect(Date.now() - t0).toBeLessThan(400);
  });
  it("fallen alle besseren aus, geht es sofort weiter", async () => {
    const t0 = Date.now();
    expect(await text(rankedRace([{ rank: 0, run: after(20, null) }, { rank: 2, run: after(5, "schnell") }], 5000))).toBe("schnell");
    expect(Date.now() - t0).toBeLessThan(400);
  });
  it("Fehler gehen nicht verloren, Abstürze blockieren nicht", async () => {
    expect((await rankedRace([{ rank: 0, run: async () => { throw new Error("x"); } }, { rank: 1, run: after(5, "kaputt", 400) }], 50))?.status).toBe(400);
    expect(await rankedRace([], 50)).toBeNull();
  });
  it("bricht die Verlierer ab", async () => {
    let aborted = false;
    await rankedRace([{ rank: 0, run: after(5, "a") }, { rank: 1, run: (s) => new Promise((r) => s.addEventListener("abort", () => { aborted = true; r(null); })) }], 100);
    expect(aborted).toBe(true);
  });
  it("das Fenster schrumpft, wenn die starken nicht liefern, und erholt sich", () => {
    const w = strongWindow(6000);
    expect(w.ms()).toBe(6000);
    w.report(2); expect(w.ms()).toBe(3000);
    w.report(1); expect(w.ms()).toBe(1500);
    w.report(0); expect(w.ms()).toBe(6000);
    w.report(2); expect(w.ms(Date.now() + 200_000)).toBe(6000);
  });
});
