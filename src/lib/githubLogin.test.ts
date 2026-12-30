import { afterEach, describe, expect, it, vi } from "vitest";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, delimiter } from "node:path";
import TOOLS from "./mythos-code-shared/tools.js?raw";

type Say = { text: string; code?: string; url?: string };
type Login = (o: { app?: string; server?: string; say?: (m: Say) => void; open?: (u: string) => void; signal?: AbortSignal }) => Promise<{ token?: string; login?: string; error?: string; need?: string }>;
const block = TOOLS.slice(TOOLS.indexOf("/** Kurzes Programm ausführen"), TOOLS.indexOf("const GH_NEED"));
const ghApi = async (_r: string, token: string) => { if (!/^gh[op]_gut/.test(token)) throw new Error("GitHub 401"); return { login: "luisa" }; };
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const ghLogin = new Function("spawn", "ghApi", block + "\nreturn ghLogin;")(spawn, ghApi) as Login;

const oldPath = process.env.PATH;
/** Nur unsere Attrappen im Pfad: So hängt der Test nicht davon ab, was auf dem Rechner installiert ist. */
function programs(p: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "gh-"));
  for (const [name, body] of Object.entries(p)) { writeFileSync(join(dir, name), "#!/bin/sh\n" + body); chmodSync(join(dir, name), 0o755); }
  process.env.PATH = dir + delimiter + "/usr/bin-gibt-es-nicht";
}
afterEach(() => { process.env.PATH = oldPath; vi.unstubAllGlobals(); });

describe("Bei GitHub anmelden ohne Token zu kopieren", () => {
  it("zeigt den Kurz-Code und wartet auf die Bestätigung", async () => {
    let asked = 0; const said: Say[] = [], opened: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => ({ json: async () => (u.endsWith("/device/code") ? { device_code: "d", user_code: "ABCD-1234", verification_uri: "https://github.com/login/device", interval: .01, expires_in: 60 } : ++asked < 3 ? { error: "authorization_pending" } : { access_token: "gho_gut" }) }));
    expect(await ghLogin({ app: "Iv1", say: (m) => said.push(m), open: (u) => opened.push(u) })).toEqual({ token: "gho_gut", login: "luisa" });
    expect(said[0].code).toBe("ABCD-1234"); expect(opened).toEqual(["https://github.com/login/device"]);
  });
  it("holt die Kennung vom Mythos-Server, wenn keine eingebaut ist", async () => {
    const used: string[] = [];
    vi.stubGlobal("fetch", async (u: string, o?: { body?: string }) => ({ json: async () => {
      if (u.endsWith("/firebase-login")) return { firebase: { githubClientId: "Ov23liTest" } };
      used.push(JSON.parse(o!.body!).client_id);
      return u.endsWith("/device/code") ? { device_code: "d", user_code: "X", verification_uri: "https://github.com/login/device", interval: .01 } : { access_token: "gho_gut" };
    } }));
    expect((await ghLogin({ server: "https://x.example/functions/v1" })).login).toBe("luisa"); expect(used).toEqual(["Ov23liTest", "Ov23liTest"]);
  });
  it("sagt es, wenn man bei GitHub ablehnt", async () => {
    vi.stubGlobal("fetch", async (u: string) => ({ json: async () => (u.endsWith("/device/code") ? { device_code: "d", user_code: "X", verification_uri: "https://github.com/login/device", interval: .01, expires_in: 60 } : { error: "access_denied" }) }));
    expect((await ghLogin({ app: "Iv1" })).error).toContain("abgelehnt");
  });
  it("nimmt eine vorhandene Anmeldung der GitHub CLI", async () => {
    programs({ gh: "echo ghp_gut_0123456789012345" });
    expect((await ghLogin({})).login).toBe("luisa");
  });
  it("öffnet sonst die Anmeldung von Git", async () => {
    programs({ gh: "exit 1", git: 'case "$*" in *--version*) echo 2.6;; *fill*) echo protocol=https; echo username=luisa; echo password=gho_gut_neu;; esac' });
    const said: Say[] = []; const r = await ghLogin({ say: (m) => said.push(m) });
    expect(r).toEqual({ token: "gho_gut_neu", login: "luisa" }); expect(said[0].text).toContain("browser");
  });
  it("erklärt, was fehlt, wenn kein Git da ist, und lässt sich abbrechen", async () => {
    programs({}); expect((await ghLogin({})).need).toBe("git");
    programs({ git: 'case "$*" in *--version*) echo 2.6;; *) exec /bin/sleep 20;; esac' });
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 300);
    expect((await ghLogin({ signal: ctl.signal })).error).toBe("Abgebrochen.");
  });
});
