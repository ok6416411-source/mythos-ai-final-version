// Befehle ohne „/“ auf der Website: eindeutige Formulierungen werden zum passenden Befehl.
// Was der Server selbst erkennt (Recherche, Zusammenfassen, Übersetzen, SaaS-Animation), bleibt hier außen vor.

const LEAD = String.raw`^\s*(?:(?:hey|hi|hallo|ok|okay)\s+mythos[,!.]?\s*)?(?:(?:kannst|könntest|koenntest)\s+du\s+(?:mir\s+|uns\s+)?(?:bitte\s+)?|bitte\s+|jetzt\s+)?`;
const re = (body: string) => new RegExp(LEAD + body, "i");
const clean = (s: string) => s.trim().replace(/[?!.]+$/, "").trim();

/** Natürliche Formulierung → „/befehl …“, sonst null. */
export function detectClientCommand(text: string): string | null {
  const t = String(text || "").trim();
  if (!t || t.startsWith("/") || t.length > 1200) return null;
  let m: RegExpMatchArray | null;

  // Pixelbild (PNG/P6): „Erstelle mir ein Pixelbild/HD-Bild/4K-Bild von …“
  m = t.match(re(String.raw`(?:erstell\w*|generier\w*|mach\w*|mal\w*|zeichne\w*)\s+(?:mir\s+)?(?:ein\s+|ein\s+echtes\s+)?(pixelbild|png(?:-bild)?|p6(?:-bild)?|hd-?bild|4k-?bild|bild\s+in\s+(?:hd|4k))\s+(?:von|mit|über|ueber|:)?\s*([\s\S]{3,})$`));
  if (m) return `/pixelbild ${/4k/i.test(m[1]) ? "4k " : /hd/i.test(m[1]) ? "hd " : ""}${clean(m[2])}`;

  // Ziel: „Arbeite selbstständig, bis …“, „Setz dir das Ziel: …“
  m = t.match(re(String.raw`(?:setz\w*\s+(?:dir\s+)?(?:das\s+|als\s+)?ziel|arbeite\s+(?:selbstständig|selbststaendig|eigenständig|autonom)\s+(?:daran\s+)?(?:bis|an|weiter\s+bis))\s*[:,]?\s*([\s\S]{5,})$`));
  if (m) return `/goal ${clean(m[1])}`;

  // Koppeln mit Mythos Code am PC
  if (re(String.raw`(?:koppel\w*\s+(?:dich\s+)?(?:mit\s+)?(?:meinem\s+|dem\s+)?pc|(?:verbind\w*|koppel\w*)\s+(?:dich\s+)?mit\s+(?:meinem\s+|dem\s+)?(?:pc|computer|rechner|mythos\s+code))\s*[?.!]?$`).test(t)) return "/koppeln";

  // Downloads
  if (re(String.raw`(?:wo\s+kann\s+ich\s+|ich\s+will\s+|lade\s+|download\w*\s+)?(?:mythos\s+code|die\s+code-?app|die\s+windows-?app|das\s+code-?programm)\s+(?:herunter-?laden|runterladen|downloaden|installieren|haben)\s*[?.!]?$`).test(t)) return "/codeprogramm";
  if (re(String.raw`(?:wo\s+kann\s+ich\s+|ich\s+will\s+)?(?:die\s+)?(?:iphone|handy|ios)-?app\s+(?:herunter-?laden|runterladen|downloaden|installieren|haben)\s*[?.!]?$`).test(t)) return "/handyapp";

  // Video, Musik
  m = t.match(re(String.raw`(?:erstell\w*|generier\w*|mach\w*|produzier\w*)\s+(?:mir\s+)?(?:ein\s+)?(?:kurzes\s+)?(?:ki-?)?video\s+(?:von|über|ueber|mit|zu|:)\s*([\s\S]{3,})$`));
  if (m) return `/video ${clean(m[1])}`;
  m = t.match(re(String.raw`(?:erstell\w*|generier\w*|mach\w*|komponier\w*|produzier\w*|schreib\w*\s+und\s+sing\w*)\s+(?:mir\s+)?(?:einen\s+|ein\s+)?(?:song|lied|track|beat|musikstück)\s+(?:über|ueber|zu|im\s+stil\s+(?:von)?|mit|für|fuer|:)\s*([\s\S]{3,})$`));
  if (m) return `/music ${clean(m[1])}`;

  // Jahresrückblick: „Zeig mir meinen Jahresrückblick“, „Mein Mythos Wrapped“
  if (re(String.raw`(?:zeig\w*\s+(?:mir\s+)?|öffne\w*\s+|oeffne\w*\s+)?(?:meinen\s+|mein\s+|den\s+)?(?:mythos[-\s]+)?(?:jahresr(?:ü|ue)ckblick|r(?:ü|ue)ckblick\s+(?:auf\s+)?(?:mein|das)\s+jahr|wrapped)\s*(?:20\d\d)?\s*[?.!]?$`).test(t)) return "/rückblick";

  // Cloud-PC und Browser
  m = t.match(re(String.raw`(?:nutz\w*|benutz\w*|start\w*)\s+(?:den\s+|deinen\s+)?cloud-?pc\b\s*(?:und\s+|um\s+|für\s+|:)?\s*([\s\S]*)$`));
  if (m) return `/cloudpc ${clean(m[1])}`.trim();
  m = t.match(re(String.raw`(?:steuer\w*|übernimm|uebernimm|bedien\w*)\s+(?:mal\s+)?meinen\s+browser\b\s*(?:und\s+|:)?\s*([\s\S]*)$`));
  if (m) return `/browser ${clean(m[1])}`.trim();
  return null;
}
