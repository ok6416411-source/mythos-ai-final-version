// Befehle ohne „/“: Schreibt jemand „Recherchiere gründlich zu …“, „Fass unseren Chat zusammen“,
// „Übersetze das ins Englische“ oder „Mach mir eine SaaS-Animation für …“, wird daraus derselbe Befehl,
// als hätte er ihn getippt. Nur eindeutige Formulierungen am Satzanfang, damit normale Fragen normal bleiben.

const LEAD = String.raw`^\s*(?:(?:hey|hi|hallo|ok|okay)\s+mythos[,!.]?\s*)?(?:(?:kannst|könntest|koenntest)\s+du\s+(?:mir\s+)?(?:bitte\s+)?|bitte\s+|jetzt\s+)?`;

const LANGS: Record<string, string> = {
  englisch: "Englisch", englische: "Englisch", english: "Englisch", deutsch: "Deutsch", deutsche: "Deutsch",
  französisch: "Französisch", franzoesisch: "Französisch", französische: "Französisch", spanisch: "Spanisch",
  spanische: "Spanisch", italienisch: "Italienisch", italienische: "Italienisch", türkisch: "Türkisch",
  tuerkisch: "Türkisch", türkische: "Türkisch", russisch: "Russisch", russische: "Russisch", polnisch: "Polnisch",
  polnische: "Polnisch", arabisch: "Arabisch", arabische: "Arabisch", japanisch: "Japanisch", japanische: "Japanisch",
  chinesisch: "Chinesisch", chinesische: "Chinesisch", koreanisch: "Koreanisch", koreanische: "Koreanisch",
  portugiesisch: "Portugiesisch", portugiesische: "Portugiesisch", niederländisch: "Niederländisch",
  niederländische: "Niederländisch", ukrainisch: "Ukrainisch", ukrainische: "Ukrainisch", griechisch: "Griechisch",
  griechische: "Griechisch", schwedisch: "Schwedisch", schwedische: "Schwedisch", latein: "Latein",
};

/** Natürliche Formulierung → „/befehl …“ (oder null, wenn es keine eindeutige Befehls-Anfrage ist). */
export function detectCommand(text: string): string | null {
  const t = String(text || "").trim();
  if (!t || t.startsWith("/") || t.length > 1500) return null;

  // Recherche: „Recherchiere (gründlich) zu …“, „Mach eine Deep Research über …“
  let m = t.match(new RegExp(LEAD + String.raw`(?:recherchier(?:e|en)?|mach(?:e)?\s+(?:mir\s+)?(?:eine\s+)?(?:deep\s+research|tiefe\s+recherche|gründliche\s+recherche|ausführliche\s+recherche))[\s,:]+(?:mir\s+)?(?:bitte\s+)?(?:gründlich|ausführlich|ausfuehrlich|genau|tief|detailliert|im\s+internet|im\s+web)?\s*(?:zu|über|ueber|nach|zum\s+thema|:)?\s*([\s\S]{3,})$`, "i"));
  if (m) return `/research ${m[1].trim().replace(/[?.!]+$/, "")}`;
  m = t.match(/^\s*deep\s+research\s*[:\-–]?\s*([\s\S]{3,})$/i);
  if (m) return `/research ${m[1].trim()}`;

  // Zusammenfassen: nur den Chat selbst – „Fass (unseren/diesen) Chat zusammen“
  if (new RegExp(LEAD + String.raw`(?:fass(?:e)?|fasst)\s+(?:mir\s+)?(?:bitte\s+)?(?:den|diesen|unseren|das|dieses|unser)\s+(?:bisherigen?\s+)?(?:chat|gespräch|gespraech|unterhaltung|konversation|verlauf)\s+(?:bitte\s+)?zusammen\b`, "i").test(t)
    || /^\s*(?:zusammenfassung|tl;?dr)\s+(?:des|von\s+(?:diesem|unserem))\s+(?:chats?|gesprächs?|verlaufs?)\s*[?.!]?\s*$/i.test(t)) {
    return "/summarize";
  }

  // Übersetzen: „Übersetze das/deine Antwort ins Englische“, „Übersetz ins Spanische: …“, „Übersetze „Hallo“ ins Türkische“
  const asLang = (raw: string) => { const w = raw.toLowerCase(); return LANGS[w] ?? LANGS[w.replace(/e[nr]?$/, "")] ?? LANGS[w.replace(/e[nr]?$/, "") + "e"]; };
  m = t.match(new RegExp(LEAD + String.raw`übersetz(?:e|en)?\s+(?:mir\s+)?(?:bitte\s+)?(?:(?:das|dies|es|deine\s+(?:letzte\s+)?antwort|die\s+(?:letzte\s+)?antwort|den\s+text)\s+)?(?:bitte\s+)?(?:ins|in|auf)\s+([a-zäöü]+)\s*(?:[:\-–]\s*([\s\S]+)|[?.!])?$`, "i"));
  if (m && asLang(m[1])) return `/translate ${asLang(m[1])}${m[2]?.trim() ? " " + m[2].trim() : ""}`;
  m = t.match(new RegExp(LEAD + String.raw`übersetz(?:e|en)?\s+(?:mir\s+)?(?:bitte\s+)?[„"']([\s\S]+?)[“"']\s+(?:ins|in|auf)\s+([a-zäöü]+)\s*[?.!]?$`, "i"));
  if (m && asLang(m[2])) return `/translate ${asLang(m[2])} ${m[1].trim()}`;

  // SaaS-/Produkt-Animationen
  if (isAnimationRequest(t)) return `/animation ${t}`;
  return null;
}

