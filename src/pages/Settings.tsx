import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import {
  SlidersHorizontal, User as UserIcon, Sparkles, CreditCard, Gift, KeyRound, ShieldCheck, Shield,
  Brain, Drama, Crown, Plug, CloudSun, LocateFixed, MessageSquare, LogOut, FileText, Cookie as CookieIcon,
  Scale, Save, Ticket, Wrench, Users, Globe, BarChart3, Server,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription, TIER_LIMITS } from "@/hooks/useSubscription";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import AppearancePanel from "@/components/settings/AppearancePanel";
import DesignSettings from "@/components/DesignSettings";
import DeleteAccountCard from "@/components/DeleteAccountCard";
import InvitePanel from "@/components/InvitePanel";
import McLinkPanel from "@/components/McLinkPanel";
import MinecraftAvatar from "@/components/MinecraftAvatar";
import Paywall from "@/components/Paywall";
import { UsageView } from "@/components/UsageDialog";
import SettingsShell, { LinkList, SectionHeader, SettingsCard, SettingsRow, type ShellSection } from "@/components/settings/SettingsShell";
import ApiKeysPanel from "@/components/settings/ApiKeysPanel";
import { getWeatherPlace, requestWeatherLocation, setWeatherPlace } from "@/lib/weatherHint";
import { isPersistentSessionEnabled, setPersistentSessionEnabled } from "@/lib/persistentSession";
import { PUTER_MODELS, DEFAULT_MODEL_ID } from "@/lib/puterAi";

// 3D-Skin (skinview3d + three.js) erst laden, wenn das Profil offen ist.
const MinecraftSkin3D = lazy(() => import("@/components/MinecraftSkin3D"));

const SECTIONS: ShellSection[] = [
  { id: "allgemein", label: "Allgemein", icon: SlidersHorizontal, group: "Einstellungen" },
  { id: "profil", label: "Profil", icon: UserIcon, group: "Einstellungen" },
  { id: "ki", label: "KI & Personalisierung", icon: Sparkles, group: "Einstellungen" },
  { id: "werkzeuge", label: "Weitere Werkzeuge", icon: Wrench, group: "Einstellungen" },
  { id: "tarif", label: "Tarif & Nutzung", icon: CreditCard, group: "Konto" },
  { id: "einladen", label: "Freunde einladen", icon: Gift, group: "Konto" },
  { id: "api", label: "API-Schlüssel", icon: KeyRound, group: "Konto" },
  { id: "konto", label: "Konto & Daten", icon: ShieldCheck, group: "Konto" },
];
const ADMIN: ShellSection = { id: "admin", label: "Admin-Bereich", icon: Shield, group: "Verwaltung", href: "/admin" };

export default function Settings() {
  const { section = "allgemein" } = useParams();
  const { isAdmin } = useAuth();
  if (!SECTIONS.some(s => s.id === section)) return <Navigate to="/settings" replace />;

  return (
    <SettingsShell
      title="Einstellungen"
      back={{ to: "/app", label: "Zurück zum Chat" }}
      sections={isAdmin ? [...SECTIONS, ADMIN] : SECTIONS}
      active={section}
      basePath="/settings"
    >
      {section === "allgemein" && <General />}
      {section === "profil" && <Profile />}
      {section === "ki" && <Ai />}
      {section === "werkzeuge" && <Tools />}
      {section === "tarif" && <Plan />}
      {section === "einladen" && <><SectionHeader title="Freunde einladen" description="Teile deinen Link. Für jede Anmeldung gibt es Bonustage." /><InvitePanel /></>}
      {section === "api" && <ApiKeysPanel />}
      {section === "konto" && <Account />}
    </SettingsShell>
  );
}

