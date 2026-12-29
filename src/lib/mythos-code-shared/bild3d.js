// Aus einem Bild ein echtes, rundum fertiges 3D-Modell (GLB). Läuft komplett auf diesem Rechner: kostenlos, ohne Konto, ohne Limit.
// Form und Farben berechnet TripoSR (MIT, https://github.com/VAST-AI-Research/TripoSR), das Freistellen U²-Net „silueta“ (Apache-2.0).
// Beides rechnet in WebAssembly (onnxruntime-web, MIT), also ohne Python und auf Windows, Mac und Linux mit denselben Dateien.
// Direkt gestartet (node bild3d.js) ist diese Datei ein MCP-Server über stdio, den auch andere KI-Programme nutzen können.
const fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib"), crypto = require("crypto");

// Feste Dateien mit Prüfsumme: kein ungeprüftes Update im Hintergrund.
const FILES = {
  "ort.cjs": { name: "Rechenkern", size: 50577, sha256: "5f3e06c7e96fc672bc06525a3f59616253d8e9e3a069f93a7750f79a989bb2ee", url: "https://raw.githubusercontent.com/ok6416411-source/mythos-ai-final-version/neu/public/bild3d/v1/ort.cjs" },
  "ort-wasm-simd-threaded.mjs": { name: "Rechenkern", size: 24381, sha256: "e13f7f94fc51b4ca72b12faeb1ee95f4ace6dfbc8939bc718aabdc0a27c4299b", url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/ort-wasm-simd-threaded.mjs" },
  "ort-wasm-simd-threaded.wasm": { name: "Rechenkern", size: 14239897, sha256: "3398c10d07d229bd91b364548e130e0e51a8e5704b88c7c083ebbeb78842dee2", url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/ort-wasm-simd-threaded.wasm" },
  "jpeg.cjs": { name: "Bilder lesen", size: 13069, sha256: "211d7bb6cc5f8c769d4a4a8733972cd7f7ce7c7f0a4108de22a3ab57ce3b604d", url: "https://raw.githubusercontent.com/ok6416411-source/mythos-ai-final-version/neu/public/bild3d/v1/jpeg.cjs" },
  "LIZENZEN.txt": { name: "Lizenzen", size: 3219, sha256: "8ceb5b7cd508de78880e27f291f50fdf5e41f57031ce1aa44fc0ddb93fce8873", url: "https://raw.githubusercontent.com/ok6416411-source/mythos-ai-final-version/neu/public/bild3d/v1/LIZENZEN.txt" },
  "punkte.onnx": { name: "Farben", size: 171580, sha256: "f0e7be80a596d5e2d8e81f513792d8947d4de2a9d9a1bdbcc3706a9bc054fafd", url: "https://raw.githubusercontent.com/ok6416411-source/mythos-ai-final-version/neu/public/bild3d/v1/punkte.onnx" },
  "freistellen.onnx": { name: "Freistellen", size: 44173029, sha256: "75da6c8d2f8096ec743d071951be73b4a8bc7b3e51d9a6625d63644f90ffeedb", url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx" },
  "form.onnx": { name: "3D-Modell", size: 885712, sha256: "7721f5a45e79e02de8c6e909c21fb8e922fd0b594038a8fc1cfefa42c79ad6d5", url: "https://huggingface.co/cgb/triposr-onnx-webgpu/resolve/6f63d20348a169e9a2f04bdd8c520816dd3200e0/triplane_q8.onnx" },
  "form.onnx.data": { name: "3D-Modell", size: 483785728, sha256: "50bf9b1c1218dc2c7fb6051d0d2cb7a48a1c5f75cc86e67a9d0e09a931298e35", url: "https://huggingface.co/cgb/triposr-onnx-webgpu/resolve/6f63d20348a169e9a2f04bdd8c520816dd3200e0/triplane_q8.onnx.data" },
};
const dir = () => process.env.MYTHOS_3D_DIR || path.join(os.homedir(), ".mythos", "bild3d");
const at = (n) => path.join(dir(), n);

// ---------- Einrichten ----------
const missing = () => Object.keys(FILES).filter((n) => { try { return fs.statSync(at(n)).size !== FILES[n].size; } catch { return true; } });
async function load(n, log) {
  const want = FILES[n], tmp = at(n + ".teil"), hash = crypto.createHash("sha256");
  let have = 0; try { have = fs.statSync(tmp).size; } catch { /* neu */ }
  // Nach einem Abbruch dort weiterladen, wo es aufgehört hat.
  if (have > want.size) { fs.rmSync(tmp, { force: true }); have = 0; }
  if (have < want.size) {
    const r = await fetch(want.url, { headers: have ? { range: "bytes=" + have + "-" } : {} });
    if (!r.ok) throw new Error(n + " konnte nicht geladen werden (HTTP " + r.status + ")");
    if (have && r.status !== 206) { fs.rmSync(tmp, { force: true }); have = 0; }
    const out = fs.openSync(tmp, "a"); let said = 0;
    try { for await (const part of r.body) { fs.writeSync(out, part); have += part.length; const p = Math.floor(have / want.size * 100); if (want.size > 2e7 && p >= said + 5) { said = p; log(want.name + ": " + p + " % von " + Math.round(want.size / 1e6) + " MB"); } } } finally { fs.closeSync(out); }
  }
  for await (const part of fs.createReadStream(tmp)) hash.update(part);
  if (hash.digest("hex") !== want.sha256) { fs.rmSync(tmp, { force: true }); throw new Error("Die Prüfsumme von " + n + " stimmt nicht – bitte noch einmal versuchen."); }
  fs.renameSync(tmp, at(n));
}
async function ensure(log = () => {}) {
  fs.mkdirSync(dir(), { recursive: true });
  for (const n of missing()) await load(n, log);
}
/** Eintrag für mcp.json. In der Desktop-App ist das Programm selbst die Node-Laufzeit. */
function entry() {
  const self = at("server.cjs"); fs.mkdirSync(dir(), { recursive: true }); fs.copyFileSync(__filename, self);
  return { catalog: "bild3d", command: process.execPath, args: ["--max-old-space-size=6000", self], env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: "1" } : {} };
}
async function setup(log = () => {}) {
  try {
    if (os.totalmem() < 7e9) return { ok: false, message: "Dafür braucht der Rechner mindestens 8 GB Arbeitsspeicher." };
    await ensure(log);
    return { ok: true, entry: entry(), message: "Bild zu 3D ist fertig eingerichtet. Schick ein Bild und schreib „mach daraus ein 3D-Modell“." };
  } catch (e) { return { ok: false, message: "Bild zu 3D konnte nicht eingerichtet werden: " + e.message }; }
}

// ---------- Bilder lesen und schreiben ----------
function readPng(b) {
  let p = 8, W, H, bits, kind, pal, trns, inter; const parts = [];
  while (p < b.length) { const n = b.readUInt32BE(p), t = b.toString("latin1", p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); p += 12 + n; if (t === "IHDR") { W = d.readUInt32BE(0); H = d.readUInt32BE(4); bits = d[8]; kind = d[9]; inter = d[12]; } else if (t === "PLTE") pal = d; else if (t === "tRNS") trns = d; else if (t === "IDAT") parts.push(d); else if (t === "IEND") break; }
  if (inter) throw new Error("Dieses PNG ist „interlaced“ gespeichert. Speichere es bitte als JPG.");
  if (!(W * H > 0 && W * H < 1e8)) throw new Error("Das Bild ist zu groß.");
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind], bpp = Math.max(1, ch * bits >> 3), row = Math.ceil(W * ch * bits / 8), raw = zlib.inflateSync(Buffer.concat(parts)), out = new Uint8Array(W * H * 4);
  let prev = new Uint8Array(row);
  for (let y = 0; y < H; y++) {
    const f = raw[y * (row + 1)], cur = raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1));
    for (let i = 0; i < row; i++) { const a = i >= bpp ? cur[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = 0; if (f === 1) v = a; else if (f === 2) v = u; else if (f === 3) v = (a + u) >> 1; else if (f === 4) { const q = a + u - c, x = Math.abs(q - a), z = Math.abs(q - u), w = Math.abs(q - c); v = x <= z && x <= w ? a : z <= w ? u : c; } cur[i] = (cur[i] + v) & 255; }
    for (let x = 0; x < W; x++) {
      const s = (k) => bits === 8 ? cur[x * ch + k] : bits === 16 ? cur[(x * ch + k) * 2] : (cur[(x * bits) >> 3] >> (8 - bits - (x * bits) % 8)) & ((1 << bits) - 1), o = (y * W + x) * 4;
      if (kind === 3) { const i = s(0); out[o] = pal[i * 3]; out[o + 1] = pal[i * 3 + 1]; out[o + 2] = pal[i * 3 + 2]; out[o + 3] = trns && i < trns.length ? trns[i] : 255; }
      else if (kind === 0 || kind === 4) { const v = kind === 0 && bits < 8 ? s(0) * 255 / ((1 << bits) - 1) : s(0); out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = kind === 4 ? s(1) : 255; }
      else { out[o] = s(0); out[o + 1] = s(1); out[o + 2] = s(2); out[o + 3] = kind === 6 ? s(3) : 255; }
    }
    prev = cur;
  }
  return { w: W, h: H, d: out };
}
function writePng(im, rgb) {
  const n = rgb ? 3 : 4, raw = Buffer.alloc((im.w * n + 1) * im.h);
  for (let y = 0, o = 0; y < im.h; y++) { raw[o++] = 1; for (let x = 0; x < im.w; x++) for (let k = 0; k < n; k++) { const i = (y * im.w + x) * 4 + k; raw[o++] = im.d[i] - (x ? im.d[i - 4] : 0); } }
  const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const part = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, "latin1"); d.copy(b, 8); b.writeUInt32BE((zlib.crc32 ? zlib.crc32(b.subarray(4, 8 + d.length)) : crc(b.subarray(4, 8 + d.length))) >>> 0, 8 + d.length); return b; };
  const h = Buffer.alloc(13); h.writeUInt32BE(im.w, 0); h.writeUInt32BE(im.h, 4); h[8] = 8; h[9] = rgb ? 2 : 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", h), part("IDAT", zlib.deflateSync(raw, { level: 7 })), part("IEND", Buffer.alloc(0))]);
}
/** Handyfotos liegen oft gedreht in der Datei; die richtige Lage steht im EXIF. */
function exifTurn(b) {
  for (let p = 2; p + 10 < b.length && b[p] === 0xff;) {
    const n = b.readUInt16BE(p + 2);
    if (b[p + 1] === 0xe1 && b.toString("latin1", p + 4, p + 8) === "Exif") { const t = p + 10, le = b[t] === 0x49, r16 = (o) => le ? b.readUInt16LE(o) : b.readUInt16BE(o), r32 = (o) => le ? b.readUInt32LE(o) : b.readUInt32BE(o), d = t + r32(t + 4); try { for (let i = 0; i < r16(d); i++) if (r16(d + 2 + i * 12) === 0x112) return r16(d + 10 + i * 12); } catch { /* kaputtes EXIF */ } return 1; }
    p += 2 + n;
  }
  return 1;
}
function readImage(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return readPng(b);
  if (b[0] === 0xff && b[1] === 0xd8) {
    const j = require(at("jpeg.cjs"))(b, { useTArray: true, maxMemoryUsageInMB: 1024, maxResolutionInMP: 100, tolerantDecoding: true }), k = exifTurn(b);
    if (k < 3) return { w: j.width, h: j.height, d: j.data };
    const side = k > 4, w = side ? j.height : j.width, h = side ? j.width : j.height, d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = k === 3 ? w - 1 - x : k === 4 ? x : k === 6 || k === 7 ? y : j.width - 1 - y, sy = k === 3 || k === 4 ? h - 1 - y : k === 6 || k === 5 ? j.height - 1 - x : x, s = (sy * j.width + sx) * 4, o = (y * w + x) * 4; d[o] = j.data[s]; d[o + 1] = j.data[s + 1]; d[o + 2] = j.data[s + 2]; d[o + 3] = 255; }
    return { w, h, d };
  }
  throw new Error("Bitte ein JPG- oder PNG-Bild. " + (b.toString("latin1", 8, 12) === "WEBP" ? "WebP kann ich hier nicht lesen, speichere es als PNG." : ""));
}
/** Ausschnitt (auch über den Rand hinaus = durchsichtig) sauber auf eine neue Größe bringen. */
function resample(im, x0, y0, sw, sh, W, H) {
  const out = new Float32Array(W * H * 4), kx = sw / W, ky = sh / H, n = Math.min(8, Math.max(1, Math.ceil(kx))), m = Math.min(8, Math.max(1, Math.ceil(ky)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const fx = x0 + (x + (i + .5) / n) * kx - .5, fy = y0 + (y + (j + .5) / m) * ky - .5, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
      for (let q = 0; q < 4; q++) { const px = ix + (q & 1), py = iy + (q >> 1); if (px < 0 || py < 0 || px >= im.w || py >= im.h) continue; const o = (py * im.w + px) * 4, w = (q & 1 ? u : 1 - u) * (q >> 1 ? v : 1 - v) * im.d[o + 3]; r += im.d[o] * w; g += im.d[o + 1] * w; b += im.d[o + 2] * w; a += w; }
    }
    const o = (y * W + x) * 4; if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; } out[o + 3] = a / (n * m);
  }
  return { w: W, h: H, d: out };
}

