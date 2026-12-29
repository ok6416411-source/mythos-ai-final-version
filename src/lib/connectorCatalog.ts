// Kuratiertes Connector-Verzeichnis (wie bei Claude und ChatGPT): bekannte, offizielle Remote-MCP-Server.
// Alle Adressen wurden direkt bei den Anbietern geprüft (Streamable HTTP, Anmeldung per OAuth mit
// automatischer Registrierung, wo der Anbieter das erlaubt). Ändert sich eine, hilft „Eigenen Connector hinzufügen“.

export type ConnectorCategory = "Entwicklung" | "Design" | "Produktivität" | "Wissen & Suche" | "Zahlungen" | "Daten & KI";

/** oauth = ein Klick, Anmeldung per OAuth · open = ohne Konto nutzbar · token = Zugangs-Token einfügen · manual = braucht eigenen OAuth-Client (Prüfen-Dialog) · local = Programm auf dem PC, richtet Mythos Code ein (url „local:<id>“). */
export type ConnectorMode = "oauth" | "open" | "token" | "manual" | "local";

export type ConnectorIcon =
  | "github" | "figma" | "palette" | "notion" | "linear" | "stripe" | "paypal" | "sentry" | "vercel" | "supabase" | "mail" | "calendar" | "drive" | "intercom" | "airtable" | "hf"
  | "jira" | "kanban" | "check" | "board" | "box" | "cloud" | "rocket" | "db" | "chart" | "bug" | "web" | "zap" | "workflow" | "book" | "search" | "square" | "chat" | "users" | "clock" | "spider";

export type CatalogEntry = {
  id: string;
  name: string;
  desc: string;
  url: string;
  category: ConnectorCategory;
  mode: ConnectorMode;
  /** Farbverlauf der Kachel */
  from: string;
  to: string;
  icon: ConnectorIcon;
  /** token: Hinweis + Link, wo man den Token erstellt */
  tokenHint?: string;
  tokenUrl?: string;
  /** Beliebt: steht in „Alle“ oben */
  featured?: boolean;
  /** Anbieter ohne automatische Registrierung: Anmeldung über die Mythos-App (Server-Funktion connector-app),
   *  sobald ein Admin sie freigeschaltet hat. Bis dahin gilt mode. */
  app?: "google" | "slack" | "github" | "dropbox" | "asana" | "hubspot" | "box";
};

export const CONNECTOR_CATEGORIES: ConnectorCategory[] = ["Produktivität", "Entwicklung", "Design", "Wissen & Suche", "Daten & KI", "Zahlungen"];

