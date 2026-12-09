import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Key, User as UserIcon, Brain, Drama, Crown, Gamepad2, Bot, Users, BarChart3, Server, Ticket, Shield, ArrowLeft,
  LogOut, CloudSun, MessageSquare, ChevronRight, Download, FileText, Cookie as CookieIcon, Plug, LocateFixed,
} from "lucide-react";
import ColorThemePicker from "@/components/ColorThemePicker";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import DeleteAccountCard from "@/components/DeleteAccountCard";
import { getWeatherPlace, requestWeatherLocation, setWeatherPlace } from "@/lib/weatherHint";

type L = { to: string; icon: typeof Key; label: string; hint?: string };
const GROUPS: { title: string; links: L[] }[] = [
  { title: "Personalisierung", links: [
    { to: "/memories", icon: Brain, label: "Erinnerungen", hint: "Was Mythos sich über dich merkt" },
    { to: "/personas", icon: Drama, label: "Personas", hint: "Eigene Charaktere und Rollen" },
    { to: "/twin", icon: Crown, label: "AI Twin", hint: "Eine KI, die wie du schreibt" },
    { to: "/app?open=connectors", icon: Plug, label: "Connectoren", hint: "Gmail, GitHub, Notion & Co." },
  ] },
  { title: "Werkzeuge", links: [
    { to: "/agents", icon: Bot, label: "Auto-Agents" },
    { to: "/games", icon: Gamepad2, label: "Game Coder" },
    { to: "/raeume", icon: Users, label: "Gemeinsame Räume" },
    { to: "/analytics", icon: BarChart3, label: "Analytics" },
    { to: "/mc-servers", icon: Server, label: "Minecraft-Server" },
    { to: "/downloads", icon: Download, label: "Apps & Downloads" },
  ] },
  { title: "Konto & Tarif", links: [
    { to: "/dashboard", icon: Key, label: "Tarif & API-Keys" },
    { to: "/dashboard?tab=profile", icon: UserIcon, label: "Profil & Skin" },
    { to: "/redeem", icon: Ticket, label: "Boost Code einlösen" },
  ] },
  { title: "Rechtliches", links: [
    { to: "/datenschutz", icon: FileText, label: "Datenschutz" },
    { to: "/cookie", icon: CookieIcon, label: "Cookie-Einstellungen" },
    { to: "/nutzungsbedingungen", icon: FileText, label: "Nutzungsbedingungen" },
  ] },
];

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-border bg-card ${className}`}>{children}</section>
);

export default function Settings() {
  const { user, profile, isAdmin, refreshProfile, signOut } = useAuth();
  const nav = useNavigate();
  const [startInChat, setStartInChat] = useState(false);
  const [savingStart, setSavingStart] = useState(false);
  const [place, setPlace] = useState("");
  const [savedPlace, setSavedPlace] = useState("");

  useEffect(() => { setStartInChat(!!profile?.start_in_chat); }, [profile?.start_in_chat]);
  useEffect(() => { const p = getWeatherPlace(); setPlace(p); setSavedPlace(p); }, []);
  // Standort-Freigabe für Wetter: Status aus der Permissions-API (wo vorhanden).
  const [geo, setGeo] = useState<"granted" | "denied" | "prompt" | "unsupported">("prompt");
  const [geoBusy, setGeoBusy] = useState(false);
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { setGeo("unsupported"); return; }
    let status: PermissionStatus | undefined;
    const update = () => status && setGeo(status.state as "granted" | "denied" | "prompt");
    navigator.permissions?.query({ name: "geolocation" as PermissionName }).then(st => { status = st; update(); st.addEventListener("change", update); }).catch(() => {});
    return () => status?.removeEventListener("change", update);
  }, []);
  const allowGeo = async () => {
    setGeoBusy(true);
    const ok = await requestWeatherLocation();
    setGeoBusy(false);
    if (ok) { setGeo("granted"); toast.success("Standort freigegeben", { description: "Mythos nutzt ihn ungefähr (auf etwa 1 km) nur bei Wetterfragen." }); }
    else toast.error("Standort nicht verfügbar", { description: "Erlaube den Standort in den Browser-Einstellungen oder trag oben einen Ort ein." });
  };

  const name = profile?.display_name || user?.email?.split("@")[0] || "";
  const groups = isAdmin
    ? GROUPS.map(g => g.title === "Konto & Tarif" ? { ...g, links: [...g.links, { to: "/admin", icon: Shield, label: "Admin" }] } : g)
    : GROUPS;

  const toggleStart = async (v: boolean) => {
    if (!user) return;
    setStartInChat(v); setSavingStart(true);
    const { error } = await supabase.from("profiles").update({ start_in_chat: v }).eq("user_id", user.id);
    setSavingStart(false);
    if (error) { setStartInChat(!v); toast.error("Konnte nicht gespeichert werden."); return; }
    await refreshProfile();
    toast.success(v ? "Beim Öffnen geht's direkt in den Chat." : "Du landest beim Öffnen auf der Startseite.");
  };

  const savePlace = () => {
    setWeatherPlace(place);
    const p = place.trim();
    setSavedPlace(p);
    toast.success(p ? `Wetter-Ort: ${p}` : "Wetter-Ort vergessen.");
  };

  const logout = async () => { await signOut(); nav("/", { replace: true }); };

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <div className="mx-auto max-w-2xl px-5 py-8 pb-16">
        <Link to="/app" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Zurück zum Chat</Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Einstellungen</h1>

        <Card className="mt-8 p-5 flex items-center gap-4">
          <span className="h-12 w-12 shrink-0 rounded-full bg-primary text-primary-foreground font-semibold flex items-center justify-center">
            {name.slice(0, 2).toUpperCase() || "?"}
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-medium truncate">{name || "Dein Konto"}</div>
            <div className="text-sm text-muted-foreground truncate">{user?.email}</div>
          </div>
          <Button variant="outline" size="sm" onClick={logout}><LogOut className="h-4 w-4 mr-1.5" /> Abmelden</Button>
        </Card>

        <Card className="mt-6 p-5">
          <h2 className="font-medium">Farbthema</h2>
          <p className="text-sm text-muted-foreground mb-4">Gilt für die ganze Website.</p>
          <ColorThemePicker />
        </Card>

        <Card className="mt-6 divide-y divide-border">
          <div className="p-5 flex items-start gap-3">
            <MessageSquare className="h-5 w-5 mt-0.5 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <label htmlFor="start-in-chat" className="font-medium block">Direkt im Chat starten</label>
              <p className="text-sm text-muted-foreground">Beim Öffnen von Mythos die Startseite überspringen.</p>
            </div>
            <Switch id="start-in-chat" checked={startInChat} disabled={savingStart} onCheckedChange={toggleStart} />
          </div>
          <div className="p-5 flex items-start gap-3">
            <CloudSun className="h-5 w-5 mt-0.5 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <label htmlFor="weather-place" className="font-medium block">Wetter-Ort</label>
              <p className="text-sm text-muted-foreground">Wenn du nach dem Wetter fragst, ohne einen Ort zu nennen. Wird nur in diesem Browser gespeichert.</p>
              <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); savePlace(); }}>
                <Input id="weather-place" value={place} onChange={e => setPlace(e.target.value)} placeholder="z. B. Hamburg" maxLength={80} className="max-w-xs" />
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
                        <LocateFixed className="h-4 w-4 mr-1.5" aria-hidden /> {geoBusy ? "Wird abgefragt…" : "Standort freigeben"}
                      </Button>
                      <span className="text-muted-foreground">Statt einen Ort einzutippen, kann Mythos auch deinen ungefähren Standort nutzen.</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>

        {groups.map(g => (
          <div key={g.title} className="mt-8">
            <h2 className="px-1 mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">{g.title}</h2>
            <Card className="p-1.5">
              {g.links.map(l => (
                <Link key={l.to} to={l.to} className="group flex items-center gap-3 rounded-xl px-3 py-3 text-sm hover:bg-secondary">
                  <l.icon className="h-4 w-4 text-primary shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block">{l.label}</span>
                    {l.hint && <span className="block text-xs text-muted-foreground truncate">{l.hint}</span>}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-foreground transition-colors" />
                </Link>
              ))}
            </Card>
          </div>
        ))}

        <DeleteAccountCard />
      </div>
    </div>
  );
}
