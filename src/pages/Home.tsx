import { useEffect, useRef, useState } from "react";
import { LegalLinks } from "@/components/CookieConsent";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Box, Loader2, MessageSquare, Image as ImageIcon, Music, Film, Code2, Phone, Download, LayoutDashboard, ArrowRight, CloudSun, Plug, Hammer, Settings as SettingsIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Textarea } from "@/components/ui/textarea";
import { LogoMark } from "@/components/Logo";
import HeroVideo, { useForceDark } from "@/components/HeroVideo";
import Landing from "./Landing";

type RecentConv = { id: string; title: string; updated_at: string };

const QUICK: { icon: typeof Box; label: string; prefix?: string; send?: string }[] = [
  { icon: CloudSun, label: "Wetter heute", send: "Wie wird das Wetter heute?" },
  { icon: ImageIcon, label: "Grafik zeichnen", prefix: "Zeichne als Grafik (SVG): " },
  { icon: Music, label: "Musik machen", prefix: "/music " },
  { icon: Film, label: "Video erstellen", prefix: "/video " },
  { icon: Code2, label: "Code schreiben", prefix: "Schreib mir Code für " },
  { icon: Box, label: "3D-Szene", prefix: "Bau mir eine detaillierte 3D-Szene (Three.js): " },
];

const greeting = () => {
  const h = new Date().getHours();
  if (h < 5) return "Gute Nacht";
  if (h < 11) return "Guten Morgen";
  if (h < 18) return "Hallo";
  return "Guten Abend";
};

const timeAgo = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  const h = Math.round(min / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.round(h / 24);
  return d === 1 ? "gestern" : `vor ${d} Tagen`;
};

