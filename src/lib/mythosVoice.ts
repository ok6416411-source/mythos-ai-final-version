/**
 * Mythos-Stimme. Standard: Gemini-Stimmen über den Server (Function "tts", sehr natürlich).
 * Ist deren Kontingent leer oder man ist nicht angemeldet, spricht die beste Stimme im Gerät
 * (z. B. „Natural“-Stimmen in Edge). Alternativ lokal mit Piper (Open Source, MIT, rhasspy/piper),
 * komplett im Browser (WebAssembly + ONNX); die Stimme wird einmal geladen und gespeichert.
 *
 * Wiedergabe über Web Audio mit Analyser → der Logo-Orb bewegt sich zur echten Stimme.
 */

import { kit, type VoiceLine } from "@/lib/mythosKit";

export type VoiceOption = { id: string; label: string };
export const VOICES: VoiceOption[] = [
  { id: "cloud:90042f762dbf49baa2e7776d011eee6b", label: "Jonas – männlich, ruhig (Mythos-Stimme, empfohlen)" },
  { id: "cloud:c5b66a80d90749fc914c714e793d1a2f", label: "Katrin – weiblich, sanft (Mythos-Stimme)" },
  { id: "cloud:d83fade735f4447698a08986de772c82", label: "Max – männlich, tief (Mythos-Stimme)" },
  { id: "cloud:693f341f13af4242947e174a58b3baaa", label: "Lena – weiblich, sachlich (Mythos-Stimme)" },
  { id: "cloud:88b18e0d81474a0ca08e2ea6f9df5ff4", label: "Mia – weiblich, lebendig (Mythos-Stimme)" },
  { id: "cloud:Charon", label: "Charon – männlich, natürlich" },
  { id: "cloud:Kore", label: "Kore – weiblich, natürlich" },
  { id: "cloud:Puck", label: "Puck – männlich, lebendig" },
  { id: "cloud:Aoede", label: "Aoede – weiblich, warm" },
  { id: "cloud:Fenrir", label: "Fenrir – männlich, kräftig" },
  { id: "de_DE-thorsten-high", label: "Thorsten HD – offline (110 MB Download)" },
  { id: "de_DE-thorsten-medium", label: "Thorsten – offline (60 MB Download)" },
  { id: "de_DE-thorsten_emotional-medium", label: "Thorsten – lebendig, offline" },
  { id: "de_DE-kerstin-low", label: "Kerstin – weiblich, offline" },
  { id: "browser", label: "Stimme des Geräts (ohne Download)" },
];
const DEFAULT_VOICE = VOICES[0].id;
// Neuer Schlüssel: alle bekommen einmal die neue Standard-Stimme statt der alten Piper-Wahl.
const VOICE_KEY = "mythos.voice.v2";
// Muss zur installierten onnxruntime-web-Version passen (package.json).
const ORT_WASM = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/";

export type LoadState = { status: "idle" | "loading" | "ready" | "error"; pct: number };

export function getVoice(): string {
  try { return localStorage.getItem(VOICE_KEY) || DEFAULT_VOICE; } catch { return DEFAULT_VOICE; }
}
/** Name der Gemini-Stimme, wenn eine Server-Stimme gewählt ist. */
export function cloudVoice(): string | null {
  const v = getVoice();
  return v.startsWith("cloud:") ? v.slice(6) : null;
}

