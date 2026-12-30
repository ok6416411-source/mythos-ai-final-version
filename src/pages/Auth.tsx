import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogoMark } from "@/components/Logo";
import { useAuth } from "@/hooks/useAuth";
import { appReturn, firebaseKit, googleLogin, loginError, mailLogin, mailSignup } from "@/lib/firebaseLogin";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";

/** Passwortstärke: Länge plus Mischung aus Groß-/Kleinbuchstaben, Ziffern und Sonderzeichen. */
const getPasswordStrength = (pwd: string) => {
  if (!pwd) return { label: "", color: "", score: 0 };
  const mix = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(pwd)).length;
  const score = (pwd.length >= 8 ? 1 : 0) + (pwd.length >= 12 ? 1 : 0) + (mix >= 3 ? 1 : 0) + (mix === 4 && pwd.length >= 10 ? 1 : 0);
  if (score >= 3) return { label: "Stark", color: "text-primary", score: 4 };
  if (score >= 2) return { label: "Mittel", color: "text-yellow-500", score: 3 };
  if (pwd.length >= 6) return { label: "Schwach", color: "text-orange-500", score: 2 };
  return { label: "Zu kurz (mind. 6 Zeichen)", color: "text-destructive", score: 1 };
};

/** Supabase-Fehler auf Deutsch. */
const authError = (msg: string) => {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-Mail oder Passwort stimmt nicht.";
  if (m.includes("email not confirmed")) return "Bitte bestätige zuerst deine E-Mail-Adresse (Link im Postfach).";
  if (m.includes("already registered") || m.includes("already exists")) return "Für diese E-Mail gibt es schon ein Konto. Melde dich einfach an.";
  if (m.includes("password should be") || m.includes("weak password")) return "Das Passwort ist zu schwach. Nimm mindestens 6 Zeichen, besser mehr.";
  if (m.includes("rate limit") || m.includes("too many")) return "Zu viele Versuche. Bitte warte kurz und probier es dann nochmal.";
  if (m.includes("invalid email") || m.includes("unable to validate email")) return "Diese E-Mail-Adresse sieht nicht gültig aus.";
  if (m.includes("network") || m.includes("fetch")) return "Keine Verbindung. Prüfe dein Internet und versuch es nochmal.";
  return msg;
};

/** Passwortfeld mit Anzeigen/Verbergen. */
function PasswordInput({ id, value, onChange, autoComplete, minLength }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; minLength?: number }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative mt-1.5">
      <Input id={id} type={show ? "text" : "password"} required minLength={minLength} autoComplete={autoComplete} value={value}
        onChange={(e) => onChange(e.target.value)} className="bg-input/50 pr-10" />
      <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Passwort verbergen" : "Passwort anzeigen"} aria-pressed={show}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Google-Zeichen in den Originalfarben (Vorgabe von Google für Anmelde-Knöpfe). */
