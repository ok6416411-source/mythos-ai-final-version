// MythosMusik – komponiert und mischt ganze Songs direkt auf dem Gerät: ohne Download, ohne Schlüssel, ohne Server.
// Eine Quelle für Website (Worker), iPhone (WebView), Mythos Code und CLI (Node). Reines JavaScript, keine Abhängigkeiten.
//   const spec = MythosMusik.spec("dunkler Techno, 90 Sekunden");  const song = MythosMusik.create(spec);
//   while (!song.done) song.run(44100);  MythosMusik.wav(song)
(function engine(W) {
  "use strict";
  const SR = 44100, TAU = Math.PI * 2;
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const N = (sec) => Math.max(1, Math.round(sec * SR));
  function rng(seed) {
    let a = seed >>> 0 || 1;
    const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.pick = (l) => l[Math.floor(f() * l.length)]; f.r = (x, y) => x + (y - x) * f(); f.i = (x, y) => Math.floor(f.r(x, y + 1));
    return f;
  }
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

  // ---------- Klangbausteine ----------
  const stereo = (n) => ({ L: new Float32Array(n), R: new Float32Array(n), n });
  const mono = (n) => { const L = new Float32Array(n); return { L, R: L, n }; };
  /** Hüllkurve: a/d/s/r in Sekunden, hold = Notenlänge. */
  function adsr(o, hold) {
    const a = Math.max(0.001, o.a == null ? 0.004 : o.a), d = o.d == null ? 0.2 : o.d, s = o.s == null ? 0.7 : o.s, r = Math.max(0.004, o.r == null ? 0.08 : o.r);
    const at = (t) => (t < a ? t / a : s + (1 - s) * Math.exp(-(t - a) / Math.max(0.001, d) * 3)), end = at(hold);
    return (t) => (t < hold ? at(t) : end * Math.exp(-(t - hold) / r * 5));
  }
  /** Zustandsfilter (12 dB/Okt., Tiefpass) über einen Stereopuffer, Grenzfrequenz als Funktion der Zeit. */
  function lowpass(b, cut, res) {
    const k = 1 / (res || 0.75), two = b.R !== b.L; let i1 = 0, i2 = 0, j1 = 0, j2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
    for (let i = 0; i < b.n; i++) {
      if (!(i & 15)) { g = Math.tan(Math.PI * clamp(typeof cut === "number" ? cut : cut(i / SR), 20, 19000) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
      let v3 = b.L[i] - i2, v1 = a1 * i1 + a2 * v3, v2 = i2 + a2 * i1 + a3 * v3; i1 = 2 * v1 - i1; i2 = 2 * v2 - i2; b.L[i] = v2;
      if (two) { v3 = b.R[i] - j2; v1 = a1 * j1 + a2 * v3; v2 = j2 + a2 * j1 + a3 * v3; j1 = 2 * v1 - j1; j2 = 2 * v2 - j2; b.R[i] = v2; }
    }
    return b;
  }
  function highpass(b, f) {
    const c = Math.exp(-TAU * f / SR), two = b.R !== b.L;
    for (let pass = 0; pass < 2; pass++) for (const x of two ? [b.L, b.R] : [b.L]) { let lp = x[0] * (1 - c); for (let i = 0; i < b.n; i++) { lp += (x[i] - lp) * (1 - c); x[i] -= lp; } }
    return b;
  }
  /** Bandpass-Summe für Vokale (Formanten). */
  function formants(b, list) {
    const out = stereo(b.n);
    for (const [f, q, g] of list) for (const c of ["L", "R"]) {
      const w = TAU * f / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0, x = b[c], y = out[c];
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < b.n; i++) { const v = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] += v * g; }
    }
    return out;
  }
  const drive = (b, k, g) => { const n = Math.tanh(k); for (const x of b.R !== b.L ? [b.L, b.R] : [b.L]) for (let i = 0; i < b.n; i++) x[i] = Math.tanh(x[i] * k) / n * (g || 1); return b; };
  function fade(b, sec) { const n = Math.min(b.n, N(sec)); for (const x of b.R !== b.L ? [b.L, b.R] : [b.L]) for (let i = 0; i < n; i++) x[b.n - 1 - i] *= i / n; return b; }
  function level(b, rms) { // gleiche Lautheit für alle Klänge: Mischung bleibt bei jeder Tonlage stimmig
    let e = 0, m = 0; const w = N(0.05); for (let i = 0; i + w <= b.n; i += w) { let s = 0; for (let k = i; k < i + w; k += 3) s += b.L[k] * b.L[k] + b.R[k] * b.R[k]; s = s / (w / 1.5); if (s > m) m = s; e += s; }
    const g = rms / Math.sqrt(m || e || 1); for (const x of b.R !== b.L ? [b.L, b.R] : [b.L]) for (let i = 0; i < b.n; i++) x[i] *= g; return b;
  }

  /** Mehrstimmige Säge/Puls (Supersaw), bandbegrenzt. */
  function uni(rand, notes, hold, o) {
    const env = adsr(o, hold), n = N(hold + (o.r == null ? 0.08 : o.r) * 1.2), b = stereo(n), v = o.v || 7, det = o.det == null ? 0.13 : o.det, spread = o.spread == null ? 0.8 : o.spread, sq = o.wave === "sq", pw = o.pw || 0.5;
    const glide = o.glide || 0, vib = o.vib || 0, vibF = o.vibF || 5.4, blep = (p, dt) => { if (p < dt) { const t = p / dt; return t + t - t * t - 1; } if (p > 1 - dt) { const t = (p - 1) / dt; return t * t + t + t + 1; } return 0; };
    for (const note of notes) for (let k = 0; k < v; k++) {
      const off = v > 1 ? (k / (v - 1)) * 2 - 1 : 0, f0 = hz(note + off * det + (rand() - 0.5) * 0.02), pan = off * spread * (k & 1 ? 1 : -1), gl = Math.sqrt((1 - pan) / 2), gr = Math.sqrt((1 + pan) / 2), mix = v > 1 && Math.abs(off) < 0.05 ? 1.25 : 1;
      let p = rand(), dt = f0 / SR; const L = b.L, R = b.R;
      for (let i = 0; i < n; i++) {
        if (!(i & 31) && (glide || vib)) { const t = i / SR; dt = f0 / SR * Math.pow(2, ((glide ? glide * Math.exp(-t * 26) : 0) + (vib ? vib * Math.min(1, Math.max(0, t - 0.18) * 4) * Math.sin(TAU * vibF * t + k * 0.3) : 0)) / 12); }
        p += dt; if (p >= 1) p -= 1;
        let s = 2 * p - 1 - blep(p, dt);
        if (sq) { let q = p + pw; if (q >= 1) q -= 1; s = (s - (2 * q - 1 - blep(q, dt))) * 0.8; }
        s *= mix; L[i] += s * gl; R[i] += s * gr;
      }
    }
    const c0 = o.cut || 6000, c1 = o.cut2 == null ? c0 : o.cut2, ct = o.ct || 0.25, ca = o.ca || 0;
    lowpass(b, (t) => (ca && t < ca ? c1 + (c0 - c1) * (t / ca) : c1 + (c0 - c1) * Math.exp(-(t - ca) / ct * 2)), o.res);
    if (o.hp) highpass(b, o.hp);
    for (let i = 0; i < n; i++) { const e = env(i / SR); b.L[i] *= e; b.R[i] *= e; }
    return fade(b, 0.004);
  }
  /** FM-Klang (Glocke, E-Piano, Bass). ops: [Verhältnis, Index, Abklingen] */
  function fm(rand, note, hold, o) {
    const env = adsr(o, hold), n = N(hold + (o.r == null ? 0.2 : o.r) * 1.2), b = stereo(n), f = hz(note), w = o.width == null ? 0.05 : o.width;
    for (const side of [0, 1]) {
      const x = side ? b.R : b.L, ff = f * Math.pow(2, (side ? w : -w) / 12), ph = o.ops.map(() => rand() * (o.free ? TAU : 0)); let c = 0;
      for (let i = 0; i < n; i++) { const t = i / SR; let m = 0; for (let k = 0; k < o.ops.length; k++) { const q = o.ops[k]; m += Math.sin(TAU * ff * q[0] * t + ph[k]) * q[1] * Math.exp(-t * q[2]); } c = Math.sin(TAU * ff * t + m); x[i] = c * env(t) * (o.trem ? 1 + o.trem * Math.sin(TAU * 5.1 * t + side * Math.PI) : 1); }
    }
    return fade(b, 0.004);
  }
  /** Klavier: Teiltöne mit leichter Verstimmung, zwei Saiten je Ton, Hammergeräusch. */
  function piano(rand, notes, hold, o) {
    const soft = (o && o.soft) || 0, n = N(Math.min(5.5, hold + 0.55)), b = stereo(n);
    for (const note of notes) {
      const f = hz(note), B = 0.00025 * Math.pow(2, (note - 48) / 14), pan = clamp((note - 62) / 60, -0.4, 0.4), dec = 0.55 * Math.pow(2, (note - 60) / 13);
      for (let h = 1; h <= 26; h++) {
        const fh = h * f * Math.sqrt(1 + B * h * h); if (fh > 15000) break;
        const amp = Math.pow(h, -(0.92 + soft * 0.9)) * Math.abs(Math.sin(Math.PI * h * 0.127)) * (h === 1 ? 1.35 : 1) * Math.exp(-h * (0.035 + soft * 0.13)), dk = dec * (0.75 + h * 0.21);
        for (const s of [-1, 1]) {
          const w = TAU * fh * (1 + s * 0.00035 + (rand() - 0.5) * 0.0003) / SR, c = 2 * Math.cos(w); let y1 = Math.sin(-w + rand() * 0.6), y2 = Math.sin(-2 * w + rand() * 0.6); const g = amp * 0.5, pp = clamp(pan + s * 0.32, -1, 1), gl = Math.sqrt((1 - pp) / 2), gr = Math.sqrt((1 + pp) / 2); let e = 1, e2 = 0.28; const m1 = Math.exp(-dk * 2.1 / SR), m2 = Math.exp(-dk * 0.55 / SR);
          for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; e *= m1; e2 *= m2; const v = y * g * (e * 0.72 + e2); b.L[i] += v * gl; b.R[i] += v * gr; }
        }
      }
      const k = N(0.03); let lp = 0; for (let i = 0; i < k; i++) { lp += (rand() * 2 - 1 - lp) * 0.18; const v = lp * (1 - i / k) * (0.32 - soft * 0.2); b.L[i] += v; b.R[i] += v; }
    }
    const hi = N(hold); for (let i = 0; i < n; i++) { const e = Math.min(1, i / 40) * (i > hi ? Math.exp(-(i - hi) / SR * 9) : 1); b.L[i] *= e; b.R[i] *= e; }
    return fade(b, 0.01);
  }
  /** Gezupfte Saite (Karplus-Strong): Gitarre, Harfe, Kontrabass. */
  function string(rand, notes, hold, o) {
    const n = N(Math.min(4.5, hold + (o.r || 0.25))), b = stereo(n), gap = N(o.strum || 0);
    notes.forEach((note, idx) => {
      const f = hz(note), P = SR / f - 0.5, len = Math.floor(P), fr = P - len, line = new Float32Array(len + 1), bright = o.bright || 0.5; let lp = 0;
      for (let i = 0; i < len; i++) { lp += (rand() * 2 - 1 - lp) * (0.15 + 0.8 * bright); line[i] = lp; }
      const pick = Math.max(1, Math.floor(len * 0.17)), src = line.slice(); for (let i = 0; i < len; i++) line[i] = src[i] - 0.8 * src[(i + len - pick) % len];
      const dmp = Math.pow(0.001, 1 / (f * (o.ring || 3.2))), s = 0.5 + 0.48 * (o.tone == null ? 0.55 : o.tone), pan = clamp((idx - (notes.length - 1) / 2) * 0.22 + (o.pan || 0), -0.9, 0.9), gl = Math.sqrt((1 - pan) / 2), gr = Math.sqrt((1 + pan) / 2);
      let p = 0, prev = 0, ap = 0, x1 = 0; const st = idx * gap, C = (1 - fr) / (1 + fr);
      for (let i = st; i < n; i++) { const x = line[p]; const y = C * (x - ap) + x1; x1 = x; ap = y; const z = (s * y + (1 - s) * prev) * dmp; prev = y; line[p] = z; if (++p >= len) p = 0; b.L[i] += y * gl; b.R[i] += y * gr; }
    });
    const hi = N(hold), r = o.r || 0.25; for (let i = hi; i < n; i++) { const e = Math.exp(-(i - hi) / SR / r * 5); b.L[i] *= e; b.R[i] *= e; }
    return fade(b, 0.01);
  }
  const VOWEL = { ah: [[760, 5, 1], [1180, 7, 0.7], [2750, 9, 0.35], [3600, 10, 0.18]], oh: [[460, 5, 1], [820, 7, 0.55], [2650, 9, 0.2], [3500, 10, 0.1]], eh: [[560, 5, 1], [1750, 8, 0.6], [2550, 9, 0.35], [3600, 10, 0.18]], oo: [[330, 5, 1], [700, 7, 0.35], [2500, 9, 0.12]] };
  /** Chor bzw. Stimmen-Schnipsel: Säge + Hauch durch Vokal-Formanten. */
  function voice(rand, notes, hold, o) {
    const b = uni(rand, notes, hold, { v: o.v || 5, det: o.det || 0.16, spread: 0.9, a: o.a || 0.02, d: 0.4, s: 0.85, r: o.r || 0.18, cut: 9000, vib: o.vib == null ? 0.22 : o.vib, vibF: 5.1, glide: o.glide || 0 });
    let e = 0; for (let i = 0; i < b.n; i++) { e = Math.max(Math.abs(b.L[i]), e * 0.999); const z = (rand() * 2 - 1) * e * 0.13; b.L[i] += z; b.R[i] += z * 0.8; }
    return formants(b, VOWEL[o.vowel || "ah"]);
  }

  // ---------- Bässe ----------
  function sub808(rand, note, hold, o) {
    const n = N(hold + 0.06), b = mono(n), f = hz(note), to = o.to ? hz(o.to) : f, k = o.drive || 2.2; let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, g = o.to ? clamp((t / hold - 0.55) / 0.2, 0, 1) : 0; ph += TAU * (f * Math.pow(to / f, g) * (1 + 1.6 * Math.exp(-t * 55))) / SR; const e = Math.min(1, t / 0.003) * Math.exp(-t * (o.dec || 0.9)) * (t > hold ? Math.exp(-(t - hold) * 90) : 1); b.L[i] = (Math.tanh(k * Math.sin(ph)) + 0.22 * Math.tanh(3 * Math.sin(2 * ph)) * Math.exp(-t * 4)) * e; }
    return lowpass(fade(b, 0.004), o.cut || 1600);
  }
  const BASS = {
    sub: (r, m, h) => sub808(r, m, h, { drive: 1.3, dec: 0.25, cut: 700 }),
    b808: (r, m, h, to) => sub808(r, m, Math.max(h, 0.35), { drive: 2.6, dec: 1.1, to }),
    phonk: (r, m, h, to) => sub808(r, m, Math.max(h, 0.3), { drive: 7, dec: 1.0, cut: 3200, to }),
    saw: (r, m, h) => { const b = uni(r, [m, m + 12], h, { v: 3, det: 0.09, spread: 0.12, cut: 1900, cut2: 420, ct: 0.16, res: 1.1, a: 0.003, d: 0.25, s: 0.75, r: 0.05 }); const s = sub808(r, m, h, { drive: 1.4, dec: 0.3, cut: 500 }); for (let i = 0; i < b.n; i++) { const v = (b.L[i] + b.R[i]) * 0.5 * 0.35 + (i < s.n ? s.L[i] * 0.75 : 0); b.L[i] = v; b.R[i] = v; } return drive(b, 1.3); },
    acid: (r, m, h) => drive(uni(r, [m], h, { v: 1, cut: 3400, cut2: 260, ct: 0.13, res: 5.5, a: 0.002, d: 0.2, s: 0.8, r: 0.03 }), 2.2),
    reese: (r, m, h) => { const b = uni(r, [m, m], h, { v: 3, det: 0.24, spread: 0.35, cut: 900, cut2: 620, ct: 0.6, res: 1.2, a: 0.01, d: 0.4, s: 0.95, r: 0.06 }); const s = sub808(r, m, h, { drive: 1.2, dec: 0.1, cut: 300 }); drive(b, 1.6, 0.6); for (let i = 0; i < b.n; i++) { const v = i < s.n ? s.L[i] * 0.8 : 0; b.L[i] += v; b.R[i] += v; } return b; },
    fm: (r, m, h) => { const b = fm(r, m, h, { ops: [[1, 2.4, 9], [2, 0.8, 14]], a: 0.002, d: 0.35, s: 0.6, r: 0.05, width: 0 }); return drive(lowpass(b, 1800), 1.5); },
    finger: (r, m, h) => { const b = string(r, [m], h, { bright: 0.35, tone: 0.25, ring: 5, r: 0.09 }); const s = sub808(r, m, h, { drive: 1, dec: 0.9, cut: 400 }); let pk = 0.001; for (let i = 0; i < b.n; i++) pk = Math.max(pk, Math.abs(b.L[i])); for (let i = 0; i < b.n; i++) { const v = (b.L[i] + b.R[i]) / pk * 0.3 + (i < s.n ? s.L[i] * 0.6 : 0); b.L[i] = v; b.R[i] = v; } return lowpass(b, 2200); },
    tri: (r, m, h) => { const n = N(h + 0.02), b = mono(n), f = hz(m); for (let i = 0; i < n; i++) { const p = (f * i / SR) % 1; b.L[i] = Math.round((4 * Math.abs(p - 0.5) - 1) * 7) / 7 * (i > n - 400 ? (n - i) / 400 : 1); } return b; },
  };
  // ---------- Akkorde, Flächen, Melodien ----------
  const INST = {
    supersaw: (r, m, h) => uni(r, m, h, { v: 7, det: 0.16, cut: 11000, cut2: 5200, ct: 0.5, a: 0.006, d: 0.5, s: 0.85, r: 0.09, hp: 170 }),
    superlead: (r, m, h) => uni(r, m.length === 1 ? [m[0], m[0] + 12] : m, h, { v: 7, det: 0.12, cut: 12000, cut2: 6500, ct: 0.4, a: 0.004, d: 0.4, s: 0.85, r: 0.12, hp: 260, vib: 0.08 }),
    stab: (r, m, h) => uni(r, m, Math.min(h, 0.22), { v: 5, det: 0.1, cut: 5200, cut2: 700, ct: 0.14, res: 1.2, a: 0.002, d: 0.16, s: 0.35, r: 0.09, hp: 200 }),
    organ: (r, m, h) => { const b = stereo(N(h + 0.05)); for (const x of m) for (const [k, g] of [[1, 1], [2, 0.7], [3, 0.35], [4, 0.3], [6, 0.16], [8, 0.1]]) { const f = hz(x) * k; if (f > 15000) continue; const p = r() * TAU; for (let i = 0; i < b.n; i++) { const t = i / SR, v = Math.sin(TAU * f * t + p) * g * Math.min(1, t / 0.003) * (0.7 + 0.3 * Math.exp(-t * 14)); b.L[i] += v; b.R[i] += v * (1 + 0.1 * Math.sin(TAU * 5.8 * t)); } } return fade(drive(b, 0.4), 0.04); },
    pluck: (r, m, h) => uni(r, m, Math.min(h, 0.3), { v: 4, det: 0.08, spread: 0.6, cut: 7500, cut2: 600, ct: 0.11, res: 1.3, a: 0.002, d: 0.22, s: 0.15, r: 0.22, hp: 220 }),
    softpluck: (r, m, h) => uni(r, m, Math.min(h, 0.35), { v: 3, det: 0.06, spread: 0.5, wave: "sq", cut: 3200, cut2: 500, ct: 0.16, a: 0.003, d: 0.25, s: 0.15, r: 0.28, hp: 220 }),
    epiano: (r, m, h) => { const n = N(h + 0.5), b = stereo(n); for (const x of m) { const t = fm(r, x, h, { ops: [[1, 0.75, 2.2], [14, 0.32, 22], [2, 0.18, 5]], a: 0.002, d: 1.6, s: 0.22, r: 0.4, trem: 0.13, width: 0.035 }); for (let i = 0; i < Math.min(n, t.n); i++) { b.L[i] += t.L[i]; b.R[i] += t.R[i]; } } return lowpass(b, 5200); },
    bell: (r, m, h) => { const n = N(2.4), b = stereo(n); for (const x of m) { const t = fm(r, x, 0.02, { ops: [[3.5, 1.5, 3.2], [2.0, 0.5, 1.8], [7.1, 0.35, 9]], a: 0.001, d: 1, s: 1, r: 1.9, width: 0.06 }); for (let i = 0; i < Math.min(n, t.n); i++) { b.L[i] += t.L[i]; b.R[i] += t.R[i]; } } return b; },
    kalimba: (r, m, h) => { const b = stereo(N(1.1)); for (const x of m) { const t = fm(r, x, 0.02, { ops: [[5.4, 0.7, 26], [2.76, 0.25, 14]], a: 0.001, d: 1, s: 1, r: 0.85, width: 0.04 }); for (let i = 0; i < Math.min(b.n, t.n); i++) { b.L[i] += t.L[i]; b.R[i] += t.R[i]; } } return b; },
    piano: (r, m, h) => piano(r, m, h, { soft: 0.12 }),
    softpiano: (r, m, h) => lowpass(piano(r, m, h, { soft: 0.75 }), 3600),
    strings: (r, m, h) => uni(r, m, h, { v: 6, det: 0.17, spread: 1, cut: 4800, a: Math.min(0.32, h * 0.35), d: 0.5, s: 0.95, r: 0.45, hp: 150, vib: 0.14, vibF: 5.2 }),
    stacc: (r, m, h) => uni(r, m, Math.min(h, 0.13), { v: 6, det: 0.15, spread: 0.9, cut: 6500, cut2: 2200, ct: 0.1, a: 0.012, d: 0.1, s: 0.5, r: 0.14, hp: 130 }),
    pad: (r, m, h) => uni(r, m, h, { v: 5, det: 0.2, spread: 1, cut: 1500, cut2: 2300, ct: 1.4, a: Math.min(0.7, h * 0.4), d: 1, s: 1, r: 0.7, hp: 160 }),
    air: (r, m, h) => { const b = voice(r, m, h, { vowel: "oo", a: Math.min(0.6, h * 0.4), r: 0.7, v: 4 }); return highpass(b, 180); },
    choir: (r, m, h) => voice(r, m, h, { vowel: "ah", a: Math.min(0.22, h * 0.3), r: 0.45, v: 5, det: 0.18 }),
    chop: (r, m, h) => voice(r, m, Math.min(h, 0.5), { vowel: r.pick(["ah", "eh", "oh"]), a: 0.012, r: 0.1, v: 2, det: 0.08, glide: -1.6, vib: 0.12 }),
    brass: (r, m, h) => uni(r, m, h, { v: 5, det: 0.11, spread: 0.85, cut: 5200, cut2: 1900, ca: 0.09, ct: 0.7, res: 0.9, a: 0.035, d: 0.5, s: 0.85, r: 0.16, hp: 90 }),
    sawlead: (r, m, h) => uni(r, m, h, { v: 3, det: 0.08, spread: 0.35, cut: 7000, cut2: 3600, ct: 0.5, a: 0.006, d: 0.4, s: 0.85, r: 0.1, hp: 240, vib: 0.22, glide: -0.8 }),
    synth80: (r, m, h) => uni(r, m, h, { v: 4, det: 0.12, spread: 0.6, wave: "sq", pw: 0.32, cut: 5600, cut2: 2400, ct: 0.5, a: 0.01, d: 0.5, s: 0.8, r: 0.2, hp: 200, vib: 0.16 }),
    whistle: (r, m, h) => { const b = fm(r, m[0], h, { ops: [[1, 0.35, 0], [2, 0.12, 1]], a: 0.04, d: 0.5, s: 0.9, r: 0.16, width: 0.03, trem: 0.1 }); for (let i = 0; i < b.n; i++) { const z = (r() - 0.5) * 0.05 * Math.min(1, i / 2000) * (i < N(h) ? 1 : 0); b.L[i] += z; b.R[i] += z; } return b; },
    square: (r, m, h) => uni(r, m, Math.max(0.05, h - 0.02), { v: 2, det: 0.05, spread: 0.7, wave: "sq", pw: 0.5, cut: 5200, a: 0.001, d: 0.1, s: 0.75, r: 0.02, hp: 160, vib: 0.18 }),
    pulse: (r, m, h) => uni(r, m, Math.max(0.05, h - 0.02), { v: 2, det: 0.06, spread: 1, wave: "sq", pw: 0.25, cut: 4600, a: 0.001, d: 0.12, s: 0.6, r: 0.02, hp: 200 }),
    cowbell: (r, m, h) => { const n = N(0.55), b = mono(n), f = hz(m[0]); let p = 0, q = 0; for (let i = 0; i < n; i++) { const t = i / SR; p = (p + f / SR) % 1; q = (q + f * 1.504 / SR) % 1; b.L[i] = ((p < 0.5 ? 1 : -1) * 0.6 + (q < 0.5 ? 1 : -1) * 0.5) * (0.35 * Math.exp(-t * 60) + Math.exp(-t * 7.5)); } return drive(formants({ L: b.L, R: b.L, n }, [[f * 1.2, 2, 1], [f * 2.6, 2.5, 0.8], [f * 4.4, 3, 0.45]]), 2.4); },
    guitar: (r, m, h) => string(r, m, h, { bright: 0.55, tone: 0.6, ring: 3.4, strum: 0.014 }),
    nylon: (r, m, h) => lowpass(string(r, m, h, { bright: 0.3, tone: 0.35, ring: 2.6, strum: 0.01 }), 4200),
    power: (r, m, h) => { const s = string(r, [m[0] - 12, m[0] - 5, m[0]], h, { bright: 0.8, tone: 0.75, ring: 6, r: 0.07 }), t = string(r, [m[0] - 12, m[0] - 5, m[0]], h, { bright: 0.75, tone: 0.72, ring: 6, r: 0.07 }), b = stereo(s.n); for (let i = 0; i < b.n; i++) { b.L[i] = s.L[i] + s.R[i]; b.R[i] = t.L[i] + t.R[i]; } highpass(b, 95); lowpass(b, 3800); level(b, 0.3); drive(b, 3.6, 0.8); lowpass(b, 3300, 0.8); return lowpass(b, 5200); },
    solo: (r, m, h) => { const b = uni(r, m.length > 1 ? [m[0]] : m, h, { v: 2, det: 0.05, spread: 0.5, cut: 5200, a: 0.008, d: 0.6, s: 0.92, r: 0.14, hp: 180, vib: 0.32, vibF: 5.6, glide: -0.9 }); level(b, 0.3); drive(b, 4, 0.8); return lowpass(b, 3600, 0.85); },
    funk: (r, m, h) => highpass(string(r, m, Math.min(h, 0.14), { bright: 0.95, tone: 0.8, ring: 1.6, r: 0.05, strum: 0.004 }), 350),
  };
  // ---------- Schlagzeug ----------
  const noise = (r, n) => { const b = stereo(n); for (let i = 0; i < n; i++) { b.L[i] = r() * 2 - 1; b.R[i] = r() * 2 - 1; } return b; };
  const shape = (b, f) => { for (let i = 0; i < b.n; i++) { const e = f(i / SR); b.L[i] *= e; if (b.R !== b.L) b.R[i] *= e; } return b; };
  const add = (a, b, g) => { for (let i = 0; i < Math.min(a.n, b.n); i++) { a.L[i] += b.L[i] * g; if (a.R !== a.L) a.R[i] += b.R[i] * g; } return a; };
  function kick(r, o) {
    const n = N(o.len), b = mono(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR; ph += TAU * (o.f + o.sweep * Math.exp(-t * o.st) + 900 * Math.exp(-t * 700)) / SR; b.L[i] = Math.sin(ph) * Math.min(1, t / 0.0008) * Math.exp(-t * o.dec); }
    const c = highpass(shape(noise(r, N(0.02)), (t) => Math.exp(-t * 320)), 1800); for (let i = 0; i < c.n; i++) b.L[i] += c.L[i] * o.click;
    return fade(drive(b, o.drive), 0.02);
  }
  function snare(r, o) {
    const n = N(o.len), b = highpass(shape(noise(r, n), (t) => Math.exp(-t * o.dec) * 0.8 + 0.6 * Math.exp(-t * 90)), o.hp); lowpass(b, o.lp || 11000);
    for (let i = 0; i < n; i++) { const t = i / SR, v = (Math.sin(TAU * o.f * t + 3 * Math.exp(-t * 60)) + 0.6 * Math.sin(TAU * o.f * 1.71 * t)) * Math.exp(-t * o.body) * o.tone; b.L[i] += v; b.R[i] += v; }
    return fade(drive(b, 1.6), 0.02);
  }
  function clap(r, len, hp) { return fade(drive(lowpass(highpass(shape(noise(r, N(len)), (t) => { let e = Math.exp(-Math.max(0, t - 0.03) * 16) * (t > 0.03 ? 0.75 : 0); for (const q of [0, 0.011, 0.021, 0.031]) if (t >= q) e += 0.75 * Math.exp(-(t - q) * 330); return e; }), hp || 850), 8500), 1.6), 0.02); }
  function hat(r, dec, len) {
    const n = N(len), b = stereo(n), fs = [3187, 4211, 5323, 6421, 7919, 9241], ph = fs.map(() => r());
    for (let i = 0; i < n; i++) { let m = 0; for (let k = 0; k < 6; k++) { ph[k] = (ph[k] + fs[k] / SR) % 1; m += ph[k] < 0.5 ? 1 : -1; } m /= 6; b.L[i] = m * 0.55 + (r() * 2 - 1) * 0.6; b.R[i] = m * 0.55 + (r() * 2 - 1) * 0.6; }
    return fade(shape(highpass(highpass(b, 6200), 5200), (t) => Math.min(1, t / 0.0006) * Math.exp(-t * dec)), 0.01);
  }
  const tone = (r, f, sweep, dec, len, click) => { const n = N(len), b = mono(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += TAU * (f + sweep * Math.exp(-t * 28)) / SR; b.L[i] = Math.sin(p) * Math.exp(-t * dec) + (r() * 2 - 1) * (click || 0) * Math.exp(-t * 240); } return fade(b, 0.02); };
  const DRUM = {
    kick: (r) => kick(r, { f: 47, sweep: 175, st: 34, dec: 7.2, len: 0.42, click: 0.5, drive: 2.0 }),
    hard: (r) => kick(r, { f: 46, sweep: 230, st: 38, dec: 6.4, len: 0.4, click: 0.8, drive: 4.2 }),
    boom: (r) => kick(r, { f: 43, sweep: 150, st: 30, dec: 5, len: 0.5, click: 0.35, drive: 1.8 }),
    dusty: (r) => lowpass(kick(r, { f: 54, sweep: 105, st: 30, dec: 10, len: 0.32, click: 0.25, drive: 2.4 }), 3000),
    rock: (r) => kick(r, { f: 56, sweep: 90, st: 45, dec: 12, len: 0.3, click: 1.1, drive: 1.7 }),
    snare: (r) => snare(r, { len: 0.34, dec: 15, hp: 420, f: 188, body: 21, tone: 0.75 }),
    trap: (r) => snare(r, { len: 0.3, dec: 19, hp: 900, f: 215, body: 30, tone: 0.55 }),
    dustsnare: (r) => lowpass(snare(r, { len: 0.26, dec: 21, hp: 330, f: 178, body: 24, tone: 0.7 }), 4600),
    clap: (r) => clap(r, 0.36), snap: (r) => clap(r, 0.16, 1900),
    rim: (r) => { const b = tone(r, 1720, 300, 95, 0.07, 0.5); return add(b, tone(r, 460, 0, 60, 0.07, 0), 0.7); },
    hat: (r) => hat(r, 62, 0.09), hat2: (r) => hat(r, 95, 0.06), open: (r) => hat(r, 11, 0.36), ride: (r) => hat(r, 5, 0.8),
    shaker: (r) => shape(highpass(noise(r, N(0.1)), 5200), (t) => Math.sin(Math.PI * Math.min(1, t / 0.085)) ** 2 * 0.7),
    crash: (r) => fade(shape(highpass(noise(r, N(2.6)), 3600), (t) => Math.exp(-t * 2.1) * 0.75 + 0.5 * Math.exp(-t * 30)), 0.3),
    tom: (r) => drive(tone(r, 88, 70, 7.5, 0.5, 0.25), 1.5), tom2: (r) => drive(tone(r, 128, 85, 8, 0.45, 0.25), 1.5),
    taiko: (r) => { const b = drive(tone(r, 58, 62, 4.6, 0.9, 0.5), 2.2), z = lowpass(shape(noise(r, N(0.35)), (t) => Math.exp(-t * 17)), 900); const o = stereo(b.n); add(o, b, 1); add(o, z, 0.7); return o; },
    conga: (r) => tone(r, 235, 35, 15, 0.24, 0.3), conga2: (r) => tone(r, 172, 30, 12, 0.3, 0.3),
    perc: (r) => tone(r, 640, 160, 42, 0.11, 0.35),
    cowb: (r) => INST.cowbell(r, [80], 0.2),
  };
  const FX = {
    riser: (r, d) => { const n = N(d), b = noise(r, n); let i1 = 0, i2 = 0, j1 = 0, j2 = 0; for (let i = 0; i < n; i++) { const u = i / n, f = 300 * Math.pow(30, u), g = Math.tan(Math.PI * f / SR), k = 0.45, a = 1 / (1 + g * (g + k)); let h = (b.L[i] - i2) - 0, v1 = a * (i1 + g * h), v2 = i2 + g * v1; i1 = 2 * v1 - i1; i2 = 2 * v2 - i2; b.L[i] = v1 * u * u * 1.1; h = b.R[i] - j2; v1 = a * (j1 + g * h); v2 = j2 + g * v1; j1 = 2 * v1 - j1; j2 = 2 * v2 - j2; b.R[i] = v1 * u * u * 1.1; } return fade(b, 0.01); },
    tonerise: (r, d, note) => { const n = N(d), b = stereo(n); for (let k = 0; k < 5; k++) { let p = r(); const o = (k - 2) * 0.12; for (let i = 0; i < n; i++) { const u = i / n; p = (p + hz(note + o + 24 * u * u) / SR) % 1; const v = (2 * p - 1) * u * 0.3; if (k & 1) b.L[i] += v; else b.R[i] += v; if (k === 2) b.L[i] += v; } } return fade(lowpass(b, (t) => 500 + 7000 * (t / d) ** 2), 0.01); },
    rev: (r) => { const c = DRUM.crash(r), n = N(1.6), b = stereo(n); for (let i = 0; i < n; i++) { b.L[i] = c.L[n - 1 - i]; b.R[i] = c.R[n - 1 - i]; } return b; },
    impact: (r) => { const n = N(2.4), b = stereo(n), t0 = tone(r, 38, 110, 2.6, 2.4, 0.2), z = lowpass(shape(noise(r, n), (t) => Math.exp(-t * 4)), 1400); add(b, t0, 0.9); add(b, z, 0.45); return fade(drive(b, 1.5), 0.3); },
    down: (r) => shape(lowpass(noise(r, N(1.8)), (t) => 9000 * Math.exp(-t * 2.4) + 200), (t) => Math.exp(-t * 1.6) * 0.8),
    vinyl: (r) => { const n = N(4), b = stereo(n); for (let i = 0; i < n; i++) { b.L[i] = (r() - 0.5) * 0.05; b.R[i] = (r() - 0.5) * 0.05; } for (let k = 0; k < 90; k++) { const p = Math.floor(r() * (n - 200)), g = r() ** 3 * 0.9, pan = r(); for (let i = 0; i < 60; i++) { const v = (r() * 2 - 1) * g * Math.exp(-i / 9); b.L[p + i] += v * pan; b.R[p + i] += v * (1 - pan); } } return lowpass(highpass(b, 500), 6500); },
  };

  // ---------- Stile ----------
  // Muster: 16 Schritte je Takt, Ziffer = Anschlagstärke. in: Abschnitte (I Intro, V Strophe, B Aufbau, D Drop/Refrain, P Pause, O Ausklang).
  const MIN = [[0, 5, 2, 6], [0, 3, 5, 6], [5, 6, 0, 0], [0, 6, 5, 6], [0, 2, 6, 3], [5, 2, 6, 0], [0, 5, 3, 6]];
  const MAJ = [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 5, 0], [0, 2, 3, 4], [3, 0, 4, 5]];
  const JAZZ = [[1, 4, 0, 5], [3, 2, 1, 0], [0, 5, 1, 4], [3, 4, 2, 5]], DARK = [[0, 0, 5, 6], [0, 5, 0, 6], [0, 0, 3, 5], [0, 6, 5, 5]];
  const RHY = {
    hold: [[0, 16]], half: [[0, 8], [8, 8]], quarter: [[0, 4], [4, 4], [8, 4], [12, 4]], eighth: [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, 2]), off: [[2, 2], [6, 2], [10, 2], [14, 2]],
    house: [[0, 2], [3, 2], [6, 2], [10, 2], [13, 2]], future: [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], edm: [[0, 3], [3, 3], [6, 4], [10, 3], [13, 3]], lofi: [[0, 7], [7, 3], [10, 5]], pop: [[0, 6], [6, 4], [10, 6]],
    skank: [[4, 2], [12, 2]], afro: [[3, 2], [6, 2], [10, 3], [14, 2]], strum: [[0, 4], [4, 2], [6, 4], [10, 2], [12, 2], [14, 2]], funk: [[0, 1], [3, 1], [6, 1], [7, 1], [10, 1], [12, 1], [15, 1]], swell: [[0, 32]], ost: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14].map((s) => [s, 1]),
  };
  const G = {
    edm: { label: "EDM", re: /\bedm\b|festival|big ?room|electro\b|elektro(?!n)|dance|party|club/, bpm: [126, 130], prog: MIN, form: "edm", tilt: 1, sc: 0.78, dr: { k: "9...9...9...9...", c: "....9.......9...", h: "2.6.2.6.2.6.2.62", o: "..7...7...7...7." }, kit: { k: "kick", c: "clap", h: "hat", o: "open" }, bass: ["saw", "gallop"],
      parts: [["chord", "supersaw", "edm", "DB", 1], ["pad", "pad", "hold", "IVPBO", 0.55], ["arp", "pluck", "up", "VBO", 0.5], ["hook", "superlead", "", "D", 0.95], ["hook", "pluck", "", "IP", 0.6], ["counter", "bell", "", "D", 0.28]] },
    house: { label: "House", re: /house|disco|ibiza|sommer|strand|summer|beach/, bpm: [122, 125], prog: MIN.concat(MAJ), size: 4, form: "edm", sc: 0.7, swing: 0.1, dr: { k: "9...9...9...9...", c: "....8.......8...", h: "3.5.3.5.3.5.3.5.", o: "..7...7...7...7.", p: "...4..3....4..3." }, kit: { k: "kick", c: "clap", h: "shaker", o: "open", p: "conga" }, bass: ["fm", "house"],
      parts: [["chord", "stab", "house", "VDB", 0.85], ["chord", "organ", "off", "D", 0.42], ["pad", "strings", "hold", "IPD", 0.42], ["hook", "chop", "", "D", 0.75], ["hook", "softpluck", "", "IPV", 0.5]] },
    deep: { label: "Deep House", re: /deep|lounge|sunset|cafe/, bpm: [118, 122], prog: MIN, size: 5, form: "edm", sc: 0.6, swing: 0.12, tilt: 2.5, dr: { k: "9...9...9...9...", c: "....7.......7...", h: "2.5.2.5.2.5.2.53", o: "..5...5...5...5.", p: "..3..4....3..4.." }, kit: { k: "boom", c: "snap", h: "shaker", o: "open", p: "rim" }, bass: ["sub", "house"],
      parts: [["chord", "epiano", "lofi", "IVDBP", 0.75], ["pad", "air", "hold", "PDI", 0.4], ["hook", "whistle", "", "D", 0.5], ["arp", "kalimba", "third", "DVO", 0.4]] },
    techno: { label: "Techno", re: /techno|berlin|rave|warehouse|industrial|acid|hard ?style|schranz/, bpm: [132, 138], prog: DARK, scale: "phryg", form: "edm", sc: 0.85, dr: { k: "9...9...9...9...", c: "....5.......5...", h: "3575357535753575", o: "..8...8...8...8.", p: "...5....4..5...." }, kit: { k: "hard", c: "clap", h: "hat2", o: "open", p: "rim" }, bass: ["saw", "roll"],
      parts: [["arp", "stab", "acid", "VDBO", 0.75], ["pad", "pad", "hold", "IPBD", 0.45], ["hook", "synth80", "", "D", 0.5], ["counter", "bell", "", "PD", 0.22]] },
    trance: { label: "Trance", re: /trance|psy/, bpm: [136, 140], prog: MIN, form: "edm", sc: 0.8, tilt: 1, dr: { k: "9...9...9...9...", c: "....8.......8...", h: "3.5.3.5.3.5.3.53", o: "..8...8...8...8." }, kit: { k: "kick", c: "clap", h: "hat", o: "open" }, bass: ["saw", "roll"],
      parts: [["chord", "supersaw", "future", "D", 0.6], ["pad", "strings", "hold", "IPBD", 0.6], ["arp", "pluck", "up", "VDBP", 0.55], ["hook", "superlead", "", "D", 1], ["hook", "piano", "", "P", 0.8]] },
    future: { label: "Future Bass", re: /future|kawaii|wobble|melodic|drop.*(?:cute|süß)/, bpm: [146, 152], prog: [[3, 4, 2, 5], [3, 4, 5, 0], [5, 3, 0, 4]], mode: "maj", size: 4, form: "edm", half: 1, sc: 0.7, tilt: 1, dr: { k: "9.....7...8.....", s: "........9.......", h: "5.5.55555.5.5545", o: "............5..." }, kit: { k: "kick", s: "trap", h: "hat", o: "open", c: "clap" }, bass: ["b808", "follow"],
      parts: [["chord", "supersaw", "future", "D", 1.05], ["chord", "epiano", "lofi", "IVPO", 0.7], ["pad", "choir", "hold", "PB", 0.45], ["arp", "bell", "updown", "VBD", 0.34], ["hook", "chop", "", "D", 0.85], ["hook", "pluck", "", "VP", 0.5]] },
    dubstep: { label: "Dubstep", re: /dubstep|brostep|riddim|wub/, bpm: [140, 142], prog: DARK, form: "edm", half: 1, sc: 0.65, dr: { k: "9.....7...9.....", s: "........9.......", h: "5.4.5.4.5.4.5.44" }, kit: { k: "hard", s: "snare", h: "hat", c: "clap" }, bass: ["reese", "wub"],
      parts: [["chord", "supersaw", "half", "D", 0.5], ["pad", "strings", "hold", "IPB", 0.6], ["hook", "piano", "", "IP", 0.8], ["hook", "sawlead", "", "D", 0.7], ["arp", "pluck", "up", "VB", 0.45]] },
    dnb: { label: "Drum and Bass", re: /drum ?(?:and|n|&|'n'|und) ?bass|\bdnb\b|jungle|liquid/, bpm: [172, 175], prog: MIN, size: 4, form: "edm", sc: 0.45, dr: { k: "9.........8.....", s: "....9.......9...", h: "5.6.5.6.5.6.5.65", g: ".......3.3.....3", o: "......5........." }, kit: { k: "rock", s: "snare", g: "dustsnare", h: "hat", o: "open", c: "clap" }, bass: ["reese", "dnb"],
      parts: [["pad", "strings", "hold", "IVPD", 0.55], ["chord", "epiano", "lofi", "VDP", 0.5], ["hook", "chop", "", "D", 0.65], ["hook", "piano", "", "IP", 0.8], ["arp", "bell", "updown", "DB", 0.26]] },
    phonk: { label: "Phonk", re: /phonk|drift|edit-?(?:song|musik|audio)|gym|workout|training|aggressiv/, bpm: [128, 138], prog: DARK, scale: "phryg", form: "edm", sc: 0.75, tilt: 1, dr: { k: "9..9..9...9..9..", c: "....9.......9...", h: "6.6.6.6.6.6.6.66", o: "..5.......5....." }, kit: { k: "hard", c: "clap", h: "hat", o: "open", s: "snare" }, bass: ["phonk", "follow"],
      parts: [["hook", "cowbell", "", "DVB", 1.05], ["pad", "choir", "hold", "IPD", 0.5], ["chord", "stab", "off", "D", 0.4], ["hook", "piano", "", "IP", 0.7]] },
    trap: { label: "Trap", re: /trap|\brap|hip-?hop beat|type ?beat|808|gangster|atlanta/, bpm: [138, 146], prog: MIN.concat(DARK), scale: "harm", form: "song", half: 1, sc: 0.35, dr: { k: "9.....6...8..6..", s: "........9.......", h: "7.5.7.5.7.5.7.5." }, kit: { k: "boom", s: "trap", h: "hat2", o: "open", c: "clap" }, bass: ["b808", "follow"], rolls: 1,
      parts: [["hook", "bell", "", "IVDO", 0.8], ["pad", "strings", "hold", "DP", 0.45], ["chord", "piano", "half", "VDPI", 0.55], ["counter", "whistle", "", "D", 0.35], ["pad", "choir", "hold", "D", 0.3]] },
    drill: { label: "Drill", re: /drill/, bpm: [140, 144], prog: DARK, scale: "harm", form: "song", half: 1, sc: 0.35, dr: { k: "9.....7......7..", s: "......6......9..", h: "7..7..7.7..7..7." }, kit: { k: "boom", s: "trap", h: "hat2", o: "open", c: "clap" }, bass: ["b808", "slide"], rolls: 1,
      parts: [["hook", "piano", "", "IVDO", 0.85], ["pad", "strings", "hold", "DVP", 0.5], ["counter", "stacc", "", "D", 0.5], ["pad", "choir", "hold", "DP", 0.35]] },
    lofi: { label: "Lo-Fi", re: /lo-?fi|chill|entspann|lernen|study|gemütlich|kaffee|regen|relax|schlaf(?!lied)|ruhig/, bpm: [74, 84], prog: JAZZ, mode: "maj", size: 5, form: "song", swing: 0.24, sc: 0.35, tilt: 1, vinyl: 1, dr: { k: "8.....4..7......", s: "....7.......7...", h: "4.5.4.5.4.5.4.54", g: ".......2......2." }, kit: { k: "dusty", s: "dustsnare", g: "rim", h: "hat2", c: "snap", o: "open" }, mix: [0.8, 0.62, 1.4, 1.4], bass: ["finger", "lofi"],
      parts: [["chord", "epiano", "lofi", "IVDPO", 0.95], ["hook", "softpiano", "", "VDO", 0.62], ["hook", "kalimba", "", "D", 0.3], ["pad", "air", "hold", "DP", 0.26], ["counter", "nylon", "", "DP", 0.4]] },
    pop: { label: "Pop", re: /\bpop\b|radio|ohrwurm|fröhlich|happy|gute laune|liebe|love|urlaub/, bpm: [104, 118], prog: MAJ, mode: "maj", form: "song", sc: 0.5, tilt: 0.5, dr: { k: "9.....5.8.......", s: "....9.......9...", h: "5.4.5.4.5.4.5.44", p: "...3......3....." }, kit: { k: "kick", s: "snare", c: "clap", h: "hat", o: "open", p: "shaker" }, bass: ["fm", "pop"],
      parts: [["chord", "piano", "pop", "IVDP", 0.8], ["chord", "guitar", "strum", "VD", 0.45], ["pad", "strings", "hold", "DP", 0.45], ["hook", "synth80", "", "D", 0.75], ["hook", "chop", "", "D", 0.4], ["hook", "softpluck", "", "IV", 0.55], ["arp", "kalimba", "updown", "D", 0.24]] },
    synthwave: { label: "Synthwave", re: /synth ?wave|retro ?wave|80er|80s|outrun|cyberpunk|neon|nachtfahrt|night ?drive/, bpm: [98, 112], prog: MIN, form: "song", sc: 0.5, dr: { k: "9.......9.......", s: "....9.......9...", h: "5.4.5.4.5.4.5.4.", t: "..............6." }, kit: { k: "kick", s: "snare", h: "hat", o: "open", t: "tom", c: "clap" }, gated: 1, bass: ["saw", "eight"],
      parts: [["pad", "pad", "hold", "IVDPO", 0.7], ["chord", "supersaw", "half", "D", 0.45], ["arp", "pluck", "up", "IVDO", 0.5], ["hook", "synth80", "", "D", 0.9], ["hook", "bell", "", "PI", 0.5]] },
    rock: { label: "Rock", re: /rock|metal|punk|gitarre|band\b/, bpm: [128, 152], prog: MIN.concat(MAJ), form: "song", sc: 0, room: 0.3, mix: [0.95, 0.6, 1.05, 1.35], tilt: 0, dr: { k: "9.....8.9.8.....", s: "....9.......9...", h: "7.5.7.5.7.5.7.5." }, kit: { k: "rock", s: "snare", h: "open", o: "open", t: "tom", c: "crash" }, hatg: 0.5, bass: ["finger", "eight"], live: 1,
      parts: [["power", "power", "edm", "DB", 0.95], ["power", "power", "half", "V", 0.55], ["chord", "guitar", "strum", "IVP", 0.7], ["hook", "solo", "", "D", 0.8], ["hook", "guitar", "", "IP", 0.7], ["pad", "organ", "hold", "D", 0.3]] },
    epic: { label: "Filmmusik", re: /episch|epic|orchest|film|trailer|cinematic|helden|schlacht|battle|krieg|ritter|drache|fantasy|abenteuer|boss/, bpm: [92, 110], prog: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 4], [5, 6, 0, 0]], scale: "harm", form: "epic", sc: 0, tilt: 3, mix: [0.62, 0.35, 1.5, 1.6], dr: { t: "9..7..7.9..7..75", k: "9.......7......." }, kit: { t: "taiko", k: "boom", c: "crash", s: "taiko", h: "shaker", o: "open" }, bass: ["reese", "hold"], live: 1,
      parts: [["arp", "stacc", "ost", "VBD", 0.95], ["pad", "strings", "hold", "IVBDPO", 0.7], ["brass", "brass", "half", "D", 0.75], ["hook", "brass", "", "D", 0.95], ["pad", "choir", "hold", "D", 0.6], ["hook", "piano", "", "IPO", 0.9], ["hook", "strings", "", "DV", 0.6], ["counter", "strings", "", "D", 0.4], ["counter", "bell", "", "PI", 0.3]] },
    piano: { label: "Klavier", re: /klavier|piano|traurig|sad|melanchol|herzschmerz|romantisch|hochzeit|emotional|ballade|klassik|classical|schlaflied/, bpm: [66, 82], prog: MIN.concat(MAJ), form: "calm", sc: 0, wet: 1.5, tilt: 4, mix: [1, 1, 1.35, 1.5], dr: {}, kit: {}, bass: null, live: 1,
      parts: [["lh", "piano", "", "IVDPO", 0.62], ["hook", "piano", "", "IVDPO", 0.95], ["pad", "strings", "hold", "DV", 0.42], ["counter", "strings", "", "D", 0.35]] },
    ambient: { label: "Ambient", re: /ambient|medit|weltraum|space|sphär|traum|dream|natur|yoga|atmosph/, bpm: [64, 74], prog: MAJ.concat(MIN), size: 5, form: "calm", sc: 0, tilt: 2, mix: [1, 0.4, 1.4, 1.5], dr: {}, kit: {}, bass: ["sub", "hold"], wet: 1.7,
      parts: [["pad", "pad", "hold", "IVDPO", 0.8], ["pad", "air", "hold", "VDP", 0.5], ["hook", "bell", "", "VDP", 0.45], ["arp", "kalimba", "third", "D", 0.3], ["counter", "softpiano", "", "DPO", 0.5]] },
    jazz: { label: "Jazz", re: /jazz|swing|blues|bar\b|saxo|noir/, bpm: [112, 138], prog: JAZZ, mode: "maj", size: 4, form: "song", swing: 0.32, sc: 0, live: 1, tilt: 1, mix: [0.9, 0.8, 1.3, 1.4], dr: { r: "6...6.5.6...6.5.", h: "....5.......5...", k: "3.......2.......", g: ".......2.....3.." }, kit: { r: "ride", h: "hat2", k: "rock", g: "dustsnare", s: "dustsnare", c: "crash", o: "open" }, bass: ["finger", "walk"],
      parts: [["chord", "piano", "afro", "VDPIO", 0.6], ["hook", "epiano", "", "VD", 0.8], ["hook", "whistle", "", "P", 0.5], ["counter", "nylon", "", "D", 0.5]] },
    reggaeton: { label: "Reggaeton", re: /reggaeton|latin|dembow|salsa|spanisch|perreo/, bpm: [90, 98], prog: MIN, form: "song", sc: 0.5, dr: { k: "9...7...9...7...", s: "...8..7....8..7.", h: "4.4.4.4.4.4.4.4.", p: "..3....3..3....." }, kit: { k: "kick", s: "trap", h: "shaker", p: "conga2", c: "clap", o: "open" }, bass: ["b808", "dembow"],
      parts: [["chord", "pluck", "afro", "VDI", 0.7], ["pad", "pad", "hold", "DP", 0.45], ["hook", "whistle", "", "D", 0.7], ["hook", "nylon", "", "IVP", 0.7], ["counter", "chop", "", "D", 0.4]] },
    afro: { label: "Afrobeats", re: /afro|amapiano|africa|tropical|tropisch|dancehall|reggae|karibik/, bpm: [102, 112], prog: MIN.concat(MAJ), size: 4, form: "song", swing: 0.08, sc: 0.4, dr: { k: "9.....7.8.......", s: "...6..6....6..6.", h: "5.35.35.5.35.35.", p: "..5..4..5..5..4.", q: "....4......4...." }, kit: { k: "boom", s: "rim", h: "shaker", p: "conga", q: "conga2", c: "snap", o: "open" }, bass: ["b808", "afro"],
      parts: [["chord", "epiano", "afro", "IVDP", 0.75], ["arp", "kalimba", "third", "VDO", 0.5], ["pad", "air", "hold", "DP", 0.35], ["hook", "nylon", "", "DI", 0.75], ["counter", "chop", "", "D", 0.4]] },
    funk: { label: "Funk", re: /funk|groove|70er|soul/, bpm: [104, 114], prog: [[0, 3, 0, 4], [0, 3, 6, 3], [0, 0, 3, 4]], scale: "dor", size: 4, form: "song", swing: 0.12, sc: 0.2, live: 1, dr: { k: "9..6..7...8.....", s: "....9.......9...", g: ".......3.3.....3", h: "7564756475647564" }, kit: { k: "rock", s: "snare", g: "dustsnare", h: "hat2", o: "open", c: "clap", p: "conga" }, bass: ["finger", "funk"],
      parts: [["chord", "funk", "funk", "VDBO", 0.7], ["chord", "organ", "afro", "D", 0.4], ["chord", "epiano", "lofi", "IVP", 0.6], ["hook", "brass", "", "D", 0.8], ["counter", "stacc", "", "D", 0.35]] },
    chip: { label: "8-Bit", re: /8-?bit|chip|gameboy|retro ?(?:game|spiel)|pixel|arcade|nintendo|videospiel|game/, bpm: [138, 160], prog: MAJ.concat(MIN), form: "song", sc: 0.25, tilt: -2, mix: [0.85, 0.6, 1, 1.25], dr: { k: "9...9...9...9...", s: "....8.......8...", h: "5.4.5.4.5.4.5.44" }, kit: { k: "kick", s: "snare", h: "hat2", c: "snap", o: "open" }, bass: ["tri", "octave"],
      parts: [["arp", "pulse", "fast", "VDPB", 0.5], ["pad", "synth80", "hold", "DP", 0.4], ["hook", "square", "", "VDIO", 0.95], ["counter", "pulse", "", "D", 0.4], ["hook", "bell", "", "D", 0.25]] },
  };
  const SCALES = { min: [0, 2, 3, 5, 7, 8, 10], maj: [0, 2, 4, 5, 7, 9, 11], harm: [0, 2, 3, 5, 7, 8, 11], phryg: [0, 1, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10] };
  const NAMES = ["C", "Cis", "D", "Es", "E", "F", "Fis", "G", "As", "A", "B", "H"];
  const WORDS = { hell: ["Goldene Stunde", "Himmelblau", "Erster Sommer", "Barfuß", "Fensterplatz", "Rückenwind", "Honigmond", "Sonnenallee", "Leichtes Gepäck", "Offenes Dach"], dunkel: ["Nachtschicht", "Schwarzes Glas", "Kein Signal", "Letzte Bahn", "Schattenboxer", "Unter Strom", "Tiefdruck", "Beton und Neon", "Drei Uhr Dreißig", "Kaltstart"], ruhig: ["Zwischen den Zeilen", "Regen am Fenster", "Stiller Raum", "Papierboote", "Später Abend", "Halbschlaf", "Leiser Tag", "Wolkenbruch", "Lange nichts gehört", "Winterlicht"], gross: ["Letzter Aufstieg", "Eisenkrone", "Der Berg ruft zurück", "Zeitalter aus Feuer", "Sturmwache", "Titanen", "Vor dem Tor", "Heimkehr", "Neun Königreiche", "Aschefeld"] };

  /** Änderungswunsch zum letzten Song („schneller“, „dunkler“, „als Techno“): gleiche Melodie, nur das Genannte anders. */
  function change(from, wish, o) {
    const text = String(wish || "").toLowerCase(), has = (re) => re.test(text);
    const fresh = has(/noch\s?(?:mal|ein)|neu|ander|again|another/), named2 = Object.keys(G).find((k) => G[k].re.test(text)), a = spec(wish, { seed: fresh ? hash(from.seed + "|" + (o.salt || "n")) : from.seed, genre: named2 ? undefined : from.genre });
    const speed = has(/schneller|faster|mehr tempo/) ? 1.15 : has(/langsamer|slower|ruhiger|calmer/) ? 0.86 : 1, long = has(/länger|longer/) ? 1.5 : has(/kürzer|shorter/) ? 0.6 : 1;
    const keyed = has(/\bin\s+\S+[- ]?(?:moll|dur)/), dark = has(/dunkler|düster|trauriger|darker|sadder/), glad = has(/fröhlich|heller|happier|brighter/);
    if (!has(/\d\s*bpm/) && a.genre === from.genre) a.bpm = clamp(Math.round(from.bpm * speed), 50, 200); else if (speed !== 1 && !has(/\d\s*bpm/)) a.bpm = clamp(Math.round(a.bpm * speed), 50, 200);
    if (!has(/\d\s*(?:s|m)/)) a.seconds = clamp(Math.round(from.seconds * long), 15, 300);
    if (!keyed && !fresh) { a.key = dark && from.mode === "min" ? (from.key + 9) % 12 : from.key; a.mode = dark ? "min" : glad ? "maj" : from.mode; }
    a.noDrums = a.noDrums || (!!from.noDrums && !has(/mit (?:schlagzeug|drums|beat)/)); if (!fresh && !dark && !glad && a.genre === from.genre) a.title = from.title;
    return named(a);
  }
  /** Aus einem Wunsch in normaler Sprache einen Bauplan machen. o.from = Plan des letzten Songs, der geändert werden soll. */
  function spec(wish, o) {
    o = o || {}; if (o.from) return change(o.from, wish, o); const text = String(wish || "").toLowerCase(), seed = o.seed == null ? hash(text + "|" + (o.salt || "")) : o.seed >>> 0, r = rng(seed ^ 0x51ed);
    let id = o.genre && G[o.genre] ? o.genre : "", at = 1e9;
    if (!id) for (const k of Object.keys(G)) { const m = G[k].re.exec(text); if (m && (m.index < at - 0.5)) { at = m.index; id = k; } }
    // Genaue Namen schlagen Stimmungen („trauriger Trap“ ist Trap).
    if (!o.genre) for (const k of ["dnb", "future", "deep", "synthwave", "reggaeton", "phonk", "drill", "trap", "techno", "trance", "dubstep", "jazz", "lofi", "house", "rock", "ambient", "chip", "afro", "funk", "piano"]) { const w = { dnb: /drum ?(?:and|n|&|'n'|und) ?bass|\bdnb\b/, future: /future ?bass/, deep: /deep ?house/, piano: /klavier|piano/, chip: /8-?bit|chiptune/, lofi: /lo-?fi/, trap: /trap/, funk: /\bfunk/ }[k] || new RegExp(k); if (w.test(text)) { id = k; break; } }
    if (!id) id = r.pick(["edm", "house", "pop", "synthwave", "lofi", "future"]);
    const g = G[id], sad = /traurig|sad|melanchol|dunkel|dark|düster|böse|wütend|horror|grusel|einsam/.test(text), glad = /fröhlich|happy|gute laune|hell|sonn|süß|lustig|sommer|glücklich/.test(text);
    let mode = g.mode || (g.scale ? "min" : (g.prog.length > 8 ? r.pick(["min", "maj"]) : "min")); if (sad) mode = "min"; else if (glad && !g.scale) mode = "maj";
    const slow = /langsam|slow/.test(text), fast = /schnell|fast|hektisch/.test(text), mb = /(\d{2,3})\s*bpm/.exec(text);
    const bpm = clamp(o.bpm || (mb ? +mb[1] : Math.round(r.r(g.bpm[0], g.bpm[1]) * (slow ? 0.88 : fast ? 1.1 : 1))), 50, 200);
    const km = /\bin\s+(cis|dis|es|fis|gis|as|[a-h])[- ]?(moll|dur)\b/.exec(text), KEY = { c: 0, cis: 1, d: 2, dis: 3, es: 3, e: 4, f: 5, fis: 6, g: 7, gis: 8, as: 8, a: 9, b: 10, h: 11 };
    if (km) mode = km[2] === "dur" ? "maj" : "min"; const key = km ? KEY[km[1]] : r.pick([0, 2, 3, 4, 5, 7, 9, 10]);
    const min = /(\d+(?:[.,]\d+)?)\s*(?:min|minute)/.exec(text), sec = /(\d+)\s*(?:sek|sec|s\b)/.exec(text);
    const seconds = clamp(Math.round(o.seconds || (min ? parseFloat(min[1].replace(",", ".")) * 60 : 0) + (sec ? +sec[1] : 0) || 120), 15, 300);
    const mood = id === "epic" ? "gross" : /piano|ambient|lofi|jazz|deep/.test(id) ? "ruhig" : mode === "maj" ? "hell" : "dunkel";
    return { v: 1, genre: id, label: g.label, bpm, key, mode, keyName: NAMES[key] + (mode === "maj" ? "-Dur" : "-Moll"), seconds, seed, title: o.title || r.pick(WORDS[mood]), noDrums: /ohne (?:schlagzeug|drums|beat)/.test(text), wantsVocals: /gesang|singt|singen|gesungen|vocals?|lyrics|songtext|text über|mit stimme/.test(text) };
  }

  // ---------- Aufbau eines Songs ----------
  const FORMS = {
    edm: [["I", 4], ["V", 8], ["B", 4], ["D", 16], ["P", 8], ["B", 4], ["D", 16], ["O", 4]],
    song: [["I", 4], ["V", 8], ["D", 8], ["V", 8], ["D", 8], ["P", 4], ["D", 8], ["O", 4]],
    epic: [["I", 4], ["V", 8], ["B", 4], ["D", 8], ["P", 4], ["B", 4], ["D", 12], ["O", 2]],
    calm: [["I", 4], ["V", 8], ["D", 8], ["P", 4], ["V", 8], ["D", 8], ["O", 4]],
  };
  function plan(form, bars) {
    let f = FORMS[form].map((x) => x.slice()); const total = (l) => l.reduce((a, x) => a + x[1], 0);
    if (bars < 14) f = form === "edm" || form === "epic" ? [["B", 2], ["D", 8]] : [["V", 4], ["D", 6]]; else if (bars < 26) f = form === "edm" || form === "epic" ? [["I", 2], ["V", 4], ["B", 4], ["D", 8], ["O", 2]] : [["I", 2], ["V", 6], ["D", 8], ["O", 2]]; else if (bars < 44) f = form === "edm" || form === "epic" ? [["I", 4], ["V", 8], ["B", 4], ["D", 16], ["O", 4]] : [["I", 4], ["V", 8], ["D", 8], ["P", 4], ["D", 8], ["O", 4]];
    const k = bars / total(f); f.forEach((x) => { const q = x[1] * k >= 6 ? 4 : 2; x[1] = Math.max(2, Math.round(x[1] * k / q) * q); });
    for (let guard = 0; guard < 40 && total(f) !== bars; guard++) { const d = total(f) > bars ? -1 : 1, pool = f.filter((x) => (d > 0 ? x[0] !== "B" : x[1] > 3 && x[0] !== "B")); if (!pool.length) break; const x = pool.reduce((a, b) => (d > 0 ? (a[1] % 4 ? a : b[1] % 4 ? b : a[1] <= b[1] ? a : b) : (a[1] >= b[1] ? a : b))), step = Math.min(2, Math.abs(bars - total(f))); x[1] += d * step; }
    let at = 0; return f.map(([k2, n], i) => { const s = { k: k2, n, at, i, rep: f.slice(0, i).filter((y) => y[0] === k2).length }; at += n; return s; });
  }
  /** Einprägsame Melodie: Motiv, Antwort, Wiederholung, Schluss. Viele Entwürfe, der beste gewinnt. */
  const MOTIF = { dance: [[[0, 3], [3, 3], [6, 2], [8, 4], [12, 4]], [[0, 2], [2, 2], [4, 2], [6, 4], [10, 2], [12, 4]], [[0, 3], [3, 3], [6, 4], [10, 3], [13, 3]], [[0, 4], [4, 2], [6, 4], [10, 6]], [[2, 2], [4, 2], [6, 2], [8, 6], [14, 2]]], calm: [[[0, 6], [6, 2], [8, 8]], [[0, 4], [4, 4], [8, 6], [14, 2]], [[0, 8], [8, 4], [12, 4]], [[2, 2], [4, 4], [8, 8]], [[0, 12], [12, 4]]], cow: [[[0, 2], [3, 2], [6, 2], [8, 1], [10, 2], [12, 2], [14, 2]], [[0, 1], [2, 1], [3, 2], [6, 2], [8, 2], [11, 2], [14, 2]]], fast: [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4]], [[0, 3], [3, 1], [4, 2], [6, 2], [8, 3], [11, 1], [12, 4]]] };
  function hook(r, song, chords, style, center) {
    const sc = song.scale === SCALES.harm ? SCALES.min : song.scale, len = sc.length, deg = (d) => song.root + 12 * Math.floor(d / len) + sc[((d % len) + len) % len], cd = Math.round((center - song.root) / 12 * len); let best = null, bs = -1e9;
    for (let tr = 0; tr < 60; tr++) {
      const lib = MOTIF[style], A = r.pick(lib), Bb = r.pick(lib), mv = A.map((_, i) => (i ? r.pick([-2, -1, -1, 1, 1, 1, 2, 2, -3, 3, 0]) : 0)), mv2 = Bb.map((_, i) => (i ? r.pick([-1, -1, -2, 1, 1, 2, 0, -3]) : 0)), start = cd + r.i(-1, 3), notes = [];
      for (let bar = 0; bar < 8; bar++) {
        const ans = bar % 2 === 1, end = bar === 3 || bar === 7, m = ans ? Bb : A, w = ans ? mv2 : mv, ch = chords[bar % chords.length]; let d = start + (ans ? r.pick([0, 1, 2]) * (bar % 4 === 1 ? 1 : 0) : bar >= 4 && bar < 6 ? 2 : 0);
        m.forEach(([s, l], i) => {
          if (end && s >= 10 && i) return; d += w[i]; while (d - cd > 7) d -= 3; while (d - cd < -5) d += 3;
          const last = end && (i === m.length - 1 || m[i + 1][0] >= 10), strong = s % 8 === 0 || l >= 4 || last; let q = d;
          if (strong) { let bd = 99; for (let c = d - 3; c <= d + 3; c++) { const pc = ((deg(c) % 12) + 12) % 12; if (ch.pcs.indexOf(pc) >= 0 && ch.pcs.indexOf(pc) < 3 && Math.abs(c - d) + (last && bar === 7 && ch.pcs[0] !== pc ? 1.5 : 0) < bd) { bd = Math.abs(c - d) + (last && bar === 7 && ch.pcs[0] !== pc ? 1.5 : 0); q = c; } } }
          notes.push([bar * 16 + s, last ? Math.min(12, 16 - s) : l, deg(q), strong ? 1 : 0.8]); if (strong) d = q;
        });
      }
      const p = notes.map((n) => n[2]), lo = Math.min(...p), hi = Math.max(...p), iv = p.slice(1).map((x, i) => Math.abs(x - p[i])); let rep = 0, run = 0; iv.forEach((x) => { run = x ? 0 : run + 1; rep = Math.max(rep, run); });
      const step = iv.filter((x) => x > 0 && x <= 2).length / iv.length, leap = iv.filter((x) => x > 7).length; let harsh = 0; notes.forEach((n) => { if (n[1] >= 3) { const ch = chords[Math.floor(n[0] / 16) % chords.length]; if (ch.pcs.some((c) => ((c + 1 - n[2]) % 12 + 12) % 12 === 0)) harsh++; } });
      const s = -Math.abs(hi - lo - 11) * 0.7 - Math.abs(step - 0.58) * 9 - leap * 2.2 - Math.max(0, rep - 1) * 2 - p.filter((x) => x === hi).length * 0.5 - harsh * 1.6 - Math.abs((lo + hi) / 2 - center) * 0.35 + r() * 1.2; if (s > bs) { bs = s; best = notes; }
    }
    return best;
  }

  /** Song anlegen. run(n) rechnet n Samples weiter, so kann schon während des Rechnens abgespielt werden. */
  function create(sp, probe) {
    const g = G[sp.genre] || G.edm, r = rng(sp.seed), step = 60 / sp.bpm / 4 * SR, barN = step * 16, bars = Math.max(8, Math.round(sp.seconds * SR / barN)), secs = probe ? probe.secs : plan(g.form, bars);
    const nB = secs[secs.length - 1].at + secs[secs.length - 1].n, total = Math.ceil(nB * barN + SR * 2.6), song = { spec: sp, sections: secs.map((s) => ({ kind: s.k, from: s.at * barN / SR, to: (s.at + s.n) * barN / SR })), total, pos: 0, L: new Float32Array(probe ? 0 : total), R: new Float32Array(probe ? 0 : total), rate: SR, done: false };
    song.scale = SCALES[g.scale && sp.mode === "min" ? g.scale : sp.mode === "maj" ? "maj" : "min"]; song.root = 48 + sp.key;
    // Harmonie: gut klingende Folgen, Stimmen wandern möglichst wenig
    const major = sp.mode === "maj", progs = g.prog.filter((p) => g.prog.length < 9 || (major ? MAJ : MIN.concat(DARK)).indexOf(p) >= 0), p1 = r.pick(progs), p2 = r.pick(progs), size = g.size || 3, sc = major ? SCALES.maj : g.scale === "harm" ? SCALES.min : song.scale;
    const chord = (d, lo) => { const pcs = []; for (let k = 0; k < size; k++) { const q = d + k * 2; let s = sc[q % 7]; if (g.scale === "harm" && d % 7 === 4 && k === 1) s = 11; pcs.push((sp.key + s) % 12); } return { d, pcs, root: pcs[0] }; };
    const prA = p1.map((d) => chord(d)), prB = (g.form === "song" || g.form === "calm" ? p2 : p1).map((d) => chord(d));
    const voicing = (list, center, count) => { let prev = null; return list.map((c) => { let best = null, bs = 1e9; for (let inv = 0; inv < c.pcs.length; inv++) for (let oc = 2; oc < 7; oc++) { const v = []; let m = oc * 12 + c.pcs[inv]; for (let k = 0; k < Math.min(count || 9, c.pcs.length); k++) { const pc = c.pcs[(inv + k) % c.pcs.length]; while (m % 12 !== pc) m++; v.push(m); m++; } const mid = v.reduce((a, b) => a + b, 0) / v.length; let s = Math.abs(mid - center) * 1.2; if (prev) v.forEach((x, k) => { s += Math.abs(x - (prev[k] == null ? x : prev[k])) * 0.6; }); for (let k = 1; k < v.length; k++) if (v[k] - v[k - 1] === 1) s += 5; if (s < bs) { bs = s; best = v; } } prev = best; return best; }); };
    const V = { A: voicing(prA, 62), B: voicing(prB, 62), padA: voicing(prA, 60, 4), padB: voicing(prB, 60, 4) };
    const style = sp.genre === "phonk" ? "cow" : /piano|ambient|epic|lofi|deep|synthwave/.test(sp.genre) ? "calm" : sp.genre === "chip" || sp.genre === "funk" ? "fast" : "dance";
    const HK = { A: hook(r, song, prA, style, 74), V: hook(r, song, prB, "calm", 69), C: hook(r, song, prA, "calm", 81), D: hook(r, song, prB, "calm", 81) };
    const progOf = (s) => (s.k === "V" || s.k === "I" || s.k === "O") && prB !== prA ? "B" : "A";
    // Klangspeicher: jede Note nur einmal berechnen, zwei Varianten gegen Maschinengefühl
    const cache = probe ? probe.cache : new Map(); song.cache = cache; let held = 0;
    const get = (kind, name, notes, hold, extra) => { const h = Math.round(hold / SR * 50) / 50, key = kind + name + notes + "|" + h + "|" + (extra || "") + "|" + (r() * 2 | 0); let b = cache.get(key); if (b) return b; if (held > 14e6) { cache.clear(); held = 0; } b = kind === "b" ? BASS[name](r, notes, h, extra) : kind === "i" ? INST[name](r, notes, h) : kind === "d" ? DRUM[name](r) : FX[name](r, h, extra); if (kind === "d") { let p = 0; for (let i = 0; i < b.n; i++) p = Math.max(p, Math.abs(b.L[i])); const q = 1 / (p || 1); for (const x of b.R !== b.L ? [b.L, b.R] : [b.L]) for (let i = 0; i < b.n; i++) x[i] *= q; } else if (kind !== "f") level(b, 0.12); held += b.n * 2; cache.set(key, b); return b; };
    // Mischpult: 0 Schlagzeug, 1 Bass, 2 Musik (Filterfahrt), 3 Melodie, 4 Effekte
    const live = []; const put = (t, b, gain, bus, pan, rev, dly) => { const p = clamp(pan || 0, -1, 1); live.push({ t: Math.max(song.pos, Math.round(t)), b, gl: gain * Math.min(1, 1 - p), gr: gain * Math.min(1, 1 + p), bus, rev: (rev || 0) * (g.dry ? 0.25 : g.wet || 1), dly: (dly || 0) * (g.dry ? 0.3 : 1) }); };
    const kicks = []; const wet = { hook: [0.3, 0.26], chord: [0.2, 0.04], pad: [0.32, 0], arp: [0.22, 0.22], counter: [0.42, 0.3], brass: [0.35, 0], power: [0.1, 0], lh: [0.22, 0] };
    const swing = (s) => (s % 2 ? (g.swing || 0) * step : 0), hum = (a) => (r() - 0.35) * a * SR * (g.live ? 1.6 : 1), vel = (v) => Math.pow(v / 9, 1.35);
    const dg = { k: 0.92, s: 0.6, c: 0.5, h: 0.17 * (g.hatg || 1), o: 0.17, p: 0.2, g: 0.28, t: 0.62, r: 0.2, q: 0.2 }, dp = { h: 0.16, o: -0.22, p: 0.4, q: -0.42, g: -0.1, r: 0.3, t: -0.15 };
    const hit = (t, k, v, pan) => { const name = g.kit[k]; if (!name) return; const e = vel(v) * dg[k]; put(t + (k === "k" ? 0 : Math.max(0, hum(0.004))), get("d", name, "", 0.1), e, 0, pan == null ? dp[k] || 0 : pan, k === "k" ? (g.room || 0) * 0.35 : g.room && k !== "h" ? g.room : k === "s" || k === "c" || k === "t" ? (g.gated ? 0.34 : sp.genre === "epic" ? 0.4 : 0.13) : 0.04, 0); if (k === "k") kicks.push(Math.round(t)); };
    const fx = (t, name, d, gain, extra, rev) => put(t, get("f", name, "", d * SR, extra), name === "vinyl" ? gain * 0.45 : gain, 4, 0, rev == null ? 0.25 : rev, 0);

    function bar(b) {
      const s = secs.find((x) => b >= x.at && b < x.at + x.n), t0 = b * barN, i = b - s.at, last = i === s.n - 1, next = secs[s.i + 1 - secs[0].i], pg = progOf(s), pr = pg === "A" ? prA : prB, ci = i % 4, ch = pr[ci], V4 = V[pg], VP = V["pad" + pg], u = i / s.n, big = s.k === "D", second = big && (i >= 8 || s.rep > 0), quiet = s.k === "I" || s.k === "P" || s.k === "O";
      const drumsOn = !sp.noDrums && g.dr.h !== undefined || g.dr.t !== undefined; const cutLast = last && next && next.k === "D" && s.k === "B" ? 12 : 16; // Stille vor dem Drop
      // --- Schlagzeug ---
      if (drumsOn && !sp.noDrums) {
        const full = big || (s.k === "V" && (g.form === "song" || i >= s.n / 2)), P = g.dr, fill = last && (big || s.k === "V") && next;
        for (let q = 0; q < 16; q++) {
          const t = t0 + q * step + swing(q); if (q >= cutLast) break;
          for (const k in P) {
            if (k === "x") continue; const c = P[k][q]; if (c === "." || c === undefined) continue; let v = +c;
            if (s.k === "P" || (s.k === "I" && g.form !== "edm")) { if (!(k === "h" || k === "p") || s.k === "P" && g.form === "edm") continue; v *= 0.6; }
            else if (s.k === "I") { if (k !== "h" && k !== "p") continue; v *= 0.4 + 0.6 * u; }
            else if (s.k === "O") { if (last || (k === "s" || k === "c") && u > 0.5) continue; v *= 1 - 0.4 * u; }
            else if (s.k === "V" && !full) { if (k === "s" || k === "c" || k === "o") continue; }
            else if (s.k === "B") { if (g.form === "epic" ? k === "x" : k !== "h") continue; v *= 0.7 + 0.3 * u; }
            if (fill && q >= 12 && (k === "k" || k === "s" || k === "c")) continue;
            if (k === "h" && g.rolls && full && r() < 0.13 && q % 2 === 0) { const nR = r.pick([3, 4, 6]); for (let z = 0; z < nR; z++) hit(t + z * step * 2 / nR, "h", v * (0.55 + 0.45 * z / nR)); continue; }
            if (g.half && k === "k" && ci % 2 && q > 0 && q < 8 && r() < 0.5) continue;
            hit(t, k, v * (0.92 + r() * 0.12));
          }
        }
        if (big && g.half && ci % 2 === 1 && g.kit.k) hit(t0 + 13 * step, "k", 6);
        if (fill) { const tom = g.kit.t || (g.kit.s ? "s" : "c"); for (let q = 12; q < 16; q++) if (g.kit.t && g.kit.t !== "taiko") put(t0 + q * step, get("d", q < 14 ? "tom2" : "tom", "", 0.1), 0.42, 0, q < 14 ? 0.3 : -0.3, 0.15, 0); else hit(t0 + q * step, tom === "taiko" ? "t" : g.kit.s ? "s" : "c", 4.5 + (q - 12) * 1.3); }
        if (s.k === "B" && g.form === "edm") { const den = u < 0.5 ? 4 : u < 0.75 ? 2 : 1, kk = g.kit.c ? "c" : "s"; for (let q = 0; q < cutLast; q += den) hit(t0 + q * step, kk, 3 + 5 * (u + q / 16 / s.n)); if (u < 0.75) for (let q = 0; q < 16; q += 4) hit(t0 + q * step, "k", 7); }
        if (i === 0 && (big || (s.k === "V" && s.i))) { put(t0, get("d", "crash", "", 0.1), big ? 0.34 : 0.2, 0, 0.1, 0.2, 0); }
      }
      // --- Bass ---
      if (g.bass && (big || s.k === "V" || (s.k === "O" && !last) || (g.form === "calm" && s.k !== "I") || (g.form === "epic" && s.k !== "I"))) {
        const [bi, br] = g.bass; let m = 24 + ch.root; while (m < 29) m += 12; while (m > 40) m -= 12; const nx = 24 + pr[(ci + 1) % 4].root, fifth = m + 7 > 43 ? m - 5 : m + 7;
        const B = { gallop: [[2, 2, 0], [4, 1, 0], [6, 2, 0], [7, 1, 12], [10, 2, 0], [12, 1, 0], [14, 2, 0]], house: [[0, 2, 0], [3, 2, 0], [6, 2, 12], [10, 2, 0], [13, 2, 7]], roll: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].map((q) => [q, 1, 0]), eight: [0, 2, 4, 6, 8, 10, 12, 14].map((q) => [q, 2, 0]), octave: [0, 2, 4, 6, 8, 10, 12, 14].map((q, z) => [q, 2, z % 2 ? 12 : 0]), hold: [[0, 16, 0]], pop: [[0, 5, 0], [6, 2, 0], [8, 5, 0], [14, 2, 7]], lofi: [[0, 6, 0], [7, 3, 0], [10, 4, 7], [14, 2, 12]], dnb: ci % 2 ? [[0, 6, 0], [6, 4, 0], [10, 6, -2]] : [[0, 10, 0], [10, 6, 0]], wub: [[0, 3, 0], [3, 3, 0], [6, 2, 12], [8, 2, 0], [10, 2, 0], [12, 2, 3], [14, 2, 0]], dembow: [[0, 3, 0], [3, 3, 0], [6, 2, 7], [8, 3, 0], [11, 3, 0], [14, 2, 7]], afro: [[0, 5, 0], [6, 2, 0], [10, 3, 7], [14, 2, 0]], funk: [[0, 2, 0], [3, 1, 12], [4, 1, 0], [6, 2, 0], [9, 1, 10], [10, 2, 12], [13, 1, 7], [14, 2, 0]] };
        let L = B[br]; const minorish = (z) => (z === 10 || z === 3 || z === -2 ? (ch.pcs.length > 3 ? z : 0) : z);
        if (br === "walk") { const tgt = nx % 12, pcs = ch.pcs, seq = [m, 0, 0, 0]; seq[1] = m + ((pcs[1] - pcs[0] + 12) % 12); seq[2] = m + ((pcs[2] - pcs[0] + 12) % 12); let ap = m; while (ap % 12 !== tgt) ap++; seq[3] = ap + (r() < 0.5 ? 1 : -1); L = seq.map((x, z) => [z * 4, 4, x - m]); }
        if (br === "follow" || br === "slide") { const P = g.dr.k; L = []; for (let q = 0; q < 16; q++) if (P[q] && P[q] !== ".") L.push([q, 1, 0]); L.forEach((x, z) => { x[1] = (z + 1 < L.length ? L[z + 1][0] : 16) - x[0]; }); if (L.length && ci % 2) L[L.length - 1][2] = r.pick([0, 0, 12, 7]); }
        if (br === "wub" && !big) L = [[0, 16, 0]];
        L.forEach(([q, l, o], z) => { if (q >= cutLast) return; const n = m + minorish(o), len = Math.max(0.05 * SR, l * step * (br === "roll" || br === "octave" ? 0.8 : 0.94)); let to = 0; if (br === "slide" && z === L.length - 1 && r() < 0.6) to = n + r.pick([12, -5, 7]); if (br === "slide" || br === "follow") live.forEach((v) => { if (v.bus === 1 && v.t + v.b.n > t0 + q * step) v.stop = Math.round(t0 + q * step); }); put(t0 + q * step + swing(q), get("b", bi, clamp(n, 24, 52), len, to || ""), (g.half ? 1.05 : 0.95) * (s.k === "V" ? 0.85 : 1) * (q % 4 ? 0.9 : 1), 1, 0, 0, 0); });
      }
      // --- Akkorde, Flächen, Arpeggien, Melodien ---
      let nHook = 0;
      for (const [kind, inst, rh, where, g0] of g.parts) {
        if (where.indexOf(s.k) < 0) continue; const W2 = wet[kind], gn = g0 * (s.k === "V" ? 0.85 : 1) * (s.k === "B" ? 0.55 + 0.45 * u : 1) * (s.k === "O" ? 1 - 0.5 * u : 1);
        if (kind === "chord" || kind === "pad" || kind === "brass" || kind === "power") {
          const notes = kind === "pad" ? VP[ci] : kind === "power" ? [((ch.root + 7) % 12) + 41] : kind === "brass" ? [VP[ci][0] - 12].concat(V4[ci]) : V4[ci], rr = RHY[s.k === "B" && kind === "chord" ? (u < 0.5 ? "quarter" : "eighth") : s.k === "I" && kind === "chord" && rh !== "lofi" ? "half" : rh];
          for (const [q, l] of rr) { if (q >= cutLast) continue; const len = Math.min(l, cutLast - q) * step * (kind === "pad" ? 1.02 : rh === "funk" ? 0.8 : 0.93), wide = inst === "supersaw" && big ? notes.concat([notes[notes.length - 1] + (second ? 12 : 0)]).filter((x, z, a) => a.indexOf(x) === z) : notes; put(t0 + q * step + swing(q) + Math.max(0, kind === "pad" ? 0 : hum(0.007)), get("i", inst, wide, len), 0.72 * gn * (q % 8 ? 0.86 : 1), 2, 0, W2[0], W2[1]); }
        } else if (kind === "lh") {
          let m = 24 + ch.root; while (m < 34) m += 12; const f = m + ((ch.pcs[2] - ch.pcs[0] + 12) % 12), T = m + 12 + ((ch.pcs[1] - ch.pcs[0] + 12) % 12), seq = big ? [m, f, m + 12, T, m + 12 + (f - m), T, m + 12, f] : [m, f, m + 12, f + 0, T, f, m + 12, f];
          if (last && !next) put(t0, get("i", inst, [m, f, m + 12, T], barN * 0.9), 0.75 * gn, 2, -0.1, W2[0], 0); else seq.forEach((x, z) => { if (s.k === "I" && z % 2) return; put(t0 + z * 2 * step + hum(0.01), get("i", inst, [x], step * (16 - z * 2) * 0.9), 0.52 * gn * (z ? 0.72 : 1) * (0.9 + r() * 0.15), 2, -0.15, W2[0], 0); });
        } else if (kind === "arp") {
          const v = V4[ci], pool = v.concat(v.map((x) => x + 12)), A = { up: [0, 1, 2, 3, 4, 5, 4, 3], updown: [0, 2, 4, 5, 4, 2, 3, 1], third: [0, 4, 2, 5, 1, 4, 3, 5], fast: [0, 1, 2, 0, 1, 2, 0, 1], acid: [0, 0, 3, 0, 0, 1, 0, 4], ost: [0, 0, 2, 0, 1, 0, 2, 1] }[rh];
          for (let q = 0; q < cutLast; q++) { if (rh === "third" && [2, 5, 9, 12].indexOf(q) >= 0) continue; if (rh === "updown" && q % 2) continue; if (rh === "acid" && [3, 6, 11].indexOf(q) >= 0) continue; if (rh === "ost" && "x.xxx.x.x.xxx.x."[q] !== "x") continue; let n = pool[A[(rh === "updown" ? q / 2 : q) % 8] % pool.length]; if (rh === "acid" || rh === "ost") n -= 12; put(t0 + q * step + swing(q) + Math.max(0, hum(0.003)), get("i", inst, [n], step * 0.95), 0.6 * gn * (q % 4 ? 0.7 : 1) * (0.88 + r() * 0.2), 2, Math.sin(b * 16 + q * 1.7) * 0.45, W2[0], W2[1]); }
        } else {
          const vm = kind === "counter" ? (pg === "B" ? HK.D : HK.C) : pg === "B" ? HK.V : HK.A; if (kind === "hook") nHook++;
          if (kind === "counter" && !(second || quiet)) continue; if (kind === "hook" && s.k === "I" && i < s.n / 2 && s.n > 2) continue; if (kind === "hook" && s.k === "V" && g.form === "edm" && i < s.n / 2) continue; if (last && !next && kind === "hook" && sp.genre !== "piano") continue;
          const bh = i % 8, low = inst === "brass" || inst === "power" || inst === "guitar" || inst === "nylon" ? -12 : inst === "cowbell" ? 0 : inst === "bell" || inst === "kalimba" || inst === "whistle" || inst === "strings" && sp.genre === "epic" ? 12 : 0;
          for (const [q0, l, m, v] of vm) { if (Math.floor(q0 / 16) !== bh) continue; const q = q0 % 16; if (q >= cutLast) continue; if (kind === "counter" && r() < 0.15) continue; let n = m + (kind === "counter" ? 0 : low); while (n > (inst === "bell" || inst === "kalimba" ? 96 : 88)) n -= 12; const len = l * step * (inst === "piano" || inst === "softpiano" ? 1.6 : 0.95), harm = inst === "piano" && v === 1 && big ? V4[ci].map((x) => { while (x > n - 3) x -= 12; while (x < n - 14) x += 12; return x; }).filter((x) => x < n - 2).sort((a, c) => c - a).slice(0, 1) : [], fat = harm.length ? [n].concat(harm, second ? [n + 12] : []) : second && kind === "hook" && /piano|brass|synth80|sawlead|epiano/.test(inst) ? [n, n + (inst === "brass" ? 12 : -12)] : [n]; put(t0 + q * step + swing(q) + Math.max(0, hum(0.006)), get("i", inst, fat, len), 0.85 * gn * v * (0.93 + r() * 0.12), 3, kind === "counter" ? (ci % 2 ? 0.35 : -0.35) : 0, W2[0], W2[1]); }
        }
      }
      // --- Übergänge ---
      const spb = barN / SR;
      if (g.vinyl) for (let t = t0; t < t0 + barN; t += SR * 4) if (b % Math.max(1, Math.round(4 / spb)) === 0 && t === t0) fx(t, "vinyl", 4, 0.8, 0, 0);
      if (g.form === "edm" || g.form === "epic") {
        if (s.k === "B" && i === 0) { const d = (s.n * barN - 4 * step) / SR; fx(t0, "riser", Math.min(12, d), g.form === "epic" ? 0.12 : 0.24, 0, 0.2); if (g.form === "edm") fx(t0, "tonerise", Math.min(12, d), 0.16, song.root - 0, 0.2); }
        if (big && i === 0) { fx(t0, "impact", 2, 0.5, 0, 0.3); fx(t0, "down", 2, 0.22, 0, 0.2); }
        if (s.k === "P" && i === 0) { fx(t0, "impact", 2, 0.35, 0, 0.5); fx(t0, "down", 2, 0.25, 0, 0.3); }
      }
      if (last && next && (next.k === "D" || next.k === "V" || next.k === "P") && g.form !== "calm" && !g.live) fx(t0 + barN - 1.6 * SR, "rev", 1.6, 0.22, 0, 0.15);
      if (last && next && next.k === "D" && g.form === "song" && !g.live) fx(t0 + barN / 2, "riser", barN / 2 / SR, 0.14, 0, 0.2);
      if (last && !next && g.form !== "edm") { const c = pr[0]; put(t0 + barN, get("i", g.form === "epic" ? "brass" : g.form === "calm" ? "piano" : (g.parts.find((x) => x[0] === "chord") || ["", "pad"])[1], V4[0], 1.6 * SR), 0.7, 2, 0, 0.45, 0.1); if (g.bass) put(t0 + barN, get("b", g.bass[0], 24 + (c.root < 5 ? c.root + 12 : c.root), 1.6 * SR, ""), 0.8, 1, 0, 0, 0); }
    }

    // ---------- Mischung in Blöcken ----------
    const Q = 256, bus = []; for (let i = 0; i < 7; i++) bus.push([new Float32Array(Q), new Float32Array(Q)]);
    const lens = [1427, 1637, 1811, 1999, 2203, 2411, 2647, 2903], fdn = lens.map((l) => new Float32Array(l)), fp = lens.map(() => 0), fl = lens.map(() => 0), T60 = g.form === "calm" || g.form === "epic" ? 3.2 : 1.9, fg = lens.map((l) => Math.pow(10, -3 * l / SR / T60)), pre = [new Float32Array(882), new Float32Array(882)]; let pp = 0;
    const dl = Math.round(step * 3), dB = [new Float32Array(dl), new Float32Array(dl)]; let dp2 = 0, dlp0 = 0, dlp1 = 0;
    const F = { l1: 0, l2: 0, r1: 0, r2: 0, h: [0, 0, 0, 0], b1: 0, b2: 0, dc: [0, 0, 0, 0], lsL: 0, lsR: 0, hsL: 0, hsR: 0, rl: 0, rr: 0 }; let nextBar = secs[0].at, sinceK = 1e9, kq = 0, mg = 1, prevReq = 1, gainNow = 1, pend = null;
    const [GD, GB, GM, GL] = g.mix || [0.72, 0.52, 1.5, 1.45]; const scLen = Math.min(0.32 * SR, step * 3.6), scD = g.sc || 0, dBg = (x) => Math.pow(10, x / 20), hiG = dBg((g.tilt || 0) + 2.5), loG = 1, cL = 1 - Math.exp(-TAU * 130 / SR), cH = 1 - Math.exp(-TAU * 5200 / SR), hpC = 1 - Math.exp(-TAU * 27 / SR), revHP = 1 - Math.exp(-TAU * 260 / SR);
    song.pos = secs[0].at * barN | 0;
    const auto = (pos) => { const b = pos / barN, s = secs.find((x) => b < x.at + x.n) || secs[secs.length - 1], u = clamp((b - s.at) / s.n, 0, 1); let lp = 18000, hp = 20; if (g.form === "edm") { if (s.k === "I") lp = 500 * Math.pow(14, u); else if (s.k === "V") lp = 5000 * Math.pow(2.4, u); else if (s.k === "B") { lp = 2500 * Math.pow(6, u); hp = 60 * Math.pow(9, u * u); } else if (s.k === "O") lp = 14000 * Math.pow(0.06, u); else if (s.k === "P") lp = 3500 * Math.pow(3, u); } else if (g.form === "song" && !g.live) { if (s.k === "I") lp = 1100 * Math.pow(8, u); else if (s.k === "V") lp = 9000; else if (s.k === "O") lp = 12000 * Math.pow(0.12, u); } return [lp, hp, s, u]; };
    song.master = 1;
    function block(outL, outR) {
      const p0 = song.pos; while (nextBar < nB && p0 + Q >= nextBar * barN - 8) bar(nextBar++);
      for (const x of bus) { x[0].fill(0); x[1].fill(0); }
      for (let k = live.length - 1; k >= 0; k--) {
        const v = live[k], b = v.b; if (v.t >= p0 + Q) continue; const from = Math.max(0, v.t - p0), off = p0 - v.t; let to = Math.min(Q, b.n - off); if (v.stop != null) to = Math.min(to, v.stop + 220 - p0);
        const BL = bus[v.bus][0], BR = bus[v.bus][1], sr = v.rev, sd = v.dly;
        for (let i = from; i < to; i++) { const e = v.stop != null && p0 + i > v.stop ? 1 - (p0 + i - v.stop) / 220 : 1, l = b.L[off + i] * v.gl * e, q = b.R[off + i] * v.gr * e; BL[i] += l; BR[i] += q; if (sr) { bus[5][0][i] += l * sr; bus[5][1][i] += q * sr; } if (sd) { bus[6][0][i] += l * sd; bus[6][1][i] += q * sd; } }
        if (off + Q >= b.n || (v.stop != null && p0 + Q >= v.stop + 220)) { live[k] = live[live.length - 1]; live.pop(); }
      }
      kicks.sort((a, b) => a - b); const [lpF, hpF] = auto(p0), gg = Math.tan(Math.PI * clamp(lpF, 60, 18000) / SR), a1 = 1 / (1 + gg * (gg + 1.35)), a2 = gg * a1, a3 = gg * a2, hc = 1 - Math.exp(-TAU * hpF / SR), open = lpF > 15000;
      const [D, B, M, L, X, R, Y] = bus;
      for (let i = 0; i < Q; i++) {
        while (kq < kicks.length && kicks[kq] <= p0 + i) { sinceK = p0 + i - kicks[kq]; kq++; } sinceK++;
        const du = sinceK < scLen ? 1 - scD * Math.pow(1 - sinceK / scLen, 1.5) * Math.min(1, sinceK / 90) : 1, d2 = 1 - (1 - du) * 0.55;
        let ml = M[0][i], mr = M[1][i];
        if (!open) { let v3 = ml - F.l2, v1 = a1 * F.l1 + a2 * v3, v2 = F.l2 + a2 * F.l1 + a3 * v3; F.l1 = 2 * v1 - F.l1; F.l2 = 2 * v2 - F.l2; ml = v2; v3 = mr - F.r2; v1 = a1 * F.r1 + a2 * v3; v2 = F.r2 + a2 * F.r1 + a3 * v3; F.r1 = 2 * v1 - F.r1; F.r2 = 2 * v2 - F.r2; mr = v2; }
        if (hpF > 25) { F.h[0] += (ml - F.h[0]) * hc; ml -= F.h[0]; F.h[1] += (mr - F.h[1]) * hc; mr -= F.h[1]; }
        // Echo (punktierte Achtel, links/rechts)
        const yl = dB[0][dp2], yr = dB[1][dp2]; dlp0 += (yr - dlp0) * 0.35; dlp1 += (yl - dlp1) * 0.35; dB[0][dp2] = (Y[0][i] + Y[1][i]) * 0.6 + dlp0 * 0.42; dB[1][dp2] = dlp1 * 0.9; if (++dp2 >= dl) dp2 = 0;
        // Hall (8 Leitungen)
        let il = R[0][i] + yl * 0.25, ir = R[1][i] + yr * 0.25; F.rl += (il - F.rl) * revHP; F.rr += (ir - F.rr) * revHP; il -= F.rl; ir -= F.rr; const pl = pre[0][pp], pr2 = pre[1][pp]; pre[0][pp] = il; pre[1][pp] = ir; if (++pp >= 882) pp = 0;
        let sum = 0, wl = 0, wr = 0; for (let k = 0; k < 8; k++) { const v = fdn[k][fp[k]]; fl[k] += (v - fl[k]) * 0.42; sum += fl[k] * fg[k]; if (k & 1) wr += (k & 2 ? -v : v); else wl += (k & 2 ? -v : v); }
        sum *= 0.25; for (let k = 0; k < 8; k++) { fdn[k][fp[k]] = fl[k] * fg[k] - sum + (k & 1 ? pr2 : pl) * 0.5; if (++fp[k] >= lens[k]) fp[k] = 0; }
        const sd2 = (ml - mr) * 0.22; ml = (ml + sd2) * GM; mr = (mr - sd2) * GM;
        let l = D[0][i] * GD + B[0][i] * du * GB + ml * du + L[0][i] * d2 * GL + X[0][i] + yl * 0.75 * d2 + wl * 0.6 * d2, q = D[1][i] * GD + B[1][i] * du * GB + mr * du + L[1][i] * d2 * GL + X[1][i] + yr * 0.75 * d2 + wr * 0.6 * d2;
        // Klangregler: Bass und Höhen
        F.lsL += (l - F.lsL) * cL; F.lsR += (q - F.lsR) * cL; F.hsL += (l - F.hsL) * cH; F.hsR += (q - F.hsR) * cH; l += F.lsL * (loG - 1) + (l - F.hsL) * (hiG - 1); q += F.lsR * (loG - 1) + (q - F.hsR) * (hiG - 1);
        F.dc[0] += (l - F.dc[0]) * hpC; F.dc[1] += (q - F.dc[1]) * hpC; outL[i] = l - F.dc[0]; outR[i] = q - F.dc[1];
      }
      song.pos += Q;
    }
    const oL = new Float32Array(Q), oR = new Float32Array(Q);
    /** Endstufe: weiche Sättigung und vorausschauender Begrenzer (Decke −1 dB), nie übersteuert. */
    const soft = (x) => { const a = Math.abs(x); return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.55 * Math.tanh((a - 0.6) / 0.55)); };
    let have = null; const CEIL = 0.891;
    function finish(L, R, at) { let pk = 0; for (let i = 0; i < Q; i++) { L[i] = soft(L[i] * song.master); R[i] = soft(R[i] * song.master); pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); } const req = pk > CEIL ? CEIL / pk : 1; if (have) flush(req); have = { L: L.slice(), R: R.slice(), at, req }; }
    function flush(nextReq) { const h = have, g0 = gainNow, g1 = Math.min(h.req, nextReq, g0 + (1 - g0) * 0.035); const endFade = total - SR * 1.6; for (let i = 0; i < Q && h.at + i < total; i++) { let e = g0 + (g1 - g0) * i / Q; if (h.at + i > endFade) e *= Math.pow(1 - (h.at + i - endFade) / (SR * 1.6), 1.4); song.L[h.at + i] = h.L[i] * e; song.R[h.at + i] = h.R[i] * e; } gainNow = g1; song.ready = Math.min(total, h.at + Q); }
    song.ready = 0;
    song.raw = (n) => { const L = new Float32Array(n - n % Q), R = new Float32Array(L.length); for (let k = 0; k + Q <= L.length; k += Q) block(L.subarray(k, k + Q), R.subarray(k, k + Q)); return [L, R]; };
    song.run = (n) => { for (let k = 0; k < n && !song.done; k += Q) { const at = song.pos; if (at >= total) { if (have) flush(1); have = null; song.ready = total; song.done = true; cache.clear(); break; } block(oL, oR); finish(oL, oR, at); } return song.ready; };
    if (!probe) { // Lautheit vorab am stärksten Teil messen: jeder Song landet gleich laut
      const D0 = secs.find((s) => s.k === "D") || secs[0], bn = Math.min(4, D0.n), tmp = create(sp, { cache, secs: [Object.assign({}, D0, { at: D0.at + 0, n: bn, i: D0.i, rep: 1 })] }), [L, R] = tmp.raw(Math.floor(bn * barN)); song.master = Math.pow(10, ((g.form === "calm" ? -15 : g.live || g.vinyl ? -11.5 : -9.5) - loudness(L, R)) / 20);
    }
    return song;
  }
  /** Lautheit nach ITU-R BS.1770 (LUFS, ohne Gate). */
  function loudness(L, R) {
    const f = (x) => { const y = new Float32Array(x.length); const bq = (inp, out, b0, b1, b2, a1, a2) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < inp.length; i++) { const v = b0 * inp[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = inp[i]; y2 = y1; y1 = v; out[i] = v; } }; bq(x, y, 1.5308412300503478, -2.6509799951547297, 1.1690790799215869, -1.6636551132560204, 0.7125954280732254); const z = new Float32Array(x.length); bq(y, z, 1, -2, 1, -1.9891696736297957, 0.9891990357870394); let s = 0; for (let i = 0; i < z.length; i++) s += z[i] * z[i]; return s / z.length; };
    return -0.691 + 10 * Math.log10(f(L) + f(R) + 1e-12);
  }
  /** Fertigen Song als WAV (16 Bit, Stereo). */
  function wav(song) {
    const n = song.ready || song.L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), t = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }, d = new Int16Array(b, 44);
    t(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); t(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); t(36, "data"); v.setUint32(40, n * 4, true);
    const r = rng(7); for (let i = 0; i < n; i++) { d[i * 2] = clamp(Math.round(song.L[i] * 32767 + r() - r()), -32768, 32767); d[i * 2 + 1] = clamp(Math.round(song.R[i] * 32767 + r() - r()), -32768, 32767); }
    return new Uint8Array(b);
  }
  const genres = Object.keys(G).map((id) => ({ id, label: G[id].label }));
  /** Neue Fassung im selben Stil: andere Melodie, Harmonie, Tonart und Name. */
  const again = (sp, seed) => Object.assign(spec("", { genre: sp.genre, seconds: sp.seconds, bpm: sp.bpm, seed: seed == null ? hash(sp.seed + "|v") : seed }), { mode: sp.mode, noDrums: sp.noDrums, wantsVocals: sp.wantsVocals });
  const named = (x) => Object.assign(x, { keyName: NAMES[x.key] + (x.mode === "maj" ? "-Dur" : "-Moll") });
  W.MythosMusik = { spec, again: (sp, seed) => named(again(sp, seed)), create, wav, loudness, genres, RATE: SR, source: () => "(" + engine + ")(globalThis);" };
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : globalThis);