// ---------- Server-Stimme (Function "tts") ----------
let cloudDownUntil = 0;
/** Im Gespräch etwas flotter als beim Vorlesen. */
const TALK_SPEED = 1.15;
let slow = 0;
/** Kommt die Server-Stimme nicht in `ms`, spricht die Stimme des Geräts – lieber das als lange Stille. */
function inTime<T>(p: Promise<T | null>, ms: number): Promise<T | null> {
  let t = 0;
  const late = new Promise<null>((r) => { t = window.setTimeout(() => { if (++slow >= 2) { slow = 0; cloudDownUntil = Date.now() + 120_000; } r(null); }, ms); });
  return Promise.race([p.then((x) => { clearTimeout(t); if (x) slow = 0; return x; }), late]);
}
/** Satz über den Server vertonen. null = gerade nicht verfügbar (dann übernimmt die Gerätestimme). */
export async function cloudAudio(text: string, voice = cloudVoice() || "Charon", language?: string): Promise<ArrayBuffer | null> {
  if (Date.now() < cloudDownUntil) return null;
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ text, voice, ...(language ? { language: language.slice(0, 2) } : {}) }),
      signal: AbortSignal.timeout(40_000),
    });
    if (!r.ok) { cloudDownUntil = Date.now() + (r.status === 429 ? 15 * 60_000 : 2 * 60_000); return null; }
    return await r.arrayBuffer();
  } catch {
    cloudDownUntil = Date.now() + 60_000;
    return null;
  }
}

export function setVoice(id: string) {
  try { localStorage.setItem(VOICE_KEY, id); } catch { /* egal */ }
  loaded = null; loadedVoice = "";
  emit({ status: "idle", pct: 0 });
}

/** Datei aus dem Browser-Cache (oder einmal aus dem Netz) als Blob-URL. */
const blobUrls = new Map<string, Promise<string>>();
function cachedBlobUrl(url: string, type?: string): Promise<string> {
  let p = blobUrls.get(url);
  if (!p) {
    p = (async () => {
      let res: Response | undefined;
      let cache: Cache | undefined;
      try { cache = await caches.open("mythos-voice"); res = await cache.match(url); } catch { /* ohne Cache */ }
      if (!res) {
        res = await fetch(url);
        if (!res.ok) throw new Error("Download fehlgeschlagen: " + url);
        try { await cache?.put(url, res.clone()); } catch { /* egal */ }
      }
      const blob = await res.blob();
      return URL.createObjectURL(type ? new Blob([blob], { type }) : blob);
    })();
    p.catch(() => blobUrls.delete(url));
    blobUrls.set(url, p);
  }
  return p;
}

// ---------- Laden der Piper-Stimme (einmal pro Seite, in einem Web Worker) ----------
export type PiperVoice = { predict: (text: string) => Promise<ArrayBuffer> };
let loaded: Promise<PiperVoice> | null = null;
let loadedVoice = "";
let worker: Worker | null = null;
let state: LoadState = { status: "idle", pct: 0 };
const subs = new Set<(s: LoadState) => void>();
function emit(s: LoadState) { state = s; subs.forEach((f) => f(s)); }
export function onLoadState(fn: (s: LoadState) => void) { subs.add(fn); fn(state); return () => { subs.delete(fn); }; }

// Standard-Adressen der Piper-Aussprache-Engine (siehe @mintplex-labs/piper-tts-web fixtures).
const PIPER_WASM_BASE = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";

