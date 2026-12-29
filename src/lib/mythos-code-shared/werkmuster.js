/* MythosMuster – geprüfte Code-Muster für die Werkbank. Mythos bekommt nur die, die zum Wunsch passen, und baut sie in seinen eigenen Code ein.
   Jedes Muster ist ein lauffähiges ES-Modul (src/lib/werkbank.test.ts setzt sie zusammen). Keine Rückwärts-Anführungszeichen im Code. */
(function (W) {
  "use strict";
  const M = {};
  M.himmel = { when: /./, text: String.raw`import * as THREE from "three";
// Himmel, Sonne mit weichem Schatten, Umgebungslicht, Nebel. Farben ändern = Morgen, Abend, Sturm.
export function himmel(scene, renderer, o = {}) {
  const { oben = "#2b66b8", unten = "#cfe2f0", sonne = [0.55, 0.5, 0.4], farbe = "#fff0d6", kraft = 3.4, sicht = 420, reichweite = 60 } = o;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const dir = new THREE.Vector3(...sonne).normalize();
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(oben) }, b: { value: new THREE.Color(unten) }, s: { value: new THREE.Color(farbe) }, d: { value: dir } },
    vertexShader: "varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 v; uniform vec3 a, b, s, d; void main(){ vec3 r = normalize(v); float h = max(r.y, 0.0), z = max(dot(r, d), 0.0); vec3 c = mix(b, a, 1.0 - exp(-h * 3.2)); c = mix(c, s, pow(z, 7.0) * 0.45); c += s * pow(z, 900.0) * 9.0; gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
  const kuppel = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), mat); kuppel.name = "Himmel"; kuppel.frustumCulled = false; scene.add(kuppel);
  const probe = new THREE.Scene(); probe.add(kuppel.clone()); const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(probe, 0.03, 1, 2000).texture; scene.environmentIntensity = 0.7; scene.add(new THREE.HemisphereLight(unten, "#b9a68e", 1.5)); // Hemisphere hellt Schatten warm auf
  scene.fog = new THREE.Fog(unten, sicht * 0.25, sicht);
  const licht = new THREE.DirectionalLight(farbe, kraft); licht.castShadow = true; licht.shadow.mapSize.set(2048, 2048); licht.shadow.bias = -0.0004; licht.shadow.normalBias = 0.05;
  const k = licht.shadow.camera; k.left = k.bottom = -reichweite; k.right = k.top = reichweite; k.far = 400; scene.add(licht, licht.target);
  // jedes Bild aufrufen: Schatten und Himmel wandern mit der Figur
  return { folge(p, kamera) { licht.target.position.copy(p); licht.position.copy(p).addScaledVector(dir, 180); kuppel.position.copy(kamera.position); } };
}` };
  M.stadt = { when: /stadt|city|spider|swing|schwing|gta|hochh(?:a|ä)us|skyline|großstadt|new york|straße|dächer|parkour/i, text: String.raw`import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
// Stadt aus vier Fassadenarten: alle Häuser einer Art sind EINE Geometrie (vier Zeichenaufrufe). haeuser = Kästen für Kollision und Seil.
const zufall = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
function bild(b, h, malen, wdh) { const c = document.createElement("canvas"); c.width = b; c.height = h; malen(c.getContext("2d"), b, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (wdh) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const ARTEN = [["#b9a48c", "#e6dccb", 0.5], ["#8d4f3e", "#d9c7b0", 0.42], ["#c9ccd0", "#eef0f2", 0.62], ["#46586b", "#7f93a6", 0.86]]; // Wand, Rahmen, Fensteranteil
// eine Kachel = 4 Fenster breit (12 m) und 4 Stockwerke hoch (14 m)
const fassade = ([wand, rahmen, teil], r, nacht = 0.95) => /* nacht 0.4 = viele Fenster leuchten */ bild(512, 512, (g) => { g.fillStyle = wand; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? "rgba(255,255,255,.04)" : "rgba(0,0,0,.05)"; g.fillRect(r() * 512, r() * 512, 14, 3); }
  for (let y = 0; y < 4; y++) { g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(0, y * 128 + 122, 512, 6); g.fillStyle = rahmen; g.fillRect(0, y * 128 + 116, 512, 6); for (let x = 0; x < 4; x++) { const w = 128 * teil, h = 82, l = x * 128 + (128 - w) / 2, o = y * 128 + 22; g.fillStyle = rahmen; g.fillRect(l - 5, o - 5, w + 10, h + 10); const v = g.createLinearGradient(l, o, l + w, o + h), hell = r(); v.addColorStop(0, hell > nacht ? "#ffe3a8" : "#9fc2dd"); v.addColorStop(0.5, hell > nacht ? "#e9bd72" : "#4d6f8c"); v.addColorStop(1, "#2a3d50"); g.fillStyle = v; g.fillRect(l, o, w, h); g.fillStyle = rahmen; g.fillRect(l + w / 2 - 2, o, 4, h); } } }, true);
function kasten(x, y, z, b, h, t, kachel) { const g = new THREE.BoxGeometry(b, h, t); if (kachel) { const uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const seite = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, seite ? 0.01 : uv.getX(i) * Math.max(1, Math.round((Math.abs(n.getX(i)) > 0.5 ? t : b) / 3)) / 4, seite ? 0.01 : uv.getY(i) * Math.max(1, Math.round(h / 3.5)) / 4); } } g.translate(x, y + h / 2, z); return g; }
export function stadt(scene, { felder = 9, block = 64, strasse = 20, seed = 7, hoch = 1 } = {}) {
  const r = zufall(seed), teile = ARTEN.map(() => []), beton = [], haeuser = [], halb = felder * block / 2;
  for (let i = 0; i < felder; i++) for (let j = 0; j < felder; j++) {
    const cx = (i + 0.5) * block - halb, cz = (j + 0.5) * block - halb, platz = block - strasse, mitte = 1 - Math.hypot(cx, cz) / (halb * 1.45); beton.push(kasten(cx, 0, cz, platz, 0.25, platz));
    const n = r() < 0.4 ? 1 : 2; for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) {
      const g = platz / n, x = cx + (a - (n - 1) / 2) * g, z = cz + (c - (n - 1) / 2) * g, b = g - 3 - r() * 3, t = g - 3 - r() * 3, h = (16 + 95 * Math.pow(r(), 1.8) * (0.4 + mitte)) * hoch, art = (r() * ARTEN.length) | 0;
      const stufen = h > 60 ? 2 : 1; let y = 0, bb = b, tt = t; for (let s = 0; s < stufen; s++) { const hs = stufen === 1 ? h : s ? h * 0.42 : h * 0.58; teile[art].push(kasten(x, y, z, bb, hs, tt, true)); y += hs; beton.push(kasten(x, y, z, bb + 0.8, 0.9, tt + 0.8)); haeuser.push({ x, z, b: bb / 2 + 0.4, t: tt / 2 + 0.4, h: y + 0.9 }); bb *= 0.7; tt *= 0.7; }
      beton.push(kasten(x, 0, z, b + 0.5, 4.2, t + 0.5)); if (bb > 5) beton.push(kasten(x + bb * 0.2, y + 0.9, z, 3, 2.4, 4)); } }
  const r2 = zufall(seed + 1); teile.forEach((l, i) => { if (!l.length) return; const m = new THREE.Mesh(mergeGeometries(l), new THREE.MeshStandardMaterial({ map: fassade(ARTEN[i], r2), roughness: i === 3 ? 0.25 : 0.8, metalness: i === 3 ? 0.35 : 0 })); m.name = "Häuser" + i; m.castShadow = m.receiveShadow = true; scene.add(m); });
  const bm = new THREE.Mesh(mergeGeometries(beton), new THREE.MeshStandardMaterial({ color: "#a39e95", roughness: 0.92 })); bm.name = "Beton"; bm.castShadow = bm.receiveShadow = true; scene.add(bm);
  // Straße: eine Kachel = ein Block, der Gehweg liegt als Betonplatte darauf
  const u = 1024 / block, tex = bild(1024, 1024, (g) => { g.fillStyle = "#4a4d53"; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,.03)" : "rgba(0,0,0,.06)"; g.fillRect(r2() * 1024, r2() * 1024, 3, 3); } const e = strasse / 2 * u; g.fillStyle = "#e6d9a8"; for (let p = e + 3 * u; p < 1024 - e - 3 * u; p += 5 * u) { for (const q of [0, 1024 - 0.2 * u]) { g.fillRect(p, q, 2.6 * u, 0.2 * u); g.fillRect(q, p, 0.2 * u, 2.6 * u); } } g.fillStyle = "#e9eaec"; for (let p = -e + u; p < e - u; p += 1.6 * u) for (const s of [e + 0.6 * u, 1024 - e - 3.4 * u]) { const v = (p + 1024) % 1024; g.fillRect(s, v, 2.8 * u, 0.8 * u); g.fillRect(v, s, 0.8 * u, 2.8 * u); } }, true);
  tex.repeat.set(felder, felder); const boden = new THREE.Mesh(new THREE.PlaneGeometry(halb * 2, halb * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })); boden.name = "Straße"; boden.receiveShadow = true; scene.add(boden);
  return { haeuser, halb };
}` };
  M.figur = { when: /3-?d|spider|held|figur|mensch|charakter|person|gta|parkour|shooter|third|rollenspiel|rpg|zombie|ritter|abenteuer/i, text: String.raw`import * as THREE from "three";
// Figur mit Gelenken (1,8 m, blickt nach -z). Glieder hängen nach unten, +x dreht sie nach vorn. Farben, Frisur, Rucksack, Umhang: selbst gestalten.
export function figur({ jacke = "#1f6f78", hose = "#23262e", haut = "#d9a07a", akzent = "#ffb02e", haar = "#2a1d18" } = {}) {
  const stoff = (c, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), J = stoff(jacke), H = stoff(hose), S = stoff(haut, 0.6), A = stoff(akzent, 0.5), K = stoff(haar, 0.9), W = stoff("#f2efe8", 0.5), G = new THREE.MeshPhysicalMaterial({ color: "#18222e", roughness: 0.08, clearcoat: 1 });
  const teil = (geo, mat, x, y, z, eltern) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; eltern.add(m); return m; }, gelenk = (x, y, z, eltern) => { const g = new THREE.Group(); g.position.set(x, y, z); eltern.add(g); return g; };
  const dreh = (p, flach = 1) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 20).scale(1, 1, flach), kugel = (r, x = 1, y = 1, z = 1) => new THREE.SphereGeometry(r, 18, 12).scale(x, y, z);
  const glied = (o, u, l) => dreh([[0, -l - 0.03], [u * 0.75, -l - 0.02], [u, -l], [u * 1.05, -l * 0.8], [o * 1.08, -l * 0.3], [o, -0.02], [o * 0.7, 0.02], [0, 0.03]]);
  const alles = new THREE.Group(), g = {}; alles.name = "Held"; g.huefte = gelenk(0, 0.95, 0, alles);
  teil(dreh([[0, -0.13], [0.11, -0.12], [0.16, -0.04], [0.155, 0.06], [0, 0.1]], 0.74), H, 0, 0, 0, g.huefte); g.rumpf = gelenk(0, 0.08, 0, g.huefte);
  teil(dreh([[0, 0], [0.145, 0], [0.155, 0.1], [0.19, 0.26], [0.2, 0.34], [0.17, 0.42], [0.09, 0.47], [0, 0.48]], 0.66), J, 0, 0, 0, g.rumpf); teil(dreh([[0.188, 0.21], [0.2, 0.25], [0.202, 0.29]], 0.68), A, 0, 0, 0, g.rumpf); teil(new THREE.TorusGeometry(0.085, 0.034, 10, 20).rotateX(1.45), A, 0, 0.47, 0, g.rumpf); teil(new THREE.BoxGeometry(0.24, 0.28, 0.1), H, 0, 0.25, 0.16, g.rumpf);
  g.kopf = gelenk(0, 0.52, 0, g.rumpf); teil(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 12), S, 0, 0, 0, g.kopf); teil(kugel(0.108, 0.92, 1.15, 1), S, 0, 0.135, 0, g.kopf); teil(kugel(0.116, 0.97, 0.85, 1.04), K, 0, 0.19, 0.018, g.kopf); teil(new THREE.TorusGeometry(0.106, 0.014, 8, 24).rotateX(1.57), A, 0, 0.16, 0, g.kopf); for (const s of [-1, 1]) teil(kugel(0.042, 1, 0.8, 0.5), G, s * 0.042, 0.155, -0.092, g.kopf);
  for (const [n, s] of [["L", -1], ["R", 1]]) {
    const a = (g["arm" + n] = gelenk(s * 0.2, 0.38, 0, g.rumpf)); teil(kugel(0.07), J, 0, 0, 0, a); teil(glied(0.058, 0.046, 0.27), J, 0, 0, 0, a); const e = (g["ell" + n] = gelenk(0, -0.28, 0, a)); teil(glied(0.046, 0.036, 0.24), J, 0, 0, 0, e); teil(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 12), A, 0, -0.2, 0, e); teil(kugel(0.043, 0.8, 1.25, 0.6), H, 0, -0.29, 0, e); g["hand" + n] = gelenk(0, -0.31, 0, e);
    const b = (g["bein" + n] = gelenk(s * 0.085, -0.06, 0, g.huefte)); teil(glied(0.084, 0.06, 0.4), H, 0, 0, 0, b); const k = (g["knie" + n] = gelenk(0, -0.42, 0, b)); teil(glied(0.058, 0.04, 0.37), H, 0, 0, 0, k); teil(kugel(0.062, 0.85, 0.75, 1.75), W, 0, -0.43, -0.045, k); teil(new THREE.BoxGeometry(0.095, 0.025, 0.235), A, 0, -0.468, -0.045, k);
  }
  // Haltungen: [rumpf, kopf, armL x, armL z, ellL, armR x, armR z, ellR, beinL, knieL, beinR, knieR]
  const HALTUNG = { stehen: [0.02, 0, 0.06, -0.12, 0.25, 0.06, 0.12, 0.25, 0.02, -0.06, -0.02, -0.06], springen: [0.1, 0, 0.9, -0.7, 0.7, 0.9, 0.7, 0.7, 0.9, -1.2, 0.1, -0.6], fallen: [-0.2, 0.3, 0.5, -1.2, 0.5, 0.5, 1.2, 0.5, 0.45, -0.7, -0.15, -1], schwingen: [-0.12, 0.1, 0.4, -0.7, 0.5, 2.95, 0.1, 0.15, 0.6, -0.9, -0.3, -0.5], wand: [-0.1, 0.3, 2.1, -0.3, 0.6, 1.2, 0.3, 1, 1.1, -1.3, -0.1, -0.4] };
  const ZIEL = [["rumpf", "x"], ["kopf", "x"], ["armL", "x"], ["armL", "z"], ["ellL", "x"], ["armR", "x"], ["armR", "z"], ["ellR", "x"], ["beinL", "x"], ["knieL", "x"], ["beinR", "x"], ["knieR", "x"]]; let phase = 0;
  return { gruppe: alles, gelenke: g, bewege(dt, zustand, tempo = 0) { let h = (HALTUNG[zustand] || HALTUNG.stehen).slice(); if (zustand === "stehen" && tempo > 0.6) { const w = Math.min(1, tempo / 7); phase += dt * (4 + tempo * 0.9); const s = Math.sin(phase), c = Math.cos(phase); h = [-0.14 * w, 0.1, -s * w, -0.12, 1.3, s * w, 0.12, 1.3, s * w + 0.2, -0.3 - Math.max(0, -c) * 1.5 * w, -s * w + 0.2, -0.3 - Math.max(0, c) * 1.5 * w]; g.huefte.position.y = 0.95 + Math.abs(c) * 0.05 * w; } const k = 1 - Math.exp(-dt * 12); ZIEL.forEach(([n, a], i) => { g[n].rotation[a] += (h[i] - g[n].rotation[a]) * k; }); } };
}` };
  M.seil = { when: /spider|swing|schwing|seil|haken|greifhaken|grapple|parkour|dächer/i, text: String.raw`import * as THREE from "three";
// Bewegung mit Seil, Lauf, Sprung, Wandlauf gegen Kästen {x, z, b, t, h} (halbe Breite b, halbe Tiefe t, Höhe h).
const V = THREE.Vector3;
export class Bewegung {
  constructor(haeuser, start = new V(0, 60, 0)) { this.h = haeuser; this.p = start; this.v = new V(); this.seil = null; this.zustand = "fallen"; this.boden = false; this.sperre = 0; this.richtung = 0; }
  nahe(x, z, r) { return this.h.filter((k) => Math.abs(k.x - x) < k.b + r && Math.abs(k.z - z) < k.t + r); }
  // Punkt an einer Hauswand schräg vorn oben, möglichst mittig in Flugrichtung
  anker(vor) { let best = null, note = 1e9; const ideal = this.p.clone().addScaledVector(vor, 24).setY(this.p.y + 30); for (const k of this.nahe(this.p.x, this.p.z, 75)) { if (k.h < this.p.y + 10) continue; const a = new V(Math.min(k.x + k.b, Math.max(k.x - k.b, ideal.x)), Math.min(k.h, ideal.y + 8), Math.min(k.z + k.t, Math.max(k.z - k.t, ideal.z))), weg = a.clone().sub(this.p), d = weg.length(); if (d < 9 || d > 85 || weg.dot(vor) < 0) continue; const n = a.distanceTo(ideal); if (n < note) { note = n; best = a; } } return best; }
  /** e = { x, y (vor = 1), halten, tippen }, blick = Winkel der Kamera um y */
  schritt(dt, e, blick) {
    const s = Math.sin(blick), c = Math.cos(blick), wunsch = new V(e.x * c - e.y * s, 0, -e.x * s - e.y * c), v = this.v, p = this.p, flach = () => Math.hypot(v.x, v.z); this.sperre -= dt;
    if (this.boden) { this.zustand = "stehen"; const k = 1 - Math.exp(-dt * 9); v.x += (wunsch.x * 12 - v.x) * k; v.z += (wunsch.z * 12 - v.z) * k; if (e.tippen) { v.y = 17; this.boden = false; this.sperre = 0.18; this.zustand = "springen"; } }
    else {
      v.y = Math.max(-55, v.y - 28 * dt); if (!this.seil && flach() < 44) v.addScaledVector(wunsch, 18 * dt);
      if (e.halten && !this.seil && this.sperre <= 0 && v.y < 8) { const vor = flach() > 8 ? new V(v.x, 0, v.z).normalize().lerp(wunsch, 0.4).normalize() : wunsch.lengthSq() > 0.05 ? wunsch.clone().normalize() : new V(-s, 0, -c), a = this.anker(vor); if (a) this.seil = { a, l: Math.min(a.distanceTo(p), Math.max(12, a.y - 6)) }; }
      if (this.seil) { const q = this.seil, r = q.a.clone().sub(p), d = r.length(); r.divideScalar(d); if (flach() < 44) v.addScaledVector(new V(v.x, 0, v.z).normalize(), 20 * dt); v.addScaledVector(wunsch, 14 * dt); if (d > q.l) { const aus = -v.dot(r); if (aus > 0) { const vorher = v.length(); v.addScaledVector(r, aus); v.multiplyScalar(vorher / (v.length() || 1)); } p.addScaledVector(r, Math.min(d - q.l, 34 * dt)); } this.zustand = "schwingen"; if (!e.halten || q.a.y - p.y < 5 || (r.x * v.x + r.z * v.z < 0 && r.y < 0.55 && v.y > 0)) { this.seil = null; this.sperre = 0.1; if (v.y > 0) v.y += 7; } } else this.zustand = v.y > 2 ? "springen" : "fallen";
    }
    const n = Math.max(1, Math.ceil(v.length() * dt / 0.6)), h = dt / n; for (let i = 0; i < n; i++) { p.addScaledVector(v, h); let grund = 0.05; for (const k of this.nahe(p.x, p.z, 0.45)) { if (p.y > k.h - 0.7) { grund = Math.max(grund, k.h); continue; } const dx = k.b + 0.45 - Math.abs(p.x - k.x), dz = k.t + 0.45 - Math.abs(p.z - k.z), nx = dx < dz ? Math.sign(p.x - k.x) : 0, nz = nx ? 0 : Math.sign(p.z - k.z); p.x += nx * dx * Math.abs(nx); p.z += nz * dz * Math.abs(nz); const rein = v.x * nx + v.z * nz; if (rein < 0) { v.x -= rein * nx; v.z -= rein * nz; if (!this.boden) { v.y = Math.max(v.y, 9); this.zustand = "wand"; this.seil = null; } } } if (p.y <= grund && v.y <= 0) { p.y = grund; v.y = 0; this.boden = true; } else if (p.y > grund + 0.3) this.boden = false; }
    if (flach() > 1.5) this.richtung = Math.atan2(-v.x, -v.z);
  }
}` };
  M.kamera = { when: /3-?d|spider|gta|third|held|parkour|rennspiel|autorennen|shooter|open.?world|abenteuer|realist/i, text: String.raw`import * as THREE from "three";
// Verfolgerkamera: dreht sich mit der Flugrichtung, Wischen dreht sie selbst, Blickfeld wächst mit dem Tempo, bleibt aus Häusern heraus.
export class Verfolger {
  constructor(kamera) { this.k = kamera; this.blick = 0; this.neigung = 0.18; this.ruhe = 0; this.d = 6; }
  wischen(dx, dy) { this.blick -= dx * 0.0062; this.neigung = Math.min(1.1, Math.max(-0.5, this.neigung + dy * 0.0045)); this.ruhe = 1.2; }
  folge(dt, p, v, istHaus) { const t = Math.hypot(v.x, v.z); this.ruhe -= dt; if (this.ruhe < 0 && t > 5) { let a = Math.atan2(-v.x, -v.z) - this.blick; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 2.4) this.blick += a * (1 - Math.exp(-dt * 1.7)); }
    const ab = 5.6 + Math.min(1, t / 40) * 3, c = Math.cos(this.neigung), r = new THREE.Vector3(Math.sin(this.blick) * c, Math.sin(this.neigung), Math.cos(this.blick) * c), kopf = p.clone().setY(p.y + 1.7); let d = ab; for (let s = 1; s <= ab; s += 0.5) { const q = kopf.clone().addScaledVector(r, s); if (q.y < 0.4 || (istHaus && istHaus(q))) { d = Math.max(1.2, s - 0.6); break; } }
    this.d = d < this.d ? d : this.d + (d - this.d) * (1 - Math.exp(-dt * 3)); this.k.position.lerp(kopf.clone().addScaledVector(r, this.d), 1 - Math.exp(-dt * 16)); this.k.lookAt(kopf.addScaledVector(r, -3)); const fov = 62 + Math.min(1, t / 40) * 18; this.k.fov += (fov - this.k.fov) * (1 - Math.exp(-dt * 4)); this.k.updateProjectionMatrix(); }
}` };
  M.eingabe = { when: /spiel|game|3-?d|simulator|shooter|zocken|racer/i, text: String.raw`// Tastatur, Maus und Finger. Links Daumen-Stick (erscheint, wo man tippt), rechts Knöpfe, überall sonst wischen = Kamera drehen.
export function eingabe(flaeche, knoepfe, beimWischen) {
  const e = { x: 0, y: 0, halten: false, tippen: false }, tasten = {}, finger = {}; let stick = null; const css = document.createElement("style");
  css.textContent = ".stick{position:fixed;width:112px;height:112px;margin:-56px;border-radius:50%;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.35);display:none;pointer-events:none;z-index:5}.stick i{position:absolute;left:33px;top:33px;width:46px;height:46px;border-radius:50%;background:rgba(255,255,255,.75)}.knopf{position:fixed;width:84px;height:84px;border-radius:50%;border:0;background:rgba(255,255,255,.18);color:#fff;font:600 14px system-ui;touch-action:none;z-index:5;-webkit-user-select:none;user-select:none}.knopf.an{background:rgba(255,255,255,.45)}"; document.head.append(css);
  const el = document.createElement("div"); el.className = "stick"; el.innerHTML = "<i></i>"; document.body.append(el);
  // knoepfe = [{ text: "Seil", name: "halten", rechts: 28, unten: 36 }]
  knoepfe.forEach((k) => { const b = document.createElement("button"); b.className = "knopf"; b.textContent = k.text; b.style.right = "calc(" + k.rechts + "px + env(safe-area-inset-right))"; b.style.bottom = "calc(" + k.unten + "px + env(safe-area-inset-bottom))"; const an = (v) => (ev) => { ev.preventDefault(); if (v && !e[k.name]) e.tippen = k.name === "halten" || e.tippen; e[k.name] = v; b.classList.toggle("an", v); }; b.addEventListener("pointerdown", an(true)); ["pointerup", "pointercancel", "pointerleave"].forEach((t) => b.addEventListener(t, an(false))); document.body.append(b); });
  flaeche.style.touchAction = "none";
  flaeche.addEventListener("pointerdown", (ev) => { finger[ev.pointerId] = [ev.clientX, ev.clientY]; if (ev.pointerType !== "mouse" && !stick && ev.clientX < innerWidth * 0.45) { stick = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; el.style.cssText = "display:block;left:" + ev.clientX + "px;top:" + ev.clientY + "px"; } try { flaeche.setPointerCapture(ev.pointerId); } catch { /* alt */ } });
  flaeche.addEventListener("pointermove", (ev) => { const f = finger[ev.pointerId]; if (!f) return; if (stick && stick.id === ev.pointerId) { let dx = ev.clientX - stick.x, dy = ev.clientY - stick.y; const l = Math.hypot(dx, dy), m = Math.min(1, 50 / (l || 1)); dx *= m; dy *= m; stick.dx = dx / 50; stick.dy = -dy / 50; el.firstChild.style.transform = "translate(" + dx + "px," + dy + "px)"; } else beimWischen(ev.clientX - f[0], ev.clientY - f[1]); finger[ev.pointerId] = [ev.clientX, ev.clientY]; });
  const los = (ev) => { delete finger[ev.pointerId]; if (stick && stick.id === ev.pointerId) { stick = null; el.style.display = "none"; el.firstChild.style.transform = ""; } }; flaeche.addEventListener("pointerup", los); flaeche.addEventListener("pointercancel", los);
  addEventListener("keydown", (ev) => { if (ev.code === "Space") { ev.preventDefault(); if (!ev.repeat) e.tippen = true; e.halten = true; } tasten[ev.code] = 1; }); addEventListener("keyup", (ev) => { if (ev.code === "Space") e.halten = false; tasten[ev.code] = 0; }); addEventListener("blur", () => { for (const k in tasten) tasten[k] = 0; });
  // einmal je Bild lesen; tippen gilt genau ein Bild lang
  return () => { const an = (...l) => (l.some((k) => tasten[k]) ? 1 : 0); e.x = stick ? stick.dx || 0 : an("KeyD", "ArrowRight") - an("KeyA", "ArrowLeft"); e.y = stick ? stick.dy || 0 : an("KeyW", "ArrowUp") - an("KeyS", "ArrowDown"); const r = { ...e }; e.tippen = false; return r; };
}` };
  M.klang = { when: /spiel|game|zocken|simulator|shooter/i, text: String.raw`// Klang ohne Dateien. Vor dem ersten Ton muss der Nutzer getippt haben: im Start-Knopf ton.an() aufrufen.
let ctx = null, raus = null, wind = null;
export const ton = {
  an() { if (ctx) return; ctx = new (window.AudioContext || window.webkitAudioContext)(); raus = ctx.createDynamicsCompressor(); raus.connect(ctx.destination); const n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = b; n.loop = true; const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 500; wind = ctx.createGain(); wind.gain.value = 0; n.connect(f).connect(wind).connect(raus); n.start(); },
  spiel(von, nach, dauer = 0.15, laut = 0.2, art = "sine") { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = art; o.frequency.setValueAtTime(von, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, nach), t + dauer); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer); o.connect(g).connect(raus); o.start(t); o.stop(t + dauer); },
  tempo(v) { if (wind) wind.gain.setTargetAtTime(Math.min(0.35, v / 120), ctx.currentTime, 0.1); }, // Fahrtwind, jedes Bild
};` };
  /** Passende Muster für einen Wunsch, als Text für die Anleitung. */
  function pick(wish, three) { const w = String(wish || ""); const l = Object.keys(M).filter((k) => (three || k === "eingabe" || k === "klang") && M[k].when.test(w)), weg = new Set(l.flatMap((k) => M[k].ersetzt || [])); return l.filter((k) => !weg.has(k)); }
  /** Große Bausteine (werkgross.js) kommen nur als Beschreibung: Sie liegen als fertige Datei da, sobald ein import sie nennt. */
  function text(all) { const gross = all.filter((n) => M[n].api); return [gross.length ? "FERTIGE BAUSTEINE (geprüft; die Datei liegt von selbst im Projekt, sobald du sie einbindest – nie abschreiben, Feinheiten später mit edit):\n- " + gross.map((n) => M[n].api).join("\n- ") + gross.map((n) => (M[n].geruest ? "\n\n" + M[n].geruest : "")).join("") : "", klein(all.filter((n) => !M[n].api))].filter(Boolean).join("\n\n"); }
  function klein(names) { return names.length ? "GEPRÜFTE MUSTER (eigene Module: " + names.map((n) => n + ".js").join(", ") + "). Jedes läuft so, wie es hier steht. Übernimm die Technik, schreib aber DEIN Spiel damit: eigene Farben, eigene Figur, eigene Welt, eigene Regeln, und erweitere sie. Du darfst eine Datei auch unverändert übernehmen mit <tool>{\"name\":\"muster\",\"teile\":[\"himmel\",\"seil\"]}</tool>, dann musst du sie nicht abschreiben und änderst danach mit edit.\n\n" + names.map((n) => "=== " + n + ".js ===\n" + M[n].text).join("\n\n") : ""; }
  const API = { M, pick, text }; W.MythosMuster = API; if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
