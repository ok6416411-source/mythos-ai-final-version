import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { CONNECTOR_CATALOG } from "@/lib/connectorCatalog";
import { kit } from "@/lib/mythosKit";

const file = "src/lib/mythos-code-shared/bild3d.js";
type Tool = { FILES: Record<string, { size: number; sha256: string; url: string }>; readImage(b: Buffer): { w: number; h: number; d: Uint8Array }; writePng(im: object, rgb?: boolean): Buffer; viewer(b: Buffer, n: string): string };
const m = { exports: {} as Tool }; new Function("module", "require", "exports", readFileSync(file, "utf8").replace("if (require.main === module) server();", ""))(m, createRequire(import.meta.url), m.exports);
const tool = m.exports, bild = "data:image/png;base64,AAAA";
type Extra = { lastTurn(m: object[], o?: object): object[]; fillArgs(v: unknown, p: string[]): unknown };
const k = kit as unknown as Extra;
const chat = (text: string) => [{ role: "user", content: [{ type: "text", text }, { type: "image_url", image_url: { url: bild } }] }];

describe("Bild zu 3D", () => {
  it("lädt nur feste Versionen mit Prüfsumme, eigene Dateien stimmen damit überein", () => {
    for (const [n, f] of Object.entries(tool.FILES)) {
      expect(f.url).toMatch(/^https:\/\/(?:raw\.githubusercontent\.com|cdn\.jsdelivr\.net|github\.com|huggingface\.co)\//); expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
      if (!f.url.includes("/public/bild3d/v1/")) continue;
      const b = readFileSync("public/bild3d/v1/" + n); expect(b.length).toBe(f.size); expect(createHash("sha256").update(b).digest("hex")).toBe(f.sha256);
    }
    expect(CONNECTOR_CATALOG.find((c) => c.id === "bild3d")).toMatchObject({ mode: "local", url: "local:bild3d" });
  });
  it("schreibt und liest Bilder verlustfrei", () => {
    const d = Uint8Array.from({ length: 5 * 4 * 4 }, (_, i) => (i * 37) % 256), r = tool.readImage(tool.writePng({ w: 5, h: 4, d }));
    expect([r.w, r.h, [...r.d]]).toEqual([5, 4, [...d]]);
    expect(tool.viewer(Buffer.from("x"), "a</title><script>")).not.toContain("a</title><script>");
  });
  it("sagt Mythos je nach Gerät, wie es weitergeht", () => {
    const at = (t: string, form3d?: string) => JSON.stringify(k.lastTurn(chat(t), { form3d }));
    expect(at("mach daraus ein 3D-Modell", "Bild zu 3D")).toContain("bild_zu_3d");
    expect(at("mach daraus ein 3D-Modell", "")).toContain("noch nicht verbunden");
    expect(at("mach das Bild zu 3D")).toContain("MythosGame.model");
    expect(at("Bau ein 3D Spiel mit der Person als Figur", "Bild zu 3D")).toContain("schnell");
    expect(at("Was ist auf dem Bild?", "Bild zu 3D")).not.toContain("bild_zu_3d");
    expect(k.fillArgs({ bild: "mythos-bild-1", ziel: "a.glb" }, [bild])).toEqual({ bild, ziel: "a.glb" });
  });
  it("antwortet als MCP-Server", async () => {
    const p = spawn(process.execPath, ["-e", "require('fs');const M=require('module');const f=" + JSON.stringify(process.cwd() + "/" + file) + ";const m=new M(f);m.filename=f;m.paths=[];process.mainModule=m;const s=require('fs').readFileSync(f,'utf8').replace('require.main === module','true');m._compile(s,f.replace(/js$/,'cjs'))"]);
    let out = ""; p.stdout.on("data", (d) => (out += d));
    for (const r of [{ id: 1, method: "initialize", params: {} }, { method: "notifications/initialized" }, { id: 2, method: "tools/list" }, { id: 3, method: "x" }]) p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...r }) + "\n");
    await expect.poll(() => out.split("\n").length, { timeout: 8000 }).toBe(4); p.stdin.end();
    const [a, b, c] = out.trim().split("\n").map((x) => JSON.parse(x));
    expect(a.result.serverInfo.name).toBe("bild-zu-3d"); expect(b.result.tools[0].name).toBe("bild_zu_3d"); expect(c.error.code).toBe(-32601);
  });
});