/* ---------- Allgemein ---------- */
function General() {
  const { user, profile, refreshProfile } = useAuth();
  const [startInChat, setStartInChat] = useState(false);
  const [savingStart, setSavingStart] = useState(false);
  const [stayLoggedIn, setStayLoggedIn] = useState(false);
  const [place, setPlace] = useState("");
  const [savedPlace, setSavedPlace] = useState("");
  const [geo, setGeo] = useState<"granted" | "denied" | "prompt" | "unsupported">("prompt");
  const [geoBusy, setGeoBusy] = useState(false);

  useEffect(() => { setStartInChat(!!profile?.start_in_chat); }, [profile?.start_in_chat]);
  useEffect(() => { setStayLoggedIn(isPersistentSessionEnabled()); const p = getWeatherPlace(); setPlace(p); setSavedPlace(p); }, []);
  // Standort-Freigabe für Wetter: Status aus der Permissions-API (wo vorhanden).
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { setGeo("unsupported"); return; }
    let status: PermissionStatus | undefined;
    const update = () => status && setGeo(status.state as "granted" | "denied" | "prompt");
    navigator.permissions?.query({ name: "geolocation" as PermissionName }).then(st => { status = st; update(); st.addEventListener("change", update); }).catch(() => {});
    return () => status?.removeEventListener("change", update);
  }, []);

  const toggleStart = async (v: boolean) => {
    if (!user) return;
    setStartInChat(v); setSavingStart(true);
    const { error } = await supabase.from("profiles").update({ start_in_chat: v }).eq("user_id", user.id);
    setSavingStart(false);
    if (error) { setStartInChat(!v); toast.error("Konnte nicht gespeichert werden."); return; }
    await refreshProfile();
    toast.success(v ? "Beim Öffnen geht's direkt in den Chat." : "Du landest beim Öffnen auf der Startseite.");
  };
  const toggleStay = async (v: boolean) => {
    setStayLoggedIn(v);
    await setPersistentSessionEnabled(v);
    toast.success(v ? "Du bleibst auf diesem Gerät angemeldet." : "Auto-Anmeldung deaktiviert.");
  };
  const savePlace = () => {
    setWeatherPlace(place);
    const p = place.trim();
    setSavedPlace(p);
    toast.success(p ? `Wetter-Ort: ${p}` : "Wetter-Ort vergessen.");
  };
  const allowGeo = async () => {
    setGeoBusy(true);
    const ok = await requestWeatherLocation();
    setGeoBusy(false);
    if (ok) { setGeo("granted"); toast.success("Standort freigegeben", { description: "Mythos nutzt ihn ungefähr (auf etwa 1 km) nur bei Wetterfragen." }); }
    else toast.error("Standort nicht verfügbar", { description: "Erlaube den Standort in den Browser-Einstellungen oder trag oben einen Ort ein." });
  };

  return (
    <>
      <SectionHeader title="Allgemein" description="Aussehen und Verhalten" />

      <AppearancePanel />

      <DesignSettings />

      <SettingsCard className="divide-y divide-border">
        <SettingsRow icon={MessageSquare} title="Direkt im Chat starten" description="Beim Öffnen von Mythos die Startseite überspringen." htmlFor="start-in-chat">
          <Switch id="start-in-chat" checked={startInChat} disabled={savingStart} onCheckedChange={toggleStart} />
        </SettingsRow>
        <SettingsRow icon={ShieldCheck} title="Auf diesem Gerät angemeldet bleiben" description="Hilft, wenn dich die installierte App (PWA) oder iOS immer wieder abmeldet. Gilt nur für dieses Gerät." htmlFor="stay-in">
          <Switch id="stay-in" checked={stayLoggedIn} onCheckedChange={toggleStay} />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard>
        <SettingsRow icon={CloudSun} title="Wetter" description="Ort für Wetterfragen ohne Ortsangabe. Wird nur in diesem Browser gespeichert." />
        <div className="px-5 pb-5 sm:pl-[52px]">
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); savePlace(); }}>
            <Input aria-label="Wetter-Ort" value={place} onChange={e => setPlace(e.target.value)} placeholder="z. B. Hamburg" maxLength={80} className="max-w-xs" />
            <Button type="submit" variant="secondary" disabled={place.trim() === savedPlace}>Speichern</Button>
          </form>
          {geo !== "unsupported" && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {geo === "granted" ? (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground"><LocateFixed className="h-4 w-4 text-primary" aria-hidden /> Standort ist freigegeben{savedPlace ? ", der gespeicherte Ort hat aber Vorrang." : "."}</span>
              ) : geo === "denied" ? (
                <span className="text-muted-foreground">Standort ist im Browser blockiert. Du kannst ihn in den Website-Einstellungen deines Browsers erlauben.</span>
              ) : (
                <>
                  <Button type="button" variant="outline" size="sm" onClick={allowGeo} disabled={geoBusy}>
                    <LocateFixed className="mr-1.5 h-4 w-4" aria-hidden /> {geoBusy ? "Wird abgefragt …" : "Standort freigeben"}
                  </Button>
                  <span className="text-muted-foreground">Oder Mythos nutzt deinen ungefähren Standort.</span>
                </>
              )}
            </div>
          )}
        </div>
      </SettingsCard>
    </>
  );
}

