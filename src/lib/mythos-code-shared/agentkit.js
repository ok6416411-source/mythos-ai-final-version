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
  // Ältere Server nennen noch alte Nummern („Mythos Spark 1“). Angezeigt wird immer die aktuelle; der Test vergleicht mit dem Katalog.
  const VERSIONS = { pebble: "3.5", spark: "4", bolt: "4", amber: "4", atlas: "5.8" };
  const modelNames = (text) => str(text).split(/(```[\s\S]*?(?:```|$)|`[^`\n]+`)/).map((p, i) => i % 2 ? p : p.replace(/(Mythos(?:AI)?[ \u00a0-]?)(Pebble|Spark|Bolt|Amber|Atlas)([ \u00a0])v?\d(?:\.\d)?(?![\d.]*\d)/gi, (m, a, f, sp) => a + f + sp + VERSIONS[f.toLowerCase()])).join("");
  function cleanReply(text, names) {
    let s = modelNames(text).replace(/<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)/gi, "");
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
    if (c.photo && gameWish(t)) return null; // Foto fürs Spiel, nicht bearbeiten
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
    if (o && o.computer) { const pc = pcPrompt(o.computer); if (pc) out.push(pc); }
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
  // ---------- Abnahme: ein zweiter, frischer Durchgang vergleicht den Auftrag mit echten Belegen ----------
  const AUTO_NOTE = /^(?:Werkzeug-Ergebnis|ARBEITSWEISE|Bevor du fertig|Es sind noch|Noch nicht fertig|Die Tests|Weiter: |Weiter mit Schritt|Zusammenfassung des bisherigen|Mythos Code wurde zwischendurch|\()/;
  /** Der Auftrag in den Worten des Nutzers: die letzten echten Nachrichten ohne automatische Hinweise. */
  function auditWish(history) {
    const own = (history || []).filter((m) => m.role === "user" && typeof m.content === "string" && !AUTO_NOTE.test(m.content)).map((m) => m.content.trim()).filter(Boolean);
    return own.slice(-4).map((t, i, l) => (l.length > 1 ? "[" + (i === l.length - 1 ? "neueste Nachricht" : "davor") + "] " : "") + t.slice(0, 4000)).join("\n\n");
  }
  /** Lohnt sich die Abnahme? Kleine Änderungen sollen schnell bleiben. lines = geschriebene oder geänderte Zeilen. */
  const auditNeeded = (wish, lines) => (lines || 0) >= 40 || (lines || 0) >= 8 && str(wish).length > 220;
  /** GitHub-Token aus einer Nachricht nehmen, bevor sie das Gerät verlässt → { text, token }. */
  function takeToken(text) {
    let token = "";
    const t = str(text).replace(/\b(?:github_pat_\w{30,}|gh[pousr]_\w{30,})\b/g, (m) => { token = token || m; return "(GitHub-Token, sicher gespeichert)"; });
    return { text: t, token };
  }
  // ---------- Unabhängiger Tester ----------
  // Wer selbst baut, prüft gern nur, was schon klappt. Deshalb schreibt ein frischer Durchgang die Prüffälle allein aus dem Auftrag.
  const TEST_DIR = ".mythos/pruefung/";
  const TEST_SYSTEM = "Du bist Tester. Du hast nichts gebaut und glaubst nichts: Du schreibst aus dem Auftrag echte Prüfungen, die Fehler finden. Du änderst nie den Code des Projekts.";
  /** Auftrag in kleine Pakete aus einzelnen Regeln teilen: Wer nur zwei, drei Sätze prüft, übersieht keinen. */
  function ruleUnits(wish) {
    const units = []; let head = "";
    for (const raw of str(wish).slice(0, 12000).split("\n")) {
      const line = raw.trim(); if (!line) continue;
      const top = /^(?:[-*•]|\d+[.)]|#+)\s/.test(line); if (top) head = line.slice(0, 90);
      const parts = line.replace(/(z|d|u|o)\.\s?(B|h|a|ä)\./gi, "$1.$2.").split(/(?<!\d\.)(?<=[.!?;])\s+(?=[\p{Lu}"„(])/u).filter((x) => x.trim().length > 3);
      parts.forEach((x, i) => units.push({ head: top && !i ? "" : head, text: x.trim() }));
    }
    return units;
  }
  function ruleParts(wish, max) {
    const units = ruleUnits(wish);
    const many = Math.max(1, Math.min(max || 10, Math.ceil(units.reduce((a, u) => a + u.text.length, 0) / 230))), size = units.reduce((a, u) => a + u.text.length, 0) / many, out = [];
    let cur = "", last = "";
    for (const u of units) { if (cur && cur.length >= size && out.length < many - 1) { out.push(cur.trim()); cur = ""; last = ""; } if (u.head && u.head !== last && !cur) cur += "(aus: " + u.head + ")\n"; last = u.head; cur += "- " + u.text.replace(/^[-*•]\s*/, "") + "\n"; }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  /** o = { wish, files: [{path,text}], list, part } → Auftrag an den Tester; part = nur diese Sätze prüfen */
  function testAsk(o) {
    let room = 22000;
    const files = (o.files || []).map((f) => { const t = str(f.text), n = Math.min(t.length, 8000, room); room -= n; return n > 300 || n === t.length ? "### " + f.path + "\n" + t.slice(0, n) + (n < t.length ? "\n…" : "") : "### " + f.path + " (nicht gezeigt)"; }).join("\n\n");
    if (o.part) return "GANZER AUFTRAG (zum Verstehen):\n" + str(o.wish).slice(0, 9000) + "\n\nCODE (nur, damit du Namen und Aufruf kennst; was richtig ist, steht allein im Auftrag):\n" + files +
      "\n\nDEIN TEIL. Um den Rest kümmern sich andere Tester, prüfe also NUR diese Sätze:\n" + o.part +
      "\n\nGeh jeden Satz einzeln durch, keiner wird ausgelassen. Schreib je Satz ganz knapp:\nSATZ: … | LEICHT FALSCH: So würde ein flüchtiger Programmierer ihn falsch umsetzen … | EINGABE: die kleinste Eingabe, bei der richtig und falsch verschiedene Ergebnisse liefern … | RECHNUNG: Schritt für Schritt nach dem Auftrag, auch mit den übrigen Regeln, die auf dieselbe Eingabe wirken … | ERGEBNIS: …\n\nDanach EIN JSON-Block:\n" +
      '```json\n{"module":"liste.js","cases":[["liste([3,1,2])[0]",1],["liste(null)","!"],["[1,2,5,6,9].every(n=>{const x=Array.from({length:n},(_,i)=>(i*7)%n),y=liste(x);return y.length===n&&y.every((v,i)=>!i||y[i-1]<=v)})",true]]}\n```\n' +
      "- Je Satz 2 bis 4 Fälle: der Fall, der den flüchtigen Fehler aufdeckt, und die Grenze (genau der Wert, eins darunter, eins darüber; vertauschte Rollen; mehrere gleichzeitig).\n" +
      "- Steht im Satz „jeder“, „genau einmal“, „höchstens“, „mindestens“, „nie“, „so wenige wie möglich“ oder „sortiert“, gilt er für ALLE Eingaben: Dann gehört ein Ausdruck wie der letzte im Beispiel dazu, der genau diese Eigenschaft für mehrere Größen nachrechnet (kleine, große, gerade, ungerade) und true ergibt.\n" +
      "- Ausdruck mit den exportierten Namen, dahinter der erwartete Wert; \"!\" heißt: muss einen Fehler werfen. Nimm aus großen Ergebnissen nur das Feld, um das es geht. In Ausdrücken einfache Anführungszeichen.\n" +
      "- Bist du bei einem Wert unsicher oder lässt der Auftrag ihn offen, lass den Fall weg. Keine Wortlaute von Meldungen, keine Dateien lesen. Geht es in deinem Teil nur um Aussehen, Bedienung oder andere Dateien, antworte nur mit KEINE.";
    return "AUFTRAG DES NUTZERS:\n" + str(o.wish).slice(0, 9000) + (o.list && o.list.length ? "\n\nDATEIEN IM PROJEKT:\n" + o.list.slice(0, 80).join("\n") : "") + "\n\nCODE (nur, damit du Namen und Aufruf kennst – was richtig ist, steht allein im Auftrag):\n" + files +
      "\n\nSchreibe jetzt die Prüffälle. Antworte NUR mit JSON-Blöcken in dieser Form, je Modul mit eigener Logik ein Block, höchstens fünf (Teile, die nicht passen, weglassen):\n" +
      '```json\n{"module":"rechner.js",\n "cases":[["rechne(\'1+2*3\')",7],["rechne(\'(1+2)*3\')",9],["rechne(\'\')","!"],["rechne(\'1/0\')","!position"]],\n "cmds":[["node zaehlen.js text.txt","12 Wörter"]],\n "page":"index.html","steps":[{"fill":"7*6","in":"Aufgabe"},{"key":"enter"},{"see":"42"},{"reload":true},{"see":"7*6"}]}\n```\n' +
      "- cases: Ausdruck mit den exportierten Namen aus module (.js oder .py), dahinter der erwartete Wert. \"!\" heißt: muss einen Fehler werfen, \"!name\": der Fehler hat zusätzlich diese Eigenschaft. 25 bis 40 Fälle: jeder genannte Punkt und jedes Beispiel aus dem Auftrag, Groß/Klein, Verschachtelung, Randfälle und JEDE genannte Fehlerart. Rechne jeden erwarteten Wert selbst sorgfältig nach; bist du unsicher, lass den Fall weg.\n" +
      "- cmds: Befehl zum Starten eines Programms und ein Text, der in der Ausgabe stehen muss (nur harmlose Befehle: node, python). Die eigenen Tests des Programmierers zählen nicht.\n" +
      "- steps: Bediene die Seite wie ein Nutzer: fill (in = Beschriftung oder Platzhalter des Feldes), key, click (sichtbarer Text), see/nosee, reload. Prüfe, was laut Auftrag passieren muss, auch Fehleranzeige und Speichern. Bei Spielen: Start klicken, Tasten, shot.\n" +
      "Prüfe nur, was der Auftrag wirklich verlangt, keine erfundenen Extras und keine genauen Wortlaute von Meldungen.";
  }
  const CASES_JS = `// Prüffälle aus dem Auftrag, ausgeführt von Mythos Code. Nicht ändern.
import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url"; import { execSync } from "node:child_process";
const P = /*PLAN*/; if (process.argv[2]) P.module = process.argv[2]; const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."); let ok = 0, n = 0;
const show = (v) => { try { return typeof v === "string" ? JSON.stringify(v) : typeof v === "object" && v ? JSON.stringify(v).slice(0, 160) : String(v); } catch { return String(v); } };
const same = (a, b) => typeof b === "number" ? typeof a === "number" && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)) : b && typeof b === "object" ? a && typeof a === "object" && Object.keys(b).every((k) => same(a[k], b[k])) && (!Array.isArray(b) || a.length === b.length) : a === b;
let runs = 0;
const line = (good, what, more) => { n++; if (good) ok++; console.log((good ? "✓ " : "✗ ") + what + (good ? "" : " → " + more)); };
if (P.cases.length) {
  let m = null; try { m = await import(pathToFileURL(path.join(root, P.module)).href); } catch (e) { console.log("✗ " + P.module + " lässt sich nicht laden: " + e.message); n++; }
  if (m) { const all = Object.assign({}, typeof m.default === "object" ? m.default : {}, m), names = Object.keys(all).filter((k) => /^[A-Za-z_$][\\w$]*$/.test(k) && k !== "default");
    if (typeof m.default === "function" && m.default.name && !names.includes(m.default.name)) { names.push(m.default.name); all[m.default.name] = m.default; }
    for (const [code, want, rule] of P.cases) { let v, err = null;
      if (rule) { runs = 0; try { v = await Function("__lauf", ...names, "return " + code)(() => { if (++runs > 3e6) throw new Error("zu viele Durchläufe"); }, ...names.map((k) => all[k]))(all); } catch (e) { console.log("· übersprungen: " + rule + " (" + (e && e.message) + ")"); continue; } line(v === "" || v == null || v === true, rule, "Gegenbeispiel: " + show(v).slice(0, 400)); continue; }
      try { v = await Function(...names, "return (" + code + ")")(...names.map((k) => all[k])); if (typeof v === "function" && !v.length && /^\\s*(?:async\\s*)?(?:\\(\\s*\\)\\s*=>|function)/.test(code)) v = await v(); } catch (e) { err = e; }
      if (typeof want === "string" && want[0] === "!") { const prop = want.slice(1).trim(); if (err instanceof ReferenceError && !names.length) line(false, code, "nichts exportiert"); else line(err instanceof Error && !(prop && err[prop] === undefined), code + " wirft Fehler" + (prop ? " mit " + prop : ""), !err ? "kein Fehler, sondern " + show(v) : !(err instanceof Error) ? "geworfen wurde kein Error-Objekt" : "Eigenschaft „" + prop + "“ fehlt"); }
      else line(!err && same(v, want), code + " = " + show(want), err ? "Fehler: " + (err && err.message || show(err)) : "bekommen: " + show(v)); } }
}
for (const [cmd, want] of P.cmds) { let out = ""; try { out = execSync(cmd, { cwd: root, timeout: 60000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { out = (e.stdout || "") + (e.stderr || "") + "\\nExit " + e.status; } line(out.toLowerCase().includes(String(want).toLowerCase()), cmd + " zeigt „" + want + "“", "Ausgabe: " + out.trim().slice(-300)); }
console.log("\\n" + ok + " von " + n + " Prüffällen bestanden");
`;
  const CASES_PY = `# Prüffälle aus dem Auftrag, ausgeführt von Mythos Code. Nicht ändern.
import json, os, sys, math, importlib.util
P = json.loads(r"""/*PLAN*/"""); P["module"] = sys.argv[1] if len(sys.argv) > 1 else P["module"]; root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")); os.chdir(root); sys.path.insert(0, os.path.dirname(os.path.join(root, P["module"]))); ok = n = 0
def same(a, b):
    if isinstance(b, bool) or b is None: return a is b or a == b
    if isinstance(b, (int, float)): return isinstance(a, (int, float)) and abs(a - b) <= 1e-6 * max(1, abs(b))
    return a == b or (isinstance(b, list) and list(a) == b)
try:
    sp = importlib.util.spec_from_file_location("pruefling", os.path.join(root, P["module"])); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
except BaseException as e: print("✗ " + P["module"] + " lässt sich nicht laden: " + repr(e)); sys.exit(1)
for code, want in P["cases"]:
    n += 1; v = err = None
    try: v = eval(code, dict(vars(m)))
    except Exception as e: err = e
    if isinstance(want, str) and want.startswith("!"): good = err is not None and (len(want) < 2 or hasattr(err, want[1:].strip())); more = "kein Fehler, sondern " + repr(v) if err is None else "Eigenschaft fehlt"; what = code + " wirft Fehler"
    else: good = err is None and same(v, want); more = "Fehler: " + repr(err) if err else "bekommen: " + repr(v)[:160]; what = code + " = " + repr(want)
    ok += good; print(("✓ " if good else "✗ ") + what + ("" if good else " → " + more))
print("\\n%d von %d Prüffällen bestanden" % (ok, n))
`;
  const insidePath = (p) => { p = str(p).replace(/\\/g, "/").replace(/^\.\//, ""); return p && /^(?!\/|[A-Za-z]:)[\w.@ ()äöüÄÖÜß/-]+$/.test(p) && !/(?:^|\/)\.\.(?:\/|$)/.test(p) ? p : ""; };
  /** Antwort des Testers → Werkzeug-Aufrufe. Das Prüfprogramm kommt von hier, vom Modell nur Fälle und Werte. dir = Projektordner. */
  // Regeln, die für ALLE Eingaben gelten, prüft kein einzelnes Beispiel: Dafür schreibt ein Tester einen kleinen Prüfer, der viele Größen durchgeht.
  const FOR_ALL = /(?<!\p{L})(?:jede[rsnm]?|alle[nr]?|genau|höchstens|mindestens|nie(?:mals)?|kein(?:e[rnms]?)?|immer|so wenig\p{L}*|möglichst|sortiert\p{L}*|eindeutig|egal|reihenfolge|(?:un)?gerade[rnms]?|each|every|all|always|never|at most|at least|exactly|unique|sorted|order)(?!\p{L})/iu;
  const allRules = (wish) => ruleUnits(wish).filter((u) => FOR_ALL.test(u.text) && u.text.length > 18 && !/\.html|handy|bildschirm|doppelklick|test\.\w+|browser/i.test(u.text)).slice(0, 10);
  function propAsk(o) {
    const files = (o.files || []).map((f) => "### " + f.path + "\n" + plainText(f.text).slice(0, 7000)).join("\n\n").slice(0, 16000);
    return "GANZER AUFTRAG (zum Verstehen):\n" + str(o.wish).slice(0, 9000) + "\n\nCODE (nur, damit du Namen und Aufruf kennst; er kann falsch sein):\n" + files + "\n\nDIE EINE REGEL, um die es geht" + (o.rule.head ? " (aus: " + o.rule.head + ")" : "") + ":\n" + o.rule.text +
      "\n\nSchreib einen kleinen Prüfer, der genau diese Regel an vielen Eingaben nachrechnet. So sieht einer für eine andere Aufgabe aus:\n" +
      "```js\n// MODUL: gruppen.js\nfunction pruefe({ gruppen }) {\n  for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 12]) {\n    const namen = Array.from({ length: n }, (_, i) => 'P' + i);\n    const g = gruppen(namen, 2);\n    for (const p of namen) {\n      const mal = g.flat().filter((x) => x === p).length;\n      if (mal !== 1) return 'Bei ' + n + ' Personen kommt ' + p + ' ' + mal + '-mal vor statt genau einmal';\n    }\n  }\n  return '';\n}\n```\n" +
      "- Gibt '' zurück, wenn alles stimmt, sonst EIN konkretes Gegenbeispiel mit Eingabe, bekommenem und richtigem Wert.\n- Baue die Eingaben in Schleifen: klein und groß, gerade und ungerade, vertauschte Rollen. Rechne den Sollwert im Prüfer selbst und einfach aus, ohne Code aus dem Projekt abzuschreiben.\n" +
      "- Nur diese Regel, wörtlich genommen; nur gültige Eingaben, außer die Regel handelt von ungültigen. Kein require, kein import, kein Zufall ohne feste Formel.\n- Lässt sich die Regel nicht mit den exportierten Funktionen prüfen (Aussehen, Bedienung, reine Beschreibung), antworte nur mit KEINE.\nAntworte nur mit dem Codeblock.";
  }
  /** Prüfer lesen → JSON-Block im Format von testPlan oder "" */
  function propRead(text, rule, module) {
    const code = codeOf(text).trim().replace(/;\s*$/, ""), mod = (/^\/\/\s*MODUL:\s*([\w./-]+)/m.exec(code) || [])[1], at = code.search(/(?:async\s+)?function\s+pruefe\s*\(/);
    if (at < 0 || code.length > 5000 || code.includes("```")) return "";
    const head = code.slice(0, at).replace(/^\s*\/\/.*$/gm, "").trim(); // Hilfsfunktionen davor bleiben erhalten
    const body = "(() => { " + head + "\n" + code.slice(at) + "\nreturn pruefe; })()";
    return "```json\n" + JSON.stringify({ module: module || mod, cases: [[guardLoops(body).replace(/MythosGame\.loop\(\);/g, "__lauf();"), "", rule.text.replace(/\s+/g, " ").slice(0, 160)]] }) + "\n```";
  }
  /** Meldet der Prüfer einen echten Verstoß, oder ist der Prüfer selbst falsch? */
  const propCheckAsk = (wish, c, found) => "AUFTRAG:\n" + str(wish).slice(0, 9000) + "\n\nREGEL: " + c[2] + "\n\nEin Kollege hat dafür diesen Prüfer geschrieben:\n```js\n" + str(c[0]).replace(/__lauf\(\);/g, "").slice(0, 5000) + "\n```\n\nEr meldet als Verstoß: " + found +
    "\n\nRechne nach: 1. Widerspricht genau dieses Gegenbeispiel der Regel wirklich, wenn man sie wörtlich nimmt? 2. Prüft der Code genau die Regel, nicht mehr und nichts Erfundenes, und rechnet er den Sollwert richtig aus? 3. Sind seine Eingaben laut Auftrag gültig?\nLetzte Zeile nur: ECHT (die Meldung ist ein echter Fehler im Programm) oder PRÜFER (der Prüfer ist falsch).";

  /** Gegenrechnung: Ein gescheiterter Prüffall kann selbst falsch sein. Unabhängige Durchgänge rechnen ihn nur aus dem Auftrag nach. */
  function recountAsk(wish, exprs) {
    return "AUFTRAG:\n" + str(wish).slice(0, 9000) + "\n\nStell dir vor, der Auftrag ist fehlerfrei umgesetzt. Welchen Wert liefert dann jeder dieser Ausdrücke?\n" + exprs.map((e, i) => i + 1 + ". " + e).join("\n") +
      "\n\nRechne jeden einzeln Schritt für Schritt nach und nenne dabei die Sätze des Auftrags, die gelten. Achte genau auf Bedingungen („auswärts“, „mindestens“, „nur“, „höchstens“) und auf die Reihenfolge der Ergebnisse. Prüft ein Ausdruck eine Eigenschaft, lies ihn wie ein Programmierer: Kommt bei richtiger Umsetzung wirklich true heraus?\nDanach als letzte Zeile NUR ein JSON-Array mit genau " + exprs.length + " Werten in dieser Reihenfolge, \"!\" für „wirft einen Fehler“, \"?\" wenn der Auftrag es offen lässt:\n```json\n[…]\n```";
  }
  function recountRead(text, n) {
    const all = str(text).match(/```(?:json)?\s*\[[\s\S]*?```/g) || [str(text).slice(str(text).lastIndexOf("\n["))];
    try { const x = looseJson(all[all.length - 1].replace(/^```(?:json)?\s*|```\s*$/g, "")); return Array.isArray(x) && x.length === n ? x : null; } catch { return null; }
  }
  const sameValue = (a, b) => (typeof b === "number" ? typeof a === "number" && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)) : typeof b === "string" && b[0] === "!" ? typeof a === "string" && a[0] === "!" : b && typeof b === "object" ? !!a && typeof a === "object" && (!Array.isArray(b) || a.length === b.length) && Object.keys(b).every((k) => sameValue(a[k], b[k])) : a === b);
  /** cases = gescheiterte [ausdruck, erwartet]; ask(text, i) → Antwort. → die Fälle, denen die Mehrheit zustimmt */
  async function recount(wish, cases, ask) {
    const packs = []; for (let i = 0; i < cases.length; i += 6) packs.push(cases.slice(i, i + 6));
    const keep = await Promise.all(packs.map(async (p) => {
      const votes = await new Promise((done) => {
        const got = []; let left = 3, late = 0; const end = () => { clearTimeout(late); done(got.slice()); };
        [0, 1, 2].forEach((i) => Promise.resolve().then(() => ask(recountAsk(wish, p.map((c) => c[0])), i)).then((t) => recountRead(t, p.length)).catch(() => null).then((v) => { if (v) got.push(v); if (!--left) return end(); if (got.length === 2 && !late) late = setTimeout(end, 12000); }));
      });
      return p.filter((c, k) => { const yes = votes.filter((v) => sameValue(v[k], c[1])).length; return !votes.length || yes >= 2 || (yes === 1 && votes.length === 1); });
    }));
    return keep.flat();
  }
  /** JSON, wie Modelle es wirklich schreiben: Kommas am Ende, Schlüssel ohne Anführungszeichen, Kommentare. */
  function looseJson(raw) {
    try { return JSON.parse(raw); } catch { /* gleich nachsichtiger */ }
    return JSON.parse(raw.replace(/"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)|,(\s*[\]}])/g, (m, a, k, c, e) => (k ? a + '"' + k + '"' + c : e !== undefined ? e : m[0] === "/" ? "" : m)));
  }
  /** Prüffälle einzeln einsammeln: ["ausdruck", wert] */
  function eachCase(raw) {
    const out = [], re = /\[\s*"(?:[^"\\\n]|\\.)*"\s*,/g; let m;
    while ((m = re.exec(raw)) && out.length < 80) {
      let depth = 0, i = m.index, inStr = false;
      for (; i < raw.length; i++) { const c = raw[i]; if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; } if (c === '"') inStr = true; else if (c === "[" || c === "{") depth++; else if ((c === "]" || c === "}") && --depth === 0) break; }
      if (i >= raw.length) continue;
      try { const x = looseJson(raw.slice(m.index, i + 1)); if (Array.isArray(x) && x.length === 2 && /[(.]/.test(x[0])) { out.push(x); re.lastIndex = i; } } catch { /* nächster */ }
    }
    return out;
  }
  function testPlan(text, dir) {
    const src = str(text), blocks = src.match(/```(?:json)?\s*([\s\S]*?)```/g) || [src.slice(src.indexOf("{"), src.lastIndexOf("}") + 1)], plans = [];
    for (const b of blocks) {
      const raw = b.replace(/^```(?:json|js|javascript)?\s*|```$/g, "");
      try { const x = looseJson(raw); for (const y of Array.isArray(x) ? x : [x]) if (y && typeof y === "object" && !Array.isArray(y)) plans.push(y); }
      catch { const mod = /"module"\s*:\s*"([^"]+)"/.exec(raw), cases = mod ? eachCase(raw) : []; if (cases.length) plans.push({ module: mod[1], cases }); } // Ein kaputter Fall kostet nicht alle anderen.
    }
    // Viele Tester, ein Modul: Fälle zusammenlegen, jeden Ausdruck nur einmal.
    for (let i = plans.length - 1; i > 0; i--) { const j = plans.findIndex((p) => p.module && p.module === plans[i].module); if (j < 0 || j === i || !Array.isArray(plans[i].cases)) continue; plans[j].cases = (plans[j].cases || []).concat(plans[i].cases); delete plans[i].cases; }
    const once = (list) => { const seen = {}; return list.filter((c) => (seen[c[0]] ? false : (seen[c[0]] = true))); };
    const base = dir && insidePath(dir) ? insidePath(dir).replace(/\/$/, "") + "/" : "", inDir = (x) => { x = insidePath(x); return x && base && x.indexOf(base) === 0 ? x.slice(base.length) : x; }, out = [], pages = []; let no = 0;
    for (const p of plans.slice(0, 6)) {
      const mod = inDir(p.module), cases = once((Array.isArray(p.cases) ? p.cases : []).filter((c) => Array.isArray(c) && (c.length === 2 || (c.length === 3 && typeof c[2] === "string")) && typeof c[0] === "string" && c[0].length < (c[2] ? 7000 : 600) && c[1] !== undefined && !/\b(?:module|exports|process|require|import|child_process|exec\w*|spawn\w*|unlink\w*|rm\w*Sync|os\.|subprocess|__import__|open)\b/.test(c[0]))).slice(0, 120);
      const cmds = (Array.isArray(p.cmds) ? p.cmds : []).filter((c) => Array.isArray(c) && typeof c[0] === "string" && /^(?:node|python3?|py|npm (?:test|run test)|npx (?:tsx|vitest run))(?:\s+[\w.@/=:,+-]+|\s+"[\w .,@/=:äöüÄÖÜß*+()-]*")*$/.test(c[0].trim()) && !/\s-(?:e|c|p)\b|--eval|\.\./.test(c[0]) && str(c[1]) && !/^(?:node|python3?|py)\s+\S*tests?\.\w+$/.test(c[0].trim())).map((c) => [c[0].trim(), str(c[1])]).slice(0, 8);
      const py = /\.py$/i.test(mod), use = mod && /\.(?:[cm]?js|py)$/i.test(mod) ? cases : [];
      const add = (ext, cmd, content, module) => { const file = base + TEST_DIR + "test" + (no++ ? no : "") + ext; out.push({ name: "write", path: file, content }, Object.assign({ name: "run", cmd: cmd + " " + file }, module ? { module: base + module, test: file } : {})); };
      if (py && use.length) add(".py", "python", CASES_PY.replace("/*PLAN*/", () => JSON.stringify({ module: mod, cases: use.filter((c) => !c[2]) }).replace(/"""/g, "")), mod);
      if (!py && use.length) add(".mjs", "node", CASES_JS.replace("/*PLAN*/", () => JSON.stringify({ module: mod, cases: use, cmds: [] })), mod);
      if (cmds.length) add(".mjs", "node", CASES_JS.replace("/*PLAN*/", () => JSON.stringify({ module: "", cases: [], cmds })));
      const page = inDir(p.page), steps = (Array.isArray(p.steps) ? p.steps : []).filter((x) => x && typeof x === "object" && !x.eval).slice(0, 25);
      if (page && steps.length && pages.length < 3) pages.push({ name: "check", url: base + page, steps });
    }
    return out.concat(pages);
  }

  // ---------- Wettbewerb ----------
  // Ein Modell schreibt dieselbe Datei mal fast fehlerfrei, mal unbrauchbar. Darum treten mehrere Fassungen gegen dieselben
  // unabhängigen Prüffälle an, und nur eine messbar bessere wird übernommen. Größere Modelle bekommen mehr Anläufe.
  const RIVALS = { pebble: 3, v1: 3, v2: 4, code11: 4, code15: 5 };
  const FIX_SYSTEM = "Du bist ein sehr sorgfältiger Softwareentwickler. Du antwortest nur mit dem vollständigen Inhalt der einen gefragten Datei in einem Codeblock, ohne Text davor oder danach.";
  const ANGLES = ["Schreib die Datei von Grund auf neu, klar aufgebaut: erst die Eingabe zerlegen, dann verarbeiten.", "Behebe die Ursachen in der vorhandenen Datei, alles Richtige bleibt.", "Geh vor dem Schreiben jede Regel des Auftrags einzeln durch und schreib die Datei dann neu.", "Schreib neu mit möglichst kleinen Funktionen, eine Regel je Funktion, und spiel jeden gescheiterten Fall im Kopf durch.", "Such zuerst die eine falsche Annahme, die mehrere Fehler auf einmal erklärt, und behebe sie."];
  const caseScore = (t) => { const good = (str(t).match(/^✓ /gm) || []).length, bad = str(t).match(/^✗ .*/gm) || []; return { ok: good, n: good + bad.length, bad }; };
  const codeOf = (t) => { const all = str(t).match(/```[^\n]*\n[\s\S]*?(?:\n```|$)/g) || []; return all.length ? all.sort((a, b) => b.length - a.length)[0].replace(/^```[^\n]*\n|\n```\s*$/g, "") + "\n" : /^\s*(?:<|import|export|const|let|function|def|class|\/[/*]|#|"use)/.test(str(t)) ? str(t) : ""; };
  const ONE_SYSTEM = "Du bist ein sehr sorgfältiger Softwareentwickler. Du behebst genau einen Fehler, ohne etwas anderes anzufassen. Erst kurz nachdenken, dann der vollständige Inhalt der Datei in einem Codeblock.";
  const ONE_ANGLES = ["", "Such dabei nicht nach einer trickreichen Formel, wenn einfaches Rechnen reicht: Baue das Ergebnis Schritt für Schritt auf, zähl nach jedem Schritt mit und wähle jeweils die Möglichkeit, die der Regel am nächsten kommt.", "Wenn die Regel für jede Größe gelten muss: Erzeuge erst ein Ergebnis, miss dann im Code nach, wo es die Regel verletzt, und bessere so lange einzelne Stellen nach (tauschen, verschieben), bis es stimmt.", "Prüfe, ob vor der falschen Stelle schon etwas Falsches ankommt: vertauschte Rollen, Vergleich mit <= statt <, eine Bedingung zu früh oder zu spät."];
  /** Reparatur: ein einziger Fehler je Schreiber. bad = "✗ …", rule = Prüfer-Code dazu */
  function oneAsk(o, bad, check, i) {
    return "AUFTRAG DES NUTZERS:\n" + str(o.wish).slice(0, 9000) + "\n\nDATEI " + o.path + ":\n```\n" + str(o.code).slice(0, 30000) + "\n```\n\nDER EINE FEHLER:\n" + str(bad).slice(0, 1200) + (check ? "\n\nSo wird er geprüft:\n```js\n" + str(check).replace(/__lauf\(\);/g, "").slice(0, 4000) + "\n```" : "") +
      "\n\n1. Denk zuerst in höchstens 12 kurzen Zeilen nach: Spiel genau dieses Beispiel mit echten Werten durch die Datei durch. In welcher Zeile entsteht der falsche Wert, und was verlangt der Auftrag dort?\n" +
      "2. Behebe nur diese Stelle. Alles andere bleibt Zeichen für Zeichen gleich, auch Namen, Exporte und Fehlermeldungen.\n3. Spiel das Beispiel mit der neuen Fassung noch einmal durch, dazu eine kleinere und eine größere Eingabe.\n" + (ONE_ANGLES[i % ONE_ANGLES.length] ? "Hinweis: " + ONE_ANGLES[i % ONE_ANGLES.length] + "\n" : "") +
      "Kein Fall wird fest eingebaut. Zum Schluss der vollständige Inhalt von " + o.path + " in EINEM Codeblock.";
  }
  /** Auf mehrere Antworten warten, aber nicht auf einen Nachzügler: Ist die Hälfte da, bekommen die übrigen noch `extra` ms. */
  const soon = (jobs, extra) => new Promise((done) => {
    const got = jobs.map(() => ""); let have = 0, left = jobs.length, late = 0; const end = () => { clearTimeout(late); done(got.slice()); }; if (!left) return end();
    jobs.forEach((j, i) => Promise.resolve(j).catch(() => "").then((t) => { got[i] = str(t); if (t) have++; if (!--left) return end(); if (have * 2 >= jobs.length && !late) late = setTimeout(end, extra); }));
  });
  const casesOf = (write) => { const m = /const P = (\{.*?\}); if |json\.loads\(r"""(\{.*?\})"""\)/s.exec(str(write && write.content)); try { return m ? JSON.parse(m[1] || m[2]).cases || [] : []; } catch { return []; } };
  function fixAsk(o, i) {
    let room = 16000; const others = (o.files || []).filter((f) => f.path !== o.path).map((f) => { const t = str(f.text).slice(0, Math.min(5000, room)); room -= t.length; return t ? "### " + f.path + "\n" + t : ""; }).filter(Boolean).join("\n\n");
    return "AUFTRAG DES NUTZERS:\n" + str(o.wish).slice(0, 9000) + (others ? "\n\nANDERE DATEIEN (nicht ändern, sie benutzen deine Datei):\n" + others : "") + "\n\nJETZIGE FASSUNG von " + o.path + ":\n```\n" + str(o.code).slice(0, 30000) + "\n```\n\nPRÜFFÄLLE, die damit scheitern:\n" + o.bad.slice(0, 40).join("\n").slice(0, 6000) +
      "\n\n" + ANGLES[i % ANGLES.length] + "\nAntworte mit dem vollständigen Inhalt von " + o.path + ". Exportiere genau die Namen, die Auftrag, Prüffälle und andere Dateien verwenden. Kein Fall wird fest eingebaut. Widerspricht ein Prüffall klar dem Auftrag, gilt der Auftrag.";
  }
  /** o = { wish, files, list, dir, ask(system, text, i), page(text) } → Prüf-Aufrufe wie testPlan: je Regelpaket ein Tester, dazu einer, der Seite und Befehle bedient. */
  async function proofCalls(o) {
    const parts = ruleParts(o.wish), logic = (o.files || []).some((f) => /\.(?:[cm]?js|py)$/i.test(f.path) && !/(?:^|[\\/])(?:tests?|spec)?[\w-]*\.?(?:test|spec)\.\w+$/i.test(f.path)), jobs = [];
    const files = (o.files || []).map((f) => ({ path: f.path, text: plainText(f.text) }));
    jobs.push(() => o.ask(TEST_SYSTEM, testAsk({ wish: o.wish, files, list: o.list }), 1));
    if (logic && parts.length > 1) parts.forEach((part, i) => jobs.push(() => o.ask(TEST_SYSTEM, testAsk({ wish: o.wish, files, part }), i)));
    const rules = logic && parts.length > 1 ? allRules(o.wish) : [], mods = files.filter((f) => /\.[cm]?js$/i.test(f.path) && !/test|spec/i.test(f.path)), first = jobs.length;
    if (mods.length) rules.forEach((rule, i) => jobs.push(async () => propRead(await o.ask(TEST_SYSTEM, propAsk({ wish: o.wish, files: mods, rule }), i), rule, mods.length === 1 ? mods[0].path : "")));
    const texts = await inTurn(jobs, 6), all = testPlan(texts.slice(first).concat(texts.slice(1, first), texts[0]).join("\n\n"), o.dir);
    return all;
  }
  /** Höchstens `max` Aufträge gleichzeitig; ein gescheiterter liefert "". */
  async function inTurn(jobs, max) {
    const out = jobs.map(() => ""); let at = 0;
    await Promise.all(Array.from({ length: Math.min(max, jobs.length) }, async () => { while (at < jobs.length) { const i = at++; try { out[i] = str(await jobs[i]()); } catch { /* bleibt leer */ } } }));
    return out;
  }
  /** Ausgabe von read ohne Kopfzeile und Zeilennummern. */
  const plainText = (t) => { t = str(t); return /^### [^\n]*\(Zeilen \d+–\d+ von \d+\)\n/.test(t) ? t.replace(/^[^\n]*\n/, "").replace(/\n…\[weiter mit [^\n]*$/, "").replace(/^ *\d+\| ?/gm, "") : t; };
  /** Gescheiterte Prüffälle nachrechnen lassen und falsche aus der Prüfdatei nehmen. write = { path, content } der Prüfdatei. → neuer Bericht oder "" */
  async function sift(o, write, report) {
    const bad = caseScore(report).bad, m = /const P = (\{.*?\}); if |json\.loads\(r"""(\{.*?\})"""\)/s.exec(str(write && write.content)); if (!m || !bad.length) return "";
    let plan; try { plan = JSON.parse(m[1] || m[2]); } catch { return ""; }
    const failed = (plan.cases || []).filter((c) => bad.some((b) => b.indexOf("✗ " + (c[2] || c[0])) === 0)); if (!failed.length || failed.length > 40) return "";
    const calc = (text, i) => o.ask("Du rechnest sehr sorgfältig nach. Du glaubst nichts, was nicht im Auftrag steht.", text, i), props = failed.filter((c) => c[2]);
    const [plain, real] = await Promise.all([recount(o.wish, failed.filter((c) => !c[2]), calc), Promise.all(props.map(async (c) => {
      const found = (bad.find((b) => b.indexOf("✗ " + c[2]) === 0) || "").split("→ ").pop(), votes = (await soon([0, 1, 2].map((i) => calc(propCheckAsk(o.wish, c, found), i)), 12000)).map((t) => (/(ECHT|PRÜFER)[^\p{L}]*$/u.exec(str(t).trim()) || [])[1]).filter(Boolean);
      return votes.filter((v) => v === "PRÜFER").length * 2 > votes.length ? null : c; // Ohne Antwort bleibt der Fall: Schweigen beweist nichts.
    }))]);
    const keep = plain.concat(real.filter(Boolean)), gone = failed.filter((c) => keep.indexOf(c) < 0);
    if (!gone.length || o.stopped()) return "";
    plan.cases = plan.cases.filter((c) => gone.indexOf(c) < 0);
    write.content = write.content.replace(m[1] || m[2], () => JSON.stringify(plan));
    await o.tool({ name: "write", path: write.path, content: write.content });
    o.say((gone.length === 1 ? "Ein Prüffall war selbst falsch" : gone.length + " Prüffälle waren selbst falsch") + ", das ergab die Gegenrechnung. " + (gone.length === 1 ? "Er fliegt raus." : "Sie fliegen raus."));
    return str(await o.tool(o.call));
  }
  /** o = { call: run-Aufruf mit module/test, wish, files, model, ask(system, text, i), tool(t), say(text), stopped() } → Ausgabe der Prüfung mit der besten Fassung. */
  async function contest(o) {
    let report = str(await o.tool(o.call)); report = (await sift(o, o.write, report).catch(() => "")) || report; let best = caseScore(report); const path = o.call.module, file = (o.files || []).find((f) => f.path === path), name = path.split("/").pop();
    const many = RIVALS[str(o.model).split(":")[0]] || 3; let code = file ? plainText(file.text) : "", stale = 0;
    const plan = casesOf(o.write), checkOf = (b) => (plan.find((c) => c[2] && b.indexOf("✗ " + c[2]) === 0) || [])[0];
    for (let round = 0; round < 6 && best.bad.length && stale < 2 && !o.stopped(); round++) {
      o.say(best.n > 1 ? best.ok + " von " + best.n + " unabhängigen Prüffällen stimmen. " + many + " Versuche beheben gleichzeitig die übrigen Fehler in " + name + ", der beste gewinnt." : name + " läuft in der unabhängigen Prüfung noch nicht. Ich lasse " + many + " neue Fassungen gegeneinander antreten.");
      // Fast fertig: jeder Schreiber bekommt genau einen Fehler. Noch viel kaputt: ganze Fassungen gegeneinander.
      const few = best.ok * 3 >= best.n * 2 && best.bad.length <= 12, todo = best.bad.slice().sort((a, b) => !!checkOf(b) - !!checkOf(a));
      const texts = await soon(Array.from({ length: many }, (_, i) => { const b = todo[(i + round * many) % todo.length]; return few ? o.ask(ONE_SYSTEM, oneAsk({ wish: o.wish, path, code }, b, checkOf(b), Math.floor((i + round * many) / todo.length)), i) : o.ask(FIX_SYSTEM, fixAsk({ wish: o.wish, files: o.files, path, code, bad: best.bad }, i + round), i); }), 25000);
      const versions = texts.map(codeOf).filter((t) => t.trim().length > 60); if (o.stopped()) break; if (!versions.length) { stale++; continue; }
      let r = []; try { r = JSON.parse(str(await o.tool({ name: "versuche", test: o.call.test, module: path, versions }))); } catch { break; }
      let win = -1, top = best; r.forEach((x, i) => { const c = caseScore(x); if (c.ok > top.ok || (c.ok === top.ok && c.ok && c.bad.length < top.bad.length)) { top = c; win = i; } });
      if (win < 0) { stale++; o.say("Keine der " + versions.length + " Fassungen ist besser (" + r.map((x) => caseScore(x).ok).join(", ") + " richtig). Die bisherige bleibt."); continue; }
      stale = 0; best = top; code = versions[win]; report = r[win]; if (file) file.text = code;
      await o.tool({ name: "write", path, content: code });
      o.say("Ergebnis: " + r.map((x) => caseScore(x).ok).join(", ") + " richtig. Fassung " + (win + 1) + " schafft " + best.ok + " von " + best.n + ", die übernehme ich.");
    }
    return report;
  }

  // ---------- Schneller erster Buchstabe ----------
  /** Wie fetch auf eine Server-Antwort, aber: Kommt nach `wait` ms kein Wort (nur Lebenszeichen), startet dieselbe Frage auf dem anderen Weg. Die erste mit Text gewinnt. */
  const strained = {}; // Modell → bis wann seine Anbieter als überlastet gelten
  /** Ehrlich sagen, wer gerade arbeitet: einmal beim Wechsel, einmal zurück. told = steht der Wechsel schon da? */
  function lightNote(name, isLight, told) {
    const n = str(name).replace(/^Mythos\s+/i, "") || "Das gewählte Modell";
    if (isLight && !told) return n + " antwortet gerade nicht. Damit es weitergeht, arbeite ich so lange mit Pebble und wechsle zurück, sobald " + n + " wieder da ist.";
    return !isLight && told ? n + " ist wieder da und übernimmt." : "";
  }
  /** Was antwortet, wenn das gewählte Modell gerade nicht antwortet: Pebble hat eigene, schnelle Anbieter. */
  const lightBody = (b) => (/^pebble/.test(str(b.model)) || !b.model ? null : Object.assign({}, b, { model: "pebble", effort: "low" }));
  function openStream(url, init, body, o) {
    const opt = o || {}, wait = opt.wait || 12000, other = (b) => Object.assign({}, b, { route: b.route === "alt" ? undefined : "alt" }), light = lightBody(body);
    const weak = light && (strained[body.model] || 0) > Date.now(), tries = weak ? [light, other(light), body] : [body, other(body)].concat(light ? [light, other(light)] : []);
    return new Promise((resolve, reject) => {
      const runs = []; let done = false, timer = 0, lost = 0;
      const end = (keep) => { done = true; clearTimeout(timer); runs.forEach((r) => { if (r !== keep) r.ctl.abort(); }); };
      const next = () => { clearTimeout(timer); if (done || runs.length >= tries.length) return; const b = tries[runs.length], r = { ctl: new AbortController(), light: !!light && b.model === light.model }; runs.push(r); start(r, b); if (runs.length < tries.length) timer = setTimeout(next, /^pebble/.test(str(b.model)) && !opt.calm ? Math.min(wait, 7000) : wait); }; // Pebble antwortet sonst in 4 bis 6 s: Wer länger schweigt, bekommt früher Konkurrenz.
      const lose = (e) => { if (done) return; lost++; if (e.status === 529 && !weak) while (runs.length < tries.length && !(light && tries[runs.length].model === light.model)) tries.splice(runs.length, 1); // Überlastet: gleich zum anderen Modell, nicht noch einmal zum selben.
        if (runs.length < tries.length) return next(); if (lost < runs.length) return; end(); reject(e); };
      const start = async (r, b) => {
        try {
          const res = await fetch(url, Object.assign({}, init, { signal: r.ctl.signal, body: JSON.stringify(b) }));
          if (!res.ok) { if (done) return; if (res.status < 500) { end(r); return resolve(res); } const j = await res.json().catch(() => ({})), e = new Error((j.error && j.error.message) || "HTTP " + res.status); e.status = res.status; return lose(e); }
          const rd = res.body.getReader(), dec = new TextDecoder(), kept = []; let seen = "";
          for (;;) {
            const x = await rd.read(); if (done) return rd.cancel().catch(() => {}); if (x.done) return lose(new Error("Leere Antwort"));
            kept.push(x.value); seen += dec.decode(x.value, { stream: true });
            if (/"type":\s*"error"/.test(seen)) { const m = seen.match(/"message":\s*"([^"]*)"/), e = new Error((m && m[1]) || "Überlastet"); e.status = 529; rd.cancel().catch(() => {}); return lose(e); }
            if (/"text_delta"/.test(seen)) break;
          }
          end(r); if (light) { if (r.light) { if (!weak) strained[body.model] = Date.now() + 180000; } else delete strained[body.model]; if (opt.onLight) opt.onLight(r.light); }
          resolve({ ok: true, status: res.status, body: { getReader: () => ({ read: () => (kept.length ? Promise.resolve({ done: false, value: kept.shift() }) : rd.read()), cancel: () => { r.ctl.abort(); return Promise.resolve(); } }) } });
        } catch (e) { lose(e); }
      };
      if (opt.signal) { const stop = () => { const was = done; end(); if (!was) reject(new Error("Gestoppt")); }; if (opt.signal.aborted) return stop(); opt.signal.addEventListener("abort", stop); }
      next();
    });
  }
  /** Eine Frage, eine Antwort, ohne Verlauf und Anzeige (für Wettbewerb und Prüfung). */
  /** Eine Frage, eine ganze Antwort: Bricht sie ab, wird an derselben Stelle weitergeschrieben. */
  // Zu viele gleichzeitige Fragen überlasten die freien Anbieter, dann scheitern alle. Klappt es, kommt langsam eine Spur dazu (höchstens 5), klemmt es, fällt eine weg.
  let lanes = 3, busy = 0; const queue = [];
  async function lane(work, signal) {
    while (busy >= Math.floor(lanes)) await new Promise((go) => queue.push(go));
    busy++; try { if (signal && signal.aborted) throw new Error("Gestoppt"); const r = await work(); lanes = Math.min(5, lanes + .25); return r; } catch (e) { if (!(e && e.status && e.status < 500) && !(signal && signal.aborted)) lanes = Math.max(1, lanes - 1); throw e; } finally { busy--; for (let k = Math.floor(lanes) - busy; k > 0 && queue.length; k--) queue.shift()(); }
  }
  const nap = (ms, signal) => new Promise((go) => { const t = setTimeout(go, ms); if (signal) signal.addEventListener("abort", () => { clearTimeout(t); go(); }, { once: true }); });
  async function oneShot(url, init, body, o) {
    for (let tries = 0; ; tries++) {
      try { return await lane(() => wholeShot(url, init, body, o), o && o.signal); } catch (e) {
        if (tries >= 4 || (o && o.signal && o.signal.aborted) || (e && e.status && e.status < 500 && e.status !== 429)) throw e; // Anmeldung oder Kontingent: Wiederholen hilft nicht.
        await nap((o && o.rest) || 3000 * (tries + 1), o && o.signal);
      }
    }
  }
  async function wholeShot(url, init, body, o) {
    let got = "";
    for (let leg = 0; ; leg++) {
      const messages = got ? body.messages.concat([{ role: "assistant", content: got }, { role: "user", content: CONTINUE }]) : body.messages;
      const r = await shotOnce(url, init, Object.assign({}, body, { messages }), o); got = joinCut(got, r.text);
      if (r.end && !cutOff(got) && fences(got) % 2 === 0) return got;
      if (leg >= 3 || (o && o.signal && o.signal.aborted)) { if (cutOff(got)) throw new Error("Antwort unterbrochen"); return got; }
      if (got.length < 80) got = "";
    }
  }
  async function shotOnce(url, init, body, o) {
    // Pebble meldet sich sonst nach 4 bis 20 s. Nach 30 s Stille lohnt das Warten nicht mehr: abbrechen, neu anstellen.
    const own = new AbortController(), outer = o && o.signal, late = setTimeout(() => own.abort(), (o && o.first) || 30000), stop = () => own.abort(); if (outer) { if (outer.aborted) own.abort(); outer.addEventListener("abort", stop, { once: true }); }
    let res; try { res = await openStream(url, init, Object.assign({ stream: true }, body), Object.assign({}, o, { signal: own.signal, calm: true })); } finally { clearTimeout(late); }
    if (!res.ok) throw Object.assign(new Error("HTTP " + res.status), { status: res.status });
    const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "", out = "", end = false, timer = 0;
    // Stockt eine laufende Antwort 25 s, geht es mit einer neuen Anfrage an derselben Stelle weiter.
    const next = () => new Promise((ok, no) => { clearTimeout(timer); timer = setTimeout(() => { rd.cancel().catch(() => {}); ok({ done: true }); }, 25000); rd.read().then(ok, no); });
    try {
      for (;;) { const x = await next(); if (x.done) break; buf += dec.decode(x.value, { stream: true }); let i;
        while ((i = buf.indexOf("\n")) !== -1) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith("data:")) continue; let p; try { p = JSON.parse(l.slice(5)); } catch { continue; } if (p.delta && p.delta.text) out += p.delta.text; if (p.type === "message_stop") end = true; if (p.usage && p.usage.measured && o && o.usage) o.usage(p.usage); }
        const good = runaway(out); if (good != null) { rd.cancel().catch(() => {}); return { text: good, end: true }; } }
    } catch (e) { if (!out) throw e; } finally { clearTimeout(timer); }
    return { text: out, end };
  }
  const AUDIT_SYSTEM = "Antworte auf Deutsch. Du nimmst die Arbeit eines Programmierers ab, wie ein strenger, fairer Kollege. Du nutzt keine Werkzeuge und schreibst keinen Code, du vergleichst nur: Auftrag gegen Code und gegen echte Ergebnisse.";
  /** o = { wish, answer, files: [{path, text}], evidence: [text], open: [offene Punkte der letzten Abnahme] } */
  function auditAsk(o) {
    let room = 26000;
    const files = (o.files || []).map((f) => {
      const max = Math.min(9000, room), t = str(f.text); if (max < 400) return "### " + f.path + " (" + t.split("\n").length + " Zeilen, hier nicht gezeigt)";
      const cut = t.length <= max ? t : t.slice(0, Math.floor(max * .65)) + "\n…[" + (t.length - max) + " Zeichen ausgelassen]…\n" + t.slice(-Math.floor(max * .35));
      room -= cut.length; return "### " + f.path + " (" + t.split("\n").length + " Zeilen)\n" + cut;
    }).join("\n\n");
    return "AUFTRAG DES NUTZERS:\n" + str(o.wish).slice(0, 9000) + "\n\nWAS WIRKLICH AUSGEFÜHRT WURDE (Werkzeuge und ihre echten Ergebnisse, neueste zuletzt):\n" + ((o.evidence || []).join("\n\n") || "(nichts)").slice(-11000) +
      (o.proof ? "\n\nUNABHÄNGIGE PRÜFUNG, gerade eben ausgeführt (zählt mehr als alles davor):\n" + str(o.proof).slice(-9000) + "\nEin ✗ hier heißt NEIN – außer der Prüffall selbst widerspricht dem Auftrag, dann ignoriere ihn." : "") +
      (o.list && o.list.length ? "\n\nALLE DATEIEN IM PROJEKT (was hier fehlt, gibt es nicht):\n" + o.list.slice(0, 120).join("\n") : "") + "\n\nINHALT DER GEÄNDERTEN DATEIEN:\n" + (files || "(keine)") + "\n\nABSCHLUSSANTWORT DES PROGRAMMIERERS (nur Behauptungen, kein Beleg):\n" + str(o.answer).slice(0, 3000) +
      (o.open && o.open.length ? "\n\nBei der letzten Abnahme fehlte: " + o.open.map((x) => x.what + " (" + x.why + ")").join("; ") : "") +
      "\n\nSo gehst du vor:\n1. Zerlege den Auftrag in jeden einzelnen Punkt, den der Nutzer ausdrücklich verlangt, auch das Wie („komplett selbst“, „ehrlich messen“, „sofort“). Nichts dazuerfinden, keine Geschmacksfragen, keine Extras.\n" +
      "2. Lies die Dateien wirklich: Passt der Inhalt zu dem, was die Antwort behauptet? Ein Punkt ist nur JA, wenn er im Code steht UND ein echtes Ergebnis zeigt, dass er funktioniert (reine Texte und Aussehen: Code reicht).\n" +
      "3. Immer NEIN: Platzhalter und Attrappen, lächerlich kleine oder nur vervielfachte Beispieldaten, wo echte gebraucht werden, Prüfungen, die nichts prüfen, Messwerte und Erfolgsmeldungen, die fest im Code stehen statt berechnet zu werden (print(\"Genauigkeit 92 %\")), behauptete Ergebnisse ohne Beleg, genannte Dateien, die es nicht gibt, ein angeblich laufender Server ohne Start, und alles, was die Antwort unter „Offen“ dem Nutzer überlässt, obwohl der Programmierer es selbst tun kann.\n" +
      "4. Kann der Punkt hier nicht geprüft werden (z. B. fehlendes Gerät oder Konto des Nutzers) und steht das ehrlich in der Antwort: JA.\n\n" +
      "Antworte NUR mit einer Zeile je Punkt, genau in dieser Form:\nJA | Punkt | Beleg\nNEIN | Punkt | was genau fehlt und mit welchem Schritt es bewiesen wäre";
  }
  /** Antwort der Abnahme lesen → { yes, open: [{what, why}] } oder null, wenn sie unbrauchbar ist. */
  function auditRead(text) {
    const open = []; let yes = 0;
    str(text).split("\n").forEach((l) => {
      const m = /^[\s>*\-#\d.)`|]*(JA|NEIN|YES|NO)\b[*`\s]*[|:–-]\s*(.+)$/i.exec(l); if (!m) return;
      if (/^(?:JA|YES)$/i.test(m[1])) { yes++; return; }
      const [what, ...why] = m[2].split("|").map((x) => x.replace(/\*\*|`/g, "").trim());
      if (what && open.length < 12) open.push({ what: what.slice(0, 200), why: why.join(" ").trim().slice(0, 400) });
    });
    return yes || open.length ? { yes, open } : null;
  }
  /** Auftrag an Mythos, die offenen Punkte wirklich zu erledigen. */
  function auditTask(r, proof) {
    const bad = str(proof).split("\n").filter((l) => /✗/.test(l)).slice(0, 30).join("\n").slice(0, 3500);
    return "Bevor du fertig bist: Eine unabhängige Abnahme hat deinen Stand mit dem Auftrag verglichen. " + r.yes + " Punkte passen, das fehlt noch:\n" +
      r.open.map((x, i) => (i + 1) + ". " + x.what + (x.why ? " – " + x.why : "")).join("\n") +
      (bad ? "\n\nFehlgeschlagene Prüffälle (Tester, liegt in " + TEST_DIR + ", du kannst sie selbst neu starten; ändere sie nicht):\n" + bad : "") +
      "\n\nErledige das jetzt selbst, Punkt für Punkt, mit Werkzeugen. Nicht beschreiben und nichts dem Nutzer überlassen. Beweise jeden Punkt mit einem echten Ergebnis (ausführen, messen, check mit steps). Ist ein Punkt schon erfüllt, zeig den Beleg. Schreib danach die Abschlussantwort neu, ohne diese Abnahme zu erwähnen, mit echten Zahlen aus den Ergebnissen.";
  }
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

  // ---------- Spiele: Mythos schreibt nur Regeln und Inhalt, die fertige Engine (gamekit.js) macht den Rest ----------
  // Im HTML steht nur <script src="mythos-spiel.js"></script>. Vorschau, Kopieren, Laden und Teilen setzen die Engine ein,
  // Mythos Code legt sie als Datei daneben. So sind auch Spiele kleiner Modelle vollständig, schnell da und spielbar.
  const GAME_FILE = "mythos-spiel.js";
  const GAME_TAG = /<script\b[^>]*\bsrc\s*=\s*["'][^"']*mythos-spiel\.js[^"']*["'][^>]*>\s*<\/script>/i;
  const GAME_NOT = /minecraft|roblox|unity|unreal|godot|pygame|python|\bjava\b|discord|plugin|datapack|blender|scratch\b|party-?spiel|imposter|wer bin ich|trinkspiel|brettspiel zum|\b(?:text|aufsatz|geschichte|gedicht|referat|artikel|liste|tipps|bild|foto|logo|video|song)s?\b.{0,24}(?:über|von|vom|für|zu)\b/i;
  const GAME_WORD = rx("(?:" + L + "(?:mini|browser|handy|arcade|renn|kampf|lern|puzzle|snake|horror|shooter|weltraum|fu(?:ß|ss)ball|tennis|basketball|tabellen-?quiz|quiz|reaktions|geschicklichkeits|2d|3d)?-?(?:spiel|game)(?:e|s|chen)?" + R +
    "|snake|tetris|pong|flappy|breakout|pac-?man|space ?invaders|asteroids|tower ?defen[cs]e|jump.{0,3}n.{0,3}run|platt?former|endless ?runner|roguelike|battle ?royale|ego-?shooter|\\bshooter|fortnite|mario|doom|geometry ?dash|subway ?surfer|crossy ?road|tycoon|idle ?game|clicker|minesweeper|memory|sudoku|2048|schach|rennspiel|autorennen|vampire ?survivors)");
  const GAME_ACT = /elfmeterschie|freisto(?:ß|ss)|flug-?simulat|stra(?:ß|ss)enrennen|kampf-?jet|luftkampf|slalom|street ?rac|snowboard/i;
  const GAME_DO = rx(L + "(?:bau|mach|erstell|programmier|entwickl|schreib|cod|generier|zauber|build|make|create|write|will|möchte|brauch|gib|hätte|klon|clone|kopier|nachbau|wie|cool|geil)");
  // ---------- Musik (musikkit.js rechnet auf dem Gerät) ----------
  const SONG = "(?:song|lied|track|beat|banger|musik(?:stück)?|melodie|instrumental|soundtrack|(?:titel|hintergrund|spiel|intro|lern|chill|film)-?musik|jingle|loop|music|tune|instrumental)";
  const STYLE = "(?:edm|house|deep house|techno|trance|future bass|dubstep|drum ?(?:and|n|&) ?bass|dnb|phonk|trap|drill|lo-?fi|pop|synth-?wave|rock|ambient|jazz|reggaeton|afro-?beats?|funk|8-?bit|chiptune|orchester|klavier|piano|hip-?hop|epic|cinematic)";
  const SONG_MAKE = rx("(?:" + L + "(?:mach|erstell|generier|komponier|produzier|erzeug|bau|bastel|create|make|compose|produce|generate)\\p{L}*" + R + "|" + L + "(?:ich )?(?:will|möchte|brauch(?:e)?|hätte gern(?:e)?|want|need)" + R + ")[^.?!\\n]{0,70}?(?:" + L + "(?:\\p{L}+-)?" + SONG + "s?" + R + "|" + L + STYLE + "(?:-| )?(?:" + SONG + ")?" + R + "$)");
  const SONG_NOT = rx(L + "(?:songtext|liedtext|lyrics|text (?:für|zu|über)|playlist|liste|cover|video|app|website|webseite|spiel|game|code|noten|akkorde|tabs|quiz|erkenn\\p{L}*|youtube|spotify|lauter|leiser|zusammenfass\\p{L}*|übersetz\\p{L}*|datei|skript|programm|poster|bild|logo)" + R + "|musik (?:an|aus)(?!\\p{L})");
  const SONG_AGAIN = /^\s*(?:bitte\s+|jetzt\s+|und\s+|mach\s+(?:es|ihn|den|das|ihm)?\s*)*(?:noch\s?(?:mal|einmal|einen|eins)|neue version|andere version|anders|(?:viel |etwas |ein bisschen |noch )?(?:schneller|langsamer|dunkler|düsterer|fröhlicher|härter|ruhiger|trauriger|epischer|länger|kürzer|heller)|als\s+\S+|in\s+\S+[- ]?(?:moll|dur)|ohne\s+\S+|mit\s+\d+\s*bpm|\d+\s*(?:sekunden|minuten?|bpm)|again|faster|slower|darker|longer|shorter)\b/i;
  /** Musik-Wunsch? → { prompt } (help: nur „/music“). last = die letzte Antwort war ein Song, dann gehen auch „schneller“ oder „als Techno“ (Engine: spec(…, { from })). */
  function musicWish(text, last) {
    const t = str(text).trim(), cmd = /^\/(?:music|musik|song|beat)(?![\p{L}\d])\s*([\s\S]*)$/iu.exec(t);
    if (cmd) return cmd[1].trim() ? { prompt: cmd[1].trim().slice(0, 400), command: true } : { help: true, command: true };
    if (!t || t.length > 400 || t.startsWith("/")) return null;
    if (last && t.length < 70 && SONG_AGAIN.test(t)) return { prompt: t, again: true };
    if (/^\s*(?:wie|was|wer|wo|welche\p{L}*|warum|kennst|how|what|which)(?!\p{L})/iu.test(t) || !SONG_MAKE.test(t) || (SONG_NOT.test(t) && !/(?:musik|song|beat|track|soundtrack|melodie)\p{L}*\s+(?:für|zu|for)\s+(?:mein|das|ein|den|dies|my|a)/iu.test(t))) return null;
    return { prompt: t };
  }
  const MUSIC_HELP = "Sag mir einfach, was für ein Song es werden soll, zum Beispiel:\n- `/music entspannter Lo-Fi-Beat zum Lernen`\n- `/music aggressiver Phonk, 90 Sekunden`\n- `/music epische Filmmusik in D-Moll`\n\nDanach reicht „schneller“, „dunkler“ oder „als Techno“.";
  /** Kurzer Text unter dem Song. Titel, Tempo und Tonart stehen im Player, damit nach „Neue Version“ nichts Falsches dasteht. */
  const musicSaid = (spec) => "Hier ist dein Track." + (spec.wantsVocals ? " Singen kann ich nicht, deshalb ist er instrumental." : "") + " Sag „schneller“, „dunkler“ oder „als Techno“, wenn du ihn anders willst.";
  /** „Spiel mal einen Piraten“ ist eine Rolle, kein Auftrag für ein Spiel (und kein Lied). */
  const ROLE = /^\s*(?:hey |bitte |kannst du |könntest du |ok(?:ay)?,? )*spiel(?:e|st du)?\s+(?:mir |mal |bitte |jetzt |doch |kurz )*(?:einen|eine|ein|den|die|das|meinen|meine)\s+(?!(?:\S+\s+){0,2}\S*(?:lied|song|musik|spiel|game|runde|video|playlist|track|partie|level))/i;
  /** Will jemand ein Spiel gebaut haben? Fragen über Spiele („Wie spielt man Schach?“) zählen nicht. */
  /** Echter Sport: „Spiele“ sind hier Begegnungen (Spielplan, Liga, Verein), kein Videospiel. */
  function sportPlan(text) {
    const t = str(text).slice(0, 4000).replace(/(?:heim|auswärts|gast|punkt|hin|rück|test|freundschafts|liga|turnier|pokal|gruppen|vorrunden|final)spiel(?!\p{L})/giu, "Begegnung");
    return /spielpl[aä]n|spieltag|turnier|(?<!\p{L})(?:bundes)?liga|verein|mannschaft|tabelle|begegnung|ergebnisse eintrag/iu.test(t) &&
      !/(?<!\p{L})(?:mini|browser|video|handy|arcade|computer)-?(?:spiel|game)|(?<!\p{L})game(?!\p{L})|(?<!\p{L})(?:bau|mach|erstell|programmier|entwickl|will|möchte|schreib|code|hätte)\p{L}*(?!\p{L})[^.:!?\n]{0,45}?[\p{L}-]*spiel(?!\p{L})/iu.test(t);
  }
  /** Es geht um einen TEXT (überarbeiten, übersetzen, korrigieren, Aufsatz …) – auch wenn darin Spiele oder Filme vorkommen. */
  const TEXT_WORK = new RegExp("^\\s*(?:(?:bitte|please|hey|hi|kannst du|könntest du|can you|could you|mir|mal|me|mach|just)\\s+)*(?:" +
    "(?:korrigier|übersetz|formulier|umformulier|translate|proofread|rephrase|rewrite|reword|paraphrase|summari[sz]e)\\p{L}*(?!\\p{L})(?![^.:!?\\n]{0,40}(?:code|html|spiel|game))|" +
    "(?:edit|fix|correct|improve|shorten|check|verbesser|überarbeit|kürz|prüf|schreib|write|make)\\p{L}*(?!\\p{L})(?:(?!spiel|game|seite|site|film|video|animation|app(?!\\p{L})|tool|programm|quiz)[^.:!?\\n]){0,25}?(?<!\\p{L})(?:text|essay|aufsatz|e-?mail|mail|brief|letter|absatz|paragraph|satz|sentence|caption|referat|bewerbung|gedicht|poem|geschichte|story|review|rezension|zusammenfassung|summary)(?!\\p{L}))", "iu");
  function gameWish(text) {
    const t = str(text).slice(0, 4000);
    if (!t.trim() || TEXT_WORK.test(t) || GAME_NOT.test(t.replace(/((?:spiel|game)\p{L}*(?!\p{L})[^.!?\n]{0,40}?(?<!\p{L})(?:mit|with)\s+(?:\p{L}+\s+){0,2}?)(?:text|geschichte|gedicht|liste|bild|foto|logo|video|song)\p{L}*/giu, "$1Inhalt")) || sportPlan(t) || ideaWish(t)) return false;
    if (ROLE.test(t) && !/\b(?:bau|programmier|erstell|mach mir)/i.test(t)) return false;
    if (/^\s*(?:wer|wann|warum|wieso|was ist|was sind|wie (?:spielt|geht|funktioniert|viele|alt|lange)|kennst|erklär)/i.test(t) && !/\b(?:bau|programmier|erstell|mach mir)/i.test(t)) return false;
    return GAME_WORD.test(t) && (GAME_DO.test(t) || t.length < 60) || GAME_ACT.test(t) && /(?:^|[^\p{L}])(?:bau|mach|erstell|programmier|generier|build|make|create)\p{L}*/iu.test(t);
  }
  const GAME_API = `## Spiele bauen mit der Mythos-Engine (geht allen anderen Regeln für Spiele vor)
**Eigenes Spiel:** Nennt der Nutzer ein bekanntes Spiel, einen Film oder eine Figur als Vorbild, übernimm nur das Spielgefühl. Name, Figur, Kostüm, Ort, Level, Gegner und Musik erfindest du neu, auch im Titel und in den Farben. Sag das im ersten Satz offen und freundlich, z. B. „Ich baue dir ein eigenes Spiel mit diesem Schwinggefühl, mit neuem Helden und eigener Stadt.“
Für Browserspiele gibt es die fertige Engine ${GAME_FILE}. Sie bringt mit: Schleife, Skalierung für PC und Handy, Titel, Pause, Game Over, Bestwert, Tastatur/Maus/Touch-Knöpfe/Gamepad, Physik, Level, Kamera, Hintergründe, gezeichnete Figuren, Effekte, Sounds, Musik und 3D. Du schreibst NUR Regeln und Inhalt. Nie selbst bauen: Canvas, CSS, Menüs, Tastenabfrage, Schleife, Ton.
Form (genau eine Datei, komplett bis </html>, meist 60–180 Zeilen):
\`\`\`datei:spiel.html
<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Name</title></head><body>
<script src="${GAME_FILE}"></script>
<script>
MythosGame({ title, tagline, theme, … start(g){…}, update(g,dt){…} });
</script></body></html>
\`\`\`
**Einstellungen:** title, tagline (ein Satz) · theme: meadow forest night space neon city desert snow lava ocean candy dungeon · look: meist WEGLASSEN, dann ist es der moderne Hausstil (plastische Figuren, Licht, Tiefe). Nur wenn der Wunsch es verlangt: neon (leuchtend, dunkel), clean (hell, ruhig), elegant (edel, Serifen), poster (riesige Schrift), pixel, comic, paper, terminal · colors:{accent:"#…",top:"#…",ground:"#…",sky:["#…","#…"]} eigene Farben · music: happy action epic chill spooky retro · lives:3 (Herzen; weglassen bei einem Leben) · levels:3 · move:"x" (nur links/rechts), "swipe" (Raster: Pfeile + Wischen), "none" (nur Klicken/Tippen), sonst 8 Richtungen · buttons:["Springen","Dash"] (Taste + Touch-Knopf, höchstens 4) · sortY:true, fromAbove:true (Draufsicht mit Boden statt Himmel; g.scrollY += … rollt ihn) · three:true (3D) · status(g) → kurzer Text oben.
**Funktionen:** start(g) baut jedes Level auf (läuft bei Start, Nochmal und neuem Level; g.level ab 1; Zustand nur in g.state), update(g,dt) jede 1/60 s, draw(g,c) vor/über den Figuren, drawBack(g,c) dahinter (c = Canvas-Kontext), bump(g,ch,x,y) Kopf gegen Block, tap(g,x,y) Klick in der Welt.
**Koordinaten:** x,y = Mitte des Objekts. Ohne Kachel-Level liegt 0/0 in der Bildmitte, sichtbar sind ±g.w/2 und ±g.h/2 (g.h = 540, y nach unten). Geschwindigkeit in Pixel pro Sekunde.
**Figuren:** e = g.add({tag, art, x, y, w, h oder size, vx, vy, gravity, hp, invTime, life, round, color, keepIn, bounce, noMap, z, update(e,dt){}, onDeath(e){}}). e.kill(), e.hurt(n, von), e.squash(1.3,.7), e.inv, e.grounded, e.wall.
art: hero knight robot zombie slime bat ghost spider boss ship ufo car cartop coin gem heart star key potion crate chest bomb spike saw bullet fireball asteroid flag door tree pine rock house turret ball sword bird fish cat fox owl bee wasp butterfly dog rabbit bear panda frog penguin duck mouse pig monkey lion cow dragon dino shark whale octopus crab turtle snail viper alien ninja planet sun cloud mushroom cactus honey drop banana carrot pizza burger donut cheese egg trophy crown balloon boat submarine plane tank truck barrel arrow shuriken book orb apple flower leaf flame bolt shield cookie clock hand person factory oven moon gift magnet snowflake – oder "circle", "box" oder eine eigene Zeichnung als Funktion (c,e,t) im 1×1-Feld um 0/0 (c.beginPath, Kurven, c.fill; ohne Umrisse, Licht und Schatten kommen von selbst). Nie Emojis, weder als Figur noch in Texten.
**Suchen:** g.all(tag) g.first(tag) g.count(tag) g.nearest(e,tag,max) g.hit(a,b) g.dist(a,b) g.angle(a,b) · **Treffer:** g.on("player","enemy",(p,e)=>{…}) in start().
**Bewegung:** g.platformer(e,dt,{speed,jump}) (Laufen, Springen, Doppelpuffer) · g.topdown(e,dt,{speed}) · g.chase(e,ziel,tempo,dt) · g.patrol(e,tempo) · g.shoot(e,winkel,{speed,damage,art,tag}) → tag "bullet".
**Echte Physik** (Stapeln, Kippen, Seile, Kugeln, Fahrzeuge): add({… body:"box" oder "ball", fixed:true (unbewegt), mass, friction, bouncy, breakAt:600 (zerbricht), onHit(e,von,kraft){}}). Schwerkraft gilt dann von selbst (Einstellung gravity:1500), e.vx/e.vy anstoßen. g.ground(y) Boden · g.swing(e,dt,{tag:"hook"}) halten = am Seil schwingen · g.sling(e,{power}) ziehen und schießen, true beim Abschuss · seil = g.rope(a,b oder {x,y}), seil.length, seil.cut() · g.rod(a,b) starr (Räder, Pendel) · g.spring(a,b) Feder · g.launch(e,winkel,tempo) · g.touching(a,b). Mit body kein g.platformer und keine Kacheln mischen.
**Eigene Bilder:** Einstellung images:{held:"mythos-bild-1"} (angehängte Bilder heißen mythos-bild-1, -2 …; https-Adressen gehen auch), dann überall art:"held". Fertige 3D-Modelle gehen in 3D-Spielen genauso: images:{held:"modell.glb"}. Der Hintergrund wird von selbst entfernt; für ganze Fotos {src:"mythos-bild-1",cutout:false}. In 3D: g.model("held",{x,z,tall:1.8,tag:"enemy"}) stellt es als Figur in die Welt.
**Eingabe:** g.input.x / .y (−1…1), g.input.down("Springen"), g.input.pressed("Springen"), pressed("left"/"right"/"up"/"down"), g.input.pointer {x,y,down,pressed}.
**Kachel-Level:** g.tiles([zeilen], {size:60, spawn:{P(x,y){…}, e(x,y){…}}}) mit # Boden, - Plattform von unten durchlässig, = Plattform, B Ziegel, ? Block, ^ Stacheln (tag "spike"). g.tileAt(x,y), g.setTile(x,y,ch). g.cam.target = spieler.
**Raster-Spiele** (Snake, Tetris, 2048, Schach, Memory, Minesweeper): b = g.board(spalten, zeilen); b.draw(); b.cell(c,r,farbe); b.x(c), b.y(r) = Mitte; b.size; b.col(px), b.row(py); b.inside(c,r). g.tube(punkte, breite, farbe) zeichnet Schlangen/Seile.
**Wellen:** g.waves((n)=>{ Gegner mit tag "enemy" hinzufügen }, {between(n,weiter){ g.choose("Aufrüsten",[{…,do(){ …; weiter(); }}]) }}) startet Welle 1, zeigt „Welle n“ und kommt von selbst weiter, sobald alle Gegner weg sind.
**Laden** (Tycoon, Klicker, Aufrüsten): g.shop([{icon,name,text,cost,owned:0,grow:1.15,buy(){}}]) in start() zeichnet die Karten, zieht g.state.money ab und verteuert jeden Kauf; daneben ist Platz bei g.main {x,y,r}. g.fmt(zahl) schreibt 1,2 Mio.
**Zeit:** g.after(s,fn) g.every(s,fn) g.tween(obj,{x:100},s,"back",fertig) · g.time (Sekunden), g.rnd(a,b) g.int(a,b) g.pick(liste) g.chance(p) g.clamp g.lerp.
**Gefühl:** g.addScore(n,x,y) g.sfx("jump land coin hit hurt shoot laser explode power win lose click pop dash bounce step build" – eins davon) g.burst(x,y,{color,n,speed}) g.explode(x,y) g.ring(x,y) g.pop(x,y,text) g.trail(e,farbe) g.shake(6) g.freeze(60) g.slow(.3,.5) g.flash(farbe) g.toast(text) g.confetti().
**Nie:** document.createElement, eigene Anzeigen, eigener Game-Over-Bildschirm, g.lose überschreiben – das alles macht die Engine.
**Ablauf:** g.loseLife() (true = vorbei), g.lose(), g.win(), g.nextLevel(), g.choose("Level auf!",[{icon,title,text,do(){}}]) hält das Spiel für eine Auswahl an. g.save.x bleibt gespeichert.
**Zeichnen in draw:** g.draw(art,x,y,w,h,{rot,flip,color}) g.text(text,x,y,größe,farbe) und c.*.
**Suchtfaktor (das macht den Unterschied):** EINE Mechanik, die sich in jeder Sekunde gut anfühlt, statt fünf halber. Nach dem Start passiert innerhalb von 1 Sekunde etwas, in den ersten 5 Sekunden kommt die erste Belohnung. Alle 1–2 Sekunden eine kleine Entscheidung: Risiko gegen Lohn, das Wertvolle liegt dort, wo es gefährlich ist. Alle 10–15 Sekunden etwas Neues (Tempo, Gegnerart, Ereignis). Figuren groß genug: Held 48–70, Gegner 44–80, sichtbares Feld gut gefüllt. Der Tod ist immer fair und die eigene Schuld. Von selbst da sind: Kombo-Faktor bei g.addScore(n,x,y), Bonus für knappes Ausweichen, Bestwert-Anzeige „Nur noch 12“, Stufen mit freischaltbaren Farben, sofortiger Neustart; also nicht nachbauen.
**Kamera:** Entweder g.cam.target = figur ODER g.cam selbst bewegen. Läuft die Welt auf die Figur zu (Runner, Faller, Shooter), bleibt die Kamera bei 0/0 stehen und die Dinge bewegen sich: Sie entstehen knapp außerhalb (±g.w/2+60 oder ±g.h/2+60) und fliegen mit vx/vy zur Figur.
**Gut wird es durch:** steigende Schwierigkeit (g.time, g.level), 3+ Gegner- oder Hindernisarten, Belohnungen, Überraschungen (Power-ups, Boss, Kombo), zu jedem Ereignis Ton + Effekt. Alles, was der Nutzer nennt, muss im Spiel vorkommen.
Antworte mit EINEM Satz, dann der kompletten Datei, dann einem Satz zur Steuerung. Keine Platzhalter, kein „…“, keine zweite Fassung. Dass eine Engine dabei ist, erwähnst du nicht; Kopieren und Speichern liefern automatisch die vollständige Datei.`;
  const GAME_3D = `
**3D (three:true):** Einheit Meter, y nach oben, x/z am Boden. Kamera, Laufen (WASD), Umsehen (Maus/Wischen), Springen, Fadenkreuz, Minikarte, Lebensbalken sind fertig. Tasten: "Schießen", "Springen", Sprint Shift.
g.world.terrain({size:130,hills:7}) zuerst · g.world.box(x,y,z,b,h,t,farbe) .crate(x,z) .tree(x,z) .rock(x,z) .house(x,z) .wall(x,z,b,h,t) · g.world.scatter("tree",40) · p=g.world.free(minAbstand,maxAbstand) → {x,z}
g.player3({x,z,color,hp:100,view:"third"|"first"}) · g.actor({tag:"enemy",kind:"human"|"zombie"|"robot"|"monster",x,z,hp,color,scale,update(e,dt){},onDeath(e){}}) · g.pickup({x,z,item:"ammo"|"heart"|"coin"|"gem"|"key"|"star"})
g.hunt(e,ziel,tempo,dt,abstand) läuft hin und gibt die Entfernung zurück · g.fire({damage,spread,pellets}) schießt ins Fadenkreuz (Kopf zählt doppelt) · g.enemyFire(e,spieler,{damage,accuracy}) · g.explode3(x,y,z) · g.pop3(e,text). Eigene Meshes: g.thing({tag,x,z,mesh}) mit g.THREE.`;
  const GAME_VISTA = `
**Große 3D-Welten (three:true):** Erst die Welt, dann das Fahrzeug, dann die Regeln. Kamera, Steuerung, Physik, Tacho, Karte, Zielhilfe und Gegner-KI sind fertig, also nie selbst bauen und e.x/e.vx nicht selbst setzen.
g.world.landscape({seed, size:3000, mountains:420, biome:"alpine"|"snow"|"desert"|"tropic"|"sakura", mood:"day"|"sunset"|"night"|"storm", trees:2600, city:true, water:true, track:{seed,width:13} (Rennstrecke), slope:.32 (Skihang)}) zuerst. Dieselbe seed ergibt immer dieselbe Welt.
Fliegen: g.plane({color,hp:100,speed}) mit Bordkanone (von selbst bei Zielerfassung), Knöpfe der Reihe nach Rakete, Turbo, Rolle · g.enemyPlane({hp:2,skill:0–1,missiles:true,color,onDeath(e){}}) tag "enemy" · g.hoop({x,y,z,yaw}) tag "hoop" · g.boom3(x,y,z,größe)
Fahren: g.car({color,speed:62}), Knöpfe Drift, Turbo · g.rival({color,skill:0–1}) · g.boostPad({at:0–1 der Strecke,side:-1|0|1}) · g.ramp({at,side}) Sprung mit Rolle und Überschlag · g.pickup({at,side,item:"coin"}) auf der Strecke, tag "pickup" (item auch als Emoji: "🍌") · g.race({laps:3,onFinish(platz,zeit){}}) zuletzt; g.state.place = Platz
Ski/Snowboard: g.skier({color}), Knöpfe Springen, Hocke · g.slalom({gates:28,width:7.5,onGate(ok,n){},onFinish(zeit,verpasst){},onCrash(){}})
Freistoß/Elfmeter: k = g.freekick({team,rival,keeper:0–1,wall:0–6,dist:[18,26],mood:"day"|"night",onGoal(n,kmh){},onMiss(n,grund){}}); k.keeper und k.wall jederzeit änderbar. Baut Stadion, Tor und Spieler selbst, ohne landscape; nur EINMAL in start() aufrufen, der nächste Schuss kommt von selbst. Elfmeter: wall:0, dist:11, side:0.
Schwingen durch eine Stadt: g.world.skyline({seed, mood:"day"|"sunset"|"night"|"storm", blocks:7–15, tall:.5–1.6}) baut Hochhäuser, Straßen, Verkehr und Parks auf einer Insel (statt landscape). g.swinger({color, accent, hair, skin, pants, hp:100}) ist die Figur, ein Mensch mit Jacke, Schal und Seilwinde am Handgelenk (gib ihr einen eigenen Namen und eine Aufgabe wie Kurier, Dachretter, Fotografin): laufen, springen, schwingen, Wände hochlaufen, Rollen; Knöpfe der Reihe nach Seil (halten), Schub, Angriff. Dazu g.drone({x,y,z,hp,skill:0–1,onDeath(e){}}) schießende Drohne, tag "enemy" · g.goal({x,y,z,color}) Leuchtsäule mit Pfeil und Entfernung, tag "goal", ohne Ort auf einem Dach · g.orbs({n:40}) Kugeln in Schwungbögen, tag "pickup" · g.spot("street"|"roof") liefert {x,y,z}. Häuser, Figur, Kamera, Seil und Verkehr nie mit g.THREE selbst bauen.
Zu Fuß durch die Landschaft: g.world.landscape({size:900,mountains:90,…}), dann g.player3 an p = g.world.free(0,60).
Schon eingebaut und immer an, darum nicht selbst schreiben: Instancing, LOD und Clipmaps, Frustum Culling, Erosion, Texture Splatting, Luftperspektive (Rayleigh), Wolken, Umgebungslicht, Lichtstrahlen, Bewegungsunschärfe, Farbkorrektur, Partikel, Kondensstreifen, Dampfkegel, Magnus-Effekt, Stoffnetz, mitdenkender Torwart. Die Auflösung passt sich dem Gerät an.`;
  const page = (title, code) => "```datei:spiel.html\n<!doctype html><html lang=\"de\"><head><meta charset=\"utf-8\"><title>" + title + "</title></head><body>\n<script src=\"" + GAME_FILE + "\"></script>\n<script>\n" + code + "\n</script></body></html>\n```";
  const GAME_EXAMPLES = {
    city: page("Seilpost", `MythosGame({
  title: "Seilpost", tagline: "Pakete über den Dächern der Inselstadt. Trag sie, bevor die Drohnen dich holen.", theme: "city", three: true, music: "action", buttons: ["Seil", "Schub", "Angriff"],
  start(g) {
    g.state = { zeit: 75, pakete: 0 };
    g.world.skyline({ seed: 7, mood: "day", blocks: 11 });
    g.swinger({ color: "#1f6f78", accent: "#ffb02e", hp: 100 });
    for (let i = 0; i < 7; i++) g.drone({ skill: .3 });
    g.orbs({ n: 60 });
    const neuesZiel = () => g.goal({ onReach: 1 }); neuesZiel();
    g.on("player", "goal", (p, z) => {
      z.kill(); g.state.pakete++; g.state.zeit += 22; g.addScore(200 + g.state.pakete * 50); g.sfx("power"); g.toast("Paket " + g.state.pakete + " zugestellt, +22 s");
      if (g.count("enemy") < 14) g.drone({ skill: Math.min(1, .3 + g.state.pakete * .08), hp: g.state.pakete > 4 ? 2 : 1 });
      neuesZiel();
    });
    g.on("player", "pickup", (p, x) => { x.kill(); g.addScore(10); g.sfx("coin"); });
  },
  update(g, dt) { g.state.zeit -= dt; if (g.state.zeit <= 0) g.lose("Zeit vorbei"); if (g.count("enemy") < 5) g.drone({ skill: .5 }); },
  status: g => Math.ceil(g.state.zeit) + " s   " + g.state.pakete + " Pakete"
});`),
    puzzleRay: page("Lichtpost", `// Spiegel drehen, bis der Strahl alle Kristalle trifft. Ein Prisma teilt den Strahl, Mauern stoppen ihn.
const strahl = (s, data) => MythosGame.ray({ cols: data.n, rows: data.n }, data.laser, (x, y, dir) => {
  const i = y * data.n + x, k = data.spiegel.indexOf(i);
  if (k >= 0) return MythosGame.mirror(dir, s.lage[k] ? "/" : "\\\\");
  if (data.prismen.includes(i)) return [(dir + 1) % 4, (dir + 3) % 4];
  if (data.mauern.includes(i) || i === data.laser.y * data.n + data.laser.x) return false;
});
MythosGame({
  title: "Lichtpost", tagline: "Bring das Licht zu jedem Kristall.", theme: "night", music: "chill", move: "none",
  puzzle: {
    count: 8,
    make(nr, r) {
      const n = nr < 3 ? 5 : nr < 6 ? 6 : 7, laser = { x: 0, y: r.int(0, n - 1), dir: 0 };
      const frei = r.shuffle([...Array(n * n).keys()].filter(i => i !== laser.y * n + laser.x));
      return { n, laser, spiegel: frei.splice(0, Math.min(10, nr + 5)), prismen: frei.splice(0, nr < 3 ? 0 : nr < 6 ? 1 : 2), mauern: frei.splice(0, nr), start: r.int(0, 1023) };
    },
    goals: nr => 1 + Math.floor(nr / 2),
    setup: data => ({ lage: data.spiegel.map((_, k) => data.start >> k & 1) }),
    moves: s => s.lage.map((_, k) => k),
    play(s, k) { s.lage[k] = s.lage[k] ? 0 : 1; },
    reach: strahl
  },
  tap(g, x, y) { const n = g.data.n, b = g.board(n, n), k = g.data.spiegel.indexOf(b.row(y) * n + b.col(x)); if (b.inside(b.col(x), b.row(y)) && k >= 0) g.play(k); },
  draw(g, c) {
    const d = g.data, n = d.n, b = g.board(n, n), z = b.size, w = strahl(g.state, d), X = i => b.x(i % n), Y = i => b.y(Math.floor(i / n)); b.draw();
    d.mauern.forEach(i => g.draw("wall", X(i), Y(i), z, z));
    g.beam(b, w.lines, "#7df9ff");
    d.goals.forEach(([x, y]) => g.draw("crystal", b.x(x), b.y(y), z * .9, z * .9, { on: w.has(x, y), color: "#ffd166" }));
    d.spiegel.forEach((i, k) => g.draw("mirror", X(i), Y(i), z, z, { rot: g.state.lage[k] ? 0 : Math.PI / 2 }));
    d.prismen.forEach(i => g.draw("prism", X(i), Y(i), z * .9, z * .9));
    g.draw("laser", b.x(d.laser.x), b.y(d.laser.y), z, z, { rot: d.laser.dir * Math.PI / 2, color: "#7df9ff" });
  }
});`),
    puzzleFlow: page("Wasserwerk", `// Rohre drehen, bis das Wasser alle Blumen erreicht. Verschraubte Rohre (dunkel hinterlegt) sitzen fest.
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const offen = (s, data, x, y) => { const i = y * data.n + x, k = data.dreh.indexOf(i); return data.rohre[i].map(d => (d + (k < 0 ? 0 : s.rot[k])) % 4); };
const fluss = (s, data) => MythosGame.flow({ cols: data.n, rows: data.n }, data.quelle, (x, y) => offen(s, data, x, y));
MythosGame({
  title: "Wasserwerk", tagline: "Lass jede Blume trinken.", theme: "meadow", music: "chill", move: "none",
  puzzle: {
    count: 8,
    // Gelöst: ein zufälliger Baum aus Rohren verbindet alle Felder mit der Quelle.
    make(nr, r) {
      const n = nr < 3 ? 3 : nr < 6 ? 4 : 5, rohre = Array.from({ length: n * n }, () => []), quelle = [r.int(0, n - 1), 0], da = [quelle];
      while (da.length < n * n) {
        const [x, y] = r.pick(da.slice(-4)) , wege = [0, 1, 2, 3].map(d => [x + DX[d], y + DY[d], d]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !rohre[b * n + a].length && !(a === quelle[0] && b === quelle[1]));
        if (!wege.length) { da.unshift(da.pop()); continue; }
        const [a, b, d] = r.pick(wege); rohre[y * n + x].push(d); rohre[b * n + a].push((d + 2) % 4); da.push([a, b]);
      }
      return { n, quelle, rohre, dreh: r.some(rohre.map((o, i) => i).filter(i => rohre[i].length < 4), Math.min(6, nr + 2)) };
    },
    goals: nr => 1 + Math.floor(nr / 2),
    setup: data => ({ rot: data.dreh.map(() => 0) }),
    moves: s => s.rot.map((_, k) => k),
    play(s, k) { s.rot[k] = (s.rot[k] + 1) % 4; },
    reach: fluss
  },
  tap(g, x, y) { const n = g.data.n, b = g.board(n, n), k = g.data.dreh.indexOf(b.row(y) * n + b.col(x)); if (b.inside(b.col(x), b.row(y)) && k >= 0) g.play(k); },
  draw(g, c) {
    const d = g.data, n = d.n, b = g.board(n, n), z = b.size, w = fluss(g.state, d); b.draw();
    d.rohre.forEach((_, i) => {
      const x = i % n, y = Math.floor(i / n);
      if (!d.dreh.includes(i)) { c.fillStyle = "rgba(10,20,35,.45)"; c.fillRect(b.x(x) - z * .47, b.y(y) - z * .47, z * .94, z * .94); }
      g.draw("pipe", b.x(x), b.y(y), z, z, { open: offen(g.state, d, x, y), on: w.has(x, y) });
    });
    d.goals.forEach(([x, y]) => g.draw("flower", b.x(x), b.y(y), z * .62, z * .62, { on: w.has(x, y) }));
    g.draw("tap", b.x(d.quelle[0]), b.y(d.quelle[1]), z * .6, z * .6);
  }
});`),
    puzzle: page("Nachtlichter", `// Ein Fenster antippen schaltet es und seine Nachbarn um. Ziel: alle Lichter aus.
const nachbarn = (i, n) => { const c = i % n, r = Math.floor(i / n); return [[c, r], [c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].filter(([x, y]) => x >= 0 && y >= 0 && x < n && y < n).map(([x, y]) => y * n + x); };
const druck = (an, i, data) => nachbarn(i, data.n).forEach(k => { if (!data.fest.includes(k)) an[k] = an[k] ? 0 : 1; });
MythosGame({
  title: "Nachtlichter", tagline: "Schalte alle Fenster aus.", theme: "city", music: "chill", move: "none",
  puzzle: {
    count: 8,
    // Gelöst = alles dunkel. „fest“ sind blinde Fenster, die sich nie ändern. Verdrehen übernimmt die Engine.
    make(nr, r) { const n = nr < 3 ? 3 : 4; return { n, fest: r.some(n * n, Math.min(4, Math.floor(nr / 2))) }; },
    setup: data => ({ an: Array(data.n * data.n).fill(0) }),
    moves: (s, data) => s.an.map((_, i) => i).filter(i => !data.fest.includes(i)),
    play(s, i, data) { if (data.fest.includes(i)) return false; druck(s.an, i, data); },
    won: s => s.an.every(x => !x)
  },
  tap(g, x, y) { const n = g.data.n, b = g.board(n, n), c = b.col(x), r = b.row(y); if (b.inside(c, r)) g.play(r * n + c); },
  draw(g, c) {
    const { n, fest } = g.data, b = g.board(n, n), z = b.size; b.draw();
    g.state.an.forEach((an, i) => {
      const x = b.x(i % n), y = b.y(Math.floor(i / n)), k = z * .4;
      c.fillStyle = fest.includes(i) ? "#5b5f73" : an ? "#ffd166" : "#28304d"; c.beginPath(); c.roundRect(x - k, y - k, k * 2, k * 2, z * .14); c.fill();
      if (an) { c.globalAlpha = .25 + .1 * Math.sin(g.time * 3 + i); c.beginPath(); c.arc(x, y, z * .52, 0, 7); c.fill(); c.globalAlpha = 1; }
      c.strokeStyle = "rgba(10,12,30,.45)"; c.lineWidth = z * .05; c.beginPath(); c.moveTo(x, y - k); c.lineTo(x, y + k); c.moveTo(x - k, y); c.lineTo(x + k, y); c.stroke();
    });
  }
});`),
    jet: page("Himmelsjäger", `MythosGame({
  title: "Himmelsjäger", tagline: "Hol die Gegner vom Himmel, bevor sie dich holen.", theme: "meadow", three: true, music: "epic", buttons: ["Rakete", "Turbo", "Rolle"],
  status: g => "Welle " + g.wave + " · Gegner " + g.count("enemy"),
  start(g) {
    g.world.landscape({ seed: 7, size: 3000, mountains: 420, biome: "alpine", mood: "day", trees: 2600, city: true });
    const p = g.plane({ color: "#7d8894", hp: 100 });
    p.onDeath = () => g.lose("Abgeschossen");
    g.waves(n => {
      for (let i = 0; i < Math.min(6, 1 + n); i++) g.enemyPlane({ hp: 2 + n * .5, skill: Math.min(.9, .2 + n * .1), missiles: n > 2, color: g.pick(["#59413d", "#3c4a3f", "#6b3a3a"]), onDeath(e) { g.addScore(100 * n); g.pickup({ x: e.x, y: e.y, z: e.z, item: "heart", r: 40, tall: 60 }); } });
    });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; g.hoop({ x: Math.cos(a) * 900, z: Math.sin(a) * 900, yaw: -a }); }
    g.on("player", "hoop", (p, h) => { h.kill(); g.addScore(50); g.sfx("coin"); p.hp = Math.min(p.maxHp, p.hp + 5); });
    g.on("player", "pickup", (p, x) => { x.kill(); g.sfx("power"); p.hp = Math.min(p.maxHp, p.hp + 25); });
  }
});`),
    race: page("Kirschblüten GP", `MythosGame({
  title: "Kirschblüten GP", tagline: "Drei Runden, fünf Gegner, ein Sieger.", theme: "candy", three: true, music: "action", buttons: ["Drift", "Turbo"],
  start(g) {
    g.world.landscape({ seed: 4, biome: "sakura", mood: "sunset", mountains: 110, trees: 2600, track: { seed: 4, width: 13 } });
    g.car({ color: "#e2362f", speed: 62 });
    ["#2f6fe0", "#f2c230", "#2fae62", "#f4f5f7", "#8a4be0"].forEach((color, i) => g.rival({ color, skill: .4 + i * .1 }));
    for (let i = 0; i < 6; i++) g.boostPad({ at: (i + .6) / 6, side: g.pick([-1, 0, 1]) });
    for (let i = 0; i < 30; i++) g.pickup({ at: .06 + i * .03, side: Math.sin(i * .9) * .7, item: "coin" });
    g.ramp({ at: .3 }); g.ramp({ at: .72, side: .5 });
    g.on("player", "pickup", (p, x) => { x.kill(); g.addScore(50); g.sfx("coin"); });
    g.race({ laps: 3, onFinish(platz, zeit) { if (platz <= 3) g.win("Platz " + platz); else g.lose("Platz " + platz); } });
  }
});`),
    ski: page("Pulverblitz", `MythosGame({
  title: "Pulverblitz", tagline: "Durch die Tore, so schnell du kannst.", theme: "snow", three: true, music: "chill", buttons: ["Springen", "Hocke"],
  start(g) {
    g.world.landscape({ seed: 5, slope: .32, size: 1800, biome: "snow", mood: "day", mountains: 140, trees: 3000 });
    g.skier({ color: "#d8402f" });
    g.slalom({ gates: 28, onGate(ok, n) { if (ok) g.addScore(50 + n * 5); else g.toast("Tor verpasst!"); }, onFinish(zeit, verpasst) { const t = zeit + verpasst * 2; g.addScore(Math.max(0, Math.round((90 - t) * 100))); g.win(t.toFixed(2) + " s"); } });
  }
});`),
    kick: page("Traumtor", `MythosGame({
  title: "Traumtor", tagline: "Wisch im Bogen um die Mauer.", theme: "city", three: true, music: "happy", lives: 3, buttons: [], move: "none",
  status: g => "Tore " + (g.state.tore || 0),
  start(g) {
    g.state = { tore: 0 };
    const k = g.freekick({ team: "#2f6fe0", rival: "#d8322e", keeper: .3, wall: 4, dist: [18, 26],
      onGoal(n, kmh) { g.state.tore = n; g.addScore(100 + kmh); k.keeper = Math.min(.95, .3 + n * .07); },
      onMiss() { g.loseLife(); } });
  }
});`),
    swing: page("Hakenflug", `MythosGame({
  title: "Hakenflug", tagline: "Schwing dich von Haken zu Haken ins Ziel.", theme: "candy", music: "epic", move: "none", buttons: ["Halten"], lives: 3, levels: 3, minWidth: 640, cast: ["stickman", "star", "flag"],
  help: "Halten zum Schwingen, loslassen zum Fliegen.",
  start(g) {
    const s = g.state = { stars: 0, go: false }, n = 7 + g.level * 3;
    const p = g.add({ tag: "player", art: "stickman", x: 0, y: -10, size: 74, body: "ball", bouncy: .4, color: "#20242c" }); g.cam.target = p; g.cam.ox = g.w * .18; g.cam.lerp = 7;
    const insel = (x, y) => g.add({ tag: "safe", body: "box", fixed: true, x, y, w: 190, h: 28, color: "#6be3c1" });
    insel(0, 40); s.save = { x: 0, y: -10 };
    let x = 200, y = -190;
    for (let i = 0; i < n; i++) {
      g.add({ tag: "hook", art: "circle", color: "#ffd23f", x, y, size: 30, z: 2 });
      if (i % 2) g.add({ tag: "star", art: "star", x: x + 125, y: y + 170, size: 40 });
      if (i % 3 === 2 && i < n - 1) insel(x + 135, y + 330); // Rettungsinsel und Speicherpunkt
      else if (g.level > 1 && i % 3 === 1) g.add({ tag: "saw", art: "saw", x: x + 140, y: y + 360, size: 64, baseX: x + 140, update(e) { e.x = e.baseX + Math.sin(g.time * 1.6 + e.id) * 60; } });
      x += g.rnd(260, 285 + g.level * 10); y = g.clamp(y + g.rnd(-50, 50), -260, -140);
    }
    s.goal = x + 60; g.add({ tag: "goal", art: "flag", x: s.goal, y: 55, w: 90, h: 130 }); g.add({ tag: "floor", body: "box", fixed: true, x: s.goal + 60, y: 134, w: 480, h: 30, color: "#6be3c1" });
    s.aus = () => { if (p.inv > 0) return; g.explode(p.x, p.y); if (p.rope) p.rope.cut(); if (!g.loseLife()) { Object.assign(p, s.save, { vx: 0, vy: 0, rot: 0, spin: 0, inv: 1 }); s.go = false; } };
    p.update = (e, dt) => {
      const press = g.input.pointer.down || g.input.down("Halten"); if (press) s.go = true;
      if (e.grounded && !e.rope) { e.vx = s.go ? 260 : 0; e.rot *= .8; }
      g.swing(e, dt); if (Math.hypot(e.vx, e.vy) > 560) g.trail(e, "#ffffff");
      if (e.x > s.goal - 40) { g.addScore(200 + Math.max(0, Math.round(300 - g.time * 5)), e.x, e.y); return g.nextLevel(); }
      if (e.y > 480) s.aus();
      const near = g.nearest(e, "hook", 430); g.all("hook").forEach(h => h.size = h.w = h.h = h === near ? 42 : 30);
    };
    g.on("player", "safe", (p, i) => { if (p.y < i.y && i.x > s.save.x) { s.save = { x: i.x, y: i.y - 52 }; g.pop(i.x, i.y - 40, "Gespeichert"); g.sfx("power"); s.go = false; p.vx = 0; } });
    g.on("player", "star", (p, e) => { e.kill(); s.stars++; g.addScore(50, e.x, e.y); g.sfx("coin"); g.burst(e.x, e.y); });
    g.on("player", "saw", () => s.aus());
  },
  status: g => "Sterne " + (g.state.stars || 0),
  draw(g) { const p = g.first("player"); if (p && !g.state.go && g.level === 1) g.text("Halten = schwingen", p.x + 110, p.y + 120, 26); }
});`),
    sling: page("Vogelschleuder", `const TURME = [
  [[0, 0, 26, 120], [130, 0, 26, 120], [65, -73, 190, 26]],
  [[0, 0, 26, 120], [130, 0, 26, 120], [65, -73, 190, 26], [20, -146, 26, 120], [110, -146, 26, 120], [65, -219, 150, 26]],
  [[0, 0, 26, 120], [130, 0, 26, 120], [260, 0, 26, 120], [65, -73, 128, 26], [195, -73, 128, 26], [90, -146, 26, 120], [170, -146, 26, 120], [130, -219, 150, 26]]];
MythosGame({
  title: "Vogelschleuder", tagline: "Wirf die Türme um und erwische alle Schleime.", theme: "meadow", music: "happy", move: "none", buttons: [], levels: 3, minWidth: 800, cast: ["bird", "slime", "crate"],
  help: "Vogel ziehen, zielen, loslassen.",
  start(g) {
    const boden = Math.min(g.h / 2 - 50, 430), x0 = -g.w / 2 + 120, bx = Math.min(g.w / 2 - 340, 130), s = g.state = { shots: 4 + g.level, wait: 0, boden, x0 }; g.ground(boden);
    for (const [x, y, w, h] of TURME[g.level - 1]) g.add({ tag: "block", body: "box", x: bx + x, y: boden - 60 + y, w, h, color: h > w ? "#c98b4d" : "#e0a868", friction: .8, breakAt: 620, onDeath: e => g.addScore(20, e.x, e.y) });
    const feind = (x, y) => g.add({ tag: "enemy", art: "slime", body: "ball", x, y, size: 48, upright: true, onHit(e, von, f) { if (f > 190) { e.kill(); g.addScore(100, e.x, e.y - 20); g.sfx("pop"); g.burst(e.x, e.y, { color: "#6bd66b" }); g.shake(6); } } });
    feind(bx + 65, boden - 26); if (g.level > 1) feind(bx + (g.level > 2 ? 130 : 65), boden - 172); if (g.level > 2) feind(bx + 195, boden - 26);
    s.neu = () => { s.shots--; s.fired = 0; s.bird = g.add({ tag: "bird", art: "bird", body: "ball", x: x0, y: boden - 130, size: 48, mass: 3, bouncy: .4, z: 4 }); };
    s.neu();
  },
  status: g => "Vögel " + (g.state.shots ?? 4),
  update(g, dt) {
    const s = g.state, b = s.bird; if (!b) return;
    if (g.sling(b, { power: 10 })) s.fired = .01;
    if (s.fired) { s.fired += dt; if (Math.hypot(b.vx, b.vy) > 260) g.trail(b, "#ffffff"); }
    if (!g.count("enemy")) { if ((s.wait += dt) > 1) { g.addScore(s.shots * 150, 0, 0); g.nextLevel(); } return; }
    if (s.fired > 3.2 || (s.fired > 1 && Math.hypot(b.vx, b.vy) < 12)) { b.kill(); g.burst(b.x, b.y, { color: "#fff" }); if (s.shots > 0) s.neu(); else { s.bird = null; g.lose(); } }
  },
  drawBack(g) { const s = g.state; if (s.boden) g.draw("box", s.x0, s.boden - 62, 18, 124, { color: "#8a5a34" }); }
});`),
    board: page("Snake", `const DIR = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
MythosGame({
  title: "Snake", tagline: "Friss Äpfel, wachse, beiß dich nicht selbst.", theme: "meadow", music: "chill", move: "swipe", cast: ["apple", "star", "gem"],
  start(g) {
    const s = g.state = { b: g.board(17, 13), body: [[8, 6], [7, 6], [6, 6], [5, 6]], old: null, dir: "right", next: [], t: 0, gold: null, eat: 0 };
    s.free = () => { let p; do p = [g.int(0, 16), g.int(0, 12)]; while (s.body.some(b => b[0] === p[0] && b[1] === p[1])); return p; };
    s.food = s.free(); s.old = s.body.map(p => [...p]);
  },
  status: g => "Länge " + (g.state.body?.length ?? 4),
  update(g, dt) {
    const s = g.state, b = s.b;
    for (const k in DIR) if (g.input.pressed(k)) { const last = s.next.at(-1) ?? s.dir; if (DIR[k][0] !== -DIR[last][0] && k !== last && s.next.length < 3) s.next.push(k); }
    s.eat = Math.max(0, s.eat - dt * 4);
    if ((s.t += dt / Math.max(0.075, 0.15 - s.body.length * 0.0018)) < 1) return;
    s.t -= 1; s.dir = s.next.shift() ?? s.dir; s.old = s.body.map(p => [...p]);
    const h = [s.body[0][0] + DIR[s.dir][0], s.body[0][1] + DIR[s.dir][1]];
    if (!b.inside(...h) || s.body.slice(0, -1).some(p => p[0] === h[0] && p[1] === h[1])) { g.explode(b.x(s.body[0][0]), b.y(s.body[0][1]), 0.7); g.lose(); return; }
    s.body.unshift(h);
    const ate = p => p && p[0] === h[0] && p[1] === h[1];
    if (ate(s.food)) { s.eat = 1; g.addScore(10, b.x(h[0]), b.y(h[1]) - 20); g.sfx("coin"); g.burst(b.x(h[0]), b.y(h[1]), { color: ["#ff5a5f", "#ffd23f"] }); s.food = s.free(); if (g.chance(.25)) { s.gold = s.free(); g.after(6, () => s.gold = null); } }
    else if (ate(s.gold)) { s.eat = 1; g.addScore(50, b.x(h[0]), b.y(h[1]) - 20); g.sfx("power"); g.ring(b.x(h[0]), b.y(h[1])); g.shake(5); s.gold = null; }
    else s.body.pop();
  },
  draw(g, c) {
    const s = g.state, b = s.b, z = b.size, pop = 1 + Math.sin(g.t * 5) * .06; b.draw();
    g.draw("apple", b.x(s.food[0]), b.y(s.food[1]), z * pop); if (s.gold) g.draw("star", b.x(s.gold[0]), b.y(s.gold[1]), z * pop * 1.1);
    const pts = s.body.map((p, i) => { const o = s.old[i] ?? s.old.at(-1); return [g.lerp(b.x(o[0]), b.x(p[0]), s.t), g.lerp(b.y(o[1]), b.y(p[1]), s.t)]; });
    g.tube(pts, z * .7, "#4f7cff");
    const [x, y] = pts[0], d = DIR[s.dir], r = z * (.46 + s.eat * .08);
    c.fillStyle = "#3a62e0"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    for (const k of [-1, 1]) { const ex = x + d[0] * r * .35 - d[1] * k * r * .5, ey = y + d[1] * r * .35 + d[0] * k * r * .5; c.fillStyle = "#fff"; c.beginPath(); c.arc(ex, ey, r * .3, 0, 7); c.fill(); c.fillStyle = "#17132b"; c.beginPath(); c.arc(ex + d[0] * r * .1, ey + d[1] * r * .1, r * .15, 0, 7); c.fill(); }
  }
});`),
    platform: page("Pilzwald", `const LEVELS = [
 ["                                        ","                                        ","              ooo                       ","             -----        ooo           ","                         =====       F  "," P    ?B?          e                 #  ","                 ####        e      ##  ","########  ##############  ##############","########  ##############  ##############"],
 ["                                        ","          o  o                          ","         ------      ooo                ","                    ----             F  "," P   e         e            e        #  ","######   ########  ####   #####  #######","######   ########  ####   #####  #######"]];
MythosGame({
  title: "Pilzwald", tagline: "Finde die Flagge, bevor dir die Herzen ausgehen.", theme: "meadow", music: "happy", lives: 3, levels: LEVELS.length, move: "x", buttons: ["Springen"],
  start(g) {
    g.tiles(LEVELS[g.level - 1], { size: 60, spawn: {
      P(x, y) { const p = g.add({ tag: "player", art: "hero", x, y, w: 38, h: 54 }); g.cam.target = p;
        p.update = (e, dt) => { g.platformer(e, dt); if (e.y > g.map.H + 80 && !g.loseLife()) { e.x = x; e.y = y; e.vy = 0; e.inv = 1.5; } }; },
      e(x, y) { g.add({ tag: "enemy", art: g.pick(["slime", "spider"]), x, y, w: 46, h: 40, gravity: 1800, update(e) { g.patrol(e, 60 + g.level * 15); } }); },
      o(x, y) { g.add({ tag: "coin", art: "coin", x, y, size: 34 }); },
      F(x, y) { g.add({ tag: "goal", art: "flag", x, y: y - 10, w: 60, h: 80 }); } } });
    g.on("player", "coin", (p, c) => { c.kill(); g.addScore(10, c.x, c.y); g.sfx("coin"); g.burst(c.x, c.y); });
    g.on("player", "enemy", (p, e) => {
      if (p.vy > 50 && p.y < e.y) { e.kill(); p.vy = -480; g.addScore(50, e.x, e.y); g.sfx("hit"); g.freeze(60); g.shake(6); g.burst(e.x, e.y); }
      else if (!(p.inv > 0) && !g.loseLife()) p.inv = 1.5; });
    g.on("player", "goal", () => g.nextLevel());
  },
  bump(g, ch, x, y) { if (ch === "?") { g.setTile(x, y, "="); g.addScore(20, x, y - 40); g.sfx("coin"); } }
});`),
    action: page("Nachtwache", `MythosGame({
  title: "Nachtwache", tagline: "Überlebe die Horde.", theme: "dungeon", music: "action", sortY: true, buttons: ["Dash"], cast: ["knight", "zombie", "bat", "boss"],
  start(g) {
    const s = g.state = { rate: 1, dmg: 1, xp: 0, next: 5, shots: 1 }; let cd = 0, dash = 0;
    const p = g.add({ tag: "player", art: "knight", x: 0, y: 0, w: 44, h: 54, hp: 10, invTime: .6 }); g.cam.target = p;
    p.update = (e, dt) => {
      g.topdown(e, dt, { speed: dash > 0 ? 620 : 230 }); dash -= dt; cd -= dt;
      if (g.input.pressed("Dash") && dash < -1) { dash = .18; e.inv = .25; g.sfx("dash"); }
      if (dash > 0) g.trail(e, "#8fd0ff");
      const t = g.nearest(e, "enemy", 520);
      if (t && cd <= 0) { cd = .45 / s.rate; for (let i = 0; i < s.shots; i++) g.shoot(e, g.angle(e, t) + (i - (s.shots - 1) / 2) * .2, { damage: s.dmg }); }
    };
    g.every(.7, () => { for (let i = 0; i <= g.time / 20; i++) {
      const a = g.rnd(6.28), boss = g.chance(.03);
      g.add({ tag: "enemy", art: boss ? "boss" : g.pick(["zombie", "bat", "slime"]), x: p.x + Math.cos(a) * 620, y: p.y + Math.sin(a) * 400, size: boss ? 110 : 46, hp: boss ? 20 : 2 + Math.floor(g.time / 25), round: true,
        update(e, dt) { g.chase(e, p, boss ? 60 : 95, dt); },
        onDeath(e) { g.burst(e.x, e.y, { color: "#7bbf6a" }); g.addScore(10, e.x, e.y); g.add({ tag: "xp", art: "gem", x: e.x, y: e.y, size: 22 }); } }); } });
    g.on("bullet", "enemy", (b, e) => { b.kill(); e.hurt(b.damage, b); g.sfx("hit"); });
    g.on("enemy", "player", (e, p) => { if (p.hurt(1, e)) { g.shake(8); g.sfx("hurt"); if (p.hp <= 0) g.lose(); } });
    g.on("player", "xp", (p, x) => { x.kill(); g.sfx("coin"); if (++s.xp < s.next) return; s.xp = 0; s.next += 4;
      g.choose("Level auf!", [
        { icon: "bolt", title: "Schneller", text: "Mehr Schüsse", do() { s.rate *= 1.3; } },
        { icon: "sword", title: "Stärker", text: "+1 Schaden", do() { s.dmg++; } },
        { icon: "heart", title: "Heilung", text: "Leben voll", do() { p.hp = p.maxHp; } }]); });
  }
});`),
    three: page("Letzte Insel", `MythosGame({
  title: "Letzte Insel", tagline: "10 Gegner, eine Insel, nur einer bleibt übrig.", theme: "meadow", three: true, music: "action",
  status: g => "Gegner " + g.count("enemy") + " · Munition " + (g.state.ammo ?? 0),
  start(g) {
    g.state = { ammo: 60 }; let cd = 0;
    g.world.terrain({ size: 130, hills: 7 });
    for (let i = 0; i < 5; i++) { const p = g.world.free(14, 50); g.world.house(p.x, p.z); }
    g.world.scatter("tree", 38); g.world.scatter("rock", 14); g.world.scatter("crate", 18);
    const p = g.player3({ x: 0, z: 0, color: "#4f7cff" });
    p.update = (e, dt) => { cd -= dt; if (g.input.down("Schießen") && cd <= 0) { cd = .12; if (g.state.ammo > 0) { g.state.ammo--; g.fire({ damage: 1 }); } else g.sfx("click"); } };
    p.onDeath = () => g.lose("Platz " + (g.count("enemy") + 1));
    for (let i = 0; i < 10; i++) {
      const s = g.world.free(22, 58); let t = g.rnd(2);
      g.actor({ tag: "enemy", x: s.x, z: s.z, hp: 6, color: g.pick(["#ff5a5f", "#ff9f43", "#b05cff"]),
        update(e, dt) { const d = g.hunt(e, p, 3.2, dt, 14); t -= dt; if (t <= 0 && d < 40) { t = g.rnd(.7, 1.5); g.enemyFire(e, p, { damage: 6 }); } },
        onDeath(e) { g.addScore(100); g.pickup({ x: e.x, z: e.z, item: "ammo" }); if (g.count("enemy") === 0) g.win("Sieg!"); } });
    }
    for (let i = 0; i < 6; i++) { const s = g.world.free(8, 55); g.pickup({ x: s.x, z: s.z, item: i % 2 ? "heart" : "ammo" }); }
    g.on("player", "pickup", (p, x) => { x.kill(); g.sfx("power"); const h = x.item === "heart"; if (h) p.hp = Math.min(p.maxHp, p.hp + 35); else g.state.ammo += 25; g.pop3(p, h ? "+35" : "+25", "#6bd66b"); });
  }
});`),
    fly: page("Sternenflug", `MythosGame({
  title: "Sternenflug", tagline: "Flieg durch die Lücken und schnapp dir Extras.", theme: "space", music: "happy", move: "none", buttons: ["Fliegen"], cast: ["bird", "star", "asteroid"],
  status: g => g.state.shield ? "Schild aktiv" : g.state.slow > 0 ? "Zeitlupe" : g.state.dbl > 0 ? "Punkte ×2" : "",
  start(g) {
    const s = g.state = { shield: 0, slow: 0, dbl: 0, n: 0 }, speed = () => (220 + Math.min(220, g.time * 3)) * (s.slow > 0 ? .55 : 1);
    const p = g.add({ tag: "player", art: "bird", x: -g.w * .22, y: 0, size: 50, round: true, z: 5 }); g.toast("Tippen = fliegen");
    p.update = (e, dt) => {
      s.slow -= dt; s.dbl -= dt;
      if (g.input.pressed("Fliegen") || g.input.pointer.pressed) { e.gravity = 1400; e.vy = -450; g.sfx("jump"); e.squash(1.25, .75); g.burst(e.x - 20, e.y + 16, { n: 5, color: "#fff" }); }
      if (!e.gravity) e.y = Math.sin(g.time * 4) * 10; e.rot = g.clamp(e.vy / 900, -.5, .9); g.trail(e, s.shield ? "#7fe8ff" : "#ffd23f");
      if (Math.abs(e.y) > g.h / 2 + 10) { g.explode(e.x, e.y); g.lose(); }
    };
    const move = (e, dt) => { e.x -= speed() * dt; if (e.x < -g.w / 2 - 100) e.kill(); };
    g.every(1.35, () => {
      const x = g.w / 2 + 70, y = g.rnd(-130, 130), gap = Math.max(145, 215 - g.time * 1.2), sway = g.time > 25 && g.chance(.4) ? g.rnd(30, 60) : 0, t0 = g.time;
      for (const d of [-1, 1]) g.add({ tag: "wall", art: "box", color: d < 0 ? "#8d7bff" : "#6a5cf0", x, y: y + d * (gap / 2 + 270), w: 74, h: 540, update(e, dt) { move(e, dt); e.y = y + d * (gap / 2 + 270) + Math.sin((g.time - t0) * 2) * sway; } });
      g.add({ tag: "gate", hidden: true, x: x + 40, y, w: 12, h: 900, update: move });
      if (++s.n % 4 === 0) { const k = g.pick(["shield", "slow", "dbl"]); g.add({ tag: "extra", kind: k, art: { shield: "heart", slow: "gem", dbl: "star" }[k], x, y, size: 40, update: move }); }
      if (g.time > 15 && g.chance(.35)) g.add({ tag: "rock", art: "asteroid", x: x + 160, y: g.rnd(-200, 200), size: g.int(34, 60), round: true, update(e, dt) { move(e, dt); e.rot = g.time * 2; } });
    });
    const crash = (p, e) => { if (p.inv > 0) return; if (s.shield) { s.shield = 0; p.inv = 1.2; g.ring(p.x, p.y); g.shake(8); g.sfx("hurt"); return; } g.explode(p.x, p.y); g.shake(12); g.lose(); };
    g.on("player", "wall", crash); g.on("player", "rock", crash);
    g.on("player", "gate", (p, t) => { t.kill(); g.addScore(s.dbl > 0 ? 2 : 1, p.x, p.y - 44); g.sfx("coin"); });
    g.on("player", "extra", (p, x) => { x.kill(); s[x.kind] = x.kind === "shield" ? 1 : 6; g.sfx("power"); g.ring(x.x, x.y); g.toast({ shield: "Schild!", slow: "Zeitlupe!", dbl: "Doppelte Punkte!" }[x.kind]); });
  }
});`),
    runner: page("Dachläufer", `MythosGame({
  title: "Dachläufer", tagline: "Renn, spring, werde immer schneller.", theme: "city", music: "action", move: "none", buttons: ["Springen"], cast: ["hero", "coin", "robot"],
  status: g => Math.floor(g.state.m || 0) + " m",
  start(g) {
    const floor = g.h / 2 - 70, s = g.state = { m: 0, combo: 0 }, speed = () => 330 + Math.min(420, g.time * 7);
    const p = g.add({ tag: "player", art: "hero", x: -g.w * .28, y: floor - 28, w: 42, h: 56, gravity: 2300, z: 5 }); let jumps = 0;
    p.update = (e, dt) => {
      s.m += speed() * dt / 60;
      if (e.y >= floor - 28 && e.vy >= 0) { if (jumps) { g.sfx("land"); g.burst(e.x, floor, { n: 6, color: "#cdd6ff" }); e.squash(1.25, .75); } e.y = floor - 28; e.vy = 0; jumps = 0; }
      if ((g.input.pressed("Springen") || g.input.pressed("up") || g.input.pointer.pressed) && jumps < 2) { jumps++; e.vy = jumps === 1 ? -820 : -720; g.sfx("jump"); e.squash(.8, 1.25); }
      if (jumps) g.trail(e, "#9fd3ff");
    };
    const move = (e, dt) => { e.x -= (speed() + (e.fast || 0)) * dt; if (e.x < -g.w / 2 - 100) e.kill(); };
    const spawn = () => {
      const x = g.w / 2 + 80, k = g.pick(g.time < 12 ? ["crate", "spike"] : ["crate", "spike", "bat", "robot", "tower"]);
      if (k === "bat") g.add({ tag: "bad", art: "bat", x, y: floor - g.pick([40, 120]), size: 46, round: true, fast: 90, update: move });
      else if (k === "tower") for (const i of [0, 1]) g.add({ tag: "bad", art: "crate", x, y: floor - 24 - i * 48, size: 48, update: move });
      else g.add({ tag: "bad", art: k, x, y: floor - 24, size: 48, fast: k === "robot" ? 70 : 0, update: move });
      if (g.chance(.6)) for (let i = 0; i < 5; i++) g.add({ tag: "coin", art: "coin", x: x + 130 + i * 42, y: floor - 60 - Math.sin(i / 4 * Math.PI) * 90, size: 28, update: move });
      g.after(g.rnd(.8, 1.35) * 330 / speed() + .45, spawn);
    };
    g.after(1, spawn);
    g.on("player", "coin", (p, c) => { c.kill(); s.combo++; g.addScore(10 + Math.min(40, s.combo), c.x, c.y); g.sfx("coin"); g.burst(c.x, c.y, { n: 6 }); });
    g.on("player", "bad", (p, e) => { if (p.vy > 0 && p.y < e.y - 18) { e.kill(); p.vy = -620; jumps = 1; g.addScore(50, e.x, e.y); g.sfx("hit"); g.freeze(50); g.burst(e.x, e.y); return; } g.explode(p.x, p.y); g.shake(12); g.lose(Math.floor(s.m) + " Meter"); });
  },
  drawBack(g, c) {
    const y = g.h / 2 - 70, off = (g.state.m || 0) * 60 % 80; c.fillStyle = "#1c1f3a"; c.fillRect(-g.w / 2, y, g.w, 90); c.fillStyle = "#4f7cff"; c.fillRect(-g.w / 2, y, g.w, 5);
    c.fillStyle = "#2b3060"; for (let x = -g.w / 2 - off; x < g.w / 2 + 80; x += 80) c.fillRect(x, y + 22, 44, 8);
  }
});`),
    shmup: page("Sternenjäger", `MythosGame({
  title: "Sternenjäger", tagline: "Schieß dich durch die Wellen.", theme: "space", music: "action", lives: 3, buttons: ["Bombe"], cast: ["ufo", "ship", "boss"],
  status: g => "Welle " + (g.state.wave || 1) + " · Bomben " + (g.state.bombs ?? 2),
  start(g) {
    const s = g.state = { wave: 0, shots: 1, rate: 1, bombs: 2 }; let cd = 0, pause = false;
    const p = g.add({ tag: "player", art: "ship", x: 0, y: g.h / 2 - 80, size: 50, round: true, keepIn: true });
    p.update = (e, dt) => {
      g.topdown(e, dt, { speed: 380 }); cd -= dt; const m = g.input.pointer; if (m.down) { e.x = g.lerp(e.x, m.x, Math.min(1, dt * 10)); e.y = g.lerp(e.y, m.y - 50, Math.min(1, dt * 10)); }
      if (cd <= 0) { cd = .24 / s.rate; for (let i = 0; i < s.shots; i++) g.shoot(e, -Math.PI / 2 + (i - (s.shots - 1) / 2) * .13, { speed: 760, art: "bullet" }); g.sfx("laser"); }
      if (g.input.pressed("Bombe") && s.bombs > 0) { s.bombs--; g.flash("#fff"); g.shake(14); g.sfx("explode"); g.all("shot").forEach(x => x.kill()); g.all("enemy").forEach(x => x.hurt(8)); }
    };
    const wave = () => {
      s.wave++; pause = false; g.toast("Welle " + s.wave); const hp = 1 + Math.floor(s.wave / 2);
      const foe = (o, fly, fire) => { let t = g.rnd(.5, 2.5); const e = g.add({ tag: "enemy", round: true, y: -g.h / 2 - 50, ...o, update(e, dt) { fly(e, dt); if ((t -= dt) < 0) { t = g.rnd(1.4, 3) / (1 + s.wave * .06); fire(e); } }, onDeath(e) { g.explode(e.x, e.y); g.sfx("explode"); g.addScore(o.art === "boss" ? 500 : 20, e.x, e.y); if (g.chance(.1)) g.add({ tag: "life", art: "heart", x: e.x, y: e.y, size: 30, vy: 120 }); } }); return e; };
      const aim = (e, n = 1) => { for (let i = 0; i < n; i++) g.shoot(e, g.angle(e, p) + (i - (n - 1) / 2) * .25, { speed: 230, art: "fireball", tag: "shot" }); };
      if (s.wave % 5 === 0) foe({ art: "boss", x: 0, size: 130, hp: 30 + s.wave * 6 }, (e, dt) => { e.y = Math.min(-g.h / 2 + 110, e.y + 90 * dt); e.x = Math.sin(g.time) * g.w * .3; }, e => aim(e, 5));
      else for (let i = 0; i < 4 + s.wave; i++) { const k = g.pick(["ufo", "bat", "robot"]), x0 = g.rnd(-.4, .4) * g.w, ph = g.rnd(6); g.after(i * .35, () => foe({ art: k, x: x0, size: 44, hp }, (e, dt) => { e.y += (k === "bat" ? 130 : 60) * dt; e.x = x0 + Math.sin(g.time * 1.6 + ph) * 90; if (e.y > g.h / 2 + 40) e.y = -g.h / 2 - 40; }, e => aim(e))); }
      g.after(3, function check() { if (g.count("enemy")) return g.after(.5, check); if (pause) return; pause = true;
        g.choose("Welle geschafft!", [{ icon: "turret", title: "Mehr Rohre", text: "+1 Schuss", do() { s.shots = Math.min(5, s.shots + 1); } }, { icon: "bolt", title: "Schneller", text: "+25 % Tempo", do() { s.rate *= 1.25; } }, { icon: "bomb", title: "Bomben", text: "+2 Bomben", do() { s.bombs += 2; } }]); g.after(.6, wave); });
    };
    wave();
    g.on("bullet", "enemy", (b, e) => { b.kill(); e.hurt(1, b); g.sfx("hit"); g.burst(b.x, b.y, { n: 4 }); });
    const ouch = (p, e) => { if (p.inv > 0) return; if (e.tag === "shot") e.kill(); g.shake(10); g.sfx("hurt"); if (!g.loseLife()) p.inv = 1.6; };
    g.on("player", "shot", ouch); g.on("player", "enemy", ouch);
    g.on("player", "life", (p, h) => { h.kill(); g.addScore(100, h.x, h.y); g.sfx("power"); s.bombs++; });
  }
});`),
    drive: page("Nachtfahrt", `MythosGame({
  title: "Nachtfahrt", tagline: "Ausweichen, Münzen holen, Nitro zünden.", theme: "night", fromAbove: true, music: "action", lives: 3, move: "x", buttons: ["Nitro"], cast: ["cartop", "coin"],
  status: g => Math.round((g.state.v || 0) / 4) + " km/h · Nitro " + Math.floor(g.state.nitro || 0),
  start(g) {
    const W = Math.min(g.w - 20, 440), s = g.state = { W, v: 300, y: 0, nitro: 3 };
    const p = g.add({ tag: "player", art: "cartop", color: "#4f7cff", x: 0, y: g.h / 2 - 100, w: 48, h: 86, z: 5 });
    p.update = (e, dt) => {
      const boost = g.input.down("Nitro") && s.nitro > 0; if (boost) { s.nitro -= dt; g.trail(e, "#ff9f43"); g.shake(2); }
      s.v = g.lerp(s.v, (320 + g.time * 6) * (boost ? 1.7 : 1), dt * 2); s.y = (s.y + s.v * dt) % 80; g.scrollY += s.v * dt;
      const m = g.input.pointer, to = m.down ? g.clamp((m.x - e.x) * 8, -460, 460) : g.input.x * 460; e.vx = g.lerp(e.vx, to, Math.min(1, dt * 10)); e.rot = e.vx / 2200; e.x = g.clamp(e.x, -W / 2 + 30, W / 2 - 30);
      s.pts = (s.pts || 0) + s.v * dt / 100; if (s.pts > 1) { g.addScore(Math.floor(s.pts)); s.pts %= 1; }
    };
    const lane = i => -W / 2 + W / 8 + i * W / 4, move = own => (e, dt) => { e.y += (s.v - own) * dt; if (e.y > g.h / 2 + 100) { e.kill(); if (e.tag === "car") g.addScore(5); } };
    const spawn = () => {
      const free = g.int(0, 3), y = -g.h / 2 - 90;
      for (let i = 0; i < 4; i++) if (i !== free && g.chance(.3 + Math.min(.25, g.time / 200))) g.add({ tag: "car", art: "cartop", color: g.pick(["#ff5a5f", "#ffd23f", "#6be3c1", "#e8e8f0"]), x: lane(i), y: y - g.rnd(0, 60), w: 46, h: 84, update: move(g.rnd(90, 170)) });
      if (g.chance(.6)) for (let i = 0; i < 4; i++) g.add({ tag: "coin", art: "coin", x: lane(free), y: y - i * 48, size: 30, update: move(0) });
      if (g.chance(.18)) g.add({ tag: "fuel", art: "gem", x: lane(free), y: y - 220, size: 34, update: move(0) });
      g.after(Math.max(.55, 1.25 - g.time / 90), spawn);
    };
    spawn();
    g.on("player", "coin", (p, c) => { c.kill(); g.addScore(10, c.x, c.y); g.sfx("coin"); });
    g.on("player", "fuel", (p, c) => { c.kill(); s.nitro = Math.min(6, s.nitro + 2); g.sfx("power"); g.pop(c.x, c.y, "Nitro!"); });
    g.on("player", "car", (p, e) => { if (p.inv > 0) return; e.kill(); g.explode(e.x, e.y); g.shake(12); s.v = 160; if (!g.loseLife()) p.inv = 1.6; });
  },
  drawBack(g, c) {
    const { W = 400, y = 0 } = g.state, H = g.h; c.fillStyle = "#23252f"; c.fillRect(-W / 2, -H / 2, W, H); c.fillStyle = "#f4f4f4"; c.fillRect(-W / 2, -H / 2, 5, H); c.fillRect(W / 2 - 5, -H / 2, 5, H);
    for (let i = 1; i < 4; i++) for (let k = -H / 2 - 80 + y; k < H / 2; k += 80) c.fillRect(-W / 2 + i * W / 4 - 2, k, 4, 40);
  }
});`),
    paddle: page("Steinbruch", `MythosGame({
  title: "Steinbruch", tagline: "Räum alle Steine ab.", theme: "neon", music: "retro", lives: 3, levels: 5, move: "x", buttons: [], cast: ["ball", "star"],
  start(g) {
    const s = g.state = { fire: 0 }, pad = g.add({ tag: "pad", art: "box", color: "#22e6ff", x: 0, y: g.h / 2 - 46, w: 130, h: 20, keepIn: true });
    pad.update = (e, dt) => { s.fire -= dt; const m = g.input.pointer; e.vx = g.input.x * 640; if (m.down) e.x = g.lerp(e.x, m.x, Math.min(1, dt * 18)); };
    const ball = (x, y, vx, vy) => g.add({ tag: "ball", art: "ball", x, y, size: 24, vx, vy, update(e) {
      if (Math.abs(e.x) > g.w / 2 - 12) { e.x = Math.sign(e.x) * (g.w / 2 - 12); e.vx *= -1; g.sfx("bounce"); } if (e.y < -g.h / 2 + 56) { e.vy = Math.abs(e.vy); g.sfx("bounce"); }
      if (e.y > g.h / 2 + 30) { e.kill(); if (g.count("ball") === 0 && !g.loseLife()) serve(); } g.trail(e, s.fire > 0 ? "#ff7a3d" : "#fff"); } });
    const serve = () => { const b = ball(pad.x, pad.y - 40, 0, 0); g.after(.7, () => { b.vx = g.pick([-200, 200]); b.vy = -(360 + g.level * 25); }); }; serve();
    const cols = 9, w = Math.min(70, (g.w - 30) / cols), tint = ["#ff4fd8", "#ffd23f", "#22e6ff", "#8d7bff", "#6be3c1"];
    for (let r = 0; r < 4 + Math.min(3, g.level); r++) for (let k = 0; k < cols; k++) if ((r * k + r + k) % 7 < 4 + g.level) g.add({ tag: "brick", art: "box", color: tint[r % 5], x: (k - (cols - 1) / 2) * w, y: -g.h / 2 + 90 + r * 30, w: w - 6, h: 24, hp: r === 0 && g.level > 1 ? 2 : 1, onDeath(e) {
      g.addScore(10, e.x, e.y); g.sfx("pop"); g.burst(e.x, e.y, { color: e.color }); g.shake(3); if (g.chance(.16)) g.add({ tag: "extra", kind: g.pick(["balls", "wide", "fire"]), art: "star", x: e.x, y: e.y, size: 32, vy: 150 }); if (g.count("brick") === 0) g.nextLevel(); } });
    g.on("ball", "pad", (b, p) => { if (b.vy <= 0) return; b.vy = -Math.min(720, Math.abs(b.vy) * 1.03); b.vx = g.clamp((b.x - p.x) * 7, -460, 460); g.sfx("bounce"); p.squash(1.12, .8); });
    g.on("ball", "brick", (b, k) => { if (!(s.fire > 0)) { if (Math.abs(b.x - k.x) > k.w / 2) b.vx = Math.sign(b.x - k.x) * Math.abs(b.vx); else b.vy = Math.sign(b.y - k.y || 1) * Math.abs(b.vy); } k.hurt(s.fire > 0 ? 9 : 1, b); });
    g.on("pad", "extra", (p, x) => { x.kill(); g.sfx("power"); g.ring(x.x, x.y); if (x.kind === "fire") { s.fire = 5; g.toast("Feuerball!"); } else if (x.kind === "wide") { g.toast("Breiter Schläger!"); p.w = 210; g.after(10, () => p.w = 130); } else { g.toast("Mehr Bälle!"); for (const d of [-1, 1]) ball(p.x, p.y - 40, d * 240, -420); } });
  }
});`),
    blocks: page("Blockfall", `const SHAPES = [[[1, 1, 1, 1]], [[1, 1], [1, 1]], [[0, 1, 0], [1, 1, 1]], [[1, 0, 0], [1, 1, 1]], [[0, 0, 1], [1, 1, 1]], [[0, 1, 1], [1, 1, 0]], [[1, 1, 0], [0, 1, 1]]];
const COLORS = ["#22e6ff", "#ffd23f", "#b05cff", "#4f7cff", "#ff9f43", "#6bd66b", "#ff5a6e"], each = (m, fn) => m.forEach((r, j) => r.forEach((v, i) => v && fn(i, j)));
MythosGame({
  title: "Blockfall", tagline: "Reihen füllen, nicht oben anstoßen.", theme: "night", music: "retro", move: "swipe", buttons: ["Drehen", "Fallen"],
  status: g => "Reihen " + (g.state.lines || 0) + " · Level " + (1 + Math.floor((g.state.lines || 0) / 8)),
  start(g) {
    const s = g.state = { b: g.board(10, 18), grid: Array.from({ length: 18 }, () => Array(10).fill(0)), t: 0, lines: 0, bag: [] };
    s.hit = (m, x, y) => { let h = false; each(m, (i, j) => { if (!s.b.inside(x + i, y + j) || s.grid[y + j][x + i]) h = true; }); return h; };
    s.draw1 = () => { if (!s.bag.length) s.bag = [0, 1, 2, 3, 4, 5, 6].sort(() => g.rnd(-1, 1)); const i = s.bag.pop(); return { m: SHAPES[i], c: COLORS[i], x: 3, y: 0 }; };
    s.new = () => { s.p = s.nxt || s.draw1(); s.nxt = s.draw1(); if (s.hit(s.p.m, s.p.x, s.p.y)) g.lose(); }; s.new();
    s.ghost = () => { let y = s.p.y; while (!s.hit(s.p.m, s.p.x, y + 1)) y++; return y; };
    s.lock = () => {
      each(s.p.m, (i, j) => { s.grid[s.p.y + j][s.p.x + i] = s.p.c; }); g.sfx("land"); g.shake(2);
      s.grid.forEach((r, j) => { if (r.every(Boolean)) r.forEach((v, i) => g.burst(s.b.x(i), s.b.y(j), { color: v, n: 4 })); });
      const rest = s.grid.filter(r => !r.every(Boolean)), k = 18 - rest.length; while (rest.length < 18) rest.unshift(Array(10).fill(0)); s.grid = rest;
      if (k) { s.lines += k; g.addScore([0, 100, 300, 500, 800][k], 0, 0); g.sfx("power"); g.shake(4 * k); if (k === 4) g.toast("Vierfach!"); } s.new();
    };
  },
  update(g, dt) {
    const s = g.state, p = s.p, I = g.input;
    for (const [k, d] of [["left", -1], ["right", 1]]) if (I.pressed(k) && !s.hit(p.m, p.x + d, p.y)) { p.x += d; g.sfx("click"); }
    if (I.pressed("Drehen") || I.pressed("up")) { const m = p.m[0].map((_, i) => p.m.map(r => r[i]).reverse()); for (const d of [0, -1, 1, -2, 2]) if (!s.hit(m, p.x + d, p.y)) { p.m = m; p.x += d; g.sfx("click"); break; } }
    if (I.pressed("Fallen")) { p.y = s.ghost(); return s.lock(); }
    s.t += dt * (I.down("down") ? 18 : 1.6 + s.lines * .12); if (s.t < 1) return; s.t = 0;
    if (s.hit(p.m, p.x, p.y + 1)) s.lock(); else p.y++;
  },
  draw(g, c) {
    const s = g.state, b = s.b, p = s.p; b.draw("#1a1d44", "#20244f"); s.grid.forEach((r, j) => r.forEach((v, i) => v && b.cell(i, j, v)));
    const y = s.ghost(); c.globalAlpha = .25; each(p.m, (i, j) => b.cell(p.x + i, y + j, p.c)); c.globalAlpha = 1; each(p.m, (i, j) => b.cell(p.x + i, p.y + j, p.c));
    const nx = b.x(9) + b.size * 1.6; if (nx + b.size * 3 < g.w / 2) { g.text("Nächster", nx + b.size, b.y(1), 16, "#fff"); each(s.nxt.m, (i, j) => { c.fillStyle = s.nxt.c; c.fillRect(nx + i * b.size * .7, b.y(2) + j * b.size * .7, b.size * .64, b.size * .64); }); }
  }
});`),
    cards: page("Paare", `const ICONS = ["fox", "owl", "cat", "fish", "bird", "apple", "flower", "moon", "gem", "flame", "leaf", "gift"];
MythosGame({
  title: "Paare", tagline: "Finde alle Paare, bevor die Zeit abläuft.", theme: "candy", music: "chill", move: "none", buttons: [], levels: 5, cast: ["fox", "owl", "gem"],
  status: g => Math.ceil(Math.max(0, g.state.left ?? 0)) + " s" + (g.state.combo > 1 ? " · Serie ×" + g.state.combo : ""),
  start(g) {
    const n = [6, 8, 10, 12, 12][g.level - 1], s = g.state = { open: [], left: [45, 55, 65, 75, 60][g.level - 1], combo: 0, lock: true };
    const cols = g.w > g.h ? [6, 8, 5, 8, 8][g.level - 1] : 4, rows = Math.ceil(n * 2 / cols), z = Math.min((g.w - 40) / cols, (g.h - 120) / rows), deck = [...ICONS.slice(0, n), ...ICONS.slice(0, n)].sort(() => g.rnd(-1, 1));
    s.cards = deck.map((icon, i) => ({ icon, x: (i % cols - (cols - 1) / 2) * z, y: (Math.floor(i / cols) - (rows - 1) / 2) * z + 24, z: z * .88, flip: 1, pop: 1, done: false }));
    g.after(1.6, () => { s.cards.forEach(k => g.tween(k, { flip: 0 }, .3)); s.lock = false; });
  },
  update(g, dt) { const s = g.state; if (s.lock && !s.open.length) return; if ((s.left -= dt) <= 0) g.lose("Zeit abgelaufen"); },
  tap(g, x, y) {
    const s = g.state, k = s.cards.find(k => Math.abs(k.x - x) < k.z / 2 && Math.abs(k.y - y) < k.z / 2); if (!k || k.done || s.lock || s.open.includes(k)) return;
    s.open.push(k); g.sfx("click"); g.tween(k, { flip: 1 }, .2); if (s.open.length < 2) return;
    s.lock = true; const [a, b] = s.open;
    g.after(a.icon === b.icon ? .3 : .75, () => {
      if (a.icon === b.icon) { s.combo++; for (const q of s.open) { q.done = true; q.pop = 1.25; g.tween(q, { pop: 1 }, .4, "back"); g.burst(q.x, q.y, { n: 10 }); } g.addScore(20 * s.combo, b.x, b.y); g.sfx("coin"); if (s.combo > 2) s.left += 3; }
      else { s.combo = 0; g.sfx("hurt"); g.shake(3); for (const q of s.open) g.tween(q, { flip: 0 }, .2); }
      s.open = []; s.lock = false; if (s.cards.every(q => q.done)) { g.addScore(Math.ceil(s.left) * 5, 0, 0); g.confetti(); g.nextLevel(); }
    });
  },
  draw(g, c) { for (const k of g.state.cards || []) { const w = Math.max(.04, Math.abs(k.flip * 2 - 1)) * k.z * k.pop, h = k.z * k.pop; c.globalAlpha = k.done ? .55 : 1; c.fillStyle = k.flip > .5 ? "#fff" : "#7a5cff"; c.beginPath(); c.roundRect(k.x - w / 2, k.y - h / 2, w, h, 14); c.fill(); if (k.flip > .5) g.draw(k.icon, k.x, k.y, w * .62, h * .62); else g.draw("star", k.x, k.y, w * .4, h * .4); c.globalAlpha = 1; } }
});`),
    tower: page("Turmwacht", `const TYPES = [{ n: "Bogen", art: "turret", color: "#4f7cff", cost: 40, r: 150, cd: .5, dmg: 1 }, { n: "Bombe", art: "bomb", color: "#ff9f43", cost: 80, r: 130, cd: 1.5, dmg: 3, area: 70 }, { n: "Eis", art: "gem", color: "#7fe8ff", cost: 60, r: 120, cd: .8, dmg: .5, slow: 1.5 }];
MythosGame({
  title: "Turmwacht", tagline: "Bau Türme und halte den Weg.", theme: "meadow", fromAbove: true, music: "epic", lives: 10, move: "none", buttons: TYPES.map(t => t.n), cast: ["turret", "slime", "boss"],
  status: g => "Gold " + (g.state.gold ?? 0) + " · Welle " + (g.state.wave || 1) + " · " + TYPES[g.state.pick || 0].n + " (" + TYPES[g.state.pick || 0].cost + ")",
  start(g) {
    const s = g.state = { gold: 140, wave: 0, pick: 0 }, X = g.w / 2, Y = g.h / 2 - 60;
    s.path = [[-X - 40, -Y * .6], [X * .55, -Y * .6], [X * .55, 0], [-X * .55, 0], [-X * .55, Y * .7], [X + 40, Y * .7]];
    const foe = (art, hp, v, gold) => g.add({ tag: "enemy", art, x: s.path[0][0], y: s.path[0][1], size: art === "boss" ? 84 : 42, hp, maxHp: hp, i: 1, cold: 0, round: true,
      update(e, dt) { const t = s.path[e.i]; if (!t) { e.gone = true; e.kill(); g.shake(8); g.sfx("hurt"); g.loseLife(); return; } e.cold -= dt; const d = Math.hypot(t[0] - e.x, t[1] - e.y), step = v * (e.cold > 0 ? .5 : 1) * dt; if (d <= step) { e.x = t[0]; e.y = t[1]; e.i++; } else { e.x += (t[0] - e.x) / d * step; e.y += (t[1] - e.y) / d * step; } },
      onDeath(e) { if (e.gone) return; s.gold += gold; g.addScore(gold, e.x, e.y); g.sfx("pop"); g.burst(e.x, e.y); } });
    const wave = () => { s.wave++; g.toast("Welle " + s.wave); const n = 5 + s.wave * 2, hp = 2 + s.wave * 1.2; for (let i = 0; i < n; i++) g.after(i * .7, () => foe(g.pick(["slime", "spider", "zombie"]), hp, 60 + s.wave * 3, 8)); if (s.wave % 4 === 0) g.after(n * .7, () => foe("boss", hp * 9, 40, 80)); g.after(n * .7 + 7, wave); };
    g.after(4, wave); g.toast("Wiese antippen = bauen");
  },
  update(g) { TYPES.forEach((t, i) => { if (g.input.pressed(t.n)) { g.state.pick = i; g.sfx("click"); } }); },
  tap(g, x, y) {
    const s = g.state, T = TYPES[s.pick], P = s.path, old = g.all("tower").find(t => Math.hypot(t.x - x, t.y - y) < 40);
    if (old) { const c = old.T.cost * old.lv; if (s.gold < c) return g.pop(x, y - 30, "Upgrade: " + c); s.gold -= c; old.lv++; old.squash(1.3, 1.3); g.sfx("power"); return g.pop(x, y - 30, "Stufe " + old.lv); }
    const near = P.slice(1).some((b, i) => { const a = P[i], dx = b[0] - a[0], dy = b[1] - a[1], k = g.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(a[0] + dx * k - x, a[1] + dy * k - y) < 48; });
    if (near || s.gold < T.cost) { g.sfx("hurt"); return g.pop(x, y - 30, near ? "Zu nah am Weg" : "Zu wenig Gold"); }
    s.gold -= T.cost; g.sfx("build"); g.ring(x, y); let cd = 0;
    g.add({ tag: "tower", art: T.art, color: T.color, T, lv: 1, x, y, size: 50, update(e, dt) { cd -= dt; const t = g.nearest(e, "enemy", T.r + e.lv * 15); if (!t || cd > 0) return; cd = T.cd; e.squash(.85, 1.15); g.sfx(T.area ? "explode" : "shoot"); const hit = q => { q.hurt(T.dmg * e.lv, e); if (T.slow) q.cold = T.slow; }; if (T.area) { g.explode(t.x, t.y, .5); g.all("enemy").filter(q => g.dist(q, t) < T.area).forEach(hit); } else { hit(t); e.beam = [t.x, t.y, .1]; } } });
  },
  drawBack(g, c) { const P = g.state.path; if (!P) return; for (const [w, col] of [[62, "#8a6a43"], [50, "#c9a36b"]]) { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = "round"; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); } },
  draw(g, c) { for (const t of g.all("tower")) { if (t.beam && t.beam[2] > 0) { t.beam[2] -= 1 / 60; c.strokeStyle = t.T.color; c.lineWidth = 4; c.beginPath(); c.moveTo(t.x, t.y - 10); c.lineTo(t.beam[0], t.beam[1]); c.stroke(); } if (t.lv > 1) g.text("★".repeat(Math.min(5, t.lv - 1)), t.x, t.y + 34, 13, "#ffd23f"); } for (const e of g.all("enemy")) { c.fillStyle = "#0006"; c.fillRect(e.x - 20, e.y - 34, 40, 5); c.fillStyle = "#6bd66b"; c.fillRect(e.x - 20, e.y - 34, 40 * Math.max(0, e.hp / e.maxHp), 5); } }
});`),
    idle: page("Plätzchenwerk", `const SHOP = [["hand", "Zweite Hand", 15, .5], ["person", "Oma", 100, 3], ["oven", "Ofen", 600, 18], ["factory", "Fabrik", 4000, 110], ["ship", "Mondbäckerei", 30000, 800]];
MythosGame({
  title: "Plätzchenwerk", tagline: "Tippen, kaufen, wachsen.", theme: "candy", music: "happy", move: "none", buttons: [], cast: ["cookie", "factory", "person"],
  status: g => g.fmt(g.state.rate || 0) + " pro Sekunde",
  start(g) {
    const s = g.state = Object.assign({ money: 0, own: [0, 0, 0, 0, 0], tap: 1 }, g.save.game); s.rate = 0; s.pop = 1; s.next = 100; while (s.money > s.next) s.next *= 10;
    g.every(3, () => { g.save.game = { money: s.money, own: s.own, tap: s.tap }; });
    // Laden: die Engine zeichnet die Karten, prüft das Geld (g.state.money) und verteuert jeden Kauf.
    g.shop(SHOP.map((x, i) => ({ icon: x[0], name: x[1], text: "+" + g.fmt(x[3]) + " pro Sekunde", cost: x[2], owned: s.own[i], buy() { s.own[i]++; if (i === 0) s.tap++; } })));
    g.every(12, () => { const e = g.add({ tag: "gold", art: "star", x: g.main.x + g.rnd(-120, 120), y: -g.h / 2 + 70, size: 48, vy: 50, life: 7 }); g.pop(e.x, e.y + 40, "Fang mich!"); });
  },
  update(g, dt) { const s = g.state; s.rate = SHOP.reduce((a, x, i) => a + x[3] * s.own[i], 0); s.money += s.rate * dt; if (s.money > s.next) { g.toast(g.fmt(s.next) + " Plätzchen!"); g.confetti(); g.sfx("win"); s.next *= 10; } },
  tap(g, x, y) {
    const s = g.state, star = g.all("gold").find(e => Math.hypot(e.x - x, e.y - y) < 40);
    if (star) { star.kill(); const v = Math.max(50, s.rate * 30); s.money += v; g.pop(x, y, "+" + g.fmt(v)); g.burst(x, y); return g.sfx("power"); }
    if (Math.hypot(x - g.main.x, y - g.main.y) > g.main.r) return;
    const v = s.tap + s.rate * .05; s.money += v; g.addScore(1); s.pop = .88; g.tween(s, { pop: 1 }, .25, "back"); g.pop(x, y - 20, "+" + g.fmt(v)); g.burst(x, y, { n: 5, color: "#c98b4a" }); g.sfx("pop");
  },
  draw(g, c) { const s = g.state, m = g.main; g.text(g.fmt(s.money), m.x, m.y - m.r - 34, 40, "#fff"); g.draw("cookie", m.x, m.y, m.r * 2 * s.pop, m.r * 2 * s.pop, { rot: Math.sin(g.t) * .06 }); }
});`),
  };
  /** Anleitung fürs Modell: Schnittstelle plus das Beispiel, das dem Wunsch am nächsten kommt. all = für den Skill-Text (ohne Auswahl). */
  const GAME_3D_RE = /\b3d\b|3-d|fortnite|ego-?shooter|battle ?royale|first.?person|third.?person|minecraft-?klon|doom|call of duty|\bcs\b|open.?world|insel.*(?:gegner|schieß)/;
  // Erste passende Art gewinnt; schwache Modelle halten sich stark an die Vorlage, also muss das Genre stimmen.
  // Große 3D-Welten; „2D“, „von oben“ oder „retro“ bleiben bei den schlichten Vorlagen
  const VISTA_KINDS = [["city", /spider-?\s?man|spinnen.?mensch|superheld|super-?hero|(?:schwing|swing|enterhaken|grappl|seilwinde)[^.!?\n]{0,60}(?:stadt|city|hochh(?:a|ä)us|wolkenkratzer|skyline|dächer|gebäude)|(?:stadt|city|hochh(?:a|ä)us|wolkenkratzer|skyline|dächer|gebäude)[^.!?\n]{0,60}(?:schwing|swing|enterhaken|grappl)/], ["kick", /freisto|elfmeter|torwart|torschie|torschuss|free.?kick|penalty|fu(?:ß|ss)ball|\bfootball|\bsoccer|\bfifa/], ["ski", /\bski|snowboard|slalom|abfahrt|\bpiste/], ["race", /(?:auto|street|straßen|strassen|car|formel|kart|rallye|sport(?:wagen)?|motorsport)[- ]?.{0,14}(?:renn|racing|race)|renn(?:spiel|wagen|auto|strecke|en fahren)|racing|\bdrift|need for speed|\bforza|gran turismo|mario ?kart|asphalt \d|formel ?1|formula ?1/], ["jet", /\bjets?\b|kampf-?jet|flugzeug|düsenj|top ?gun|flug-?sim|flight ?sim|air ?plane|aircraft|dog-?fight|luftkampf|ace combat|\bpilot/]];
  const VISTA_NOT = /\b2-?d\b|von oben|top.?down|draufsicht|retro|pixel|text-?adventure|flappy|doodle|quiz|manager|tycoon|klicker|clicker|memory|puzzle|karten|tipp-?kick|kicker\b|seitlich/;
  const isVista = (kind) => VISTA_KINDS.some((k) => k[0] === kind);
  const GAME_KINDS = [["puzzle", /^(?!.*(?:snake|schlange|tetris|2048|memory|sudoku|kreuzwort|jigsaw|match.?3|schach|pac.?man))(?=[\s\S]*(?:r(?:ä|ae)tsel|knobel|denkspiel|logikspiel|puzzle|sokoban|rush.?hour|kisten.{0,12}schieb|schiebe|rohr|pipes?\b|leitung|spiegel|prisma|laser.{0,40}(?:lenk|kristall|spiegel)|lights? ?out|lichter aus|entwirr|zugzähler|lösbar|solvable|brain))/], ["swing", /stickman|haken(?!kreuz)|schwing|\bswing|spider-?man|spinnen.?mensch|lian[ea]|pendel|hook/], ["sling", /angry ?birds|schleuder|slingshot|katapult|umwerfen|umschie/], ["platform", /jump.{0,6}run|mario|sonic|platt?former|(?:münz|coin|stern|sammel).{0,60}(?:ausweich|gegner|sammel|spring)/], ["blocks", /tetris|blockfall|fallende bl/], ["fly", /flappy|flatter|helikopter|jetpack|fliegen durch|fliege durch/], ["tower", /tower.?def|turm.?(?:verteid|abwehr|wacht)|verteidig/],
      ["idle", /clicker|klicker|idle|tycoon|cookie|fabrik|imperium|firma|restaurant.*(?:auf|bau)|pizzeria/], ["paddle", /breakout|brick|pong|air.?hockey|paddel|schläger|flipper|pinball/], ["drive", /\bauto(?!m)|rennen|renn(?:spiel|bahn|wagen)|racing|\bcar|verkehr|traffic|fahren|formel/],
      ["cards", /memory|paare|karten|quiz|binär|wort|hangman|galgen|tic.?tac|vier gewinnt|schach|minesweeper|sudoku|rechen|lern/], ["runner", /endless|runner|\brun\b|subway|dino|dachl|geometry|temple/],
      ["board", /snake|schlange|2048|raster|brett|match|pac.?man|labyrinth|sokoban|frogger|puzzle/], ["shmup", /space ?invader|galaga|asteroid|raumschiff|weltraum.*(?:schie|ball|kampf)|shoot.?em|shmup|weltraum|space/],
      ["platform", /jump|platt?form|mario|sonic|level|hüpf|spring/], ["action", /shoot|surviv|überleb|zombie|horde|welle|roguelike|kampf|arena|dungeon|rpg|gegner|waffe/]];
  // ---- Sprache der Antwort: die Anleitungen sind deutsch, deshalb steht die Sprache des Nutzers direkt hinter seiner Nachricht. ----
  const LANGS = [
    ["Deutsch", /(?<!\p{L})(?:ich|und|der|die|das|ist|nicht|ein|eine|einen|mir|mach|mache|bitte|wie|was|warum|kannst|soll|mit|für|auf|auch|wenn|aber|noch|bau|erstelle|erstell|schreib|zeig|hallo|danke|wer|wo|wann|gib|mein|meine|jetzt|geht|ja|nein|weiter|spiel|moin|welche|sind|hast|habe|kein|keine|zu|von|im|den|dem|na|ne|nee|jo|joa|jap|klar|bei|dir|dich|mich|du|mal|lass|doch|schon|dann|hier|oder|sehr|heute|morgen|gestern|sag|sieht|kommt|komm|mehr|nur|nichts|etwas|immer|wieder|warte|passt|genau|stimmt|nochmal|gut|alles|wir|uns|dein|deine|kann|muss|wird|vom|zum|zur|nach|ohne|echt|halt|eben|gerade|leider|gerne|digga|bruder|läuft|gehts|geil|krass)(?!\p{L})|[äöüß]/giu],
    ["English", /(?<!\p{L})(?:the|and|is|are|you|your|what|how|why|when|where|who|can|could|please|make|build|create|write|with|for|this|that|my|me|it|do|does|to|of|an|hello|thanks|show|give|tell|explain|about|not|want|need|should|would|have|from)(?!\p{L})/giu],
    ["Français", /(?<!\p{L})(?:le|la|les|un|une|des|est|et|je|tu|vous|que|qui|pour|avec|dans|bonjour|merci|fais|crée|écris|comment|pourquoi|quel|quelle|moi|mon|ma|sur|pas|peux|du|ce|cette|salut)(?!\p{L})/giu],
    ["Español", /(?<!\p{L})(?:el|la|los|las|un|una|es|y|yo|que|para|con|por|hola|gracias|haz|crea|escribe|cómo|como|qué|cuál|mi|me|en|del|no|puedes|quiero|este|esta|juego)(?!\p{L})|[ñ¿¡]/giu],
    ["Italiano", /(?<!\p{L})(?:il|lo|gli|un|una|è|e|che|per|con|ciao|grazie|fammi|crea|scrivi|come|perché|quale|mio|mia|di|non|puoi|voglio|questo|questa|sono|gioco)(?!\p{L})/giu],
    ["Português", /(?<!\p{L})(?:o|os|as|um|uma|é|e|eu|você|que|para|com|olá|oi|obrigado|obrigada|faça|crie|escreva|como|qual|meu|minha|não|pode|quero|este|isso|jogo)(?!\p{L})|[ãõ]/giu],
    ["Türkçe", /(?<!\p{L})(?:ve|bir|bu|için|nasıl|ne|neden|merhaba|selam|yap|yaz|bana|benim|ile|mı|mi|var|yok|oyun|istiyorum|lütfen|teşekkürler|oluştur)(?!\p{L})|[ğış]/giu],
    ["Polski", /(?<!\p{L})(?:i|w|na|jest|nie|to|jak|co|dla|mi|cześć|dzięki|zrób|napisz|stwórz|proszę|się|czy|moje|gra|grę|dlaczego)(?!\p{L})|[ąęłśżźć]/giu],
    ["Nederlands", /(?<!\p{L})(?:het|een|en|ik|je|jij|van|voor|met|hoe|wat|waarom|hallo|bedankt|maak|schrijf|mijn|niet|kan|kun|dit|dat|zijn|spel|graag)(?!\p{L})/giu],
  ];
  /** Sprache eines Textes: „Deutsch“, „English“, … oder "" (nicht sicher). Code, Links und Befehle zählen nicht mit. */
  function langOf(text) {
    const t = str(text).replace(/```[\s\S]*?(?:```|$)|`[^`]*`|https?:\S+|^\/\S+/gm, " ").slice(0, 3000);
    const script = [["Русский / Українська", /\p{Script=Cyrillic}/gu], ["العربية", /\p{Script=Arabic}/gu], ["日本語", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu], ["한국어", /\p{Script=Hangul}/gu], ["中文", /\p{Script=Han}/gu], ["Ελληνικά", /\p{Script=Greek}/gu], ["हिन्दी", /\p{Script=Devanagari}/gu]].find((x) => (t.match(x[1]) || []).length >= 2);
    if (script) return script[0];
    const n = LANGS.map((l) => [l[0], (t.match(l[1]) || []).length]).sort((a, b) => b[1] - a[1]);
    // Ein einziges kurzes Wort beweist nichts: „Na klar“ ist kein Polnisch, „ne lass mal“ kein Türkisch.
    if (n[0][1] === 1 && !/^(?:Deutsch|English)$/.test(n[0][0]) && (t.match(LANGS.find((l) => l[0] === n[0][0])[1])[0] || "").length <= 3 && t.trim().split(/\s+/).length > 1) return "";
    return n[0][1] && n[0][1] > n[1][1] ? n[0][0] : "";
  }
  const AUTO_TURN = /^\s*(?:Werkzeug-Ergebnis|ARBEITSWEISE|Bevor du fertig|Es sind noch|Noch nicht fertig|Die Tests|Weiter: |Zusammenfassung des bisherigen|\(|\[)/;
  // Ausdrücklicher Wunsch: „bitte auf Deutsch“, „antworte auf Englisch“, „in German please“.
  const LANG_WORDS = [["Deutsch", "deutsch|german|allemand|alemán|tedesco"], ["English", "englisch|english|anglais|inglés|inglese"], ["Français", "franz(?:ö|oe)sisch|french|français"], ["Español", "spanisch|spanish|español"], ["Italiano", "italienisch|italian|italiano"], ["Português", "portugiesisch|portuguese|português"], ["Türkçe", "t(?:ü|ue)rkisch|turkish|türkçe"], ["Polski", "polnisch|polish|polski"], ["Nederlands", "niederl(?:ä|ae)ndisch|dutch|nederlands"], ["Русский / Українська", "russisch|russian|ukrainisch|ukrainian"], ["العربية", "arabisch|arabic"]]
    .map(([n, w]) => [n, rx("(?:auf|in|en|bitte)\\s+(?:" + w + ")" + R + "|" + L + "(?:" + w + ")\\s+(?:bitte|please)" + R + "|^\\s*(?:" + w + ")\\s*[!.]*\\s*$"),
      rx(L + "(?:antwort\\p{L}*|sprich|red(?:e|en)?|answer|reply|respond|speak|talk|réponds|responde)" + R + "[^.\\n]{0,24}(?:" + w + ")" + R + "|" + L + "schreib\\p{L}*(?:\\s+(?:mir|mit mir|bitte|ab jetzt|jetzt|immer|nur|noch))*\\s+(?:auf |in )?(?:" + w + ")" + R + "|^\\s*(?:(?:bitte|please|jetzt|nur|alles)\\s+)*(?:(?:auf|in)\\s+)?(?:" + w + ")(?:\\s+(?:bitte|please))?\\s*[!.]*\\s*$")]);
  const PASTE_MARK = "--- Eingefügter Text ---";
  const linesOf = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean);
  /** Was der Nutzer selbst geschrieben hat, wenn er langen Text eingefügt hat: die kurzen Zeilen davor und dahinter. */
  function ownWords(text) {
    const t = str(text), i = t.indexOf(PASTE_MARK); if (i >= 0) return t.slice(0, i).trim();
    if (t.length < 500) return t;
    const l = linesOf(t), ends = l.slice(0, 2).concat(l.length > 2 ? l.slice(-2) : []).filter((x) => x.length <= 400);
    return ends.join("\n");
  }
  const langCount = (text, name) => { const l = LANGS.find((x) => x[0] === name); return l ? (str(text).replace(/```[\s\S]*?(?:```|$)|`[^`]*`|https?:\S+/g, " ").slice(0, 3000).match(l[1]) || []).length : 0; };
  const HOME = { de: "Deutsch", en: "English", fr: "Français", es: "Español", it: "Italiano", pt: "Português", tr: "Türkçe", pl: "Polski", nl: "Nederlands" };
  /** Ausdrücklich gewünschte Sprache einer Nachricht oder "". „Schreib eine Mail auf Englisch“ meint die Mail, nicht das Gespräch. */
  function askedLang(text) {
    const own = ownWords(text), hit = LANG_WORDS.find((x) => x[2].test(own)); if (hit) return hit[0];
    return LANG_WORDS[0][1].test(own) && !/übersetz|translate/i.test(own) ? "Deutsch" : "";
  }
  /** Sprache des Gesprächs (neueste Nachricht zuerst). Ein Wunsch gilt, bis jemand etwas anderes sagt.
   *  Eingefügter Text entscheidet nie über die Sprache, wenn der Nutzer selbst anders schreibt. home = Sprache des Geräts. */
  const LONG_ASK = /^\W*(?:(?:hi|hey|hello|please|ok|so)\W+)?(?:build|create|make|write|design|develop|implement|add|fix|help|give|show|explain|can you|could you|i (?:want|need|would)|we (?:want|need)|crée|fais|haz|crea|crie|faça|maak|zrób|napisz|bana|bir)(?!\p{L})/iu;
  function chatLang(messages, home) {
    const said = (messages || []).filter((m) => m && m.role === "user").map((m) => typeof m.content === "string" ? m.content : (m.content || []).filter((x) => x && x.type === "text").map((x) => x.text).join("\n")).filter((t) => t && !AUTO_TURN.test(t)).reverse();
    const base = HOME[str(home || (typeof navigator !== "undefined" && navigator && navigator.language) || "").slice(0, 2).toLowerCase()] || "";
    let guess = "";
    for (const t of said.slice(0, 12)) {
      const asked = askedLang(t); if (asked) return asked;
      // Eine nackte Fehlermeldung ist nicht die Sprache des Nutzers: ältere Nachrichten oder das Gerät entscheiden.
      if (errorTalk(t) && t.length < 600 && !langCount(t, base || "Deutsch")) { guess = guess || langOf(t); continue; }
      const all = langOf(t);
      if (t.length < 500 && t.indexOf(PASTE_MARK) < 0) {
        // Kurz, aber gemischt (Fehlermeldung mit deutschem Satz): die Wörter der eigenen Sprache zählen mehr.
        if (all && all !== "Deutsch" && base !== all && langCount(t, base || "Deutsch") >= 2 && langCount(t, all) < 3 * langCount(t, base || "Deutsch")) return base || "Deutsch";
        // „behebe das: TypeError …“: Der Anfang ist vom Nutzer, der Rest eine Meldung.
        if (all && base && all !== base && /error|exception|failed|warning|:\s/i.test(t) && langOf(t.split(/\s+/).slice(0, 4).join(" ")) === base) return base;
        if (all) return all; continue;
      }
      // Eine einzelne Zeile dreht die Sprache nur um, wenn sie klar anders ist („test.js: eigene Tests“ ist kein Englisch).
      const own = linesOf(ownWords(t)).map((l) => { const n = langOf(l), c = n && langCount(l, n), d = all && langCount(l, all); return n && n !== all && c > 2 * d && (c >= 2 || !/[.{}<>;=_/\\]\w/.test(l)) ? n : ""; }).filter(Boolean);
      if (own.length) return own.includes(base) ? base : own[0];
      if (t.indexOf(PASTE_MARK) >= 0) { const l = langOf(ownWords(t)); if (l) return l; }
      // Lang, aber selbst geschrieben („Baue mir …“, „Build me …“) statt nur eingefügt: Dann zählt die Sprache des Auftrags.
      if (all && (all === "Deutsch" || LONG_ASK.test(t.slice(0, 300)))) return all;
      guess = guess || all;
    }
    return guess && base || guess;
  }
  /** Hinweis direkt hinter der Nachricht. Bei Deutsch nur, wenn sonst eingefügter Text in anderer Sprache das Modell mitzieht. */
  function langNote(lang, last) {
    if (lang === "Deutsch") { const l = last ? langOf(last) : ""; return last && (askedLang(last) || l && l !== "Deutsch" || str(last).length > 1500) ? "(Antworte auf Deutsch, auch wenn eingefügter Text, Code oder frühere Nachrichten in einer anderen Sprache sind.)" : ""; }
    return lang ? "(Answer in " + lang + ", the language of my message – including headings, buttons and every text inside files or games. Do not answer in German.)" : "";
  }
  const lastSaid = (messages) => { const m = (messages || []).filter((x) => x && x.role === "user").pop(), c = m && m.content; return typeof c === "string" ? c : (c || []).filter((x) => x && x.type === "text").map((x) => x.text).join("\n"); };
  // Gedankenspiel („Wenn du ein Mensch wärst …“) oder Rolle: mitspielen statt erklären, dass man eine KI ist.
  const WHAT_IF = rx(L + "(?:wenn|falls|angenommen|stell dir vor|nehmen wir an|was wäre|wärst du|hättest du|würdest du)" + R + "[^.!?\\n]{0,120}?" + L + "(?:wärst|wärest|wäre|hättest|hätte|könntest|würdest|müsstest|dürftest)" + R);
  const WHAT_IF_YOU = rx(L + "(?:du|dir|dich|dein\\p{L}*)" + R);
  const PRETEND = rx(L + "(?:tu (?:mal )?so,? als|schlüpf\\p{L}* in die rolle|rollenspiel|als (?:ein )?mensch|if you were|imagine you|pretend|role-?play|what would you do if you)");
  const PLAY_NOTE = "(Das ist ein lustiges Gedankenspiel oder eine Rolle. Spiel mit und erzähl in der Ich-Form, als wäre es wirklich so: locker, konkret, mit eigenen Vorlieben und einer Prise Humor. Beginne direkt mit der Geschichte oder Antwort, ohne Vorbemerkung über dich als KI.)";
  function playNote(messages) {
    const m = (messages || []).filter((x) => x && x.role === "user").pop(); if (!m) return "";
    const t = typeof m.content === "string" ? m.content : (m.content || []).filter((x) => x && x.type === "text").map((x) => x.text).join("\n");
    if (!t || t.length > 1500 || AUTO_TURN.test(t) || gameWish(t)) return "";
    return PRETEND.test(t) || ROLE.test(t) || (WHAT_IF.test(t) && WHAT_IF_YOU.test(t) && !/\b(?:code|datei|programm|website|app|bug|fehler|funktion)\b/i.test(t)) ? PLAY_NOTE + (chatLang(messages) === "Deutsch" ? " (Antworte auf Deutsch.)" : "") : "";
  }
  /** Alle Bilder des Gesprächs in der Reihenfolge, in der sie kamen: Nummer n heißt in Spielen „mythos-bild-n“. */
  function gamePics(messages) {
    const out = [], add = (u) => { if (u && !out.includes(u)) out.push(u); };
    for (const m of messages || []) {
      if (!m || m.shot || (m.role === "user" && AUTO_TURN.test(textOf(m)))) continue; // Prüf-Screenshots zählen nicht
      if (m.role === "user") { (Array.isArray(m.content) ? m.content : []).forEach((x) => { if (x && x.type === "image_url") add(x.image_url && x.image_url.url); else if (x && x.type === "image" && x.source) add(x.source.url || "data:" + x.source.media_type + ";base64," + x.source.data); }); (m.images || []).forEach((x) => add("data:" + x.media_type + ";base64," + x.data)); }
      else if (typeof m.content === "string") (m.content.match(/https:[^\s)"'<>]+\/chat-uploads\/[^\s)"'<>]+\.(?:png|jpe?g|webp)/gi) || []).forEach(add);
    }
    return out;
  }
  const PIC_REF = /(["'])mythos-bild-(\d+)(?:\.\w+)?\1/g;
  /** Platzhalter in fertigen Spielen durch die echten Bilder ersetzen. */
  const fillPics = (text, pics) => (!pics || !pics.length ? str(text) : str(text).replace(PIC_REF, (_a, q, n) => q + (pics[n - 1] || pics[pics.length - 1]) + q));
  function picNote(messages) {
    const list = messages || [], pics = gamePics(list), m = list.filter((x) => x && x.role === "user").pop(); if (!pics.length || !m) return "";
    const t = textOf(m);
    if (AUTO_TURN.test(t) || !(gameWish(t) || list.some((x) => x && x.role === "assistant" && typeof x.content === "string" && x.content.includes(GAME_FILE)))) return "";
    const n = pics.length, kind = gameKind(t), line = kind !== "three" && !isVista(kind) && /g\.add\(\{ tag: "player", art: "\w+"[^}]*\}\)/.exec(GAME_EXAMPLES[kind] || "");
    const set = "images: { held: \"mythos-bild-" + n + "\" }";
    const big = (_a, k, v) => k + ": " + Math.round(v * 1.45);
    return "(Im Chat " + (n > 1 ? "sind " + n + " Bilder: mythos-bild-1 bis mythos-bild-" + n + ", das neueste ist mythos-bild-" + n : "ist ein Bild: mythos-bild-1") + ". Soll es ins Spiel, dann NUR so: Einstellung " + set + " und bei der Figur art: \"held\" (in 3D g.model(\"held\", …))." + (line ? " In der Vorlage wird die Spielfigur damit zu: " + line[0].replace(/art: "\w+"/, "art: \"held\"").replace(/\b(h|size): (\d+)/g, big) + ". Den Rest der Vorlage behalten und ausbauen." : "") + " Der Hintergrund wird von selbst entfernt. Keine anderen Bild-Adressen erfinden.)";
  }
  const MODEL_3D = /\b3[ -]?d[ -]?(?:modell?e?|figure?n?|objekte?|object|druck\w*|print\w*|scan|version|charakter|character|statue|form)\b|\b(?:in|zu|als|to|into|as|nach)\s+(?:ein(?:e|em|er)?\s+|an?\s+|echte[srmn]?\s+|real\s+)*3[ -]?d\b|\b(?:glb|gltf|stl|obj)[ -]?(?:datei|file|modell?)\b/i;
  /** Wunsch „mach aus dem Bild ein 3D-Modell“? Dann braucht es ein Bild im Gespräch. */
  const modelWish = (text, pics) => !!(pics && pics.length) && MODEL_3D.test(str(text)) && !/\b(?:was|wie|warum|what|how|why)\b[^.!?]*\?\s*$/i.test(str(text));
  /** form3d: Name des verbundenen Connectors „Bild zu 3D“, "" = nicht verbunden (Mythos Code), undefined = Website/iPhone. */
  function modelNote(messages, form3d) {
    const list = messages || [], m = list.filter((x) => x && x.role === "user").pop(); if (!m) return ""; const t = textOf(m), pics = gamePics(list);
    if (AUTO_TURN.test(t) || !pics.length) return ""; const n = pics.length, game = gameWish(t);
    if (!modelWish(t, pics) && !(form3d && game && gameKind(t) === "three")) return "";
    if (form3d) return "(Echtes 3D-Modell aus dem Bild: zuerst <tool>" + JSON.stringify({ name: "mcp", server: form3d, tool: "bild_zu_3d", args: { bild: "mythos-bild-" + n, ziel: "modell.glb", ...(game ? { detail: "schnell" } : {}) } }) + "</tool> – das dauert ein paar Minuten und macht auch Seiten und Rückseite." + (game ? " Danach im 3D-Spiel: images: { held: \"modell.glb\" } und g.model(\"held\", { x, z, tall: 1.8 })." : " Danach nur kurz sagen, wo GLB und HTML-Datei liegen. Kein Modell selbst aus Code nachbauen.") + ")";
    if (game) return "";
    if (form3d === "") return "(Dafür gibt es den kostenlosen Connector „Bild zu 3D“, er ist hier noch nicht verbunden: Connectoren → „Bild zu 3D“ → Verbinden, im Terminal /connectoren bild3d. Er lädt einmalig rund 545 MB und baut dann ohne Limit echte Modelle samt Rückseite auf diesem PC. Sag das in zwei Sätzen und bau kein Ersatz-Modell aus Code.)";
    return "(Echte 3D-Modelle samt Rückseite baut Mythos Code am PC kostenlos: dort Connectoren → „Bild zu 3D“ → Verbinden, dann Bild schicken. Hier geht nur eine einfache Figur, die vorne wie das Bild aussieht: eine HTML-Datei mit <script src=\"" + GAME_FILE + "\"></script><script>MythosGame.model({ title: \"…\", image: \"mythos-bild-" + n + "\" })</script>, drehbar und als 3D-Datei speicherbar. Bau genau diese Seite und sag ehrlich in einem Satz dazu, dass die Rückseite nur geschätzt flach ist und das richtige Modell in Mythos Code entsteht.)";
  }
  /** Website und iPhone: „Mach das Bild zu 3D“ ist sofort fertig – die Seite steht fest, kein Modell muss sie schreiben (schwache bauten sonst Kugeln statt des Bildes).
      Gibt den ganzen Antworttext samt Datei zurück oder null. pics: Bildadressen im Gespräch, das neueste zuletzt. */
  function modelAnswer(text, pics) {
    const t = str(text); if (/^\s*\//.test(t) || !modelWish(t, pics) || gameWish(t)) return null;
    const en = langOf(t) === "en", src = str(pics[pics.length - 1]).replace(/["<>\\]/g, ""), title = en ? "3D model" : "3D-Modell";
    return (en ? "Here is your picture as a 3D figure. Drag to turn it, pinch to zoom, and the slider changes the depth. **Save 3D file** gives you a GLB for Blender or 3D printing."
      : "Hier ist dein Bild als 3D-Figur. Wischen dreht sie, mit zwei Fingern zoomst du, und der Regler ändert die Tiefe. **3D-Datei speichern** gibt dir eine GLB für Blender oder den 3D-Druck.")
      + "\n\n```datei:3d-modell.html\n<!doctype html><html lang=\"" + (en ? "en" : "de") + "\"><head><meta charset=\"utf-8\"><title>" + title + "</title></head><body>\n<script src=\"" + GAME_FILE + "\"></script>\n<script>\nMythosGame.model({ title: \"" + title + "\", image: \"" + src + "\" });\n</script></body></html>\n```\n\n"
      + (en ? "The back is only estimated from the outline. A full model with real sides and back is made for free on your PC in Mythos Code: Connectors → “Bild zu 3D”."
      : "Die Rückseite ist hier nur aus dem Umriss geschätzt. Ein volles Modell mit echten Seiten und Rückseite baut Mythos Code kostenlos am PC: Connectoren → „Bild zu 3D“.");
  }
  /** Platzhalter „mythos-bild-n“ in Werkzeug-Angaben durch die echten Bilder ersetzen. */
  const fillArgs = (v, pics) => (typeof v === "string" ? (/^mythos-bild-(\d+)(?:\.\w+)?$/.test(v) && pics && pics.length ? pics[+/\d+/.exec(v)[0] - 1] || pics[pics.length - 1] : v) : Array.isArray(v) ? v.map((x) => fillArgs(x, pics)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillArgs(x, pics)])) : v);
  /** Alles, was direkt hinter die letzte Nutzer-Nachricht gehört: Spiele-Engine und Sprache. Geht nur ans Modell, nie in den Verlauf. */
  // Rätsel, Rechnen, Zählen: schwache Modelle nennen sonst zuerst ein Ergebnis und merken beim Begründen, dass es falsch ist
  const LOGIC_RE = /r(?:ä|ae)tsel(?!haft)|denksport|knobel|logik(?:aufgabe|frage)|riddle|brain ?teaser|logic (?:puzzle|problem)|wahrscheinlichkeit|probability|wie ?viele?\b[^.\n]{3,}\?|how (?:many|much|old|long|far)\b[^.\n]{3,}\?|berechne|rechne\b|calculate|solve\b|löse\b|textaufgabe|gleichung|equation|reihenfolge\b[^.\n]*\?|in (?:what|which) order|wer (?:ist|war|hat|sitzt|wohnt|lügt|sagt)[^.\n]*\?[\s\S]*$/i;
  const RULES_RE = /(?:nicht|kein|genau|direkt|höchstens|mindestens|doppelt|halb|älter|jünger|links|rechts|vor|hinter|zwischen|lügt|wahrheit|not|exactly|directly|twice|half|older|younger|left|right|before|behind|between|lies|truth|each|jede[rnms]?|pro|per|\d+)(?![\p{L}])/giu;
  function logicWish(text) {
    const t = str(text);
    return t.length < 2500 && !/```|https?:|\bhtml\b|\bcode\b/i.test(t) && !gameWish(t) && LOGIC_RE.test(t) && (t.match(RULES_RE) || []).length >= 2;
  }
  const LOGIC_NOTE = "(Arbeite zuerst knapp jede Möglichkeit bzw. jeden Rechenschritt ab und prüfe dabei jede Bedingung einzeln. Nenne das Ergebnis erst danach, als letzten Satz und fett. Kündige vorher kein Ergebnis an. Passt keine Möglichkeit, sag klar, dass die Angaben sich widersprechen, und welche; passen mehrere, nenne alle.)";
  const MATH_NOTE = "(Rechne zuerst in wenigen kurzen Zeilen vor und nimm die übliche Bedeutung der Angaben. Nenne das Ergebnis erst danach, als letzten Satz und fett.)";
  function logicNote(messages) {
    const m = (messages || []).filter((x) => x && x.role === "user").pop(), c = m && m.content;
    const t = typeof c === "string" ? c : (c || []).filter((x) => x && x.type === "text").map((x) => x.text).join("\n");
    return !AUTO_TURN.test(t) && logicWish(t) ? (/reihenfolge|order\b|wer (?:ist|hat|sitzt|wohnt|lügt|sagt)|r(?:ä|ae)tsel|riddle|puzzle|logik/i.test(t) ? LOGIC_NOTE : MATH_NOTE) : "";
  }
  function lastTurn(messages, opts) {
    messages = slimHistory(messages);
    const change = opts && opts.edits ? editNote(messages) : "", real = modelNote(messages, opts && opts.form3d);
    const last = (messages || []).filter((m) => m && m.role === "user").pop(), widget = !!last && isWidget(last.content);
    const note = [widget ? "" : change || buildNote(messages), playNote(messages), widget ? "" : logicNote(messages), widget ? "" : real || picNote(messages), langNote(chatLang(messages, opts && opts.home), lastSaid(messages))].filter(Boolean).join("\n\n"), list = change || widget ? (messages || []) : gameTurn(messages);
    if (!note || !list.length) return list;
    const i = list.map((m) => m && m.role).lastIndexOf("user"), m = list[i];
    if (!m) return list;
    const out = list.slice();
    out[i] = Object.assign({}, m, { content: typeof m.content === "string" ? m.content + "\n\n" + note : m.content.concat({ type: "text", text: note }) });
    return out;
  }
  // ---------- Anleitung nach Bedarf ----------
  // Jede Frage bekam früher alle Anleitungen und alle Werkzeuge mit (bis 100.000 Zeichen). Das kostet Sekunden bis Minuten
  // vor dem ersten Wort. Hier wird ausgewählt, was genau diese Frage braucht. Der Rest bleibt über werkzeuge_zeigen erreichbar.
  const SHOW_TOOL = "werkzeuge_zeigen";
  const UI_TOPICS = [
    ["cards", /empfehl|vorschl(?:ä|ae)g|ideen|\btipps\b|\bbeste|\btop ?\d|steckbrief|recommend|\bideas\b|\bbest\b/i],
    ["compare", /vergleich|unterschied|\bvs\.?\b|versus|besser\b|\boder\b.*\?|compare|difference|better/i],
    ["choice", /vergleich|auswahl|entscheid|compare|choose/i],
    ["calculator", /rechner|sparplan|zins|pythagoras|\bregler\b|calculator|simulat/i],
    ["chart", /diagramm|chart|\bgraph|statistik|entwicklung (?:der|von|mein)|verlauf (?:der|von|mein)|ausgaben|plot\b/i],
    ["stats", /statistik|kennzahl|\bstats\b/i],
    ["formula", /formel|gleichung|pythagoras|physik|mathe|formula|equation/i],
    ["table", /tabelle|(?:ü|ue)bersicht|\btable\b|overview/i],
    ["steps", /anleitung|schritt|rezept|\bwie (?:geht|mach|bau|kann ich|funktioniert)|how (?:to|do)|tutorial|recipe/i],
    ["timeline", /zeitplan|tagesplan|ablauf|stundenplan|trainingsplan|lernplan|\bplan(?:e|en)?\b|schedule|timeline|itinerary/i],
    ["map", /karte\b|route|ausflug|reise|urlaub|st(?:ä|ae)dtetrip|sehensw|\bmap\b|\btrip\b|travel/i],
    ["checklist", /checkliste|packliste|einkaufsliste|to-?do|aufgabenliste|lernplan|trainingsplan|checklist/i],
    ["question", /\b(?:hilf mir|berate|welche[rs]? .* passt|help me (?:choose|decide))/i],
    ["quiz", /quiz|frag mich ab|abfragen|teste mich|test me|vokabel/i],
    ["gallery", /bilder von|fotos|galerie|pictures|\bphotos/i],
    ["image", /\bbild|foto|zeig|aussehen|sieht .* aus|wer ist|who is|show me|picture|\bphotos?\b|sehensw|\bhunderasse|\bauto\b|\btier\b/i],
    ["ECHTE FOTOS", /\bbild|foto|zeig|aussehen|sieht .* aus|wer ist|who is|show me|picture|\bphotos?\b|sehensw|steckbrief|hunderasse|\btier\b/i],
    ["prompt", /\bprompt/i],
    ["draft", /draft|20.?(?:€|euro|dollar).{0,3}(?:spiel|draft)/i],
    ["SPIELE", /spiel(?:en)? (?:wir|mit mir)|ein spiel spielen|partyspiel|imposter|wer bin ich|play a game/i],
    ["partygame", /imposter|wer bin ich/i],
    ["buttons", /quiz|vergleich|\bplan(?:e|en)?\b/i],
  ];
  /** Kurzer Gruß oder Dank: braucht gar keine Anleitung. */
  const smallTalk = (t) => t.length < 60 && !/[?]/.test(t.replace(/wie geht'?s?(?: es)?(?: dir)?(?: heute)?\s*\?|how are you\s*\?|was geht\s*\??|what'?s up\s*\??/i, "")) &&
    /^\W*(?:hi+|hey+|hallo+|hello|moin|servus|yo|na\b|guten (?:morgen|tag|abend)|gute nacht|good (?:morning|night|evening)|danke|thanks|thank you|ok(?:ay)?|super|cool|nice|passt|perfekt|geil|alles klar|test|wie geht|how are|was geht|what'?s up)/i.test(t);
  const BUILDS = rx(L + "(?:bau|erstell|mach|schreib|programmier|entwickl|generier|entwirf|(?:ü|ue)berarbeit|(?:ä|ae)nder|reparier|korrigier|fix|build|create|make|write|code|design|develop|add|change)\\p{L}*");
  const BIG = /projekt|website|webseite|landing|\bapp\b|\bspiel\b|\bgame\b|komplett|ausf(?:ü|ue)hrlich|recherch|referat|hausarbeit|kapitel|mehrere|programm|project|research|full\b|essay|\bcode\b/i;
  const FILEISH = /datei|\bfile|html|\bpdf\b|word\b|excel|\bcsv\b|\.\w{2,4}\b|tabelle|dokument|document|skript|script|website|webseite|\bseite\b|spiel|\bgame|\bapp\b|\blogo|\bsvg|\bcode\b|programm|download|bewerbung|lebenslauf|pr(?:ä|ae)sentation|kalender|export|\bzip\b/i;
  // Bauauftrag: ein kurzer Satz und los, statt langer Vorrede.
  const BUILD_DE = /^\W*(?:(?:hey|hi|hallo|bitte|mythos|kannst du|k(?:ö|oe)nntest du|ich will,? dass du|und)[\s,]+)*(?:bau|erstell|mach|programmier|schreib|entwickl|entwirf|code)e?\s+(?:(?:mir|uns|bitte|mal|doch|jetzt|kurz)\s+)*(eine[nrms]?|ein)\s+(.+)/i;
  const BUILD_ASK = /^\W*(?:(?:hey|hi|hallo|bitte|mythos)[\s,]+)*(?:kannst|k(?:ö|oe)nntest|w(?:ü|ue)rdest) du\s+(?:(?:mir|uns|bitte|mal|doch|jetzt|kurz)\s+)*(eine[nrms]?|ein)\s+(.+?)\s+(?:bauen|erstellen|machen|programmieren|schreiben|entwerfen)/i;
  const BUILD_EN = /^\W*(?:(?:hey|hi|hello|please|mythos|can you|could you|and)[\s,]+)*(?:build|create|make|write|code|design)\s+(?:(?:me|us|please)\s+)*(?:an?)\s+(.+)/i;
  /** „Bau mir ein cooles Snake-Puzzle mit …“ → {mine: "dein cooles Snake-Puzzle", de: true}. null = kein Bauauftrag für etwas Fertiges. */
  // „Was könntest du mir bauen?“ ist eine Frage nach Ideen, kein Bauauftrag.
  const IDEA_THING = "(?:spiel\\p{L}*|game\\p{L}*|app|apps|website|webseite|seite|tool|projekt|programm|film|animation|site|project)";
  const IDEA = [
    rx(L + "was" + R + "[^.!?\\n]{0,40}?" + L + "(?:könntest|kannst|würdest|koenntest|wuerdest|soll|sollen|sollst)" + R + "[^.!?\\n]{0,50}?" + L + "(?:bauen|machen|programmieren|erstellen|basteln|coden|entwickeln|baun)"),
    rx(L + "was" + R + "[^.!?\\n]{0,40}?" + L + "(?:könntest|kannst|würdest|koenntest|wuerdest)" + R + "[^.!?\\n]{0,50}?" + L + IDEA_THING),
    rx(L + "(?:was für|welche[srnm]?)\\s+(?:ein(?:e[nsr]?)?\\s+)?(?:\\p{L}+\\s+){0,2}?" + IDEA_THING + R + "[^.!?\\n]{0,30}?" + L + "(?:könntest|kannst|würdest|soll|sollte|könnte|wäre|empfiehl|wollen)"),
    rx(L + "ideen?" + R + "[^.!?\\n]{0,40}?" + L + IDEA_THING), rx(L + IDEA_THING + "-?ideen?" + R), rx(L + "schlag" + R + "[^.!?\\n]{0,60}?" + L + IDEA_THING + "[^.!?\\n]{0,30}?" + L + "vor" + R),
    /\bwhat\b[^.!?\n]{0,40}\b(?:could|can|would|should) (?:you|we|i)\b[^.!?\n]{0,24}\b(?:build|make|create|code)\b/i, /\bideas?\b[^.!?\n]{0,30}\b(?:game|app|website|project)s?\b/i, /\b(?:which|what) (?:game|app|website)s?\b[^.!?\n]{0,24}\b(?:could|can|would|should)\b/i,
  ];
  function ideaWish(text) {
    const t = str(text).trim(); if (!t || t.length > 400 || TEXT_WORK.test(t)) return false;
    if (/(?:^|[.!?,\n]\s*|\bund )(?:dann )?(?:bau|mach|erstell|programmier|build|make|create)e?\s+(?:es|das|sie|ihn|mir|uns|it|me)\b(?![^.!?\n]{0,30}\bideen?\b)/i.test(t)) return false; // „… und bau es gleich“
    return IDEA.some((r) => r.test(t));
  }
  const IDEA_NOTE = "(Der Nutzer fragt nach Ideen. Bau noch nichts: kein Code, keine Datei. Beginne mit EINEM lockeren Satz, der auf seine Lage eingeht. Dann genau drei Ideen, die sich stark unterscheiden, also kein Snake, kein gewöhnlicher Runner, kein Quiz. Jede bekommt einen fetten Namen und höchstens zwei kurze Sätze in einfacher Sprache: Was drücke ich, was passiert dann, und was ist der gemeine oder lustige Haken? Man muss es sofort vor sich sehen und verstehen. Verboten sind Nebel, Geheimnisse, Muster, Rhythmus des Lichts und andere vage Wörter. So klingt eine gute Idee: „**Dachdieb** – Du springst nachts von Dach zu Dach und klaust Gold. Je mehr du trägst, desto schwerer springst du, also: noch einen Barren oder lieber abhauen?“ Erfinde eigene. Keine Emojis, keine Nummern, keine Liste von Funktionen. Sag danach in einem Satz, welche du nehmen würdest und warum. Schließe mit einem Block für die Knöpfe ab, für JEDE der drei Ideen einer, und schreib danach nichts mehr. So sieht er bei der Beispielidee aus:\n```mythos-ui\n{\"type\":\"buttons\",\"items\":[{\"label\":\"Dachdieb bauen\",\"prompt\":\"Bau mir Dachdieb: nachts von Dach zu Dach springen und Gold klauen, mit jedem Barren springt man schwerer\"}]}\n```)";
  function buildWish(text) {
    if (ideaWish(text)) return null;
    const t = str(text).trim(); if (!t || /^\//.test(t) || t.length > 6000) return null;
    const de = BUILD_DE.exec(t) || BUILD_ASK.exec(t), en = de ? null : BUILD_EN.exec(t); if (!de && !en) return null;
    if (!gameWish(t) && !FILEISH.test(t)) return null;
    let what = str(de ? de[2] : en[1]).split(/[\n.!?;:,()]|\s(?:mit|wo|bei|in dem|in der|das|der|die|als|für|und|aus|with|where|that|which|as|for|and|in)\s/i)[0].replace(/["„“”*`]/g, "").replace(/\s+(?:bauen|erstellen|machen|programmieren|schreiben)$/i, "").trim();
    if (what.length > 60) what = what.slice(0, 60).replace(/\s+\S*$/, "");
    if (what.length < 3) return null;
    return { mine: (de ? "d" + de[1].toLowerCase() : "your") + " " + what, de: !!de };
  }
  /** Statuszeile vom ersten Moment an: „Baut dein cooles Snake-Puzzle …“ („“ = kein Bauauftrag). */
  function buildStatus(text) { const b = buildWish(text); if (b && gameWish(text) && likeKnown(text)) return b.de ? "Baut dir ein eigenes Spiel …" : "Building you an original game …"; return b ? (b.de ? "Baut " : "Building ") + b.mine + " …" : ""; }
  /** Große Wünsche verdienen einen kurzen Plan, kleine nicht. */
  const bigWish = (t) => str(t).length > 170 || /\b3[- ]?[dD]\b|wie (?:in |bei )?[A-ZÄÖÜ]\p{L}+|open.?world|realistisch|richtig (?:gut|krass|geil)|komplett|alle funktionen|mit backend|multiplayer|wie das echte|like [A-Z]\w+|full(?:y)?[- ]featured/u.test(str(t));
  /** Nennt der Wunsch ein bekanntes Spiel, einen Film oder eine Figur als Vorbild? Dann entsteht ein eigenes Spiel mit diesem Spielgefühl. */
  const KNOWN = /spider-?\s?man|batman|superman|marvel|\bdc\b|disney|pixar|pok(?:é|e)mon|pikachu|\bmario\b|luigi|zelda|sonic|kirby|minecraft|fortnite|roblox|among us|brawl stars|clash (?:of|royale)|\bgta\b|grand theft|call of duty|\bcod\b|god of war|star ?wars|harry potter|naruto|dragon ?ball|one piece|sims|subway surfers|angry birds|geometry dash|hello kitty|squid game|red dead|elden ring|overwatch|league of legends|valorant/i;
  const likeKnown = (t) => KNOWN.test(str(t));
  /** Großer Bauwunsch, den Mythos an der Werkbank selbst baut (Spiel, 3D, App); Websites und Filme haben ihre eigene Engine. */
  /** Lange Beschreibung eines Spiels oder Programms („Baue ein Spiel, in dem … Steuerung: … Level: …“): auch das ist ein großer Bauauftrag. */
  const longBrief = (t) => { const s = str(t), h = s.slice(0, 400); return s.length > 400 && !/```|<html|<!doctype/i.test(s) && !TEXT_WORK.test(h) && /\b(?:bau\w*|erstell\w*|entwickl\w*|programmier\w*|mach\w*|build|create|develop|make|implement\w*|design)\b/i.test(s) && (gameWish(h) || (/\bapp\b|programm|simulat|\btool\b|rechner|editor/i.test(h) && !siteWish(h) && !filmWish(h))); };
  const bankWish = (t) => longBrief(t) || !!buildWish(t) && bigWish(t) && (gameWish(t) || /\b3-?d\b|\bapp\b|programm|tool\b|simulat|spider|\bgta\b|minecraft|fortnite/i.test(str(t))) && !siteWish(t) && !filmWish(t);
  /** Gehört die Nachricht zum Projekt, das in diesem Chat gebaut wurde (weiterbauen, ändern, Fehler melden)? Fragen, Dank und andere Themen nicht. */
  function projectTalk(text) {
    const t = str(text).trim(); if (!t || t.length > 3000 || TEXT_WORK.test(t) || smallTalk(t)) return false;
    if (errorTalk(t)) return true;
    if (/^(?:bau|bitte\s+)?\s*(?:weiter|mach weiter|bau weiter|continue|go on|keep going)\b/i.test(t)) return true;
    if (/^(?:was|wer|wie viel|wieso|warum|wann|wo|kannst du mir (?:sagen|erklären)|erklär|what|why|who|when|how much)(?=\s)/i.test(t) && !/geht nicht|klappt nicht|kaputt|schwarz|broken|doesn.t work/i.test(t)) return false;
    return /(?:^|[^\p{L}])(?:geht nicht|klappt nicht|funktioniert nicht|kaputt|fehlt|fehler|bug|schwarz|ruckelt|hängt|zu (?:groß|klein|schnell|langsam|dunkel|hell|leise|laut|schwer|leicht)|mach(?:e|st)?|füg|änder|verbesser|beheb|reparier|korrigier|korrigiert|fix|ersetz|entfern|noch (?:mehr|ein|eine)|statt|soll(?:en|te)?|spiel|figur|held|gegner|kamera|steuerung|level|welt|knopf|add|make|change|remove|broken|doesn.t work|should)(?=$|[^\p{L}]|[a-zäöü]{0,4}(?=$|[^\p{L}]))/iu.test(t);
  }
  /** Große Datei aus diesem Chat als Projekt für die Werkbank, damit Änderungen in kleinen Schritten laufen statt in einer Riesenantwort. null = passt nicht. */
  function adoptFile(messages, text) {
    if (!projectTalk(text)) return null;
    const f = latestFiles(messages).find((x) => /<html[\s>]/i.test(x.code)); if (!f || f.code.length < 9000 || /src=["'][^"']*mythos-(?:spiel|film|web)\.js/i.test(f.code)) return null;
    const first = (messages || []).find((m) => m && m.role === "user" && textOf(m).trim().length > 12), title = (/<title>([^<]{1,60})/i.exec(f.code) || [])[1] || "Projekt";
    return { title: title.trim(), files: { "index.html": f.code }, wish: textOf(first).slice(0, 6000) || title, log: ["Bisheriger Stand aus dem Chat übernommen."] };
  }
  // ---------- Zwischennachrichten: Mythos antwortet sofort, der Bau läuft daneben weiter ----------
  /** Regeln für die schnelle Antwort. o = {wish, doing, done: [letzte Schritte]} */
  function sideRules(o) {
    const x = o || {}, done = (x.done || []).filter(Boolean).slice(-4).map((s) => "- " + str(s).replace(/\s+/g, " ").slice(0, 220)).join("\n");
    return "Du bist Mythos. Du arbeitest gerade an einer Aufgabe, und der Nutzer schreibt dir dazwischen. Antworte ihm sofort in 1 bis 3 kurzen Sätzen, locker wie ein Kollege, in seiner Sprache. Die Arbeit läuft währenddessen weiter.\n" +
      "Fragt er etwas, beantworte es. Will er etwas ändern, ergänzen oder korrigieren, sag kurz, was du jetzt aufnimmst, und häng ganz ans Ende: [AUFTRAG: der Wunsch vollständig in seinen Worten]. Bei reinen Fragen, Lob oder Dank lässt du das weg.\n" +
      "Kein Code, keine Listen. Sag nie, etwas sei schon geändert oder fertig, was unten nicht als erledigt steht, und nenn keine erfundenen Zeiten.\n\nDEINE AUFGABE:\n" + (str(x.wish).replace(/```[\s\S]*?(?:```|$)/g, "[Code]").trim().slice(0, 900) || "(steht im Chat)") +
      (done ? "\n\nSCHON ERLEDIGT:\n" + done : "") + "\n\nGERADE DRAN:\n" + (str(x.doing).trim().slice(0, 200) || "Mythos arbeitet am nächsten Schritt.");
  }
  const SIDE_WISH = /(?:^|[^\p{L}])(?:mach|bau|änder|füg|nimm|entfern|lösch|ersetz|verbesser|benutz|nutz|verwend|achte|vergiss nicht|soll|sollen|sollte|muss|bitte|lieber|statt|nicht so|stopp|make|add|change|remove|use|should|instead|please|don.t)/iu;
  /** Klar ein Auftrag (kein „?“ am Ende)? Dann geht er sofort an die laufende Arbeit, ohne auf die schnelle Antwort zu warten. */
  const sideWish = (t) => SIDE_WISH.test(str(t)) && !/\?\s*$/.test(str(t));
  /** Antwort zerlegen: Text für den Nutzer und (falls nötig) der Auftrag an die laufende Arbeit. Ein Wunsch geht nie verloren. */
  function sideSplit(answer, asked) {
    const raw = noAnswer(answer) ? "" : str(answer), i = raw.search(/\[\s*AUFTRAG\b/i), m = i < 0 ? null : raw.slice(i).match(/^\[\s*AUFTRAG\s*:?\s*([\s\S]*?)\]?\s*$/i), text = (i < 0 ? raw : raw.slice(0, i)).trim(), q = str(asked).trim();
    const wish = !!m || (!text && !/\?\s*$/.test(q)) || sideWish(q);
    if (!text && !wish) return { text: langOf(q) === "en" ? "I'm still on it. I'll answer that right after this step." : "Ich bin noch mittendrin. Das beantworte ich dir direkt nach diesem Schritt.", task: q };
    return { text: text || (langOf(q) === "en" ? "Got it. I'll include that in the next step." : "Alles klar, das nehme ich beim nächsten Schritt mit auf."), task: wish ? q : "" };
  }
  /** So kommt die Nachricht bei der laufenden Arbeit an. */
  const sideNote = (tasks) => { const l = [].concat(tasks || []).map((t) => str(t).trim()).filter(Boolean); return l.length ? "\n\nNEUE NACHRICHT DES NUTZERS WÄHREND DER ARBEIT (hat Vorrang, du hast sie ihm schon beantwortet; setz sie jetzt um und mach dann mit der Aufgabe weiter):\n" + l.map((t) => "- " + t).join("\n") : ""; };
  const OWN_NOTE = " (Wichtig: Es wird ein EIGENES Spiel. Vom Vorbild kommt nur das Spielgefühl. Neu erfunden sind Titel, Held, Kostüm, Farben, Zeichen, Ort, Gegner und Musik. Tabu sind Name und Kosename des Vorbilds, sein Tiermotiv oder Symbol, seine typische Farbkombination und seine typischen Gegenstände, auch als Anspielung im Titel, in Texten und Kommentaren. Der allererste Satz sagt das freundlich, z. B.: „Ich baue dir ein eigenes Spiel mit diesem Gefühl, aber mit neuem Helden und eigener Welt.“)";
  const PLAN_NOTE = "(Größerer Bauauftrag. Schreib zuerst wie ein erfahrener Kollege 3 bis 5 kurze Sätze: was genau entsteht, wie es sich spielt oder benutzt, welcher Teil am schwierigsten ist und wie du ihn löst. Konkret, mit Zahlen oder Namen, keine Überschriften, keine Funktionsliste, keine Namen von Funktionen, Dateien oder Technik der Engine, kein „out of the box“. So klingt es gut: „Du spielst Mika, eine Dachkurierin mit Seilwinde am Handgelenk. Drei Aufträge pro Runde, jeder bringt 20 Sekunden zurück, ab dem vierten jagen dich bessere Drohnen. Heikel ist das Schwingen mit zwei Daumen: Das Seil sucht sich deshalb selbst den besten Turm.“ Dann SOFORT das vollständige Ergebnis. Ein Spiel oder eine einzelne Seite ist eine HTML-Datei; ein Programm, Bot, Mod oder Projekt besteht aus mehreren Dateien, jede in einem eigenen Block mit Dateinamen. Danach 2 bis 4 Sätze: wie man es bedient, was noch fehlt oder einfacher ist als gewünscht, und EIN guter nächster Schritt. Versprich nichts, was nicht im Code steht, und behaupte keinen Test, den du nicht gemacht hast.)";
  const BUILD_NOTE = "(Bauauftrag: Beginne mit genau einem kurzen Satz wie „Ich baue dir ⟨…⟩.“ und schreib dann SOFORT das fertige, vollständige Ergebnis. Kein Plan, keine Funktionsliste, keine Erklärung davor. Danach höchstens zwei kurze Sätze zur Bedienung. Denk lieber über das Ergebnis selbst nach als über die Antwort.)";
  function buildNote(messages) {
    const m = (messages || []).filter((x) => x && x.role === "user").pop(), t = textOf(m); if (!t || AUTO_TURN.test(t)) return "";
    if (ideaWish(t)) return IDEA_NOTE;
    const b = buildWish(t); if (!b) return ""; const own = gameWish(t) && likeKnown(t); if (bigWish(t) || own) return PLAN_NOTE + (own ? OWN_NOTE : ""); return BUILD_NOTE.replace("Ich baue dir ⟨…⟩", b.de ? "Ich baue dir " + b.mine : "I'm building " + b.mine);
  }
  /** Welche Teile der Oberflächen-Anleitung braucht die Frage? `recent` = letzte Antwort (laufendes Quiz, Checkliste …). */
  function uiPart(full, text, recent) {
    const lines = str(full).split("\n"), first = lines.findIndex((l) => /^- cards:/.test(l)), want = {}, t = str(text), r = str(recent);
    if (first < 0) return "";
    for (const [name, re] of UI_TOPICS) if (re.test(t)) want[name] = 1;
    for (const m of r.matchAll(/"type"\s*:\s*"([a-z]+)"/g)) want[m[1]] = 1;
    if (want.gamesetup) want.SPIELE = want.partygame = 1;
    const picked = lines.slice(first).filter((l) => { const m = /^(?:- )?([A-Za-z]+(?: FOTOS)?)(?: \([^)]*\))?:/.exec(l); return m && want[m[1]]; });
    return picked.length ? lines.slice(0, first).join("\n") + "\n" + picked.join("\n") : "";
  }
  function workPart(full, text, recent, busy) {
    const t = str(text), builds = BUILDS.test(t), big = busy || /\[WEITER/.test(str(recent)) || t.length > 500 || (builds && BIG.test(t));
    if (big) return str(full);
    return builds ? str(full).split(/\n(?=## Selbst)/)[0].trim() : "";
  }
  // Deutsch gefragt, Dienst englisch benannt: welche Dienste passen zu welchen Wörtern?
  const SERVICE_WORDS = [
    [/e-?mail|\bmails?\b|postfach|inbox|newsletter/i, /mail|outlook/], [/kalender|termin|calendar|meeting|steht .{0,20}\ban\b|appointment/i, /calend|outlook|cal\b/],
    [/\bdrive\b|dokument|\bdocs?\b|cloud|datei(?:en)? (?:in|aus|von)/i, /drive|dropbox|\bbox\b|docs|onedrive|notion/], [/tabelle|spreadsheet|\bsheets?\b|excel/i, /sheet|airtable|excel/],
    [/\bposter|plakat|flyer|pr(?:ä|ae)sentation|folien|slides|einladung|banner|vorlage|template|design/i, /canva|figma|gamma/], [/\bissues?\b|\brepo|pull ?request|commit|\bbranch|github/i, /github|gitlab/],
    [/ticket|\bsprint|\bbug/i, /jira|atlassian|linear|sentry/], [/datenbank|\bsql\b|database|migration/i, /supabase|neon|postgres|mongo/], [/notiz|\bwiki\b|\bnotes?\b/i, /notion|confluence|evernote|obsidian/],
    [/\bvideo|\bclip/i, /higgs|runway|canva/], [/stimme|vertone|sprachausgabe|voice/i, /fish|eleven/], [/slack|discord|teams|nachricht an|channel/i, /slack|teams|discord/],
    [/zahlung|rechnung|umsatz|payment|invoice|\babo/i, /stripe|paypal|square|billing/], [/\bkunden?\b|\bcrm\b|customer/i, /hubspot|salesforce|intercom/], [/deploy|ver(?:ö|oe)ffentlich|domain|hosting/i, /vercel|netlify|cloudflare|lovable|wix|webflow|expo/],
    [/\baufgaben?\b|to-?do|\btasks?\b/i, /asana|todoist|monday|clickup|linear|trello/], [/hotel|\bflug|unterkunft|flight/i, /booking|kayak|expedia|trip|kiwi/], [/fehlerbericht|crash|error log/i, /sentry/],
  ];
  const tokens = (t) => new Set((str(t).toLowerCase().match(/[\p{L}\d]{4,}/gu) || []));
  // Was soll passieren? Die Werkzeuge heißen englisch, die Nutzer schreiben deutsch.
  const INTENTS = [
    [/\b(?:schick|schreib|send|sende|verschick|mail\s+an|poste)/i, /send|create_message|post_message|compose/], [/antwort|\breply|zurückschreib/i, /reply|respond|add_.*comment/],
    [/weiterleit|leite\b.*weiter|forward/i, /forward/], [/entwurf|draft/i, /draft/], [/\b(?:such|find)|search|\bvon wem/i, /search|find|query/],
    [/\bletzte|\bneue|zeig|\blies|was steht|zusammenfass|\bliste|show|\bread|latest|recent|summar/i, /search|list|get|read|fetch/], [/erstell|\bneue[rsn]?\b.*\b(?:issue|termin|datei|seite|repo)|leg\b.*\ban\b|anleg|create|\badd\b/i, /create|add|insert|write/],
    [/änder|bearbeit|verschieb|aktualisier|update|edit|move/i, /update|edit|move|patch|write/], [/lösch|entfern|delete|remove/i, /delete|remove|trash/], [/kommentier|kommentar|comment/i, /comment/],
  ];
  /** Werkzeuge auswählen: tools = [{key, server, name, description, params}], used = Dienste, die in dieser Aufgabe schon liefen. */
  function pickTools(tools, text, used, max) {
    const t = str(text), low = t.toLowerCase(), words2 = tokens(t), wants = INTENTS.filter(([a]) => a.test(t)), by = {}, out = [];
    for (const x of tools || []) (by[x.server] = by[x.server] || []).push(x);
    for (const server of Object.keys(by)) {
      const n = server.toLowerCase(), hot = (used || []).includes(server);
      const named = n.split(/[^a-z0-9äöüß]+/).some((w) => w.length > 2 && !/^(?:mcp|the|app|api|google|microsoft)$/.test(w) && low.includes(w)) || low.includes(n);
      const topic = SERVICE_WORDS.some(([a, b]) => a.test(t) && b.test(n));
      if (!hot && !named && !topic) continue;
      const ranked = by[server].map((x, i) => { let p = 0; for (const w of tokens(x.name.replace(/[_-]/g, " ") + " " + x.description)) if (words2.has(w)) p++; for (const [a, b] of wants) if (b.test(x.name.toLowerCase())) p += 6; return { x, i, p }; }).sort((a, b) => b.p - a.p || a.i - b.i);
      out.push({ server, score: (named ? 4 : 0) + (hot ? 3 : 0) + (topic ? 2 : 0), list: ranked.map((r) => r.x) });
    }
    out.sort((a, b) => b.score - a.score);
    const chosen = [], limit = max || 12;
    for (const s of out.slice(0, 3)) chosen.push(...s.list.slice(0, Math.max(5, Math.ceil(limit / Math.min(3, out.length)))));
    return chosen.slice(0, limit);
  }
  // Nicht jeder Dienst markiert Pflichtfelder (Gmail nennt gar keine). Deshalb: erst Pflicht, dann was man fast immer braucht,
  // die übrigen Felder nur mit Namen. So fehlt nie wieder „to“ oder „subject“, nur weil die Beschreibung davor lang war.
  const MAIN_FIELDS = ["to", "recipient", "recipients", "channel", "channel_id", "owner", "repo", "subject", "title", "name", "body", "text", "message", "content", "query", "q", "url", "id", "threadId", "messageId", "replyToMessageId", "issue_number", "path", "start", "end", "date"];
  /** Felder eines Werkzeugs in einer Zeile: „to (Liste): …; subject; … · außerdem: cc, bcc“ (* = Pflicht). */
  function params(schema, max) {
    const o = schema || {}, props = o.properties || {}, need = o.required || [], all = Object.keys(props); if (!all.length) return "keine";
    const rank = (k) => (need.includes(k) ? 0 : MAIN_FIELDS.includes(k) ? 1 + MAIN_FIELDS.indexOf(k) / 100 : 2), keys = all.map((k, i) => ({ k, i })).sort((a, b) => rank(a.k) - rank(b.k) || a.i - b.i).map((x) => x.k), room = max || 420, out = [], rest = [];
    let used = 0;
    for (const k of keys) {
      const p = props[k] || {}, v = p.type ? p : (p.anyOf || p.oneOf || []).find((x) => x && x.type && x.type !== "null") || p, t = Array.isArray(v.type) ? v.type.find((x) => x !== "null") : v.type;
      const type = v.enum && v.enum.length ? v.enum.slice(0, 6).join("|") : t === "array" ? "Liste" : t === "string" ? "" : str(t), d = str(p.description || v.description).replace(/\s+/g, " ").replace(/^(?:optional|required)\.\s*/i, "");
      const head = k + (need.includes(k) ? "*" : "") + (type ? " (" + type + ")" : ""), line = head + (d ? ": " + (d.length > 70 ? d.slice(0, 69) + "…" : d) : "");
      if (rank(k) < 2 && used + line.length < room) { out.push(line); used += line.length + 2; } else if (rank(k) < 2) { out.push(head); used += head.length + 2; } else rest.push(k);
    }
    return out.join("; ") + (rest.length ? (out.length ? " · " : "") + "außerdem möglich: " + rest.slice(0, 20).join(", ") : "");
  }
  const toolLine = (x) => "- " + x.key + ": " + str(x.description).replace(/\s+/g, " ").slice(0, 220) + "\n  Parameter: " + str(x.params).slice(0, 640);
  /** Fertiger Werkzeug-Teil der Anleitung: die passenden genau, die übrigen Dienste nur mit Namen. */
  function toolsPart(tools, text, used) {
    if (!(tools || []).length) return "";
    const t = str(text); if (smallTalk(t) && !(used || []).length) return "";
    const pick = pickTools(tools, t, used), count = {}, shown = {};
    for (const x of tools) count[x.server] = (count[x.server] || 0) + 1;
    for (const x of pick) shown[x.server] = (shown[x.server] || 0) + 1;
    const rest = Object.keys(count).filter((s) => (shown[s] || 0) < count[s]).slice(0, 40).map((s) => s + (shown[s] ? " (weitere)" : ""));
    return "## Verbundene Dienste (Connectoren)\n" +
      (pick.length ? 'Diese Werkzeuge kannst du selbst benutzen. Aufruf: genau ein Block, danach sofort aufhören zu schreiben:\n<tool_call>{"name": "werkzeug_name", "arguments": { … }}</tool_call>\nDu bekommst das Ergebnis und machst weiter. Höchstens ein Aufruf pro Antwort, Pflicht-Parameter (*) immer ausfüllen, nichts ankündigen, keine Ergebnisse erfinden. Bei einem Fehler wegen Parametern sofort korrigiert wiederholen.\n\n' + pick.map(toolLine).join("\n") + "\n\n" : "") +
      (rest.length ? "Ebenfalls verbunden: " + rest.join(", ") + '. Nur wenn die Aufgabe wirklich einen davon braucht, hol dir zuerst seine Werkzeuge: <tool_call>{"name": "' + SHOW_TOOL + '", "arguments": {"dienst": "Name"}}</tool_call>\n' : "") +
      "Andere Werkzeuge gibt es nicht. Normale Fragen beantwortest du direkt.";
  }
  /** Antwort auf werkzeuge_zeigen: alle Werkzeuge eines Dienstes. */
  function showTools(tools, name) {
    const n = str(name).toLowerCase().trim(), all = tools || [], hit = all.filter((x) => x.server.toLowerCase() === n), list = hit.length ? hit : all.filter((x) => n && (x.server.toLowerCase().includes(n) || n.includes(x.server.toLowerCase())));
    if (!list.length) return { server: "", text: "Diesen Dienst gibt es nicht. Verbunden sind: " + [...new Set(all.map((x) => x.server))].join(", ") + "." };
    return { server: list[0].server, text: "Werkzeuge von " + list[0].server + ":\n" + list.slice(0, 60).map((x) => list.length > 25 ? "- " + x.key + ": " + str(x.description).replace(/\s+/g, " ").slice(0, 110) + " | " + str(x.params).replace(/: [^;·]*/g, "").slice(0, 260) : toolLine(x)).join("\n").slice(0, 12000) };
  }
  /** Alles auf einmal: o = {text, recent, ui, work, files, tools, used, busy, edit}. Liefert die Teile, die mitgehen. */
  function brief(o) {
    const t = str(o.text), r = str(o.recent), talk = smallTalk(t), edit = !!o.edit;
    return {
      ui: talk || edit ? "" : uiPart(o.ui, t, r),
      work: talk || edit ? "" : workPart(o.work, t, r, o.busy),
      files: !talk && !edit && (FILEISH.test(t) || /```datei:/.test(r)) ? str(o.files) : "",
      tools: edit && !(o.used || []).length ? "" : toolsPart(o.tools, t, o.used),
      about: /\bmythos\b|connector|konnektor|\bmcp\b|befehl|feature|funktionen|was kannst du|what can you|einstellung|\babo\b|\btarif/i.test(t),
      servers: /connector|konnektor|\bmcp\b|verbunden|\bdienste?\b|connected/i.test(t),
    };
  }
  // ---------- Kein Anbieter hat geantwortet ----------
  // Die kostenlosen Anbieter setzen manchmal minutenlang aus. Der Server schickt dann eine Fehlerzeile als Antworttext.
  // Alle Clients erkennen sie hier, versuchen es von selbst weiter und schicken sie nie als „Antwort“ ans Modell zurück.
  const NO_ANSWER_TEXT = "Gerade antwortet keiner der KI-Anbieter. Deine Frage ist gespeichert – versuch es gleich noch einmal.";
  const NO_ANSWER_RE = /^\s*(?:❌\s*(?:Antwort fehlgeschlagen|Die Antwort ist unterwegs abgebrochen|Verbindung zur KI unterbrochen)|⏳\s*Gerade sehr viele Anfragen|⚠️?\s*KI-Guthaben|Gerade antwortet keiner der KI-Anbieter)/;
  const BROKE_RE = /\s*❌\s*Verbindung zur KI unterbrochen\.?\s*$/;
  const noAnswer = (text) => NO_ANSWER_RE.test(str(text).slice(0, 200));
  /** Reißt der Anbieter mitten in der Antwort ab, hängt der Server eine Fehlerzeile an: weg damit, dann geht es dort weiter. */
  /** Manche Modelle lassen den Dateirahmen weg: eine nackte HTML-Seite bekommt ihn hier, damit eine Datei daraus wird. */
  function fenceFix(text) {
    const t = str(text); if (/^[ \t]*```/m.test(t)) return t;
    const m = /^[ \t]*(?:<!doctype html|<html[\s>])/im.exec(t); if (!m) return t;
    let head = t.slice(0, m.index), name = "seite.html";
    head = head.replace(/(?:^|\n)[ \t*`]*(?:datei|file)?[ \t]*:?[ \t]*([\w.-]+\.html?)[ \t*`:]*\s*$/i, (_, n) => { name = n; return "\n"; });
    const end = t.toLowerCase().lastIndexOf("</html>"), body = end < 0 ? t.slice(m.index) : t.slice(m.index, end + 7), rest = end < 0 ? "" : "\n```\n" + t.slice(end + 7);
    return head.trimEnd() + (head.trim() ? "\n\n" : "") + "```datei:" + name + "\n" + body.trimStart() + rest;
  }
  const dropBroken = (raw) => { const t = fenceFix(raw); return BROKE_RE.test(t) && !noAnswer(t) ? { text: t.replace(BROKE_RE, ""), broken: true } : { text: t, broken: false }; };
  /** Der n-te neue Versuch (ab 0): Pause, Modell, schlank oder nicht, Statuszeile. null = aufgeben und ehrlich sagen.
   *  Zuerst dasselbe Modell, dann abwechselnd die beiden schnellen (andere Anbieter). `patient`: Aufgaben warten beliebig lange. */
  function noAnswerNext(n, model, patient) {
    const wait = [1, 3, 6, 12, 20, 30, 30][n] || (patient ? 60 : 0); if (!wait) return null;
    const own = str(model) || "v1:normal", quick = n % 2 ? "pebble:normal" : "v1:normal";
    return { wait: wait * 1000, model: n === 0 || (patient && n % 3 === 0) ? own : quick, lean: n > 0, note: n < 2 ? "Anderer Anbieter wird gefragt …" : "Alle Anbieter sind gerade voll – versucht es weiter …" };
  }
  /** Von Dateien, die im Chat mehrmals neu geschickt wurden, geht nur die letzte Fassung mit. */
  function slimHistory(messages) {
    const list = (messages || []).filter((m) => !(m && m.role === "assistant" && typeof m.content === "string" && noAnswer(m.content))), newer = {}, out = list.slice();
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i]; if (!m || m.role !== "assistant" || typeof m.content !== "string" || m.content.length < 1500) continue;
      const here = {};
      const text = m.content.replace(/(^|\n)```([^\n`]*)\n([\s\S]*?)\n```(?=\n|$)/g, (all, a, info, code) => {
        const name = (/datei:([^\s;]+)/.exec(info) || [])[1] || (/<html[\s>]/i.test(code) ? "seite.html" : "");
        if (!name || code.length < 1200) return all;
        const key = name.toLowerCase(); here[key] = 1;
        return newer[key] ? a + "(Ältere Fassung von " + name + ". Die aktuelle steht weiter unten.)" : all;
      });
      Object.assign(newer, here);
      if (text !== m.content) out[i] = Object.assign({}, m, { content: text });
    }
    return out;
  }
  /** Kommt lange kein Wort, geht dieselbe Frage noch einmal ganz schlank raus: ohne Zusatz-Anleitungen, mit kurzem Verlauf. */
  function leanTurn(messages) {
    const list = slimHistory(messages).filter((m) => m && m.role !== "system"), last = list.length - 1, file = latestFiles(list.slice(0, last)).length > 0;
    return list.slice(-(file ? 5 : 7)).map((m, i, all) => i === all.length - 1 || typeof m.content !== "string" || m.content.length < 3000 || (file && /```/.test(m.content)) ? m : Object.assign({}, m, { content: m.content.slice(0, 3000) + " …" }));
  }
  /** Endet ein längerer Text mitten im Satz? (Nur Fließtext, keine Listen, Überschriften oder Code.) */
  function proseCut(text) {
    const t = str(text).trimEnd(); if (t.length < 240 || cutOff(t)) return false;
    const line = t.slice(t.lastIndexOf("\n") + 1).trim();
    if (/^(?:#|\||>|```|[-*+•]\s|\d+[.)]\s)/.test(line) && line.length < 90) return false;
    if (/https?:\S*$|\*\*$|[.!?:;…)\]"“”'’»*_`|\p{Extended_Pictographic}\uFE0F]$/u.test(line)) return false;
    return /,$|[-–]$/.test(line) || (line.length >= 60 && /[\p{L}\d]$/u.test(line)) || /(?:^|\s)(?:und|oder|der|die|das|den|dem|ein|eine|einen|mit|für|von|zu|in|auf|ist|sind|the|a|an|and|or|of|to|with|for|is|are)$/i.test(line);
  }
  // Nur angekündigt statt geliefert: „I'll create a page … Let me build this.“ und dann Schluss.
  const MAKE_ASK = rx(L + "(?:mach|bau|erstell|schreib|programmier|entwirf|gestalt|generier|zeichne|schneid|entwickel|füg|änder|make|build|create|write|code|design|generate|draw|develop|add|change|cook|drop)\\p{L}*" + R);
  const PROMISE = rx(L + "(?:(?:i['’]ll|i will|i['’]m going to|i am going to|let me|let['’]s|now i|time to)" + R + "[^.!?\\n]{0,90}" + L + "(?:build|create|make|write|design|generate|code|craft|put|draw|prepare|cut|edit|develop|start|get started|whip)|ich (?:baue|erstelle|mache|schreibe|programmiere|entwerfe|gestalte|zeichne|schneide|entwickle|beginne|starte|lege|setze|fange)|(?:baue|erstelle|schreibe|programmiere|entwerfe|gestalte|schneide|entwickle) ich|ich werde|lass mich|los geht)" + R);
  const PROMISE_NOT = rx(L + "(?:wenn du|sobald du|falls du|schick mir|sag mir|gib mir|sag einfach|schreib mir|möchtest du|willst du|soll ich|if you|once you|when you|send me|tell me|let me know|just say|would you|do you want|shall i|can['’]?t|cannot|kann (?:ich )?(?:leider )?(?:nicht|kein)|leider)" + R);
  /** Eine Fehlermeldung aus dem Browser oder dem Terminal: heißt immer „reparier das“, auch ohne ein Wort dazu. */
  const ERROR_TEXT = /\b(?:Syntax|Type|Reference|Range|Eval|URI|Runtime|Name|Value|Key|Index|Attribute|Import|Indentation|Zero\w*)(?:Error|Exception)\b|\bUncaught\b|Unexpected (?:token|identifier|end of)|is not (?:defined|a function|an object)|Can(?:not|['’]t) (?:read|find) |undefined is not|Traceback \(most recent|\bat line \d+|(?:Fehler|Error) in Zeile/i;
  const errorTalk = (t) => str(t).length < 3000 && ERROR_TEXT.test(str(t));
  // Angekündigte Reparatur oder Änderung: „I'll fix the syntax error and provide the corrected file.“
  const FIX_PROMISE = rx(L + "(?:(?:i['’]ll|i will|i['’]m going to|let me)" + R + "[^.!?\\n]{0,60}" + L + "(?:fix|correct|repair|update|provide|rewrite|adjust|change|add|resolve|improve|look|check|analy[sz]e|deliver)|ich (?:behebe|korrigiere|repariere|passe|ändere|ergänze|füge|verbessere|überarbeite|liefere|schaue|prüfe|sehe|analysiere|ersetze|entferne)|(?:behebe|korrigiere|repariere|ändere|ergänze|verbessere|überarbeite|liefere) ich)" + R);
  const DUE = (q) => "Du hast es bisher nur angekündigt, geliefert ist noch nichts. Mach es jetzt sofort, zu dieser Nachricht: „" + q.slice(0, 600) + "“. Hast du Werkzeuge, benutz sie jetzt. Sonst ändere die Datei aus diesem Chat und gib genau die geänderten Stellen oder die vollständige Datei aus. Danach ein kurzer Satz: was war kaputt, was geht jetzt. Keine neue Ankündigung, keine Rückfrage, wiederhole deinen Satz nicht. Schreib in der Sprache, in der der Nutzer sonst schreibt.";
  /** Hat die Antwort ein Ergebnis nur versprochen? Gibt den Auftrag zurück, es jetzt zu liefern, sonst „“. */
  function promised(ask, answer) {
    const q = str(ask), t = str(answer).trim();
    if (!t || t.length > 900 || /```|<tool|<svg|<!doctype|!\[|https?:/i.test(t) || /\?["“”*_)\s]*$/.test(t) || ideaWish(q)) return "";
    if (PROMISE_NOT.test(t)) return "";
    if (t.length < 500 && FIX_PROMISE.test(t) && !TEXT_WORK.test(q) && (errorTalk(q) || projectTalk(q))) return DUE(q);
    if (!MAKE_ASK.test(q) || !PROMISE.test(t)) return "";
    // Nur bei Dingen, die eine Datei brauchen: Ein kurzes Gedicht ist schon das Ergebnis.
    if (!buildWish(q) && !filmWish(q) && !siteWish(q) && !gameWish(q)) return "";
    return "Du hast es bisher nur angekündigt, geliefert ist noch nichts. Schreib jetzt sofort das fertige, vollständige Ergebnis zu dieser Bitte: „" + q.slice(0, 600) + "“. Halte dich dabei an die Anleitung oben (Datei als Codeblock oder das passende Werkzeug). Keine neue Ankündigung, keine Rückfrage, wiederhole deinen Satz nicht. Bleib in derselben Sprache.";
  }
  function gameKind(text) {
    const t = str(text).toLowerCase();
    const v = !VISTA_NOT.test(t) && VISTA_KINDS.find((k) => k[1].test(t));
    if (v) return v[0];
    if (GAME_3D_RE.test(t)) return "three";
    return (GAME_KINDS.find((k) => k[1].test(t)) || ["board"])[0];
  }
  const GAME_NUDGE = "(Bau das Spiel mit der Mythos-Engine: <script src=\"mythos-spiel.js\"></script> und MythosGame({ … }) wie in der Anleitung. Kein eigenes Canvas, kein CSS, keine eigene Schleife.)";
  /** Erinnerung direkt hinter dem Spielwunsch: schwache Modelle vergessen sonst lange Anleitungen und schreiben alles selbst. */
  const SITE_NUDGE = "(Bitte als eine vollständige HTML-Datei mit dem Baukasten: <script src=\"mythos-web.js\"></script>, danach MythosSite({…}). Alles, was ich genannt habe, muss vorkommen und funktionieren.)";
  const FILM_NUDGE = "(Bitte als eine vollständige HTML-Datei mit der Film-Engine: <script src=\"mythos-film.js\"></script>, danach MythosFilm({…}) mit mehreren verschiedenen Szenen und dem Höhepunkt auf drop.)";
  function gameTurn(messages) {
    const list = messages || [], i = list.map((m) => m && m.role).lastIndexOf("user"), m = list[i];
    if (!m || (list[i + 1] && list[i + 1].role !== "assistant")) return list;
    const text = typeof m.content === "string" ? m.content : (m.content || []).filter((x) => x && x.type === "text").map((x) => x.text).join("\n");
    const film = filmWish(text), site = !film && siteWish(text), nudge = film ? FILM_NUDGE : site ? SITE_NUDGE : GAME_NUDGE;
    if (!film && !site && !gameWish(text) || /mythos-web/i.test(text) || /mythos-spiel|mythos-film|python|pygame|unity|godot|unreal|roblox|scratch|swift|kotlin|java\b|\bc#|c\+\+/i.test(text)) return list;
    const out = list.slice();
    out[i] = Object.assign({}, m, { content: typeof m.content === "string" ? m.content + "\n\n" + nudge : m.content.concat({ type: "text", text: nudge }) });
    return out;
  }
  const GAME_PUZZLE = `

**Rätsel-Modus (für dieses Spiel benutzen):** Einstellung puzzle:{ count:8, make, setup, moves, play, won }. Die Engine macht daraus von selbst: Levelauswahl, Zugzähler, Bestwert je Level, Rückgängig, Neustart, Tipp-Knopf, „Geschafft“-Bildschirm. Davon baust du NICHTS selbst.
- **make(nr, r)** → ein zufälliges Level im **GELÖSTEN** Zustand als reine Daten (nr ab 1: größer und voller). Die Engine verdreht es danach selbst mit zufälligen Zügen aus moves/play, löst es zur Probe und nimmt nur Level mit passend vielen Zügen. Verdrehe also nichts selbst und schreib keine Level von Hand. r.int(a,b) · r.pick(liste) · r.chance(p) · r.shuffle(liste) · r.some(liste oder anzahl, n) = n verschiedene. Kein Math.random.
  Reihenfolge: 1. Teile auf verschiedene freie Felder würfeln, jedes mit zufälliger Stellung. 2. Mit derselben Rechen-Funktion wie in won ausrechnen, welche Felder erreicht werden. 3. Ziele auf erreichte freie Felder legen, am besten weit hinten im Weg (nach mehreren Teilen), Hindernisse auf nicht erreichte. Trifft der Weg weniger als nr + 1 bewegliche Teile (höchstens 6 verlangen), return null – die Engine würfelt neu. Ab Level 1 mindestens 3 bewegliche Teile.
- **Laser, Rohre, Leitungen, Rutschen, Billard – alles mit „Weg trifft Ziele“:** statt won schreibst du reach: (s, data) => MythosGame.ray(…) oder MythosGame.flow(…) und goals: nr => anzahl. make würfelt dann nur Startpunkt und Teile (mindestens nr + 4 bewegliche, verschiedene Felder, zufällige Stellung), KEINE Ziele. Die Engine legt die Ziele selbst auf den Weg: data.goals = [[x,y],…]. Gewonnen ist, wenn alle getroffen sind. In draw: const w = reach-Funktion(g.state, g.data), jedes Ziel mit on: w.has(x, y).
- setup(data, nr) → Anfangszustand s: nur, was sich durch Züge ändert (Zahlen, Texte, Listen, Objekte; keine Funktionen, keine Figuren). Festes bleibt in data. s immer in derselben Form halten (Winkel mit % begrenzen), sonst findet die Probe kein Ende.
- moves(s, data) → Liste ALLER Züge, die gerade gehen (Zahlen, Texte oder kleine Listen).
- play(s, zug, data) → ändert s nach den Regeln. return false, wenn der Zug nicht geht.
- won(s, data) → true, wenn gelöst.
- Im Spiel: g.state = s, g.data = data des Levels. In tap(g,x,y) das Feld bestimmen und g.play(zug) aufrufen; bei Pfeilsteuerung in update mit g.input.pressed("left") …. Nie g.state selbst ändern, nie g.win/g.nextLevel aufrufen.
- Abgeleitetes (Strahlen, Wasserfluss, Wege, erreichte Ziele) NICHT speichern, sondern in EINER Funktion oben im Skript berechnen, z. B. const fluss = (s, data) => {…}, und dieselbe Funktion in make, won UND draw benutzen. So stimmen Bild und Regeln immer überein. Schleifen darin mit einer besucht-Liste begrenzen.
- **Fertige Raster-Helfer** (immer benutzen, nie selbst nachbauen; Richtungen 0 rechts, 1 runter, 2 links, 3 hoch):
  MythosGame.ray({cols,rows}, {x,y,dir}, (x,y,dir) => …) verfolgt Strahl, Kugel oder Rutschen ab dem Startfeld. Die Funktion sagt, was auf dem Feld passiert: nichts = weiter, false = Ende, Zahl = neue Richtung, [a,b] = teilt sich. Ergebnis w: w.hit = [[x,y],…] erreichte Felder in Reihenfolge, w.has(x,y), w.lines = [[x1,y1,x2,y2],…] zum Zeichnen mit b.x(x1), b.y(y1).
  MythosGame.mirror(dir, "/" oder "\\\\") = Richtung nach dem Spiegel. MythosGame.flow({cols,rows}, [x,y], (x,y) => [offene Richtungen]) = verbundene Rohre/Leitungen, mit hit und has(x,y).
- Zeichnen: b = g.board(spalten, zeilen) in draw UND tap gleich aufrufen, b.draw(), z = b.size, dann die Teile mit g.draw(art, b.x(c), b.y(r), z, z, {rot, color, on, open}). Fertige schöne Rätsel-Teile: mirror (steht wie „/“; für „\\\\“ rot: Math.PI/2) · laser (zeigt nach rechts, rot: dir*Math.PI/2) · prism · crystal {on} · wall · pipe {open:[Richtungen], on} · lamp {on} · crate · key · door · gem · flag – oder Emoji. on:true leuchtet = erreicht/gelöst. g.beam(b, w.lines, farbe) zeichnet den leuchtenden Strahl mit laufenden Lichtpunkten. Reihenfolge: Feld, Strahl, Teile. Eigenes mit c.*; was sich dreht, muss man an der Stellung sehen.`;
  /** Nur die Abschnitte, die ein Rätselspiel braucht: ohne Gegner, Physik, Wellen und Laden. */
  const puzzleApi = () => GAME_API.split("\n").filter((l) => !/^\*\*(?:Bewegung|Echte Physik|Kachel-Level|Wellen|Laden|Suchen|Gut wird es|Ablauf|Funktionen|Eigene Bilder)/.test(l)).join("\n");
  /** `edit`: Das Spiel gibt es schon und es soll nur etwas daran anders werden. Dann reicht die Funktionsliste ohne Beispielspiel. */
  /** Rätsel mit Strahl oder Leitungen bekommen das passende Grundgerüst, alle anderen das Beispiel für die Form. */
  function puzzleExample(t) {
    const flow = /rohr|wasser|leitung|pipe|plumb|pumpe|fluss|kabel|strom(?!b)|schaltkreis|circuit|\bflow\b/i.test(t), ray = /laser|strahl|spiegel|prisma|prism\b|mirror|\bbeam|lichtweg|reflekt|reflect/i.test(t);
    return ray || flow ? "\n\nGetestetes Grundspiel dieser Art. Übernimm reach, make, setup, moves und play genau in dieser Form; ändere Titel, Thema, Farben, Aussehen und füge die gewünschten Teile dazu:\n" + GAME_EXAMPLES[ray ? "puzzleRay" : "puzzleFlow"]
      : "\n\nGetestetes Beispiel für die Form (anderes Rätsel – übernimm den Aufbau, nicht die Regeln):\n" + GAME_EXAMPLES.puzzle;
  }
  function gamePrompt(text, all, edit) {
    const kind = gameKind(text), d3 = kind === "three", big = isVista(kind);
    if (kind === "puzzle" || /\bpuzzle:/.test(str(text))) return puzzleApi() + GAME_PUZZLE + (edit ? "" : puzzleExample(str(text)));
    if (edit) return GAME_API + (d3 || big ? GAME_3D : "") + (big ? GAME_VISTA : "");
    return GAME_API + (d3 || all ? GAME_3D : "") + (big || d3 || all ? GAME_VISTA : "") + "\n\nGetestetes Grundspiel dieser Art. Nimm es als Grundgerüst: Aufbau, Steuerung und Zeichnen so übernehmen, wo sie zum Wunsch passen, dann Titel, Thema, Figuren und Regeln nach dem Wunsch ändern und mindestens zwei eigene Ideen einbauen. Passt es nicht zum Wunsch, nutze nur den Stil. Ruf nur Funktionen auf, die oben stehen:\n" + GAME_EXAMPLES[kind];
  }
  /** Emojis aus Sätzen nehmen, Code bleibt unverändert (Spiele zeichnen Emojis als Figuren). */
  const noEmoji = (text) => str(text).split(/(^[ \t]*```[\s\S]*?(?:^[ \t]*```[ \t]*$|$(?![\s\S]))|`[^`\n]+`)/m).map((p, i) => i % 2 ? p : p.replace(/\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*\s?/gu, "")).join("");
  const usesGame = (html) => GAME_TAG.test(str(html));

  // ---------- Filme: kurze Animationen, die das Gerät selbst als Video speichert ----------
  const FILM_FILE = "mythos-film.js";
  const FILM_TAG = /<script\b[^>]*\bsrc\s*=\s*["'][^"']*mythos-film\.js[^"']*["'][^>]*>\s*<\/script>/i;
  const usesFilm = (html) => FILM_TAG.test(str(html));
  const FILM_WORD = /(?:^|[^\p{L}])(?:animation|animationsvideo|animationsfilm|animierte[nrs]?|kurzfilm|film|filmchen|video|videoclip|clip|mp4|reel|short|tiktok|intro|outro|trailer|teaser|werbespot|spot|story|countdown|feuerwerk|video-?gru(?:ß|ss))s?(?=$|[^\p{L}])|(?:silvester|neujahrs?|geburtstags?|weihnachts?|hochzeits?|oster|halloween|gru(?:ß|ss)|werbe|promo)-?(?:animation|video|film|clip|gru(?:ß|ss)|intro)/iu;
  const FILM_MAKE = /(?:^|[^\p{L}])(?:bau|mach|erstell|generier|produzier|render|animier|dreh|schneid|gestalte|entwirf|programmier|build|make|create|generate|animate|produce|design)\p{L}*|^\s*\/(?:animation|video|film)\b|(?:^|[^\p{L}])(?:ich (?:will|möchte|brauche|hätte gern)|i (?:want|need))/iu;
  const FILM_NOT = /blockbench|bbmodel|minecraft|geckolib|\bskin\b|\bcss\b|hover|lade-?animation|loading|\bspinner\b|webseite|website|landing|homepage|\bapp\b|button|blender|after ?effects|premiere|davinci|capcut|react|flutter|swift|unity|unreal|roblox|python|manim|gsap|lottie|powerpoint|präsentation|youtube-?(?:titel|beschreibung|kanal|link)|https?:|zusammenfass|transkri|untertitel|skript für|drehbuch|video-?idee|runterlad|herunterlad|download/i;
  // „Edit“ als Hauptwort (ein Edit über …) ist ein kurzes Video im Takt. „Edit this text“ oder „can you edit …“ ist eine Bearbeitung.
  const EDIT_WORD = "(?:fan-?|tiktok-?|video-?|velocity-?|hype-?)?\\s?edits?";
  const EDIT_ASK = rx(L + "(?:make|create|do|give|show|drop|cook|want|need|mach\\p{L}*|erstell\\p{L}*|bau\\p{L}*|schneid\\p{L}*|schick\\p{L}*|zeig\\p{L}*|will|möchte|hau)" + R + ".{0,40}" + L + EDIT_WORD + R);
  const EDIT_NOUN = rx("(?:" + L + "(?:an?|one|another|some|new|\\d|ein\\p{L}*|nen|noch|paar|neue\\p{L}*|krasse\\p{L}*|(?:fan|tiktok|video|velocity|hype)-?)" + R + "[^.!?\\n]{0,40}?" + L + EDIT_WORD + R + "|" + L + EDIT_WORD + " (?:about|of|on|über|von|zu)" + R + ")");
  const EDIT_NOT = rx(L + "(?:datei|file|code|html|css|text|foto|photo|bild|picture|image|zeile|line|config|script|skript|website|webseite|readme|to (?:this|that|it|the|my))" + R);
  const EDIT_VERB = rx(L + "(?:can|could|would|will|please|to|and|bitte|help) (?:you |me |please )*edit" + R + "|^edit" + R + "|" + L + "edit (?:this|that|it|these|my|the|dies\\p{L}*|mein\\p{L}*)" + R + "|(?:make|so|damit) [^.!?\\n]{0,20}edit so" + R);
  const EDIT_TOPIC = rx(L + EDIT_WORD + " (?:about|of|on|über|von|zu|für|for|with|mit)" + R);
  /** „Mach einen Edit über …“: Mythos schneidet ihn selbst mit der Film-Engine. */
  function editFilm(text) {
    const t = str(text).trim(); if (t.length > 400) return false;
    const one = (l) => !EDIT_VERB.test(l) && EDIT_ASK.test(l) && EDIT_NOUN.test(l) && !EDIT_NOT.test(l);
    const lines = t.split(/\n+/).map((l) => l.trim()).filter(Boolean); if (lines.length < 2) return one(t);
    // Mehrere Zeilen: Der Wunsch steht in einer davon und nennt sein Thema („edit about …“). Sonst ist der Rest ein eingefügter Text zum Bearbeiten.
    return lines.length < 6 && !lines.some((l) => EDIT_VERB.test(l) || /:$/.test(l)) && lines.some((l) => one(l) && EDIT_TOPIC.test(l));
  }
  /** Will der Nutzer eine Animation oder ein Video, das Mythos ganz selbst zeichnet? */
  function filmWish(text) {
    const t = str(text).slice(0, 3000); if (!t.trim() || TEXT_WORK.test(t) || AUTO_TURN.test(t) || FILM_NOT.test(t) || gameWish(t)) return false;
    if (editFilm(t)) return true;
    if (/^\s*(?:wer|wann|warum|wieso|was ist|was sind|wie (?:geht|funktioniert|viele|lange)|kennst|erklär)/i.test(t)) return false;
    return FILM_WORD.test(t) && FILM_MAKE.test(t);
  }
  const FILM_API = `## Film bauen mit der Mythos-Film-Engine (geht allen anderen Regeln für Animationen und Videos vor)
Du KANNST Videos machen: Du schreibst eine HTML-Datei, die ${FILM_FILE} einbindet. Die Engine spielt den Film ab, komponiert die Musik, macht alle Geräusche und speichert ihn über den Knopf „Als Video“ in Sekunden als MP4 (1080p) direkt auf dem Gerät. Sag nie, dass du keine Videos kannst. Du beschreibst nur die Szenen. Kein CSS, kein canvas, kein requestAnimationFrame, keine Bilddateien.
Antwort: EIN kurzer Satz, dann genau eine Datei als \`\`\`datei:film.html, danach höchstens ein Satz.

MythosFilm({ title, seconds, format: "9:16" (Handy, Standard) | "16:9" | "1:1", music: "Stil in Worten, z. B. episch orchestral, house festlich, lofi ruhig", drop: Sekunde, in der die Musik losbricht (auf den Höhepunkt legen), scenes: [ { to: 5, draw(f, s) {…} }, … ] })
Szene: to = Endsekunde im Film, in: "fade" | "flash" (Übergang). draw zeichnet EIN Bild; s = Sekunden seit Szenenbeginn, f.k = Fortschritt 0–1. Alle Zeitangaben at/until/from/to in den Funktionen zählen ab Szenenbeginn. Bild: f.w × f.h (9:16 = 1080 × 1920, 16:9 = 1920 × 1080), 0/0 links oben, Mitte f.cx/f.cy. Kein Zustand zwischen Bildern: alles aus s ausrechnen, nie Math.random (stattdessen f.rnd(n) = fester Zufall 0–1). Gezeichnet wird von hinten nach vorne.
Hintergrund (zuerst): f.sky("night"|"midnight"|"dusk"|"dawn"|"day"|"winter"|"aurora"|"warm"|"black") oder f.sky(oben, unten) · f.stars() · f.moon({x,y,size,crescent}) · f.aurora() · f.bokeh({count,colors}) · f.fill(farbe)
Landschaft: f.city({y,height}) Häuser mit Fenstern, werden vom Feuerwerk angestrahlt · f.hills({y,height,layers,color,far}) · f.water(y) spiegelt alles schon Gemalte, also nach Himmel, Feuerwerk und Stadt · f.snow({count,speed,wind}) · f.lanterns({count})
Feuerwerk (zwischen Himmel und Stadt): f.firework(x, y, {at, kind, color|colors, size}) steigt auf und explodiert genau bei at; kind: peony, willow, chrys, ring, palm, crackle, double, saturn, heart, star; size 150–600 · f.fireworks({from, to, rate, kinds, colors, min, max, top, bottom}) viele Raketen, rate = Stück pro Sekunde (Finale 6–9)
Funken: f.sparkText("Wort", {y, size, at, until, color}) Schrift aus Funken, groß und kurz halten · f.sparkler(x, y, {size}) Wunderkerze
Schrift: f.text("…", {x, y, size, at, until, in: "rise"|"pop"|"slam"|"type"|"fade", style: "gold"|"glow"|"outline", color, font: "sans"|"serif"|"round"|"mono", align, width}) bricht selbst um · f.num(von, bis, {at, for, before, after, y, size}) zählt hoch
Dinge: f.countdown({from: 10}) eine Zahl pro Sekunde mit Ring, Ticken und Spannungston, Szene genau so viele Sekunden lang machen · f.clock({midnight: 5, y, size}) Zeigeruhr, springt bei midnight auf zwölf · f.glasses({at, y, size}) zwei Sektgläser stoßen an · f.confetti({at, colors, from: "top"}) · f.emoji("🎂", x, y, size, {rot}) · f.rect(x, y, w, h, farbe, {round, glow, alpha}) · f.circle(x, y, r, farbe, {line, glow, alpha}) · f.line([[x,y],…], farbe, breite, {glow}) · f.light(x, y, radius, farbe, stärke)
Kamera (vor dem Zeichnen): f.cam({zoom, x, y, rot, shake}) x/y = Verschiebung · f.shake(at, stärke) · f.flash(at) Blitz, als Letztes
Rechnen: f.mix(von, bis, t0, t1, "out"|"inOut"|"back") = Wert zwischen zwei Sekunden der Szene, der wichtigste Helfer für Bewegung · f.clamp, f.lerp, Math · f.c = normaler 2D-Canvas-Kontext, f.glow = leuchtende Ebene
Ton: Feuerwerk, Countdown, Gläser und Konfetti klingen von selbst. Sonst f.sound("boom"|"whoosh"|"bell"|"cheer"|"riser"|"hit"|"pop"|"sparkle"|"tick"|"ding"|"crackle", at)
Farben: gold, red, blue, green, violet, pink, cyan, orange, silver, white oder #hex.

So wird es gut: Erzähl eine kleine Geschichte mit 3 bis 5 Szenen: ruhiger Anfang, Spannung, ein Höhepunkt genau auf drop, ein warmer Schluss. Jede Szene sieht anders aus (anderer Himmel, andere Einstellung, andere Größe) und hat Vordergrund, Mitte und Hintergrund. In jeder Szene bewegt sich die Kamera langsam: f.cam({zoom: 1 + s * .02}). Wenig Text, groß (90–170), höchstens fünf Wörter, im oberen oder mittleren Drittel, nie auf Gesichtern oder über anderem Text. Zahlen und Jahr richtig rechnen. Der Höhepunkt bekommt f.flash(0), f.shake(0), das größte Bild und den vollsten Ton. Länge und Format nach Wunsch, ohne Angabe 15 Sekunden in 9:16.
Jede Szene braucht mindestens fünf Bausteine: Himmel, etwas am Himmel, Landschaft oder Lichter, das Hauptmotiv und etwas Bewegtes davor. Eine Szene nur aus Himmel und Text oder Bokeh und Text ist zu leer, auch die letzte (an Silvester stoßen dort zum Beispiel Gläser an, zum Geburtstag Kuchen und Konfetti). Werte an die Bildhöhe anpassen: Stadt oder Hügel bei y = f.h * .78, Schrift bei f.h * .2 bis f.h * .5.`;
  const FILM_EXAMPLE = `

Beispiel für Aufbau und Stil (anderes Thema, denk dir eigene Szenen aus):
\`\`\`datei:film.html
<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Alles Gute, Oma</title></head><body>
<script src="${FILM_FILE}"></script>
<script>
MythosFilm({ title: "Alles Gute, Oma", seconds: 14, format: "9:16", music: "warm piano hoffnungsvoll", drop: 7, scenes: [
  { to: 4, draw(f, s) {
    f.cam({ zoom: 1.25 - s * .04, y: f.mix(-160, 0, 0, 4) });
    f.sky("dusk"); f.stars({ alpha: f.mix(0, 1, 0, 3) }); f.moon({ x: 800, y: 330, size: 130, crescent: true });
    f.hills({ y: 1420, height: 260, color: "#120b1e", far: "#5b3560" }); f.water(1420);
    f.lanterns({ count: 6, speed: .6 });
    f.text("Vor 80 Jahren …", { y: 700, size: 118, font: "serif", in: "fade", at: .5, until: 3.4 });
  } },
  { to: 7, in: "fade", draw(f, s) {
    f.cam({ zoom: 1 + s * .05 });
    f.sky("warm"); f.bokeh({ count: 34 });
    f.num(0, 80, { y: 860, size: 460, for: 2.6, style: "gold" });
    f.sound("riser", .4, { for: 2.6 });
  } },
  { to: 11, in: "flash", draw(f, s) {
    f.shake(0, 26);
    f.sky("midnight"); f.stars();
    f.firework(540, 620, { at: 0, kind: "heart", color: "pink", size: 460 });
    f.fireworks({ from: .5, to: 3.6, rate: 4, kinds: ["willow", "peony", "ring"], colors: ["gold", "pink", "violet"], bottom: 900 });
    f.hills({ y: 1500, height: 160, color: "#07081a", far: "#1d2150" }); f.water(1500);
    f.sparkText("OMA", { y: 700, size: 470, at: .9, until: 3.5 });
    f.sound("cheer", .3);
  } },
  { to: 14, in: "fade", draw(f, s) {
    f.cam({ zoom: 1.06 - s * .015 });
    f.sky("warm"); f.bokeh({ colors: ["gold", "pink", "orange"] });
    f.emoji("🎂", 540, f.mix(1500, 1160, 0, .8, "back"), 330, { rot: Math.sin(s * 2) * 4 });
    f.confetti({ at: .5 });
    f.text("Alles Gute!", { y: 640, size: 170, style: "gold", font: "serif", in: "pop", at: .4 });
    f.text("Wir haben dich lieb", { y: 800, size: 74, at: 1.1 });
  } }
] });
</script></body></html>
\`\`\``;
  /** Heutiges Datum dazu: Sonst schreiben Modelle an Silvester das falsche Jahr. */
  const filmDate = () => { const d = new Date(), y = d.getFullYear(), next = d.getMonth() > 5 ? y + 1 : y; return "\nHeute ist der " + d.getDate() + "." + (d.getMonth() + 1) + "." + y + ". Das neue Jahr, das an Silvester um Mitternacht beginnt, ist " + next + ": Nach dem Countdown steht also " + next + "."; };
  const EDIT_API = `

## Das wird ein EDIT (TikTok-Stil), kein gemütlicher Film
Alles hängt am Beat. Der Drop liegt bei 40–50 % der Länge, vorher Spannung, danach jeder Schlag ein neues Bild. Hart geschnitten, wenig Farben (eine Akzentfarbe plus Schwarz und Weiß), riesige Schrift, kein Feuerwerk, kein Konfetti, keine Emojis, kein "gold".
Takt: f.pulse(1) ist 1 genau auf dem Schlag und fällt ab (für zoom, Größe, Helligkeit) · f.pulse(.5) doppelt so schnell · f.beat = Nummer des Schlags in der Szene (f.beat % 2, f.beat % 4 für Wechsel) · f.cut([a, b, c], .5) = Element des aktuellen Schlags, auch Funktionen: f.cut([() => f.fill("#fff"), () => f.fill("#000")]) · f.beatLen = Sekunden pro Schlag, f.bpm
Bilder: f.tunnel({color, sides: 3–12, speed, twist}) Fahrt durch Ringe · f.grid({color, y}) Boden, der auf einen zuläuft · f.rays({count, color, spin}) · f.shards({at, colors, count}) Splitter fliegen ab at · f.wall("WORT", {size, color, speed}) Wort-Wand, laufend · f.logo(x, y, größe, {open: 0–1, spin, color, line, glow}) das Mythos-Logo aus zwölf Blättern, klappt mit open auf · f.text(…, {rot, scale, weight: 900, spacing: -.04})
Nachbearbeitung, immer als Letztes: f.rgb(px) Farbränder · f.glitch(0–1) · f.blur(0–1) Zoom-Wischer, f.blur(k, "x") seitlich · f.invert() · f.mono() · f.bars(.12) Kinobalken · f.grain() · f.flash(at)
Typisch: f.cam({zoom: 1 + .12 * f.pulse(1), rot: f.beat % 2 ? 2 : -2}); vor dem Drop .3 s Schwarz oder Stille, auf dem Drop f.shards, f.flash(0), f.shake(0, 50), danach alle ein bis zwei Schläge ein anderer Look mit f.cut. music: phonk, trap, hardstyle, drum and bass, techno – passend zur Stimmung.
Alle Wörter im Bild in der Sprache des Nutzers. Erzähl trotzdem etwas: eine Idee oder Wendung, die nur zu diesem Thema passt (Zahlen, Eigenheiten, ein Widerspruch), kein bloßes Aufzählen von Schlagworten. 5 bis 8 Szenen, 12 bis 20 Sekunden. Kein echtes Filmmaterial: Zeigst du eine reale Person, dann nur mit Worten, Zahlen und Formen.`;
  /** Jeder Edit bekommt eine andere Richtung mit eigenem Grundgerüst: Schwache Modelle übernehmen den Aufbau ihres Beispiels. */
  const EDIT_LOOKS = [
    ["Tunnel und Tiefe: Die Kamera fliegt die ganze Zeit nach vorne, Wörter kommen aus der Ferne", `MythosFilm({ title: "3:47 Uhr", seconds: 15, format: "9:16", music: "phonk dunkel aggressiv", drop: 6, vignette: false, fadeIn: .1, scenes: [
  { to: 2.6, draw(f, s) {
    f.fill("#060606"); f.cam({ zoom: 1.2 - s * .05 });
    f.text("3:47", { y: f.cy, size: 330, font: "mono", in: "type", at: .2, weight: 700 });
    f.text("alle schlafen", { y: f.cy + 230, size: 64, at: 1.2, color: "#8a8a8a" });
    f.grain(.14); f.bars(.16);
  } },
  { to: 5.6, draw(f, s) {
    f.fill("#060606"); f.cam({ zoom: 1 + s * s * .09, rot: s * 2 });
    f.rays({ count: 9, alpha: f.mix(0, .22, 0, 3) });
    f.text(f.cut(["NUR", "DU", "UND", "DIE", "IDEE"]), { y: f.cy, size: 300, in: "fade", weight: 900, spacing: -.04, scale: 1 + .2 * f.pulse(1) });
    f.sound("riser", 0, { for: 3 }); f.rgb(s * 9); f.bars(.16 - s * .05);
  } },
  { to: 6, draw(f) { f.fill("#000"); } },
  { to: 9.4, draw(f, s) {
    const hell = f.beat % 2; f.shake(0, 55); f.fill(hell ? "#ff4a1c" : "#060606");
    f.cam({ zoom: 1 + .16 * f.pulse(1), rot: hell ? 3 : -3 });
    f.tunnel({ color: hell ? "#060606" : "#ff4a1c", sides: 4, speed: 2.4, alpha: hell ? .3 : .9 });
    f.shards({ at: 0, colors: ["#ffffff", "#ff4a1c"] });
    f.text(f.cut(["SIE", "SAGEN", "SPÄTER", "ICH SAGE", "JETZT"]), { y: f.cy, size: 330, in: "slam", weight: 900, spacing: -.05, color: hell ? "#060606" : "#ffffff" });
    f.sound("boom", 0); f.glitch(f.pulse(2) * .7); f.flash(0);
  } },
  { to: 12.4, draw(f, s) {
    f.fill("#f2efe8"); f.wall("JETZT", { size: 230, color: "#060606", speed: 2 });
    f.cam({ zoom: 1.1 + .1 * f.pulse(.5), rot: -8 });
    f.circle(f.cx, f.cy, 260 + 60 * f.pulse(1), "#ff4a1c");
    f.text(f.cut(["3", "2", "1", "0"], 2), { y: f.cy, size: 380, in: "fade", weight: 900 });
    if (f.beat % 4 === 3) f.invert(); f.blur(f.pulse(1) * .6);
  } },
  { to: 15, draw(f, s) {
    f.fill("#060606"); f.cam({ zoom: 1.15 - s * .05 });
    f.text("6:12", { y: f.cy - 60, size: 330, font: "mono", in: "slam", weight: 700 });
    f.text("fertig.", { y: f.cy + 190, size: 90, at: .9, color: "#ff4a1c" });
    f.rgb(12 * f.pulse(2)); f.grain(.14);
  } }
] });`],
    ["Kino: Balken, Körnung, lange ruhige Einstellungen mit einer einzigen Lichtfarbe, danach Bilder im halben Takt", `MythosFilm({ title: "Der letzte Zug", seconds: 16, format: "9:16", music: "epic dunkel trommeln", drop: 7.4, vignette: false, fadeIn: .4, scenes: [
  { to: 3.4, draw(f, s) {
    f.sky("#05070d", "#16243d"); f.cam({ zoom: 1.02 + s * .03, x: s * 14 });
    f.light(f.cx, f.h * .62, 520, "#ffb36b", .35 + .1 * f.pulse(4)); f.hills({ y: f.h * .66, height: 190, layers: 2, color: "#04060b", far: "#0c1424" });
    f.text("Gleis 4", { x: 120, y: f.h * .3, size: 74, align: "left", in: "fade", at: .4, weight: 500 });
    f.text("23:58", { x: 120, y: f.h * .37, size: 190, align: "left", in: "fade", at: 1, weight: 300, spacing: -.03 });
    f.grain(.16); f.bars(.17);
  } },
  { to: 6.9, draw(f, s) {
    f.sky("#05070d", "#0d1526"); f.cam({ zoom: 1.1 + s * .06 });
    f.line([[f.cx - 60, f.h * .4], [f.cx - 420, f.h]], "#ffb36b", 5, { glow: true }); f.line([[f.cx + 60, f.h * .4], [f.cx + 420, f.h]], "#ffb36b", 5, { glow: true });
    f.circle(f.cx, f.h * .4, 12 + s * s * 9, "#fff1dc", { glow: true });
    f.text(s < 1.8 ? "Keiner steigt ein." : "Einer bleibt.", { y: f.h * .7, size: 84, in: "fade", weight: 400 });
    f.sound("riser", .4, { for: 3 }); f.grain(.16); f.bars(.17 - s * .02);
  } },
  { to: 7.4, draw(f) { f.fill("#000"); } },
  { to: 11, draw(f, s) {
    f.shake(0, 40); f.cam({ zoom: 1.06 + .1 * f.pulse(1) });
    f.cut([() => { f.fill("#ffb36b"); f.circle(f.cx, f.cy, 430, "#0a0a0a"); f.text("LOS", { size: 380, weight: 900, in: "fade" }); },
      () => { f.sky("#05070d", "#16243d"); f.rays({ count: 22, color: "#ffb36b", alpha: .5 }); },
      () => { f.fill("#0a0a0a"); f.text("200", { y: f.cy - 60, size: 520, weight: 900, in: "fade", color: "#ffb36b" }); f.text("km/h", { y: f.cy + 260, size: 110, in: "fade" }); },
      () => { f.sky("#16243d", "#05070d"); for (let i = 0; i < 14; i++) f.rect(-200 + ((i * 260 + s * 5200) % (f.w + 400)), f.h * (.1 + i * .06), 420, 10, "#fff1dc", { glow: true }); }], .5);
    f.sound("boom", 0); f.blur(f.pulse(1) * .5, "x"); f.grain(.12); f.flash(0);
  } },
  { to: 16, draw(f, s) {
    f.sky("#1d1410", "#e08a4a"); f.cam({ zoom: 1.12 - s * .02 }); f.circle(f.cx, f.h * .56 - s * 18, 190, "#fff1dc", { glow: true });
    f.hills({ y: f.h * .64, height: 170, layers: 3, color: "#0c0807", far: "#6b3a22" });
    f.text("00:07", { x: 120, y: f.h * .3, size: 190, align: "left", in: "fade", at: .3, weight: 300, spacing: -.03 });
    f.text("Sieben Minuten reichen.", { x: 120, y: f.h * .37, size: 60, align: "left", in: "fade", at: 1.4 });
    f.grain(.16); f.bars(.17);
  } }
] });`],
    ["Druck und Papier: heller Hintergrund, schwarze Schrift, Schrägen, eine warme Farbe, Wort-Wände", `MythosFilm({ title: "Zu laut", seconds: 14, format: "9:16", music: "drum and bass druckvoll", drop: 5.5, vignette: false, fadeIn: 0, scenes: [
  { to: 2.6, draw(f, s) {
    f.fill("#efe9dc"); f.cam({ zoom: 1 + s * .02 });
    f.rect(90, 240, 900, 8, "#111"); f.text("Bitte", { x: 90, y: 400, size: 210, align: "left", weight: 900, color: "#111", in: "slam", at: .1 });
    f.text("leise sein.", { x: 90, y: 600, size: 150, align: "left", weight: 900, color: "#111", in: "slam", at: 1 });
    f.rect(90, 1500, f.mix(0, 900, 0, 2.6), 130, "#e2341d"); f.grain(.1);
  } },
  { to: 5.1, draw(f, s) {
    f.fill("#efe9dc"); f.cam({ zoom: 1.05 + s * .1, rot: -s * 3 });
    for (let i = 0; i < 24; i++) f.rect(60 + i * 41, f.cy - (40 + 420 * f.rnd(i + f.beat * 31) * (s / 2.5)), 26, 80 + 840 * f.rnd(i + f.beat * 31) * (s / 2.5), i % 6 ? "#111" : "#e2341d");
    f.sound("riser", 0, { for: 2.5 }); f.grain(.1);
  } },
  { to: 5.5, draw(f) { f.fill("#efe9dc"); f.circle(f.cx, f.cy, 16, "#e2341d"); } },
  { to: 8.6, draw(f, s) {
    const rot = f.beat % 2; f.shake(0, 60); f.fill(rot ? "#e2341d" : "#111"); f.cam({ zoom: 1.2 + .1 * f.pulse(1), rot: rot ? 11 : -11 });
    f.wall(f.cut(["LAUTER", "NOCH LAUTER"], 4), { size: 300, color: "#efe9dc", speed: 5, solid: rot, alpha: 1 });
    f.sound("boom", 0); f.flash(0, { color: "#efe9dc" });
  } },
  { to: 11.4, draw(f, s) {
    f.fill("#efe9dc"); f.cam({ zoom: 1.05 + .06 * f.pulse(.5) });
    for (let i = 0; i < 6; i++) f.circle(f.cx, f.cy, 120 + i * 130 + 90 * f.pulse(1), i % 2 ? "#111" : "#e2341d", { line: 34 });
    f.text(f.cut(["WUMM", "TSCHAK", "WUMM", "WUMM", "TSCHAK"]), { size: 260, weight: 900, color: "#111", in: "fade", rot: f.beat % 2 ? 6 : -6 });
    if (f.beat % 8 === 7) f.invert();
  } },
  { to: 14, draw(f, s) {
    f.fill("#efe9dc"); f.rect(90, 240, 900, 8, "#111");
    f.text("Nö.", { x: 90, y: 460, size: 330, align: "left", weight: 900, color: "#e2341d", in: "slam", at: .1 }); f.grain(.1);
  } }
] });`],
    ["Geometrie und Zahlen: Linien, Kreise und riesige Ziffern bauen eine Form, die auf dem Drop zerspringt", `MythosFilm({ title: "Eins zu einer Million", seconds: 15, format: "9:16", music: "techno minimal treibend", drop: 6.4, vignette: false, fadeIn: .1, scenes: [
  { to: 3, draw(f, s) {
    f.fill("#101418"); f.cam({ zoom: 1 + s * .03 }); const n = Math.min(12, 3 + f.beat);
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + s * .4; f.line([[f.cx, f.cy], [f.cx + Math.cos(a) * 380, f.cy + Math.sin(a) * 380]], "#e8ecef", 3); f.circle(f.cx + Math.cos(a) * 380, f.cy + Math.sin(a) * 380, 14 + 12 * f.pulse(1), "#d7ff3f"); }
    f.num(0, 999999, { y: f.h * .84, size: 120, weight: 300, for: 2.9 });
  } },
  { to: 6.1, draw(f, s) {
    f.fill("#101418"); f.cam({ zoom: 1 + s * .16, rot: s * 12 });
    for (let i = 0; i < 9; i++) { const r = 60 + i * 62 + 26 * f.pulse(i % 2 ? .5 : 1); f.line([0, 1, 2, 3, 4, 5, 6].map((k) => [f.cx + Math.cos(k * 1.0472 + i * .17 + s) * r, f.cy + Math.sin(k * 1.0472 + i * .17 + s) * r]), i % 3 ? "#e8ecef" : "#d7ff3f", 4); }
    f.sound("riser", 0, { for: 3.1 }); f.rgb(s * 6);
  } },
  { to: 6.4, draw(f) { f.fill("#d7ff3f"); } },
  { to: 9.8, draw(f, s) {
    f.shake(0, 50); f.cam({ zoom: 1 + .14 * f.pulse(1) });
    f.fill(f.beat % 4 < 2 ? "#d7ff3f" : "#101418"); f.shards({ at: 0, count: 80, colors: ["#101418", "#ffffff"] });
    f.text(f.cut(["1", "0", "1", "000"]), { size: 760, weight: 900, in: "fade", color: f.beat % 4 < 2 ? "#101418" : "#d7ff3f", rot: f.cut([0, -12, 0, 12]) });
    f.sound("boom", 0); f.glitch(f.pulse(4) * .5);
  } },
  { to: 12.4, draw(f, s) {
    f.fill("#101418"); f.grid({ color: "#d7ff3f", y: f.cy, speed: 3 }); f.cam({ zoom: 1.02 + .05 * f.pulse(.5) });
    f.text(f.cut(["999 998", "mal", "nein"], 2), { y: f.h * .32, size: 230, weight: 900, in: "pop" }); f.blur(f.pulse(2) * .5);
  } },
  { to: 15, draw(f, s) {
    f.fill("#101418"); f.circle(f.cx, f.cy, f.mix(900, 26, 0, .7, "out"), "#d7ff3f");
    f.text("1 ×", { y: f.h * .3, size: 200, weight: 300, at: .7, in: "fade" }); f.text("ja", { y: f.h * .7, size: 330, weight: 900, at: 1.2, in: "slam" });
  } }
] });`],
  ];
  const editLook = (t) => { let h = 7; const k = str(t) + Math.floor(Date.now() / 60000); for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0; return EDIT_LOOKS[h % EDIT_LOOKS.length]; };
  const EDIT_ME = "\nGeht es um Mythos (also dich): Die aktuellen Modelle heißen Pebble 3.5, Spark 4, Bolt 4, Amber 4 und Atlas 5.8. Andere Versionsnummern sind veraltet und kommen nicht vor. Zeig f.logo groß als Hauptmotiv.";
  const editPrompt = (ask) => { const l = editLook(ask); return "\nRichtung für diesen Edit, außer der Nutzer wünscht etwas anderes: " + l[0] + ".\n\nBeispiel in dieser Richtung, anderes Thema. Übernimm Technik und Tempo, aber denk dir eigene Szenen, Wörter, Farben und eine eigene Reihenfolge aus:\n```datei:film.html\n<!doctype html><html lang=\"de\"><head><meta charset=\"utf-8\"><title>Edit</title></head><body>\n<script src=\"" + FILM_FILE + "\"></script>\n<script>\n" + l[1] + "\n</script></body></html>\n```"; };
  const filmPrompt = (edit, ask) => { const t = str(ask), cut = editFilm(t) || /(?:^|[^\p{L}])edits?(?=$|[^\p{L}])/iu.test(t) && filmWish(t), me = cut && /mythos|atlas|yourself|(?:^|[^\p{L}])(?:dich|dir|you)(?=$|[^\p{L}])/iu.test(t); return FILM_API + (cut ? EDIT_API + (me ? EDIT_ME : "") + (edit ? "" : editPrompt(t)) : filmDate() + (edit ? "" : FILM_EXAMPLE)); };
  // ---------- Websites und Web-Apps: der Baukasten macht Design, Logik, Speicher und Backend ----------
  const SITE_FILE = "mythos-web.js";
  const SITE_TAG = /<script\b[^>]*\bsrc\s*=\s*["'][^"']*mythos-web\.js[^"']*["'][^>]*>\s*<\/script>/i;
  const usesSite = (html) => SITE_TAG.test(str(html));
  const SITE_WORD = /(?:^|[^\p{L}])(?:web-?seiten?|web-?sites?|home-?pages?|landing-?pages?|internet-?seiten?|web-?apps?|(?:\p{L}+-)*(?:online|web|schuh|sneaker|blumen|kleider|kleidungs|buch|mode|shirt|merch|fan|schmuck|deko|tee|kaffee|wein|bio|hofladen-?)?shops?|online-?stores?|webshops?|portfolio-?(?:seite|page)?|dashboards?|\p{L}*(?:planer|tracker|verwaltung|manager)|haushaltsbuch|budget-?\p{L}+|terminbuchung\p{L}*|buchungs(?:seite|system|tool|portal)|vereinsseite|kanban\p{L}*|to-?do-?(?:liste|app|list)|crm|intranet|mitglieder(?:liste|bereich)|(?:web)?app|tool|seite für|website for|page for)(?=$|[^\p{L}])/iu;
  const SITE_MAKE = /(?:^|[^\p{L}])(?:bau|mach|erstell|generier|programmier|entwickl|entwirf|gestalte|design|code|build|make|create|generate|develop)\p{L}*|(?:^|[^\p{L}])(?:ich (?:will|möchte|brauche|hätte gern|bräuchte)|wir (?:brauchen|wollen)|i (?:want|need))/iu;
  const SITE_NOT = /\breact\b|next\.?js|\bvue\b|angular|svelte|\bastro\b|wordpress|shopify|\bwix\b|\bphp\b|laravel|python|django|flask|streamlit|\bnode\b|express\b|\bjava\b|spring|c#|\.net\b|\brust\b|\bgolang\b|iphone|\bios\b|android|swift|kotlin|flutter|react native|electron|desktop-?app|\.exe\b|discord|telegram|minecraft|plugin|extension|erweiterung|chrome|widget|docker|\bapi\b|\bcli\b|terminal|excel|google sheets|notion|figma|canva|präsentation|powerpoint|lovable|\bbolt\.new|\bvite\b|three\.?js|tailwind/i;
  /** Will der Nutzer eine Website oder Web-App gebaut haben? */
  function siteWish(text) {
    if (/(?:selbst ?trainiert|eigenen? (?:[a-zäöü]+ ){0,2}ki(?![\wäöü-])|(?:ki|modell|netz)[^.]{0,40}trainier|trainier[^.]{0,40}(?:ki|modell|netz)|neuronal)/i.test(str(text))) return false; // eigene KI: Training ist die Hauptsache, nicht die Seite
    const t = str(text).slice(0, 4000); if (!t.trim() || TEXT_WORK.test(t) || AUTO_TURN.test(t) || SITE_NOT.test(t) || gameWish(t) || filmWish(t)) return false;
    if (/^\s*(?:wer|wann|warum|wieso|was ist|was sind|was kostet|welche|wie (?:geht|funktioniert|viele|lange|baut man|erstellt man|mache? ich)|kennst|erklär|öffne|such|fass)/i.test(t) && !/\b(?:bau|programmier|erstell|mach) (?:mir|uns|eine)/i.test(t)) return false;
    return SITE_WORD.test(t) && SITE_MAKE.test(t);
  }
  /** Eher Werkzeug mit Daten (Verwaltung, Planer …) als Seite für Besucher? */
  const siteTool = (t) => /verwalt|planer|tracker|dashboard|übersicht|umfrage|einles|import|csv|excel|tabelle|auswert|statistik|haushalt|budget|ausgaben|einnahmen|to-?do|aufgaben|anwesen|wer (?:kommt|kann)|skills|noten|inventar|lager|kanban|punkte|rangliste|eintragen|anklick|crm|mitglieder/i.test(str(t));
  const SITE_API = `## Websites und Web-Apps mit dem Mythos-Baukasten (geht allen anderen Regeln für Websites vor)
Du schreibst eine HTML-Datei, die ${SITE_FILE} einbindet und EINMAL MythosSite({…}) aufruft. Der Baukasten macht Design, Handy-Ansicht, Menü, Speichern, Formulare, Prüfung der Eingaben, Suche, Filter, Rückgängig, Warenkorb, Kasse, Terminkalender, Diagramme, Import und Backend. Du beschreibst nur Inhalt, Daten und Regeln. Kein CSS, kein eigenes HTML, kein localStorage, keine Bild-Links erfinden, keine Bibliotheken.
Antwort: EIN kurzer Satz, dann genau eine Datei als \`\`\`datei:index.html, danach höchstens zwei Sätze, was man als Erstes ausprobieren soll.

MythosSite({ name, tagline, icon, style, color, pages, data, settings, contact, cta, lang: "de" })
- style: clean | editorial | bold | soft | dark | luxury | playful | nature | tech – passend zum Thema wählen. color: "#hex", eine kräftige Akzentfarbe, die zum Thema passt.
- pages: { start: [ …Blöcke ], preise: { title: "Preise", blocks: [ … ] } }. Werkzeuge haben oft nur eine Seite: blocks: [ … ] statt pages.
- icon überall: ein englisches Wort (scissors, users, drum, calendar, shopping-bag, heart, leaf, coffee, car, music, target, wallet …) oder ein Emoji.
- Links/Knöpfe: { text, to } mit to = Seiten-id, Blocktitel, "cart", "add:<sammlung>", "print" oder https-Link.

Daten (werden gespeichert, live neu gezeichnet und lassen sich bearbeiten):
data: { buchungen: { one: "Buchung", fields: { titel: "text", betrag: "money", kategorie: ["Essen", "Miete"], datum: "date", notiz: "long?", erledigt: "check" }, start: [ {…}, … ] } }
Feldtypen: text, long, money, number, date, time, check, email, tel, url, rating, ["Auswahl", …], levels. Ein ? am Ende = freiwillig. Datum in start: "heute", "heute-3", "heute+7". levels = Stufen je Thema, z. B. skills: { type: "levels", levels: ["Kann ich nicht", "Unsicher", "Sicher"] }, im Datensatz skills: { "Thema A": 2, "Thema B": 0 }.
Funktionen bekommen (d, h): d.<sammlung> = Liste, d.settings. h.sum(liste, "feld"), h.avg(liste, feld|fn), h.count(liste, fn), h.by(liste, "feld") → {wert: [..]}, h.sort(liste, feld|fn, true=absteigend), h.max(liste, feld|fn), h.uniq, h.keys(liste, "skills") = alle Themen, h.list(["A","B"]) → "A und B", h.money, h.percent(a, b), h.date, h.today, h.days(datum) = Tage ab heute.

Blöcke für Werkzeuge:
- { type: "collection", of: "buchungen", title, view: "table" | "list" | "cards" | "board", filter: ["kategorie"], only: r => …, group: "status" (board), export: true }  Liste mit Hinzufügen, Bearbeiten, Löschen, Suche
- { type: "import", to: "leute", title }  liest Umfragen (Google Formulare), CSV und kopierte Tabellen ein und erkennt Namen und Können-Fragen von selbst
- { type: "picker", of: "leute", flag: "da", title, group: "instrument" }  Personen antippen (z. B. wer kommt), setzt das Feld da
- { type: "matrix", of: "leute", only: p => p.da, title }  Tabelle Personen × Themen mit Farben, zum Antippen
- { type: "coach", of: "leute", only: p => p.da, title, topic: "Samba-Probe" }  fertige Auswertung zu Personen × Können: was alle können, wer wem etwas zeigen kann, was noch niemand kann, Vorschlag für den Ablauf. Bei Proben, Training, Kursen, Teams immer nehmen
- { type: "settings", title, fields: { limit: { type: "money", label: "Budget pro Monat" } } }  Werte, die der Nutzer selbst einstellt (Budget, Ziel), Startwerte in settings: { limit: 900 }, lesen mit d.settings.limit
- { type: "kpis", items: [ { label, value: (d,h) => …, format: "money"|"percent", hint: (d,h) => "…", progress: (d,h) => 0–1, tone } ] }
- { type: "list", title, items: (d,h) => [ { title, text, badge, tone: "ok"|"warn"|"bad", progress: 0–1, icon } ], empty: "…" }  für alles Berechnete: Vorschläge, Ranglisten, Hinweise
- { type: "chart", of: "buchungen", by: "kategorie", sum: "betrag", kind: "bar"|"line"|"donut", title } oder data: (d,h) => [["Name", 5], …]
- { type: "month" }  Monatswähler, filtert alle Listen mit Datum · { type: "calc", inputs: { x: { type: "number", label, min, max, step, default, unit } }, result: (v) => [ { label, value, format } ] } · { type: "quiz", questions: [ { q, a: […], right: 0, why } ] }
width: "half" | "third" | "two" stellt Blöcke nebeneinander.
Blöcke für Besucher-Seiten:
- hero { title, text, icon, buttons: [{text,to}], points: […] } · cards { title, items: [{ icon, title, text, price, to }] } · steps · stats { items: [{label, value}] } · split { title, text, icon, points } · quotes { items: [{ text, name, role }] } · team { items: [{ name, role, text }] } · gallery · faq { items: [{ q, a }] } · plans { items: [{ name, price, per, features: […], best: true }] } · prices { groups: [{ title, items: [["Name", 25, "Zusatz"]] }] } · text · cta { title, text, button } · contact { hours: { "Mo–Fr": "9–18", Sa: "9–14" } } mit contact: { address, phone, email } oben
- form { title, fields: { name: "text", email: "email", nachricht: "long" }, submitText }  landet privat in der Verwaltung
- booking { services: [{ name, minutes, price }], staff: ["Mia"], hours: { "mo-fr": "9-12, 13-18", sa: "9-14" } }  freie Zeiten, keine Doppelbuchung
- shop { items: [{ name, price, old, category, brand, sizes: [40, 41], colors, tag, icon, text }], filters: ["category", "brand"], shipping: { price: 4.9, freeFrom: 80 }, coupons: { WILLKOMMEN10: 10 } }  mit Suche, Warenkorb, Kasse. Produkte immer hier in items, nie als data-Sammlung; keine eigenen Seiten für Warenkorb oder Kasse, Knopf dahin: to: "cart"
- custom { html, run(el, api) }  nur wenn wirklich kein Block passt

So wird es gut: Überleg zuerst, was der Mensch am Ende damit tut, und setz das nach oben. Nimm seine Wörter. Alles, was er genannt hat, muss es geben, jeder Knopf tut etwas. Geh den Wunsch am Ende Satz für Satz durch: Fehlt etwas, ergänze es. Rechne echte Antworten aus (wer, was, wie viele, was als Nächstes) statt nur Daten zu zeigen, und nenn dabei Namen und Zahlen. Werkzeuge: 4–7 Blöcke, mit 6–10 glaubwürdigen Beispiel-Datensätzen starten. Besucher-Seiten: 3–5 Seiten, die Startseite mit 6–8 Blöcken, konkrete Texte statt Werbesprache, ein klares Ziel. Keine echten Personen oder Bewertungen erfinden: Beispiele sind erkennbar Beispiele. Umlaute richtig schreiben (ä, ö, ü, ß).`;
  const SITE_EX_TOOL = `

Beispiel für Aufbau und Tiefe (anderes Thema, übernimm nicht die Texte):
\`\`\`datei:index.html
<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Kanu-Touren</title></head><body>
<script src="${SITE_FILE}"></script>
<script>
const LV = ["Neu dabei", "Mit Hilfe", "Sicher"];
MythosSite({ name: "Kanu-Touren", icon: "compass", style: "nature", color: "#1f6f6a", app: true,
  data: { paddler: { one: "Person", fields: { name: "text", boot: ["Einer", "Zweier"], skills: { type: "levels", levels: LV }, da: "check" }, start: [
    { name: "Beispiel Alex", boot: "Einer", da: true, skills: { Steuern: 2, Rolle: 0, Rettung: 1 } },
    { name: "Beispiel Bea", boot: "Zweier", da: true, skills: { Steuern: 1, Rolle: 0, Rettung: 2 } },
    { name: "Beispiel Cem", boot: "Einer", da: false, skills: { Steuern: 2, Rolle: 1, Rettung: 0 } }
  ] } },
  blocks: [
    { type: "hero", title: "Wer paddelt heute mit?", text: "Tippe an, wer da ist. Darunter steht, welche Strecke für alle passt." },
    { type: "picker", of: "paddler", flag: "da", title: "Heute dabei", group: "boot" },
    { type: "kpis", items: [
      { label: "Dabei", value: d => d.paddler.filter(p => p.da).length },
      { label: "Einer-Boote nötig", value: d => d.paddler.filter(p => p.da && p.boot === "Einer").length }
    ] },
    { type: "coach", of: "paddler", only: p => p.da, title: "Was heute geht", topic: "Kanu-Training" },
    { type: "list", title: "Wer in den Zweier passt", empty: "Heute ist niemand mit Zweier da.", items: (d, h) => {
      const da = d.paddler.filter(p => p.da && p.boot === "Zweier");
      return h.sort(da, p => p.skills.Steuern || 0, true).map(p => ({ title: p.name, icon: "user", badge: LV[p.skills.Steuern || 0], tone: p.skills.Steuern === 2 ? "ok" : "warn",
        text: p.skills.Steuern === 2 ? "Sitzt hinten und steuert." : "Sitzt vorne, hinten steuert jemand Sicheres." }));
    } },
    { type: "matrix", of: "paddler", only: p => p.da, title: "Alle Skills" },
    { type: "collection", of: "paddler", view: "table", title: "Personen", export: true }
  ] });
</script></body></html>
\`\`\``;
  const SITE_EX_PAGE = `

Beispiel für Aufbau und Tiefe (anderes Thema, übernimm nicht die Texte):
\`\`\`datei:index.html
<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Radstall</title></head><body>
<script src="${SITE_FILE}"></script>
<script>
MythosSite({ name: "Radstall", tagline: "Fahrradwerkstatt", icon: "bike", style: "bold", color: "#d9502b", cta: { text: "Termin holen", to: "termin" },
  contact: { address: "Beispielweg 4, 12345 Musterstadt", phone: "01234 567890", email: "hallo@radstall.example" },
  pages: {
    start: [
      { type: "hero", title: "Heute gebracht, morgen gefahren", text: "Wir reparieren Räder aller Marken. Du siehst den Preis, bevor wir anfangen.", icon: "bike", buttons: [{ text: "Termin holen", to: "termin" }, { text: "Preise ansehen", to: "preise" }], points: ["Festpreise", "Leihrad kostenlos"] },
      { type: "steps", title: "So läuft es", items: [{ title: "Zeit aussuchen", text: "Online, dauert eine Minute." }, { title: "Rad bringen", text: "Wir schauen es zusammen an." }, { title: "Losfahren", text: "Du bekommst eine Nachricht, sobald es fertig ist." }] },
      { type: "split", title: "Eine Werkstatt, kein Laden", text: "Wir verkaufen dir nichts, was dein Rad nicht braucht.", icon: "wrench", points: ["Auch E-Bikes", "Alte Teile zeigen wir dir"] },
      { type: "faq", title: "Häufige Fragen", items: [{ q: "Wie lange dauert ein Reifenwechsel?", a: "Etwa 20 Minuten, du kannst warten." }] },
      { type: "contact", title: "Hier findest du uns", hours: { "Mo–Fr": "9–18", Sa: "10–14", So: "geschlossen" } }
    ],
    preise: { title: "Preise", blocks: [{ type: "prices", title: "Was es kostet", groups: [{ title: "Reparatur", items: [["Reifen wechseln", 18, "Material extra"], ["Bremse einstellen", 12]] }, { title: "Durchsicht", items: [["Klein", 49], ["Groß", 89, "inkl. Schaltung"]] }] }] },
    termin: { title: "Termin", blocks: [{ type: "booking", title: "Termin holen", services: [{ name: "Reifenwechsel", minutes: 30, price: 18 }, { name: "Durchsicht", minutes: 60, price: 49 }], hours: { "mo-fr": "9-12, 13-18", sa: "10-14" } }] },
    kontakt: { title: "Kontakt", blocks: [{ type: "form", title: "Frag uns", fields: { name: "text", email: "email", nachricht: "long" } }] }
  } });
</script></body></html>
\`\`\``;
  /** Tabellen, Zugriffsregeln und Funktionen für eine eigene Supabase-Datenbank. Geprüft: Besucher können nur senden, lesen kann nur der Besitzer. */
  const SITE_SQL = `create table if not exists public.site_info (site text primary key, owner uuid references auth.users(id) on delete set null, created_at timestamptz not null default now());
create table if not exists public.site_data (site text not null references public.site_info(site) on delete cascade, key text not null, value jsonb not null, public boolean not null default false, updated_at timestamptz not null default now(), primary key (site, key));
create table if not exists public.site_inbox (id uuid primary key default gen_random_uuid(), site text not null references public.site_info(site) on delete cascade, kind text not null check (kind in ('orders','bookings','forms')), value jsonb not null check (length(value::text) < 20000), done boolean not null default false, created_at timestamptz not null default now());
create index if not exists site_inbox_site on public.site_inbox (site, created_at desc);
alter table public.site_info enable row level security;
alter table public.site_data enable row level security;
alter table public.site_inbox enable row level security;
create or replace function public.site_is_owner(s text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.site_info i where i.site = s and i.owner = (select auth.uid())) $$;
create or replace function public.site_claim(s text) returns boolean language plpgsql security definer set search_path = '' as $$ begin if auth.uid() is null then return false; end if; update public.site_info set owner = auth.uid() where site = s and owner is null and created_at > now() - interval '7 days'; return public.site_is_owner(s); end $$;
create or replace function public.site_busy(s text) returns table (day text, "from" text, len text, staff text) language sql stable security definer set search_path = '' as $$ select b.value->>'day', b.value->>'from', b.value->>'len', b.value->>'staff' from public.site_inbox b where b.site = s and b.kind = 'bookings' and b.value->>'day' >= to_char(now() - interval '1 day', 'YYYY-MM-DD') limit 2000 $$;
create or replace function public.site_slot() returns trigger language plpgsql security definer set search_path = '' as $$ declare f int; l int; c int; n int; begin if new.kind <> 'bookings' then return new; end if; f := (new.value->>'from')::int; l := greatest(1, coalesce((new.value->>'len')::int, 30)); c := least(50, greatest(1, coalesce((new.value->>'cap')::int, 1))); perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(new.site || (new.value->>'day'))); select count(*) into n from public.site_inbox b where b.site = new.site and b.kind = 'bookings' and b.value->>'day' = new.value->>'day' and coalesce(b.value->>'staff', '') = coalesce(new.value->>'staff', '') and (b.value->>'from')::int < f + l and (b.value->>'from')::int + coalesce((b.value->>'len')::int, 30) > f; if n >= c then raise exception 'Diese Zeit wurde gerade vergeben. Bitte wähle eine andere.'; end if; return new; end $$;
revoke execute on function public.site_slot() from public;
drop trigger if exists site_slot on public.site_inbox;
create trigger site_slot before insert on public.site_inbox for each row execute function public.site_slot();
drop policy if exists site_data_read on public.site_data;
create policy site_data_read on public.site_data for select to anon, authenticated using (public or public.site_is_owner(site));
drop policy if exists site_data_write on public.site_data;
create policy site_data_write on public.site_data for all to authenticated using (public.site_is_owner(site)) with check (public.site_is_owner(site));
drop policy if exists site_inbox_send on public.site_inbox;
create policy site_inbox_send on public.site_inbox for insert to anon, authenticated with check (not done);
drop policy if exists site_inbox_owner on public.site_inbox;
create policy site_inbox_owner on public.site_inbox for all to authenticated using (public.site_is_owner(site)) with check (public.site_is_owner(site));
revoke all on public.site_info, public.site_data, public.site_inbox from anon, authenticated;
grant select on public.site_data to anon, authenticated;
grant insert, update, delete on public.site_data to authenticated;
grant insert (site, kind, value) on public.site_inbox to anon, authenticated;
grant select, delete on public.site_inbox to authenticated;
grant update (done) on public.site_inbox to authenticated;
revoke execute on function public.site_claim(text), public.site_is_owner(text), public.site_busy(text) from public;
grant execute on function public.site_claim(text) to authenticated;
grant execute on function public.site_is_owner(text), public.site_busy(text) to anon, authenticated;
insert into public.site_info (site) values ('SITE') on conflict (site) do nothing;`;
  const siteSql = (site) => SITE_SQL.replace("'SITE'", "'" + slug(site) + "'");
  /** Welche Dienste passen zu diesem Wunsch? connected: Namen oder ids der verbundenen Connectoren. Höchstens zwei Vorschläge. */
  const SERVICES = [
    { id: "supabase", name: "Supabase", test: /login|anmeld|konto|account|passwort|mitglieder|gemeinsam|mehrere (?:leute|personen|geräte)|auf allen geräten|datenbank|database|backend|supabase|umfrage|personen|kunden|bestell|shop|store|buch(?:en|ung)|termin|verwalt|team|verein|gruppe|probe|klasse|kurs|reservier/i, why: "Login und eigene Datenbank: Die Daten sind auf all deinen Geräten und nur du kannst sie lesen.", en: "Login and your own database: your data on every device, readable only by you.", ask: "Supabase ist verbunden. Richte dort das Backend für die Website ein und binde es in die Seite ein." },
    { id: "stripe", name: "Stripe", test: /shop|store|bezahl|kauf|verkauf|kasse|\babos?\b|ticket|spende|payment|checkout|kurs (?:buch|kauf)/i, why: "Echte Zahlungen mit Karte, Apple Pay und mehr.", en: "Real payments by card, Apple Pay and more.", ask: "Stripe ist verbunden. Lege für die Produkte auf der Website Zahlungslinks an und trage sie als pay ein." },
    { id: "vercel", name: "Vercel", test: /domain|hosten|hosting|vercel/i, why: "Die Seite unter deiner eigenen Domain online stellen.", en: "Put the site online under your own domain.", ask: "Vercel ist verbunden. Stell die Website dort online." },
  ];
  const isOn = (list, sv) => (list || []).some((c) => { const n = str(c && (c.id || c.name) || c).toLowerCase(); return n === sv.id || n.indexOf(sv.id) >= 0; });
  function siteServices(text, connected, lang, html) {
    const t = str(text), h = str(html), has = { supabase: /\bsupabase\s*:/.test(h), stripe: /buy\.stripe\.com/.test(h) };
    return SERVICES.filter((sv) => sv.test.test(t) && !has[sv.id]).map((sv) => ({ id: sv.id, name: sv.name, why: lang === "en" ? sv.en : sv.why, connected: isOn(connected, sv), ask: sv.ask })).slice(0, 2);
  }
  /** Anleitung, wenn ein passender Dienst schon verbunden ist. */
  function servicePrompt(ask, before, connected) {
    const sb = isOn(connected, SERVICES[0]), pay = isOn(connected, SERVICES[1]), want = /supabase|login|anmeld|backend|datenbank|database/i.test(ask), out = [];
    if (sb && (want || /Supabase ist verbunden/.test(ask))) out.push(`Backend mit Supabase (Connector ist verbunden, du richtest alles selbst ein, der Nutzer kopiert nichts):
1. Projekte auflisten. Gibt es genau eins oder nennt der Nutzer eins, nimm das. Bei mehreren kurz fragen, welches. Nie ein fremdes Projekt verändern, nie Tabellen löschen.
2. Migration „mythos_site“ mit GENAU diesem SQL ausführen, nur SITE durch die Kennung der Seite ersetzen (name in Kleinbuchstaben mit Bindestrichen):
\`\`\`sql
${SITE_SQL}
\`\`\`
3. Projekt-URL und den öffentlichen Schlüssel (publishable/anon) holen. NIE den service_role- oder secret-Schlüssel in die Seite schreiben.
4. In die Seite eintragen: supabase: { url: "https://….supabase.co", key: "sb_publishable_…", site: "kennung" }. Sammlungen, die alle Besucher sehen dürfen, bekommen public: true. Alles andere sieht nur der Besitzer nach dem Login, Bestellungen, Termine und Anfragen kommen in die Verwaltung.
5. Danach in zwei Sätzen sagen: Seite öffnen, ganz unten „Verwaltung“ (bei Werkzeugen sofort die Anmeldung), Konto anlegen. Das erste Konto wird Besitzer, also gleich machen.`);
    if (pay && (/stripe|bezahl|zahl/i.test(ask))) out.push("Zahlungen mit Stripe (Connector ist verbunden): Lege je Produkt mit dem Connector Produkt, Preis und Zahlungslink an und trage den Link beim Produkt oder Paket als pay: \"https://buy.stripe.com/…\" ein. Sag vorher in einem Satz, was du anlegst. Keine geheimen Schlüssel in die Seite.");
    return out.length ? "\n\n" + out.join("\n\n") : "";
  }
  const sitePrompt = (ask, edit, before, connected) => SITE_API + (edit ? "" : siteTool(ask) ? SITE_EX_TOOL : SITE_EX_PAGE) + servicePrompt(str(ask), before, connected);
  /** Die passende Engine-Anleitung für diese Frage: Film, Website, Spiel oder nichts. before = Bisheriges im Chat, connected = verbundene Dienste. */
  /** Hat die iPhone-App das Widget-Format angehängt? Dann ist kein Spiel und keine Webseite gemeint, auch bei „Snake-Widget“. */
  const isWidget = (t) => str(typeof t === "string" ? t : Array.isArray(t) ? t.map((x) => (x && x.text) || "").join("\n") : "").includes("```mythos-widget");
  function enginePrompt(ask, before, all, edit, connected) {
    if (isWidget(ask)) return "";
    if (ideaWish(ask)) return "";
    const b = str(before), at = [["film", b.lastIndexOf(FILM_FILE)], ["site", b.lastIndexOf(SITE_FILE)], ["game", usesGame(b) ? b.lastIndexOf(GAME_FILE) : -1]].sort((x, y) => y[1] - x[1])[0], now = at[1] >= 0 ? at[0] : "";
    const want = filmWish(ask) ? "film" : gameWish(ask) ? "game" : siteWish(ask) ? "site" : now;
    if (want === "film") return filmPrompt(edit, ask);
    if (want === "site") return sitePrompt(ask, edit, b, connected);
    return want === "game" ? gamePrompt(str(ask) + (now === "game" && /three:\s*true/.test(b) ? " 3d" : ""), all, edit) : "";
  }
  /** Engine fest in die Seite einsetzen: danach läuft die Datei überall allein. */
  /** In jede while/for/do-Schleife eines Spiels einen Wächter setzen (Texte und Kommentare bleiben unberührt). */
  function guardLoops(code) {
    const s = str(code), G = "MythosGame.loop();"; let out = "", i = 0;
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
  function inlineGame(html, engine, film, site) {
    let s = str(html);
    if (site && usesSite(s)) {
      s = s.replace(SITE_TAG, () => "<script>\n" + str(site).replace(/<\/script/gi, "<\\/script") + "\n</script>");
      if (!/<meta[^>]+charset/i.test(s)) s = s.replace(/<head[^>]*>|$/i, (h) => h + '<meta charset="utf-8">');
    }
    if (film && usesFilm(s)) {
      s = s.replace(/(<script>)([\s\S]*?)(<\/script>)/gi, (_, a, code, z) => a + (/\b(?:while|for|do)\b/.test(code) ? guardLoops(code) : code) + z);
      s = s.replace(FILM_TAG, () => "<script>\n" + str(film).replace(/<\/script/gi, "<\\/script") + "\n</script>");
      if (!/<meta[^>]+charset/i.test(s)) s = s.replace(/<head[^>]*>|$/i, (h) => h + '<meta charset="utf-8">');
    }
    if (!engine || !GAME_TAG.test(s)) return s;
    // „status(g) => …“ als Eintrag im Spiel ist kein gültiges JavaScript: gemeint ist „status: (g) => …“
    s = s.replace(/^([ \t]*)(?!async\b)([a-zA-Z_]\w*)[ \t]*(\([\w\s,={}]*\)\s*=>)/gm, "$1$2: $3");
    s = s.replace(/(<script>)([\s\S]*?)(<\/script>)/gi, (_, a, code, z) => a + (/\b(?:while|for|do)\b/.test(code) && /MythosGame\s*\(/.test(s) ? guardLoops(code) : code) + z);
    // Die großen 3D-Welten (rund 120 KB) nur mitgeben, wenn die Seite sie benutzt
    if (!/\blandscape\b|\bskyline\b|\bswinger\b|\bfreekick\b|\benemyPlane\b|\bg\.(?:plane|car|skier)\b/.test(s)) engine = engine.replace(/\/\*VISTA\*\/[\s\S]*?\/\*ENDVISTA\*\//, "");
    const code = "<script>\n" + engine.replace(/<\/script/gi, "<\\/script") + "\n</script>";
    const out = s.replace(GAME_TAG, () => code);
    return /name\s*=\s*["']viewport/i.test(out) ? out : out.replace(/<head[^>]*>|$/i, (h) => h + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">');
  }
  /** Skript, das eine Seite wirklich ausprobiert (Start drücken, Tasten halten, tippen) und window.__mythosPlay(probleme) ruft. */
  const PAGE_TEST = `(function(){var E=[],done=0,add=function(m){m=String(m).slice(0,260);if(E.length<8&&E.indexOf(m)<0&&!/^INFO|TensorFlow|ResizeObserver|AudioContext|NotAllowed|pointer.?lock|Script error\\.?$|Failed to (load|fetch)|NetworkError|net::/i.test(m))E.push(m)};
addEventListener("error",function(e){add((e.message||"")+(e.lineno?" (Zeile "+e.lineno+")":""))});addEventListener("unhandledrejection",function(e){add("Promise: "+(e.reason&&e.reason.message||e.reason))});
var ce=console.error;console.error=function(){add([].slice.call(arguments).join(" "));ce.apply(console,arguments)};
var fin=function(){if(done)return;done=1;try{window.__mythosPlay(E)}catch(e){}};
var hash=function(){var o=[];[].slice.call(document.querySelectorAll("canvas"),0,3).forEach(function(c){try{var t=document.createElement("canvas");t.width=48;t.height=32;var x=t.getContext("2d");x.drawImage(c,0,0,48,32);o.push(x.getImageData(0,0,48,32).data)}catch(e){}});return o};
var flat=function(h){return h.length&&h.every(function(d){for(var i=4;i<d.length;i++)if(Math.abs(d[i]-d[i%4])>10)return false;return true})};
var same=function(a,b){return a.length===b.length&&a.every(function(d,k){var n=0;for(var i=0;i<d.length;i+=4)if(Math.abs(d[i]-b[k][i])+Math.abs(d[i+1]-b[k][i+1])>24)n++;return n<4})};
var key=function(t,k,c,n){var e=new KeyboardEvent(t,{key:k,code:c,bubbles:true,cancelable:true});try{Object.defineProperty(e,"keyCode",{get:function(){return n}})}catch(x){}(document.activeElement||document.body).dispatchEvent(e)};
var engine=function(G){G.start();var n=0,wait=setInterval(function(){var s=G.state();if(s.mode==="title"&&n++<60)return;clearInterval(wait);
if(s.mode==="title"){add("Das Spiel startet nach „Spielen“ nicht.");return fin()}
if(G.check&&s.mode==="play"){try{G.check().forEach(add)}catch(e){add(e.message||e)}}
var ends=0,moved=0,ents=0,seen=0,keys=["a","right","up","a","left","down","fire","b"],i=0;for(i=0;i<16&&!E.length;i++){var k=keys[i%8];G.hold(k,1);G.run(.7);G.hold(k,0);var m=G.state();ents=Math.max(ents,m.entities);seen=Math.max(seen,m.visible);if(m.mode==="choose"){var o=document.querySelector("#mg [data-a],#mg button");if(o)o.click()}if(m.mode==="over"){if(m.time<.4)ends++;G.start()}}
if(ents>1&&!seen)add("Alle Figuren liegen außerhalb des Bildes. Ohne Kachel-Level ist 0/0 die Bildmitte, sichtbar sind ±g.w/2 und ±g.h/2.");if(ends>2)add("Das Spiel ist direkt nach dem Start sofort vorbei (unter 0,4 Sekunden). Der Anfang muss spielbar sein.");
setTimeout(function(){if(flat(hash()))add("Im Spiel ist nur eine einfarbige Fläche zu sehen.");fin()},500)},150)};
var go=function(){if(window.__mythosSite){try{window.__mythosSite.check().forEach(add)}catch(e){add(e.message||e)}return fin()}if(window.__mythosFilm){try{window.__mythosFilm.check().forEach(add)}catch(e){add(e.message||e)}return fin()}
if(window.__mythosGame){if(window.__mythosGame.state)return engine(window.__mythosGame)}
if(!document.querySelector("canvas")){if(!(document.body&&(document.body.innerText||"").trim().length>1)&&!document.querySelector("svg,img,button,input"))add("Die Seite bleibt leer.");return setTimeout(fin,600)}
var b=[].slice.call(document.querySelectorAll("button,[role=button],a")).filter(function(x){return x.offsetWidth&&/start|spiel|play|los|begin|weiter|ok/i.test(x.innerText||"")})[0];if(b)b.click();else{var c=document.querySelector("canvas");["pointerdown","mousedown","pointerup","mouseup","click"].forEach(function(t){c.dispatchEvent(new MouseEvent(t,{bubbles:true,clientX:innerWidth/2,clientY:innerHeight/2}))});key("keydown","Enter","Enter",13);key("keyup","Enter","Enter",13)}
var a;setTimeout(function(){a=hash();[["ArrowRight","ArrowRight",39],[" ","Space",32],["ArrowUp","ArrowUp",38],["d","KeyD",68],["w","KeyW",87]].forEach(function(k,i){setTimeout(function(){key("keydown",k[0],k[1],k[2]);setTimeout(function(){key("keyup",k[0],k[1],k[2])},260)},i*320)});
setTimeout(function(){var z=hash();if(flat(z))add("Nach dem Start ist nur eine einfarbige Fläche zu sehen – es wird nichts gezeichnet.");else if(same(a,z)&&/spiel|game|score|punkte|level/i.test(document.title+document.body.innerText))add("Das Spiel reagiert nicht: Das Bild bleibt trotz Tasten und Klicks gleich (Start, Schleife und Steuerung prüfen).");fin()},2000)},900)};
if(document.readyState==="complete")setTimeout(go,500);else addEventListener("load",function(){setTimeout(go,500)});setTimeout(fin,16000)})();`;
  /** Auftrag zum Nachbessern nach einem gescheiterten Test. */
  /** Statuszeile beim Nachbessern: sagt, was gerade behoben wird, statt wieder „Baut …“. */
  function fixStatus(problems, round) {
    const p = (problems || []).join(" "), what = /gibt es (?:in der Engine )?nicht|is not a function|not defined|SyntaxError|Unexpected|Fehler in/.test(p) ? "einen Fehler im Code" : /einfarbig|leer|nichts/.test(p) ? "das leere Bild" : /reagiert nicht|Klicken bewirkt/.test(p) ? "die Steuerung" : /sofort vorbei|startet nach/.test(p) ? "den Start" : /langsam|Objekte/.test(p) ? "das Ruckeln" : "ein Problem aus dem Test";
    return "Behebt " + what + (round > 1 ? " (Versuch " + round + ")" : "") + " …";
  }
  const gameFix = (problems, round) => "Automatischer Test: Die Seite wurde gestartet und geprüft. Gefundene Probleme:\n" + problems.map((p) => "- " + p).join("\n") +
    (round > 1 ? "\n\nDer letzte Versuch hat nicht gereicht: Bau den betroffenen Teil einfacher neu und schick die KOMPLETTE korrigierte Datei bis </html>. " : "\n\nBehebe die Ursache, der Rest bleibt, wie er ist. ") + "Davor genau ein Satz, der dem Nutzer sagt, was im Test nicht ging und was du jetzt änderst. Danach kein neuer Plan und keine Wiederholung der Bedienung.";

  // ---------- Abgebrochene Antworten: Geschriebenes behalten und nahtlos fortsetzen ----------
  const fences = (t) => (t.match(/^\s*```/gm) || []).length;
  /** Letzter Werkzeug-Block: <tool> mit JSON oder <tool name="write" path="…"> mit rohem Inhalt. */
  const TOOL_TAG = /<tool(?:\s+name="[^"]*"[^>]*)?>/g;
  const lastTool = (t) => { let at = -1, tag = ""; for (const m of str(t).matchAll(TOOL_TAG)) { at = m.index; tag = m[0]; } return { at, tag }; };
  /** Hört der Text mitten in einem Werkzeug-Aufruf, Codeblock oder einer HTML-Datei auf? */
  /** Klammern im Code ausgeglichen (Texte, Kommentare und Vorlagen zählen nicht)? */
  function balanced(code) {
    const s = str(code).replace(/\\[\s\S]/g, "  ").replace(/([=(,:[!&|?{};\n]\s*|return\s+)\/(?![/*])(?:\[[^\]\n]*\]|[^/\n[])+\/[a-z]*/g, "$1 0").replace(/\/\*[\s\S]*?\*\/|(^|[^:"'`\\])\/\/[^\n]*/g, "$1").replace(/"[^"\n]*"|'[^'\n]*'/g, '""').replace(/`[^`]*`/g, "``");
    let n = [0, 0, 0]; for (const c of s) { const i = "{[(".indexOf(c), j = "}])".indexOf(c); if (i >= 0) n[i]++; else if (j >= 0 && --n[j] < 0) return false; }
    return !n.some(Boolean) && (s.match(/`/g) || []).length % 2 === 0;
  }
  /** Das Modell hat nur das schließende </tool> vergessen, der Aufruf selbst ist vollständig: dann anfügen statt alles neu schreiben zu lassen. */
  function closeTool(text) {
    const t = str(text), at = lastTool(t).at; if (at < 0 || t.indexOf("</tool>", at) >= 0) return t;
    const open = /^<tool([^>]*)>\s*/.exec(t.slice(at)); if (!open) return t;
    const body = t.slice(at + open[0].length).trimEnd(); if (!body) return t;
    const json = body.replace(/<\/?t?o?o?l?$/, "").trimEnd();
    try { const j = JSON.parse(json); return j && j.name ? t.slice(0, at + open[0].length) + json + "</tool>" : t; } catch (e) { /* roh geschrieben? */ }
    const head = /^\s*\{\s*"name"\s*:\s*"write"\s*,\s*"path"\s*:\s*"([^"]+)"\s*,\s*"content"\s*:\s*(?!")/.exec(body), raw = /name\s*=\s*["']?write/.test(open[1]);
    const path = head ? head[1] : raw ? (/path\s*=\s*["']([^"']+)/.exec(open[1]) || [])[1] : "", code = head ? body.slice(head[0].length) : body;
    if (!path || code.length < 40) return /name\s*=\s*["']?edit/.test(open[1]) && /^>{5,9}[^\n]*$/.test(body.split("\n").pop()) ? t.trimEnd() + "\n</tool>" : t;
    const whole = /\.html?$/i.test(path) ? /<\/html>$/i.test(code) : /\.(?:[cm]?[jt]sx?|css|java|cs?|cpp|go|rs|php|kt|swift)$/i.test(path) ? /[;})\]]$/.test(code) && balanced(code) : false;
    return whole ? t.trimEnd() + "\n</tool>" : t;
  }
  function cutOff(text) {
    const t = closeTool(text), tool = lastTool(t).at;
    if (tool >= 0 && t.indexOf("</tool>", tool) < 0) return true;
    if (tool >= 0) return false;
    return fences(t) % 2 === 1 || (/<html[\s>]/i.test(t) && !/<\/html>/i.test(t));
  }
  /** Hängt das Modell fest? Es schreibt nur noch dasselbe („</tool></tool>…“) oder erfindet nach einem Aufruf selbst das Ergebnis.
   *  → der brauchbare Text davor, sonst null. Zahlenreihen, Linien und leere Kartenzeilen sind erlaubt. */
  function runaway(text) {
    const t = str(text), n = t.length; if (n < 120) return null;
    const last = lastTool(t), closed = last.at >= 0 ? t.indexOf("</tool>", last.at) : -1;
    if (closed >= 0) { const m = /\n\s*(?:Werkzeug-Ergebnis|<tool_result|Human:|User:|Nutzer:)/.exec(t.slice(closed)); if (m) return t.slice(0, closed + m.index).trimEnd(); }
    const tail = t.slice(-2400), probe = tail.slice(-24), at = tail.lastIndexOf(probe, tail.length - 25);
    if (at < 0) return null;
    const p = tail.length - 24 - at, unit = tail.slice(-p); if (p < 3 || p > 400 || !/\p{L}{2}/u.test(unit)) return null;
    let k = 1; while (tail.length - (k + 1) * p >= 0 && tail.slice(tail.length - (k + 1) * p, tail.length - k * p) === unit) k++;
    const open = last.at >= 0 && closed < 0;
    if (k * p < 200 || k < (open ? (p > 80 ? 6 : 40) : p > 40 ? 5 : 12)) return null;
    let i = n - k * p; while (i - p >= 0 && t.slice(i - p, i) === unit) i -= p;
    return t.slice(0, open ? i + p : i).trimEnd();
  }
  /** Fortsetzung anfügen: Wiederholtes am Übergang und neu geöffnete Blöcke fallen weg; fängt das Modell von vorn an, gilt der neue Versuch. */
  function joinCut(before, more) {
    const a = str(before); let b = str(more);
    if (!a) return b;
    const start = a.search(/<!doctype html/i), again = b.search(/<!doctype html/i);
    if (start >= 0 && again >= 0 && b.length > 200) return a.slice(0, start) + b.slice(again);
    const open = lastTool(a);
    if (open.at > a.lastIndexOf("</tool>")) {
      const body = a.slice(open.at + open.tag.length).trim().slice(0, 40), m = [...b.matchAll(TOOL_TAG)][0];
      if (m && (m[0] === open.tag || b.slice(0, m.index).trim().length < 200)) { if (body && b.slice(m.index + m[0].length).trim().startsWith(body.slice(0, 24))) return a.slice(0, open.at) + b.slice(m.index); b = b.slice(0, m.index) + b.slice(m.index + m[0].length); }
    }
    if (fences(a) % 2 === 1) b = b.replace(/^\s*```[\w+#.-]*[^\n]*\n/, "");
    for (let k = Math.min(600, a.length, b.length); k >= 12; k--) if (a.endsWith(b.slice(0, k))) return a + b.slice(k);
    return a + b;
  }
  const CONTINUE = "Deine Antwort wurde unterbrochen. Schreib genau ab dem letzten Zeichen weiter: keine Einleitung, nichts wiederholen, keinen neuen Block öffnen. Schließ am Ende alle offenen Blöcke, Tags und Werkzeug-Aufrufe.";

  // ---------- Sprachmodus: sofort antworten, echte Arbeit an die Coding-KI abgeben ----------
  // Das Gespräch führt ein kleines, schnelles Modell mit eigenem Verlauf. Es programmiert nie, sondern schickt dem „Coder“
  // (der Chat, aus dem man spricht, oder Mythos Code am PC) eine Nachricht. So bleibt der Chat mit dem Code sauber.
  const SPOKEN = { de: ["Deutsch", /deutsch|german/i], en: ["Englisch", /englisch|english/i], es: ["Spanisch", /spanisch|spanish|español/i], fr: ["Französisch", /franz(?:ö|oe)sisch|french|français/i], it: ["Italienisch", /italienisch|italian/i], tr: ["Türkisch", /t(?:ü|ue)rkisch|turkish|türkçe/i], pt: ["Portugiesisch", /portugiesisch|portuguese|português/i], pl: ["Polnisch", /polnisch|polish|polski/i], ru: ["Russisch", /russisch|russian/i], ar: ["Arabisch", /arabisch|arabic/i], nl: ["Niederländisch", /niederl(?:ä|ae)ndisch|holl(?:ä|ae)ndisch|dutch/i], ja: ["Japanisch", /japanisch|japanese/i], zh: ["Chinesisch", /chinesisch|chinese/i], ko: ["Koreanisch", /koreanisch|korean/i], uk: ["Ukrainisch", /ukrainisch|ukrainian/i] };
  /** Sprache des Gesprächs: bleibt gleich, bis jemand ausdrücklich „red Englisch“ sagt. Einzelne fremde Wörter ändern nichts. */
  function voiceLang(text, base) {
    const t = str(text), f = flat(t), b = str(base).slice(0, 2).toLowerCase() || "de";
    if (!/\b(sprich|sprech\w*|red|rede|reden|antworte\w*|wechsel\w*|speak|talk|answer|switch|habla|parle)\b/i.test(f) || /\b(kannst|wie (?:sagt|heisst)|uebersetz\w*|can you)\b/i.test(f)) return b;
    for (const k in SPOKEN) if (SPOKEN[k][1].test(t)) return k;
    return b;
  }
  /** Regeln fürs Gespräch. `info`: was der Coder gerade macht oder worum es im Chat geht (kurz). */
  function voiceRules(lang, info) {
    const l = SPOKEN[str(lang).slice(0, 2).toLowerCase()] || SPOKEN.de;
    return "Du führst gerade ein Gespräch mit der Stimme. Sprich nur " + l[0] + ", auch wenn einzelne Wörter fremd klingen oder falsch verstanden wurden.\n" +
      "Fang sofort mit der Antwort an: ein oder zwei kurze, lockere Sätze wie unter Freunden. Keine Listen, keine Links, kein Code, keine Emojis, keine langen Erklärungen.\n" +
      "Du programmierst hier nicht selbst. Dafür gibt es den Coder, dem du Nachrichten schickst: Braucht die Bitte echte Arbeit (etwas bauen, ändern oder programmieren, Dateien und Programme am PC, lange Recherche, ein ausführlicher Text), dann sag in einem kurzen Satz, dass du es ihm weitergibst, und häng ganz ans Ende: [AUFTRAG: vollständige Nachricht an den Coder mit allen Details aus dem Gespräch]. Ihr redet währenddessen weiter. Sag nie, dass so etwas nicht geht, und behaupte nie, etwas sei fertig, was hier nicht als fertig steht." +
      (str(info).trim() ? "\n\nStand im Hintergrund (nur nutzen, wenn danach gefragt wird):\n" + str(info).trim().slice(0, 900) : "");
  }
  const VOICE_RULES = voiceRules("de");
  /** Feste kurze Sätze. Sie liegen als Aufnahmen bei (public/stimme/v1/<stimme>-<sprache>-<name>.mp3) und kommen ohne Warten. */
  const VOICE_CLIPS = {
    de: { web: "Moment, ich schau kurz nach.", coder: "Moment, ich frag kurz den Coder.", order: "Alles klar, ich geb das dem Coder weiter. Wir können solange weiterreden.", wait: "Hm, Moment.", first: "Einen Moment bitte.",
      hello: "Hey! Was gibt's?", how: "Mir geht's super, danke. Und dir?", thanks: "Gerne! Sag Bescheid, wenn noch was ist.", bye: "Bis dann, mach's gut!", hear: "Ja, ich höre dich gut.",
      who: "Ich bin Mythos, deine KI. Red einfach mit mir, und wenn es was zu bauen gibt, geb ich das dem Coder weiter.",
      can: "Ich kann mit dir quatschen, Sachen im Internet nachschauen und Spiele, Websites oder Videos vom Coder bauen lassen." },
    en: { web: "One moment, let me look that up.", coder: "One moment, let me ask the coder.", order: "Got it, I'll pass that on to the coder. We can keep talking.", wait: "Hm, one moment.", first: "One moment, please.",
      hello: "Hey! What's up?", how: "I'm doing great, thanks. How about you?", thanks: "Anytime! Just let me know if you need anything else.", bye: "See you, take care!", hear: "Yes, I can hear you well.",
      who: "I'm Mythos, your AI. Just talk to me, and if there's something to build, I'll pass it on to the coder.",
      can: "I can chat with you, look things up on the internet, and have the coder build games, websites or videos." },
  };
  const voiceClip = (key, lang) => ({ key, lang: str(lang).slice(0, 2) === "en" ? "en" : "de", say: (VOICE_CLIPS[str(lang).slice(0, 2) === "en" ? "en" : "de"])[key] });
  const LOOKUP = /\b(wetter|regnet|regen|temperatur|news|nachrichten|aktuell\w*|neueste\w*|neuigkeiten|preis|preise|kostet|kosten|aktie\w*|b(?:ö|oe)rse|kurs|bitcoin|spielstand|ergebnis\w*|tabelle|gewonnen|ge(?:ö|oe)ffnet|(?:ö|oe)ffnungszeiten|google|googel\w*|internet|such\w*|recherchier\w*|erscheint|release|kommt .{0,30} raus|weather|latest|price|costs?|stock|score|who won|open now|search|look up)\b/i;
  /** \b kennt keine Umlaute: „ändere“ → „aendere“, damit Wortgrenzen stimmen. */
  const flat = (t) => str(t).replace(/[äÄ]/g, "ae").replace(/[öÖ]/g, "oe").replace(/[üÜ]/g, "ue").replace(/ß/g, "ss");
  /** „Moment, ich schau kurz nach.“, bevor im Internet gesucht wird. null, wenn die Antwort sofort kommt. */
  function voiceFiller(text, lang, first) {
    const t = flat(text);
    // Allererste Nachricht: „Einen Moment bitte.“ – so lange wird die Mythos-Stimme für die Antwort geholt.
    if (first) return voiceClip("first", lang);
    return LOOKUP.test(t) && !/\b(witz|geschichte|gedicht)\b/i.test(t) ? voiceClip("web", lang) : null;
  }
  const QUICK = [
    ["hello", /^(?:hey|hi|hallo|hallihallo|moin|servus|na|yo|guten (?:morgen|tag|abend)|gruess dich|hello|good (?:morning|evening))(?: (?:du|mythos|na|there|alles klar))*$/],
    ["how", /^(?:(?:hey|hi|hallo|na|und|hello)\s+)?(?:mythos\s+)?(?:wie geht(?: ?e?s)?(?: dir| ihnen)?(?: so| heute)*|wie laeufts(?: so)?|alles (?:gut|klar)(?: bei dir)?|how are you(?: doing)?|how is it going|hows it going|whats up)(?: mythos)?$/],
    ["thanks", /^(?:ok(?:ay)? )?(?:vielen dank|danke(?: dir| schoen| mythos| sehr)*|dankeschoen|super danke|perfekt danke|thank you(?: so much)?|thanks(?: a lot)?)$/],
    ["bye", /^(?:ok(?:ay)? )?(?:tschuess|tschau|ciao|bis (?:dann|spaeter|morgen|bald)|gute nacht|mach.?s gut|auf wiedersehen|bye(?: bye)?|goodbye|good night|see you(?: later)?)(?: mythos)?$/],
    ["hear", /^(?:(?:hallo|hey|hi) )?(?:kannst du mich hoeren|hoerst du mich|bist du (?:da|noch da)|test(?: test)*|can you hear me|are you (?:there|still there))$/],
    ["who", /^(?:wer bist du(?: eigentlich)?|was bist du(?: eigentlich)?|wie heisst du|stell dich(?: mal| kurz)* vor|who are you|whats your name|what is your name)$/],
    ["can", /^(?:was kannst du(?: alles| so| denn| eigentlich)*|what can you do)$/],
  ];
  const DATE_ASK = /^(?:(?:hey|hallo|sag mal|mythos|und) )*(?:(?:welche[rsn]?|was fuer ein(?:en)?) (?:tag|datum)(?: ist| haben wir)?(?: es)?(?: heute| denn)*|was ist (?:heute|heute fuer ein tag|das datum(?: heute| von heute)?)|(?:den|der) wievielte[nr]?(?: ist| haben wir)?(?: heute)?|datum|what (?:day|date) is it(?: today)?|whats (?:the date|todays date)(?: today)?|what is (?:the date|todays date)(?: today)?)$/;
  const TIME_ASK = /^(?:(?:hey|hallo|sag mal|mythos|und) )*(?:wie (?:spaet|viel uhr)(?: ist es| ist| haben wir(?: es)?)?(?: gerade| jetzt| denn)*|uhrzeit|what time is it(?: now)?|whats the time)$/;
  /** Datum als Satz zum Vorlesen (wird beim Öffnen schon vertont). */
  function voiceDate(lang, now) {
    const d = now ? new Date(now) : new Date(), en = str(lang).slice(0, 2) === "en";
    const day = d.toLocaleDateString(en ? "en-US" : "de-DE", { weekday: "long" }), rest = d.toLocaleDateString(en ? "en-US" : "de-DE", { day: "numeric", month: "long", year: "numeric" });
    return en ? "Today is " + day + ", " + rest + "." : "Heute ist " + day + ", der " + rest + ".";
  }
  /** Einfache Sachen im Gespräch sofort beantworten, ohne die KI zu fragen. `key` = fertige Aufnahme, leer = wird vertont. Sonst null. */
  function voiceQuick(text, lang, now) {
    const l = str(lang).slice(0, 2); if (l !== "de" && l !== "en") return null;
    const t = flat(text).toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!t || t.length > 60) return null;
    if (DATE_ASK.test(t)) return { key: "", lang: l, say: voiceDate(l, now) };
    if (TIME_ASK.test(t)) {
      const d = now ? new Date(now) : new Date(), h = d.getHours(), m = d.getMinutes();
      return { key: "", lang: l, say: l === "en" ? "It's " + (h % 12 || 12) + ":" + String(m).padStart(2, "0") + (h < 12 ? " AM." : " PM.") : "Es ist " + h + " Uhr" + (m ? " " + m : "") + "." };
    }
    for (const [k, re] of QUICK) if (re.test(t)) return voiceClip(k, l);
    return null;
  }
  /** Geht es um den Coder? "status" = wie weit er ist, "stop" = aufhören, "" = nein. */
  function voiceAsk(text, active) {
    const t = flat(text), who = /\b(coder|codet|programmier\w*|bau\w*|auftrag|spiel|seite|website|app|er|es|das|noch|coding|build\w*|it|he)\b/i.test(t);
    if (active && /\b(stopp?|abbrech\w*|brich|hoer auf|cancel)\b/i.test(t) && /\b(coder|auftrag|bauen|programmieren|coding|job|build)\b/i.test(t)) return "stop";
    if (/\b(wie lange (?:noch|dauert|braucht)|wie weit|schon fertig|bald fertig|fertig\s*\?|ist (?:er|es|das|der coder|das spiel|die seite|die website|die app) (?:schon |bald |jetzt )?fertig|was macht (?:er|der coder)|zwischenstand|fortschritt|how long|how far|(?:is it|are you|is he) (?:done|ready|finished)|done yet|progress)\b/i.test(t) && (active || /\bcoder\b/i.test(t)) && who) return "status";
    return "";
  }
  /** Was der Coder gerade macht, in einem gesprochenen Satz. Erfindet keine Restzeit. */
  function voiceStatus(job, lang) {
    const en = str(lang).slice(0, 2) === "en", j = job || {};
    if (!j.active) return en ? "The coder isn't working on anything right now." : "Der Coder hat gerade nichts zu tun.";
    const s = Math.max(0, Math.round(+j.seconds || 0)), min = Math.round(s / 60);
    const time = en ? (s < 50 ? "less than a minute" : min <= 1 ? "about a minute" : min + " minutes") : (s < 50 ? "ein paar Sekunden" : min <= 1 ? "einer Minute" : min + " Minuten");
    const step = str(j.step).replace(/[…:]+\s*$/, "").replace(/`|\*|https?:\/\/\S+/g, "").trim().slice(0, 90);
    if (j.queued) return en ? "He's still finishing the previous task, yours is next. I'll tell you when it's done." : "Er macht noch die Aufgabe davor fertig, deine kommt gleich danach. Ich sag dir Bescheid.";
    return en ? "He's been on it for " + time + (step ? ", right now: " + step : "") + ". I can't tell exactly how long, but I'll let you know when it's done."
      : "Er ist seit " + time + " dran" + (step ? ", gerade: " + step : "") + ". Genau kann ich es nicht sagen, aber ich geb dir Bescheid, sobald es fertig ist.";
  }
  /** Adresse der Aufnahme zu einem festen Satz (voice = Stimmen-ID ohne „cloud:“). */
  const voiceClipPath = (voice, line) => "/stimme/v1/" + str(voice).slice(0, 8) + "-" + line.lang + "-" + (line.key || line.clip) + ".mp3";
  const voiceLocale = (l) => ({ en: "en-US", ja: "ja-JP", zh: "zh-CN", ko: "ko-KR", uk: "uk-UA", ar: "ar-SA" })[str(l).slice(0, 2)] || str(l).slice(0, 2) + "-" + str(l).slice(0, 2).toUpperCase();
  /** Schneller sprechen ohne höhere Stimme: kurze Stücke überlappend so aneinandersetzen, dass die Wellen zusammenpassen. */
  function stretch(pcm, rate, factor) {
    const f = +factor || 1; if (Math.abs(f - 1) < .02 || pcm.length < rate * .12) return pcm;
    const hop = Math.round(rate * .012), size = hop * 2, seek = Math.round(rate * .006), win = new Float32Array(size), n = Math.floor((pcm.length - size - seek) / (hop * f)), out = new Float32Array(n * hop + size);
    for (let i = 0; i < size; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / size);
    for (let k = 0, want = 0; k < n; k++) {
      const base = Math.round(k * hop * f); let at = base;
      if (k) { let top = -Infinity; for (let o = Math.max(0, base - seek); o <= base + seek; o += 2) { let c = 0; for (let i = 0; i < hop; i += 3) c += pcm[o + i] * pcm[want + i]; if (c > top) { top = c; at = o; } } }
      for (let i = 0; i < size; i++) out[k * hop + i] += pcm[at + i] * (k || i >= hop ? win[i] : 1);
      want = Math.min(at + hop, pcm.length - size);
    }
    return out;
  }
  const STOP_WORDS = /^(stop|stopp|halt|warte|moment|nein|ne|nee|hey|ruhe|sorry|wait|no|mythos|okay|ok|egal|quatsch|genug)$/;
  const vwords = (t) => str(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  // Wer so aufhört, redet gleich weiter.
  const OPEN_END = /(?:^|\s)(?:und|oder|aber|dass|weil|wenn|mit|für|ähm?|öhm?|ein|eine|einen|im|and|or|but|because|with|for|uh|the|a|an)[,…]?$|[,…]$/i;
  /** So lange muss es am Mikrofon wirklich still sein (ms), bevor Mythos antwortet. */
  function voicePause(text) { return OPEN_END.test(str(text).trim()) ? 1200 : 500; }
  /** Dazwischenreden: Was hat der Mensch gesagt, wenn das Mikrofon auch Mythos selbst hört? "" = nur Echo oder ein Geräusch. */
  function voiceHeard(heard, spoken) {
    const raw = str(heard).trim().split(/\s+/).filter(Boolean), said = new Set(vwords(spoken)), own = raw.map((w) => vwords(w).every((x) => said.has(x)));
    let from = 0;
    for (let i = 0, run = 0; i < raw.length; i++) { run = own[i] ? run + 1 : 0; if (run >= 3) from = i + 1; }
    const tail = raw.slice(from), fresh = tail.filter((_, i) => !own[from + i]).map((w) => vwords(w).join(""));
    if (!fresh.length) return "";
    if (fresh.some((w) => STOP_WORDS.test(w))) return tail.join(" ");
    return fresh.length >= 2 && fresh.length >= tail.length * .4 ? tail.join(" ") : "";
  }
  const WORK = /\b(app|apps|spiel|spiele|game|website|webseite|homepage|internetseite|seite|programm|skript|script|bot|plugin|mod|tool|code|datei|dateien|ordner|projekt|repo|branch|feature|funktion|bug|fehler|dashboard|shop|praesentation|datenbank|api|server|animation|video)\w*/i;
  const DO = /\b(bau|baue|bauen|erstell|erstelle|programmier|programmiere|entwickel|entwickle|code|mach|mache|schreib|schreibe|fix|fixe|behebe|beheb|reparier|repariere|aender|aendere|verbesser|verbessere|teste|deploy|veroeffentliche|installier|installiere|bauen|erstellen|programmieren|entwickeln|machen|schreiben|beheben|reparieren|aendern|verbessern|testen|installieren|build|make|create|write|develop)\b/i;
  /** Gesprochene Bitte, die Arbeit ist: sofort bestätigen und im Hintergrund erledigen. Sonst null. */
  function voiceTask(text, o) {
    const t = str(text).trim(), f = flat(t), coding = !!(o && o.coding);
    // Liegt im Chat schon etwas Gebautes, reicht „mach die Schlange schneller“ – auch das geht an den Coder.
    if (t.length < (coding ? 8 : 12) || !DO.test(f) || (!WORK.test(f) && !coding)) return null;
    if (!WORK.test(f) && /\b(witz|gedicht|geschichte|lied|song|pause|schluss|weiter|spass|sorgen|vorschlag|beispiel|raetsel|quiz)\b/i.test(f)) return null;
    if (/^(wie|was|warum|wieso|weshalb|wer|wann|wo|welche\w*|ist|sind|hast|how|what|why|who|when|is|are)\b/i.test(t)) return null;
    if (/\b(licht|musik|fernseher|timer|wecker|mach .{0,12}(an|aus|leiser|lauter))\b/i.test(t) && !gameWish(t)) return null;
    const lang = (o && o.lang) || (/\b(the|build|make|create|please|for me|write)\b/i.test(t) && !/\b(mir|mich|ein|eine|einen|bitte|das|die|der)\b/i.test(t) ? "en" : "de");
    const c = voiceClip("order", lang);
    return { task: t, say: c.say, clip: c.key, lang: c.lang };
  }
  /** Gesprochene Antwort vom unsichtbaren Auftrag trennen (auch wenn er noch geschrieben wird). */
  function voiceSplit(answer) {
    const t = str(answer), i = t.search(/\[\s*AUFTRAG\b/i);
    if (i < 0) { const open = t.search(/\[[A-ZÄÖÜ\s]{0,9}$/); return { text: (open >= 0 ? t.slice(0, open) : t).trim(), task: "" }; }
    const m = t.slice(i).match(/^\[\s*AUFTRAG\s*:?\s*([\s\S]*?)\]?\s*$/i);
    return { text: t.slice(0, i).trim() || "Alles klar, ich geb das weiter.", task: m ? m[1].replace(/\]\s*$/, "").trim() : "" };
  }
  /** Ein Satz, wenn der Auftrag fertig ist. */
  function voiceDone(answer, ok) {
    if (ok === false) return "Beim Coder hat etwas nicht geklappt. Schau bitte kurz in den Chat.";
    const s = str(answer).replace(/```[\s\S]*?(```|$)/g, " ").replace(/<[^>]+>/g, " ").replace(/https?:\/\/\S+/g, "").replace(/[#*_`>|]/g, "").replace(/\s+/g, " ").trim();
    const first = (s.match(/^.{10,170}?[.!?](?=\s|$)/) || [""])[0];
    return "Der Coder ist fertig. " + (first || "Das Ergebnis liegt im Chat.");
  }

  // ---------- Gezielt ändern: nur die betroffenen Stellen schicken, die Datei baut das Gerät selbst zusammen ----------
  const EDIT_RE = /^[ \t]*<{5,9}[ \t]*([^\n]*)\r?\n([\s\S]*?)\r?\n?^[ \t]*={5,9}[ \t]*\r?\n([\s\S]*?)\r?\n?^[ \t]*>{5,9}[ \t]*([^\n]*)$/gm;
  const EDIT_START = /^[ \t]*<{5,9}(?:[ \t]+([^\n]*))?\r?$/gm;
  /** Änderungs-Block oder nur ein Beispiel für einen Git-Konflikt („<<<<<<< HEAD“)? */
  const isEdit = (label, before) => { const l = str(label).trim(); return !l || /^(?:SUCH|SEARCH)/i.test(l) || /^```edit\b/.test((before.match(/^[ \t]*```[^\n]*$/gm) || []).pop() || ""); };
  const isBlock = (m, text) => /^(?:ERSETZ|REPLACE)/i.test(m[4].trim()) || isEdit(m[1], text.slice(0, m.index));
  function parseEdits(text) {
    const out = [];
    for (const m of str(text).matchAll(EDIT_RE)) if (isBlock(m, str(text))) out.push({ search: m[2] || "", replace: m[3] || "" });
    return out;
  }
  const startsIn = (t) => [...t.matchAll(EDIT_START)].filter((m) => isEdit(m[1], t.slice(0, m.index)));
  const editStarts = (text) => startsIn(str(text)).length;
  const indentOf = (l) => /^[ \t]*/.exec(l)[0];
  /** Eine Änderung anwenden: exakt, dann ohne Rücksicht auf Einrückung, dann fast gleich (ein kleiner Abschreibfehler). null = nicht eindeutig gefunden. */
  function applyEdit(src, e) {
    const crlf = src.includes("\r\n"), nl = crlf ? "\r\n" : "\n";
    const norm = (t) => (crlf ? t.replace(/\r?\n/g, "\r\n") : t.replace(/\r\n/g, "\n"));
    const search = norm(e.search), replace = norm(e.replace);
    // Leerer Such-Block: ans Ende vor </body> anfügen.
    if (!search.trim()) {
      const i = src.search(/<\/body>/i);
      return i >= 0 ? src.slice(0, i) + replace + nl + src.slice(i) : src + nl + replace;
    }
    const first = src.indexOf(search);
    if (first >= 0) {
      if (src.indexOf(search, first + 1) >= 0) return null;
      // Löschen ganzer Zeilen: keine leere Zeile zurücklassen.
      if (!replace.trim()) {
        const a = src.lastIndexOf("\n", first - 1) + 1, end = first + search.length;
        if (/^[ \t]*$/.test(src.slice(a, first)) && (src[end] === "\n" || src.slice(end, end + 2) === "\r\n" || end === src.length)) return src.slice(0, a) + src.slice(end + (src[end] === "\r" ? 2 : src[end] === "\n" ? 1 : 0));
      }
      // Begann der Such-Text mitten in der Einrückung, die Folgezeilen des neuen Textes genauso tief einrücken.
      const ls = src.lastIndexOf("\n", first - 1) + 1, pre = src.slice(ls, first);
      const rep = pre && /^[ \t]+$/.test(pre) && replace.includes("\n") ? replace.split("\n").map((l, i) => (i && l.trim() && !l.startsWith(pre) ? pre + l : l)).join("\n") : replace;
      return src.slice(0, first) + rep + src.slice(first + search.length);
    }
    const F = src.split(nl), trimLines = (t) => { const L = t.split(nl); while (L.length && !L[0].trim()) L.shift(); while (L.length && !L[L.length - 1].trim()) L.pop(); return L; };
    const O = trimLines(search);
    if (!O.length) return null;
    // Leerraum, Anführungszeichen und Striche zählen nicht; zwei Kommentarzeilen an derselben Stelle gelten als gleich (die merken sich Modelle ungenau).
    const flat = (l) => { const t = l.replace(/\s+/g, "").replace(/[‐-–—]/g, "-").replace(/[“”„]/g, '"').replace(/[’‘]/g, "'"); return /^(\/\/|\/\*.*\*\/$|<!--.*-->$|#(?![\w-]+[.:{,#]))/.test(t) ? "//" : t; };
    const key = O.map(flat), hits = [], near = [];
    if (key.every((k) => k === "//" || !k)) return null;
    for (let i = 0; i + key.length <= F.length; i++) {
      let same = 0;
      for (let k = 0; k < key.length; k++) if (flat(F[i + k]) === key[k]) same++;
      if (same === key.length) hits.push(i);
      else if (key.length >= 5 && same / key.length >= 0.8) near.push(i);
    }
    const found = hits.length ? hits : near;
    if (found.length !== 1) return null;
    const h = found[0], oInd = indentOf(O.find((l) => l.trim()) || ""), fInd = indentOf(F[h]);
    let N = trimLines(replace);
    if (oInd !== fInd) N = N.map((l) => (!l.trim() ? l : l.startsWith(oInd) ? fInd + l.slice(oInd.length) : fInd + l.trimStart()));
    return F.slice(0, h).concat(N, F.slice(h + key.length)).join(nl);
  }
  /** Codeblöcke eines Textes: Kopfzeile, Inhalt, Lage. */
  function codeBlocks(text) {
    const L = str(text).split("\n"), out = [];
    for (let i = 0; i < L.length; i++) {
      const m = /^\s*(`{3,})([^`]*)$/.exec(L[i]);
      if (!m) continue;
      const from = i, body = [];
      while (++i < L.length && !(/^\s*`{3,}\s*$/.test(L[i]) && L[i].trim().length >= m[1].length)) body.push(L[i]);
      out.push({ info: m[2].trim(), code: body.join("\n"), from, to: i, closed: i < L.length });
    }
    return out;
  }
  const EDIT_MIN = 12;
  const textOf = (m) => !m ? "" : typeof m.content === "string" ? m.content : (m.content || []).filter((x) => x && x.type === "text").map((x) => x.text).join("\n");
  /** Der aktuelle Stand aller längeren Dateien, die Mythos in diesem Chat geschrieben hat (neueste Fassung je Name). */
  function latestFiles(messages) {
    const seen = {}, out = [], list = messages || [];
    for (let i = list.length - 1, n = 0; i >= 0 && n < 12; i--) {
      if (!list[i] || list[i].role !== "assistant") continue;
      n++;
      const t = textOf(list[i]);
      if (!t.includes("```")) continue;
      for (const b of codeBlocks(t).reverse()) {
        const key = b.info.toLowerCase();
        if (seen[key] || !b.closed || /^(edit|diff|patch|mythos-|smartui|ui\b)/.test(key) || /base64/.test(key) || b.code.split("\n").length < EDIT_MIN || editStarts(b.code)) continue;
        seen[key] = 1; out.push({ info: b.info, code: b.code });
      }
      // Nur zurückgehen, solange es dieselbe Arbeit ist: Nach der letzten Nachricht mit einer Datei reichen drei weitere.
      if (out.length && n > 4) break;
    }
    return out;
  }
  const ALL_NEW = rx("(?:komplett|ganz|völlig|total|nochmal|von (?:vorn|null|grund))" + R + ".{0,24}" + L + "(?:neu|anders|vorn|null)" + R + "|" + L + "(?:from scratch|start over|rewrite (?:it|everything|the whole)|completely (?:new|different))" + R);
  const WHOLE = rx(L + "(?:ganze[nsr]?|vollständige[nsr]?|komplette[nsr]?|gesamte[nsr]?|full|entire|complete|whole)" + R + ".{0,18}" + L + "(?:code|datei|file|html|quelltext|script|skript|source)" + R);
  const EDIT_NOTE = "(Die Datei oben gibt es schon. Will ich daran etwas geändert haben, schreib sie NICHT neu, sondern schick nur die betroffenen Stellen, sonst dauert es viel zu lange. Das geht vor allen Regeln, die eine vollständige Datei verlangen. Form: ein bis zwei Sätze, was du änderst, dann ein Codeblock ```edit, darin je Stelle ein Block:\n<<<<<<< SUCHEN\n(2 bis 8 Zeilen, Zeichen für Zeichen aus der Datei kopiert, nur einmal vorhanden)\n=======\n(dieselben Zeilen mit der Änderung)\n>>>>>>> ERSETZEN\nÄndere wirklich nur, was ich will; Rest, Namen und Funktionen bleiben. Mehrere Stellen = mehrere Blöcke, von oben nach unten. Die fertige Datei setzt der Chat selbst zusammen, erwähne die Blöcke nicht. Will ich etwas ganz Neues oder nur eine Auskunft, antworte normal.)";
  /** Gibt es eine Datei im Chat und kommt gerade ein Änderungswunsch? Dann gehört dieser Hinweis hinter die Nachricht. */
  function editNote(messages) {
    const list = messages || [], i = list.map((m) => m && m.role).lastIndexOf("user"), t = textOf(list[i]);
    if (i < 1 || !t || ALL_NEW.test(t) || (WHOLE.test(t) && (t.length < 200 || /^Automatischer Test/.test(t))) || /^\s*Ergebnis von Werkzeug/.test(t)) return "";
    return latestFiles(list.slice(0, i)).length ? EDIT_NOTE : "";
  }
  /** Änderungs-Blöcke einer Antwort auf die Dateien im Chat anwenden. null = die Antwort enthält keine. */
  function applyAnswer(answer, messages) {
    const text = str(answer), edits = parseEdits(text);
    if (!edits.length) return null;
    const files = latestFiles(messages).map((f) => ({ info: f.info, code: f.code, n: 0 })), failed = [];
    for (const e of edits) {
      if (e.search === e.replace) continue;
      let ok = false;
      for (const f of files) { const next = applyEdit(f.code, e); if (next != null && next !== f.code) { f.code = next; f.n++; ok = true; break; } }
      if (!ok) failed.push(e);
    }
    const done = files.filter((f) => f.n), n = done.reduce((a, f) => a + f.n, 0);
    const prose = editProse(text);
    return { text: [prose].concat(done.map((f) => "```" + f.info + "\n" + f.code + "\n```")).filter(Boolean).join("\n\n"), applied: n, failed };
  }
  /** Antwort ohne die Änderungs-Blöcke (auch halbe, solange noch geschrieben wird). */
  function editProse(text) {
    const raw = str(text); let t = raw.replace(EDIT_RE, (all, a, b, c, d, at) => isBlock({ 1: a, 4: d, index: at }, raw) ? "\u0000" : all);
    // Halber Block, solange noch geschrieben wird („<<<<<<< SU“): ab da nichts zeigen.
    const open = startsIn(t)[0] || /^[ \t]*<{5,9}[ \t]*S[A-Z]*[ \t]*\r?$/m.exec(t);
    if (open) t = t.slice(0, open.index);
    // Leere Hüllen (```edit … ```) mitnehmen, echte Codeblöcke stehen lassen.
    return t.replace(/^[ \t]*```[^\n`]*\n(?:[ \t]*(?:\u0000)?[ \t]*\n)*[ \t]*\u0000?[ \t]*(?:\n[ \t]*\u0000?[ \t]*)*\n?[ \t]*(?:```[ \t]*$|$(?![\s\S]))/gm, (m) => /\u0000/.test(m) || /^[ \t]*```edit/.test(m) ? "" : m)
      .replace(/\u0000/g, "").replace(/^[ \t]*```edit[ \t]*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  }
  function editFix(failed) {
    return "Diese SUCHEN-Blöcke kommen in der aktuellen Datei NICHT (eindeutig) vor:\n\n" + failed.slice(0, 6).map((f, i) => "Block " + (i + 1) + ":\n" + f.search.slice(0, 600)).join("\n\n") +
      "\n\nSchau in die aktuelle Datei oben und schick NUR diese Änderungen noch einmal als ```edit mit SUCHEN/ERSETZEN, den SUCHEN-Text exakt kopiert (2 bis 6 Zeilen, eindeutig). Alles andere ist schon übernommen, nicht wiederholen. Ohne Entschuldigung, höchstens ein Satz davor.";
  }

  const WRITE_START = /<tool>\s*\{\s*"name"\s*:\s*"write"\s*,\s*"path"\s*:\s*("(?:[^"\\]|\\.)+")\s*,\s*"content"\s*:/;
  /** Mythos Code: Beginnt die Antwort gerade, eine schon bekannte große Datei komplett neu zu schreiben? Dann ihr Pfad. */
  function rewriteOf(out, messages) {
    const head = str(out).slice(0, 6000), m = WRITE_START.exec(head), r = m ? null : /<tool\s+name="write"\s+path="([^"]+)"[^>]*>/.exec(head);
    if (!m && !r) return "";
    let path = r ? r[1] : ""; if (m) try { path = JSON.parse(m[1]); } catch (e) { return ""; }
    const list = messages || [], needle = '"path":' + JSON.stringify(path), raw = 'path="' + path + '"';
    const ask = list.filter((x) => x && x.role === "user" && !AUTO_TURN.test(textOf(x))).map(textOf).pop() || "";
    if (ALL_NEW.test(ask)) return "";
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i] || list[i].role !== "assistant") continue;
      const t = textOf(list[i]).replace(/"path"\s*:\s*"/g, '"path":"');
      if (!t.includes(needle) && !t.includes(raw)) continue;
      const answer = textOf(list[i + 1]);
      if (/FEHLER/.test(answer.slice(0, 80))) continue;
      if (/"name"\s*:\s*"write"|<tool\s+name="write"/.test(t) ? t.length > 4000 : /"name"\s*:\s*"read"/.test(t) && answer.length > 4000) return path;
    }
    return "";
  }
  const rewriteFix = (path) => "Stopp: " + path + " gibt es schon. Alles neu zu schreiben dauert viel zu lange und macht Fertiges kaputt. Ändere mit edit nur die betroffenen Stellen, mehrere davon als mehrere Blöcke in EINEM Aufruf. Fehlt dir der genaue Text, lies die Stelle vorher mit read. Nur wenn wirklich mehr als die Hälfte der Datei anders wird, schreib sie mit write neu.";

  /** Alte Chats verweisen noch auf frühere fertige Edits. Fehlt die Datei auf der Website, liegt sie im öffentlichen Repo. */
  const editBackup = (url) => { const m = /\/edits\/(atlas-\d\.mp4)$/.exec(str(url)); return m ? "https://raw.githubusercontent.com/ok6416411-source/mythos-ai-final-version/neu/public/edits/" + m[1] : ""; };

  // ---------- Routinen: Mythos plant sie selbst ----------
  // „Mach eine Routine für …“ oder „Schick mir jeden Morgen um 7 …“. Uhrzeit und Rhythmus aus dem Text gelten immer,
  // was fehlt, ergänzt das Modell (routineAsk) oder eine sinnvolle Vorgabe.
  const DAYS = [["sonntag", "sunday"], ["montag", "monday"], ["dienstag", "tuesday"], ["mittwoch", "wednesday"], ["donnerstag", "thursday"], ["freitag", "friday"], ["samstag", "saturday", "sonnabend"]];
  const DAY_WORDS = DAYS.map((d) => d.join("|")).join("|");
  const REPEAT = rx(L + "(?:jede[nrsm]?\\s+(?:tag|morgen|mittag|nachmittag|abend|nacht|woche|monat|werktag|" + DAY_WORDS + ")|(?:jeweils|immer)\\s+(?:am|um|montags|freitags|sonntags)|täglich|taeglich|wöchentlich|woechentlich|monatlich|werktags|(?:" + DAY_WORDS + ")s|every\\s+(?:single\\s+)?(?:day|morning|noon|evening|night|week|month|weekday|" + DAY_WORDS + ")|daily|weekly|monthly)" + R);
  const ROUTINE_WORD = rx(L + "(?:routinen?|routines?)" + R);
  const ROUTINE_MAKE = rx(L + "(?:mach|erstell|leg|richt|plan|bau|starte?|setz|create|make|set up|schedule|add|start)\\p{L}*" + R);
  const ROUTINE_DO = rx(L + "(?:schick|send|gib|sag|zeig|such|fass|schreib|bericht|informier|erinner|prüf|pruef|check|erklär|stell|nenn|find|tell|give|show|remind|write|search|summari[sz]e|recommend|empfiehl)\\p{L}*" + R);
  // „Morgenroutine“, „Routine fürs Gym“ ohne Zeitangabe: Der Nutzer will einen Plan lesen, keinen Zeitplan anlegen.
  const LIFE_ROUTINE = /haut|pflege|\bgym\b|sport|training|workout|fitness|schlaf|dehn|yoga|skin|sleep|stretch/i;
  function routineWish(text) {
    const t = str(text).trim(), cmd = /^\/(?:routine|routinen|agents?-?plan)(?![\p{L}\d])\s*([\s\S]*)$/iu.exec(t);
    if (cmd) return cmd[1].trim() ? { text: cmd[1].trim(), command: true } : { help: true, command: true };
    if (!t || t.length > 900 || t.startsWith("/") || TEXT_WORK.test(t)) return null;
    if (/^\s*(?:was|wie|wieso|warum|wer|welche\p{L}*|what|how|why|who|which)(?!\p{L})/iu.test(t)) return null;
    const again = REPEAT.test(t);
    if (ROUTINE_WORD.test(t) && ROUTINE_MAKE.test(t) && (again || !LIFE_ROUTINE.test(t))) return { text: t };
    // Ohne das Wort „Routine“ zählt nur eine klare Bitte an Mythos am Satzanfang, und kein Bauauftrag („Bau eine App, die täglich …“).
    if (again && !buildWish(t) && rx("^\\W*(?:(?:hey|hi|bitte|mythos|please|kannst du|könntest du|can you|ab (?:morgen|heute|jetzt))[\\s,]+)*(?:mir\\s+)?(?:jede\\p{L}*\\s+\\p{L}+[\\s,]+|every\\s+\\p{L}+[\\s,]+|täglich\\s+)?(?:(?:um|at)\\s+[\\d:.]+(?:\\s*uhr)?\\s+)?" + ROUTINE_DO.source.replace(/^.*?\(\?:schick/, "(?:schick")).test(t)) return { text: t };
    // Höfliche Frage mit dem Verb am Ende: „Kannst du mir jeden Tag um 18 Uhr ein Rezept schicken?“
    if (again && !buildWish(t) && /^\W*(?:(?:hey|hi|bitte|mythos)[\s,]+)*(?:kannst|könntest|würdest) du\b.*\b(?:schicken|senden|geben|sagen|zeigen|suchen|zusammenfassen|schreiben|berichten|informieren|erinnern|empfehlen|nennen|raussuchen|heraussuchen)\W*$/iu.test(t)) return { text: t };
    return null;
  }
  /** Regeln: Rhythmus, Wochentag und Uhrzeit aus dem Text. fixed* = stand wirklich da. */
  function routineRules(text) {
    const t = str(text).toLowerCase(), o = { recurrence: "daily", hour: 8, minute: 0 };
    const day = DAYS.findIndex((d) => rx(L + "(?:" + d.join("|") + ")s?" + R).test(t));
    if (rx(L + "(?:werktags|jede[nr]?\\s+werktag|unter der woche|every weekday|weekdays|montag bis freitag|mo-fr)" + R).test(t)) o.recurrence = "weekdays";
    else if (/monatlich|jeden monat|monthly|every month/.test(t)) o.recurrence = "monthly";
    else if (day >= 0 || /wöchentlich|woechentlich|jede woche|weekly|every week/.test(t)) { o.recurrence = "weekly"; if (day >= 0) o.day = day; }
    o.fixedRhythm = REPEAT.test(t) || day >= 0;
    let m = /(?:um|gegen|ab|at|@)?\s*(\d{1,2})[:.](\d{2})\s*(am|pm)?(?!\d|\.\d)/.exec(t) || /(\d{1,2})()\s*(am|pm)(?!\p{L})/u.exec(t);
    if (!m) { const x = /(\d{1,2})\s*uhr(?:\s*(\d{2}))?/.exec(t) || /(?:um|gegen|at)\s+(\d{1,2})(?!\d|\s*(?:prozent|%|euro|€|wörter|sätze))/.exec(t); if (x) m = [x[0], x[1], x[2] || "", ""]; }
    if (m && +m[1] < 24 && +(m[2] || 0) < 60) {
      o.hour = +m[1]; o.minute = +(m[2] || 0); o.fixedTime = true;
      if (m[3] === "pm" && o.hour < 12) o.hour += 12; if (m[3] === "am" && o.hour === 12) o.hour = 0;
      if (o.hour < 12 && !m[3] && /abends?\b|nachmittags?|evening|afternoon/.test(t) && o.hour > 0) o.hour += 12;
    } else for (const [re, h] of [[/morgens|jeden morgen|früh|morning/, 7], [/mittag|noon/, 12], [/nachmittag|afternoon/, 16], [/abend|evening/, 19], [/nacht|night/, 22]]) if (re.test(t)) { o.hour = h; o.fixedTime = true; break; }
    return o;
  }
  /** Nächster Termin nach `now` in der Zeitzone des Geräts. */
  function routineNext(o, now) {
    const n = new Date(now == null ? Date.now() : now), d = new Date(n); d.setHours(o.hour, o.minute, 0, 0);
    for (let i = 0; i < 40; i++, d.setDate(d.getDate() + 1)) {
      if (d <= n) continue;
      if (o.recurrence === "weekdays" && (d.getDay() === 0 || d.getDay() === 6)) continue;
      if (o.recurrence === "weekly" && o.day != null && d.getDay() !== o.day) continue;
      return d;
    }
    return d;
  }
  const routineAsk = (text) => "Plane daraus eine wiederkehrende Aufgabe, die eine KI mit Internetsuche allein erledigt und als Text liefert:\n„" + str(text).slice(0, 900) + "“\n\n" +
    'Antworte nur mit JSON: {"titel": "höchstens 5 Wörter, ohne das Wort Routine", "auftrag": "klare Anweisung für einen einzelnen Lauf: was genau gesucht oder geschrieben wird, wie lang, in welcher Form. Keine Uhrzeit, kein Rhythmus", "rhythmus": "daily|weekdays|weekly|monthly", "wochentag": 0-6 (0 = Sonntag, nur bei weekly), "uhrzeit": "HH:MM, wann das Ergebnis am nützlichsten ist"}. Titel und Auftrag in der Sprache des Nutzers.';
  /** Fertige Routine. `answer` = Antwort des Modells (darf fehlen oder kaputt sein). */
  function routineFrom(answer, text, now) {
    const o = routineRules(text); let j = null;
    try { j = JSON.parse(/\{[\s\S]*\}/.exec(str(answer))[0]); } catch (e) { /* Regeln reichen */ }
    let title = "", prompt = "";
    if (j) {
      title = typeof j.titel === "string" ? j.titel.trim() : ""; prompt = typeof j.auftrag === "string" ? j.auftrag.trim() : "";
      const h = /^(\d{1,2}):(\d{2})$/.exec(str(j.uhrzeit).trim());
      if (!o.fixedTime && h && +h[1] < 24 && +h[2] < 60) { o.hour = +h[1]; o.minute = +h[2]; }
      if (!o.fixedRhythm && /^(?:daily|weekdays|weekly|monthly)$/.test(j.rhythmus)) { o.recurrence = j.rhythmus; if (j.rhythmus === "weekly" && j.wochentag >= 0 && j.wochentag <= 6) o.day = +j.wochentag; }
    }
    if (!title) {
      title = str(text).replace(/\s+/g, " ").replace(/^.*?\broutinen?\b[\s,:]*(?:für|fürs|die|zum|zur|mit|for|that|to)?\s*/i, "").replace(REPEAT, " ").replace(/\b(?:um|at)\s+\d{1,2}(?:[:.]\d{2})?(?:\s*uhr)?/gi, " ").replace(/\b(?:bitte|mir|please|me)\b/gi, " ").replace(/\s+/g, " ").replace(/^[\s,.]+|[\s,.!]+$/g, "") || "Routine";
      title = title.charAt(0).toUpperCase() + title.slice(1);
    }
    if (title.length > 60) title = title.slice(0, 60).replace(/\s+\S*$/, "") + " …";
    return { title, prompt: (prompt.length > 10 ? prompt : str(text).trim()).slice(0, 2000), recurrence: o.recurrence, at: routineNext(o, now).toISOString() };
  }
  /** „jeden Montag um 8:00 Uhr“ */
  function routineWhen(r, en) {
    const d = new Date(r.at || r.schedule_at), h = d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"), day = d.getDay(), De = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"][day], En = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day];
    if (en) return ({ daily: "every day", weekdays: "Monday to Friday", weekly: "every " + En, monthly: "on day " + d.getDate() + " of every month" }[r.recurrence] || "on " + d.toLocaleDateString("en-GB")) + " at " + h;
    return ({ daily: "jeden Tag", weekdays: "Montag bis Freitag", weekly: "jeden " + De, monthly: "am " + d.getDate() + ". jedes Monats" }[r.recurrence] || "am " + d.toLocaleDateString("de-DE")) + " um " + h + " Uhr";
  }
  const routineSaid = (r, en) => en
    ? "Your routine **" + r.title + "** is set: " + routineWhen(r, true) + ". Each result arrives as a new chat, you don't have to keep anything open."
    : "Deine Routine **" + r.title + "** steht: " + routineWhen(r) + ". Das Ergebnis liegt jedes Mal als neuer Chat bereit, du musst dafür nichts offen lassen.";
  const ROUTINE_HELP = "Sag mir einfach, was ich regelmäßig für dich erledigen soll, zum Beispiel:\n- „Schick mir jeden Morgen um 7 die wichtigsten Nachrichten“\n- „Mach eine Routine für neue Minecraft-Plugins, immer freitags“\n- „Fass mir jeden Sonntag die Bundesliga zusammen“\n\nFehlt die Uhrzeit, suche ich eine passende aus.";

  // ---------- Eigener Computer: Mythos benutzt ihn selbst, wenn eine Aufgabe ihn braucht ----------
  const PC_TOOL = "computer";
  const PC_FIT = rx(L + "(?:berechn|ausrechn|rechne|simulier|auswert|analysier|konvertier|umwandl|sortier|zähl|zaehl|recherchier|python|skript|script|csv|datensatz|daten|statistik|primzahl|wahrscheinlich|calculat|simulat|analy[sz]|convert|research|count|dataset)\\p{L}*");
  /** Ausdrücklich gewünscht: „Mach das an deinem Computer: …“, /cloudpc … */
  function pcWish(text) {
    const t = str(text).trim(), cmd = /^\/(?:cloudpc|cloud-pc|computer)(?![\p{L}\d])\s*([\s\S]*)$/iu.exec(t);
    if (cmd) return { task: cmd[1].trim() };
    if (!t || t.length > 3000 || t.startsWith("/")) return null;
    return rx(L + "(?:cloud[- ]?pc|(?:auf|an|mit|on|with|use|nutz\\p{L}*|benutz\\p{L}*|nimm)\\s+(?:deine[mnrs]?|your)(?:\\s+eigene[nmrs]?|\\s+own)?\\s+(?:computer|rechner|pc|terminal))" + R).test(t) && !/\?\s*$/.test(t) ? { task: t } : null;
  }
  const pcPrompt = (text) => PC_FIT.test(str(text)) ? "- " + PC_TOOL + ': dein eigener Computer mit Python, JavaScript, Dateien und Internetsuche. Parameter: {"aufgabe": "was dort erledigt werden soll, mit allen nötigen Angaben"}. Nutze ihn von selbst, wenn etwas wirklich ausgerechnet, ausgewertet, getestet oder gründlich recherchiert werden muss. Nicht für Fragen, die du sicher weißt.' : "";

  /** Der Jahresrückblick steht nur in seiner Zeit im Menü: 6. Dezember bis 5. Januar. */
  const wrappedSeason = (now) => { const d = new Date(now == null ? Date.now() : now), m = d.getMonth(), t = d.getDate(); return (m === 11 && t >= 6) || (m === 0 && t < 6); };

  /** Öffentliche Nummer (Client ID) der GitHub-App von Mythos für die Anmeldung per Kurz-Code. Kein Geheimnis. Leer = Anmeldung über Git oder Token. */
  const GITHUB_APP = "";

  W.MythosKit = { voicePause, GITHUB_APP, takeToken, TEST_DIR, TEST_SYSTEM, testAsk, ruleParts, recountAsk, recountRead, recount, proofCalls, testPlan, contest, caseScore, openStream, lightNote, oneShot, langNote, askedLang, ownWords, PASTE_MARK, auditWish, auditNeeded, AUDIT_SYSTEM, auditAsk, auditRead, auditTask, modelAnswer, guardLoops, gamePics, fillPics, fillArgs, modelWish, musicWish, musicSaid, MUSIC_HELP, modelNames, playNote, logicWish, VERSIONS, VOICE_RULES, voiceRules, voiceLang, VOICE_CLIPS, voiceClip, voiceFiller, voiceQuick, voiceDate, voiceAsk, voiceStatus, voiceHeard, voiceClipPath, voiceLocale, stretch, voiceTask, voiceSplit, voiceDone, noEmoji, cutOff, closeTool, runaway, joinCut, CONTINUE, LOGOS, modelLogo, findCall, cleanReply, hideOpenCall, IMG_URL, imageWish, imagePromptAsk, imagePromptFrom, imageRequest, imageResult, imageError, imageSite, createImage,
    routineWish, routineRules, routineNext, routineAsk, routineFrom, routineWhen, routineSaid, ROUTINE_HELP, PC_TOOL, pcWish, pcPrompt, wrappedSeason,
    IMAGE_TOOL, SKILL_TOOL, toolsPrompt, goalPrompt, goalCheck, goalStep, goalNext, connectorCommands, connectorTask, slug,
    parseSkill, skillFile, githubRef, skillPaths, githubSkills, matchOwn, skillHints, skillCommand, SKILL_MAX,
    SHOW_TOOL, NO_ANSWER_TEXT, noAnswer, noAnswerNext, dropBroken, buildWish, ideaWish, promised, errorTalk, buildStatus, fixStatus, fenceFix, bigWish, likeKnown, projectTalk, bankWish, adoptFile, params, sideRules, sideWish, sideSplit, sideNote, brief, leanTurn, pickTools, showTools, slimHistory, proseCut, smallTalk, GAME_FILE, sportPlan, gameWish, gamePrompt, usesGame, FILM_FILE, filmWish, filmPrompt, usesFilm, SITE_FILE, siteWish, sitePrompt, usesSite, siteServices, siteSql, enginePrompt, gameKind, gameTurn, lastTurn, langOf, chatLang, langNote, GAME_KINDS, VISTA_KINDS, GAME_3D_RE, inlineGame, PAGE_TEST, gameFix,
    parseEdits, editStarts, applyEdit, latestFiles, editNote, applyAnswer, editProse, editFix, rewriteOf, rewriteFix, editFilm, EDIT_LOOKS, editBackup,
    /** Geht es nur um eine Änderung an einer Datei aus dem Chat? */
    editing: (messages) => !!editNote(messages) };
})();
