// Abgleich der Connectoren zwischen zwei Geräten (Mythos Code / Kommandozeilen-Tool) über dasselbe Konto.
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const code = readFileSync(path.resolve("src/lib/mythos-code-app/connsync.js"), "utf8");
const mod = { exports: {} as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
new Function("require", "module", code)(createRequire(path.resolve("package.json")), mod);

let rows: any[], broken: boolean; // eslint-disable-line @typescript-eslint/no-explicit-any
const device = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "conn-"));
  let tokens = {};
  return mod.exports.createConnSync({
    configFile: () => path.join(dir, "mcp.json"), syncFile: () => path.join(dir, "sync.json"),
    readTokens: () => ({ ...tokens }), writeTokens: (t: object) => { tokens = t; },
  });
};
beforeEach(() => {
  rows = []; broken = false;
  vi.stubGlobal("fetch", async (_u: string, init: { body: string }) => {
    const b = JSON.parse(init.body);
    if (broken) return new Response(JSON.stringify({ error: "Tabelle fehlt" }), { status: 500 });
    if (b.op !== "list") rows = rows.filter((r) => r.url !== b.url);
    if (b.op === "put") rows.push({ url: b.url, name: b.name, enabled: b.enabled, config: b.config, oauth: b.oauth });
    return new Response(JSON.stringify(b.op === "list" ? { connectors: rows } : { ok: true }));
  });
});
afterEach(() => vi.unstubAllGlobals());

it("verbinden, ausschalten und entfernen gelten auf beiden Geräten", async () => {
  const a = device(), b = device(), url = "https://api.fish.audio/mcp";
  a.add("Fish Audio", { type: "http", url });
  a.tokens.set(url, { accessToken: "t1" });
  await a.sync("https://x", "konto");
  expect((await b.sync("https://x", "konto")).changed).toBe(true);
  expect(b.servers()["Fish Audio"].url).toBe(url);
  expect(b.tokens.get(url)).toEqual({ accessToken: "t1" });

  b.add("Fish Audio", { ...b.servers()["Fish Audio"], disabled: true }); await b.flush();
  await a.sync("https://x", "konto");
  expect(a.servers()["Fish Audio"].disabled).toBe(true);

  a.remove("Fish Audio"); await a.flush();
  await b.sync("https://x", "konto");
  expect(b.servers()).toEqual({});
  expect(b.tokens.get(url)).toBeNull();
});

it("verliert nichts, solange der Server den Abgleich noch nicht kann, und holt ihn später nach", async () => {
  const a = device();
  broken = true;
  a.add("Composio", { type: "http", url: "https://connect.composio.dev/mcp" });
  expect((await a.sync("https://x", "konto")).ok).toBe(false);
  await a.flush();
  expect(Object.keys(a.servers())).toEqual(["Composio"]);
  broken = false;
  await a.sync("https://x", "konto");
  expect(rows.map((r) => r.url)).toEqual(["https://connect.composio.dev/mcp"]);
});
