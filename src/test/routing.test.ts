import { describe, expect, it } from "vitest";
import { wantsStrong } from "../../supabase/functions/_shared/strength.ts";

const msg = [{ role: "user", content: "x" }];
describe("Vorrang für starke Modelle", () => {
  it("gilt für schwere Aufgaben und gründliche Stufen", () => {
    expect(wantsStrong({ stream: true, model: "google/gemini-3.5-flash", mythos_tier: "strong", messages: msg })).toBe(true);
    expect(wantsStrong({ stream: true, model: "openai/gpt-5.6-sol", messages: msg })).toBe(true);
  });
  it("gilt nicht für kurze Fragen, Hintergrund-Anfragen und Ersatz-Varianten", () => {
    expect(wantsStrong({ stream: true, model: "openai/gpt-5.6-sol", mythos_tier: "fast", messages: msg })).toBe(false);
    expect(wantsStrong({ stream: false, model: "openai/gpt-5.6-sol", mythos_tier: "strong", messages: msg })).toBe(false);
    expect(wantsStrong({ stream: true, model: "google/gemini-3.5-flash", messages: msg })).toBe(false);
    expect(wantsStrong({ stream: true, model: "openai/gpt-5.6-sol", mythos_tier: "strong", mythos_variant: true, messages: msg })).toBe(false);
  });
});
