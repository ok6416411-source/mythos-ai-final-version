import { describe, expect, it, vi } from "vitest";
import { offloadBody, offloadBusy, offloadFailed, offloadPause, quotaPause, offloadFirst, offloadPlan, requestTokens, recentMedia, withoutMedia } from "../../supabase/functions/_shared/offload";

import { KEY_SLOTS, pauseFor, pickFrom, PROVIDERS } from "../../supabase/functions/_shared/providerList";

describe("Weitere Anbieter", () => {
  const by = (id: string) => PROVIDERS.find((p) => p.id === id)!;
  // Echter Gratis-Katalog von OpenRouter vom 29.12.2026
  const free = ["prime-intellect/intellect-4:free", "~recursive/flint-latest:free", "scaledown/toolcall:free", "nvidia/nemotron-3.5-super-vl:free", "~z-ai/glm-latest:free", "z-ai/glm-5.3:free", "z-ai/glm-5.3", "nvidia/nemotron-3.5-lightning:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "google/gemma-4-26b-a4b-it:free", "google/gemma-4-31b-it:free", "openai/gpt-6"];
  it("nimmt die stärksten kostenlosen Modelle und nie ein bezahltes", () => {
    expect(pickFrom(by("openrouter"), free, "strong")).toEqual(["z-ai/glm-5.3:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "google/gemma-4-31b-it:free"]);
    expect(pickFrom(by("openrouter"), free, "fast")[0]).toBe("nvidia/nemotron-3.5-lightning:free");
    expect(pickFrom(by("zai"), ["glm-5.3", "glm-4.5-flash", "glm-4.7-flash", "glm-4.7"], "strong")).toEqual(["glm-4.7-flash", "glm-4.5-flash"]);
    for (const p of PROVIDERS) for (const k of ["strong", "fast"] as const) expect(pickFrom(p, [], k).length).toBeGreaterThan(0);
  });
  it("klopft bei leerer Tagesmenge immer seltener an", () => {
    let last = 0; const steps = []; for (let i = 0; i < 7; i++) steps.push(last = pauseFor(429, last));
    expect(steps[0]).toBe(60_000); expect(steps[1]).toBe(120_000); expect(steps[6]).toBe(20 * 60_000); expect(pauseFor(402)).toBe(3600_000);
  });
  it("verwaltet jeden Schlüssel genau einmal", () => { expect(new Set(KEY_SLOTS.map((k) => k.secret)).size).toBe(KEY_SLOTS.length); });
});

describe("Offload primary routing", () => {
  it("uses Offload first without calling other providers on success", async () => {
    const fallback = vi.fn();
    const response = new Response("offload");
    expect(await offloadFirst(async () => response, fallback)).toBe(response);
    expect(fallback).not.toHaveBeenCalled();
  });
  it("falls back when Offload is limited", async () => {
    const fallback = vi.fn(async () => new Response("backup"));
    expect(await (await offloadFirst(async () => new Response("limited", { status: 429 }), fallback)).text()).toBe("backup");
    expect(fallback).toHaveBeenCalledTimes(1);
  });
  it("falls back when Offload times out or is not configured", async () => {
    for (const attempt of [async () => null, async () => { throw new Error("timeout"); }]) {
      expect(await (await offloadFirst(attempt, async () => new Response("backup"))).text()).toBe("backup");
    }
  });
  it("preserves Mythos identity, streaming, tools and usage options", () => {
    const messages = [{ role: "system", content: "You are MythosAI" }, { role: "user", content: "Hi" }];
    const tools = [{ type: "function", function: { name: "read_file" } }];
    expect(offloadBody({ model: "mythos-v2", messages, tools, stream: true, stream_options: { include_usage: true }, mythos_tier: "strong" })).toEqual({
      model: "auto", messages, tools, stream: true, stream_options: { include_usage: true },
    });
  });
  const all = ["groq", "gemini", "cerebras", "mistral", "nvidia", "openrouter"];
  const text = (n: number) => ({ messages: [{ role: "user", content: "a".repeat(n) }] });
  const ids = (b: Record<string, unknown>, o = {}) => offloadPlan(b, all, o).map((x) => x.model);
  it("kleine Fragen zuerst an den schnellsten, danach springt es zu weiteren Anbietern", () => {
    expect(ids(text(200)).slice(0, 3)).toEqual(["groq", "cerebras", "gemini"]);
    expect(ids(text(200)).length).toBeGreaterThan(3);
  });
  it("große Anfragen gehen nie an Groq", () => {
    expect(ids(text(40_000))[0]).toBe("gemini");
    expect(ids(text(40_000))).not.toContain("groq");
    expect(ids(text(40_000))).toContain("mistral");
    expect(ids(text(600_000))).toEqual(["gemini"]);
  });
  it("schwere Aufgaben starten bei Anbietern mit Platz für ganze Dateien", () => {
    expect(ids({ ...text(3_000), max_tokens: 24_000 }, { strong: true })).not.toContain("groq");
    expect(offloadPlan({ ...text(3_000), max_tokens: 40_000 }, ["cerebras"], { strong: true })[0].maxTokens).toBeLessThan(30_000);
  });
  it("Bilder nur an Gemini; ohne bekannte Anbieter „auto“", () => {
    const pic = { messages: [{ role: "user", content: [{ type: "text", text: "Was ist das?" }, { type: "image_url", image_url: { url: "data:," } }] }] };
    expect(ids(pic)).toEqual(["gemini", "auto"]);
    expect(offloadPlan(pic, ["groq"]).map((x) => x.model)).toEqual(["auto"]);
    expect(offloadPlan(text(10), []).map((x) => x.model)).toEqual(["auto"]);
  });
  it("überspringt ausgelastete Anbieter eine Weile", () => {
    offloadFailed("groq", 429, 1_000);
    expect(offloadBusy("groq", 2_000)).toBe(true);
    expect(ids(text(200), { busy: (id: string) => offloadBusy(id, 2_000) })[0]).toBe("cerebras");
    expect(offloadBusy("groq", 60_000)).toBe(false);
  });
  it("zählt Werkzeug-Listen mit", () => {
    expect(requestTokens({ ...text(10), tools: [{ d: "x".repeat(3_200) }] })).toBeGreaterThan(1_000);
  });
});

describe("Leere Kontingente", () => {
  it("lässt einen Anbieter mit leerer Tagesmenge lange aus, bei kurzer Auslastung nur kurz", () => {
    const at = 1_000_000_000;
    expect(quotaPause(429, "Rate limit exceeded: free-models-per-day. Add 10")).toBe(3_600_000);
    expect(quotaPause(429, "You exceeded your current quota")).toBe(600_000);
    expect(quotaPause(429, "Rate limit reached for model in TPM")).toBe(0);
    expect(offloadFailed("openrouter", 429, at, "free-models-per-day")).toBe(at + 3_600_000);
    expect(offloadBusy("openrouter", at + 3_000_000)).toBe(true);
    expect(offloadFailed("mistral", 429, at, "TPM")).toBe(0);
    expect(offloadBusy("mistral", at + 60_000)).toBe(false);
  });
  it("übernimmt die Pause einer anderen Instanz, aber keine unbekannten Namen", () => {
    offloadPause("cerebras", Date.now() + 60_000); offloadPause("fremd", Date.now() + 60_000);
    expect(offloadBusy("cerebras")).toBe(true); expect(offloadBusy("fremd")).toBe(false);
  });
});

describe("Bilder ohne freies Bild-Modell", () => {
  const pic = { type: "image_url", image_url: { url: "https://x/y.png" } }, ask = (text: string, img = true) => ({ role: "user", content: img ? [{ type: "text", text }, pic] : text });
  it("schickt alte Bilder nicht mehr mit und antwortet notfalls ohne Bild", () => {
    const old = { messages: [ask("a"), { role: "assistant", content: "ok" }, ask("b", false), { role: "assistant", content: "ok" }, ask("c", false)] };
    expect(JSON.stringify(recentMedia(old))).not.toContain("image_url");
    const now = { messages: [ask("a"), { role: "assistant", content: "ok" }, ask("b")] };
    expect(JSON.stringify(recentMedia(now)).match(/"type":"image_url"/g)).toHaveLength(1);
    const plain = withoutMedia(now)!;
    expect(typeof plain.messages[2].content).toBe("string"); expect(plain.messages[2].content).toContain("nicht ansehen");
    expect(withoutMedia({ messages: [ask("a", false)] })).toBeNull();
  });
});
