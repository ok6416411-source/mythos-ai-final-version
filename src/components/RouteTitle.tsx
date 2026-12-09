import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const BASE = "Mythos AI";
// Tab-Titel je Bereich. Seiten mit eigenem Titel (Docs, Landing, geteilte Chats …) überschreiben ihn danach.
const TITLES: [string, string][] = [
  ["/app", "Chat"], ["/auth", "Anmelden"], ["/try", "Ausprobieren"], ["/create", "Erstellen"], ["/build", "App-Builder"],
  ["/voice", "Anrufen"], ["/dashboard", "Konto"], ["/downloads", "Downloads"], ["/docs", "API-Doku"], ["/memories", "Erinnerungen"],
  ["/personas", "Personas"], ["/agents", "Auto-Agents"], ["/browser", "Browser-Agent"], ["/raeume", "Räume"], ["/groups", "Räume"],
  ["/twin", "AI Twin"], ["/games", "Game Coder"], ["/analytics", "Analytics"], ["/entdecken", "Entdecken"], ["/arena", "Live-Arena"],
  ["/welt", "Welt-Modus"], ["/foto-app", "Foto zu App"], ["/ki-team", "KI-Team"], ["/rueckblick", "Tagesrückblick"],
  ["/marktplatz", "Marktplatz"], ["/galerie", "Galerie"], ["/cloud-pc", "Cloud-PC"], ["/filmstudio", "Filmstudio"],
  ["/mc-servers", "Minecraft-Server"], ["/redeem", "Code einlösen"], ["/impressum", "Impressum"], ["/datenschutz", "Datenschutz"],
  ["/nutzungsbedingungen", "Nutzungsbedingungen"], ["/cookie", "Cookies"], ["/ki-regeln", "KI-Regeln"], ["/onboarding", "Willkommen"],
  ["/settings", "Einstellungen"], ["/admin", "Admin"], ["/werbung", "Werbung"],
  ["/forgot-password", "Passwort vergessen"], ["/reset-password", "Neues Passwort"], ["/code", "Mythos Code"], ["/cli-auth", "CLI-Anmeldung"], ["/s", "Geteilt"],
];

// Beschreibungen für Suchmaschinen und Link-Vorschauen der öffentlichen Seiten.
const DEFAULT_DESC = "Mythos AI ist dein KI-Assistent auf Deutsch: chatten, programmieren, Apps bauen, Grafiken, Musik und Videos erstellen, live im Web suchen und das Wetter abfragen. Kostenlos starten.";
const DESCRIPTIONS: Record<string, string> = {
  "/try": "Teste Mythos AI direkt im Browser, ganz ohne Konto: Fragen stellen, Texte schreiben, Wetter abfragen.",
  "/downloads": "Mythos AI für Desktop, iPhone, Kommandozeile und Browser-Erweiterung herunterladen.",
  "/docs": "API-Dokumentation von Mythos AI: Authentifizierung, Endpunkte, Streaming und Beispiele.",
  "/galerie": "Galerie mit Grafiken, Apps und Spielen, die mit Mythos AI erstellt wurden.",
  "/auth": "Bei Mythos AI anmelden oder kostenlos registrieren.",
  "/impressum": "Impressum und Anbieterkennzeichnung von Mythos AI.",
  "/datenschutz": "Datenschutzerklärung von Mythos AI: welche Daten wir verarbeiten und welche Rechte du hast.",
  "/nutzungsbedingungen": "Nutzungsbedingungen von Mythos AI.",
  "/ki-regeln": "Regeln und Grenzen für die Nutzung der KI von Mythos AI.",
  "/cookie": "Informationen zu Cookies und lokalem Speicher bei Mythos AI.",
};

function setMeta(selector: string, attr: "name" | "property", key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.content = value;
}

export default function RouteTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const hit = TITLES.find(([p]) => pathname === p || pathname.startsWith(p + "/"));
    document.title = hit ? `${hit[1]} · ${BASE}` : `${BASE} – Deine KI für Chat, Code, Bilder und mehr`;
    const desc = DESCRIPTIONS[pathname] ?? DEFAULT_DESC;
    setMeta('meta[name="description"]', "name", "description", desc);
    setMeta('meta[property="og:description"]', "property", "og:description", desc);
    setMeta('meta[name="twitter:description"]', "name", "twitter:description", desc);
    setMeta('meta[property="og:url"]', "property", "og:url", window.location.origin + pathname);
  }, [pathname]);
  return null;
}
