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

/** „SaaS-Animation“, „Hero-Animation für meine Landingpage“, „animiertes Produkt-Intro für meine App“ … */
export function isAnimationRequest(text: string): boolean {
  const t = String(text || "");
  if (/\b(minecraft|skin|bbmodel|blockbench|lauf-?animation|winken)\b/i.test(t)) return false;
  return /\b(saas|landing\s?-?page|hero|produkt|product|startup|dashboard|app|web-?app|website|webseite|ui|ux|feature|onboarding|pricing|launch|promo|marketing)[- ]?(animation|intro|teaser|showcase|demo-?video|motion)\b/i.test(t)
    || /\b(animation|motion\s?design|animiert\w*\s+(?:intro|demo|showcase|video|teaser))\b[\s\S]{0,40}\b(saas|landing\s?-?page|startup|dashboard|produkt|product|app|website|webseite|tool|plattform|platform)\b/i.test(t)
    || /\b(stripe|linear|vercel|framer|apple)[- ]?(style|stil|artig\w*|mäßig\w*|like)\b[\s\S]{0,40}\banimation/i.test(t);
}

/** Auftrag für eine SaaS-Animation (eine selbstständige HTML-Datei, die im Chat direkt abspielt). */
export function animationPrompt(request: string): string {
  return `Erstelle eine hochwertige SaaS-Produkt-Animation als EINE vollständige HTML-Datei (\`\`\`html … \`\`\`), die im Chat direkt abspielt.

Wunsch des Nutzers: ${request}

Pflicht:
- Bühne 16:9 (1280×720), skaliert sich per CSS (aspect-ratio, transform: scale) auf jede Breite, auch Handy hochkant. Dunkles Hintergrund-Thema mit feinem Verlauf und weichem Glow, außer der Nutzer will hell.
- Nur HTML/CSS/Vanilla-JS, keine externen Dateien, Bibliotheken oder Bilder. Schriften: system-ui / -apple-system / Inter-Fallback. Icons als Inline-SVG.
- Eine echte Geschichte in 4–6 Szenen (insgesamt 10–16 s, danach nahtlos in Schleife): z. B. Logo/Claim → Problem → Produkt-UI erscheint → Kernfunktion in Aktion → Ergebnis/Kennzahlen → Call-to-Action.
- Produkt-UI als echte Mockups aus HTML/CSS: App-Fenster mit Fensterpunkten, Sidebar, Karten, Tabellen, Diagramm (SVG-Linie, die sich per stroke-dashoffset zeichnet), Zahlen, die hochzählen, Toggles, Toast-Benachrichtigungen, ein animierter Mauszeiger, der klickt (mit Klick-Welle).
- Bewegung wie Stripe/Linear/Vercel: weiche Easing-Kurven (cubic-bezier(.2,.8,.2,1)), gestaffeltes Einblenden (stagger 60–90 ms), leichte Tiefe (translateZ/scale 0.96→1, blur 8px→0), Parallax, Glas-Karten (backdrop-filter), Lichtkanten, keine ruckeligen linearen Bewegungen. Nur transform/opacity/filter animieren (60 fps).
- Steuerung: Ablauf mit einer Timeline in JS (requestAnimationFrame oder Web Animations API mit Promises); unten dezente Fortschrittsleiste, Knöpfe „Pause/Weiter“ und „Neu starten“. prefers-reduced-motion respektieren (dann ruhige Überblendungen).
- Texte kurz, konkret und zum Produkt passend (Deutsch, außer der Nutzer schreibt anders). Erfinde einen passenden Produktnamen, wenn keiner genannt ist.
- Vollständig und lauffähig liefern, ohne Platzhalter oder „…“. Vor dem Codeblock höchstens ein kurzer Satz, danach ein Satz, wie man Farben/Texte anpasst.`;
}
