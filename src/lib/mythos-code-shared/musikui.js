// Player für Songs aus musikkit.js (vorher laden) – ein Aussehen in Website, iPhone (WebView) und Mythos Code.
// Rechnet im Hintergrund (Worker) und spielt schon ab, während der Rest noch entsteht.
//   MythosMusikUI.mount(element, { spec, fresh, onSpec, onSave })
(function (W) {
  "use strict";
  const CSS = `.mksong{box-sizing:border-box;width:100%;max-width:30rem;border:1px solid color-mix(in srgb,currentColor 13%,transparent);border-radius:16px;padding:14px;font:inherit;line-height:1.35;user-select:none;-webkit-user-select:none}
.mksong *{box-sizing:border-box}.mksong .mk-top{display:flex;align-items:center;gap:12px}.mksong .mk-t{min-width:0;flex:1}.mksong .mk-n{font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mksong .mk-m{font-size:12px;opacity:.6;font-variant-numeric:tabular-nums}
.mksong button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}.mksong .mk-play{width:44px;height:44px;flex:none;border-radius:50%;background:var(--mk-accent,currentColor);display:grid;place-items:center}.mksong .mk-play svg{width:18px;height:18px;fill:var(--mk-on,#fff)}
.mksong canvas{display:block;width:100%;height:52px;margin:12px 0 8px;cursor:pointer;touch-action:none}.mksong .mk-foot{display:flex;align-items:center;gap:6px;font-size:12px}.mksong .mk-time{opacity:.6;font-variant-numeric:tabular-nums;flex:1}.mksong .mk-foot button{padding:7px 11px;border-radius:99px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);font-size:12px}.mksong .mk-foot button:disabled{opacity:.35}.mksong button:focus-visible{outline:2px solid var(--mk-accent,currentColor);outline-offset:2px}`;
  const ICON = { play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>', pause: '<svg viewBox="0 0 24 24"><rect x="5.5" y="4" width="4.5" height="16" rx="1.2"/><rect x="14" y="4" width="4.5" height="16" rx="1.2"/></svg>' };
  const mm = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  let current = null; const CHUNK = 44100;

  /** Rechnet einen Song. onPart(ab, L, R) liefert Stücke von einer Sekunde. Rückgabe: Abbrechen. */
  function render(spec, code, onStart, onPart, onDone, onFail) {
    let dead = false, w = null, url = "";
    const local = () => { // ohne Worker: in kleinen Häppchen, damit nichts ruckelt
      try {
        const s = W.MythosMusik.create(spec); let sent = 0; onStart({ total: s.total, sections: s.sections });
        const step = () => { if (dead) return; const t = performance.now(); while (!s.done && performance.now() - t < 24) s.run(4096); while (s.ready - sent >= CHUNK || (s.done && sent < s.total)) { const e = Math.min(s.total, sent + CHUNK); onPart(sent, s.L.slice(sent, e), s.R.slice(sent, e)); sent = e; } if (s.done) onDone(); else setTimeout(step, 4); }; step();
      } catch (e) { onFail(e); }
    };
    try {
      url = URL.createObjectURL(new Blob([code, `;onmessage=(e)=>{try{const s=MythosMusik.create(e.data);postMessage({total:s.total,sections:s.sections});let q=0;while(!s.done||q<s.total){if(!s.done)s.run(${CHUNK});while(s.ready-q>=${CHUNK}||(s.done&&q<s.total)){const n=Math.min(s.total,q+${CHUNK}),L=s.L.slice(q,n),R=s.R.slice(q,n);postMessage({at:q,L,R},[L.buffer,R.buffer]);q=n}}postMessage({done:1})}catch(x){postMessage({error:String(x&&x.message||x)})}}`], { type: "text/javascript" }));
      w = new Worker(url); let alive = false;
      w.onmessage = (e) => { if (dead) return; const d = e.data; alive = true; if (d.total) onStart(d); else if (d.L) onPart(d.at, d.L, d.R); else if (d.done) { onDone(); w.terminate(); URL.revokeObjectURL(url); } else if (d.error) onFail(new Error(d.error)); };
      w.onerror = (e) => { if (dead) return; w.terminate(); if (!alive) local(); else onFail(new Error(e.message || "Worker")); };
      w.postMessage(spec);
    } catch (e) { local(); }
    return () => { dead = true; if (w) w.terminate(); if (url) URL.revokeObjectURL(url); };
  }

  function mount(host, o) {
    if (!document.getElementById("mksong-css")) { const st = document.createElement("style"); st.id = "mksong-css"; st.textContent = CSS; document.head.appendChild(st); }
    const root = document.createElement("div"); root.className = "mksong"; root.setAttribute("role", "group");
    root.innerHTML = '<div class="mk-top"><button type="button" class="mk-play" aria-label="Abspielen">' + ICON.play + '</button><div class="mk-t"><div class="mk-n"></div><div class="mk-m"></div></div></div><canvas></canvas><div class="mk-foot"><span class="mk-time"></span><button type="button" class="mk-new">Neue Version</button><button type="button" class="mk-save" disabled>Speichern</button></div>';
    host.textContent = ""; host.appendChild(root);
    const $ = (s) => root.querySelector(s), cv = $("canvas"), g = cv.getContext("2d"); let spec = o.spec, song = null, cancel = null, ctx = null, gone = false;
    // Zustand: parts = fertige Stücke, pos = Abspielstelle in Sekunden
    let L = null, R = null, ready = 0, total = 0, done = false, failed = "", playing = false, wait = false, pos = 0, base = 0, next = 0, srcs = [], peaks = null, sections = [], raf = 0, wantPlay = !!o.fresh, audio = null, blobUrl = "";
    const now = () => (audio && !audio.paused ? audio.currentTime : playing && !wait ? Math.min(next / 44100, pos + (ctx.currentTime - base)) : pos), dur = () => total / 44100;
    const paint = () => {
      const dpr = Math.min(3, W.devicePixelRatio || 1), w = cv.clientWidth || 300, h = cv.clientHeight || 52; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); const n = Math.floor(w / 4), st = getComputedStyle(root), fg = st.color, ac = st.getPropertyValue("--mk-accent").trim() || fg, u = total ? now() / dur() : 0;
      for (let i = 0; i < n; i++) { const a = Math.floor(i / n * 400), have = peaks && a / 400 < ready / (total || 1); let p = 0; if (have) p = peaks[a]; const bh = Math.max(3, p * h), on = i / n < u; g.globalAlpha = on ? 1 : have ? 0.28 : 0.1; g.fillStyle = on ? ac : fg; g.beginPath(); if (g.roundRect) g.roundRect(i * 4, (h - bh) / 2, 2.4, bh, 1.2); else g.rect(i * 4, (h - bh) / 2, 2.4, bh); g.fill(); }
      g.globalAlpha = 1; $(".mk-time").textContent = failed || (!total ? "Komponiert …" : !done && !playing && !ready ? "Komponiert …" : mm(now()) + " / " + mm(dur()) + (done ? "" : " · komponiert noch"));
    };
    const loop = () => { raf = 0; if (gone) return; if (!document.contains(root)) { api.stop(); return; } if (playing && !audio && done && now() >= dur() - 0.05) { halt(); pos = 0; } paint(); if (playing || !done) raf = requestAnimationFrame(loop); };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const face = () => { const b = $(".mk-play"); b.innerHTML = playing ? ICON.pause : ICON.play; b.setAttribute("aria-label", playing ? "Pause" : "Abspielen"); };
    function schedule() { // vorhandene Stücke lückenlos hintereinander legen
      while (playing && !audio && next < ready && next / 44100 - now() < 6) {
        const e = Math.min(ready, (Math.floor(next / CHUNK) + 1) * CHUNK), n = e - next; if (n <= 0) break; const at = base + next / 44100 - pos;
        if (at < ctx.currentTime - 0.01) { pos = next / 44100; base = ctx.currentTime + 0.03; }
        const b = ctx.createBuffer(2, n, 44100); b.copyToChannel(L.subarray(next, e), 0); b.copyToChannel(R.subarray(next, e), 1); const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(Math.max(ctx.currentTime, base + next / 44100 - pos)); srcs.push(s); s.onended = () => { srcs = srcs.filter((x) => x !== s); schedule(); }; next = e;
      }
    }
    function halt() { pos = now(); playing = false; srcs.forEach((s) => { s.onended = null; try { s.stop(); } catch (e) { /* schon zu Ende */ } }); srcs = []; if (audio) audio.pause(); face(); paint(); if (o.onPlay) o.onPlay(false); }
    async function start() {
      if (current && current !== api) current.pause(); current = api;
      if (done && !audio && blobUrl) { audio = new Audio(blobUrl); audio.onended = () => { halt(); pos = 0; audio.currentTime = 0; paint(); }; audio.onpause = () => { if (playing) halt(); }; }
      if (audio) { audio.currentTime = pos >= dur() - 0.1 ? 0 : pos; try { await audio.play(); } catch (e) { return; } playing = true; face(); kick(); if (o.onPlay) o.onPlay(true); return; }
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* ältere Geräte */ } // iPhone: auch bei Stummschalter
      ctx = ctx || new (W.AudioContext || W.webkitAudioContext)({ sampleRate: 44100 }); if (ctx.state !== "running") await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]); if (ctx.state !== "running") return;
      if (pos >= ready / 44100) pos = 0; base = ctx.currentTime + 0.05; next = Math.floor(pos * 44100); playing = true; face(); schedule(); kick(); if (o.onPlay) o.onPlay(true);
    }
    const seek = (e) => { if (!total) return; const r = cv.getBoundingClientRect(), t = Math.max(0, Math.min(ready / 44100 - 0.2, (e.clientX - r.left) / r.width * dur())), was = playing; if (was) halt(); pos = t; if (was) start(); else paint(); };
    cv.onpointerdown = (e) => { seek(e); };
    $(".mk-play").onclick = () => { wantPlay = false; if (playing) halt(); else if (ready > 44100) start(); else wantPlay = true; };
    $(".mk-new").onclick = () => { if (playing) halt(); spec = W.MythosMusik.again(spec, Math.floor(Math.random() * 4294967295)); if (o.onSpec) o.onSpec(spec); wantPlay = true; make(); };
    $(".mk-save").onclick = () => { const wav = W.MythosMusik.wav({ L, R, ready: total }), name = spec.title.replace(/[^\p{L}\p{N}]+/gu, "-") + ".wav"; if (o.onSave) return o.onSave(wav, name); const a = document.createElement("a"); a.href = blobUrl; a.download = name; a.click(); };
    function make() {
      if (cancel) cancel(); if (blobUrl) URL.revokeObjectURL(blobUrl); if (audio) { audio.onpause = null; audio.pause(); } audio = null; blobUrl = ""; L = R = null; ready = total = pos = next = 0; done = false; failed = ""; peaks = new Float32Array(400); $(".mk-save").disabled = true;
      $(".mk-n").textContent = spec.title; $(".mk-m").textContent = spec.label + " · " + spec.bpm + " BPM · " + spec.keyName; root.setAttribute("aria-label", "Song " + spec.title); paint(); kick();
      const code = W.MythosMusik.source();
      cancel = render(spec, code, (i) => { total = i.total; sections = i.sections; L = new Float32Array(total); R = new Float32Array(total); },
        (at, l, r) => { L.set(l, at); R.set(r, at); ready = at + l.length; for (let i = 0; i < l.length; i += 7) { const k = Math.floor((at + i) / total * 400), v = Math.abs(l[i]) ; if (v > peaks[k]) peaks[k] = v; } if (playing) schedule(); else if (wantPlay && ready >= 44100 * 3) { wantPlay = false; start(); } },
        () => { done = true; $(".mk-save").disabled = false; const wav = W.MythosMusik && W.MythosMusik.wav({ L, R, ready: total }); if (wav) blobUrl = URL.createObjectURL(new Blob([wav], { type: "audio/wav" })); schedule(); paint(); if (o.onDone) o.onDone(); },
        (e) => { failed = "Das hat gerade nicht geklappt. Tipp auf „Neue Version“."; done = true; paint(); console.warn("[musik]", e); });
    }
    const api = { pause: () => { if (playing) halt(); }, play: () => { if (!playing) start(); }, stop: () => { gone = true; if (playing) halt(); if (cancel) cancel(); if (blobUrl) URL.revokeObjectURL(blobUrl); if (ctx) ctx.close().catch(() => {}); if (current === api) current = null; }, state: () => ({ playing, ready: ready / 44100, total: dur(), done, failed, pos: now() }) };
    if (o.lazy) { // alte Songs im Verlauf erst beim Abspielen rechnen
      $(".mk-n").textContent = spec.title; $(".mk-m").textContent = spec.label + " · " + spec.bpm + " BPM · " + spec.keyName; peaks = new Float32Array(400); done = true; $(".mk-time").textContent = mm(spec.seconds); const b = $(".mk-play"), c = b.onclick; b.onclick = () => { b.onclick = c; wantPlay = true; make(); }; paint(); $(".mk-time").textContent = mm(spec.seconds);
    } else make();
    return api;
  }
  W.MythosMusikUI = { mount };
})(window);