/** Piper-Stimme laden (oder die laufende Ladung zurückgeben). */
export function loadVoice(): Promise<PiperVoice> | null {
  const voiceId = getVoice();
  if (voiceId === "browser" || voiceId.startsWith("cloud:")) return null;
  if (loaded && loadedVoice === voiceId) return loaded;
  loadedVoice = voiceId;
  worker?.terminate();
  emit({ status: "loading", pct: 0 });
  loaded = (async () => {
    // Die Aussprache-Engine (9 MB) würde sonst bei jedem Satz neu geladen → einmal holen, im Speicher halten.
    const [piperData, piperWasm] = await Promise.all([cachedBlobUrl(PIPER_WASM_BASE + ".data"), cachedBlobUrl(PIPER_WASM_BASE + ".wasm", "application/wasm")]);
    const w = new Worker(new URL("./mythosVoice.worker.ts", import.meta.url), { type: "module" });
    worker = w;
    const pending = new Map<number, { res: (b: ArrayBuffer) => void; rej: (e: Error) => void }>();
    let nextId = 1;
    await new Promise<void>((res, rej) => {
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === "progress") emit({ status: "loading", pct: m.pct });
        else if (m.type === "ready") res();
        else if (m.type === "audio") { pending.get(m.id)?.res(m.wav); pending.delete(m.id); }
        else if (m.type === "error") {
          if (m.id == null) rej(new Error(m.message));
          else { pending.get(m.id)?.rej(new Error(m.message)); pending.delete(m.id); }
        }
      };
      w.onerror = (e) => rej(new Error(e.message || "Worker-Fehler"));
      w.postMessage({ type: "init", voiceId, wasmPaths: { onnxWasm: ORT_WASM, piperData, piperWasm } });
    });
    emit({ status: "ready", pct: 100 });
    return {
      predict: (text: string) => new Promise<ArrayBuffer>((res, rej) => {
        const id = nextId++;
        pending.set(id, { res, rej });
        w.postMessage({ type: "predict", id, text });
      }),
    };
  })().catch((e) => {
    console.error("[voice] Piper konnte nicht geladen werden", e);
    loaded = null;
    emit({ status: "error", pct: 0 });
    throw e;
  });
  return loaded;
}

