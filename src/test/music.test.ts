import { describe, expect, it } from "vitest";
import "@/lib/mythos-code-shared/musikkit.js";
import { kit } from "@/lib/mythosKit";

type Spec = { genre: string; bpm: number; seconds: number; seed: number; title: string; label: string; keyName: string; mode: string };
type Song = { L: Float32Array; R: Float32Array; total: number; ready: number; done: boolean; run(n: number): void };
const M = (globalThis as unknown as { MythosMusik: { spec(w: string, o?: object): Spec; again(s: Spec, seed?: number): Spec; create(s: Spec): Song; wav(s: Song): Uint8Array; genres: { id: string }[]; source(): string } }).MythosMusik;

describe("Musik", () => {
  it("versteht Wünsche in normaler Sprache", () => {
    for (const t of ["Mach mir einen Phonk Beat", "erstelle mir ein trauriges Lied", "make me a techno song", "Ich brauche ruhige Musik zum Lernen", "Mach mir einen Beat für mein Video", "/music chillig"]) expect(kit.musicWish(t)?.prompt, t).toBeTruthy();
    for (const t of ["Schreib mir einen Songtext über Liebe", "Welcher Song ist das?", "Bau mir ein Musik Quiz", "Bau mir eine Musik App", "Mach Musik an", "Wie macht man einen Beat?", "schneller"]) expect(kit.musicWish(t), t).toBeNull();
    expect(kit.musicWish("schneller", true)?.again).toBe(true);
    expect(kit.musicWish("/music")?.help).toBe(true);
  });
  it("liest Stil, Tempo und Länge", () => {
    expect(M.spec("dunkler Techno, 90 Sekunden")).toMatchObject({ genre: "techno", seconds: 90 });
    expect(M.spec("Lo-Fi mit 78 bpm in F-Moll")).toMatchObject({ genre: "lofi", bpm: 78, keyName: "F-Moll" });
  });
  it("ändert den letzten Song, statt einen neuen zu würfeln", () => {
    const a = M.spec("Lo-Fi mit 80 bpm", { salt: "x" }), more = (t: string) => M.spec(t, { from: a, salt: "y" });
    expect(more("schneller")).toMatchObject({ genre: "lofi", bpm: 92, seed: a.seed, title: a.title, keyName: a.keyName });
    expect(more("als Techno")).toMatchObject({ genre: "techno", seed: a.seed });
    expect(more("mach ihn dunkler")).toMatchObject({ genre: "lofi", mode: "min" });
    expect(more("länger").seconds).toBe(180);
    expect(more("noch einen").seed).not.toBe(a.seed);
  });
  it("komponiert in jedem Stil hörbar und ohne Übersteuern", () => {
    for (const { id } of M.genres.filter((_, i) => i % 4 === 0)) {
      const s = M.create({ ...M.spec("", { genre: id, seconds: 15 } as object) });
      while (!s.done) s.run(44100);
      let peak = 0, sum = 0; for (let i = 0; i < s.total; i++) { const v = Math.abs(s.L[i]); if (v > peak) peak = v; sum += v * v; }
      expect(peak, id).toBeLessThan(0.95); expect(Math.sqrt(sum / s.total), id).toBeGreaterThan(0.01);
    }
  }, 60_000);
  it("macht mit „Neue Version“ einen anderen Song im selben Stil und denselben aus demselben Plan", () => {
    const a = M.spec("Phonk"), b = M.again(a);
    expect(b.genre).toBe(a.genre); expect(b.seed).not.toBe(a.seed);
    const x = M.create(a), y = M.create(JSON.parse(JSON.stringify(a))); x.run(88200); y.run(88200);
    expect(Array.from(x.L.slice(40000, 40050))).toEqual(Array.from(y.L.slice(40000, 40050)));
  });
});
