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
];

export default function RouteTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const hit = TITLES.find(([p]) => pathname === p || pathname.startsWith(p + "/"));
    document.title = hit ? `${hit[1]} · ${BASE}` : `${BASE} – Deine KI für Chat, Code, Bilder und mehr`;
  }, [pathname]);
  return null;
}