/** „SaaS-Animation“, „Hero-Animation für meine Landingpage“, „Werbevideo für meine App“, „Animation wie auf TikTok“ … */
export function isAnimationRequest(text: string): boolean {
  const t = String(text || "");
  if (/\b(skin|bbmodel|blockbench|lauf-?animation|winken)\b/i.test(t)) return false;
  // „Mach mir ein Video über …“ → Animation, die als MP4 (mit Mythos-Stimme) gespeichert werden kann.
  // Nicht bei Fragen zu vorhandenen Videos (YouTube, Anhang, Zusammenfassen, Schneiden).
  if (/\b(erstell|mach|generier|produzier|render|bau|dreh)\w*\s+(?:mir\s+|uns\s+)?(?:bitte\s+)?(?:ein(?:en)?\s+)?(?:\w+\s+){0,2}(video|clip|reel|tiktok|short|erklärvideo|intro|outro)s?\b/i.test(t)
    && !/\b(youtube|youtu\.be|analysier|zusammenfass|fass\w*\s+zusammen|transkri|schneid|untertitel|dieses\s+video|das\s+video|im\s+video|vom\s+video|aus\s+dem\s+video|thumbnail|skript\s+für|premiere|capcut|davinci|after\s+effects|imovie|final\s+cut|obs)\b/i.test(t)
    && !/^\s*(wie|wo|womit|welche[rs]?|how)\b/i.test(t)) return true;
  return /\b(saas|landing\s?-?page|hero|produkt|product|startup|dashboard|app|web-?app|website|webseite|ui|ux|feature|onboarding|pricing|launch|promo|marketing|logo|marken|brand)[- ]?(animation|intro|teaser|showcase|demo-?video|motion|reveal|video|clip|spot)\b/i.test(t)
    || /\b(animation|motion\s?design|animiert\w*\s+(?:intro|demo|showcase|video|teaser|werbung|clip))\b[\s\S]{0,40}\b(saas|landing\s?-?page|startup|dashboard|produkt|product|app|website|webseite|tool|plattform|platform|marke|firma|kanal)\b/i.test(t)
    || /\b(stripe|linear|vercel|framer|apple)[- ]?(style|stil|artig\w*|mäßig\w*|like)\b[\s\S]{0,40}\banimation/i.test(t)
    || /\b(werbe-?(?:video|clip|spot|animation)|promo-?(?:video|clip)|erklär-?(?:video|animation)|kinetic[- ]?typo\w*|text-?animation|motion[- ]?(?:video|graphic\w*)|tiktok-?(?:animation|video|style|stil)|reel-?animation)\b/i.test(t)
    || /\banimation\w*\b[\s\S]{0,30}\b(wie\s+(?:auf|bei|in)\s+(?:tiktok|instagram|reels?|youtube)|im\s+(?:tiktok|reel)-?(?:stil|style))\b/i.test(t);
}