// ---------- Rechnen ----------
let ort = null, busy = Promise.resolve();
function runtime() {
  if (ort) return ort;
  ort = require(at("ort.cjs")); ort.env.wasm.numThreads = Math.max(1, Math.min(8, Math.ceil(os.cpus().length * .75)));
  ort.env.wasm.wasmPaths = require("url").pathToFileURL(dir() + path.sep).href; ort.env.logLevel = "error";
  return ort;
}
const session = (n) => runtime().InferenceSession.create(new Uint8Array(fs.readFileSync(at(n))), { executionProviders: ["wasm"], ...(FILES[n + ".data"] ? { externalData: [{ path: "triplane_q8.onnx.data", data: new Uint8Array(fs.readFileSync(at(n + ".data"))) }] } : {}) });

/** Einfarbiger Hintergrund (Zeichnung, Logo, Produktfoto): vom Rand her füllen ist genauer als jede KI. */
function plainBackground(im) {
  const { w, h } = im, N = w * h, m = [0, 0, 0], ring = []; for (let x = 0; x < w; x++) ring.push(x, N - w + x); for (let y = 0; y < h; y++) ring.push(y * w, y * w + w - 1);
  for (const k of [0, 1, 2]) { const v = ring.map((p) => im.d[p * 4 + k]).sort((a, b) => a - b); m[k] = v[v.length >> 1]; }
  const far = (p) => Math.abs(im.d[p * 4] - m[0]) + Math.abs(im.d[p * 4 + 1] - m[1]) + Math.abs(im.d[p * 4 + 2] - m[2]); if (ring.filter((p) => far(p) > 30).length > ring.length * .06) return null;
  const out = new Uint8Array(N), st = ring.filter((p) => far(p) <= 45); let gone = 0; for (const p of st) out[p] = 1;
  while (st.length) { const p = st.pop(), x = p % w; gone++; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < N && !out[q] && far(q) <= 45) { out[q] = 1; st.push(q); } }
  if (gone < N * .08 || gone > N * .985) return null;
  const d = new Uint8Array(im.d); for (let p = 0; p < N; p++) { const x = p % w; if (out[p]) d[p * 4 + 3] = 0; else { let c = 0; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < N && out[q]) c++; if (c) d[p * 4 + 3] = c > 1 ? 90 : 170; } }
  return { w, h, d };
}
/** Freistellen. Hat das Bild schon einen durchsichtigen Hintergrund, bleibt der. */
async function cutOut(im) {
  const N = im.w * im.h; let clear = 0; for (let i = 3; i < N * 4; i += 4) if (im.d[i] < 20) clear++;
  if (clear > N * .03) return im;
  const plain = plainBackground(im); if (plain) return plain;
  const S = 320, q = resample(im, 0, 0, im.w, im.h, S, S), x = new Float32Array(3 * S * S), M = [.485, .456, .406], D = [.229, .224, .225]; let top = 1; for (let i = 0; i < S * S * 4; i++) if (i % 4 < 3) top = Math.max(top, q.d[i]);
  for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) x[k * S * S + i] = (q.d[i * 4 + k] / top - M[k]) / D[k];
  const s = await session("freistellen.onnx"), r = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, S, S]) }), m = r[s.outputNames[0]].data; await s.release();
  let lo = 1e9, hi = -1e9; for (let i = 0; i < S * S; i++) { lo = Math.min(lo, m[i]); hi = Math.max(hi, m[i]); }
  const mask = { w: S, h: S, d: new Float32Array(S * S * 4) }; for (let i = 0; i < S * S; i++) { mask.d[i * 4] = Math.max(0, Math.min(1, ((m[i] - lo) / (hi - lo || 1) - .3) / .4)) * 255; mask.d[i * 4 + 3] = 1; }
  const big = resample(mask, 0, 0, S, S, im.w, im.h), d = new Uint8Array(im.d); for (let i = 0; i < N; i++) d[i * 4 + 3] = big.d[i * 4];
  return { w: im.w, h: im.h, d };
}
/** Nur den größten Teil behalten (und was mindestens ein Zehntel davon ausmacht), dann eng zuschneiden. */
function crop(im) {
  const k = Math.max(1, Math.round(Math.max(im.w, im.h) / 400)), W = Math.ceil(im.w / k), H = Math.ceil(im.h / k), on = new Uint8Array(W * H), id = new Int32Array(W * H), size = [0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) on[y * W + x] = im.d[(Math.min(im.h - 1, y * k) * im.w + Math.min(im.w - 1, x * k)) * 4 + 3] > 90 ? 1 : 0;
  for (let i = 0; i < W * H; i++) { if (!on[i] || id[i]) continue; const st = [i], me = size.length; size.push(0); id[i] = me; while (st.length) { const p = st.pop(); size[me]++; const x = p % W; for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && on[q] && !id[q]) { id[q] = me; st.push(q); } } }
  const best = Math.max(...size); if (best < W * H * .004) throw new Error("Ich erkenne auf dem Bild kein klares Motiv. Nimm ein Bild, auf dem die Person oder der Gegenstand ganz zu sehen ist.");
  let a = W, b = H, c = 0, e = 0; for (let i = 0; i < W * H; i++) if (id[i] && size[id[i]] > best * .1) { a = Math.min(a, i % W); c = Math.max(c, i % W); b = Math.min(b, i / W | 0); e = Math.max(e, i / W | 0); }
  const x = Math.max(0, (a - 1) * k), y = Math.max(0, (b - 1) * k); return { x, y, w: Math.min(im.w, (c + 2) * k) - x, h: Math.min(im.h, (e + 2) * k) - y };
}
const RADIUS = .87, LEVEL = Math.log(25), CAM = 1.9, TAN = Math.tan(20 * Math.PI / 180);

