import { describe, expect, it, vi } from "vitest";
import { LiveCall } from "@/lib/liveCall";
/** Echte Klasse, nur Mikrofon und Erkennung sind nachgestellt. */
const setup = () => {
  vi.useFakeTimers();
  let rec: any; (window as any).webkitSpeechRecognition = class { constructor() { rec = this; } start() {} abort() {} };
  const c: any = new LiveCall({ onState: () => {} } as any); const heard: string[] = [];
  c.s = { ...c.s, phase: "listening", engine: "browser" }; c.heard = (t: string) => heard.push(t); c.startRecognition();
  const ms = (2048 / 16000) * 1000;
  const sound = (total: number, level: number) => { for (let t = 0; t < total; t += ms) { c.onFrame(new Float32Array(2048).fill(level), 1, ms); vi.advanceTimersByTime(ms); } };
  const word = (t: string, isFinal = false) => rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal })] });
  return { heard, sound, word };
};
describe("Website: Pause am Ende des Satzes", () => {
  it("unterbricht nicht, solange noch jemand redet, auch wenn die Erkennung hinterherhinkt oder „fertig“ meldet", () => {
    const { heard, sound, word } = setup();
    sound(300, 0.002); word("Erzähl mir etwas über", true); sound(1500, 0.2); expect(heard).toEqual([]);
    word("Hunde und Katzen"); sound(384, 0.002); expect(heard).toEqual([]);
    sound(400, 0.002); expect(heard).toEqual(["Erzähl mir etwas über Hunde und Katzen"]);
  });
  it("wartet nach „und“ länger und hängt bei Dauerlärm nicht fest", () => {
    let t = setup(); t.word("Ich will ein Spiel und"); t.sound(900, 0.002); expect(t.heard).toEqual([]); t.sound(500, 0.002); expect(t.heard).toHaveLength(1);
    t = setup(); t.word("Wie spät ist es"); t.sound(2000, 0.3); expect(t.heard).toEqual([]); t.sound(800, 0.3); expect(t.heard).toHaveLength(1);
  });
});
