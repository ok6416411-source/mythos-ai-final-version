import { describe, expect, it, vi } from "vitest";
import { offloadBody, offloadBusy, offloadFailed, offloadFirst, offloadPlan, requestTokens } from "../../supabase/functions/_shared/offload";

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