/** Punkte (−1…1) → [Dichte, Rot, Grün, Blau] aus dem Ergebnis der Form-Berechnung. */
function asker(dec, planes) {
  const P = new ort.Tensor("float32", planes, [3, 40, 64, 64]), B = 65536;
  return async (pts) => { const out = new Float32Array(pts.length / 3 * 4); for (let i = 0; i < pts.length / 3; i += B) { const part = pts.slice(i * 3, Math.min(pts.length, (i + B) * 3)), r = await dec.run({ planes: P, points: new ort.Tensor("float32", part, [part.length / 3, 3]) }); out.set(r.out.data, i * 4); } return out; };
}
/** Bei hohen Motiven (ganze Person) ist der Kopf nur wenige Pixel groß. Deshalb wird der obere Teil einzeln berechnet und weich angesetzt. */
function headPart(im, b) {
  if (b.h < b.w * 1.7) return null;
  let wide = 0, h = 0; for (; h < b.h * .45; h++) { let a = -1, e = 0; for (let x = b.x; x < b.x + b.w; x++) if (im.d[((b.y + h) * im.w + x) * 4 + 3] > 90) { if (a < 0) a = x; e = x; } wide = Math.max(wide, e - a); if (h > b.h * .12 && h >= wide * 1.05) break; }
  let lo = 1e9, hi = 0; for (let y = b.y; y < b.y + h; y++) for (let x = b.x; x < b.x + b.w; x++) if (im.d[(y * im.w + x) * 4 + 3] > 90) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  return hi > lo && h > 60 ? { x: lo, y: b.y, w: hi - lo + 1, h } : null;
}
/** Körper und Kopf zu einem Feld verschmelzen. A und H: { ask, x0, y0, side } mit dem Bildausschnitt, aus dem sie entstanden sind. */
async function join(A, H, h) {
  const U = 2 * TAN * CAM / RADIUS, k = A.side / H.side, cy = ((A.x0 + A.side / 2 - H.x0) / H.side - .5) * U, cz = -((A.y0 + A.side / 2 - H.y0) / H.side - .5) * U, zOf = (py) => -((py - A.y0) / A.side - .5) * U, top = zOf(h.y + h.h * .55), low = zOf(h.y + h.h * .86);
  // Für jede Stelle der Übergangszone: wo beginnt und endet das Motiv in der Tiefe, beim Körper und beim Kopf?
  const M = 81, GY = 40, GZ = 24, half = .55 * h.w / A.side * U, mid = ((h.x + h.w / 2 - A.x0) / A.side - .5) * U, pa = new Float32Array(GY * GZ * M * 3), ph = new Float32Array(pa.length); let o = 0;
  for (let b = 0; b < GZ; b++) for (let a = 0; a < GY; a++) for (let i = 0; i < M; i++, o += 3) { const x = i / (M - 1) * 2 - 1, y = mid + (a / (GY - 1) * 2 - 1) * half, z = low + (top - low) * b / (GZ - 1); pa[o] = x * .6; pa[o + 1] = y; pa[o + 2] = z; ph[o] = x; ph[o + 1] = k * y + cy; ph[o + 2] = k * z + cz; }
  const spans = (r, s) => { const T = []; for (let q = 0; q < GY * GZ; q++) { let a = 9, b = -9; for (let i = 0; i < M; i++) if (r[(q * M + i) * 4] > LEVEL) { const x = (i / (M - 1) * 2 - 1) * s; a = Math.min(a, x); b = Math.max(b, x); } T.push(b > a ? [a, b] : null); } return T; };
  const TA = spans(await A.ask(pa), .6), TH = spans(await H.ask(ph), 1), diff = []; for (let q = 0; q < TA.length; q++) if (TA[q] && TH[q]) diff.push((TA[q][0] + TA[q][1]) / 2 - (TH[q][0] + TH[q][1]) / 2 / k);
  if (diff.length < 30) return A.ask; diff.sort((a, b) => a - b); const dx = diff[diff.length >> 1];
  // Lücken füllen und glätten, damit die Verformung weich bleibt. Kopf-Tiefen in Körper-Maßen.
  const even = (T) => { let g = T.map((v) => v && v.slice()); for (let n = 0; n < 40 && g.some((v) => !v); n++) g = g.map((v, q) => { if (v) return v; const a = q % GY, l = [a ? g[q - 1] : null, a < GY - 1 ? g[q + 1] : null, g[q - GY], g[q + GY]].filter(Boolean); return l.length ? [l.reduce((x, y) => x + y[0], 0) / l.length, l.reduce((x, y) => x + y[1], 0) / l.length] : null; }); for (let n = 0; n < 6; n++) g = g.map((v, q) => { const a = q % GY, l = [v, a ? g[q - 1] : null, a < GY - 1 ? g[q + 1] : null, g[q - GY], g[q + GY]].filter(Boolean); return [l.reduce((x, y) => x + y[0], 0) / l.length, l.reduce((x, y) => x + y[1], 0) / l.length]; }); return g; };
  const EA = even(TA.map((v, q) => (v && TH[q] ? v : null))), EH = even(TH.map((v, q) => (v && TA[q] ? [v[0] / k + dx, v[1] / k + dx] : null)));
  const look = (E, y, z) => { const a = Math.max(0, Math.min(GY - 1.001, ((y - mid) / half + 1) / 2 * (GY - 1))), b = Math.max(0, Math.min(GZ - 1.001, (z - low) / (top - low) * (GZ - 1))), i = a | 0, j = b | 0, u = a - i, v = b - j, q = j * GY + i, f = (c) => (E[q][c] * (1 - u) + E[q + 1][c] * u) * (1 - v) + (E[q + GY][c] * (1 - u) + E[q + GY + 1][c] * u) * v; return [f(0), f(1)]; };
  const warp = (x, from, to) => x < from[0] ? x - from[0] + to[0] : x > from[1] ? x - from[1] + to[1] : to[0] + (x - from[0]) / (from[1] - from[0] || 1e-6) * (to[1] - to[0]);
  return async (pts) => {
    const n = pts.length / 3, pb = new Float32Array(pts), ids = [], q = [], W = [];
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2]; if (z <= low) continue; let w = Math.min(1, (z - low) / (top - low)), xh = x; w = w * w * (3 - 2 * w);
      if (w < 1) { const a = look(EA, y, z), b = look(EH, y, z), c = [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]; pb[i * 3] = warp(x, c, a); xh = warp(x, c, b); }
      xh = k * (xh - dx); const yh = k * y + cy, zh = k * z + cz; if (Math.abs(xh) < 1 && Math.abs(yh) < 1 && zh < 1) { ids.push(i); q.push(xh, yh, zh); W.push(w); } else if (w === 1) W[-1 - i] = 1;
    }
    const out = await A.ask(pb); for (let i = 0; i < n; i++) if (W[-1 - i]) out[i * 4] = -20; if (!ids.length) return out;
    const r = await H.ask(Float32Array.from(q)); ids.forEach((i, j) => { const w = W[j]; for (let c = 0; c < 4; c++) out[i * 4 + c] = out[i * 4 + c] * (1 - w) + r[j * 4 + c] * w; }); return out;
  };
}

