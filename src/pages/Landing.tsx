import { useEffect, useState } from "react";
import HeroVideo, { useForceDark } from "@/components/HeroVideo";
import { Link, useNavigate } from "react-router-dom";
import { Download, Globe, Youtube, MessageCircle } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { useAuth } from "@/hooks/useAuth";

// Startseite im „Observe“-Stil: ein Bildschirm, ruhiges Hintergrundvideo (0,5×), Liquid-Glass,
// Instrument Serif nur in der Überschrift, sonst schwarz/weiß. Das Mythos-Logo bleibt unverändert.

const Landing = () => {
  const nav = useNavigate();
  const { user, profile } = useAuth();
  const [q, setQ] = useState("");
  useForceDark();
  useEffect(() => { if (user && profile?.start_in_chat) nav("/app", { replace: true }); }, [user, profile?.start_in_chat, nav]);

  const start = () => {
    const text = q.trim();
    if (!user) { nav(`/auth${text ? `?next=${encodeURIComponent(`/app?q=${encodeURIComponent(text)}`)}` : ""}`); return; }
    nav(text ? `/app?q=${encodeURIComponent(text)}` : "/app");
  };

  return (
    <div className="observe dark bg-background text-foreground min-h-[100dvh] selection:bg-primary/30 overflow-hidden">
      <section className="min-h-[100dvh] relative overflow-hidden flex flex-col">
        <HeroVideo />

        <nav className="relative z-20 px-4 sm:px-6 py-6">
          <div className="liquid-glass rounded-full max-w-5xl mx-auto pl-5 sm:pl-6 pr-1.5 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LogoMark size="sm" className="h-6 w-6" />
              <span className="font-semibold text-lg tracking-tight">Mythos AI</span>
              <div className="hidden md:flex gap-8 ml-8">
                <Link to="/docs" className="text-foreground/80 hover:text-foreground text-sm font-medium transition-colors">Produkt</Link>
                <Link to="/downloads" className="text-foreground/80 hover:text-foreground text-sm font-medium transition-colors">Downloads</Link>
                <Link to="/galerie" className="text-foreground/80 hover:text-foreground text-sm font-medium transition-colors">Galerie</Link>
                <Link to="/impressum" className="text-foreground/80 hover:text-foreground text-sm font-medium transition-colors">Kontakt</Link>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {!user && <Link to="/auth" className="text-foreground text-sm font-medium hidden sm:inline">Anmelden</Link>}
              <button type="button" onClick={() => nav(user ? "/app" : "/auth")} className="bg-primary rounded-full px-5 py-2 text-primary-foreground text-sm font-medium whitespace-nowrap">
                {user ? "Zum Chat" : "Kostenlos starten"}
              </button>
            </div>
          </div>
        </nav>

        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-12 text-center -translate-y-[12%] md:-translate-y-[20%]">
          <h1 className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-serif-instrument tracking-tight md:whitespace-nowrap mb-4"
>
            Bau alles, was du <em className="italic">dir vorstellst</em>
          </h1>
          <p className="text-foreground/70 text-sm leading-relaxed max-w-2xl md:whitespace-nowrap mb-10"
>
            Code, Minecraft-Modelle, Bilder, Videos und Musik — eine KI, die dranbleibt, bis es fertig ist.
          </p>
          <form className="max-w-xl w-full" onSubmit={(e) => { e.preventDefault(); start(); }}>
            <div className="liquid-glass rounded-full pl-6 pr-1.5 py-1.5 flex items-center gap-3">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Frag Mythos irgendwas …" aria-label="Deine Frage an Mythos"
                className="bg-transparent border-none outline-none flex-1 min-w-0 text-foreground placeholder:text-foreground/90 text-sm" />
              <button type="submit" className="bg-primary rounded-full px-6 py-3 text-primary-foreground text-sm font-medium whitespace-nowrap hover:scale-105 transition-transform duration-300">
                Loslegen
              </button>
            </div>
          </form>
        </div>

        <div className="relative z-10 flex justify-center gap-4 pb-8">
          {[
            { href: "https://www.youtube.com/@MinePro641", icon: Youtube, label: "YouTube" },
            { href: "/downloads", icon: Download, label: "Downloads" },
            { href: "https://mythoscraft.online", icon: Globe, label: "Mythoscraft" },
            { href: "/mc", icon: MessageCircle, label: "Minecraft-Support" },
          ].map(({ href, icon: Icon, label }) => (
            <a key={label} href={href} title={label} aria-label={label} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer"
              className="liquid-glass-circle w-14 h-14 flex items-center justify-center rounded-full text-foreground/80 hover:text-foreground hover:bg-foreground/5 transition-all">
              <Icon className="h-5 w-5" />
            </a>
          ))}
        </div>
        <div className="relative z-10 flex justify-center gap-4 pb-4 text-[11px] text-foreground/50">
          <Link to="/impressum" className="hover:text-foreground">Impressum</Link>
          <Link to="/datenschutz" className="hover:text-foreground">Datenschutz</Link>
          <Link to="/nutzungsbedingungen" className="hover:text-foreground">AGB</Link>
        </div>
      </section>
    </div>
  );
};

export default Landing;
