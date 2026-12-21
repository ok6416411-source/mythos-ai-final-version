import { describe, expect, it, vi } from "vitest";
import { offloadBody, offloadFirst, offloadModels } from "../../supabase/functions/_shared/offload";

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
  it("nimmt zuerst Groq (am schnellsten), mit Bildern nur auto", () => {
    expect(offloadModels({ messages: [{ role: "user", content: "Hallo" }] })).toEqual(["groq", "auto"]);
    expect(offloadModels({ messages: [{ role: "user", content: [{ type: "text", text: "Was ist das?" }, { type: "image_url", image_url: { url: "data:," } }] }] })).toEqual(["auto"]);
  });
});
