import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { CONNECTOR_CATALOG } from "@/lib/connectorCatalog";

const src = readFileSync("src/lib/mythos-code-app/blender.js", "utf8"), mcpSrc = readFileSync("src/lib/mythos-code-app/mcp.js", "utf8");
const load = (code: string) => { const m = { exports: {} as Record<string, unknown> }; new Function("module", "require", code)(m, createRequire(import.meta.url)); return m.exports; };
const blender = load(src) as { unzipOne(b: Buffer, r: RegExp): Buffer; UV: Record<string, { url: string; sha256: string }>; PACKAGE: string };

describe("Blender-Connector", () => {
  it("steht im Katalog als Programm auf dem PC, aber nicht in der iPhone-App", () => {
    expect(CONNECTOR_CATALOG.find((c) => c.id === "blender")).toMatchObject({ mode: "local", url: "local:blender" });
    expect(CONNECTOR_CATALOG.filter((c) => c.mode !== "local").every((c) => c.url.startsWith("https://"))).toBe(true);
    expect(readFileSync("scripts/build-ios.py", "utf8")).toContain('entry.get("mode") != "local"');
  });
  it("lädt nur feste Versionen mit Prüfsumme und lässt andere KI-Programme in Ruhe", () => {
    expect(blender.PACKAGE).toMatch(/^mcp-for-blender==\d+\.\d+\.\d+$/);
    expect(Object.keys(blender.UV)).toEqual(expect.arrayContaining(["win32-x64", "darwin-arm64", "linux-x64"]));
    for (const w of Object.values(blender.UV)) { expect(w.url).toMatch(/^https:\/\/files\.pythonhosted\.org\/.+\.whl$/); expect(w.sha256).toMatch(/^[0-9a-f]{64}$/); }
    expect(src).not.toMatch(/run_setup|\["setup"/);
    expect(src).toContain('BLENDER_MCP_SAFE_MODE: "1"');
  });
  it("liest eine gepackte Datei aus einem ZIP", () => {
    const name = Buffer.from("uv-1.data/scripts/uv"), data = Buffer.from("hallo ".repeat(50)), z = deflateRawSync(data);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt16LE(name.length, 28);
    const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 10); e.writeUInt32LE(30 + name.length + z.length, 16);
    const zip = Buffer.concat([l, name, z, c, name, e]);
    expect(blender.unzipOne(zip, /\/scripts\/uv$/).equals(data)).toBe(true);
    expect(() => blender.unzipOne(zip, /fehlt/)).toThrow();
  });
  it("reicht Bilder weiter und fragt vor dem Aufruf, ob das Programm läuft", async () => {
    const { McpManager } = load(mcpSrc) as { McpManager: new (o: object) => { clients: Map<string, object>; call(s: string, t: string, a: object): Promise<{ output: string; error: boolean; images?: { media_type: string }[] }> } };
    let stop = "zu";
    const m = new McpManager({ onChange() {}, before: async () => stop });
    const server = `process.stdin.setEncoding("utf8");let b="";process.stdin.on("data",d=>{b+=d;let i;while((i=b.indexOf("\\n"))>=0){const m=JSON.parse(b.slice(0,i));b=b.slice(i+1);if(m.id==null)continue;const r=m.method==="tools/list"?{tools:[{name:"look"}]}:m.method==="tools/call"&&m.params.name==="skript"?{content:[{type:"text",text:"Rejected by safe mode - line 1"}]}:m.method==="tools/call"?{content:[{type:"text",text:"da"},{type:"image",mimeType:"image/png",data:"AAAA"}]}:{};console.log(JSON.stringify({jsonrpc:"2.0",id:m.id,result:r}))}})`;
    const mm = m as unknown as { configure(g: object, p: null): void; status(): { status: string; local: string }[]; stopAll(): void };
    mm.configure({ Blender: { catalog: "blender", command: process.execPath, args: ["-e", server] } }, null);
    await expect.poll(() => mm.status()[0].status, { timeout: 8000 }).toBe("connected");
    expect(mm.status()[0].local).toBe("local:blender");
    expect(await m.call("Blender", "look", {})).toMatchObject({ error: true, output: "FEHLER: zu" });
    stop = "";
    expect(await m.call("Blender", "look", {})).toMatchObject({ error: false, images: [{ media_type: "image/png", data: "AAAA" }] });
    expect(await m.call("Blender", "skript", {})).toMatchObject({ error: true, output: "FEHLER: Rejected by safe mode - line 1" });
    mm.stopAll();
  }, 15000);
});
