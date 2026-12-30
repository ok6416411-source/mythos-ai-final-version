// Mythos Code – Sprachmodus der App.
// Stimme: Standard sind die natürlichen Gemini-Stimmen über den Mythos-Server (Function "tts", braucht Anmeldung).
// Ist deren Kontingent leer, spricht die beste Windows-Stimme. Offline: Piper (Open Source, MIT) im Worker tts-worker.js. Erkennung: Whisper (Open Source) im Worker stt-worker.js.
// Beides läuft lokal; Modelle werden beim ersten Mal geladen und danach im Browser-Speicher gehalten.
// Die Worker werden aus src/lib/mythosVoice.worker.ts und src/lib/mythosStt.worker.ts gebündelt (npm run build:app-voice).
(function () {
  // Müssen zu den gebündelten Versionen passen (package.json / @huggingface/transformers).
  const ORT_TTS = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/";
  const ORT_STT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.26.0-dev.20260416-b7804b056c/dist/";
  const PIPER_WASM = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";

  const VOICES = [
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
    { id: "de_DE-thorsten-high", label: "Thorsten HD – offline" },
    { id: "de_DE-thorsten-medium", label: "Thorsten – offline" },
    { id: "de_DE-thorsten_emotional-medium", label: "Thorsten – lebendig, offline" },
    { id: "de_DE-kerstin-low", label: "Kerstin – weiblich, offline" },
    { id: "system", label: "Windows-Stimme (ohne Download)" },
  ];
  // Server-Stimme: Adresse und Mythos-Schlüssel setzt renderer.js (MythosVoice.cloud).
  const cloud = { url: "", key: "", site: "" };
  let cloudDownUntil = 0;
  // Zu spät ist wie gar nicht: Kommt die Server-Stimme nicht in `ms`, spricht sofort die Windows-Stimme.
  let slow = 0;
  function inTime(p, ms) {
    let t; const late = new Promise((r) => { t = setTimeout(() => { if (++slow >= 2) { slow = 0; cloudDownUntil = Date.now() + 120000; } r(null); }, ms); });
    return Promise.race([p.then((x) => { clearTimeout(t); if (x) slow = 0; return x; }), late]);
  }
  // Fertig aufgenommene kurze Sätze („Moment, ich schau kurz nach“): kommen ohne Warten in derselben Stimme.
  const clips = new Map();
  function clip(voice, line) {
    const url = cloud.site + kit.voiceClipPath(voice, line);
    if (!clips.has(url)) clips.set(url, new Promise((res) => {
      const a = new Audio(); a.preload = "auto"; const t = setTimeout(() => res(null), 6000);
      a.oncanplaythrough = () => { clearTimeout(t); res(a); }; a.onerror = () => { clearTimeout(t); clips.delete(url); res(null); };
      a.src = url; a.playbackRate = TALK_SPEED;
    }));
    return clips.get(url);
  }
  const kit = window.MythosKit, TALK_SPEED = 1.15;
  /** Im Gespräch etwas flotter, ohne dass die Stimme höher wird. */
  function faster(ctx, b) {
    const pcm = kit.stretch(b.getChannelData(0), b.sampleRate, TALK_SPEED), out = ctx.createBuffer(1, pcm.length, b.sampleRate);
    out.getChannelData(0).set(pcm); return out;
  }
  async function cloudAudio(text, voice, language) {
    if (!cloud.url || !cloud.key || Date.now() < cloudDownUntil) return null;
    try {
      const r = await fetch(cloud.url, {
        method: "POST", signal: AbortSignal.timeout(40000),
        headers: { "content-type": "application/json", "x-api-key": cloud.key },
        body: JSON.stringify(language ? { text, voice, language } : { text, voice }),
      });
      if (!r.ok) { cloudDownUntil = Date.now() + (r.status === 429 ? 15 * 60000 : 2 * 60000); return null; }
      return await r.arrayBuffer();
    } catch (e) { cloudDownUntil = Date.now() + 60000; return null; }
  }

  // Große Dateien einmal holen, im Cache ablegen und als Blob-URL weitergeben.
  const blobUrls = new Map();
  function cachedBlobUrl(url, type) {
    if (!blobUrls.has(url)) {
      const p = (async () => {
        let cache, res;
        try { cache = await caches.open("mythos-voice"); res = await cache.match(url); } catch (e) { /* ohne Cache */ }
        if (!res) {
          res = await fetch(url);
          if (!res.ok) throw new Error("Download fehlgeschlagen: " + url);
          try { await cache.put(url, res.clone()); } catch (e) { /* egal */ }
        }
        const blob = await res.blob();
        return URL.createObjectURL(type ? new Blob([blob], { type }) : blob);
      })();
      p.catch(() => blobUrls.delete(url));
      blobUrls.set(url, p);
    }
    return blobUrls.get(url);
  }

  // ---------- Text vorbereiten ----------
  function cleanForSpeech(text) {
    return String(text)
      .replace(/```[\s\S]*?```/g, " (Code siehe Chat) ")
      .replace(/<(tool_call|tool_use|tool)(?:\s[^>]*)?>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
      .replace(/\[(.*?)\]\(.*?\)/g, "$1")
      .replace(/https?:\/\/\S+/g, " Link ")
      .replace(/ZIEL ERREICHT/g, "")
      .replace(/[#*_`>|~]/g, "")
      .replace(/^\s*[-•]\s+/gm, "")
      .replace(/\s+/g, " ").trim().slice(0, 3000);
  }
  function splitSentences(text, max) {
    max = max || 220;
    const out = []; let cur = "";
    for (const part of text.split(/(?<=[.!?…:;])\s+/)) {
      if (cur && (cur + " " + part).length > max) { out.push(cur); cur = part; } else cur = cur ? cur + " " + part : part;
      while (cur.length > max * 1.5) { const i = cur.lastIndexOf(" ", max) > 40 ? cur.lastIndexOf(" ", max) : max; out.push(cur.slice(0, i)); cur = cur.slice(i).trim(); }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  // ---------- Worker-Hilfe ----------
  function workerClient(file, onEvent) {
    const w = new Worker(file);
    const pending = new Map(); let id = 1;
    let readyRes, readyRej;
    const ready = new Promise((res, rej) => { readyRes = res; readyRej = rej; });
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === "ready") readyRes();
      else if (m.type === "error" && m.id == null) readyRej(new Error(m.message));
      else if (m.id != null && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.type === "error" ? p.rej(new Error(m.message)) : p.res(m); }
      else if (onEvent) onEvent(m);
    };
    w.onerror = (e) => readyRej(new Error(e.message || "Worker-Fehler"));
    return {
      ready, terminate: () => w.terminate(),
      init: (msg) => w.postMessage(msg),
      request: (msg, transfer) => new Promise((res, rej) => { const i = id++; pending.set(i, { res, rej }); w.postMessage(Object.assign({ id: i }, msg), transfer || []); }),
    };
  }

  // ---------- Stimme (Piper) ----------
  let ttsClient = null, ttsVoice = "", ttsState = { status: "idle", pct: 0 };
  const ttsSubs = new Set();
  const setTts = (s) => { ttsState = s; ttsSubs.forEach((f) => f(s)); };
  function loadTts(voiceId) {
    if (voiceId === "system" || /^cloud:/.test(voiceId)) return null;
    if (ttsClient && ttsVoice === voiceId) return ttsClient;
    if (ttsClient) ttsClient.terminate();
    ttsVoice = voiceId; setTts({ status: "loading", pct: 0 });
    const c = workerClient("tts-worker.js", (m) => { if (m.type === "progress") setTts({ status: "loading", pct: m.pct }); });
    ttsClient = c;
    Promise.all([cachedBlobUrl(PIPER_WASM + ".data"), cachedBlobUrl(PIPER_WASM + ".wasm", "application/wasm")])
      .then(([piperData, piperWasm]) => c.init({ type: "init", voiceId, wasmPaths: { onnxWasm: ORT_TTS, piperData, piperWasm } }))
      .catch((e) => setTts({ status: "error", pct: 0, error: e.message }));
    c.ready.then(() => { if (ttsClient === c) setTts({ status: "ready", pct: 100 }); }, (e) => { if (ttsClient === c) { ttsClient = null; setTts({ status: "error", pct: 0, error: e.message }); } });
    return c;
  }

  class Speaker {
    constructor() { this.ctx = null; this.analyser = null; this.source = null; this.token = 0; this.fakeUntil = 0; this.voice = VOICES[0].id; this.spoken = ""; this.patient = false; this.ready = null; }
    /** Feste Sätze und das Datum schon laden, damit sie im Gespräch sofort da sind. */
    warm(lang) {
      const v = /^cloud:/.test(this.voice) ? this.voice.slice(6) : ""; if (!v) return;
      if (cloud.site) ["first", "hello", "web", "coder", "order", "wait"].forEach((k) => clip(v, kit.voiceClip(k, lang)));
      const text = kit.voiceDate(lang);
      cloudAudio(text, v, lang).then((ab) => (ab ? this.audio().decodeAudioData(ab) : null)).then((b) => { this.ready = b ? { text, voice: v, b } : null; }).catch(() => {});
    }
    audio() {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = 0.6;
        this.analyser.connect(this.ctx.destination);
        this.data = new Uint8Array(this.analyser.fftSize);
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    setVoice(id) { this.voice = id; loadTts(id); }
    prepare() { try { this.audio(); } catch (e) { /* egal */ } loadTts(this.voice); }
    level() {
      if (this.source && this.analyser) {
        this.analyser.getByteTimeDomainData(this.data);
        let sum = 0; for (let i = 0; i < this.data.length; i++) { const v = (this.data[i] - 128) / 128; sum += v * v; }
        return Math.min(1, Math.sqrt(sum / this.data.length) * 3.2);
      }
      if (Date.now() < this.fakeUntil) { const t = Date.now() / 1000; return 0.35 + 0.3 * Math.abs(Math.sin(t * 7.3)) * Math.abs(Math.sin(t * 2.1 + 1)); }
      return 0;
    }
    stop() { this.token++; if (this.el) { this.el.pause(); this.el.onended && this.el.onended(); } try { this.source && this.source.stop(); } catch (e) { /* aus */ } this.source = null; this.fakeUntil = 0; try { speechSynthesis.cancel(); } catch (e) { /* egal */ } }
    async speak(raw, opts) {
      opts = opts || {};
      this.stop();
      const my = ++this.token;
      const text = cleanForSpeech(raw);
      if (!text) { opts.onEnd && opts.onEnd(); return; }
      const cloudVoice = /^cloud:/.test(this.voice) ? this.voice.slice(6) : "";
      const parts = splitSentences(text, cloudVoice ? 420 : 220);
      const c = loadTts(this.voice);
      if (!cloudVoice && (!c || ttsState.status !== "ready")) return this.speakSystem(parts, opts, my);
      const ctx = this.audio();
      const synth = (s) => (cloudVoice ? cloudAudio(s, cloudVoice) : c.request({ type: "predict", text: s }).then((m) => m.wav))
        .then((ab) => (ab ? ctx.decodeAudioData(ab) : null)).catch(() => null);
      let next = synth(parts[0]), started = false;
      const begin = () => { if (!started) { started = true; opts.onStart && opts.onStart(); } };
      for (let i = 0; i < parts.length; i++) {
        const buf = await next;
        if (my !== this.token) return;
        if (i + 1 < parts.length) next = synth(parts[i + 1]);
        if (buf) {
          begin();
          await new Promise((res) => { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(this.analyser); s.onended = res; this.source = s; s.start(); });
          this.source = null;
        } else {
          // Server-Stimme gerade nicht da: diesen Teil spricht die Windows-Stimme.
          await this.saySystem(parts[i], my, begin);
        }
        if (my !== this.token) return;
      }
      this.source = null; this.fakeUntil = 0;
      if (my === this.token) opts.onEnd && opts.onEnd();
    }
    /** Antwort vorlesen, während sie noch geschrieben wird: jeder fertige Satz sofort. */
    stream(opts) {
      opts = opts || {}; this.stop(); this.spoken = "";
      let natural = false;
      const my = ++this.token, queue = []; let raw = "", done = 0, ended = false, started = false, wake = null, system = false;
      const go = () => { const w = wake; wake = null; w && w(); };
      const cloudVoice = /^cloud:/.test(this.voice) ? this.voice.slice(6) : "";
      const cut = (final) => {
        const rest = raw.slice(done); let end = rest.length;
        if (!final) { end = -1; for (const m of rest.matchAll(/[.!?…:;](?=\s)|\n/g)) end = m.index + m[0].length; if (end < 0 && !done && rest.length > 60) { const k = rest.slice(30).search(/[,–]\s/); if (k >= 0) end = 31 + k; } if (end < 0) return; }
        const piece = cleanForSpeech(rest.slice(0, end)); done += end;
        if (piece) { splitSentences(piece).forEach((t) => queue.push({ text: t })); go(); }
      };
      const begin = () => { started = true; opts.onStart && opts.onStart(); };
      const synth = (it) => {
        if (it.buf || system) return it.buf;
        if (cloudVoice && this.ready && this.ready.text === it.text && this.ready.voice === cloudVoice) return (it.buf = Promise.resolve(this.ready.b));
        const c = cloudVoice ? null : loadTts(this.voice), ctx = this.audio();
        if (cloudVoice) it.buf = cloudAudio(it.text, cloudVoice, opts.lang).then((ab) => (ab ? ctx.decodeAudioData(ab) : null)).catch(() => null);
        else if (c && ttsState.status === "ready") it.buf = c.request({ type: "predict", text: it.text }).then((m) => ctx.decodeAudioData(m.wav)).catch(() => null);
        return it.buf;
      };
      (async () => {
        while (my === this.token) {
          if (!queue.length) { if (ended) break; if (started) opts.onWait && opts.onWait(); await new Promise((r) => { wake = r; setTimeout(go, 400); }); continue; }
          const it = queue[0];
          if (it.line) {
            const a = cloudVoice && !system && it.line.key && cloud.site && (it.alone || Date.now() >= cloudDownUntil) ? await clip(cloudVoice, it.line) : null;
            if (my !== this.token) return;
            if (a) {
              queue.shift(); this.spoken += " " + it.text; natural = true; begin(); this.fakeUntil = Date.now() + 60000;
              await new Promise((res) => { this.el = a; a.onended = res; a.currentTime = 0; a.play().catch(res); });
              this.el = null; this.fakeUntil = 0; continue;
            }
          }
          const p = synth(it); if (queue[1]) synth(queue[1]);
          // Klang Mythos schon natürlich, lieber kurz warten als mitten im Satz zur Computerstimme wechseln.
          let buf = p && !system ? await (cloudVoice ? inTime(p, this.patient ? 15000 : natural ? 8000 : 3000) : p) : null;
          if (my !== this.token) return;
          queue.shift(); this.spoken += " " + it.text;
          if (buf) {
            natural = true; buf = faster(this.audio(), buf); begin();
            await new Promise((res) => { const s = this.audio().createBufferSource(); s.buffer = buf; s.connect(this.analyser); s.onended = res; this.source = s; s.start(); });
            this.source = null;
          } else { system = true; await this.saySystem(it.text, my, begin, opts.lang); }
        }
        if (my === this.token) { this.fakeUntil = 0; this.patient = false; opts.onEnd && opts.onEnd(); }
      })();
      return { line: (l, alone) => { if (my === this.token && !ended) { queue.push({ text: l.say, line: l, alone }); go(); } }, push: (t) => { if (my === this.token && !ended) { raw += t; cut(false); } }, end: () => { if (my === this.token && !ended) { cut(true); ended = true; go(); } } };
    }
    systemVoice(lang) {
      const voices = speechSynthesis.getVoices().filter((v) => v.lang.slice(0, 2).toLowerCase() === (lang || "de"));
      return voices.find((x) => /natural|neural|online/i.test(x.name)) || voices[0];
    }
    saySystem(text, my, onStart, lang) {
      return new Promise((res) => {
        const u = new SpeechSynthesisUtterance(text); u.lang = kit.voiceLocale(lang || "de"); if (lang) u.rate = 1.12;
        const v = this.systemVoice(lang); if (v) u.voice = v;
        const timer = setTimeout(() => finish(), 4000 + text.length * 110);
        const finish = () => { clearTimeout(timer); this.fakeUntil = 0; res(); };
        u.onstart = () => { if (my !== this.token) return; this.fakeUntil = Date.now() + 60000; onStart(); };
        u.onend = finish; u.onerror = finish;
        speechSynthesis.speak(u);
      });
    }
    speakSystem(parts, opts, my) {
      const v = this.systemVoice();
      parts.forEach((s, i) => {
        const u = new SpeechSynthesisUtterance(s); u.lang = "de-DE"; if (v) u.voice = v;
        u.onstart = () => { if (my !== this.token) return; this.fakeUntil = Date.now() + 60000; if (i === 0 && opts.onStart) opts.onStart(); };
        const done = () => { if (i === parts.length - 1 && my === this.token) { this.fakeUntil = 0; opts.onEnd && opts.onEnd(); } };
        u.onend = done; u.onerror = done;
        speechSynthesis.speak(u);
      });
    }
  }

  // ---------- Erkennung (Whisper) ----------
  let sttClient = null, sttState = { status: "idle", pct: 0, engine: "" };
  const sttSubs = new Set();
  const setStt = (s) => { sttState = Object.assign({}, sttState, s); sttSubs.forEach((f) => f(sttState)); };
  function startStt(model, dtype, device) {
    const files = {};
    const c = workerClient("stt-worker.js", (m) => {
      if (m.type !== "progress") return;
      files[m.file] = m.pct;
      const v = Object.values(files); setStt({ status: "loading", pct: Math.round(v.reduce((a, b) => a + b, 0) / v.length) });
    });
    c.init({ type: "init", model, dtype, device, ortWasm: ORT_STT });
    return c;
  }
  function loadStt() {
    if (sttClient) return sttClient;
    setStt({ status: "loading", pct: 0 });
    // Grafikkarte (WebGPU): Whisper Small, sehr genau und schnell. Sonst Whisper Base auf dem Prozessor.
    const p = (async () => {
      if (navigator.gpu) {
        try {
          const adapter = await navigator.gpu.requestAdapter();
          if (adapter) {
            const c = startStt("onnx-community/whisper-small", { encoder_model: "fp32", decoder_model_merged: "q4" }, "webgpu");
            await c.ready; setStt({ status: "ready", pct: 100, engine: "Whisper Small (Grafikkarte)" }); return c;
          }
        } catch (e) { console.warn("[voice] WebGPU nicht nutzbar, nehme CPU", e); }
      }
      const c = startStt("onnx-community/whisper-base", "q4", "wasm");
      await c.ready; setStt({ status: "ready", pct: 100, engine: "Whisper Base (Prozessor)" }); return c;
    })();
    p.catch((e) => { sttClient = null; setStt({ status: "error", pct: 0, error: e.message }); });
    sttClient = p;
    return p;
  }
  // Server-Erkennung (Funktion „stt“): sofort bereit, kein Download. Whisper lokal nur als Ersatz.
  let server = null, serverDownUntil = 0;
  function setServer(fnBase, key) { server = fnBase && key ? { fn: fnBase, key } : null; }
  function wavBase64(pcm) {
    const out = new Uint8Array(44 + pcm.length * 2), v = new DataView(out.buffer);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) out[o + i] = t.charCodeAt(i); };
    str(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) { const x = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    let bin = ""; for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function serverText(pcm, lang) {
    if (!server || Date.now() < serverDownUntil) return null;
    try {
      const r = await fetch(server.fn + "/stt", { method: "POST", headers: { "content-type": "application/json", "x-api-key": server.key }, body: JSON.stringify({ audio: wavBase64(pcm), lang: lang || "de" }), signal: AbortSignal.timeout(20000) });
      if (r.ok) { const j = await r.json(); if (typeof j.text === "string") return j.text.trim(); }
    } catch (e) { /* Ersatz unten */ }
    serverDownUntil = Date.now() + 60000;
    return null;
  }
  const WHISPER = { de: "german", en: "english", es: "spanish", fr: "french", it: "italian", tr: "turkish", pt: "portuguese", pl: "polish", ru: "russian", ar: "arabic", nl: "dutch" };
  /** localOnly: Weckwort „Hey Mythos“ bleibt auf dem PC (es wird nicht ständig Ton an den Server geschickt). */
  async function transcribe(pcm, localOnly, lang) {
    const fast = localOnly ? null : await serverText(pcm, lang);
    if (fast != null) return fast;
    const c = await loadStt();
    const m = await c.request({ type: "transcribe", audio: pcm, language: WHISPER[lang] || "german" }, [pcm.buffer]);
    return (m.text || "").trim();
  }

  // ---------- Aufnahme mit Sprach-Erkennung (Pause = fertig) ----------
  // Zum Dazwischenreden, während Mythos spricht: learnMs (Restecho lernen), höhere minRms/noiseMult
  // und minLoudMs (so lange muss es laut sein), damit die eigene Stimme aus dem Lautsprecher nicht zählt.
  async function record(opts) {
    const learnMs = opts.learnMs || 0, minRms = opts.minRms || 0.018, mult = opts.noiseMult || 2, needMs = opts.minLoudMs || 0;
    let loudMs = 0;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    const ctx = new AudioContext({ sampleRate: 16000 });
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    const chunks = []; let level = 0, heard = false, lastLoud = 0, startedAt = Date.now(), done = false, noise = 0.01;
    const finish = (cancel) => {
      if (done) return; done = true;
      try { proc.disconnect(); src.disconnect(); } catch (e) { /* egal */ }
      stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {});
      if (cancel || !heard) return opts.onDone(null);
      const len = chunks.reduce((a, c) => a + c.length, 0), pcm = new Float32Array(len);
      let o = 0; chunks.forEach((c) => { pcm.set(c, o); o += c.length; });
      opts.onDone(pcm);
    };
    proc.onaudioprocess = (e) => {
      if (done) return;
      const d = e.inputBuffer.getChannelData(0);
      let sum = 0; for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
      const rms = Math.sqrt(sum / d.length);
      level = Math.min(1, rms * 12);
      const now = Date.now();
      if (now - startedAt < Math.max(400, learnMs)) noise = Math.max(noise, rms * 1.5); // Grundrauschen der ersten Zeit
      // Wer sofort losredet, wurde sonst selbst für Rauschen gehalten und mitten im Satz abgeschnitten.
      else if (!learnMs && rms * 1.5 < noise) noise = Math.max(0.005, noise * 0.7 + rms * 0.45);
      const loud = now - startedAt >= learnMs && rms > Math.max(minRms, noise * mult);
      const frameMs = (d.length / ctx.sampleRate) * 1000;
      if (loud) { lastLoud = now; loudMs += frameMs; if (!heard && loudMs >= needMs) { heard = true; opts.onSpeech && opts.onSpeech(); } }
      else if (!heard) loudMs = Math.max(0, loudMs - frameMs / 2);
      if (heard || loudMs > 0) chunks.push(new Float32Array(d));
      else { chunks.length = 0; chunks.push(new Float32Array(d)); } // kurzen Vorlauf behalten
      if (heard && now - lastLoud > (opts.silenceMs || 750)) finish();
      if (now - startedAt > (opts.maxMs || 60000)) finish();
    };
    src.connect(proc); proc.connect(ctx.destination);
    return { level: () => level, stop: () => finish(false), cancel: () => finish(true) };
  }

  // ---------- „Hey Mythos“: lokal zuhören, nur bei Gesprochenem kurz erkennen ----------
  // Kein eigenes Weckwort-Modell: Sprachabschnitte werden lokal mit Whisper erkannt und
  // auf „Hey Mythos …“ geprüft. Nichts verlässt den PC, bis das Weckwort gefallen ist.
  // Whisper schreibt „Hey Mythos“ mal als „Hey Mythos“, „Hallo Mitos“, „Myth OS“ oder „Heimitus“.
  // Deshalb lautlich vereinfachen und höchstens einen Laut Abweichung zu „mitos“ erlauben.
  const sound = (w) => w.toLowerCase().replace(/[^a-zäöüß]/g, "").replace(/th/g, "t").replace(/[yü]/g, "i").replace(/ey|ei/g, "ai");
  const GREET = /^(hallo|okay|okai|ok|hai|hi|he|hej|ai)$/;
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  /** Rest des Satzes nach „Hey Mythos“ ("" wenn nur das Weckwort) oder null. */
  function matchWake(text) {
    const words = String(text).trim().split(/\s+/).filter(Boolean);
    const start = words.length && GREET.test(sound(words[0])) ? 1 : 0;
    for (let take = 1; take <= 2; take++) { // Name kann getrennt sein: „Myth OS“
      const joined = words.slice(start, start + take).map(sound).join("");
      const variants = [joined];
      if (start === 0) variants.push(joined.replace(/^(hallo|okay|ok|hai|hi|he)/, "")); // zusammengezogen: „Heimitus“
      if (variants.some((v) => v.length >= 4 && lev(v, "mitos") <= 1)) return words.slice(start + take).join(" ").replace(/^[,.!?:\s]+/, "");
    }
    return null;
  }
  function wakeListener(opts) {
    let active = true, rec = null;
    const loop = async () => {
      while (active) {
        const pcm = await new Promise((res) => {
          api.record({ silenceMs: 700, maxMs: 9000, onDone: res }).then((r) => { rec = r; if (!active) r.cancel(); }).catch((e) => { opts.onError && opts.onError(e); active = false; res(null); });
        });
        rec = null;
        if (!active) break;
        if (!pcm || pcm.length < 16000 * 0.35) continue; // zu kurz für „Hey Mythos“
        let text = "";
        try { text = await api.transcribe(pcm, true); } catch (e) { continue; }
        if (!active) break;
        const rest = matchWake(text);
        if (rest != null) { active = false; opts.onWake(rest.replace(/^[,.!?]\s*/, "")); }
      }
    };
    api.loadStt(); loop();
    return { stop: () => { active = false; if (rec) rec.cancel(); }, level: () => (rec ? rec.level() : 0) };
  }

  // ---------- Kamera / Bildschirm: Standbild für die nächste Frage ----------
  function grabFrame(video, maxSide) {
    if (!video || !video.videoWidth) return null;
    const s = Math.min(1, (maxSide || 1280) / Math.max(video.videoWidth, video.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(video.videoWidth * s); c.height = Math.round(video.videoHeight * s);
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
    return { media_type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.82).split(",")[1] };
  }

  // ---------- Logo-Orb (wie auf der Website) ----------
  function createOrb(canvas, getState) {
    const ctx = canvas.getContext("2d");
    const img = new Image(); img.src = "icon.png";
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => { canvas.width = Math.max(1, canvas.clientWidth * dpr); canvas.height = Math.max(1, canvas.clientHeight * dpr); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(canvas);
    let raf = 0, t = 0, amp = 0, lastRing = 0; const rings = [];
    const draw = () => {
      t += 1 / 60;
      const s = getState(), st = s.status;
      const target = st === "idle" ? 0 : Math.min(1, s.level || 0);
      amp += (target - amp) * (target > amp ? 0.35 : 0.12);
      const W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2, base = Math.min(W, H) * 0.3;
      const hue = st === "listening" ? 190 : st === "speaking" ? 278 : st === "thinking" ? 230 : 255;
      ctx.clearRect(0, 0, W, H);
      const halo = ctx.createRadialGradient(cx, cy, base * 0.2, cx, cy, base * 2.3);
      halo.addColorStop(0, "hsla(" + hue + ",95%,62%," + (0.28 + amp * 0.45) + ")");
      halo.addColorStop(0.5, "hsla(" + (hue + 25) + ",90%,55%," + (0.08 + amp * 0.18) + ")");
      halo.addColorStop(1, "hsla(" + (hue + 25) + ",90%,50%,0)");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, base * 2.3, 0, Math.PI * 2); ctx.fill();
      if (st !== "idle" && amp > 0.3 && t - lastRing > 0.22) { rings.push({ r: base * 0.85, a: 0.25 + amp * 0.4, hue }); lastRing = t; }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]; r.r += (1.6 + amp * 3) * dpr; r.a *= 0.965;
        if (r.a < 0.01 || r.r > base * 2.6) { rings.splice(i, 1); continue; }
        ctx.beginPath(); ctx.arc(cx, cy, r.r, 0, Math.PI * 2);
        ctx.strokeStyle = "hsla(" + r.hue + ",100%,75%," + r.a + ")"; ctx.lineWidth = Math.max(1, base * 0.012); ctx.stroke();
      }
      if (img.complete && img.naturalWidth) {
        const breathe = st === "idle" ? 0.025 * Math.sin(t * 1.6) : st === "thinking" ? 0.04 * Math.sin(t * 4) : 0;
        const size = base * 2 * (1 + amp * 0.2 + breathe);
        const spin = st === "thinking" ? t * 0.9 : t * 0.06;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(spin + amp * 0.06 * Math.sin(t * 9));
        ctx.shadowColor = "hsla(" + hue + ",100%,65%," + (0.55 + amp * 0.4) + ")"; ctx.shadowBlur = base * (0.18 + amp * 0.5);
        ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.shadowBlur = 0;
        if (amp > 0.02) {
          ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(0.55, amp * 0.6);
          ctx.rotate(0.14 * Math.sin(t * 3)); const s2 = size * (1.05 + amp * 0.08);
          ctx.drawImage(img, -s2 / 2, -s2 / 2, s2, s2);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }

  const api = window.MythosVoice = {
    VOICES, cloud, speaker: new Speaker(), loadStt, setServer, transcribe, record, createOrb, cleanForSpeech, wakeListener, matchWake, grabFrame,
    onTtsState: (f) => { ttsSubs.add(f); f(ttsState); }, onSttState: (f) => { sttSubs.add(f); f(sttState); },
  };
})();
