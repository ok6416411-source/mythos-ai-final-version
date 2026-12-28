// Gemeinsamer Werkzeugkasten für alle Mythos-Clients (Website, Mythos Code, Kommandozeile, iPhone-App über JavaScriptCore).
// Damit sich überall dasselbe gleich verhält: Bilder über AI Create, Werkzeug-Aufrufe retten, Ziel-Modus,
// Connector-Befehle, eigene Skills und die Logos der Modelle. Keine Abhängigkeiten, nichts greift auf die Seite zu.
(function () {
  const W = typeof globalThis !== "undefined" ? globalThis : this;
  if (W.MythosKit) return;
  const str = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const L = "(?<!\\p{L})", R = "(?!\\p{L})";
  const rx = (s, f) => new RegExp(s, f || "iu");

  // ---------- Logos: jede Modellfamilie ist eine Abwandlung des Mythos-Logos (1 = hinteres Blatt, blasser) ----------
  const LOGOS = {
    v2: [["M12 0.57C11.66 1.82 11.04 2.67 10.64 3.24 10.19 3.86 9.96 4.37 10.1 4.83 10.36 5.11 11.66 5.62 11.72 7.15 11.77 8.57 11.89 9.7 12 11.01 12.11 9.7 12.23 8.57 12.28 7.15 12.34 5.62 13.64 5.11 13.9 4.83 14.04 4.37 13.81 3.86 13.36 3.24 12.96 2.67 12.34 1.82 12 0.57z",1],["M15.91 4.09C15.23 4.37 14.55 4.83 13.81 5.28 13.08 5.73 12.65 6.41 12.62 7.26 12.57 8.57 12.4 10.1 12.06 11.57 13.13 10.38 14.27 9.25 15.35 8.17 15.97 7.55 16.31 6.87 16.31 6.02 16.31 5.28 16.14 4.71 15.91 4.09z",0],["M19.91 8.09C19.63 8.77 19.17 9.45 18.72 10.19 18.27 10.92 17.59 11.35 16.74 11.38 15.43 11.43 13.9 11.6 12.43 11.94 13.62 10.87 14.75 9.73 15.83 8.65 16.45 8.03 17.13 7.69 17.98 7.69 18.72 7.69 19.29 7.86 19.91 8.09z",0],["M23.43 12C22.18 11.66 21.33 11.04 20.76 10.64 20.14 10.19 19.63 9.96 19.17 10.1 18.89 10.36 18.38 11.66 16.85 11.72 15.43 11.77 14.3 11.89 12.99 12 14.3 12.11 15.43 12.23 16.85 12.28 18.38 12.34 18.89 13.64 19.17 13.9 19.63 14.04 20.14 13.81 20.76 13.36 21.33 12.96 22.18 12.34 23.43 12z",1],["M19.91 15.91C19.63 15.23 19.17 14.55 18.72 13.81 18.27 13.08 17.59 12.65 16.74 12.62 15.43 12.57 13.9 12.4 12.43 12.06 13.62 13.13 14.75 14.27 15.83 15.35 16.45 15.97 17.13 16.31 17.98 16.31 18.72 16.31 19.29 16.14 19.91 15.91z",0],["M15.91 19.91C15.23 19.63 14.55 19.17 13.81 18.72 13.08 18.27 12.65 17.59 12.62 16.74 12.57 15.43 12.4 13.9 12.06 12.43 13.13 13.62 14.27 14.75 15.35 15.83 15.97 16.45 16.31 17.13 16.31 17.98 16.31 18.72 16.14 19.29 15.91 19.91z",0],["M12 23.43C12.34 22.18 12.96 21.33 13.36 20.76 13.81 20.14 14.04 19.63 13.9 19.17 13.64 18.89 12.34 18.38 12.28 16.85 12.23 15.43 12.11 14.3 12 12.99 11.89 14.3 11.77 15.43 11.72 16.85 11.66 18.38 10.36 18.89 10.1 19.17 9.96 19.63 10.19 20.14 10.64 20.76 11.04 21.33 11.66 22.18 12 23.43z",1],["M8.09 19.91C8.77 19.63 9.45 19.17 10.19 18.72 10.92 18.27 11.35 17.59 11.38 16.74 11.43 15.43 11.6 13.9 11.94 12.43 10.87 13.62 9.73 14.75 8.65 15.83 8.03 16.45 7.69 17.13 7.69 17.98 7.69 18.72 7.86 19.29 8.09 19.91z",0],["M4.09 15.91C4.37 15.23 4.83 14.55 5.28 13.81 5.73 13.08 6.41 12.65 7.26 12.62 8.57 12.57 10.1 12.4 11.57 12.06 10.38 13.13 9.25 14.27 8.17 15.35 7.55 15.97 6.87 16.31 6.02 16.31 5.28 16.31 4.71 16.14 4.09 15.91z",0],["M0.57 12C1.82 12.34 2.67 12.96 3.24 13.36 3.86 13.81 4.37 14.04 4.83 13.9 5.11 13.64 5.62 12.34 7.15 12.28 8.57 12.23 9.7 12.11 11.01 12 9.7 11.89 8.57 11.77 7.15 11.72 5.62 11.66 5.11 10.36 4.83 10.1 4.37 9.96 3.86 10.19 3.24 10.64 2.67 11.04 1.82 11.66 0.57 12z",1],["M4.09 8.09C4.37 8.77 4.83 9.45 5.28 10.19 5.73 10.92 6.41 11.35 7.26 11.38 8.57 11.43 10.1 11.6 11.57 11.94 10.38 10.87 9.25 9.73 8.17 8.65 7.55 8.03 6.87 7.69 6.02 7.69 5.28 7.69 4.71 7.86 4.09 8.09z",0],["M8.09 4.09C8.77 4.37 9.45 4.83 10.19 5.28 10.92 5.73 11.35 6.41 11.38 7.26 11.43 8.57 11.6 10.1 11.94 11.57 10.87 10.38 9.73 9.25 8.65 8.17 8.03 7.55 7.69 6.87 7.69 6.02 7.69 5.28 7.86 4.71 8.09 4.09z",0]],
    v1: [["M2.5 5.25C4.1 5.25 4.78 5.72 5.16 6.08 5.49 6.53 5.83 6.82 6.43 6.87 6.96 6.82 8.72 6.37 10.07 7.44 10.99 8.64 11.56 9.7 11.95 10.99 11.79 9.66 11.44 8.54 10.62 7.24 9.34 6.05 9.85 5.1 9.7 4.79 9.24 4.43 8.43 4.28 7.28 4.28 6.22 4.38 4.57 4.74 2.5 5.25z",1],["M9.86 3.25C9.93 3.81 10.13 4.46 10.16 5.14 10.08 5.81 10.36 6.5 11.02 7.23 11.77 8.46 12.18 10.03 12.05 11.57 12.96 10.23 13.6 8.73 13.82 7.14 13.75 6.17 13.33 5.29 12.46 4.49 11.6 3.87 10.81 3.53 9.86 3.25z",0],["M15.61 3.75C16.22 4.68 16.66 5.79 17 6.96 17.2 8.12 16.97 9.13 16.35 9.81 15.28 10.64 13.88 11.38 12.43 11.93 13.5 10.66 14.19 9.1 14.45 7.43 14.4 6.41 14.47 5.63 14.81 5.02 15.03 4.44 15.31 4.12 15.61 3.75z",0],["M18.75 2.5C18.75 4.1 18.28 4.78 17.92 5.16 17.47 5.49 17.18 5.83 17.13 6.43 17.18 6.96 17.63 8.72 16.56 10.07 15.36 10.99 14.3 11.56 13.01 11.95 14.34 11.79 15.46 11.44 16.76 10.62 17.95 9.34 18.9 9.85 19.21 9.7 19.57 9.24 19.72 8.43 19.72 7.28 19.62 6.22 19.26 4.57 18.75 2.5z",1],["M20.75 9.86C20.19 9.93 19.54 10.13 18.86 10.16 18.19 10.08 17.5 10.36 16.77 11.02 15.54 11.77 13.97 12.18 12.43 12.05 13.77 12.96 15.27 13.6 16.86 13.82 17.83 13.75 18.71 13.33 19.51 12.46 20.13 11.6 20.47 10.81 20.75 9.86z",0],["M20.25 15.61C19.32 16.22 18.21 16.66 17.04 17 15.88 17.2 14.87 16.97 14.19 16.35 13.36 15.28 12.62 13.88 12.07 12.43 13.34 13.5 14.9 14.19 16.57 14.45 17.59 14.4 18.37 14.47 18.98 14.81 19.56 15.03 19.88 15.31 20.25 15.61z",0],["M21.5 18.75C19.9 18.75 19.22 18.28 18.84 17.92 18.51 17.47 18.17 17.18 17.57 17.13 17.04 17.18 15.28 17.63 13.93 16.56 13.01 15.36 12.44 14.3 12.05 13.01 12.21 14.34 12.56 15.46 13.38 16.76 14.66 17.95 14.15 18.9 14.3 19.21 14.76 19.57 15.57 19.72 16.72 19.72 17.78 19.62 19.43 19.26 21.5 18.75z",1],["M14.14 20.75C14.07 20.19 13.87 19.54 13.84 18.86 13.92 18.19 13.64 17.5 12.98 16.77 12.23 15.54 11.82 13.97 11.95 12.43 11.04 13.77 10.4 15.27 10.18 16.86 10.25 17.83 10.67 18.71 11.54 19.51 12.4 20.13 13.19 20.47 14.14 20.75z",0],["M8.39 20.25C7.78 19.32 7.34 18.21 7 17.04 6.8 15.88 7.03 14.87 7.65 14.19 8.72 13.36 10.12 12.62 11.57 12.07 10.5 13.34 9.81 14.9 9.55 16.57 9.6 17.59 9.53 18.37 9.19 18.98 8.97 19.56 8.69 19.88 8.39 20.25z",0],["M5.25 21.5C5.25 19.9 5.72 19.22 6.08 18.84 6.53 18.51 6.82 18.17 6.87 17.57 6.82 17.04 6.37 15.28 7.44 13.93 8.64 13.01 9.7 12.44 10.99 12.05 9.66 12.21 8.54 12.56 7.24 13.38 6.05 14.66 5.1 14.15 4.79 14.3 4.43 14.76 4.28 15.57 4.28 16.72 4.38 17.78 4.74 19.43 5.25 21.5z",1],["M3.25 14.14C3.81 14.07 4.46 13.87 5.14 13.84 5.81 13.92 6.5 13.64 7.23 12.98 8.46 12.23 10.03 11.82 11.57 11.95 10.23 11.04 8.73 10.4 7.14 10.18 6.17 10.25 5.29 10.67 4.49 11.54 3.87 12.4 3.53 13.19 3.25 14.14z",0],["M3.75 8.39C4.68 7.78 5.79 7.34 6.96 7 8.12 6.8 9.13 7.03 9.81 7.65 10.64 8.72 11.38 10.12 11.93 11.57 10.66 10.5 9.1 9.81 7.43 9.55 6.41 9.6 5.63 9.53 5.02 9.19 4.44 8.97 4.12 8.69 3.75 8.39z",0]],
    pebble: [["M12 1.28C13.95 1.28 15.53 3.27 15.53 5.73 15.53 8.19 13.95 10.18 12 10.18 10.05 10.18 8.47 8.19 8.47 5.73 8.47 3.27 10.05 1.28 12 1.28z",0],["M22.72 12C22.72 13.95 20.73 15.53 18.27 15.53 15.81 15.53 13.82 13.95 13.82 12 13.82 10.05 15.81 8.47 18.27 8.47 20.73 8.47 22.72 10.05 22.72 12z",0],["M12 22.72C10.05 22.72 8.47 20.73 8.47 18.27 8.47 15.81 10.05 13.82 12 13.82 13.95 13.82 15.53 15.81 15.53 18.27 15.53 20.73 13.95 22.72 12 22.72z",0],["M1.28 12C1.28 10.05 3.27 8.47 5.73 8.47 8.19 8.47 10.18 10.05 10.18 12 10.18 13.95 8.19 15.53 5.73 15.53 3.27 15.53 1.28 13.95 1.28 12z",0]],
    code11: [["M13.14 0.6L9.61 6.3L11.49 6.3L10.46 10.86L14.39 4.82L12.51 4.82z",0],["M22.44 7.29L15.74 7.08L16.68 8.71L12.22 10.1L19.42 10.48L18.48 8.85z",0],["M21.3 18.69L18.13 12.78L17.19 14.41L13.76 11.24L17.02 17.66L17.96 16.04z",0],["M10.86 23.4L14.39 17.7L12.51 17.7L13.54 13.14L9.61 19.18L11.49 19.18z",0],["M1.56 16.71L8.26 16.92L7.32 15.29L11.78 13.9L4.58 13.52L5.52 15.15z",0],["M2.7 5.31L5.87 11.22L6.81 9.59L10.24 12.76L6.98 6.34L6.04 7.96z",0]],
    code15: [["M18.14 5.86C17.29 6.35 16.5 6.47 15.98 6.56 15.4 6.65 15 6.8 14.83 7.12 14.82 7.41 15.25 8.39 14.45 9.24 13.72 10.03 13.17 10.7 12.53 11.47 13.3 10.83 13.97 10.28 14.76 9.55 15.61 8.75 16.59 9.18 16.88 9.17 17.2 9 17.35 8.6 17.44 8.02 17.53 7.5 17.65 6.71 18.14 5.86z",1],["M18.35 9.85C17.84 9.64 17.23 9.52 16.59 9.36 15.95 9.21 15.35 9.35 14.88 9.79 14.15 10.46 13.23 11.19 12.26 11.8 13.48 11.74 14.7 11.74 15.86 11.74 16.53 11.74 17.07 11.56 17.53 11.1 17.93 10.7 18.14 10.31 18.35 9.85z",0],["M18.35 14.15C17.84 14.36 17.23 14.48 16.59 14.64 15.95 14.79 15.35 14.65 14.88 14.21 14.15 13.54 13.23 12.81 12.26 12.2 13.48 12.26 14.7 12.26 15.86 12.26 16.53 12.26 17.07 12.44 17.53 12.9 17.93 13.3 18.14 13.69 18.35 14.15z",0],["M18.14 18.14C17.65 17.29 17.53 16.5 17.44 15.98 17.35 15.4 17.2 15 16.88 14.83 16.59 14.82 15.61 15.25 14.76 14.45 13.97 13.72 13.3 13.17 12.53 12.53 13.17 13.3 13.72 13.97 14.45 14.76 15.25 15.61 14.82 16.59 14.83 16.88 15 17.2 15.4 17.35 15.98 17.44 16.5 17.53 17.29 17.65 18.14 18.14z",1],["M14.15 18.35C14.36 17.84 14.48 17.23 14.64 16.59 14.79 15.95 14.65 15.35 14.21 14.88 13.54 14.15 12.81 13.23 12.2 12.26 12.26 13.48 12.26 14.7 12.26 15.86 12.26 16.53 12.44 17.07 12.9 17.53 13.3 17.93 13.69 18.14 14.15 18.35z",0],["M9.85 18.35C9.64 17.84 9.52 17.23 9.36 16.59 9.21 15.95 9.35 15.35 9.79 14.88 10.46 14.15 11.19 13.23 11.8 12.26 11.74 13.48 11.74 14.7 11.74 15.86 11.74 16.53 11.56 17.07 11.1 17.53 10.7 17.93 10.31 18.14 9.85 18.35z",0],["M5.86 18.14C6.71 17.65 7.5 17.53 8.02 17.44 8.6 17.35 9 17.2 9.17 16.88 9.18 16.59 8.75 15.61 9.55 14.76 10.28 13.97 10.83 13.3 11.47 12.53 10.7 13.17 10.03 13.72 9.24 14.45 8.39 15.25 7.41 14.82 7.12 14.83 6.8 15 6.65 15.4 6.56 15.98 6.47 16.5 6.35 17.29 5.86 18.14z",1],["M5.65 14.15C6.16 14.36 6.77 14.48 7.41 14.64 8.05 14.79 8.65 14.65 9.12 14.21 9.85 13.54 10.77 12.81 11.74 12.2 10.52 12.26 9.3 12.26 8.14 12.26 7.47 12.26 6.93 12.44 6.47 12.9 6.07 13.3 5.86 13.69 5.65 14.15z",0],["M5.65 9.85C6.16 9.64 6.77 9.52 7.41 9.36 8.05 9.21 8.65 9.35 9.12 9.79 9.85 10.46 10.77 11.19 11.74 11.8 10.52 11.74 9.3 11.74 8.14 11.74 7.47 11.74 6.93 11.56 6.47 11.1 6.07 10.7 5.86 10.31 5.65 9.85z",0],["M5.86 5.86C6.35 6.71 6.47 7.5 6.56 8.02 6.65 8.6 6.8 9 7.12 9.17 7.41 9.18 8.39 8.75 9.24 9.55 10.03 10.28 10.7 10.83 11.47 11.47 10.83 10.7 10.28 10.03 9.55 9.24 8.75 8.39 9.18 7.41 9.17 7.12 9 6.8 8.6 6.65 8.02 6.56 7.5 6.47 6.71 6.35 5.86 5.86z",1],["M9.85 5.65C9.64 6.16 9.52 6.77 9.36 7.41 9.21 8.05 9.35 8.65 9.79 9.12 10.46 9.85 11.19 10.77 11.8 11.74 11.74 10.52 11.74 9.3 11.74 8.14 11.74 7.47 11.56 6.93 11.1 6.47 10.7 6.07 10.31 5.86 9.85 5.65z",0],["M14.15 5.65C14.36 6.16 14.48 6.77 14.64 7.41 14.79 8.05 14.65 8.65 14.21 9.12 13.54 9.85 12.81 10.77 12.2 11.74 12.26 10.52 12.26 9.3 12.26 8.14 12.26 7.47 12.44 6.93 12.9 6.47 13.3 6.07 13.69 5.86 14.15 5.65z",0],["M23.24 13.93C22.84 16.25 21.73 18.39 20.06 20.06C18.39 21.73 16.25 22.84 13.93 23.24L13.66 21.66C15.66 21.32 17.5 20.37 18.93 18.93C20.37 17.5 21.32 15.66 21.66 13.66z",0],["M10.07 23.24C7.75 22.84 5.61 21.73 3.94 20.06C2.27 18.39 1.16 16.25 0.76 13.93L2.34 13.66C2.68 15.66 3.63 17.5 5.07 18.93C6.5 20.37 8.34 21.32 10.34 21.66z",0],["M0.76 10.07C1.16 7.75 2.27 5.61 3.94 3.94C5.61 2.27 7.75 1.16 10.07 0.76L10.34 2.34C8.34 2.68 6.5 3.63 5.07 5.07C3.63 6.5 2.68 8.34 2.34 10.34z",0],["M13.93 0.76C16.25 1.16 18.39 2.27 20.06 3.94C21.73 5.61 22.84 7.75 23.24 10.07L21.66 10.34C21.32 8.34 20.37 6.5 18.93 5.07C17.5 3.63 15.66 2.68 13.66 2.34z",0]],
  };
  /** SVG-Text; Farbe über currentColor. Unbekannte Familie = Mythos-Logo. */
  function modelLogo(id, size) {
    const parts = LOGOS[str(id).split(":")[0]] || LOGOS.v2;
    return '<svg class="fam-logo" viewBox="0 0 24 24"' + (size ? ' width="' + size + '" height="' + size + '"' : "") + ' fill="currentColor" aria-hidden="true">' +
      parts.map(([p, back]) => '<path d="' + p + '"' + (back ? ' opacity=".5"' : "") + "/>").join("") + "</svg>";
  }

  // ---------- Werkzeug-Aufrufe finden, auch wenn das Modell die Form nicht trifft ----------
  const OPEN = /<(tool_call|tool_use|tool)(?:\s[^>]*)?>/i;
  /** Ende des JSON-Objekts ab `from` (Index hinter der Klammer) oder -1. */
  function jsonEnd(s, from) {
    let depth = 0, inStr = false;
    for (let i = from; i < s.length; i++) {
      const c = s[i];
      if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true; else if (c === "{") depth++; else if (c === "}" && --depth === 0) return i + 1;
    }
    return -1;
  }
  function readCall(raw) {
    let j; try { j = JSON.parse(raw); } catch { try { j = JSON.parse(raw.replace(/,\s*([}\]])/g, "$1")); } catch { return null; } }
    if (!j || typeof j !== "object") return null;
    if (j.function && typeof j.function === "object") j = j.function;
    const name = typeof j.name === "string" ? j.name : typeof j.tool === "string" ? j.tool : "";
    if (!name) return null;
    let args = j.arguments !== undefined ? j.arguments : j.args !== undefined ? j.args : j.input !== undefined ? j.input : j.parameters;
    if (typeof args === "string") { try { args = JSON.parse(args); } catch { /* bleibt Text */ } }
    if (args === undefined) { args = Object.assign({}, j); delete args.name; delete args.tool; }
    return { name, arguments: args };
  }
  const knows = (names, n) => !!n && (!names || names.indexOf(n) >= 0);
  /** Erster Aufruf in der Antwort: markiert, im Codeblock oder als nacktes JSON (auch mit überzähligen Klammern).
   *  Nacktes JSON zählt nur, wenn es wirklich ein Werkzeug nennt – Beispiel-JSON in Antworten bleibt Text.
   *  → { name, arguments, start, end } · name "" = markierter, aber kaputter Aufruf · null = keiner */
  function findCall(text, names) {
    const s = str(text), m = OPEN.exec(s);
    if (m) {
      const from = m.index + m[0].length, close = /<\/(?:tool_call|tool_use|tool)\s*>/i.exec(s.slice(from));
      const end = close ? from + close.index + close[0].length : s.length;
      const a = s.indexOf("{", from), e = a >= 0 && a < end ? jsonEnd(s, a) : -1;
      const c = e > 0 ? readCall(s.slice(a, e)) : null;
      return Object.assign(c || { name: "", arguments: {} }, { start: m.index, end });
    }
    const re = /\{\s*"(?:name|tool|function|type)"\s*:/g;
    for (let h; (h = re.exec(s));) {
      const e = jsonEnd(s, h.index); if (e < 0) continue;
      const c = readCall(s.slice(h.index, e));
      if (!c || !(names ? knows(names, c.name) : /^(?:[\w-]+__[\w-]+|bild_erstellen|skill_laden)$/i.test(c.name))) continue;
      let start = h.index, end = e;
      const extra = /^\s*[}\]]+/.exec(s.slice(end)); if (extra) end += extra[0].length;
      const fence = /```[a-z_-]*[ \t]*\n?\s*$/i.exec(s.slice(0, start)); if (fence) { start = fence.index; const f = /^\s*```/.exec(s.slice(end)); if (f) end += f[0].length; }
      return Object.assign(c, { start, end });
    }
    return null;
  }
  // Selbstgespräche, die manche Modelle versehentlich als Codeblock mitschicken („Der Nutzer sagt jetzt … Ich muss …“).
  const THINK = /(?:der nutzer (?:sagt|will|möchte|fragt|hat)|the user (?:says|wants|asks|is asking)|in meiner letzten antwort|ich (?:muss|sollte) (?:jetzt|den|das|also)|i (?:should|need to) (?:now|respond|answer))/i;
  const CODEISH = /[{};=<>]|^\s*(?:def|class|import|const|let|function|#include)\b/m;
  /** Antwort für die Anzeige: ohne Werkzeug-Aufrufe, Denk-Tags und Selbstgespräche. */
  function cleanReply(text, names) {
    let s = str(text).replace(/<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)/gi, "");
    for (let i = 0; i < 8; i++) { const c = findCall(s, names); if (!c || c.end <= c.start) break; s = s.slice(0, c.start) + s.slice(c.end); }
    s = s.replace(/```(?:text|txt|plaintext|thinking|thought)?[ \t]*\n([\s\S]*?)(?:```|$)/gi, (all, body) => (THINK.test(body) && !CODEISH.test(body) ? "" : all));
    return s.replace(/<\/(?:tool_call|tool_use|tool)\s*>/gi, "").replace(/\n{3,}/g, "\n\n").trimEnd();
  }
  /** Beginnt am Ende gerade ein nackter Aufruf? Dann zeigt die Live-Ansicht ihn nicht erst als Text. */
  const hideOpenCall = (text) => str(text).replace(/(?:```(?:json|tool_call)?\s*)?\{\s*"(?:name|tool)"\s*:\s*"[\w-]*"?[^`]*$/i, (m, i, s) => (/__|bild_|skill_/.test(m) ? "" : m));

  // ---------- Bilder: AI Create (kostenlos, ohne Konto) ----------
  const IMG_URL = "https://aicreate.com/api/mcp";
  const MAKE = "(?:erstell\\p{L}*|generier\\p{L}*|erzeug\\p{L}*|mach(?:e|st|en)?|mal(?:e|st|en)?|zeichne\\p{L}*|kreier\\p{L}*|entwirf|entwerfe|visualisier\\p{L}*|illustrier\\p{L}*|render\\p{L}*|generate|create|make|draw|paint)";
  const PIC = "(?:(?:profil|hintergrund|titel|vorschau|beispiel|fantasie)?bild(?:er|chen)?|fotos?|illustration(?:en)?|zeichnung(?:en)?|gemälde|wallpaper|poster|artwork|thumbnail|avatar|logos?|cover|image|picture|photo|drawing|painting|sticker|aufkleber)";
  const ASK = [
    rx(L + MAKE + R + "[^.?!\\n]{0,60}?" + L + PIC + R),
    rx(L + PIC + R + "[^.?!\\n]{0,60}?" + L + "(?:machen|generieren|erstellen|erzeugen|zeichnen|malen|entwerfen)" + R),
    rx("^\\s*(?:zeichne|male|mal|draw|paint)" + R + "\\s+(?:mir\\s+|uns\\s+)?\\p{L}{2,}"),
  ];
  const NOT_PIC = rx("^\\s*(?:wie|warum|wieso|weshalb|was ist|how|why|what)" + R + "|(?:was ist auf|was siehst du|beschreib|analysier|erkenn)|" + L +
    "(?:code|komponente|html|css|svg|website|webseite|landingpage|app|spiel|game|pixelbild|diagramm|tabelle|grafik|kurve|skizze zu|blender|canva|figma|word|excel|powerpoint|pdf|text|liste|plan|python|sql)" + R);
  const CHANGE = rx(L + "(?:mach|änder|aender|füg|fueg|entfern|ersetz|tausch|färb|faerb|verwandel|bearbeit|verbesser|dreh|setz|gib|lass|leg|stell|zieh|mal|zeichne|make|change|remove|replace|turn|add|edit)");
  // Bei einem angehängten Foto muss klar sein, dass das Bild selbst gemeint ist („Mach das so“ + Screenshot ist kein Bildauftrag).
  const IN_PHOTO = rx(PIC + R + "|" + L + "(?:hintergrund|himmel|vordergrund|aquarell|ölgemälde|gemälde|anime|manga|cartoon|comic|karikatur|skizze|bleistift|stil|look|filter|schwarz-?wei(?:ß|ss)|sepia|farbig|bunt(?:er)?|heller|dunkler|schärfer|unscharf|schnee|regen|nacht|sonnenuntergang|winter|sommer|herbst|frühling|brille|hut|mütze|haare?|bart|kleid(?:ung)?|jacke|shirt|freistell\\p{L}*|retusch\\p{L}*|3d-?stil|watercolor|background|sky)" + R);
  const QUESTION = rx("\\?\\s*$|^\\s*(?:was|wer|wie|wo|warum|wieso|wann|welche|ist|sind|erklär|beschreib|lies|übersetz|fass|löse|rechne|hilf)" + R);
  const size = (t) => {
    const m = /(?<!\d)(\d{3,4})\s*[x×]\s*(\d{3,4})(?!\d)/.exec(t);
    // Größer als der Dienst kann? Seitenverhältnis behalten.
    if (m) { const k = Math.min(1, 1536 / Math.max(+m[1], +m[2])); return [Math.round(+m[1] * k), Math.round(+m[2] * k)]; }
    return /16\s*[:x]\s*9|querformat|breit|wallpaper|desktop|landscape|thumbnail|banner/i.test(t) ? [1344, 768]
    : /9\s*[:x]\s*16|hochformat|handy-?hintergrund|portrait|story/i.test(t) ? [768, 1344]
    : /4\s*[:x]\s*5|poster|cover|buchcover/i.test(t) ? [1024, 1280] : [1024, 1024];
  };
  /** Will jemand ein Bild? `photo` = ein Foto hängt an, `last` = die letzte Antwort war ein erzeugtes Bild.
   *  → { mode: "create"|"edit"|"sticker", prompt, width, height } oder null */
  function imageWish(text, ctx) {
    const t = str(text).trim(), c = ctx || {};
    const cmd = /^\/(?:image|bild|img|imagine)(?:\s+([\s\S]*))?$/i.exec(t);
    if (!cmd && (!t || t[0] === "/" || t.length > 700)) return null;
    const ask = cmd ? str(cmd[1]).trim() : t;
    const out = (mode) => { const [width, height] = size(ask); return { mode, prompt: ask, width, height, command: !!cmd }; };
    if (cmd) return !ask && !c.photo ? { mode: "help", prompt: "", width: 1024, height: 1024, command: true } : out(c.photo ? "edit" : /sticker|aufkleber/i.test(ask) ? "sticker" : "create");
    if (QUESTION.test(t) && !rx("^\\s*(?:kannst|könntest|würdest|can|could)" + R).test(t)) return null;
    if (c.photo) return CHANGE.test(t) && IN_PHOTO.test(t) && !NOT_PIC.test(t) ? out("edit") : null;
    if (!NOT_PIC.test(t) && ASK.some((r) => r.test(t))) return out(/sticker|aufkleber/i.test(t) ? "sticker" : "create");
    // „Mach es bunter“ direkt nach einem erzeugten Bild.
    if (c.last && t.length < 200 && !NOT_PIC.test(t) && rx("^\\s*(?:und\\s+|jetzt\\s+|bitte\\s+|kannst du\\s+)*(?:mach|änder|füg|entfern|ersetz|färb|verwandel|gib|lass|setz|stell)\\p{L}*\\s+(?:\\p{L}+\\s+){0,3}?(?:es|das|den|die|dem|ihn|sie|ihm|bild|hintergrund|himmel|noch|mehr|alles)" + R).test(t)) return out("edit");
    return null;
  }
  /** Anleitung, um aus dem Wunsch einen guten englischen Bild-Prompt zu machen (kurze Nebenanfrage). */
  function imagePromptAsk(wish, recent) {
    const edit = wish.mode === "edit";
    return "Schreib für ein Bildmodell " + (edit ? "eine genaue englische Bearbeitungs-Anweisung (nur was sich ändert, der Rest bleibt gleich)" : "einen englischen Bild-Prompt: Motiv, Umgebung, Stil, Licht, Perspektive und Farben, 25 bis 70 Wörter") +
      ". Halte dich an den Wunsch und erfinde keine zusätzlichen Hauptmotive. Bezieht er sich auf den Verlauf („das“, „so wie eben“), löse den Bezug auf. Soll Text im Bild stehen, übernimm ihn wörtlich in Anführungszeichen." +
      (recent ? "\n\nVerlauf (nur zum Verstehen):\n" + str(recent).slice(-2500) : "") + "\n\nWunsch: " + (wish.prompt || "Verbessere das Bild") + "\n\nAntworte NUR mit dem englischen Text, ohne Anführungszeichen drumherum und ohne Erklärung.";
  }
  /** Antwort der Nebenanfrage prüfen; unbrauchbar → der ursprüngliche Wunsch. */
  function imagePromptFrom(answer, wish) {
    const a = cleanReply(answer).replace(/^\s*(?:```\w*|prompt\s*:)+\s*/i, "").replace(/```\s*$/, "").trim().replace(/^["„“]([\s\S]*)["“”]$/, "$1").trim();
    // Nur ein echter englischer Satz zählt (Text in Anführungszeichen darf deutsch sein), sonst malt das Modell z. B. eine Fehlermeldung.
    const bare = a.replace(/["„“”][^"„“”]*(?:["„“”]|$)/g, " ");
    const english = /\b(?:a|an|the|of|with|and|on|at|to)\b/i.test(bare) && !/(?<!\p{L})(?:der|die|das|und|ist|ein|eine|einen|einem|nicht|ich|für)(?!\p{L})/iu.test(bare);
    return english && a.length > 12 && a.length < 1900 && !/^(?:❌|entschuldigung|sorry|ich kann|i can(?:no|')t)/i.test(a) && !/\[\[/.test(a) ? a : str(wish.prompt).slice(0, 1900);
  }
  const rpc = (name, args) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  /** Anfrage an AI Create. `photo` = data-URL (JPEG) mit Breite und Höhe, nur beim Bearbeiten. */
  function imageRequest(o) {
    if (o.job) return rpc("gpu_job_result", { jobId: o.job });
    if (o.id) return rpc("get_generated_image", { id: o.id });
    if (o.mode === "edit") return rpc("edit_photo_run", { instruction: str(o.prompt).slice(0, 1000) || "improve the photo", image: o.photo.data, width: o.photo.width, height: o.photo.height, background: true });
    if (o.mode === "sticker") return rpc("create_sticker", { prompt: str(o.prompt).slice(0, 500) });
    const px = (v) => Math.max(256, Math.min(1536, Math.round((Number(v) || 1024) / 16) * 16));
    return rpc("generate_image", { prompt: str(o.prompt).slice(0, 2000), width: px(o.width), height: px(o.height) });
  }
  const imageSite = (mode, prompt) => mode === "edit" ? "https://aicreate.com/ai-photo-editor/" : "https://aicreate.com/text-to-image-generator/?prompt=" + encodeURIComponent(str(prompt).slice(0, 900));
  /** Antwort lesen (JSON oder Ereignis-Strom) → { image: {data,mimeType} } | { job } | { id } | { error, message } */
  function imageResult(body) {
    const s = str(body); let j = null;
    const lines = s.split(/\r?\n/).filter((l) => l.startsWith("data:"));
    try { j = JSON.parse(lines.length ? lines[lines.length - 1].slice(5) : s); } catch { return { error: "network", message: "Der Bilddienst hat nicht richtig geantwortet." }; }
    const r = j.result || {}, c = Array.isArray(r.content) ? r.content : [], sc = r.structuredContent || {};
    const text = c.map((x) => str(x && x.text)).join(" ").trim() || str(j.error && j.error.message);
    if (r.isError || j.error) {
      const kind = /budget|used up|resets at|quota|limit/i.test(text) ? "budget" : /busy|retry|queue|overload|capacity/i.test(text) ? "busy" : /not allowed|refus|blocked|policy|unsafe|can(?:no|')t (?:create|generate)|nsfw|moderat/i.test(text) ? "refused" : "failed";
      return { error: kind, message: text.slice(0, 400) };
    }
    const pic = c.find((x) => x && x.type === "image" && typeof x.data === "string");
    if (pic) return { image: { data: pic.data, mimeType: pic.mimeType || "image/png" } };
    if (sc.image && typeof sc.image.data === "string") return { image: { data: sc.image.data, mimeType: sc.image.mimeType || "image/png" } };
    if (sc.pending === true && typeof sc.jobId === "string") return { job: sc.jobId };
    const id = sc.imageId || sc.image_id; if (typeof id === "string") return { id };
    return { error: "failed", message: text.slice(0, 400) || "Es kam kein Bild zurück." };
  }
  /** Was der Nutzer liest, wenn es nicht geklappt hat. */
  function imageError(r, mode, prompt, said) {
    const link = "[bei AI Create selbst öffnen](" + imageSite(mode, prompt) + ")";
    if (r.error === "budget") return "Das kostenlose Tageskontingent für KI-Bilder ist gerade aufgebraucht. Ab 1 Uhr nachts (im Sommer 2 Uhr) geht es hier wieder. Bis dahin kannst du es " + link + (mode === "edit" ? "." : " oder mir „/pixelbild " + str(said || prompt).slice(0, 60).replace(/[„“"\n]/g, " ").trim() + "“ schreiben, dann zeichne ich es selbst.");
    if (r.error === "busy") return "Der Bilddienst ist gerade voll. Versuch es in ein paar Minuten noch einmal oder lass es " + link + ".";
    if (r.error === "refused") return "Dieses Motiv erstellt der Bilddienst nicht. Beschreib mir gern etwas anderes.";
    return "Das Bild hat gerade nicht geklappt. Versuch es noch einmal oder lass es " + link + ".";
  }
  /** Ganzer Ablauf für Clients mit fetch. → wie imageResult, aber job/id sind schon aufgelöst. */
  async function createImage(o, opts) {
    const f = (opts && opts.fetch) || W.fetch, tick = (opts && opts.onWait) || (() => {});
    const once = async (args) => {
      const t = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(150000) : undefined;
      const signal = opts && opts.signal && t && AbortSignal.any ? AbortSignal.any([opts.signal, t]) : (opts && opts.signal) || t;
      const res = await f(IMG_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify(imageRequest(args)), signal });
      const body = await res.text();
      return !res.ok && !/"jsonrpc"/.test(body) ? { error: res.status === 429 ? "busy" : "network", message: "HTTP " + res.status } : imageResult(body);
    };
    try {
      let r = await once(o);
      for (let i = 0; i < 9 && !r.image && !r.error; i++) { tick(i); r = await once(r); }
      return r.image || r.error ? r : { error: "busy", message: "Zu lange gewartet." };
    } catch (e) { return opts && opts.signal && opts.signal.aborted ? { error: "aborted", message: "Abgebrochen" } : { error: "network", message: str(e && e.message) }; }
  }

  // ---------- Eingebaute Werkzeuge (gelten in jedem Client neben den Connectoren) ----------
  const IMAGE_TOOL = "bild_erstellen", SKILL_TOOL = "skill_laden";
  /** Kurzer Hinweis fürs Modell; `skills` = Namen der eigenen Skills, die nicht schon im Text stehen. */
  function toolsPrompt(o) {
    const out = [];
    if (o && o.image) out.push("- " + IMAGE_TOOL + ': erstellt ein echtes Bild und zeigt es dem Nutzer. Parameter: {"prompt": "genaue englische Beschreibung", "width": 1024, "height": 1024}. Mit "edit": true bearbeitest du das zuletzt gezeigte oder angehängte Bild; prompt sagt dann nur, was sich ändert. Nutze es, wenn ein Bild gewünscht ist oder ein Arbeitsschritt eines braucht. Behaupte nie, ein Bild sei fertig, ohne das Werkzeug benutzt zu haben.');
    if (o && o.skills && o.skills.length) out.push("- " + SKILL_TOOL + ': liest einen Skill des Nutzers, bevor du eine passende Aufgabe machst. Parameter: {"name": "…"}. Vorhanden:\n' + o.skills.map((s) => "  - " + s.name + ": " + s.description).join("\n"));
    if (!out.length) return "";
    return "## Eingebaute Werkzeuge\n" + (o.syntax === false ? "" : 'Aufruf: genau ein Block, danach nichts mehr schreiben:\n<tool_call>{"name": "werkzeug_name", "arguments": { … }}</tool_call>\n') + out.join("\n");
  }

  // ---------- Ziel-Modus ----------
  const DONE = /\[ZIEL ERREICHT\]/i;
  const plain = (t) => str(t).replace(DONE, "").replace(/\[WEITER[^\]]*\]/gi, "").trim();
  const words = (t) => new Set(plain(t).toLowerCase().match(/[\p{L}\d]{4,}/gu) || []);
  const alike = (a, b) => { const x = words(a), y = words(b); if (x.size < 12 || y.size < 12) return 0; let n = 0; x.forEach((w) => { if (y.has(w)) n++; }); return n / Math.min(x.size, y.size); };
  /** Was ist laut Antwort als Nächstes dran? „Als Nächstes: …“, sonst der erste offene Punkt der Checkliste. */
  function goalNext(answer) {
    const s = str(answer);
    const m = /(?:^|\n)[\s*_>#-]*(?:Als n(?:ä|ae)chstes|(?:Der )?n(?:ä|ae)chster Schritt|Next(?: step)?)[*_]*\s*(?:(?::|ist)[*_]*\s*|(?=(?:werde|mache|baue|kommt|folgt|schreibe)\s))([^\n]{4,300})/i.exec(s);
    if (m) {
      // „Als Nächstes werde ich den Hauptteil schreiben.“ → „den Hauptteil schreiben“
      const t = m[1].replace(/[*_]+$/, "").replace(/^(?:werde|mache|baue|schreibe)\s+ich\s+/i, "").replace(/^(?:kommt|folgt)\s+/i, "").replace(/[.\s]+$/, "").trim();
      if (t.length > 3) return t;
    }
    const w = /\[WEITER\s*[::-]\s*([^\]\n]{4,300})\]/i.exec(s); if (w) return w[1].trim();
    const open = /(?:^|\n)\s*[-*]\s*\[ \]\s*([^\n]{3,300})/.exec(s);
    return open ? open[1].trim() : "";
  }
  /** Regeln für einen Schritt. */
  function goalPrompt(goal, step, max) {
    return "## Ziel-Modus – Schritt " + step + " von höchstens " + max + "\nZiel: " + goal + "\n\nDu arbeitest allein weiter, bis das Ziel erreicht ist. Der Nutzer schaut nur zu.\n" +
      (step === 1 ? "- Beginne mit einem Plan als Checkliste (- [ ] …) aus 3 bis 7 Ergebnissen, die man sehen oder benutzen kann. Erledige im selben Schritt schon das erste ganz.\n"
        : "- Nimm dir genau das vor, was unter „Jetzt dran“ steht, und liefere es fertig. Wiederhole nichts, was schon da ist.\n") +
      "- Jeder Schritt bringt etwas Neues und Fertiges: eine ganze Datei, ein echtes Bild, ein Werkzeug-Ergebnis, einen ausgearbeiteten Text. „Ich werde …“, „Du könntest …“ oder ein kleines Beispiel zählt nicht.\n" +
      "- Ändert sich eine Datei, gib sie wieder vollständig aus. Prüfe sie danach: Läuft alles, was der Nutzer sehen oder anklicken würde?\n" +
      "- Frag nicht nach. Triff Annahmen und nenne sie in einem Halbsatz.\n" +
      "- Zeig am Ende die Checkliste mit erledigten Punkten (- [x]) und schreib als letzte Zeile „Als Nächstes: <ein konkretes Ergebnis>“.\n" +
      "- Nur wenn alle Punkte erledigt und geprüft sind: zwei, drei Sätze zum Ergebnis und als letzte Zeile genau [ZIEL ERREICHT]";
  }
  /** Antwort eines Schritts bewerten. ctx: { step, before: frühere Antworten, image: Bild gezeigt, tool: Werkzeug benutzt }
   *  → { done, weak, nudge, next } */
  function goalCheck(answer, ctx) {
    const c = ctx || {}, s = str(answer), text = plain(s), code = (s.match(/```[\s\S]*?(?:```|$)/g) || []).join("").length;
    const bare = text.replace(/```[\s\S]*?(?:```|$)/g, "").replace(/(?:^|\n)[\s*_>#-]*Als N(?:ä|ae)chstes[^\n]*/gi, "").replace(/(?:^|\n)\s*[-*]\s*\[[ x]\][^\n]*/gi, "").trim();
    const made = c.image || c.tool || code > 200 || bare.length > (/\b(?:werde ich|ich werde|ich beginne|ich starte|gleich mache|könntest du|du könntest)\b/i.test(bare) ? 400 : 150);
    const next = goalNext(s), open = (s.match(/(?:^|\n)\s*[-*]\s*\[ \]/g) || []).length;
    const before = (c.before || []).filter(Boolean);
    let nudge = "";
    if (/(?:hier ist|hier siehst du|ich habe)[^.\n]{0,60}(?:bild|foto|illustration|cover)[^.\n]{0,40}(?:erstellt|generiert|gemalt|:|!)/i.test(s) && !c.image && !/!\[|```|<svg/i.test(s)) nudge = "Du hast ein Bild angekündigt, aber es ist keins da. Erstelle es jetzt wirklich mit dem Werkzeug " + IMAGE_TOOL + ".";
    else if (!made && (!DONE.test(s) || c.step <= 1)) nudge = "Der letzte Schritt war nur eine Ankündigung. Liefere jetzt das fertige Ergebnis, vollständig und benutzbar.";
    else if (before.some((b) => alike(b, s) > 0.9 && Math.abs(plain(b).length - text.length) < text.length * 0.15)) nudge = "Der letzte Schritt war fast dasselbe wie vorher. Mach etwas Neues: der nächste offene Punkt, oder eine deutliche Verbesserung, die man sofort sieht.";
    else if (DONE.test(s) && open) nudge = "Es sind noch " + open + " Punkte offen. Erledige sie, bevor du das Ziel als erreicht meldest.";
    return { done: DONE.test(s) && !nudge, weak: !!nudge, nudge, next };
  }
  /** Nachricht, die den nächsten Schritt startet: konkrete Aufgabe statt nur „weiter“. */
  function goalStep(goal, step, check) {
    const c = check || {};
    return "Weiter mit Schritt " + step + ".\nZiel: " + str(goal).replace(/\s+/g, " ").slice(0, 400) + (c.nudge ? "\n" + c.nudge : "") +
      "\nJetzt dran: " + (c.next || "Prüf, was zum Ziel noch fehlt, und liefere das Wichtigste davon fertig.") + "\nLiefere das Ergebnis in dieser Antwort, nicht nur eine Beschreibung.";
  }

  // ---------- Connectoren als Befehle ----------
  const slug = (s) => str(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  const nice = (n) => str(n).replace(/[_-]+/g, " ").trim();
  /** Slash-Befehle aus verbundenen Connectoren. servers: [{ name, key?, tools?: [{name, description}] }], taken: vergebene Befehle. */
  function connectorCommands(servers, taken) {
    const used = new Set((taken || []).map((x) => str(x).replace(/^\//, "").toLowerCase())), out = [];
    for (const s of servers || []) {
      let id = slug(s.name); if (!id) continue;
      if (used.has(id)) id += "-app"; if (used.has(id)) continue; used.add(id);
      out.push({ cmd: "/" + id, desc: "Mit " + s.name + " arbeiten", server: s.name, kind: "connector" });
      for (const t of (s.tools || []).slice(0, 60)) out.push({ cmd: "/" + id + ":" + slug(t.name), desc: str(t.description).replace(/\s+/g, " ").slice(0, 110) || nice(t.name), server: s.name, tool: t.name, kind: "connector-tool" });
    }
    return out;
  }
  /** „/canva Poster für den Sommer“ → Auftrag fürs Modell. null = kein Connector-Befehl. */
  function connectorTask(text, commands) {
    const m = /^(\/[a-z0-9:-]+)(?:\s+([\s\S]*))?$/i.exec(str(text).trim()); if (!m) return null;
    const c = (commands || []).find((x) => x.cmd.toLowerCase() === m[1].toLowerCase() && x.server); if (!c) return null;
    const task = str(m[2]).trim();
    return { server: c.server, tool: c.tool || "", task, prompt: "Nutze dafür den Connector „" + c.server + "“" + (c.tool ? ", und zwar das Werkzeug „" + c.tool + "“" : "") + ". " +
      (task || "Sag in zwei, drei Sätzen, was du damit für mich tun kannst, und zeig etwas Nützliches aus meinem Konto, ohne etwas zu ändern.") };
  }

  // ---------- Eigene Skills ----------
  const SKILL_MAX = 24000;
  function parseSkill(md, fallback) {
    const raw = str(md).replace(/^\uFEFF/, ""), head = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
    const field = (k) => {
      if (!head) return "";
      const m = new RegExp("^" + k + ":[ \\t]*(.*)$", "mi").exec(head[1]); if (!m) return "";
      // Mehrzeilige Angaben (description: > …) stehen eingerückt darunter.
      if (/^[>|][+-]?\s*$/.test(m[1]) || !m[1].trim()) return (head[1].slice(m.index + m[0].length).match(/^(?:\r?\n[ \t]+[^\n]*)+/) || [""])[0].trim();
      return m[1];
    };
    const tidy = (v) => str(v).trim().replace(/^["']|["']$/g, "").replace(/\s+/g, " ");
    const text = (head ? raw.slice(head[0].length) : raw).trim().slice(0, SKILL_MAX);
    const title = /^#\s+(.+)$/m.exec(text);
    const name = (tidy(field("name")) || tidy(fallback) || tidy(title && title[1])).slice(0, 60);
    if (!name || !text) return null;
    const s = { id: slug(name) || "skill", name, description: (tidy(field("description")) || name).slice(0, 400), text }, source = tidy(field("source")).slice(0, 200);
    if (source) s.source = source; if (/^(?:false|no|off|aus)$/i.test(tidy(field("enabled")))) s.on = false;
    return s;
  }
  const skillFile = (s) => "---\nname: " + s.name + "\ndescription: " + str(s.description).replace(/\s+/g, " ") + (s.source ? "\nsource: " + s.source : "") + (s.on === false ? "\nenabled: false" : "") + "\n---\n\n" + str(s.text).trim() + "\n";
  /** „owner/repo“, GitHub-Link zu Repo, Ordner oder Datei → { owner, repo, ref, path } oder null. */
  function githubRef(input) {
    const s = str(input).trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
    let m = /^(?:https?:\/\/)?raw\.githubusercontent\.com\/([\w.-]+)\/([\w.-]+)\/([^/]+)\/(.+)$/i.exec(s);
    if (m) return { owner: m[1], repo: m[2], ref: m[3], path: decodeURIComponent(m[4]) };
    m = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-][\w.-]*)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(?:\/(.+))?)?$/i.exec(s);
    return m ? { owner: m[1], repo: m[2], ref: m[3] || "HEAD", path: decodeURIComponent(m[4] || "") } : null;
  }
  /** SKILL.md-Dateien aus der Dateiliste eines Repos (nur unter `path`). */
  function skillPaths(tree, path) {
    const base = str(path).replace(/\/?SKILL\.md$/i, "").replace(/\/+$/, "");
    return (tree || []).map((x) => str(x && x.path !== undefined ? x.path : x)).filter((p) => /(?:^|\/)SKILL\.md$/i.test(p) && !/(?:^|\/)node_modules\//.test(p) && (!base || p === base || p.startsWith(base + "/"))).slice(0, 60);
  }
  /** Skills aus einem öffentlichen GitHub-Repo laden. → { skills: [...mit source], error } */
  async function githubSkills(input, opts) {
    const f = (opts && opts.fetch) || W.fetch, g = githubRef(input);
    if (!g) return { skills: [], error: "Das ist kein GitHub-Link. Beispiel: github.com/name/repo" };
    const raw = (p) => "https://raw.githubusercontent.com/" + g.owner + "/" + g.repo + "/" + g.ref + "/" + p.split("/").map(encodeURIComponent).join("/");
    try {
      let paths = /\.md$/i.test(g.path) ? [g.path] : null;
      if (!paths) {
        const r = await f("https://api.github.com/repos/" + g.owner + "/" + g.repo + "/git/trees/" + encodeURIComponent(g.ref) + "?recursive=1", { headers: { Accept: "application/vnd.github+json" } });
        if (r.status === 404) return { skills: [], error: "Dieses Repo gibt es nicht oder es ist privat." };
        if (r.status === 403 || r.status === 429) return { skills: [], error: "GitHub lässt gerade keine weiteren Abfragen zu. Versuch es in einer Stunde noch einmal oder nimm den Link direkt zur SKILL.md." };
        if (!r.ok) return { skills: [], error: "GitHub antwortet nicht (HTTP " + r.status + ")." };
        paths = skillPaths((await r.json()).tree, g.path);
      }
      if (!paths.length) return { skills: [], error: "In diesem Repo gibt es keine SKILL.md." };
      const got = await Promise.all(paths.map(async (p) => {
        const r = await f(raw(p)).catch(() => null); if (!r || !r.ok) return null;
        const s = parseSkill(await r.text(), p.split("/").slice(-2)[0].replace(/^SKILL\.md$/i, g.repo));
        return s && Object.assign(s, { source: "github.com/" + g.owner + "/" + g.repo + (p.includes("/") ? "/" + p.replace(/\/?SKILL\.md$/i, "") : "") });
      }));
      const skills = got.filter(Boolean);
      return skills.length ? { skills, error: "" } : { skills, error: "Die Skills konnten nicht gelesen werden." };
    } catch (e) { return { skills: [], error: "Keine Verbindung zu GitHub." }; }
  }
  const COMMON = new Set("dieser diese dieses skill nutzer aufgabe wenn wird werden eine einen einer oder auch nicht fuer für über mit und the this that when user with from skill skills using use used create make file files".split(" "));
  const stem = (w) => w.slice(0, 7);
  /** Welche eigenen Skills passen? Name genannt oder genug Wörter aus der Beschreibung. Höchstens zwei. */
  function matchOwn(text, skills) {
    const t = str(text).toLowerCase(), have = new Set((t.match(/[\p{L}\d]{4,}/gu) || []).filter((w) => !COMMON.has(w)).map(stem));
    return (skills || []).filter((s) => s.on !== false).map((s) => {
      const nm = nice(s.name).toLowerCase(), named = nm.length > 3 && nice(t).includes(nm);
      let n = 0; new Set((str(s.name + " " + s.description).toLowerCase().match(/[\p{L}\d]{4,}/gu) || []).filter((w) => !COMMON.has(w)).map(stem)).forEach((w) => { if (have.has(w)) n++; });
      return { s, score: named ? 10 : n };
    }).filter((x) => x.score >= 2).sort((a, b) => b.score - a.score).slice(0, 2).map((x) => x.s);
  }
  /** Hinweise fürs Modell: passende Skills ganz, die übrigen nur als Zeile (holt es sich mit skill_laden). */
  function skillHints(text, skills) {
    const on = (skills || []).filter((s) => s.on !== false), hit = matchOwn(text, on);
    return { used: hit.map((s) => s.name), text: hit.map((s) => "## Skill des Nutzers: " + s.name + "\n" + s.text).join("\n\n"), rest: on.filter((s) => hit.indexOf(s) < 0).slice(0, 40).map((s) => ({ name: s.name, description: s.description.slice(0, 160) })) };
  }
  /** „/referate Thema“ → Skill plus Aufgabe. */
  function skillCommand(text, skills) {
    const m = /^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/i.exec(str(text).trim()); if (!m) return null;
    const s = (skills || []).find((x) => x.on !== false && x.id === m[1].toLowerCase());
    return s ? { skill: s, task: str(m[2]).trim() } : null;
  }

  W.MythosKit = { LOGOS, modelLogo, findCall, cleanReply, hideOpenCall, IMG_URL, imageWish, imagePromptAsk, imagePromptFrom, imageRequest, imageResult, imageError, imageSite, createImage,
    IMAGE_TOOL, SKILL_TOOL, toolsPrompt, goalPrompt, goalCheck, goalStep, goalNext, connectorCommands, connectorTask, slug,
    parseSkill, skillFile, githubRef, skillPaths, githubSkills, matchOwn, skillHints, skillCommand, SKILL_MAX };
})();
