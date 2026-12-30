import { describe, expect, it } from "vitest";
// Als Variable, damit die Typprüfung der Website nicht in die Server-Datei hineinläuft (Deno).
const file = "../../supabase/functions/_shared/nvidia.ts";
const { cleanStream } = await import(/* @vite-ignore */ file) as { cleanStream: (s: ReadableStream<Uint8Array>) => ReadableStream<Uint8Array> };

const ev = (delta: unknown) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`;
/** Jedes Stück kommt einzeln an, wie im Netz. */
const net = (parts: string[]) => new ReadableStream<Uint8Array>({
  async start(c) { for (const p of parts) { await new Promise((r) => setTimeout(r, 1)); c.enqueue(new TextEncoder().encode(p)); } c.close(); },
});

describe("cleanStream", () => {
  it("bleibt nicht stehen, wenn das Modell erst still nachdenkt", async () => {
    const parts = [ev({ role: "assistant", content: "" }), ...Array.from({ length: 30 }, () => ev({ reasoning: "geheim" })), ": ping\n\n", ev({ content: "391" }), "data: [DONE]\n\n"];
    const text = await Promise.race([new Response(cleanStream(net(parts))).text(), new Promise<string>((r) => setTimeout(() => r("HÄNGT"), 1500))]);
    expect(text).toContain('"content":"391"');
    expect(text).toContain("[DONE]");
    expect(text).not.toContain("geheim");
  });
  it("schließt sauber, wenn nur Denkschritte kamen", async () => {
    const text = await Promise.race([new Response(cleanStream(net([ev({ reasoning: "a" }), ev({ reasoning: "b" })]))).text(), new Promise<string>((r) => setTimeout(() => r("HÄNGT"), 1500))]);
    expect(text).toBe("");
  });
});
