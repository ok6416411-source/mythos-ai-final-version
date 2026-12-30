// Anmeldung über Firebase (Google oder E-Mail). Firebase prüft nur, wer du bist; danach öffnet der Mythos-Server
// (Funktion „firebase-login“) das Mythos-Konto. Die Einstellungen kommen vom Server, solange dort keine stehen, gilt die alte Anmeldung.
import { supabase } from "@/integrations/supabase/client";
import type { Auth, User } from "firebase/auth";

const URL_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/firebase-login`;
const HEAD = { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, "Content-Type": "application/json" };

type Kit = { auth: Auth; fb: typeof import("firebase/auth") };
let kit: Promise<Kit | null> | null = null;

/** Firebase laden; null = auf dem Server nicht eingerichtet. Fehler (z. B. offline) werden beim nächsten Mal neu versucht. */
export function firebaseKit(): Promise<Kit | null> {
  kit ??= (async () => {
    const r = await fetch(URL_FN, { headers: HEAD, signal: AbortSignal.timeout(12_000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("network");
    const cfg = (await r.json()).firebase;
    if (!cfg) return null;
    const [{ initializeApp }, fb] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
    // Nur im Arbeitsspeicher: die dauerhafte Sitzung ist die des Mythos-Kontos.
    const auth = fb.initializeAuth(initializeApp(cfg), { persistence: fb.inMemoryPersistence, popupRedirectResolver: fb.browserPopupRedirectResolver });
    auth.languageCode = navigator.language.split("-")[0] || "de";
    return { auth, fb };
  })();
  kit.catch(() => { kit = null; });
  return kit;
}

/** Firebase-Nachweis gegen einen Einmal-Schlüssel tauschen und damit hier oder in der iPhone-App anmelden. */
async function enter(user: User, app: AppReturn | null): Promise<"here" | "app"> {
  const idToken = await user.getIdToken(true);
  const r = await fetch(URL_FN, { method: "POST", headers: HEAD, body: JSON.stringify({ idToken }), signal: AbortSignal.timeout(25_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.token_hash) throw new Error(j.error || "Die Anmeldung klappt gerade nicht. Bitte versuch es gleich noch einmal.");
  if (app) { window.location.href = appLink(j.token_hash, app); return "app"; }
  const { error } = await supabase.auth.verifyOtp({ token_hash: j.token_hash, type: "magiclink" });
  if (error) throw error;
  return "here";
}

export type AppReturn = { state: string };
/** Kam die Seite aus der iPhone-App? Nur mit deren Zufallswert, den sie beim Rückweg wieder prüft. */
export function appReturn(params: URLSearchParams): AppReturn | null {
  const state = params.get("state") || "";
  return params.get("app") === "ios" && /^[\w-]{16,80}$/.test(state) ? { state } : null;
}
export const appLink = (hash: string, app: AppReturn) => `mythosai://login?token_hash=${encodeURIComponent(hash)}&state=${encodeURIComponent(app.state)}`;

const done = ({ auth, fb }: Kit) => fb.signOut(auth).catch(() => {});

export async function googleLogin(k: Kit, app: AppReturn | null) {
  const provider = new k.fb.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const { user } = await k.fb.signInWithPopup(k.auth, provider);
  try { return await enter(user, app); } finally { await done(k); }
}

export async function mailLogin(k: Kit, email: string, password: string, app: AppReturn | null) {
  const { user } = await k.fb.signInWithEmailAndPassword(k.auth, email.trim(), password);
  try {
    if (!user.emailVerified) { await sendCheck(k, user); throw new Error("Bitte bestätige zuerst deine E-Mail-Adresse. Wir haben dir den Link gerade noch einmal geschickt."); }
    return await enter(user, app);
  } finally { await done(k); }
}

/** Konto anlegen; angemeldet wird erst nach dem Klick auf den Link in der E-Mail. */
export async function mailSignup(k: Kit, email: string, password: string, name: string) {
  const { user } = await k.fb.createUserWithEmailAndPassword(k.auth, email.trim(), password);
  try { if (name.trim()) await k.fb.updateProfile(user, { displayName: name.trim().slice(0, 60) }); await sendCheck(k, user, true); } finally { await done(k); }
}

async function sendCheck(k: Kit, user: User, must = false) {
  try { await k.fb.sendEmailVerification(user, { url: window.location.origin + "/auth" }); } catch (e) { if (must) throw e; }
}

export const mailReset = (k: Kit, email: string) => k.fb.sendPasswordResetEmail(k.auth, email.trim(), { url: window.location.origin + "/auth" });

/** Firebase-Fehler in einfachen Worten; leer = kein Fehler (Fenster selbst geschlossen). */
export function loginError(e: unknown): string {
  const code = String((e as { code?: string })?.code || ""), msg = e instanceof Error ? e.message : String(e);
  if (/popup-closed|cancelled-popup/.test(code)) return "";
  if (/popup-blocked/.test(code)) return "Dein Browser hat das Google-Fenster blockiert. Erlaube Pop-ups für diese Seite und tippe noch einmal.";
  if (/unauthorized-domain/.test(code)) return "Diese Adresse ist in Firebase noch nicht freigegeben (Authentication → Einstellungen → Autorisierte Domains).";
  if (/operation-not-allowed/.test(code)) return "Diese Art der Anmeldung ist in Firebase noch nicht eingeschaltet.";
  if (/invalid-credential|wrong-password|user-not-found/.test(code)) return "E-Mail oder Passwort stimmt nicht.";
  if (/email-already-in-use/.test(code)) return "Für diese E-Mail gibt es schon ein Konto. Melde dich einfach an.";
  if (/weak-password|password-does-not-meet/.test(code)) return "Das Passwort ist zu schwach. Nimm mindestens 6 Zeichen, besser mehr.";
  if (/invalid-email/.test(code)) return "Diese E-Mail-Adresse sieht nicht gültig aus.";
  if (/too-many-requests/.test(code)) return "Zu viele Versuche. Bitte warte kurz und probier es dann nochmal.";
  if (/user-disabled/.test(code)) return "Dieses Konto ist gesperrt.";
  if (/network-request-failed/.test(code) || /network|fetch|timed out|aborted/i.test(msg)) return "Keine Verbindung. Prüfe dein Internet und versuch es nochmal.";
  return code ? `Die Anmeldung hat nicht geklappt (${code.replace("auth/", "")}).` : msg;
}