/** Dichtefeld erst grob, dann nur nahe der Oberfläche fein abtasten. */
async function field(ask, n) {
  const c = n / 4, C = c + 1, N = n + 1, pt = new Float32Array(C * C * C * 3); let o = 0;
  for (let z = 0; z < C; z++) for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { pt[o++] = x / c * 2 - 1; pt[o++] = y / c * 2 - 1; pt[o++] = z / c * 2 - 1; }
  const g = await ask(pt), rough = new Float32Array(C * C * C); for (let i = 0; i < rough.length; i++) rough[i] = g[i * 4] - LEVEL;
  const near = new Uint8Array(C * C * C); for (let z = 0; z < c; z++) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) { let lo = 1e9, hi = -1e9; for (let q = 0; q < 8; q++) { const v = rough[(z + (q >> 2)) * C * C + (y + (q >> 1 & 1)) * C + x + (q & 1)]; lo = Math.min(lo, v); hi = Math.max(hi, v); } if (lo < 1.2 && hi > -1.2) near[z * C * C + y * C + x] = 1; }
  const F = new Float32Array(N * N * N), todo = [], mark = new Uint8Array(N * N * N);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) F[(z * N + y) * N + x] = rough[(Math.round(z / 4) * C + Math.round(y / 4)) * C + Math.round(x / 4)];
  for (let z = 0; z < c; z++) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) if (near[z * C * C + y * C + x]) for (let k = 0; k <= 4; k++) for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const p = ((z * 4 + k) * N + y * 4 + j) * N + x * 4 + i; if (!mark[p]) { mark[p] = 1; todo.push(p); } }
  const fine = new Float32Array(todo.length * 3); todo.forEach((p, i) => { fine[i * 3] = p % N / n * 2 - 1; fine[i * 3 + 1] = (p / N | 0) % N / n * 2 - 1; fine[i * 3 + 2] = (p / N / N | 0) / n * 2 - 1; });
  const f = await ask(fine); todo.forEach((p, i) => { F[p] = f[i * 4] - LEVEL; });
  // Rand schließen, damit das Modell nie offen ist (z. B. eine abgeschnittene Person unten).
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (const p of [(a * N + b) * N, (a * N + b) * N + n, (a * N) * N + b, (a * N + n) * N + b, a * N + b, (n * N + a) * N + b]) F[p] = Math.min(F[p], -1);
  return { F, N };
}
/** Oberfläche als glattes Netz („surface nets“): ein Punkt je Zelle, Vierecke zwischen Nachbarn. */
function surface(F, N) {
  const id = new Int32Array(N * N * N).fill(-1), V = [], T = [], off = [0, 1, N, N + 1, N * N, N * N + 1, N * N + N, N * N + N + 1], E = []; for (let a = 0; a < 8; a++) for (const s of [1, 2, 4]) if (!(a & s)) E.push([a, a | s]);
  for (let z = 0; z < N - 1; z++) for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
    const p = (z * N + y) * N + x; let m = 0; for (let q = 0; q < 8; q++) if (F[p + off[q]] > 0) m |= 1 << q; if (m === 0 || m === 255) continue;
    let X = 0, Y = 0, Z = 0, c = 0; for (const [a, b] of E) { if ((m >> a & 1) === (m >> b & 1)) continue; const u = F[p + off[a]], t = u / (u - F[p + off[b]]), d = a ^ b; X += (a & 1) + (d === 1 ? t : 0); Y += (a >> 1 & 1) + (d === 2 ? t : 0); Z += (a >> 2) + (d === 4 ? t : 0); c++; }
    id[p] = V.length / 3; V.push(x + X / c, y + Y / c, z + Z / c);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) T.push(a, c, b, a, d, c); else T.push(a, b, c, a, c, d); };
  for (let z = 1; z < N - 1; z++) for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const p = (z * N + y) * N + x, s = F[p] > 0;
    if (s !== F[p + 1] > 0) quad(id[p - N * N - N], id[p - N * N], id[p], id[p - N], !s);
    if (s !== F[p + N] > 0) quad(id[p - N * N - 1], id[p - 1], id[p], id[p - N * N], !s);
    if (s !== F[p + N * N] > 0) quad(id[p - N - 1], id[p - N], id[p], id[p - 1], !s);
  }
  return { V: new Float32Array(V), T: new Uint32Array(T) };
}
/** Kleine, frei schwebende Krümel weglassen. */
function biggest(m) {
  const n = m.V.length / 3, up = new Int32Array(n).map((_, i) => i), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let i = 0; i < m.T.length; i += 3) { const a = find(m.T[i]); up[find(m.T[i + 1])] = a; up[find(m.T[i + 2])] = a; }
  const c = new Int32Array(n); for (let i = 0; i < n; i++) c[find(i)]++; const top = c.reduce((a, b) => Math.max(a, b), 0), to = new Int32Array(n).fill(-1), V = [];
  for (let i = 0; i < n; i++) if (c[find(i)] > top * .03) { to[i] = V.length / 3; V.push(m.V[i * 3], m.V[i * 3 + 1], m.V[i * 3 + 2]); }
  return { V: new Float32Array(V), T: m.T.map((v) => to[v]).filter((v) => v !== 0xffffffff) };
}
function around(m) { const n = m.V.length / 3, S = Array.from({ length: n }, () => []); for (let i = 0; i < m.T.length; i += 3) for (let k = 0; k < 3; k++) { const a = m.T[i + k], b = m.T[i + (k + 1) % 3]; if (!S[a].includes(b)) S[a].push(b); if (!S[b].includes(a)) S[b].push(a); } return S; }
/** Glätten ohne Schrumpfen (Taubin): nimmt die feinen Ringe des Rasters weg, die Form bleibt. */
function smooth(V, S, times) { for (let r = 0; r < times * 2; r++) { const k = r % 2 ? -.53 : .5, O = new Float32Array(V); for (let i = 0; i < S.length; i++) { const s = S[i], l = s.length; if (!l) continue; for (let a = 0; a < 3; a++) { let q = 0; for (const j of s) q += O[j * 3 + a]; V[i * 3 + a] = O[i * 3 + a] + (q / l - O[i * 3 + a]) * k; } } } return V; }
function normals(V, T) {
  const N = new Float32Array(V.length); for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const p of [a, b, c]) { N[p] += x; N[p + 1] += y; N[p + 2] += z; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N;
}
/** Farben am Rand nach außen ziehen, damit an der Kante kein Hintergrund auf das Modell kommt. */
function bleed(im) {
  const { w, h, d } = im, N = w * h, done = new Uint8Array(N); let edge = []; for (let i = 0; i < N; i++) if (d[i * 4 + 3] > 235) done[i] = 1; for (let i = 0; i < N; i++) if (done[i]) edge.push(i);
  while (edge.length) { const next = []; for (const p of edge) { const x = p % w; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < N && !done[q]) { done[q] = 1; for (let k = 0; k < 3; k++) d[q * 4 + k] = d[p * 4 + k]; next.push(q); } } edge = next; }
  return im;
}
const uvOf = (x, y, z) => [.5 + y / (CAM - x) / (2 * TAN), .5 - z / (CAM - x) / (2 * TAN)];
/** Welche Punkte sieht man auf dem Originalbild wirklich? (Tiefenbild aus Sicht der Kamera) */
function seen(V, T, N) {
  const S = 640, Z = new Float32Array(S * S).fill(1e9), n = V.length / 3, U = new Float32Array(n * 2), D = new Float32Array(n), ok = new Float32Array(n);
  for (let i = 0; i < n; i++) { const [u, v] = uvOf(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); U[i * 2] = u; U[i * 2 + 1] = v; D[i] = CAM - V[i * 3]; }
  for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], c = T[i + 2], ax = U[a * 2] * S, ay = U[a * 2 + 1] * S, bx = U[b * 2] * S, by = U[b * 2 + 1] * S, cx = U[c * 2] * S, cy = U[c * 2 + 1] * S, A = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(A) < 1e-9) continue; for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(S - 1, Math.ceil(Math.max(ay, by, cy))); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx))); x++) { const w1 = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / A, w2 = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / A; if (w1 < -.01 || w2 < -.01 || w1 + w2 > 1.01) continue; const z = D[a] + (D[b] - D[a]) * w1 + (D[c] - D[a]) * w2; if (z < Z[y * S + x]) Z[y * S + x] = z; } }
  for (let i = 0; i < n; i++) { const x = CAM - V[i * 3], y = -V[i * 3 + 1], z = -V[i * 3 + 2], l = Math.hypot(x, y, z), face = (N[i * 3] * x + N[i * 3 + 1] * y + N[i * 3 + 2] * z) / l, px = Math.min(S - 1, Math.max(0, Math.round(U[i * 2] * S))), py = Math.min(S - 1, Math.max(0, Math.round(U[i * 2 + 1] * S))); ok[i] = D[i] < Z[py * S + px] + .06 ? face : -1; }
  return { U, ok };
}
const lin = (v) => { v = Math.max(0, Math.min(1, v)); return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
function glb(m, tex, name) {
  const J = { asset: { version: "2.0", generator: "Mythos Bild zu 3D" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }], meshes: [{ primitives: [] }], materials: [], textures: [{ source: 0, sampler: 0 }], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }], images: [], accessors: [], bufferViews: [], buffers: [] }, parts = []; let off = 0;
  const view = (a, target) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); J.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); parts.push(b, Buffer.alloc((4 - b.length % 4) % 4)); off += Math.ceil(b.length / 4) * 4; return J.bufferViews.length - 1; };
  const acc = (a, type, n, target, extra) => { J.accessors.push({ bufferView: view(a, target), componentType: a instanceof Uint32Array ? 5125 : a instanceof Uint8Array ? 5121 : 5126, count: a.length / n, type, ...extra }); return J.accessors.length - 1; };
  for (const s of m) { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < s.P.length; i++) { mn[i % 3] = Math.min(mn[i % 3], s.P[i]); mx[i % 3] = Math.max(mx[i % 3], s.P[i]); } const at = { POSITION: acc(s.P, "VEC3", 3, 34962, { min: mn, max: mx }), NORMAL: acc(s.N, "VEC3", 3, 34962) }; if (s.U) at.TEXCOORD_0 = acc(s.U, "VEC2", 2, 34962); else at.COLOR_0 = acc(s.C, "VEC4", 4, 34962, { normalized: true }); J.materials.push({ name: s.U ? "Bild" : "Rest", doubleSided: true, pbrMetallicRoughness: { ...(s.U ? { baseColorTexture: { index: 0 } } : {}), metallicFactor: 0, roughnessFactor: .85 } }); J.meshes[0].primitives.push({ attributes: at, indices: acc(s.I, "SCALAR", 1, 34963), material: J.materials.length - 1 }); }
  J.images.push({ bufferView: view(tex), mimeType: "image/png" }); J.buffers.push({ byteLength: off });
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]); const h = Buffer.alloc(20), b = Buffer.alloc(8); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + off, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16); b.writeUInt32LE(off, 0); b.writeUInt32LE(0x004e4942, 4); return Buffer.concat([h, js, b, ...parts]);
}