// Startseite für Eingeloggte: Eingabefeld, Schnellstart und die letzten Chats.
const LoggedInHome = () => {
  const { user, profile } = useAuth();
  const nav = useNavigate();
  const [input, setInput] = useState("");
  const [recent, setRecent] = useState<RecentConv[] | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useForceDark();

  useEffect(() => {
    supabase.from("conversations").select("id,title,updated_at")
      .order("updated_at", { ascending: false }).limit(6)
      .then(({ data }) => setRecent((data as RecentConv[]) || []));
  }, [user]);

  const start = () => {
    const text = input.trim();
    if (!text) { nav("/app"); return; }
    nav(`/app?q=${encodeURIComponent(text)}`);
  };

  const go = (text: string) => nav(`/app?q=${encodeURIComponent(text)}`);
  const name = profile?.display_name || user?.email?.split("@")[0] || "";

  return (
    <div className="bg-background text-foreground min-h-[100dvh] relative overflow-x-hidden selection:bg-primary/30">
      {/* Gleicher Hintergrund und Stil wie die Startseite für Abgemeldete (Observe) */}
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-background">
        <HeroVideo />
      </div>

      <nav className="relative z-20 px-4 sm:px-6 py-6">
        <div className="liquid-glass rounded-full max-w-5xl mx-auto pl-5 sm:pl-6 pr-1.5 py-1.5 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <LogoMark size="sm" className="h-6 w-6" />
            <span className="font-semibold text-lg tracking-tight">Mythos AI</span>
            <div className="hidden md:flex gap-7 ml-8">
              {[["/app", "Chat"], ["/build", "Erstellen"], ["/entdecken", "Entdecken"], ["/downloads", "Downloads"]].map(([to, label]) => (
                <Link key={to} to={to} className="text-foreground/80 hover:text-foreground text-sm font-medium transition-colors">{label}</Link>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <Link to="/settings/profil" className="hidden sm:flex items-center gap-2 text-sm font-medium text-foreground/80 hover:text-foreground">
              <span className="h-7 w-7 rounded-full bg-primary text-primary-foreground text-xs font-semibold flex items-center justify-center">{name.slice(0, 2).toUpperCase()}</span>
              <span className="max-w-[140px] truncate">{name}</span>
            </Link>
            <Link to="/settings" aria-label="Einstellungen" title="Einstellungen" className="h-9 w-9 rounded-full flex items-center justify-center text-foreground/75 hover:text-foreground hover:bg-foreground/5 transition-colors">
              <SettingsIcon className="h-[18px] w-[18px]" />
            </Link>
            <Link to="/app" className="bg-primary rounded-full px-5 py-2 text-primary-foreground text-sm font-medium whitespace-nowrap">Zum Chat</Link>
          </div>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-3xl px-6 pt-10 sm:pt-20 pb-16">
        <h1 className="font-serif-instrument text-5xl sm:text-6xl md:text-7xl tracking-tight text-center mb-10"
>
          {greeting()}{name ? <>, <em className="italic">{name}</em></> : null}
        </h1>

        <div className="liquid-glass rounded-[28px] p-3 pl-5">
          <Textarea
            ref={inputRef}
            autoFocus
            value={input}
            aria-label="Nachricht an Mythos"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); start(); } }}
            placeholder="Wie kann ich dir heute helfen?"
            rows={2}
            className="resize-none border-0 bg-transparent px-0 text-foreground placeholder:text-foreground/70 focus-visible:ring-0 focus-visible:ring-offset-0 text-base"
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <Link to="/voice" aria-label="Mythos anrufen" className="liquid-glass-circle h-10 w-10 rounded-full flex items-center justify-center text-foreground/80 hover:text-foreground">
              <Phone className="h-4 w-4" />
            </Link>
            <button onClick={start} className="bg-primary rounded-full px-6 py-2.5 text-primary-foreground text-sm font-medium hover:scale-105 transition-transform duration-300">
              Loslegen
            </button>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mt-5">
          {QUICK.map(q => (
            <button
              key={q.label}
              onClick={() => { if (q.send) { go(q.send); return; } setInput(q.prefix ?? ""); inputRef.current?.focus(); }}
              className="liquid-glass rounded-full px-4 py-2 text-sm text-foreground/80 hover:text-foreground transition-colors inline-flex items-center gap-2"
            >
              <q.icon className="h-4 w-4" /> {q.label}
            </button>
          ))}
        </div>

        <section className="mt-14">
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="text-sm font-medium text-foreground/70">Letzte Chats</h2>
            <Link to="/app" className="text-sm text-foreground/70 hover:text-foreground inline-flex items-center gap-1">
              Alle Chats <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recent === null ? (
            <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-foreground/60" /></div>
          ) : recent.length === 0 ? (
            <p className="text-sm text-foreground/70 text-center py-6">Noch keine Chats. Schreib oben einfach los.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2">
              {recent.map(c => (
                <Link key={c.id} to={`/app/c/${c.id}`} className="liquid-glass rounded-full px-5 py-3 hover:bg-foreground/5 transition-colors flex items-center gap-3 min-w-0">
                  <MessageSquare className="h-4 w-4 text-foreground/60 shrink-0" />
                  <span className="truncate flex-1 text-sm">{c.title}</span>
                  <span className="text-xs text-foreground/65 shrink-0">{timeAgo(c.updated_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { to: "/voice", icon: Phone, label: "Anrufen", hint: "Mit Mythos sprechen" },
            { to: "/build", icon: Hammer, label: "App bauen", hint: "Aus einer Idee" },
            { to: "/app?open=connectors", icon: Plug, label: "Connectoren", hint: "Gmail, GitHub & Co." },
            { to: "/settings", icon: LayoutDashboard, label: "Einstellungen", hint: "Profil, Tarif, Keys" },
          ].map(l => (
            <Link key={l.label} to={l.to}
              className="liquid-glass rounded-2xl px-4 py-3 flex items-center gap-3 text-foreground/80 hover:text-foreground hover:bg-foreground/5 transition-all min-w-0">
              <l.icon className="h-5 w-5 shrink-0" />
              <span className="min-w-0">
                <span className="block text-sm font-medium truncate">{l.label}</span>
                <span className="block text-xs text-foreground/65 truncate">{l.hint}</span>
              </span>
            </Link>
          ))}
        </section>
        <p className="mt-6 text-center text-xs text-foreground/65">
          <Link to="/downloads" className="inline-flex items-center gap-1 hover:text-foreground"><Download className="h-3.5 w-3.5" /> Mythos Code, CLI und Browser-Erweiterung herunterladen</Link>
        </p>
        <LegalLinks className="mt-10 [&_a]:text-foreground/65 [&_a:hover]:text-foreground" />
      </main>
    </div>
  );
};

// "/" zeigt Ausgeloggten die Landingpage und Eingeloggten ihre Startseite.
const Home = () => {
  const { user, loading, profile } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user) return <Landing />;
  if (profile?.start_in_chat) return <Navigate to="/app" replace />;
  return <LoggedInHome />;
};

export default Home;