const GoogleMark = () => (
  <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

const Auth = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  // undefined = wird geladen, null = Firebase nicht eingerichtet (dann die Anmeldung des Mythos-Servers)
  const [kit, setKit] = useState<Awaited<ReturnType<typeof firebaseKit>> | undefined>(undefined);
  const [toApp, setToApp] = useState(false);
  const app = appReturn(params);
  useEffect(() => { let on = true; firebaseKit().then((k) => on && setKit(k)).catch(() => on && setKit(null)); return () => { on = false; }; }, []);
  const rawNext = params.get("next") || "";
  // Nur interne Pfade zulassen (kein Open Redirect).
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/app";
  const invited = !!params.get("ref");
  const [tab, setTab] = useState(invited || params.get("mode") === "signup" ? "signup" : "signin");
  useEffect(() => { document.title = tab === "signup" ? "Registrieren – Mythos AI" : "Anmelden – Mythos AI"; }, [tab]);

  useEffect(() => {
    if (user && !app) nav(next);
  }, [user, nav, next, app]);

  /** Firebase-Schritt ausführen: Fehler in einfachen Worten, danach weiter in den Chat oder zurück in die iPhone-App. */
  const run = async (step: () => Promise<"here" | "app" | void>, hello?: string) => {
    setLoading(true);
    try {
      const where = await step();
      if (where === "app") setToApp(true);
      else if (where === "here") { if (hello) toast.success(hello); nav(next); }
    } catch (e) { const t = loginError(e); if (t) toast.error(t); }
    setLoading(false);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kit) return run(() => mailLogin(kit, email, password, app), "Willkommen zurück!");
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error(authError(error.message));
    } else {
      toast.success("Willkommen zurück!");
      nav(next);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kit) return run(async () => {
      await mailSignup(kit, email, password, name);
      toast.success("Fast geschafft!", { description: `Wir haben dir eine E-Mail an ${email} geschickt. Klick auf den Link darin und melde dich dann hier an.`, duration: 12000 });
      setTab("signin");
    });
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin + next,
        data: { display_name: name },
      },
    });
    setLoading(false);
    if (error) {
      toast.error(authError(error.message));
    } else if (!data.session) {
      // E-Mail-Bestätigung ist an: erst nach dem Klick auf den Link geht es weiter.
      toast.success("Fast geschafft!", { description: `Wir haben dir eine E-Mail an ${email} geschickt. Klick auf den Link darin, um dein Konto zu bestätigen.`, duration: 12000 });
      setTab("signin");
    } else {
      toast.success("Konto erstellt – willkommen bei Mythos!");
      nav(next);
    }
  };

  const pwdStrength = getPasswordStrength(password);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-[max(3rem,calc(env(safe-area-inset-top)+2rem))] pb-[max(3rem,calc(env(safe-area-inset-bottom)+2rem))]">
      <div className="mb-6 flex flex-col items-center gap-3">
        <LogoMark size="lg" className="h-24 w-24 drop-shadow-[0_0_42px_hsl(var(--primary)/0.35)]" />
        <div className="font-display text-3xl font-bold tracking-tight">
          <span className="gradient-text">Mythos</span> AI
        </div>
      </div>
      <div className="glass-strong rounded-2xl p-8 w-full max-w-md animate-fade-in">
        {invited && (
          <div className="mb-5 rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm text-center">
            Du wurdest eingeladen! Registriere dich und bekomme <b>7 Tage Light gratis</b>.
          </div>
        )}
        {toApp ? (
          <div className="py-6 text-center">
            <h1 className="text-lg font-semibold">Du bist angemeldet</h1>
            <p className="mt-2 text-sm text-muted-foreground">Mythos öffnet sich gleich wieder. Falls nicht, schließ dieses Fenster und tippe in der App noch einmal auf Anmelden.</p>
          </div>
        ) : (<>
        {kit && (
          <>
            <Button type="button" variant="outline" disabled={loading} onClick={() => run(() => googleLogin(kit, app), "Willkommen bei Mythos!")}
              className="h-11 w-full gap-3 text-[15px]">
              <GoogleMark /> Weiter mit Google
            </Button>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />oder mit E-Mail<span className="h-px flex-1 bg-border" /></div>
          </>
        )}
        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6 bg-secondary/50">
            <TabsTrigger value="signin">Anmelden</TabsTrigger>
            <TabsTrigger value="signup">Registrieren</TabsTrigger>
          </TabsList>
          <TabsContent value="signin">
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <Label htmlFor="signin-email">E-Mail</Label>
                <Input
                  id="signin-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-input/50 mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="signin-password">Passwort</Label>
                <PasswordInput id="signin-password" value={password} onChange={setPassword} autoComplete="current-password" />
                <div className="mt-2 text-sm">
                  <Link to="/reset-password" className="hover:underline text-primary" aria-label="Passwort vergessen?">Passwort vergessen?</Link>
                </div>
              </div>
              <Button
                type="submit"
                disabled={loading || kit === undefined}
                className="w-full bg-gradient-primary text-primary-foreground hover:opacity-90 mt-2"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Anmelden"}
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="signup">
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <Label htmlFor="signup-name">Name (optional)</Label>
                <Input
                  id="signup-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="nickname"
                  className="bg-input/50 mt-1.5"
                  placeholder="Steve"
                />
              </div>
              <div>
                <Label htmlFor="signup-email">E-Mail</Label>
                <Input
                  id="signup-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-input/50 mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="signup-password">Passwort</Label>
                <PasswordInput id="signup-password" value={password} onChange={setPassword} autoComplete="new-password" minLength={6} />
                {pwdStrength.label && (
                  <div className="mt-2" aria-live="polite">
                    <div className="flex gap-1" aria-hidden>
                      {[1, 2, 3, 4].map(n => <span key={n} className={`h-1 flex-1 rounded-full ${n <= pwdStrength.score ? "bg-current " + pwdStrength.color : "bg-muted"}`} />)}
                    </div>
                    <p className={`mt-1 text-xs ${pwdStrength.color}`}>Stärke: {pwdStrength.label}</p>
                  </div>
                )}
              </div>
              <Button
                type="submit"
                disabled={loading || kit === undefined}
                className="w-full bg-gradient-primary text-primary-foreground hover:opacity-90 mt-2"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Kostenlos registrieren"}
              </Button>
            </form>
          </TabsContent>
        </Tabs>
        </>)}
        {/* Data‑Processing notice */}
        <p className="mt-4 text-xs text-muted-foreground">
          Mit deinem Konto stimmst du der Verarbeitung deiner Daten gemäß unserer <Link to="/datenschutz" className="underline underline-offset-2 hover:text-foreground">Datenschutzerklärung</Link> und den <Link to="/nutzungsbedingungen" className="underline underline-offset-2 hover:text-foreground">Nutzungsbedingungen</Link> zu.
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="mt-6 text-muted-foreground"
        onClick={() => nav("/")}
      >
        ← Zurück
      </Button>
      <footer className="mt-8 text-center text-sm text-muted-foreground">
        <nav className="flex flex-wrap justify-center gap-2 mt-2">
          <Link to="/impressum" className="hover:underline">Impressum</Link>
          <Link to="/datenschutz" className="hover:underline">Datenschutz</Link>
          <Link to="/nutzungsbedingungen" className="hover:underline">Nutzungsbedingungen</Link>
          <Link to="/cookie" className="hover:underline">Cookie‑Hinweis</Link>
          <Link to="/ki-regeln" className="hover:underline">KI‑Inhalts‑Regeln</Link>
        </nav>
      </footer>
    </div>
  );
};

export default Auth;
