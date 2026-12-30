// Regeln für die Firebase-Anmeldung, ohne Deno-Abhängigkeit, damit testbar.
export type FirebaseConfig = { apiKey: string; authDomain: string; projectId: string; appId?: string; iosClientId?: string; googleAgentClientId?: string; githubClientId?: string };

/** Öffentliche Web-Einstellungen eines Firebase-Projekts prüfen; unbrauchbar = null. */
export function readConfig(raw: unknown): FirebaseConfig | null {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return null; } }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, s = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim() : "");
  const projectId = s("projectId"), apiKey = s("apiKey"), authDomain = s("authDomain") || `${projectId}.firebaseapp.com`;
  if (!/^[a-z][a-z0-9-]{4,40}$/.test(projectId) || !/^AIza[\w-]{30,50}$/.test(apiKey) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(authDomain)) return null;
  // Kennung der iPhone-App bei Google (öffentlich): damit öffnet die App Google direkt, ohne Umweg über die Website.
  const GOOGLE_ID = /^\d{6,20}-[a-z0-9]{10,60}\.apps\.googleusercontent\.com$/;
  const ios = s("iosClientId"), iosOk = GOOGLE_ID.test(ios);
  // Eigene öffentliche Kennung für Gmail, Kalender und Drive: Google verlangt dort die Markierung „KI-Agent“.
  const agent = s("googleAgentClientId");
  return { apiKey, authDomain, projectId, ...(s("appId") ? { appId: s("appId") } : {}), ...(iosOk ? { iosClientId: ios } : {}), ...(GOOGLE_ID.test(agent) ? { googleAgentClientId: agent } : {}), ...(/^(?:Ov|Iv)[\w.]{10,40}$/.test(s("githubClientId")) ? { githubClientId: s("githubClientId") } : {}) };
}

export type Person = { uid: string; email: string; name: string };
/** Aus dem geprüften Firebase-Nachweis wird eine Person – nur mit bestätigter E-Mail. */
export function personOf(claims: Record<string, unknown>): Person | "unverified" | null {
  const uid = typeof claims.sub === "string" ? claims.sub : "", email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  if (!uid || uid.length > 128 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (claims.email_verified !== true) return "unverified";
  const name = typeof claims.name === "string" ? claims.name.trim().slice(0, 60) : "";
  return { uid, email, name: name || email.split("@")[0] };
}

/** Was mit einem schon vorhandenen Konto derselben Adresse geschieht. Nie bestätigte Konten könnten von Fremden stammen: neu anlegen. */
export function accountStep(found: { confirmed: boolean } | null): "create" | "link" | "replace" {
  return !found ? "create" : found.confirmed ? "link" : "replace";
}
