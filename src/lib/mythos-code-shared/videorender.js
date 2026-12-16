// ---------- Video aus einer HTML-Animation (MP4) ----------
// Gemeinsam für Mythos Code (Desktop/CLI) und den Video-Renderer auf GitHub Actions.
// Erwartet im umgebenden Code: fs, path, spawn (child_process).
// Ablauf: virtuelle Uhr in die Seite (setTimeout/rAF/performance.now/CSS-Animationen laufen nur, wenn wir einen Schritt
// machen) → Bild für Bild per DevTools-Screenshot → ffmpeg (H.264). Sprecher über window.mythosVoice (Mythos-Stimme/Fish
// Audio): jeder Satz wird vertont, an der richtigen Stelle ins Video gelegt, und die Animation wartet, bis er zu Ende ist.

const VIDEO_CLOCK_JS = `(() => {
  if (window.__mythosClock) return; window.__mythosClock = true;
  window.MYTHOS_RENDER = true;
  let vt = 0; const t0 = Date.now(); const RealDate = Date;
  const timers = new Map(); let tid = 1; let rafs = [];
  const flush = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
  try { performance.now = () => vt; } catch (e) {}
  const FakeDate = function (...a) { if (!(this instanceof FakeDate)) return new RealDate(t0 + vt).toString(); return a.length ? new RealDate(...a) : new RealDate(t0 + vt); };
  FakeDate.prototype = RealDate.prototype; FakeDate.now = () => t0 + vt; FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
  window.Date = FakeDate;
  const fn = (f) => (typeof f === "function" ? f : () => { (0, eval)(String(f)); });
  window.setTimeout = (f, ms, ...a) => { const id = tid++; timers.set(id, { f: fn(f), at: vt + Math.max(0, Number(ms) || 0), a }); return id; };
  window.setInterval = (f, ms, ...a) => { const id = tid++; const iv = Math.max(4, Number(ms) || 0); timers.set(id, { f: fn(f), at: vt + iv, a, iv }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.requestAnimationFrame = (f) => { const id = tid++; rafs.push({ id, f }); return id; };
  window.cancelAnimationFrame = (id) => { rafs = rafs.filter((r) => r.id !== id); };
  const born = new WeakMap(); const skip = new WeakSet();
  window.__mythosStep = async (dt) => {
    const target = vt + dt;
    for (let guard = 0; guard < 5000; guard++) {
      let next = null;
      for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next[1].at)) next = [id, t];
      if (!next) break;
      const [id, t] = next; vt = Math.max(vt, t.at);
      if (t.iv) t.at += t.iv; else timers.delete(id);
      try { t.f(...t.a); } catch (e) { console.error(e); }
      await flush();
    }
    vt = target;
    const cur = rafs; rafs = [];
    for (const r of cur) { try { r.f(vt); } catch (e) { console.error(e); } }
    await flush();
    for (const a of document.getAnimations()) {
      if (skip.has(a)) continue;
      if (!born.has(a)) { if (a.playState === "paused") { skip.add(a); continue; } born.set(a, vt); }
      try { a.pause(); a.currentTime = Math.max(0, vt - born.get(a)); } catch (e) {}
    }
    for (const v of document.querySelectorAll("video")) { try { v.pause(); v.currentTime = vt / 1000; } catch (e) {} }
    return vt;
  };
  // Sprecher: Mythos-Stimme. Die Seite wartet auf das Ende des Satzes (in Video-Zeit).
  let pend = 0, nid = 0; const cbs = {};
  window.__mvPending = () => pend;
  window.__mvDone = (id, d) => { const f = cbs[id]; if (!f) return; delete cbs[id]; pend--; f(d); };
  const call = (op, text) => new Promise((r) => { const id = ++nid; cbs[id] = r; pend++; try { __mvBinding(JSON.stringify({ id, op, text, at: vt })); } catch (e) { window.__mvDone(id, 0); } });
  const voice = {
    fish: true, render: true,
    prepare: async (lines) => { await Promise.all((lines || []).map((l) => call("prepare", String(l)))); },
    speak: async (t) => { t = String(t || "").trim(); if (!t) return; const d = await call("speak", t); await new Promise((r) => setTimeout(r, Math.max(0, d) * 1000 + 120)); },
    stop: () => Promise.resolve(),
  };
  try { Object.defineProperty(window, "mythosVoice", { value: voice, writable: false, configurable: false }); } catch (e) { window.mythosVoice = voice; }
  // Alte Animationen mit speechSynthesis sprechen ebenfalls mit der Mythos-Stimme.
  try {
    const s = window.speechSynthesis;
    if (s) {
      let speaking = false;
      s.speak = (u) => { speaking = true; try { u.onstart && u.onstart({}); } catch (e) {} voice.speak(u && u.text).then(() => { speaking = false; try { u.onend && u.onend({}); } catch (e) {} try { u.dispatchEvent(new Event("end")); } catch (e) {} }); };
      s.cancel = () => {}; s.pause = () => {}; s.resume = () => {};
      Object.defineProperty(s, "speaking", { get: () => speaking });
    }
  } catch (e) {}
})();`;