// ---------- Text vorbereiten ----------
export function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " (Code siehe Chat) ")
    .replace(/<tool>[\s\S]*?<\/tool>/g, " ")
    .replace(/!\[.*?\]\(.*?\)/g, " ")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " Link ")
    .replace(/[#*_`>|~]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 3000);
}
/** In Sätze bzw. kurze Stücke teilen, damit die erste Antwort schnell hörbar ist. */
export function splitSentences(text: string, max = 220): string[] {
  const out: string[] = [];
  let cur = "";
  for (const part of text.split(/(?<=[.!?…:;])\s+/)) {
    if (cur && (cur + " " + part).length > max) { out.push(cur); cur = part; }
    else cur = cur ? cur + " " + part : part;
    while (cur.length > max * 1.5) { const cut = cur.lastIndexOf(" ", max) > 40 ? cur.lastIndexOf(" ", max) : max; out.push(cur.slice(0, cut)); cur = cur.slice(cut).trim(); }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// ---------- Browser-Stimme (Rückfall) ----------
function pickBrowserVoice(lang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const short = lang.slice(0, 2).toLowerCase();
  const pool = voices.filter((v) => v.lang?.toLowerCase().startsWith(short));
  for (const n of ["natural", "neural", "online", "google deutsch", "google", "premium", "enhanced", "anna", "katja", "conrad"]) {
    const hit = pool.find((v) => v.name.toLowerCase().includes(n));
    if (hit) return hit;
  }
  return pool.find((v) => !v.localService) ?? pool[0] ?? null;
}

// ---------- Fertige kurze Sätze und Tempo ----------
const clips = new Map<string, Promise<AudioBuffer | null>>();
function clip(ctx: AudioContext, voice: string, l: VoiceLine): Promise<AudioBuffer | null> {
  const path = kit.voiceClipPath(voice, l);
  let p = clips.get(path);
  if (!p) {
    p = fetch(path).then((r) => (r.ok && /audio|octet/.test(r.headers.get("content-type") || "") ? r.arrayBuffer() : null)).then((b) => (b ? ctx.decodeAudioData(b) : null)).catch(() => null);
    clips.set(path, p);
    p.then((x) => { if (!x) clips.delete(path); });
  }
  return p;
}
/** Schneller sprechen, ohne dass die Stimme höher wird. */
function faster(ctx: AudioContext, b: AudioBuffer, speed: number): AudioBuffer {
  const pcm = kit.stretch(b.getChannelData(0), b.sampleRate, speed);
  const out = ctx.createBuffer(1, pcm.length, b.sampleRate);
  out.getChannelData(0).set(pcm);
  return out;
}

// ---------- Sprecher ----------
type SpeakOpts = { lang?: string; onStart?: () => void; onEnd?: () => void; /** Alles bisher Geschriebene ist gesagt, es kommt noch mehr. */ onWait?: () => void };

/**
 * Spricht Text mit Piper (Satz für Satz, der nächste Satz wird schon berechnet während der
 * aktuelle läuft). `level()` liefert die aktuelle Lautstärke 0..1 für Animationen.
 */
export class MythosSpeaker {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private data = new Uint8Array(256);
  private token = 0;
  private fakeUntil = 0;
  private streamWake: (() => void) | null = null;
  private spoken = "";
  private ready: { text: string; voice: string; b: AudioBuffer } | null = null;
  /** Erste Antwort im Gespräch: länger auf die Mythos-Stimme warten („Einen Moment bitte“ läuft schon). */
  patient = false;
  private sounding = false;
  private quietAt = 0;
  private hush() { if (this.sounding) { this.sounding = false; this.quietAt = Date.now(); } }
  /** Mythos ist gerade oder war eben noch zu hören (die Erkennung hinkt etwas nach). */
  get echoing() { return this.sounding || Date.now() - this.quietAt < 1500; }
  /** Was zuletzt laut gesagt wurde, solange es noch als Echo ankommen kann. */
  echo() { return this.echoing ? this.spoken : ""; }

  private audio() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.6;
      this.analyser.connect(this.ctx.destination);
      this.data = new Uint8Array(this.analyser.fftSize);
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** Muss einmal in einem Klick-Handler aufgerufen werden (Autoplay-Regeln der Browser). */
  unlock() { try { this.audio(); } catch { /* egal */ } }

  /** Kurze feste Sätze und das Datum schon laden, damit sie im Gespräch sofort da sind. */
  warm(lang: string) {
    const voice = cloudVoice();
    if (!voice) return;
    for (const k of ["first", "hello", "web", "coder", "order", "wait"] as const) void clip(this.audio(), voice, kit.voiceClip(k, lang));
    const text = kit.voiceDate(lang);
    void cloudAudio(text, voice, lang).then((ab) => (ab ? this.audio().decodeAudioData(ab) : null)).then((b) => { this.ready = b ? { text, voice, b } : null; }).catch(() => {});
  }

  /** Lautstärke der Stimme 0..1 (bei der Browser-Stimme angenähert). */
  level(): number {
    if (this.analyser && this.source) {
      this.analyser.getByteTimeDomainData(this.data);
      let sum = 0;
      for (let i = 0; i < this.data.length; i++) { const v = (this.data[i] - 128) / 128; sum += v * v; }
      return Math.min(1, Math.sqrt(sum / this.data.length) * 3.2);
    }
    if (Date.now() < this.fakeUntil) { const t = Date.now() / 1000; return 0.35 + 0.3 * Math.abs(Math.sin(t * 7.3)) * Math.abs(Math.sin(t * 2.1 + 1)); }
    return 0;
  }

  stop() {
    this.hush();
    this.token++;
    this.streamWake?.(); this.streamWake = null;
    try { this.source?.stop(); } catch { /* schon aus */ }
    this.source = null; this.fakeUntil = 0;
    try { window.speechSynthesis?.cancel(); } catch { /* egal */ }
  }

  async speak(raw: string, opts: SpeakOpts = {}) {
    this.stop();
    const my = ++this.token;
    const text = cleanForSpeech(raw);
    if (!text) { opts.onEnd?.(); return; }
    const cloud = cloudVoice();
    const session = cloud ? null : loadVoice();
    // Piper noch nicht fertig geladen (erstes Mal) → Gerätestimme, Piper lädt im Hintergrund weiter.
    const ready = session && state.status === "ready" ? await session.catch(() => null) : null;
    if (my !== this.token) return;
    if (!cloud && !ready) return this.speakBrowser(splitSentences(text), opts, my);

    // Satz-Pipeline: nächster Satz wird berechnet, während der aktuelle läuft.
    // Server-Stimme in größeren Stücken (weniger Anfragen, natürlichere Betonung).
    const ctx = this.audio();
    const sentences = splitSentences(text, cloud ? 420 : 220);
    const synth = (s: string) => (cloud ? cloudAudio(s, cloud) : ready!.predict(s))
      .then((ab) => (ab ? ctx.decodeAudioData(ab) : null)).catch(() => null);
    const lang = opts.lang || "de-DE";
    let started = false;
    const begin = () => { if (!started) { started = true; opts.onStart?.(); } };
    let next = synth(sentences[0]);
    for (let i = 0; i < sentences.length; i++) {
      const buf = await next;
      if (my !== this.token) return;
      if (i + 1 < sentences.length) next = synth(sentences[i + 1]);
      if (buf) {
        begin();
        await new Promise<void>((res) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(this.analyser as AnalyserNode);
          src.onended = () => res();
          this.source = src;
          src.start();
        });
        this.source = null;
      } else {
        await this.sayBrowser(sentences[i], lang, my, begin);
      }
      if (my !== this.token) return;
    }
    this.source = null; this.fakeUntil = 0;
    if (my === this.token) opts.onEnd?.();
  }

  /**
   * Spricht eine Antwort, während sie noch entsteht (Live-Anruf): Jeder fertige Satz wird sofort
   * vorgelesen, statt auf die ganze Antwort zu warten. `push` bekommt neue Textstücke, `end` schließt ab.
   * `onEnd` kommt erst, wenn alles gesagt ist (nicht nach `stop()`).
   */
  stream(opts: SpeakOpts = {}) {
    this.stop();
    if (!this.echoing) this.spoken = "";
    const my = ++this.token;
    const queue: { text: string; buf?: Promise<AudioBuffer | null> }[] = [];
    let natural = false;
    let raw = "", done = 0, ended = false, started = false, device = false; // started = es war schon etwas zu hören
    const wake = () => { const w = this.streamWake; this.streamWake = null; w?.(); };
    const cut = (final: boolean) => {
      const rest = raw.slice(done);
      const fences = rest.split("```").length - 1;
      if (!final && fences % 2) return; // Code-Block noch offen
      let end = rest.length;
      if (!final) {
        // Nur nach dem letzten geschlossenen Code-Block nach Satzenden suchen.
        const from = fences ? rest.lastIndexOf("```") + 3 : 0;
        let last = -1;
        for (const m of rest.slice(from).matchAll(/[.!?…:;](?=\s)|\n/g)) last = from + (m.index ?? 0) + m[0].length;
        // Langer erster Satz: schon beim ersten Komma anfangen zu sprechen.
        if (last < 0 && !done && !fences && rest.length > 60) { const k = rest.slice(30).search(/[,–]\s/); if (k >= 0) last = 31 + k; }
        if (last < 0) return;
        end = last;
      }
      const piece = cleanForSpeech(rest.slice(0, end));
      done += end;
      if (piece) { for (const s of splitSentences(piece)) queue.push({ text: s }); wake(); }
    };
    const piper = () => (state.status === "ready" ? loaded : null);
    const cloud = cloudVoice();
    const synth = (item: { text: string; buf?: Promise<AudioBuffer | null> }) => {
      if (device) return undefined;
      if (cloud && !item.buf && this.ready?.text === item.text && this.ready.voice === cloud) item.buf = Promise.resolve(this.ready.b);
      if (cloud && !item.buf) {
        const ctx = this.audio();
        item.buf = cloudAudio(item.text, cloud, opts.lang).then((ab) => (ab ? ctx.decodeAudioData(ab) : null)).catch(() => null);
        return item.buf;
      }
      const p = piper();
      if (p && !item.buf) {
        const ctx = this.audio();
        item.buf = p.then((v) => v.predict(item.text)).then((ab) => ctx.decodeAudioData(ab)).catch(() => null);
      }
      return item.buf;
    };
    (async () => {
      loadVoice()?.catch(() => {});
      while (my === this.token) {
        if (!queue.length) {
          if (ended) break;
          if (started) opts.onWait?.();
          await new Promise<void>((r) => { this.streamWake = r; });
          continue;
        }
        const item = queue[0];
        const bufP = synth(item);
        if (queue[1]) synth(queue[1]); // nächsten Satz schon berechnen
        const buf = bufP ? await (cloud ? inTime(bufP, this.patient ? 15_000 : natural ? 8000 : 3000) : bufP) : null;
        if (my !== this.token) return;
        if (!buf && cloud) device = true; // Rest der Antwort in derselben Stimme
        queue.shift();
        this.spoken = (this.spoken + " " + item.text).slice(-600);
        this.sounding = true;
        if (buf) {
          natural = started = true;
          opts.onStart?.();
          const ctx = this.audio();
          await new Promise<void>((res) => {
            const src = ctx.createBufferSource();
            src.buffer = faster(ctx, buf, TALK_SPEED); src.connect(this.analyser as AnalyserNode);
            src.onended = () => res();
            this.source = src; src.start();
          });
          this.source = null;
        } else {
          await this.sayBrowser(item.text, opts.lang || "de-DE", my, () => opts.onStart?.());
        }
        if (my !== this.token) return;
        this.hush();
      }
      if (my === this.token) { this.fakeUntil = 0; this.patient = false; opts.onEnd?.(); }
    })();
    return {
      /** Fester kurzer Satz aus der fertigen Aufnahme: kommt ohne Warten. Folgt noch eine Antwort (nicht `alone`), nur wenn die auch in dieser Stimme kommt. */
      line: (l: VoiceLine, alone = false) => {
        if (my !== this.token || ended) return;
        queue.push({ text: l.say, buf: l.key && cloud && (alone || Date.now() >= cloudDownUntil) ? clip(this.audio(), cloud, l) : undefined }); wake();
      },
      push: (t: string) => { if (my !== this.token || ended) return; raw += t; cut(false); },
      end: () => { if (my !== this.token || ended) return; cut(true); ended = true; wake(); },
    };
  }

  /** Ein Satz mit der Browser-Stimme, als Promise (mit Sicherheits-Timeout, falls `onend` ausbleibt). */
  private sayBrowser(text: string, lang: string, my: number, onStart: () => void) {
    return new Promise<void>((res) => {
      if (!("speechSynthesis" in window)) return res();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang; u.rate = 1.02;
      const v = pickBrowserVoice(lang); if (v) u.voice = v;
      const timer = window.setTimeout(() => finish(), 4000 + text.length * 110);
      const finish = () => { window.clearTimeout(timer); this.fakeUntil = 0; res(); };
      u.onstart = () => { if (my !== this.token) return; this.fakeUntil = Date.now() + 60000; onStart(); };
      u.onend = finish; u.onerror = finish;
      window.speechSynthesis.speak(u);
    });
  }

  private speakBrowser(sentences: string[], opts: SpeakOpts, my: number) {
    if (!("speechSynthesis" in window)) { opts.onEnd?.(); return; }
    const lang = opts.lang || "de-DE";
    const v = pickBrowserVoice(lang);
    sentences.forEach((s, i) => {
      const u = new SpeechSynthesisUtterance(s);
      u.lang = lang; u.rate = 1.02; u.pitch = 1.0;
      if (v) u.voice = v;
      u.onstart = () => { if (my !== this.token) return; this.fakeUntil = Date.now() + 60000; if (i === 0) opts.onStart?.(); };
      const done = () => { if (i === sentences.length - 1 && my === this.token) { this.fakeUntil = 0; opts.onEnd?.(); } };
      u.onend = done; u.onerror = done;
      window.speechSynthesis.speak(u);
    });
  }
}

/** Gemeinsamer Sprecher für die ganze Seite. */
export const speaker = new MythosSpeaker();