/* ---------- Profil ---------- */
function Profile() {
  const { user, profile, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [mcUsername, setMcUsername] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setDisplayName(profile?.display_name || ""); setMcUsername(profile?.mc_username || ""); }, [profile]);
  const dirty = displayName.trim() !== (profile?.display_name || "") || mcUsername.trim() !== (profile?.mc_username || "");

  const save = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({
      display_name: displayName.trim() || null,
      mc_username: mcUsername.trim() || null,
    }).eq("user_id", user.id);
    setSaving(false);
    if (error) { toast.error("Speichern fehlgeschlagen"); return; }
    toast.success("Profil gespeichert");
    await refreshProfile();
  };

  return (
    <>
      <SectionHeader title="Profil" description="So sehen dich andere in Räumen und geteilten Chats." />
      <SettingsCard>
        <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_200px]">
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); save(); }}>
            <div className="flex items-center gap-3">
              <MinecraftAvatar username={mcUsername || profile?.mc_username} fallback={displayName || user?.email} size={48} />
              <div className="min-w-0">
                <div className="truncate font-medium">{displayName || user?.email?.split("@")[0]}</div>
                <div className="truncate text-sm text-muted-foreground">{user?.email}</div>
              </div>
            </div>
            <div>
              <Label htmlFor="display-name">Anzeigename</Label>
              <Input id="display-name" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Steve" maxLength={60} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="mc-name">Minecraft-Name</Label>
              <Input id="mc-name" value={mcUsername} onChange={e => setMcUsername(e.target.value)} placeholder="z. B. Notch" maxLength={32} className="mt-1.5" />
              <p className="mt-1.5 text-xs text-muted-foreground">Dein Skin wird dann als Profilbild verwendet.</p>
            </div>
            <Button type="submit" disabled={saving || !dirty}><Save className="mr-1.5 h-4 w-4" />{saving ? "Speichert …" : "Speichern"}</Button>
          </form>
          <div className="hidden md:flex flex-col items-center justify-center rounded-xl border border-border bg-muted/30 p-2">
            {mcUsername ? (
              <Suspense fallback={<MinecraftAvatar username={mcUsername} size={96} />}>
                <MinecraftSkin3D username={mcUsername} width={180} height={240} />
              </Suspense>
            ) : (
              <p className="p-4 text-center text-xs text-muted-foreground">Trag deinen Minecraft-Namen ein, um deinen Skin in 3D zu sehen.</p>
            )}
          </div>
        </div>
      </SettingsCard>
      <McLinkPanel />
    </>
  );
}

