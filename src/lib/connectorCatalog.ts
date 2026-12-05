// Kuratiertes Connector-Verzeichnis (wie bei Claude und ChatGPT): bekannte, offizielle Remote-MCP-Server.
// Die Adressen kommen von den Anbietern; ändern sie sich, hilft „Eigenen Connector hinzufügen“.

export type ConnectorCategory = "Entwicklung" | "Design" | "Produktivität" | "Zahlungen" | "Daten & KI";

/** oauth = ein Klick, Anmeldung per OAuth · token = Zugangs-Token einfügen · manual = braucht eigenen OAuth-Client (Prüfen-Dialog). */
export type ConnectorMode = "oauth" | "token" | "manual";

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
  icon: "github" | "figma" | "palette" | "notion" | "linear" | "stripe" | "paypal" | "sentry" | "vercel" | "supabase" | "mail" | "calendar" | "drive" | "intercom" | "airtable" | "hf";
  /** token: Hinweis + Link, wo man den Token erstellt */
  tokenHint?: string;
  tokenUrl?: string;
};

export const CONNECTOR_CATEGORIES: ConnectorCategory[] = ["Entwicklung", "Design", "Produktivität", "Zahlungen", "Daten & KI"];

export const CONNECTOR_CATALOG: CatalogEntry[] = [
  { id: "github", name: "GitHub", desc: "Repos, Issues, Pull Requests und Code durchsuchen und verwalten.", url: "https://api.githubcopilot.com/mcp/", category: "Entwicklung", mode: "token", from: "#24292f", to: "#57606a", icon: "github",
    tokenHint: "Persönliches Zugangs-Token (Personal Access Token) von GitHub", tokenUrl: "https://github.com/settings/personal-access-tokens/new" },
  { id: "canva", name: "Canva", desc: "Designs erstellen, bearbeiten, durchsuchen und exportieren.", url: "https://mcp.canva.com/mcp", category: "Design", mode: "oauth", from: "#00c4cc", to: "#7d2ae8", icon: "palette" },
  { id: "figma", name: "Figma", desc: "Figma-Designs lesen und als Kontext für Code und Layouts nutzen.", url: "https://mcp.figma.com/mcp", category: "Design", mode: "oauth", from: "#f24e1e", to: "#a259ff", icon: "figma" },
  { id: "notion", name: "Notion", desc: "Seiten und Datenbanken durchsuchen, lesen, anlegen und bearbeiten.", url: "https://mcp.notion.com/mcp", category: "Produktivität", mode: "oauth", from: "#2b2b2b", to: "#6b6b6b", icon: "notion" },
  { id: "linear", name: "Linear", desc: "Tickets, Projekte und Zyklen ansehen, anlegen und aktualisieren.", url: "https://mcp.linear.app/mcp", category: "Produktivität", mode: "oauth", from: "#5e6ad2", to: "#8b93f0", icon: "linear" },
  { id: "airtable", name: "Airtable", desc: "Bases, Tabellen und Datensätze lesen und ändern.", url: "https://mcp.airtable.com/mcp", category: "Produktivität", mode: "oauth", from: "#18bfff", to: "#ffb400", icon: "airtable" },
  { id: "intercom", name: "Intercom", desc: "Kundenunterhaltungen, Tickets und Nutzerdaten abfragen.", url: "https://mcp.intercom.com/mcp", category: "Produktivität", mode: "oauth", from: "#1f8ded", to: "#6ec1ff", icon: "intercom" },
  { id: "gmail", name: "Gmail", desc: "E-Mails suchen, lesen und Entwürfe anlegen.", url: "https://gmailmcp.googleapis.com/mcp/v1", category: "Produktivität", mode: "manual", from: "#ea4335", to: "#fbbc04", icon: "mail" },
  { id: "gcal", name: "Google Kalender", desc: "Termine ansehen, anlegen und Zeiten finden.", url: "https://calendarmcp.googleapis.com/mcp/v1", category: "Produktivität", mode: "manual", from: "#4285f4", to: "#34a853", icon: "calendar" },
  { id: "gdrive", name: "Google Drive", desc: "Dateien und Dokumente suchen und lesen.", url: "https://drivemcp.googleapis.com/mcp/v1", category: "Produktivität", mode: "manual", from: "#0f9d58", to: "#fbbc04", icon: "drive" },
  { id: "stripe", name: "Stripe", desc: "Zahlungen, Kunden, Abos und die Stripe-Doku abfragen.", url: "https://mcp.stripe.com", category: "Zahlungen", mode: "oauth", from: "#635bff", to: "#a29bff", icon: "stripe" },
  { id: "paypal", name: "PayPal", desc: "Transaktionen, Rechnungen und Zahlungsabläufe verwalten.", url: "https://mcp.paypal.com/mcp", category: "Zahlungen", mode: "oauth", from: "#003087", to: "#009cde", icon: "paypal" },
  { id: "sentry", name: "Sentry", desc: "Fehler und Performance-Probleme finden und analysieren.", url: "https://mcp.sentry.dev/mcp", category: "Entwicklung", mode: "oauth", from: "#362d59", to: "#e1567c", icon: "sentry" },
  { id: "vercel", name: "Vercel", desc: "Projekte und Deployments verwalten, Logs und Doku durchsuchen.", url: "https://mcp.vercel.com", category: "Entwicklung", mode: "oauth", from: "#000000", to: "#52525b", icon: "vercel" },
  { id: "supabase", name: "Supabase", desc: "Projekte, Datenbanken und Edge Functions verwalten.", url: "https://mcp.supabase.com/mcp", category: "Daten & KI", mode: "oauth", from: "#1c8f5f", to: "#3ecf8e", icon: "supabase" },
  { id: "huggingface", name: "Hugging Face", desc: "Modelle, Datensätze und Spaces im Hub finden.", url: "https://huggingface.co/mcp", category: "Daten & KI", mode: "oauth", from: "#ff9d00", to: "#ffd21e", icon: "hf" },
];

/** Gleiche Adresse (ohne Slash am Ende, ohne Groß-/Kleinschreibung) = schon verbunden. */
export const sameUrl = (a: string, b: string) => a.trim().replace(/\/+$/, "").toLowerCase() === b.trim().replace(/\/+$/, "").toLowerCase();