/** Auftrag für eine Animation (eine selbstständige HTML-Datei, die im Chat direkt abspielt). */
export function animationPrompt(request: string): string {
  const vertical = /tiktok|reel|story|stories|shorts|hochkant|hochformat|9\s*:\s*16|vertikal/i.test(request);
  const stage = vertical ? "9:16 (720×1280, Hochformat für TikTok/Reels)" : "16:9 (1280×720)";
  return `Erstelle eine hochwertige Animation als EINE vollständige HTML-Datei (\`\`\`html … \`\`\`), die im Chat direkt abspielt.

Wunsch des Nutzers: ${request}

Wähle den passenden Stil (oder mische beide):
A) Werbespot / Kinetic Typography (wie moderne TikTok-Produktvideos): jede Szene eine eigene Farbwelt (tiefer Hintergrund mit großem, weichem Radial-Glow in Violett, Blau, Rot …), RIESIGE fette Wörter mit Leuchten (mehrere text-shadow-Ebenen), die mit Wucht erscheinen (scale 1.4→1 + blur 12px→0 + leichter Shake), Untertitel Wort für Wort (jedes Wort blendet nacheinander von 30 % auf 100 % Deckkraft auf, wie gesprochen), kleine UI-Fragmente als Requisiten (Sprach-Eingabeleiste mit Mikrofon und tippendem Text, Toggle-Schalter, Chat-Bubble, Glühbirne mit Licht, Audio-Wellen), ein Maskottchen aus CSS (z. B. Bildschirm-Gesicht mit Augen, die blinzeln, schauen und lächeln), harte Schnitte zwischen den Szenen, am Ende Logo-Reveal mit Glow und Badge (z. B. „Beta offen“ mit grünem Punkt).
B) Produkt-Demo (Stripe/Linear/Vercel): echtes App-UI aus HTML/CSS (Fenster, Sidebar, Karten, Tabellen, SVG-Diagramm, das sich zeichnet, hochzählende Zahlen, Toasts, animierter Mauszeiger mit Klick-Welle).

Pflicht:
- Bühne ${stage}, skaliert per CSS (aspect-ratio + transform: scale) auf jede Breite, auch Handy. Schwarz/dunkel mit Farb-Glow, außer der Nutzer will hell.
- Nur HTML/CSS/Vanilla-JS, keine externen Dateien, Bibliotheken oder Bilder; Schriften: system-ui/-apple-system, sehr fett (800–900) für Schlagwörter; Icons als Inline-SVG.
- Eine echte Geschichte in 6–10 Szenen (15–25 s): Hook (Frage/Problem) → Pointe in großen Wörtern → Produkt/Maskottchen löst es → 1–2 Funktionen → Logo + Call-to-Action. Danach nahtlos in Schleife.
- Timing wie gesprochen: pro Szene 1,5–3 s, Schlagwörter 0,6–1 s halten, Untertitel synchron zum Sprachrhythmus (ca. 3 Wörter/s).
- Bewegung: cubic-bezier(.2,.8,.2,1) oder Federn, Stagger 60–90 ms, nur transform/opacity/filter (60 fps), Kamera-Push (scale 1→1.04) pro Szene, feines Film-Korn (SVG-Noise).
- Ton (optional, erst nach Tipp auf „▶ Mit Ton“): Sprecher IMMER über die Mythos-Stimme (Fish Audio), die die App/Website als window.mythosVoice bereitstellt – NICHT speechSynthesis direkt. Ablauf: const L=[…alle Sprechzeilen…]; beim Klick: if(window.mythosVoice) await mythosVoice.prepare(L); dann pro Szene: await (window.mythosVoice? mythosVoice.speak(L[i]) : sprichMitGeraet(L[i])) – die Timeline wartet, bis der Satz zu Ende ist (speak gibt ein Promise zurück, fällt selbst auf die Gerätestimme zurück). Nur wenn window.mythosVoice fehlt: speechSynthesis als Ersatz. Dazu kurze WebAudio-Effekte (Whoosh beim Schnitt, Pop bei Schlagwörtern). Ohne Ton läuft alles stumm im festen Takt. Nie behaupten, die Stimme sei eine Gerätestimme.
- Steuerung: Timeline in JS (async/await mit element.animate(...).finished), dezente Fortschrittsleiste, Pause/Weiter, Neu starten; prefers-reduced-motion respektieren.
- Als echtes Video (MP4): Ganz oben im Skript window.MYTHOS_VIDEO = { seconds: <Länge EINES Durchlaufs inkl. Sprecher>, format: "${vertical ? "9:16" : "16:9"}" } setzen. Ist window.MYTHOS_RENDER true (die Animation wird gerade als MP4 aufgenommen), sofort MIT Ton starten (nicht auf den Klick warten), nur EINEN Durchlauf spielen, danach window.MYTHOS_VIDEO_DONE = true setzen und Fortschrittsleiste/Steuerknöpfe/„▶ Mit Ton“ ausblenden. Mythos speichert die Animation dann als MP4 in 1080p mit Mythos-Stimme: Website = Klappen-Symbol „Als Video (MP4)“ in der Vorschau, iPhone-App = Film-Symbol im Player, Mythos Code = Werkzeug video. Erwähne das im Schluss-Satz. Sag nie, dass du keine Videos erstellen kannst.
- Texte kurz, frech und konkret zum Produkt (Deutsch, außer der Nutzer schreibt anders). Erfinde Produktname/Maskottchen, wenn keins genannt ist. Keine fremden Marken oder Logos nachbauen.
- Vollständig und lauffähig, ohne Platzhalter oder „…“. Vor dem Codeblock höchstens ein Satz, danach ein Satz, wie man Texte/Farben anpasst.`;
}