/* ---------- KI ---------- */
function Ai() {
  const { user, profile, refreshProfile } = useAuth();
  const [model, setModel] = useState<string>(DEFAULT_MODEL_ID);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setModel(((profile as { ai_model?: string } | null)?.ai_model) || DEFAULT_MODEL_ID); }, [profile]);

  const change = async (v: string) => {
    if (!user) return;
    setModel(v); setSaving(true);
    const { error } = await supabase.from("profiles").update({ ai_model: v === DEFAULT_MODEL_ID ? null : v } as never).eq("user_id", user.id);
    setSaving(false);
    if (error) { toast.error("Modell konnte nicht gespeichert werden."); return; }
    await refreshProfile();
    toast.success("Modell gespeichert");
  };
  const byVendor = PUTER_MODELS.reduce<Record<string, typeof PUTER_MODELS>>((acc, m) => { (acc[m.vendor] ||= []).push(m); return acc; }, {});

  return (
    <>
      <SectionHeader title="KI & Personalisierung" description="Wie Mythos antwortet und was es über dich weiß." />
      <SettingsCard title="Standard-Modell" description="Mythos AI wählt automatisch das passende Modell. Hier kannst du stattdessen ein festes vorgeben.">
        <div className="p-5 pt-4">
          <Select value={model} disabled={saving} onValueChange={change}>
            <SelectTrigger className="max-w-sm" aria-label="Standard-Modell"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-80">
              <SelectItem value={DEFAULT_MODEL_ID}>Mythos AI (automatisch, empfohlen)</SelectItem>
              {Object.entries(byVendor).map(([vendor, models]) => (
                <SelectGroup key={vendor}>
                  <SelectLabel>{vendor}</SelectLabel>
                  {models.map(m => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
      </SettingsCard>
      <SettingsCard>
        <LinkList links={[
          { to: "/memories", icon: Brain, label: "Erinnerungen", hint: "Was Mythos sich über dich merkt" },
          { to: "/personas", icon: Drama, label: "Personas", hint: "Eigene Charaktere und Rollen" },
          { to: "/app?open=customize", icon: Plug, label: "Anpassen", hint: "Connectoren verbinden, eigene Skills und Anweisungen" },
        ]} />
      </SettingsCard>
    </>
  );
}

/* ---------- Weitere Werkzeuge: alles, was nicht ins Hauptmenü gehört ---------- */
function Tools() {
  return (
    <>
      <SectionHeader title="Weitere Werkzeuge" description="Alles, was du seltener brauchst." />
      <SettingsCard>
        <LinkList links={[
          { to: "/raeume", icon: Users, label: "Räume", hint: "Mit Freunden zusammen in einem Chat" },
          { to: "/browser", icon: Globe, label: "Browser-Agent", hint: "Mythos bedient deinen Browser" },
          { to: "/twin", icon: Crown, label: "AI Twin", hint: "Eine KI, die schreibt wie du" },
          { to: "/analytics", icon: BarChart3, label: "Analytics", hint: "Deine Chats und Nutzung in Zahlen" },
          { to: "/mc-servers", icon: Server, label: "Minecraft-Server", hint: "Deine Server mit Mythos verbinden" },
        ]} />
      </SettingsCard>
    </>
  );
}

/* ---------- Tarif & Nutzung ---------- */
function Plan() {
  const sub = useSubscription();
  const [paywall, setPaywall] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const t = TIER_LIMITS[sub.tier];

  const redeem = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("redeem-code", { body: { code: c } });
    setBusy(false);
    if (error || data?.error) { toast.error(data?.error || "Code konnte nicht eingelöst werden"); return; }
    setCode("");
    const msg = data?.mode === "permanent" ? `API-Limit jetzt dauerhaft ${data.daily_limit} Anfragen pro Tag.`
      : data?.mode === "temporary" ? `API-Limit ${data.daily_limit} pro Tag bis ${new Date(data.expires_at).toLocaleDateString("de-DE")}.`
      : data?.mode === "oneshot" ? `+${data.bonus_remaining} Bonus-Anfragen.` : undefined;
    toast.success("Code eingelöst", { description: msg });
    sub.refresh();
  };

  return (
    <>
      <SectionHeader title="Tarif & Nutzung" />
      <SettingsCard className="flex flex-wrap items-center gap-4 p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15"><CreditCard className="h-5 w-5 text-primary" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm text-muted-foreground">Dein Tarif</div>
          <div className="text-lg font-semibold">{t.label} <span className="text-sm font-normal text-muted-foreground">· {t.priceLabel}</span></div>
        </div>
        <Button onClick={() => setPaywall(true)}>{sub.tier === "free" ? "Upgraden" : sub.tier === "light" ? "Auf Pro wechseln" : "Abo verwalten"}</Button>
      </SettingsCard>
      <Paywall open={paywall} onOpenChange={setPaywall} />

      <SettingsCard title="Nutzung" description="MythosAI-Tokens über Website, Apps, CLI und API.">
        <div className="px-5 pb-4"><UsageView /></div>
      </SettingsCard>

      <SettingsCard title="Code einlösen" description="Boost- und Gutschein-Codes, z. B. aus dem Mythoscraft-Discord.">
        <form className="flex gap-2 p-5 pt-4" onSubmit={e => { e.preventDefault(); redeem(); }}>
          <Input aria-label="Code" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="CODE" maxLength={64} className="max-w-xs font-mono tracking-widest" />
          <Button type="submit" variant="secondary" disabled={!code.trim() || busy}><Ticket className="mr-1.5 h-4 w-4" />{busy ? "Löst ein …" : "Einlösen"}</Button>
        </form>
      </SettingsCard>
    </>
  );
}

/* ---------- Konto & Daten ---------- */
function Account() {
  const { user, profile, signOut } = useAuth();
  const nav = useNavigate();
  const name = profile?.display_name || user?.email?.split("@")[0] || "";
  const logout = async () => { await signOut(); nav("/", { replace: true }); };

  return (
    <>
      <SectionHeader title="Konto & Daten" />
      <SettingsCard className="flex items-center gap-4 p-5">
        <MinecraftAvatar username={profile?.mc_username} fallback={name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{name || "Dein Konto"}</div>
          <div className="truncate text-sm text-muted-foreground">{user?.email}</div>
        </div>
        <Button variant="outline" size="sm" onClick={logout}><LogOut className="mr-1.5 h-4 w-4" />Abmelden</Button>
      </SettingsCard>
      <SettingsCard title="Rechtliches">
        <LinkList links={[
          { to: "/datenschutz", icon: FileText, label: "Datenschutz" },
          { to: "/cookie", icon: CookieIcon, label: "Cookie-Einstellungen" },
          { to: "/nutzungsbedingungen", icon: Scale, label: "Nutzungsbedingungen" },
          { to: "/impressum", icon: FileText, label: "Impressum" },
        ]} />
      </SettingsCard>
      <DeleteAccountCard />
    </>
  );
}
