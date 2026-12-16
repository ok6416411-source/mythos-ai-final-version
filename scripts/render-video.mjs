// Mythos-Video-Renderer (GitHub Actions oder lokal zum Testen): HTML-Animation → MP4 mit Mythos-Stimme.
//   GitHub: MYTHOS_JOB, MYTHOS_SECRET, MYTHOS_API (Adresse der Funktion render-video) als Umgebungsvariablen.
//   Lokal:  node scripts/render-video.mjs --html animation.html --out video.mp4 [--format 9:16] [--test-voice]
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "../src/lib/mythos-code-shared/videorender.js"), "utf8");
const { renderVideo, videoFormatOf } = new Function("fs", "path", "spawn", "process", "Buffer", src + "\nreturn { renderVideo, videoFormatOf, ensureFfmpeg };")(fs, path, spawn, process, Buffer);

const arg = (name) => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : undefined; };
const flag = (name) => process.argv.includes("--" + name);
const job = process.env.MYTHOS_JOB, secret = process.env.MYTHOS_SECRET, api = process.env.MYTHOS_API;
const selftest = api === "selftest";
const remote = !!(job && secret && api) && !selftest;
// Selbsttest auf GitHub (api = "selftest"): Beispiel-Animation rendern, ohne Server.
const SAMPLE = `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#07070c;color:#fff;font-family:system-ui;overflow:hidden}
h1{position:absolute;inset:0;display:grid;place-items:center;margin:0;font-size:12vw;font-weight:900;text-shadow:0 0 40px #8b5cf6;animation:pop .6s cubic-bezier(.2,1.6,.4,1) both}
@keyframes pop{from{transform:scale(.3);opacity:0}to{transform:none;opacity:1}}</style></head><body><h1 id=t>MYTHOS 🎬</h1>
<script>window.MYTHOS_VIDEO={seconds:4};const w=["MYTHOS 🎬","VIDEO.","FERTIG."];let i=0;setInterval(()=>{const h=document.getElementById("t");h.textContent=w[++i%3];h.style.animation="none";h.offsetWidth;h.style.animation=""},1300)</script></body></html>`;
const q = (op) => `${api}?op=${op}&id=${encodeURIComponent(job)}&secret=${encodeURIComponent(secret)}`;
const post = (op, body) => fetch(q(op), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);

function findChrome() {
  const list = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    ...fs.existsSync("/opt/pw-browsers") ? fs.readdirSync("/opt/pw-browsers").filter((d) => /^chromium-\d+/.test(d)).map((d) => `/opt/pw-browsers/${d}/chrome-linux64/chrome`) : []];
  return list.find((f) => f && fs.existsSync(f));
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mythos-video-"));
  let html, format, out = arg("out") || path.join(dir, "video.mp4"), upload, seconds, apikey;
  if (remote) {
    const r = await fetch(q("job"));
    if (!r.ok) throw new Error("Auftrag nicht gefunden (HTTP " + r.status + ")");
    const j = await r.json();
    html = j.html; format = j.format; upload = j.upload_url; seconds = j.seconds; apikey = j.apikey;
  } else if (selftest) {
    html = SAMPLE; out = path.join(process.cwd(), "selbsttest.mp4");
  } else {
    html = fs.readFileSync(arg("html"), "utf8"); format = arg("format");
  }
  const page = path.join(dir, "animation.html");
  fs.writeFileSync(page, html);
  const size = videoFormatOf(html, format);
  const chrome = findChrome();
  if (!chrome) throw new Error("Chrome nicht gefunden");
  const profile = path.join(dir, "profil");
  const proc = spawn(chrome, ["--headless=new", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "--no-sandbox",
    "--user-data-dir=" + profile, "--remote-debugging-port=0", "--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--window-size=" + size.width + "," + size.height, "about:blank"], { stdio: "ignore" });
  try {
    let port = 0;
    for (let i = 0; i < 200 && !port; i++) { await new Promise((r) => setTimeout(r, 100)); try { port = Number(fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]) || 0; } catch { /* noch nicht */ } }
    if (!port) throw new Error("Chrome startet nicht");
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("DevTools-Verbindung fehlgeschlagen")); });
    let seq = 0; const pending = new Map(); const listeners = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); return; }
      if (m.method) listeners.forEach((f) => f(m.method, m.params));
    };
    const cdp = (method, params) => new Promise((ok, no) => { const id = ++seq; pending.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
    const tts = async (text) => {
      if (remote) {
        const r = await fetch(q("tts"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => null);
        return r && r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      }
      if (!flag("test-voice")) return null;
      // Test-Stimme: Ton, so lang wie der Satz gesprochen ungefähr dauert.
      const f = path.join(dir, "test-" + Math.random().toString(36).slice(2) + ".mp3");
      await new Promise((res) => spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=520:duration=${Math.max(0.6, text.length / 14).toFixed(2)}`, f]).on("close", res));
      return fs.readFileSync(f);
    };
    let last = 0;
    const result = await renderVideo({
      cdp, onEvent: (f) => listeners.push(f), url: pathToFileURL(page).href, tts, ffmpeg: "ffmpeg", dir, out, seconds,
      width: size.width, height: size.height, fps: 30, maxSeconds: 120, log: (t) => console.log(t),
      progress: (p) => { if (remote && Date.now() - last > 8000) { last = Date.now(); post("progress", { progress: p }); } },
    });
    ws.close();
    console.log(JSON.stringify(result));
    if (remote) {
      const put = await fetch(upload, { method: "PUT", headers: { "Content-Type": "video/mp4", "x-upsert": "true", ...(apikey ? { apikey } : {}) }, body: fs.readFileSync(out) });
      if (!put.ok) throw new Error("Hochladen fehlgeschlagen (HTTP " + put.status + "): " + (await put.text()).slice(0, 200));
      await post("done", { ok: true, seconds: result.seconds, width: result.width, height: result.height, spoken: result.spoken, voice_failed: result.voiceFailed });
    }
  } finally { proc.kill("SIGKILL"); }
}

main().catch(async (e) => {
  console.error(e);
  if (remote) await post("done", { ok: false, error: String(e && e.message || e).slice(0, 400) });
  process.exit(1);
});