/** Videoformat aus dem HTML raten: Hochformat (TikTok/Reels) oder 16:9. */
function videoFormatOf(html, wanted) {
  const w = String(wanted || "").toLowerCase();
  if (/9:16|hoch|vertical|portrait|tiktok|reel|story|shorts/.test(w)) return { width: 1080, height: 1920 };
  if (/1:1|quadrat|square/.test(w)) return { width: 1080, height: 1080 };
  if (/16:9|quer|landscape/.test(w)) return { width: 1920, height: 1080 };
  const h = String(html || "");
  const m = h.match(/MYTHOS_VIDEO\s*=\s*\{[^}]*format\s*:\s*["'](9:16|1:1|16:9)["']/);
  if (m) return videoFormatOf("", m[1]);
  if (/aspect-ratio\s*:\s*9\s*\/\s*16|1080\s*[x×]\s*1920|width\s*:\s*1080px[^}]*height\s*:\s*1920px|9:16/i.test(h)) return { width: 1080, height: 1920 };
  return { width: 1920, height: 1080 };
}

/** Dauer einer Audiodatei in Sekunden (über ffmpeg, ohne ffprobe). */
function mediaSeconds(ffmpeg, file) {
  return new Promise((res) => {
    let err = "";
    const p = spawn(ffmpeg, ["-hide_banner", "-i", file], { windowsHide: true });
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", () => res(0));
    p.on("close", () => {
      const m = err.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      res(m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0);
    });
  });
}

function ffmpegRun(ffmpeg, args, input) {
  return new Promise((res, rej) => {
    let err = "";
    const p = spawn(ffmpeg, args, { windowsHide: true, stdio: [input ? "pipe" : "ignore", "ignore", "pipe"] });
    p.stderr.on("data", (d) => { err += d; if (err.length > 200000) err = err.slice(-100000); });
    p.on("error", (e) => rej(e));
    p.on("close", (code) => (code === 0 ? res() : rej(new Error("ffmpeg: " + err.trim().split("\n").slice(-3).join(" | ")))));
    if (input) input(p);
  });
}

/**
 * HTML-Animation als MP4 aufnehmen.
 * o.cdp(method, params) → Promise, o.onEvent((method, params) => …): DevTools-Verbindung zur (leeren) Seite.
 * o.url: Adresse der Animation (file:// oder http). o.tts(text) → Buffer (mp3/wav) | null. o.ffmpeg: Pfad zu ffmpeg.
 * o.dir: Arbeitsordner, o.out: Zieldatei. Optional: width, height, fps (30), seconds, maxSeconds (120), log(text).
 */
async function renderVideo(o) {
  const { cdp, ffmpeg, dir, out } = o;
  const fps = Math.max(12, Math.min(60, Number(o.fps) || 30));
  const width = Number(o.width) || 1920, height = Number(o.height) || 1080;
  const maxSeconds = Math.max(3, Math.min(300, Number(o.maxSeconds) || 120));
  const log = o.log || (() => {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  fs.mkdirSync(dir, { recursive: true });

  // Sprecher: Sätze vertonen (höchstens 3 gleichzeitig), Startzeit im Video merken.
  const audio = new Map(); const clips = []; let active = 0; const queue = []; let spoken = 0, failedVoice = 0;
  const slot = () => (active < 3 ? Promise.resolve(active++) : new Promise((r) => queue.push(r)).then(() => active++));
  const release = () => { active--; const n = queue.shift(); if (n) n(); };
  const clipFor = (text) => {
    if (!audio.has(text)) audio.set(text, (async () => {
      await slot();
      try {
        const buf = await o.tts(text);
        if (!buf || buf.length < 200) { failedVoice++; return null; }
        const file = path.join(dir, "voice-" + audio.size + "-" + Date.now() + (buf[0] === 0x52 ? ".wav" : ".mp3"));
        fs.writeFileSync(file, buf);
        const seconds = await mediaSeconds(ffmpeg, file);
        return seconds > 0 ? { file, seconds } : null;
      } catch { failedVoice++; return null; } finally { release(); }
    })());
    return audio.get(text);
  };
  o.onEvent((method, p) => {
    if (method !== "Runtime.bindingCalled" || !p || p.name !== "__mvBinding") return;
    let m; try { m = JSON.parse(p.payload); } catch { return; }
    const text = String(m.text || "").trim().slice(0, 1500);
    clipFor(text).then((c) => {
      if (c && m.op === "speak") { clips.push({ file: c.file, at: Number(m.at) || 0, seconds: c.seconds }); spoken++; }
      return cdp("Runtime.evaluate", { expression: "window.__mvDone(" + Number(m.id) + "," + (c && m.op === "speak" ? c.seconds : 0) + ")" });
    }).catch(() => {});
  });

  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: VIDEO_CLOCK_JS });
  await cdp("Runtime.addBinding", { name: "__mvBinding" });
  const evaluate = async (expression, awaitPromise) => {
    const r = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: !!awaitPromise });
    if (r && r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || "Fehler");
    return r && r.result ? r.result.value : undefined;
  };
  log("Lade Animation …");
  await cdp("Page.navigate", { url: o.url });
  for (let i = 0; i < 200; i++) {
    await wait(100);
    try { if ((await evaluate("document.readyState")) === "complete") break; } catch { /* lädt noch */ }
  }
  try { await evaluate("document.fonts ? document.fonts.ready.then(() => true) : true", true); } catch { /* egal */ }
  await wait(600);
  // Startknopf („▶ Mit Ton“, „Start“) drücken, falls die Animation darauf wartet.
  try {
    await evaluate(`(() => { if (window.MYTHOS_AUTOSTARTED) return; const els = [...document.querySelectorAll("button,[role=button],.start,.play,#start,#play,a")];
      const re = /mit ton|ton an|sound|abspielen|starten|start|play|los|▶/i;
      const el = els.find((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && re.test((e.innerText || e.textContent || e.getAttribute("aria-label") || "").trim()); });
      if (el) el.click(); })()`);
  } catch { /* kein Knopf */ }

  const readSeconds = async () => { try { return Number(await evaluate("window.MYTHOS_VIDEO && Number(window.MYTHOS_VIDEO.seconds || window.MYTHOS_VIDEO.duration) || 0")) || 0; } catch { return 0; } };
  let seconds = Number(o.seconds) || (await readSeconds()) || 20;
  const video = path.join(dir, "bild.mp4");
  const step = 1000 / fps;
  let frames = 0, doneAt = 0;
  await ffmpegRun(ffmpeg, ["-y", "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-r", String(fps), "-movflags", "+faststart", video], async (p) => {
    const write = (buf) => new Promise((r) => { if (p.stdin.write(buf)) r(); else p.stdin.once("drain", r); });
    try {
      for (;;) {
        const t = frames / fps;
        if (frames % fps === 0) {
          const s = await readSeconds(); if (s > 0 && !o.seconds) seconds = s;
          if (o.progress) o.progress(Math.min(0.99, t / Math.max(seconds, 1)));
        }
        const speechEnd = clips.reduce((m, c) => Math.max(m, c.at / 1000 + c.seconds), 0);
        const end = Math.min(maxSeconds, Math.max(seconds, speechEnd + 0.6));
        if (t >= end) break;
        if (!doneAt) { try { if (await evaluate("!!window.MYTHOS_VIDEO_DONE")) doneAt = t; } catch { /* egal */ } }
        if (doneAt && t >= doneAt + 0.4 && t >= speechEnd + 0.4) break;
        // Warten, bis gerade angefragte Sätze vertont sind (die Video-Uhr steht so lange).
        for (let i = 0; i < 1200; i++) { let n = 0; try { n = Number(await evaluate("window.__mvPending ? window.__mvPending() : 0")) || 0; } catch { /* egal */ } if (!n) break; await wait(50); }
        await evaluate("window.__mythosStep ? window.__mythosStep(" + step + ") : 0", true);
        const shot = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 90, fromSurface: true });
        if (!shot || !shot.data) throw new Error("Kein Bild von der Seite");
        await write(Buffer.from(shot.data, "base64"));
        frames++;
        if (frames % (fps * 5) === 0) log("Aufnahme: " + Math.round(t) + " s");
      }
    } finally { p.stdin.end(); }
  });
  if (!frames) throw new Error("Keine Bilder aufgenommen");
  const total = frames / fps;
  log("Bild fertig (" + total.toFixed(1) + " s, " + frames + " Bilder) – lege Ton an …");
  const used = clips.filter((c) => c.at / 1000 < total);
  if (!used.length) { fs.copyFileSync(video, out); }
  else {
    const args = ["-y", "-hide_banner", "-loglevel", "error", "-i", video];
    used.forEach((c) => args.push("-i", c.file));
    const parts = used.map((c, i) => "[" + (i + 1) + ":a]aresample=44100,aformat=channel_layouts=stereo,adelay=" + Math.round(c.at) + "|" + Math.round(c.at) + "[a" + i + "]");
    const mix = used.map((_, i) => "[a" + i + "]").join("") + "amix=inputs=" + used.length + ":duration=longest:normalize=0,atrim=0:" + total.toFixed(3) + "[aout]";
    args.push("-filter_complex", parts.join(";") + ";" + mix, "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out);
    await ffmpegRun(ffmpeg, args);
  }
  return { file: out, seconds: total, frames, width, height, spoken, voiceFailed: failedVoice };
}

/** ffmpeg finden oder (einmal) herunterladen: statische Builds (ffmpeg-static, GPL, mit H.264). */
async function ensureFfmpeg(cacheDir, log) {
  const env = process.env.MYTHOS_FFMPEG || process.env.FFMPEG_PATH;
  if (env && fs.existsSync(env)) return env;
  const exe = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const local = path.join(cacheDir, exe);
  if (fs.existsSync(local)) return local;
  const found = await new Promise((res) => { const p = spawn(exe, ["-version"], { windowsHide: true }); p.on("error", () => res(false)); p.on("close", (c) => res(c === 0)); });
  if (found) return exe;
  const plat = process.platform === "win32" ? "win32" : process.platform === "darwin" ? "darwin" : "linux";
  const arch = process.arch === "arm64" ? "arm64" : process.arch === "ia32" ? "ia32" : "x64";
  const url = "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-" + plat + "-" + arch + ".gz";
  if (log) log("Lade ffmpeg (einmalig, ~30 MB) …");
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok) throw new Error("ffmpeg konnte nicht geladen werden (HTTP " + r.status + ")");
  const bin = Buffer.from(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(local + ".part", bin, { mode: 0o755 });
  fs.renameSync(local + ".part", local);
  return local;
}
