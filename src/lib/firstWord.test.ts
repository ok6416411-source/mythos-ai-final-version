import { describe, it, expect } from "vitest";
import { firstWordVariants, thinksLong, waitUnlessAborted, FAST_MODEL, PLAIN_FAST_MS, FIRST_WORD_MS } from "../../supabase/functions/_shared/firstWord.ts";

describe("Erst-Wort-Garantie", () => {
  it("gibt auch kurzen Stufen nach kurzer Zeit das schnelle Modell dazu", () => {
    expect(thinksLong({ stream: true, reasoning_effort: "low" })).toBe(false);
    expect(thinksLong({ stream: true })).toBe(false);
    expect(thinksLong({ stream: false, reasoning_effort: "high" })).toBe(false);
    const v = firstWordVariants({ stream: true, model: "openai/gpt-5.6-sol", reasoning_effort: "low" });
    expect(v.map((x) => [x.label, x.delayMs])).toEqual([["schnelles Modell", PLAIN_FAST_MS]]);
    expect(firstWordVariants({ stream: false, reasoning_effort: "high" })).toEqual([]);
    expect(firstWordVariants({ stream: true, model: FAST_MODEL })).toEqual([]);
    expect(firstWordVariants({ stream: true, modalities: ["image", "text"] })).toEqual([]);
  });

  it("gibt Atlas/Amber High zwei schnellere Varianten desselben Auftrags", () => {
    const messages = [{ role: "system", content: "Wissen" }, { role: "user", content: "Bau ein Spiel" }];
    const body = { stream: true, model: "openai/gpt-5.6-sol", reasoning_effort: "high", max_completion_tokens: 32000, messages, tools: [{ type: "function" }] };
    const v = firstWordVariants(body);
    expect(v).toHaveLength(2);
    expect(v[0].delayMs).toBe(FIRST_WORD_MS);
    expect(v[0].delayMs).toBeLessThan(v[1].delayMs);
    expect(v[1].delayMs).toBeLessThanOrEqual(15_000);
    expect(v[0].body).toMatchObject({ model: "openai/gpt-5.6-sol", reasoning_effort: "low", messages, tools: body.tools });
    expect(v[1].body.model).toBe(FAST_MODEL);
    expect(v[1].body.reasoning_effort).toBeUndefined();
    expect(v[1].body.max_tokens).toBe(32000);
    expect(v[1].body.max_completion_tokens).toBeUndefined();
    expect(v[1].body.messages).toBe(messages);
    // Original bleibt unverändert
    expect(body.reasoning_effort).toBe("high");
  });

  it("„stark“-Hinweis ohne Nachdenk-Stufe bekommt nur die schnelle Variante", () => {
    const v = firstWordVariants({ stream: true, model: "google/gemini-pro" }, true);
    expect(v.map((x) => x.label)).toEqual(["schnelles Modell"]);
  });

  it("Warten endet sofort, wenn abgebrochen wird", async () => {
    const c = new AbortController();
    const p = waitUnlessAborted(10_000, c.signal);
    c.abort();
    expect(await p).toBe(false);
    expect(await waitUnlessAborted(5, new AbortController().signal)).toBe(true);
  });
});