/** Das fertige Modell von vier Seiten als Bild, damit man es sofort im Chat sieht. */
function preview(parts, tex) {
  const W = 330, H = 440, Q = 2, views = [0, 45, 90, 180], w = W * Q, h = H * Q, big = { w: w * 4, h, d: new Uint8ClampedArray(w * 4 * h * 4) };
  for (let i = 0; i < big.d.length; i++) big.d[i] = i % 4 === 3 ? 255 : 236;
  let r = .1, top = .1; for (const p of parts) for (let i = 0; i < p.P.length; i += 3) { r = Math.max(r, Math.hypot(p.P[i], p.P[i + 2])); top = Math.max(top, p.P[i + 1]); }
  const s = Math.min(w * .46 / r, h * .9 / top), base = h / 2 + top * s / 2;
  views.forEach((deg, vi) => {
    const c = Math.cos(deg * Math.PI / 180), q = Math.sin(deg * Math.PI / 180), Z = new Float32Array(w * h).fill(-1e9);
    for (const p of parts) {
      const n = p.P.length / 3, X = new Float32Array(n), Y = new Float32Array(n), D = new Float32Array(n), L = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = p.P[i * 3], z = p.P[i * 3 + 2], nx = p.N[i * 3], nz = p.N[i * 3 + 2]; X[i] = w / 2 + (x * c - z * q) * s; Y[i] = base - p.P[i * 3 + 1] * s; D[i] = x * q + z * c; L[i] = Math.min(1.12, .62 + .42 * Math.max(0, (nx * c - nz * q) * -.3 + p.N[i * 3 + 1] * .45 + (nx * q + nz * c) * .84)); }
      for (let t = 0; t < p.I.length; t += 3) {
        const a = p.I[t], b = p.I[t + 1], d = p.I[t + 2], A = (X[b] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[b] - Y[a]); if (Math.abs(A) < 1e-9) continue;
        for (let y = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[d]) - .5)); y <= Math.min(h - 1, Math.max(Y[a], Y[b], Y[d]) + .5); y++) for (let x = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[d]) - .5)); x <= Math.min(w - 1, Math.max(X[a], X[b], X[d]) + .5); x++) {
          const u = ((x - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (y - Y[a])) / A, v = ((X[b] - X[a]) * (y - Y[a]) - (x - X[a]) * (Y[b] - Y[a])) / A; if (u < -.02 || v < -.02 || u + v > 1.02) continue;
          const z = D[a] + (D[b] - D[a]) * u + (D[d] - D[a]) * v, at = y * w + x; if (z <= Z[at]) continue; Z[at] = z;
          const l = L[a] + (L[b] - L[a]) * u + (L[d] - L[a]) * v, o = (y * big.w + vi * w + x) * 4, mix = (M, k, n) => M[a * n + k] + (M[b * n + k] - M[a * n + k]) * u + (M[d * n + k] - M[a * n + k]) * v;
          if (p.U) { const i = (Math.max(0, Math.min(tex.h - 1, Math.round(mix(p.U, 1, 2) * tex.h))) * tex.w + Math.max(0, Math.min(tex.w - 1, Math.round(mix(p.U, 0, 2) * tex.w)))) * 4; for (let k = 0; k < 3; k++) big.d[o + k] = tex.d[i + k] * l; }
          else for (let k = 0; k < 3; k++) { const e = mix(p.C, k, 4) / 255; big.d[o + k] = (e <= .0031308 ? e * 12.92 : 1.055 * Math.pow(e, 1 / 2.4) - .055) * 255 * l; }
        }
      }
    }
  });
  const out = { w: W * 4, h: H, d: new Uint8ClampedArray(W * 4 * H * 4) };
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) for (let k = 0; k < 4; k++) { let a = 0; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) a += big.d[((y * Q + j) * big.w + x * Q + i) * 4 + k]; out.d[(y * out.w + x) * 4 + k] = a / Q / Q; }
  return writePng(out, true);
}
/** Eine HTML-Datei zum Drehen und Zoomen: läuft in jedem Browser, auch ohne Internet. */
function viewer(glbFile, name) {
  const run = function (b64) {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, V = new DataView(bin), jl = V.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 20, jl))), off = 28 + jl;
    const cv = document.querySelector("canvas"), gl = cv.getContext("webgl2", { antialias: true }); if (!gl) { document.querySelector("p").textContent = "Dieser Browser kann kein 3D anzeigen."; return; }
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "#version 300 es\nlayout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec2 t;layout(location=3) in vec4 c;uniform mat4 m;uniform mat3 r;out vec3 N;out vec2 T;out vec4 C;void main(){gl_Position=m*vec4(p,1.);N=r*n;T=t;C=c;}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;in vec3 N;in vec2 T;in vec4 C;uniform sampler2D s;uniform float pic;out vec4 o;void main(){vec3 n=normalize(N);float l=min(1.12,.62+.42*max(0.,dot(n,vec3(-.3,.45,.84))));vec3 c=pic>.5?texture(s,T).rgb:pow(C.rgb,vec3(1./2.2));o=vec4(c*l,1.);}"));
    gl.linkProgram(pr); gl.useProgram(pr); gl.enable(gl.DEPTH_TEST);
    const u = (n) => gl.getUniformLocation(pr, n), view = (i) => { const v = J.bufferViews[i]; return new Uint8Array(bin, off + (v.byteOffset || 0), v.byteLength); };
    const parts = J.meshes[0].primitives.map((p) => {
      const va = gl.createVertexArray(); gl.bindVertexArray(va);
      const put = (loc, id, n, type, norm) => { if (id === undefined) return; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, view(J.accessors[id].bufferView), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, 0, 0); };
      put(0, p.attributes.POSITION, 3, gl.FLOAT, false); put(1, p.attributes.NORMAL, 3, gl.FLOAT, false); put(2, p.attributes.TEXCOORD_0, 2, gl.FLOAT, false); put(3, p.attributes.COLOR_0, 4, gl.UNSIGNED_BYTE, true);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, view(J.accessors[p.indices].bufferView), gl.STATIC_DRAW);
      return { va, n: J.accessors[p.indices].count, pic: p.attributes.TEXCOORD_0 !== undefined };
    });
    let high = 0, wide = 0; J.meshes[0].primitives.forEach((p) => { const a = J.accessors[p.attributes.POSITION]; high = Math.max(high, a.max[1]); wide = Math.max(wide, Math.hypot(Math.max(a.max[0], -a.min[0]), Math.max(a.max[2], -a.min[2]))); });
    const img = new Image(); img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); requestAnimationFrame(draw); };
    img.src = URL.createObjectURL(new Blob([view(J.images[0].bufferView)], { type: "image/png" }));
    let yaw = .5, tilt = .12, zoom = 1, spin = !matchMedia("(prefers-reduced-motion: reduce)").matches, last = 0, pinch = 0; const touch = new Map();
    cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); spin = false; pinch = 0; };
    cv.onpointermove = (e) => { const o = touch.get(e.pointerId); if (!o) return; if (touch.size === 1) { yaw += (e.clientX - o[0]) * .01; tilt = Math.max(-1.4, Math.min(1.4, tilt + (e.clientY - o[1]) * .008)); } touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 2) { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = Math.max(.5, Math.min(5, zoom * d / pinch)); pinch = d; } };
    cv.onpointerup = cv.onpointercancel = (e) => { touch.delete(e.pointerId); pinch = 0; };
    cv.addEventListener("wheel", (e) => { e.preventDefault(); zoom = Math.max(.5, Math.min(5, zoom * Math.exp(-e.deltaY * .001))); }, { passive: false }); cv.ondblclick = () => { zoom = 1; tilt = .12; spin = !spin; };
    function draw(t) {
      const k = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * k), H = Math.round(innerHeight * k); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (spin) yaw += Math.min(50, t - last) * .0006; last = t; gl.viewport(0, 0, W, H); gl.clearColor(.925, .92, .91, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const a = W / H, f = 3.2, d = Math.max(high * .5 * f, wide * f / a) * 1.18 / zoom + wide * .6, c = Math.cos(yaw), s = Math.sin(yaw), C = Math.cos(tilt), S = Math.sin(tilt), n = Math.max(.05, d - 3), far = d + 4, q = (far + n) / (n - far), w = 2 * far * n / (n - far), y = -high / 2;
      const R = [c, s * S, -s * C, 0, C, S, s, -c * S, c * C]; gl.uniformMatrix3fv(u("r"), false, R);
      const col = (x, z) => [x[0] * f / a, x[1] * f, x[2] * q + z * w, -x[2]], T = [R[3] * y, R[4] * y, R[5] * y - d]; gl.uniformMatrix4fv(u("m"), false, [...col(R.slice(0, 3), 0), ...col(R.slice(3, 6), 0), ...col(R.slice(6, 9), 0), ...[T[0] * f / a, T[1] * f, T[2] * q + w, -T[2]]]);
      for (const p of parts) { gl.uniform1f(u("pic"), p.pic ? 1 : 0); gl.bindVertexArray(p.va); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, 0); } requestAnimationFrame(draw);
    }
  };
  const safe = String(name || "3D-Modell").replace(/[&<>"]/g, "");
  return "<!doctype html><html lang=\"de\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + safe + "</title><style>html,body{margin:0;height:100%;background:#ecebe8;overflow:hidden;font:14px system-ui,sans-serif;color:#6b6862}canvas{width:100vw;height:100vh;display:block;touch-action:none;cursor:grab}p{position:fixed;left:0;right:0;bottom:calc(14px + env(safe-area-inset-bottom));margin:0;text-align:center;pointer-events:none}</style><canvas aria-label=\"" + safe + "\"></canvas><p>Ziehen zum Drehen, Mausrad oder zwei Finger zum Zoomen</p><script>(" + run + ")(\"" + glbFile.toString("base64") + "\")</script></html>";
}

/** Der lange Teil: aus dem Bild die Form samt Rückseite berechnen. */
async function shapes(list, log) {
  const s = await session("form.onnx"), out = [];
  for (let i = 0; i < list.length; i++) { log((i ? "Berechne Kopf und Schultern noch einmal in hoher Auflösung" : "Berechne die Form, auch die Rückseite") + " …"); const r = await s.run({ image: new ort.Tensor("float32", list[i], [1, 3, 512, 512]) }); out.push(Float32Array.from(r[s.outputNames[0]].data)); }
  await s.release(); return out;
}
/** Bild (Buffer) → { glb, punkte, sekunden }. detail: "schnell" = gröberes Netz */
async function build(buf, o = {}) {
  const log = o.log || (() => {}), t0 = Date.now();
  log("Stelle das Motiv frei …"); runtime();
  const im = await cutOut(readImage(buf)), b = crop(im), side = Math.max(b.w, b.h) / .85, x0 = b.x + b.w / 2 - side / 2, y0 = b.y + b.h / 2 - side / 2;
  // Außerhalb des Motivs nichts mitnehmen (z. B. ein zweiter kleiner Gegenstand am Rand).
  const own = { w: im.w, h: im.h, d: new Uint8Array(im.d) }; for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (x < b.x || y < b.y || x >= b.x + b.w || y >= b.y + b.h) own.d[(y * im.w + x) * 4 + 3] = 0;
  const head = headPart(own, b), jobs = [[own, x0, y0, side]];
  if (head) { const only = { w: own.w, h: own.h, d: new Uint8Array(own.d) }, hs = Math.max(head.w, head.h) / .85; for (let y = head.y + head.h; y < own.h; y++) for (let x = 0; x < own.w; x++) only.d[(y * own.w + x) * 4 + 3] = 0; jobs.push([only, head.x + head.w / 2 - hs / 2, head.y + head.h / 2 - hs / 2, hs]); }
  const forms = await shapes(jobs.map(([p, x, y, w]) => { const q = resample(p, x, y, w, w, 512, 512), v = new Float32Array(512 * 512 * 3); for (let i = 0; i < 512 * 512; i++) { const a = q.d[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) v[k * 512 * 512 + i] = (q.d[i * 4 + k] * a + 127 * (1 - a)) / 255; } return v; }), log);
  log("Baue das Netz …"); const dec = await session("punkte.onnx"), body = { ask: asker(dec, forms[0]), x0, y0, side };
  const ask = head ? await join(body, { ask: asker(dec, forms[1]), x0: jobs[1][1], y0: jobs[1][2], side: jobs[1][3] }, head) : body.ask;
  const n = o.detail === "schnell" ? (head ? 224 : 160) : head ? 384 : 256, f = await field(ask, n), m = biggest(surface(f.F, f.N)); if (m.T.length < 300) throw new Error("Aus diesem Bild entsteht keine brauchbare Form. Nimm ein Bild mit klarem Motiv.");
  const S = around(m), cnt = m.V.length / 3; smooth(m.V, S, 6); for (let i = 0; i < m.V.length; i++) m.V[i] = (m.V[i] / n * 2 - 1);
  const col = await ask(m.V); await dec.release(); for (let i = 0; i < m.V.length; i++) m.V[i] *= RADIUS;
  // Weiche Normalen: Licht zeigt die Form, nicht die Rechenfehler.
  const soft = normals(smooth(new Float32Array(m.V), S, 12), m.T), C = new Float32Array(cnt * 3); for (let i = 0; i < cnt; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = col[i * 4 + 1 + k];
  log("Übertrage das Originalbild auf das Modell …");
  const K = Math.max(512, Math.min(1024, Math.round(side))), tex = resample(own, x0, y0, side, side, K, K), hard = new Uint8Array(K * K); for (let i = 0; i < K * K; i++) hard[i] = tex.d[i * 4 + 3] > 200 ? 1 : 0; bleed(tex);
  const v = seen(m.V, m.T, soft), front = new Uint8Array(cnt), shift = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) { const px = Math.round(v.U[i * 2] * K), py = Math.round(v.U[i * 2 + 1] * K); if (v.ok[i] > .12 && px >= 0 && py >= 0 && px < K && py < K && hard[py * K + px]) { front[i] = 1; for (let k = 0; k < 3; k++) shift[i * 3 + k] = tex.d[(py * K + px) * 4 + k] / 255 - C[i * 3 + k]; } }
  // Übergang: Der Farbunterschied an der Kante läuft auf den Seiten weich aus.
  for (let t = 0; t < 40; t++) { const O = new Float32Array(shift); for (let i = 0; i < cnt; i++) { if (front[i] || !S[i].length) continue; for (let k = 0; k < 3; k++) { let a = 0; for (const j of S[i]) a += O[j * 3 + k]; shift[i * 3 + k] = a / S[i].length * .97; } } }
  const A = [], R = []; for (let i = 0; i < m.T.length; i += 3) (front[m.T[i]] && front[m.T[i + 1]] && front[m.T[i + 2]] ? A : R).push(m.T[i], m.T[i + 1], m.T[i + 2]);
  // Aufrecht, Blick nach vorn, steht auf dem Boden, längste Seite = 1,8.
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const G = new Float32Array(m.V.length), GN = new Float32Array(m.V.length); for (let i = 0; i < cnt; i++) for (let k = 0; k < 3; k++) { G[i * 3 + k] = m.V[i * 3 + (k + 1) % 3]; GN[i * 3 + k] = soft[i * 3 + (k + 1) % 3]; lo[k] = Math.min(lo[k], G[i * 3 + k]); hi[k] = Math.max(hi[k], G[i * 3 + k]); }
  const size = 1.8 / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); for (let i = 0; i < G.length; i++) { const k = i % 3; G[i] = (G[i] - (k === 1 ? lo[1] : (lo[k] + hi[k]) / 2)) * size; }
  const pick = (T, pic) => { const to = new Int32Array(cnt).fill(-1), ids = []; const I = Uint32Array.from(T, (i) => { if (to[i] < 0) { to[i] = ids.length; ids.push(i); } return to[i]; }), P = new Float32Array(ids.length * 3), Q = new Float32Array(ids.length * 3), U = pic && new Float32Array(ids.length * 2), D = !pic && new Uint8Array(ids.length * 4); ids.forEach((i, j) => { for (let k = 0; k < 3; k++) { P[j * 3 + k] = G[i * 3 + k]; Q[j * 3 + k] = GN[i * 3 + k]; if (D) D[j * 4 + k] = Math.round(lin(C[i * 3 + k] + shift[i * 3 + k]) * 255); } if (D) D[j * 4 + 3] = 255; if (U) { U[j * 2] = v.U[i * 2]; U[j * 2 + 1] = v.U[i * 2 + 1]; } }); return { P, N: Q, U, C: D, I }; };
  const parts = [A.length && pick(A, true), R.length && pick(R, false)].filter(Boolean);
  const skin = { w: K, h: K, d: Uint8ClampedArray.from(tex.d) };
  return { glb: glb(parts, writePng(skin, true), o.name || "Modell"), bild: preview(parts, skin), punkte: cnt, dreiecke: m.T.length / 3, sekunden: Math.round((Date.now() - t0) / 1000) };
}
/** Immer nur ein Modell gleichzeitig: Es braucht viel Arbeitsspeicher. */
const make = (buf, o) => { const p = busy.then(() => build(buf, o)); busy = p.catch(() => {}); return p; };

// ---------- MCP-Server (stdio) ----------
/** Bild aus Pfad, data-URL oder https-Adresse. */
async function source(v) {
  v = String(v || "").trim().replace(/^["']|["']$/g, "");
  const d = /^data:image\/[\w+.-]+;base64,(.+)$/s.exec(v); if (d) return Buffer.from(d[1], "base64");
  if (/^https:\/\//i.test(v)) { const r = await fetch(v, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error("Das Bild ließ sich nicht laden (HTTP " + r.status + ")."); return Buffer.from(await r.arrayBuffer()); }
  const f = v.startsWith("file:") ? require("url").fileURLToPath(v) : path.resolve(v.replace(/^~(?=[\\/])/, os.homedir()));
  if (!fs.existsSync(f)) throw new Error("Die Datei gibt es nicht: " + f); return fs.readFileSync(f);
}
const TOOL = {
  name: "bild_zu_3d", description: "Macht aus EINEM Bild (JPG/PNG: Person, Tier, Figur, Gegenstand) ein echtes, rundum fertiges 3D-Modell als GLB-Datei mit Farben, samt Seiten und Rückseite. Läuft kostenlos auf diesem Rechner und dauert etwa 1 bis 3 Minuten. Du bekommst die GLB-Datei (für Blender, Unity, Godot, Three.js), eine HTML-Datei zum Drehen im Browser und ein Bild von vier Seiten.",
  inputSchema: { type: "object", required: ["bild"], properties: { bild: { type: "string", description: "Dateipfad, https-Adresse oder data-URL. In Mythos: \"mythos-bild-1\" für das erste angehängte Bild im Chat." }, ziel: { type: "string", description: "Wohin die GLB-Datei soll (Pfad). Relativ zum Projektordner. Ohne Angabe: Ordner Downloads." }, detail: { type: "string", enum: ["fein", "schnell"], description: "fein = Standard; schnell = gröberes, kleineres Netz, gut für Spiele" } } },
};
function server() {
  const say = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n"), text = (t, isError) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });
  const call = async (id, p) => {
    if (!p || p.name !== TOOL.name) return say({ id, error: { code: -32602, message: "Dieses Werkzeug gibt es nicht." } });
    const a = p.arguments || {}, token = p._meta && p._meta.progressToken; let step = 0;
    const log = (m) => { if (token !== undefined) say({ method: "notifications/progress", params: { progressToken: token, progress: ++step, message: m } }); };
    // Vorhandene Dateien werden nie überschrieben.
    try {
      const down = path.join(os.homedir(), "Downloads"); let out = a.ziel ? path.resolve(String(a.ziel).replace(/^~(?=[\\/])/, os.homedir())) : path.join(fs.existsSync(down) ? down : os.homedir(), "modell.glb"); if (!/\.glb$/i.test(out)) out += ".glb";
      const page = () => out.replace(/\.glb$/i, ".html"); for (let n = 2, b = out; fs.existsSync(out) || fs.existsSync(page()); n++) out = b.replace(/\.glb$/i, "-" + n + ".glb");
      await ensure(log); const pic = await source(a.bild); const r = await make(pic, { log, detail: a.detail, name: path.basename(out, ".glb") }); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, r.glb); fs.writeFileSync(page(), viewer(r.glb, path.basename(out, ".glb")));
      const done = text("Fertig: " + out + " (" + (r.glb.length / 1e6).toFixed(1) + " MB, " + r.dreiecke + " Dreiecke, " + r.sekunden + " s). Zum Drehen im Browser: " + page() + ". Das Bild zeigt das Modell von vorn, schräg, von der Seite und von hinten. Vorne liegt das Originalbild auf dem Modell; Seiten und Rückseite hat die KI geschätzt.");
      done.content.push({ type: "image", mimeType: "image/png", data: r.bild.toString("base64") }); say({ id, result: done });
    } catch (e) { say({ id, result: text(e.message, true) }); }
  };
  let rest = ""; process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d) => { rest += d; for (let i; (i = rest.indexOf("\n")) >= 0;) { const line = rest.slice(0, i).trim(); rest = rest.slice(i + 1); if (!line) continue; let m; try { m = JSON.parse(line); } catch { continue; }
    if (m.id === undefined) continue;
    if (m.method === "initialize") say({ id: m.id, result: { protocolVersion: (m.params && m.params.protocolVersion) || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "bild-zu-3d", version: "1.0.0" } } });
    else if (m.method === "ping") say({ id: m.id, result: {} });
    else if (m.method === "tools/list") say({ id: m.id, result: { tools: [TOOL] } });
    else if (m.method === "tools/call") call(m.id, m.params);
    else say({ id: m.id, error: { code: -32601, message: "Nicht unterstützt" } });
  } });
  process.stdin.on("end", () => busy.finally(() => process.exit(0)));
}
if (require.main === module) server();

module.exports = { viewer, setup, ensure, make, FILES, readImage, writePng, dir };
