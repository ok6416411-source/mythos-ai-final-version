import * as THREE from "three";
// Schwingen, Rennen, Wandlauf, Zugseil. Das sichtbare Seil sitzt an einer echten Hauskante; gerechnet wird mit einem Punkt
// über der Flugbahn, damit der Schwung gerade durch die Straße trägt statt in die nächste Wand.
const V = THREE.Vector3, klemm = (x, a, b) => Math.max(a, Math.min(b, x));
export class Bewegung {
  constructor(st, start) { this.st = st; this.p = start.clone(); this.v = new V(); this.zustand = "hocken"; this.boden = true; this.seil = null; this.hand = "R"; this.sperre = 0; this.richtung = 0; this.schub = 0; this.lage = 0; this.wand = new V(0, 0, 1); this.wandZeit = 0; this.luft = 0; this.punkt = null; this.ziel = null; this.sturz = false; this.ereignis = () => {}; this.seile = { R: null, L: null }; this.seilrichtung = new V(0, 1, 0); this.stand = 0; this.grund = 0; }
  anker(vor) { // beste Hauskante schräg vorn oben, abwechselnd links und rechts
    const p = this.p, s = new V(-vor.z, 0, vor.x), seite = this.hand === "R" ? -1 : 1; let best = null, note = 1e9; const ideal = p.clone().addScaledVector(vor, 26).addScaledVector(s, seite * 11); ideal.y = p.y + 34;
    for (const h of this.st.bei(p.x, p.z, 78)) { if (h.h < p.y + 9 || h.h < 16) continue; const a = new V(klemm(ideal.x, h.x - h.b, h.x + h.b), Math.min(h.h, ideal.y), klemm(ideal.z, h.z - h.t, h.z + h.t)), w = a.clone().sub(p), d = w.length(); if (d < 10 || d > 92 || w.dot(vor) < 2) continue; const n = a.distanceTo(ideal) + (w.dot(s) * seite < 0 ? 9 : 0); if (n < note) { note = n; best = a; } }
    return best;
  }
  haenge(a, vor) { const g = this.st.hoehe(this.p.x, this.p.z, this.p.y + 1), hoch = Math.max(14, Math.min(a.y - this.p.y, 40)), q = this.p.clone().addScaledVector(vor, klemm(hoch * 0.72, 12, 30)); q.y = this.p.y + hoch; this.hand = this.hand === "R" ? "L" : "R"; const l = this.p.distanceTo(q); this.seil = { a, q, l, min: Math.max(9, q.y - g - 4.5), t: 0 }; this.ereignis("seil", a); }
  /** e: x, y, halten, tippen, zug; blick = Kamerawinkel */
  schritt(dt, e, blick) {
    const s = Math.sin(blick), c = Math.cos(blick), wx = e.x * c - e.y * s, wz = -e.x * s - e.y * c, will = Math.min(1, Math.hypot(wx, wz)), W = new V(wx, 0, wz), v = this.v, p = this.p, flach = Math.hypot(v.x, v.z); this.sperre -= dt; this.schub -= dt; this.wandZeit -= dt; this.stand += dt; this.seile.R = this.seile.L = null; this.sturz = false; let lage = 0;
    if (e.zug && this.punkt && !this.ziel) { this.ziel = { p: this.punkt.clone(), t: 0 }; this.seil = null; this.boden = false; this.ereignis("zug", this.punkt); }
    if (this.ziel) { // Zug zu einer Dachkante: anfliegen, aufsetzen, hocken
      const z = this.ziel, d = z.p.clone().sub(p), l = d.length(); z.t += dt; this.seile.R = this.seile.L = z.p; this.zustand = "zug"; if (l < 1.6 || z.t > 3.4) { p.copy(z.p); v.set(0, 0, 0); this.ziel = null; this.boden = true; this.stand = 0; this.zustand = "hocken"; this.hocke = true; this.ereignis("kante"); } else { const sp = Math.min(62, 18 + z.t * 90); v.lerp(d.multiplyScalar(sp / l).add(new V(0, Math.min(7, l * 0.12), 0)), 1 - Math.exp(-dt * 12)); p.addScaledVector(v, dt); this.richtung = Math.atan2(-v.x, -v.z); if (e.tippen && l < 22) { this.ziel = null; v.multiplyScalar(0.95).setY(17); this.luft = 0; this.ereignis("abstoss"); } } return; }
    if (this.boden) {
      if (will > 0.1) this.hocke = false; const soll = will * (will > 0.75 ? 14 : 8), k = 1 - Math.exp(-dt * (will > 0.1 ? 7 : 11)); const L = Math.hypot(wx, wz) || 1; v.x += ((wx / L) * soll - v.x) * k; v.z += ((wz / L) * soll - v.z) * k; this.zustand = this.hocke ? "hocken" : "stehen"; this.luft = 0;
      const los = e.halten && this.stand > 0.18; // Seil am Boden: Absprung nach vorn, dann hängt das Seil
      if (los) { const rx = will > 0.1 ? wx / L : -s, rz = will > 0.1 ? wz / L : -c; v.set(rx * Math.max(flach, 17), 18, rz * Math.max(flach, 17)); this.boden = this.hocke = false; this.sperre = 0.3; this.luft = 0; this.zustand = "springen"; this.ereignis("sprung"); }
      else if (e.tippen) { const kr = this.stand < 0.4 ? 1.25 : 1; v.y = 15.5 * kr; if (will > 0.1) { v.x += (wx / L) * 6 * kr; v.z += (wz / L) * 6 * kr; } this.boden = this.hocke = false; this.sperre = 0.22; this.zustand = "springen"; this.ereignis("sprung"); }
    } else {
      this.luft += dt; const sinkt = v.y < -7 && !this.seil; this.sturz = sinkt && e.y > 0.55 && !e.halten && p.y - this.grund > 16;
      v.y -= (this.seil ? 25 : this.sturz ? 36 : v.y > 0 ? 24 : 29) * dt; v.y = Math.max(this.sturz ? -74 : -46, v.y);
      // Lenken dreht die Flugrichtung, statt zu bremsen
      if (flach > 3 && will > 0.12) { const wq = Math.atan2(-wx, -wz), a0 = Math.atan2(-v.x, -v.z), a = Math.atan2(Math.sin(wq - a0), Math.cos(wq - a0)), dr = klemm(a, -1, 1) * (this.seil ? 1.55 : 1.9) * will * dt, co = Math.cos(dr), si = Math.sin(dr), vx = v.x * co + v.z * si, vz = -v.x * si + v.z * co; v.x = vx; v.z = vz; lage = klemm(a, -1, 1) * 0.55 * will; if (this.seil) { const q = this.seil.q, qx = q.x - p.x, qz = q.z - p.z; q.x = p.x + qx * co + qz * si; q.z = p.z - qx * si + qz * co; } if (Math.abs(a) > 2.2 && !this.seil) { v.x *= 1 - 1.6 * dt; v.z *= 1 - 1.6 * dt; } }
      if (!this.seil && flach < 26 && will > 0.1) v.addScaledVector(W, 17 * dt);
      if (e.tippen && !this.seil && this.luft > 0.12 && this.schub <= 0) { // kurzer Zug nach vorn
        const r = will > 0.2 ? W.clone().normalize() : new V(-s, 0, -c), t = Math.min(58, Math.max(34, flach + 13)); v.x = r.x * t; v.z = r.z * t; v.y = Math.max(v.y * 0.25, 5.5); this.schub = 0.95; this.schubZiel = p.clone().addScaledVector(r, 46).add(new V(0, 9, 0)); this.ereignis("schub", this.schubZiel); }
      if (this.schub > 0.68 && this.schubZiel) this.seile.R = this.seile.L = this.schubZiel;
      if (e.halten && !this.seil && this.sperre <= 0 && this.wandZeit <= 0 && v.y < 6.5) { const vor = flach > 7 ? new V(v.x / flach, 0, v.z / flach) : will > 0.1 ? W.clone().normalize() : new V(-s, 0, -c), a = this.anker(vor); if (a) this.haenge(a, vor); else this.sperre = 0.15; }
      if (this.seil) { const S = this.seil; S.t += dt; S.l = Math.max(S.min, S.l - (S.l > S.min ? 9 : 0) * dt); const g = this.st.hoehe(p.x, p.z, p.y + 1); S.min = Math.min(S.min, Math.max(8, S.q.y - g - 4.5)); const r = S.q.clone().sub(p), d = r.length(); r.divideScalar(d || 1); const f = Math.hypot(v.x, v.z) || 1, t = v.length();
        if (d > S.l) { const aus = -v.dot(r); if (aus > 0) { v.addScaledVector(r, aus); v.multiplyScalar(t / (v.length() || 1)); } p.addScaledVector(r, Math.min(d - S.l, 30 * dt)); }
        if (t < 47) { const an = (v.y < 0 ? 17 : 8) + Math.max(0, 30 - t) * 1.1; v.x += (v.x / f) * an * dt; v.z += (v.z / f) * an * dt; }
        this.zustand = "schwingen"; this.seile[this.hand] = S.a; this.seilrichtung.copy(S.a).sub(p).normalize().lerp(r, 0.55).normalize(); const vorbei = r.x * v.x + r.z * v.z < 0;
        if (!e.halten || S.q.y - p.y < 4 || (vorbei && r.y < 0.62 && v.y > 0) || S.t > 3.2 || (S.t > 0.9 && t < 13)) { const gut = !e.halten && vorbei && v.y > 6 && v.y < 26; this.seil = null; this.sperre = 0.26; if (v.y > 0) { v.y += gut ? 8.5 : 5.5; v.x *= gut ? 1.09 : 1.03; v.z *= gut ? 1.09 : 1.03; } this.luft = 0.13; this.ereignis(gut ? "perfekt" : "los"); }
      } else this.zustand = v.y > 1 ? "springen" : "fallen";
    }
    // Bewegung in kleinen Schritten gegen die Häuser
    const n = Math.max(1, Math.ceil((v.length() * dt) / 0.5)), h = dt / n, R = 0.42; let nah = 9;
    for (let i = 0; i < n; i++) { const vorherY = p.y; p.addScaledVector(v, h); let g = this.st.hoehe(p.x, p.z, -1);
      for (const k of this.st.bei(p.x, p.z)) { const ox = k.b + R - Math.abs(p.x - k.x), oz = k.t + R - Math.abs(p.z - k.z); if (ox < 0 || oz < 0) { if (p.y < k.h) nah = Math.min(nah, Math.max(-ox, -oz)); continue; } if (vorherY >= k.h - 0.75 - Math.max(0, -v.y * h)) { g = Math.max(g, k.h); continue; } if (p.y > k.h) { g = Math.max(g, k.h); continue; }
        const quer = ox < oz, nx = quer ? Math.sign(p.x - k.x) || 1 : 0, nz = quer ? 0 : Math.sign(p.z - k.z) || 1; p.x += nx * ox; p.z += nz * oz; const rein = -(v.x * nx + v.z * nz); if (rein > 0) { v.x += rein * nx; v.z += rein * nz; } this.wand.set(nx, 0, nz);
        if (!this.boden) { const drueckt = -(wx * nx + wz * nz) > 0.15 || e.halten; if (this.wandZeit < -0.1) { this.wandStart = 1.5; this.ereignis("wand"); } if (drueckt) { this.wandZeit = 0.16; this.wandStart -= h; const auf = this.wandStart > 0 ? 17 : 7; v.y += (Math.max(auf, 0) - v.y) * (1 - Math.exp(-h * 7)); this.seil = null; this.zustand = "wand"; if (k.h - p.y < 1.4) { v.y = 11; v.x -= nx * 7; v.z -= nz * 7; p.y = k.h + 0.05; this.wandZeit = -1; this.sperre = 0.1; this.ereignis("vault"); } else if (e.tippen) { v.set(nx * 17 + v.x * 0.5, 15, nz * 17 + v.z * 0.5); this.wandZeit = -1; this.sperre = 0.3; this.ereignis("abstoss"); e.tippen = false; } } } }
      this.grund = g; if (p.y <= g && v.y <= 0) { const hart = -v.y; p.y = g; v.y = 0; if (!this.boden) { this.stand = 0; this.ereignis("landung", hart); } this.boden = true; this.seil = null; } else if (p.y > g + 0.35) this.boden = false; else if (this.boden) p.y = g; }
    if (this.wandZeit > 0 && !this.boden) this.zustand = "wand"; this.nah = nah; if (p.y < -3) { p.copy(this.letzter || new V(0, 60, 0)); v.set(0, 0, 0); this.ereignis("wasser"); } else if (this.boden && this.grund > 0.5) this.letzter = p.clone();
    const f2 = Math.hypot(v.x, v.z); if (f2 > 1.2 && this.zustand !== "wand") { const a = Math.atan2(-v.x, -v.z) - this.richtung; this.richtung += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 12)); } this.lage += (lage - this.lage) * (1 - Math.exp(-dt * 4));
  }
}