export const CONNECTOR_CATALOG: CatalogEntry[] = [
  // Produktivität
  { id: "notion", name: "Notion", desc: "Seiten und Datenbanken durchsuchen, lesen, anlegen und bearbeiten.", url: "https://mcp.notion.com/mcp", category: "Produktivität", mode: "oauth", from: "#2b2b2b", to: "#6b6b6b", icon: "notion", featured: true },
  { id: "atlassian", name: "Jira & Confluence", desc: "Jira-Tickets und Confluence-Seiten suchen, anlegen und aktualisieren.", url: "https://mcp.atlassian.com/v1/mcp", category: "Produktivität", mode: "oauth", from: "#0052cc", to: "#2684ff", icon: "jira", featured: true },
  { id: "linear", name: "Linear", desc: "Tickets, Projekte und Zyklen ansehen, anlegen und aktualisieren.", url: "https://mcp.linear.app/mcp", category: "Produktivität", mode: "oauth", from: "#5e6ad2", to: "#8b93f0", icon: "linear" },
  { id: "monday", name: "monday.com", desc: "Boards, Elemente und Updates lesen und bearbeiten.", url: "https://mcp.monday.com/mcp", category: "Produktivität", mode: "oauth", from: "#ff3d57", to: "#ffcb00", icon: "kanban" },
  { id: "clickup", name: "ClickUp", desc: "Aufgaben, Listen und Docs verwalten und durchsuchen.", url: "https://mcp.clickup.com/mcp", category: "Produktivität", mode: "oauth", from: "#7b68ee", to: "#fd71af", icon: "check" },
  { id: "todoist", name: "Todoist", desc: "Aufgaben und Projekte ansehen, anlegen und abhaken.", url: "https://ai.todoist.net/mcp", category: "Produktivität", mode: "oauth", from: "#e44332", to: "#ff8a65", icon: "check" },
  { id: "airtable", name: "Airtable", desc: "Bases, Tabellen und Datensätze lesen und ändern.", url: "https://mcp.airtable.com/mcp", category: "Produktivität", mode: "oauth", from: "#18bfff", to: "#ffb400", icon: "airtable" },
  { id: "dropbox", name: "Dropbox", desc: "Dateien und Ordner suchen, lesen und teilen.", url: "https://mcp.dropbox.com/mcp", category: "Produktivität", mode: "oauth", app: "dropbox", from: "#0061ff", to: "#4d9bff", icon: "box" },
  { id: "calcom", name: "Cal.com", desc: "Buchungen, Termine und freie Zeiten verwalten.", url: "https://mcp.cal.com/mcp", category: "Produktivität", mode: "oauth", from: "#111827", to: "#6b7280", icon: "clock" },
  { id: "intercom", name: "Intercom", desc: "Kundenunterhaltungen, Tickets und Nutzerdaten abfragen.", url: "https://mcp.intercom.com/mcp", category: "Produktivität", mode: "oauth", from: "#1f8ded", to: "#6ec1ff", icon: "intercom" },
  { id: "zapier", name: "Zapier", desc: "Tausende Apps über deine Zapier-Aktionen steuern.", url: "https://mcp.zapier.com/api/mcp/mcp", category: "Produktivität", mode: "oauth", from: "#ff4f00", to: "#ff9a5c", icon: "zap" },
  { id: "composio", name: "Composio For You", desc: "Über 1.500 Apps mit einer Anmeldung, z. B. Gmail, Kalender, Slack und Strava.", url: "https://connect.composio.dev/mcp", category: "Produktivität", mode: "oauth", from: "#111111", to: "#6b7280", icon: "zap", featured: true },
  { id: "make", name: "Make", desc: "Szenarien starten und Automationen auslösen.", url: "https://mcp.make.com/mcp", category: "Produktivität", mode: "oauth", from: "#6d00cc", to: "#d14cff", icon: "workflow" },
  { id: "gmail", name: "Gmail", desc: "E-Mails suchen, lesen und Entwürfe anlegen.", url: "https://gmailmcp.googleapis.com/mcp/v1", category: "Produktivität", mode: "manual", app: "google", from: "#ea4335", to: "#fbbc04", icon: "mail" },
  { id: "gcal", name: "Google Kalender", desc: "Termine ansehen, anlegen und Zeiten finden.", url: "https://calendarmcp.googleapis.com/mcp/v1", category: "Produktivität", mode: "manual", app: "google", from: "#4285f4", to: "#34a853", icon: "calendar" },
  { id: "gdrive", name: "Google Drive", desc: "Dateien und Dokumente suchen und lesen.", url: "https://drivemcp.googleapis.com/mcp/v1", category: "Produktivität", mode: "manual", app: "google", from: "#0f9d58", to: "#fbbc04", icon: "drive" },
  { id: "slack", name: "Slack", desc: "Kanäle und Nachrichten durchsuchen und Nachrichten senden.", url: "https://mcp.slack.com/mcp", category: "Produktivität", mode: "manual", app: "slack", from: "#4a154b", to: "#e01e5a", icon: "chat" },
  { id: "asana", name: "Asana", desc: "Aufgaben, Projekte und Ziele verwalten.", url: "https://mcp.asana.com/v2/mcp", category: "Produktivität", mode: "manual", app: "asana", from: "#f06a6a", to: "#ffb199", icon: "check" },
  { id: "hubspot", name: "HubSpot", desc: "Kontakte, Firmen und Deals im CRM abfragen.", url: "https://mcp.hubspot.com/", category: "Produktivität", mode: "manual", app: "hubspot", from: "#ff7a59", to: "#ffbca8", icon: "users" },
  { id: "box", name: "Box", desc: "Dateien in Box suchen und Inhalte lesen.", url: "https://mcp.box.com", category: "Produktivität", mode: "manual", app: "box", from: "#0061d5", to: "#5aa0ff", icon: "box" },

  // Entwicklung
  { id: "github", name: "GitHub", desc: "Repos, Issues, Pull Requests und Code durchsuchen und verwalten.", url: "https://api.githubcopilot.com/mcp/", category: "Entwicklung", mode: "token", app: "github", from: "#24292f", to: "#57606a", icon: "github", featured: true,
    tokenHint: "Persönliches Zugangs-Token (Personal Access Token) von GitHub", tokenUrl: "https://github.com/settings/personal-access-tokens/new" },
  { id: "sentry", name: "Sentry", desc: "Fehler und Performance-Probleme finden und analysieren.", url: "https://mcp.sentry.dev/mcp", category: "Entwicklung", mode: "oauth", from: "#362d59", to: "#e1567c", icon: "sentry" },
  { id: "vercel", name: "Vercel", desc: "Projekte und Deployments verwalten, Logs und Doku durchsuchen.", url: "https://mcp.vercel.com", category: "Entwicklung", mode: "oauth", from: "#000000", to: "#52525b", icon: "vercel" },
  { id: "netlify", name: "Netlify", desc: "Seiten erstellen, deployen und Einstellungen verwalten.", url: "https://netlify-mcp.netlify.app/mcp", category: "Entwicklung", mode: "oauth", from: "#014847", to: "#32e6e2", icon: "rocket" },
  { id: "lovable", name: "Lovable", desc: "Lovable-Projekte ansehen, ändern und neue Websites bauen.", url: "https://mcp.lovable.dev", category: "Entwicklung", mode: "oauth", from: "#ff5a36", to: "#6d7cff", icon: "rocket", featured: true },
  { id: "expo", name: "Expo", desc: "Handy-Apps mit Expo bauen, prüfen und veröffentlichen.", url: "https://mcp.expo.dev/mcp", category: "Entwicklung", mode: "oauth", from: "#1c2024", to: "#6b7280", icon: "rocket" },
  { id: "cloudflare", name: "Cloudflare", desc: "Workers, KV, R2 und D1 in deinem Konto verwalten.", url: "https://bindings.mcp.cloudflare.com/mcp", category: "Entwicklung", mode: "oauth", from: "#f38020", to: "#fbad41", icon: "cloud" },
  { id: "jam", name: "Jam", desc: "Bug-Reports mit Konsole, Netzwerk und Video auswerten.", url: "https://mcp.jam.dev/mcp", category: "Entwicklung", mode: "oauth", from: "#ff5ea0", to: "#ffb0d0", icon: "bug" },

  // Design
  { id: "canva", name: "Canva", desc: "Designs erstellen, bearbeiten, durchsuchen und exportieren.", url: "https://mcp.canva.com/mcp", category: "Design", mode: "oauth", from: "#00c4cc", to: "#7d2ae8", icon: "palette", featured: true },
  { id: "miro", name: "Miro", desc: "Boards lesen, Notizen und Diagramme anlegen.", url: "https://mcp.miro.com/", category: "Design", mode: "oauth", from: "#ffd02f", to: "#ffb400", icon: "board" },
  { id: "webflow", name: "Webflow", desc: "Seiten, CMS-Sammlungen und Inhalte verwalten.", url: "https://mcp.webflow.com/mcp", category: "Design", mode: "oauth", from: "#146ef5", to: "#5b9bff", icon: "web" },
  { id: "wix", name: "Wix", desc: "Websites, Shop und Inhalte deiner Wix-Seiten verwalten.", url: "https://mcp.wix.com/mcp", category: "Design", mode: "oauth", from: "#111111", to: "#3b82f6", icon: "web" },

  // Wissen & Suche (ohne Konto)
  { id: "context7", name: "Context7", desc: "Aktuelle Doku und Code-Beispiele zu tausenden Bibliotheken.", url: "https://mcp.context7.com/mcp", category: "Wissen & Suche", mode: "open", from: "#0f766e", to: "#34d399", icon: "book", featured: true },
  { id: "deepwiki", name: "DeepWiki", desc: "Fragen zu jedem öffentlichen GitHub-Repo beantworten lassen.", url: "https://mcp.deepwiki.com/mcp", category: "Wissen & Suche", mode: "open", from: "#1e3a8a", to: "#60a5fa", icon: "book" },
  { id: "exa", name: "Exa Websuche", desc: "Schnelle Websuche und Seiten lesen für aktuelle Infos.", url: "https://mcp.exa.ai/mcp", category: "Wissen & Suche", mode: "open", from: "#1f40ed", to: "#7c8cff", icon: "search" },
  { id: "cfdocs", name: "Cloudflare Doku", desc: "Die Cloudflare-Dokumentation durchsuchen.", url: "https://docs.mcp.cloudflare.com/mcp", category: "Wissen & Suche", mode: "open", from: "#f38020", to: "#fbad41", icon: "book" },
  { id: "tavily", name: "Tavily", desc: "Websuche und Extraktion speziell für KI-Agenten.", url: "https://mcp.tavily.com/mcp", category: "Wissen & Suche", mode: "oauth", from: "#0ea5e9", to: "#7dd3fc", icon: "search" },
  { id: "apify", name: "Apify", desc: "Fertige Scraper (Actors) für Websites und Social Media starten.", url: "https://mcp.apify.com", category: "Wissen & Suche", mode: "oauth", from: "#246dff", to: "#97d700", icon: "spider" },

  // Daten & KI
  { id: "supabase", name: "Supabase", desc: "Projekte, Datenbanken und Edge Functions verwalten.", url: "https://mcp.supabase.com/mcp", category: "Daten & KI", mode: "oauth", from: "#1c8f5f", to: "#3ecf8e", icon: "supabase" },
  { id: "neon", name: "Neon", desc: "Postgres-Datenbanken anlegen, abfragen und migrieren.", url: "https://mcp.neon.tech/mcp", category: "Daten & KI", mode: "oauth", from: "#00e599", to: "#00a36c", icon: "db" },
  { id: "prisma", name: "Prisma Postgres", desc: "Datenbanken verwalten und Migrationen ausführen.", url: "https://mcp.prisma.io/mcp", category: "Daten & KI", mode: "oauth", from: "#0c344b", to: "#5a67d8", icon: "db" },
  { id: "posthog", name: "PostHog", desc: "Produkt-Analysen, Feature-Flags und Fehler abfragen.", url: "https://mcp.posthog.com/mcp", category: "Daten & KI", mode: "oauth", from: "#1d4aff", to: "#f9bd2b", icon: "chart" },
  { id: "fishaudio", name: "Fish Audio", desc: "Stimmen finden und klonen, Texte vertonen, Audio abschreiben, Bilder und Videos erzeugen.", url: "https://api.fish.audio/mcp", category: "Daten & KI", mode: "oauth", from: "#111827", to: "#6b7280", icon: "chat" },
  { id: "blender", name: "Blender", desc: "3D-Modelle, Szenen und Animationen direkt in deinem Blender bauen (BlenderMCP). Blender muss nur laufen.", url: "local:blender", category: "Design", mode: "local", from: "#e87d0d", to: "#ffb35c", icon: "box", featured: true },
  { id: "bild3d", name: "Bild zu 3D", desc: "Macht aus einem Bild ein echtes 3D-Modell, auch von hinten. Läuft kostenlos und ohne Limit auf deinem PC.", url: "local:bild3d", category: "Design", mode: "local", from: "#2f3136", to: "#8a8f98", icon: "box", featured: true },
  { id: "runway", name: "Runway", desc: "KI-Videos und Bilder in hoher Qualität erzeugen.", url: "https://mcp.runwayml.com/mcp", category: "Design", mode: "oauth", from: "#111111", to: "#6b7280", icon: "palette" },
  { id: "heygen", name: "HeyGen", desc: "Videos mit sprechenden Avataren erstellen und übersetzen.", url: "https://mcp.heygen.com/mcp", category: "Design", mode: "oauth", from: "#7559ff", to: "#00c2ff", icon: "users" },
  { id: "higgsfield", name: "Higgsfield", desc: "Bilder und Videos mit vielen KI-Modellen erzeugen und bearbeiten.", url: "https://mcp.higgsfield.ai/mcp", category: "Design", mode: "oauth", from: "#111111", to: "#c8ff00", icon: "palette" },
  { id: "replicate", name: "Replicate", desc: "Tausende KI-Modelle für Bilder, Video, Musik und Text starten.", url: "https://mcp.replicate.com/mcp", category: "Daten & KI", mode: "oauth", from: "#111111", to: "#6b7280", icon: "zap" },
  { id: "fal", name: "fal", desc: "Schnelle Bild-, Video- und Audio-Modelle nutzen.", url: "https://mcp.fal.ai/mcp", category: "Daten & KI", mode: "oauth", from: "#ec0648", to: "#ff9db8", icon: "zap" },
  { id: "huggingface", name: "Hugging Face", desc: "Modelle, Datensätze und Spaces im Hub finden.", url: "https://huggingface.co/mcp", category: "Daten & KI", mode: "oauth", from: "#ff9d00", to: "#ffd21e", icon: "hf" },

  // Zahlungen
  { id: "stripe", name: "Stripe", desc: "Zahlungen, Kunden, Abos und die Stripe-Doku abfragen.", url: "https://mcp.stripe.com", category: "Zahlungen", mode: "oauth", from: "#635bff", to: "#a29bff", icon: "stripe" },
  { id: "paypal", name: "PayPal", desc: "Transaktionen, Rechnungen und Zahlungsabläufe verwalten.", url: "https://mcp.paypal.com/mcp", category: "Zahlungen", mode: "oauth", from: "#003087", to: "#009cde", icon: "paypal" },
  { id: "square", name: "Square", desc: "Zahlungen, Bestellungen, Katalog und Kunden verwalten.", url: "https://mcp.squareup.com/mcp", category: "Zahlungen", mode: "oauth", from: "#1a1a1a", to: "#6b7280", icon: "square" },
];

/** Gleiche Adresse (ohne Slash am Ende, ohne Groß-/Kleinschreibung) = schon verbunden. */
export const sameUrl = (a: string, b: string) => a.trim().replace(/\/+$/, "").toLowerCase() === b.trim().replace(/\/+$/, "").toLowerCase();

/** Katalog-ID zu einer Server-Adresse (für das Logo schon verbundener Connectoren). */
export const catalogIdFor = (url: string) => CONNECTOR_CATALOG.find(c => sameUrl(c.url, url))?.id;
