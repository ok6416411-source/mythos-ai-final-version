import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { kit } from "./mythosKit";

const TOKEN = "github_pat_" + "T".repeat(40);
const box = fs.mkdtempSync(path.join(os.tmpdir(), "mythos-gh-")), work = path.join(box, "work"), remote = path.join(box, "remote/tester/demo.git");
type Tool = (t: Record<string, unknown>, root: string, token: string) => Promise<{ result: string }>;
let tool: Tool; const oldHome = process.env.HOME;
const git = (args: string[], cwd = box) => execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, HOME: path.join(box, "home") }, stdio: ["ignore", "pipe", "ignore"] });
const go = async (t: Record<string, unknown>) => (await tool(t, work, TOKEN)).result;

/** Ein lokaler Ordner spielt GitHub: git schreibt die Adresse selbst um, der Code merkt davon nichts. */
beforeAll(() => {
  for (const d of [work, path.join(box, "home"), remote]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(box, "home/.gitconfig"), `[url "file://${box}/remote/"]\n\tinsteadOf = https://github.com/\n[user]\n\tname = a\n\temail = a@example.com\n`);
  git(["init", "-q", "--bare", "-b", "main", remote]); git(["clone", "-q", remote, "seed"]);
  const seed = path.join(box, "seed"); git(["checkout", "-qB", "main"], seed); fs.writeFileSync(path.join(seed, "a.js"), "console.log(1)\n"); git(["add", "."], seed); git(["commit", "-qm", "start"], seed); git(["push", "-q", "origin", "main"], seed);
  process.env.HOME = path.join(box, "home");
  vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, json: async () => ({ id: 7, login: "tester", name: "Tester" }), text: async () => "{}" }));
  const m = { exports: {} as { githubTool: Tool } };
  new Function("fs", "path", "spawn", "os", "http", "module", fs.readFileSync("src/lib/mythos-code-shared/tools.js", "utf8") + "\nmodule.exports = { githubTool };")(fs, path, spawn, os, http, m);
  tool = m.exports.githubTool;
});
afterAll(() => { process.env.HOME = oldHome; vi.unstubAllGlobals(); fs.rmSync(box, { recursive: true, force: true }); });

describe("Repos klonen, darin arbeiten, hochladen", () => {
  it("klont in den Arbeitsordner und lädt auf einen eigenen Branch hoch", async () => {
    expect(await go({ do: "clone", repo: "https://github.com/tester/demo" })).toMatch(/Geklont: tester\/demo/);
    fs.writeFileSync(path.join(work, "demo/a.js"), "console.log(2)\n"); fs.writeFileSync(path.join(work, "demo/.env"), "GEHEIM=1");
    const r = await go({ do: "push", path: "demo", message: "Ausgabe geändert" });
    expect(r).toMatch(/Branch mythos\//); expect(r).toMatch(/Nicht hochgeladen.*\.env/);
    expect(git(["--git-dir=" + remote, "show", "main:a.js"])).toBe("console.log(1)\n");
    expect(git(["--git-dir=" + remote, "log", "--all", "--format=%s"])).toContain("Ausgabe geändert");
  });
  it("lädt den Token nie hoch und speichert ihn nirgends", async () => {
    fs.writeFileSync(path.join(work, "demo/b.js"), "x = '" + TOKEN + "'");
    expect(await go({ do: "push", path: "demo", message: "x" })).toMatch(/^FEHLER: .*Token/);
    fs.unlinkSync(path.join(work, "demo/b.js"));
    expect(fs.readFileSync(path.join(work, "demo/.git/config"), "utf8")).not.toContain("TTTT");
  });
  it("bleibt im Arbeitsordner", async () => { expect(await go({ do: "clone", repo: "tester/demo", path: "../weg" })).toMatch(/^FEHLER/); });
  it("nimmt eingefügte Token aus der Nachricht", () => {
    const r = kit.takeToken("Hier: " + TOKEN + " klone demo"); expect(r.token).toBe(TOKEN); expect(r.text).not.toContain("TTTT");
    expect(kit.takeToken("Hallo").token).toBe("");
  });
});
