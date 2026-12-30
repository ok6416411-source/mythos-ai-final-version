/* MythosWidgets – führt die kleinen Programme eigener Home-Bildschirm-Widgets aus (iPhone: JavaScriptCore in App und Widget).
   Das Modell schreibt nur start(), press(s, id, now) und draw(g, s, now). Dieses Gerüst rechnet daraus eine Liste einfacher
   Zeichenbefehle und Tippflächen; gezeichnet wird in Swift (Shared/WidgetProgram.swift). Kein Netz, kein Timer, kein DOM. */
(function (W) {
  "use strict";
  var NAMES = { white: "#ffffff", black: "#000000", red: "#e5484d", green: "#46a758", blue: "#3e8ed0", yellow: "#f5c451", orange: "#f0883e", purple: "#8e6bd8", pink: "#e27aa8", gray: "#8b8d92", grey: "#8b8d92", brown: "#8a6242", cyan: "#5bb8c4", gold: "#e0b04a", transparent: "#000000/0" };
  var num = function (v, d) { v = Number(v); return isFinite(v) ? v : d || 0; };
  var rnd = function (v) { return Math.round(num(v) * 100) / 100; };
  /** Farbe → ["#rrggbb", Deckkraft]. Versteht #rgb, #rrggbb, #rrggbbaa, rgb(), rgba() und gängige Namen. */
  function color(c, back) {
    c = String(c == null || c === "" ? back || "#ffffff" : c).trim().toLowerCase();
    if (c === "transparent") return ["#000000", 0];
    if (NAMES[c]) c = NAMES[c];
    var m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/.exec(c);
    if (m) return ["#" + [1, 2, 3].map(function (i) { return ("0" + Math.min(255, Math.round(+m[i])).toString(16)).slice(-2); }).join(""), m[4] == null ? 1 : Math.min(1, +m[4] / (m[5] ? 100 : 1))];
    var h = c.replace("#", ""); if (/^[0-9a-f]{3,4}$/.test(h)) h = h.replace(/./g, "$&$&");
    if (/^[0-9a-f]{8}$/.test(h)) return ["#" + h.slice(0, 6), Math.round(parseInt(h.slice(6), 16) / 2.55) / 100];
    return /^[0-9a-f]{6}$/.test(h) ? ["#" + h, 1] : color(back && back !== c ? back : "#ffffff");
  }
  var MAX = 1500;

  /** Zeichenfläche: Punkte wie auf dem iPhone, Ursprung oben links. */
  function pen(w, h, size, theme) {
    var out = [], taps = [], t = theme || {};
    var add = function (a) { if (out.length < MAX) out.push(a); };
    var g = {
      W: w, H: h, w: w, h: h, width: w, height: h, size: size,
      accent: t.accent || "#9bb560", ink: t.text || "#ffffff", muted: "rgba(255,255,255,.55)",
      rect: function (x, y, ww, hh, c, r) { if (num(ww) > 0 && num(hh) > 0) { var k = color(c, g.ink); add(["r", rnd(x), rnd(y), rnd(ww), rnd(hh), rnd(r), k[0], k[1]]); } return g; },
      gradient: function (x, y, ww, hh, a, b, r) { var k = color(a, g.accent), m = color(b, a); add(["g", rnd(x), rnd(y), rnd(ww), rnd(hh), rnd(r), k[0], k[1], m[0], m[1]]); return g; },
      circle: function (x, y, r, c) { if (num(r) > 0) { var k = color(c, g.ink); add(["c", rnd(x), rnd(y), rnd(r), k[0], k[1]]); } return g; },
      line: function (x1, y1, x2, y2, c, ww) { var k = color(c, g.ink); add(["l", [rnd(x1), rnd(y1), rnd(x2), rnd(y2)], rnd(ww || 2), k[0], k[1]]); return g; },
      path: function (p, c, ww) { p = flat(p); if (p.length > 3) { var k = color(c, g.ink); add(["l", p, rnd(ww || 2), k[0], k[1]]); } return g; },
      poly: function (p, c) { p = flat(p); if (p.length > 5) { var k = color(c, g.ink); add(["p", p, k[0], k[1]]); } return g; },
      arc: function (x, y, r, from, to, c, ww) { var k = color(c, g.accent); add(["a", rnd(x), rnd(y), rnd(r), rnd(from), rnd(to), rnd(ww || 6), k[0], k[1]]); return g; },
      text: function (s, x, y, o) {
        var a = arguments; if (typeof o !== "object" || !o) o = { size: a[3], color: a[4], align: a[5], bold: a[6] };
        if (s == null || s === "") return g; var k = color(o.color, g.ink);
        add(["t", String(s).slice(0, 200), rnd(x), rnd(y), rnd(Math.max(7, num(o.size, 14) || 14)), k[0], k[1], /^(center|middle|mitte)$/.test(o.align) ? "center" : /^(right|end|rechts)$/.test(o.align) ? "right" : "left", o.bold === false || o.bold == null ? 0 : 1, rnd(o.max || o.width || 0)]); return g;
      },
      icon: function (n, x, y, sz, c) { var k = color(c, g.ink); add(["i", String(n), rnd(x), rnd(y), rnd(sz || 18), k[0], k[1]]); return g; },
      tap: function (id, x, y, ww, hh) { if (taps.length < 60) taps.push([String(id), rnd(x), rnd(y), rnd(ww), rnd(hh)]); return g; },
      button: function (id, label, x, y, ww, hh, o) {
        o = typeof o === "string" ? { color: o } : o || {}; ww = num(ww, 60) || 60; hh = num(hh, 30) || 30;
        g.rect(x, y, ww, hh, o.color || "rgba(255,255,255,.13)", o.radius == null ? Math.min(12, hh / 2) : o.radius);
        var ic = o.icon, sz = o.size || Math.min(15, hh * .48);
        var has = label != null && label !== "", lw = has ? Math.min(ww - 10 - (ic ? sz * 1.5 : 0), String(label).length * sz * .58) : 0, cx = num(x) + ww / 2; // Symbol und Text zusammen mittig
        if (ic) g.icon(ic, has ? cx - lw / 2 - sz * .2 : cx, num(y) + hh / 2, sz, o.ink || g.ink);
        if (has) g.text(label, cx + (ic ? sz * .75 : 0), num(y) + hh / 2, { size: sz, align: "center", bold: true, color: o.ink || g.ink, max: lw + 6 });
        return g.tap(id, x, y, ww, hh);
      },
      /** Raster für Brettspiele: teilt Feld und Steuerung passend zur Größe auf und zeichnet das Feld. */
      board: function (cols, rows, o) {
        o = o || {}; cols = Math.max(1, num(cols, 10)); rows = Math.max(1, num(rows, cols));
        var pad = o.controls !== false, sm = size === "small", side = size === "medium", info = o.info === false ? 0 : 20;
        var aw = side ? (pad ? w - 118 : w) : w, ah = side ? h : sm || !pad ? h - info : h - info - 92;
        var s = Math.min(aw / cols, ah / rows), bw = s * cols, bh = s * rows, bx = side ? 0 : (w - bw) / 2, by = side ? (h - bh) / 2 : info + (sm ? (h - info - bh) / 2 : 0);
        if (o.color !== "none") g.rect(bx, by, bw, bh, o.color || "rgba(255,255,255,.07)", Math.min(12, s * .7));
        if (o.grid) for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) if ((r + c) % 2) g.rect(bx + c * s, by + r * s, s, s, typeof o.grid === "string" ? o.grid : "rgba(255,255,255,.035)", 0);
        var b = { x: bx, y: by, w: bw, h: bh, s: s, cols: cols, rows: rows,
          px: function (c) { return bx + (c + .5) * s; }, py: function (r) { return by + (r + .5) * s; },
          cell: function (c, r, col, gap, rad) { gap = gap == null ? s * .08 : gap; g.rect(bx + c * s + gap, by + r * s + gap, s - 2 * gap, s - 2 * gap, col, rad == null ? s * .28 : rad); return b; },
          dot: function (c, r, col, k) { g.circle(b.px(c), b.py(r), s * (k || .36), col); return b; },
          text: function (v, c, r, col, k) { g.text(v, b.px(c), b.py(r), { size: s * (k || .55), color: col, align: "center", bold: true }); return b; },
          tap: function (id, c, r) { g.tap(id, bx + c * s, by + r * s, s, s); return b; },
          /** Punkte und Hinweis neben bzw. über dem Feld. */
          info: function (left, right) {
            if (side) { var x = bw + 14; g.text(left, x, 11, { size: 15, bold: true, max: w - x }); if (right != null) g.text(right, x, 29, { size: 11, color: g.muted, max: w - x }); }
            else { g.text(left, 0, 8, { size: sm ? 13 : 15, bold: true, max: w * .6 }); if (right != null) g.text(right, w, 8, { size: sm ? 10 : 12, color: g.muted, align: "right", max: w * .5 }); }
            return b;
          },
          /** Steuerkreuz: klein liegen die Richtungen unsichtbar auf dem Feld, sonst als Knöpfe daneben oder darunter. */
          pad: function (ids) {
            ids = ids || ["up", "left", "right", "down"]; var has = function (k) { return ids.indexOf(k) >= 0; };
            if (sm) {
              var lr = !has("up") && !has("down"), zy = lr ? 0 : bh * .3;
              if (has("up")) g.tap("up", bx, by, bw, bh * .3); if (has("down")) g.tap("down", bx, by + bh * .7, bw, bh * .3);
              if (has("left")) g.tap("left", bx, by + zy, bw / 2, bh - 2 * zy); if (has("right")) g.tap("right", bx + bw / 2, by + zy, bw / 2, bh - 2 * zy);
              return b;
            }
            var k = side ? 34 : 40, cx = side ? w - 52 : w / 2, cy = side ? h - k * 1.28 - 4 : h - 44, n = "rgba(255,255,255,.13)";
            var one = function (id, ic, x, y) { if (has(id)) g.button(id, "", x - k / 2, y - k / 2, k, k, { icon: ic, color: n, radius: 11, size: k * .38 }); };
            if (side && !has("up") && !has("down")) cy = h / 2 + 14;
            one("up", "chevron.up", cx, side ? cy - k * .56 : cy - k * .54); one("down", "chevron.down", cx, side ? cy + k * .56 : cy + k * .54);
            one("left", "chevron.left", cx - k * 1.1, has("up") || has("down") ? cy + (side ? k * .56 : k * .54) - (has("down") ? 0 : k * .5) : cy); one("right", "chevron.right", cx + k * 1.1, has("up") || has("down") ? cy + (side ? k * .56 : k * .54) - (has("down") ? 0 : k * .5) : cy);
            return b;
          },
          /** Schleier mit Text über dem Feld, tippen löst „again“ aus. */
          over: function (title, sub, id) {
            g.rect(bx, by, bw, bh, "rgba(0,0,0,.62)", Math.min(12, s * .7)); var m = by + bh / 2;
            g.text(title, bx + bw / 2, sub ? m - 9 : m, { size: Math.min(19, bw * .13), bold: true, align: "center", color: "#ffffff", max: bw - 8 });
            if (sub) g.text(sub, bx + bw / 2, m + 11, { size: Math.min(12, bw * .085), align: "center", color: "rgba(255,255,255,.75)", max: bw - 8 });
            taps.length = 0; g.tap(id || "again", 0, 0, w, h); return b;
          } };
        return b;
      },
      _out: out, _taps: taps
    };
    g.fillRect = g.rect; g.roundRect = function (x, y, ww, hh, r, c) { return typeof r === "string" ? g.rect(x, y, ww, hh, r, c) : g.rect(x, y, ww, hh, c, r); };
    return g;
  }
  function flat(p) { var o = []; (p || []).forEach(function (v) { if (Array.isArray(v)) o.push(rnd(v[0]), rnd(v[1])); else if (v && typeof v === "object") o.push(rnd(v.x), rnd(v.y)); else o.push(rnd(v)); }); return o; }

  /** Wächter in jede Schleife: Eine Endlosschleife würde das Widget sonst einfrieren (gleich wie guardLoops in agentkit.js). */
  function guardLoops(code) {
    const s = String(code), G = "__loop();"; let out = "", i = 0;
    const skip = (k) => { // Ende von Text, Kommentar oder Vorlagentext ab k, sonst k
      const c = s[k]; if (c === "/" && s[k + 1] === "/") { const e = s.indexOf("\n", k); return e < 0 ? s.length : e; }
      if (c === "/" && s[k + 1] === "*") { const e = s.indexOf("*/", k + 2); return e < 0 ? s.length : e + 2; }
      if (c === '"' || c === "'" || c === "`") { let e = k + 1; while (e < s.length && s[e] !== c) e += s[e] === "\\" ? 2 : 1; return Math.min(s.length, e + 1); }
      return k;
    };
    while (i < s.length) {
      const e = skip(i); if (e > i) { out += s.slice(i, e); i = e; continue; }
      const m = /[\w$.]/.test(s[i - 1] || "") ? null : /^(?:(?:while|for)\s*\(|do\s*\{)/.exec(s.slice(i, i + 24)); if (!m) { out += s[i++]; continue; }
      let k = i + m[0].length; if (m[0][0] === "d") { out += s.slice(i, k) + G; i = k; continue; }
      for (let d = 1; k < s.length && d; ) { const q = skip(k); if (q > k) { k = q; continue; } if (s[k] === "(") d++; else if (s[k] === ")") d--; k++; }
      const b = /^\s*\{/.exec(s.slice(k, k + 200)); if (b) { k += b[0].length; out += s.slice(i, k) + G; } else out += s.slice(i, k); i = k;
    }
    if (out === s) return s; try { new Function(out); return out; } catch (e) { return e && e.name === "EvalError" ? out : s; } // EvalError: Prüfen ist hier gesperrt (Sicherheitsregeln), der Text ist trotzdem in Ordnung
  }

  /** Programm laden. Netz, Speicher und Zeitgeber gibt es hier nicht; wer sie sucht, bekommt undefined statt eines Absturzes. */
  function load(code) {
    code = String(code || "").replace(/^\s*```[\w-]*\s*$/gm, "").replace(/^\s*export\s+(?:default\s+)?/gm, "");
    code = guardLoops(code); var left = 300000, loop = function () { if (--left < 0) throw new Error("Endlosschleife im Programm."); };
    var f = new Function("__loop", "fetch", "setTimeout", "setInterval", "document", "window", "localStorage", '"use strict";\n' + code +
      '\n;return { start: typeof start === "function" ? start : typeof init === "function" ? init : null, press: typeof press === "function" ? press : typeof tap === "function" ? tap : null, draw: typeof draw === "function" ? draw : null };');
    var p = f(loop);
    if (!p.draw) throw new Error("Die Funktion draw(g, s, now) fehlt.");
    if (!p.start) p.start = function () { return {}; };
    return p;
  }
  var copy = function (o) { return JSON.parse(JSON.stringify(o == null ? {} : o)); };
  function frame(code, state, size, w, h, now, theme) {
    try {
      var p = load(code), s = state ? JSON.parse(state) : copy(p.start(now)), g = pen(w, h, size, theme);
      p.draw(g, copy(s), now);
      return JSON.stringify({ cmds: g._out, taps: g._taps, state: JSON.stringify(s) });
    } catch (e) { return JSON.stringify({ error: String((e && e.message) || e), cmds: [], taps: [] }); }
  }
  function press(code, state, id, now) {
    try {
      var p = load(code), s = state ? JSON.parse(state) : copy(p.start(now));
      if (!p.press) return JSON.stringify({ state: JSON.stringify(s) });
      var n = p.press(s, id, now);
      return JSON.stringify({ state: JSON.stringify(n && typeof n === "object" ? n : s) });
    } catch (e) { return JSON.stringify({ error: String((e && e.message) || e), state: state || "" }); }
  }

  var SIZES = { small: [138, 138], medium: [306, 126], large: [306, 322] };
  /** Probe vor dem Zeigen: läuft es in jeder Größe, passt alles hinein, tut jeder Knopf etwas? Leere Liste = gut. */
  function check(code, now) {
    now = now || 1767182400000; var bad = [], say = function (x) { if (bad.indexOf(x) < 0 && bad.length < 6) bad.push(x); }, first = null;
    Object.keys(SIZES).forEach(function (size) {
      var d = SIZES[size], f = JSON.parse(frame(code, first, size, d[0], d[1], now));
      if (f.error) return say("Fehler beim Zeichnen: " + f.error);
      first = first || f.state;
      if (f.cmds.length < 3) say("Größe " + size + ": Es ist fast nichts zu sehen.");
      if (f.cmds.length >= MAX) say("Zu viele Zeichenbefehle (mehr als " + MAX + ").");
      var out = 0, tiny = 0;
      f.cmds.forEach(function (c) {
        var b = c[0] === "r" || c[0] === "g" ? [c[1], c[2], c[1] + c[3], c[2] + c[4]] : c[0] === "c" ? [c[1] - c[3], c[2] - c[3], c[1] + c[3], c[2] + c[3]] : c[0] === "t" ? [c[2], c[3] - c[4] / 2, c[2], c[3] + c[4] / 2] : null;
        if (b && (b[0] < -6 || b[1] < -6 || b[2] > d[0] + 6 || b[3] > d[1] + 6)) out++; if (c[0] === "t" && c[4] < 9) tiny++;
      });
      if (out) say("Größe " + size + " (" + d[0] + "×" + d[1] + "): " + out + " Dinge liegen außerhalb. Rechne alles aus g.W und g.H.");
      if (tiny > 3) say("Größe " + size + ": Schrift kleiner als 9 ist nicht lesbar.");
      f.taps.forEach(function (t) { if (t[3] < 20 || t[4] < 20) say("Größe " + size + ": Tippfläche „" + t[0] + "“ ist kleiner als 20 Punkte."); });
    });
    if (!first || bad.length) return bad;
    // Zufällig spielen: kein Absturz, und Knöpfe verändern das Bild.
    var s = first, seen = {}, tried = {}, look = null, turn = 0;
    for (var i = 0; i < 160; i++) {
      var fr = JSON.parse(frame(code, s, "large", 306, 322, now + i * 1000)); if (fr.error) { say("Fehler nach " + i + " Tippern: " + fr.error); break; }
      var pic = JSON.stringify(fr.cmds); if (look && look.pic !== pic) seen[look.id] = 1;
      if (!fr.taps.length) break;
      var id = fr.taps[(turn = (turn * 7 + 3 + i) % 9973) % fr.taps.length][0]; tried[id] = (tried[id] || 0) + 1; look = { pic: pic, id: id };
      var r = JSON.parse(press(code, s, id, now + i * 1000)); if (r.error) { say("Fehler beim Tippen auf „" + id + "“: " + r.error); break; } s = r.state;
      if (s.length > 20000) { say("Der gespeicherte Zustand wird zu groß."); break; }
    }
    if (Object.keys(tried).length && !Object.keys(seen).length) say("Tippen verändert das Bild nicht. press(s, id, now) muss s ändern.");
    return bad;
  }

  var SNAKE = `var N = 11;
function food(s) { var f; do { f = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } while (s.body.some(function (b) { return b[0] === f[0] && b[1] === f[1]; })); return f; }
function start() { var s = { body: [[5, 6], [4, 6], [3, 6]], dir: "right", points: 0, best: 0, dead: false }; s.food = food(s); return s; }
function press(s, id) {
  if (id === "again") { var b = s.best; s = start(); s.best = b; return s; }
  if (s.dead) return s;
  var back = { left: "right", right: "left", up: "down", down: "up" };
  if (id !== back[s.dir]) s.dir = id;
  var d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[s.dir];
  var head = [s.body[0][0] + d[0], s.body[0][1] + d[1]];
  var eats = head[0] === s.food[0] && head[1] === s.food[1];
  if (!eats) s.body.pop();
  if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || s.body.some(function (b) { return b[0] === head[0] && b[1] === head[1]; })) { s.dead = true; return s; }
  s.body.unshift(head);
  if (eats) { s.points++; s.best = Math.max(s.best, s.points); s.food = food(s); }
  return s;
}
function draw(g, s) {
  var b = g.board(N, N, { grid: true }), last = s.body.length - 1;
  b.info("Punkte " + s.points, "Rekord " + s.best);
  for (var i = last; i > 0; i--) { // Körper als durchgehender, dünner werdender Schlauch
    var p = s.body[i], q = s.body[i - 1];
    g.line(b.px(p[0]), b.py(p[1]), b.px(q[0]), b.py(q[1]), i % 2 ? "#7fb069" : "#8fc079", b.s * (0.8 - 0.35 * i / last));
  }
  var h = s.body[0], x = b.px(h[0]), y = b.py(h[1]), e = b.s * 0.17, d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[s.dir];
  g.circle(x, y, b.s * 0.47, "#a3d08c");
  [-1, 1].forEach(function (k) { var ex = x + d[0] * e + d[1] * e * k * 1.2, ey = y + d[1] * e + d[0] * e * k * 1.2; g.circle(ex, ey, b.s * 0.13, "#ffffff"); g.circle(ex + d[0], ey + d[1], b.s * 0.07, "#1c2418"); });
  var fx = b.px(s.food[0]), fy = b.py(s.food[1]); // Apfel mit Glanz, Stiel und Blatt
  g.circle(fx, fy + 0.5, b.s * 0.36, "#e0564f"); g.circle(fx - b.s * 0.12, fy - b.s * 0.1, b.s * 0.09, "rgba(255,255,255,.6)");
  g.line(fx, fy - b.s * 0.3, fx + 1, fy - b.s * 0.5, "#7a5230", 1.5); g.circle(fx + b.s * 0.17, fy - b.s * 0.43, b.s * 0.1, "#7fb069");
  if (s.dead) b.over("Autsch!", "Tippen für eine neue Runde"); else b.pad();
}`;
  /** Anleitung für das Modell; nur bei Widget-Wünschen geschickt. */
  var GUIDE = `ZWEI WEGE:
A) Bausteine (JSON unten) – für Zähler, Wetter, Listen, Countdown, Zitate, einfache Tracker.
B) EIGENES PROGRAMM – für ALLES andere: Spiele, eigene Grafiken, Figuren, Haustiere, Diagramme, Rechner, alles mit Logik. Nie Werte wie „X = 3“ als Text zeigen, wenn man etwas zeichnen kann. Schreib kein HTML-Spiel: Gewünscht ist ein Home-Bildschirm-Widget.
Weg B sieht so aus (Kopf als JSON, dann eine Zeile mit ---, dann JavaScript, alles in EINEM Block):
\`\`\`mythos-widget
{"name":"Snake","symbol":"gamecontroller.fill","theme":{"background":["#1b2417","#10160e"],"text":"#f3f5ee","accent":"#8fc079"}}
---
${SNAKE}
\`\`\`
Regeln für Weg B: Ein Widget steht still und zeichnet sich nach jedem Tippen neu. Also zugweise denken: Ein Tipp = ein Schritt.
- start() gibt den Anfangszustand zurück (nur Zahlen, Texte, Listen, Objekte). press(s, id, now) ändert s und gibt es zurück. draw(g, s, now) zeichnet nur und ändert nichts, dort kein Math.random. now = Zeit in Millisekunden (Uhrzeit, Alter eines Haustiers, „seit …“).
- Fläche: g.W × g.H Punkte, Ursprung oben links; g.size ist "small" (138×138), "medium" (306×126) oder "large" (306×322). ALLES aus g.W/g.H rechnen, damit es in jeder Größe passt.
- Zeichnen: g.rect(x,y,w,h,farbe,radius) · g.gradient(x,y,w,h,farbe1,farbe2,radius) · g.circle(x,y,r,farbe) · g.line(x1,y1,x2,y2,farbe,breite) · g.path([x,y,x,y…],farbe,breite) · g.poly([x,y,…],farbe) · g.arc(x,y,r,vonGrad,bisGrad,farbe,breite) (0° = oben) · g.text(text,x,y,{size,color,align:"left|center|right",bold,max}) (y = Mitte der Zeile) · g.icon("SF-Symbol",x,y,größe,farbe) (Mitte)
- Tippen: g.button(id,text,x,y,w,h,{icon,color}) oder unsichtbar g.tap(id,x,y,w,h), mindestens 28×28.
- Brettspiele: b = g.board(spalten,zeilen,{grid:true}) teilt den Platz ein; b.cell(sp,ze,farbe), b.dot(sp,ze,farbe), b.text(text,sp,ze), b.tap(id,sp,ze), b.px(sp)/b.py(ze) = Mitte, b.s = Kästchen; b.info(links,rechts); b.pad(["up","left","right","down"]) = Steuerkreuz mit genau diesen ids; b.over(titel,untertitel) = Ende, meldet "again". Ohne Steuerkreuz {controls:false}.
- Aussehen: Dinge wirklich ZEICHNEN (Körper, Augen, Blätter, Licht), 3–5 abgestimmte matte Farben, ruhiger Hintergrund, keine Emojis. Ziel, Punkte, Rekord und Neustart gehören dazu.
Übernimm nicht Snake, wenn etwas anderes gewünscht ist: eigene Regeln, eigene Zeichnung.
`;
  W.MythosWidgets = { color: color, frame: frame, press: press, check: check, SIZES: SIZES, GUIDE: GUIDE, SNAKE: SNAKE };
  if (typeof module !== "undefined" && module.exports) module.exports = W.MythosWidgets;
})(typeof globalThis !== "undefined" ? globalThis : this);
