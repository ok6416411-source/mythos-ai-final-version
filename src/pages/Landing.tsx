import { useEffect, useRef, useState, type ReactNode } from "react";
import HeroVideo from "@/components/HeroVideo";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight, AppWindow, Check, ChevronDown, CloudSun, Code2, Download, Gamepad2, Globe, MessageCircle, Mic, Music,
  Palette, Plug, Shield, Sparkles, Terminal, Youtube, Zap, type LucideIcon,
} from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { useAuth } from "@/hooks/useAuth";
import { TIER_LIMITS, type Tier } from "@/hooks/useSubscription";
import { MODEL_FAMILIES, familyLabel } from "../../supabase/functions/_shared/modelCatalog";
import { CONNECTOR_CATALOG } from "@/lib/connectorCatalog";
import { cn } from "@/lib/utils";

// Startseite für Abgemeldete: ruhiger Hero mit Eingabe, darunter alles, was Mythos kann,
// Modelle, Preise und häufige Fragen. Nur semantische Farb-Tokens, damit jedes Farbthema passt.

const EXAMPLES = [
  "Programmier mir ein Snake-Spiel in HTML",
  "Wie wird das Wetter morgen in Berlin?",
  "Zeichne ein Logo für meinen Minecraft-Server",
  "Erklär mir schwarze Löcher, als wäre ich 12",
  "Plane mir einen Lernplan für die Matheprüfung",
];

type Feature = { icon: LucideIcon; title: string; text: string };
const FEATURES: Feature[] = [
  { icon: Sparkles, title: "Chat, der mitdenkt", text: "Antworten in deinem Ton, mit Gedächtnis für deine Projekte, Vorlieben und frühere Chats." },
  { icon: Globe, title: "Live im Internet", text: "Sucht selbstständig nach aktuellen Infos, liest die Quellen und nennt sie dir." },
  { icon: CloudSun, title: "Echtes Wetter", text: "Frag einfach „Regnet es morgen in Köln?“ und bekomm eine Karte mit 7-Tage-Vorhersage." },
  { icon: Code2, title: "Code & Apps", text: "Komplette Webseiten, Spiele und Apps – mit Live-Vorschau, als ZIP oder direkt veröffentlicht." },
  { icon: Palette, title: "Grafiken & 3D", text: "Logos, Poster, Texturen und 3D-Szenen, direkt im Chat gezeichnet. Dazu Minecraft-Modelle." },
  { icon: Music, title: "Musik & Film", text: "Songs mit Gesang, kurze Videos und ganze Kurzfilme mit Sprecher aus einer einzigen Idee." },
  { icon: Mic, title: "Anrufen", text: "Sprich mit Mythos wie am Telefon, mit natürlicher Stimme. Dazwischenreden ausdrücklich erlaubt." },
  { icon: Plug, title: `${CONNECTOR_CATALOG.length} Connectoren`, text: "Notion, GitHub, Canva, Jira, Slack und viele mehr: Mythos arbeitet direkt in deinen Apps." },
  { icon: Gamepad2, title: "Spiele & Räume", text: "Quiz, Imposter oder 20-€-Draft mit Mythos als Spielleiter – allein oder mit Freunden." },
];

const STEPS = [
  { n: "1", title: "Schreib, was du brauchst", text: "Eine Frage, eine Idee oder einfach „bau mir …“. Ganz normal, auf Deutsch." },
  { n: "2", title: "Mythos legt los", text: "Plant, recherchiert, schreibt Code oder zeichnet – und du siehst jeden Arbeitsschritt." },
  { n: "3", title: "Fertig – und weiter", text: "Ergebnis herunterladen, teilen oder veröffentlichen. Oder einfach sagen, was anders soll." },
];

const PLAN_FEATURES: Record<Tier, string[]> = {
  free: ["20 Chats pro Tag", "Pebble, Spark und Bolt", "Websuche und Live-Wetter", "Grafiken, Code und Connectoren"],
  light: ["150 Chats pro Tag", "Ultra-Aufwand bei Spark und Bolt", "Bilder", "Alles aus Free"],
  pro: ["Unbegrenzt chatten", "Amber und Atlas, die stärksten Modelle", "Musik, Video und Live-Anruf", "Mythos Code als App und CLI"],
};

const FAQ: { q: string; a: string }[] = [
  { q: "Ist Mythos wirklich kostenlos?", a: `Ja. Mit Free hast du ${TIER_LIMITS.free.chatsPerDay} Chats am Tag mit Pebble, Spark und Bolt – inklusive Websuche, Wetter, Grafiken und Code. Light und Pro schalten mehr Chats, stärkere Modelle, Musik, Video und Anrufe frei.` },
  { q: "Brauche ich eine Kreditkarte?", a: "Nein. Für Free reicht ein Konto. Light und Pro bezahlst du bequem über PayPal." },
  { q: "Was passiert mit meinen Daten?", a: "Kein Tracking und keine Werbe-Cookies. Was sich Mythos über dich merkt, siehst du jederzeit unter „Erinnerungen“ und kannst es dort löschen." },
  { q: "Welche Apps kann ich verbinden?", a: `Aktuell ${CONNECTOR_CATALOG.length} offizielle Connectoren, z. B. Notion, GitHub, Canva, Jira, Linear, Stripe und Supabase. Eigene MCP-Server lassen sich ebenfalls hinzufügen.` },
  { q: "Gibt es Mythos auch als App?", a: "Ja: Mythos Code für Windows und als CLI, eine iPhone-App und eine Browser-Erweiterung. Alles findest du unter Downloads." },
  { q: "Was hat Mythos mit Minecraft zu tun?", a: "Mythos kommt vom Team hinter dem Minecraft-Server mythoscraft.online. Mythos beantwortet Server-Fragen, baut Plugins, Modelle und Texturen." },
];

/** Blendet Inhalte beim Scrollen weich ein (respektiert „Bewegung reduzieren“ über CSS). */
function Reveal({ children, className, delay = 0, as: Tag = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "li" }) {
  const ref = useRef<HTMLDivElement & HTMLLIElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setShown(true); return; }
    const io = new IntersectionObserver((entries) => { if (entries.some(e => e.isIntersecting)) { setShown(true); io.disconnect(); } }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={cn("reveal", shown && "reveal-in", className)} style={{ transitionDelay: `${delay}ms` }}>{children}</Tag>;
}

function SectionTitle({ kicker, title, text }: { kicker: string; title: ReactNode; text?: string }) {
  return (
    <Reveal className="mx-auto mb-12 max-w-2xl text-center">
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary [color:color-mix(in_srgb,hsl(var(--primary))_82%,hsl(var(--foreground)))]">{kicker}</p>
      <h2 className="font-serif-instrument text-4xl tracking-tight sm:text-5xl">{title}</h2>
      {text && <p className="mt-4 text-muted-foreground">{text}</p>}
    </Reveal>
  );
}

const Landing = () => {
  const nav = useNavigate();
  const { user, profile } = useAuth();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (user && profile?.start_in_chat) nav("/app", { replace: true }); }, [user, profile?.start_in_chat, nav]);
  useEffect(() => { document.title = "Mythos AI – Bau alles, was du dir vorstellst"; }, []);
  // Links wie /#preise von anderen Seiten: nach dem Laden zum Abschnitt springen.
  const { hash } = useLocation();
  useEffect(() => { if (hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 50); }, [hash]);

  const start = (text = q.trim()) => {
    // Ohne Konto: Frage sofort im Gast-Modus beantworten statt erst zur Registrierung zu schicken.
    if (!user) { nav(text ? `/try?q=${encodeURIComponent(text)}` : "/auth?mode=signup"); return; }
    nav(text ? `/app?q=${encodeURIComponent(text)}` : "/app");
  };
  const families = MODEL_FAMILIES.filter(f => f.kind === "chat" || f.kind === "code");

  return (
    <div className="observe bg-background text-foreground min-h-[100dvh] overflow-x-hidden selection:bg-primary/30">
      {/* ===== Hero ===== */}
      <section className="relative flex min-h-[100svh] flex-col overflow-hidden">
        <HeroVideo />

        <nav className="relative z-20 px-4 py-6 sm:px-6" aria-label="Hauptnavigation">
          <div className="liquid-glass mx-auto flex max-w-5xl items-center justify-between rounded-full py-1.5 pl-5 pr-1.5 sm:pl-6">
            <div className="flex items-center gap-2">
              <Link to="/" className="flex items-center gap-2" aria-label="Mythos AI Startseite">
                <LogoMark size="sm" className="h-6 w-6" />
                <span className="text-lg font-semibold tracking-tight">Mythos AI</span>
              </Link>
              <div className="ml-8 hidden gap-7 md:flex">
                <a href="#funktionen" className="text-sm font-medium text-foreground/80 transition-colors hover:text-foreground">Funktionen</a>
                <a href="#preise" className="text-sm font-medium text-foreground/80 transition-colors hover:text-foreground">Preise</a>
                <Link to="/downloads" className="text-sm font-medium text-foreground/80 transition-colors hover:text-foreground">Downloads</Link>
                <Link to="/docs" className="text-sm font-medium text-foreground/80 transition-colors hover:text-foreground">API</Link>
              </div>
            </div>
            <div className="flex items-center gap-3 sm:gap-4">
              {!user && <Link to="/auth" className="whitespace-nowrap px-1 text-sm font-medium text-foreground">Anmelden</Link>}
              <button type="button" onClick={() => nav(user ? "/app" : "/auth?mode=signup")} className="whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-transform hover:scale-[1.03] sm:px-5">
                {user ? "Zum Chat" : <><span className="sm:hidden">Starten</span><span className="hidden sm:inline">Kostenlos starten</span></>}
              </button>
            </div>
          </div>
        </nav>

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-24 pt-6 text-center">
          <p className="liquid-glass mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs text-foreground/80">
            <CloudSun className="h-3.5 w-3.5 text-primary" aria-hidden /> Neu: Live-Wetter und {CONNECTOR_CATALOG.length} Connectoren
          </p>
          <h1 className="mb-5 font-serif-instrument text-5xl tracking-tight sm:text-6xl md:text-7xl lg:text-8xl md:whitespace-nowrap">
            Bau alles, was du <em className="italic text-primary">dir vorstellst</em>
          </h1>
          <p className="mb-10 max-w-xl text-base leading-relaxed text-foreground/70">
            Code, Grafiken, Musik, Videos und Antworten mit Live-Daten – eine deutsche KI, die dranbleibt, bis es fertig ist.
          </p>
          <form className="w-full max-w-xl" onSubmit={(e) => { e.preventDefault(); start(); }}>
            <div className="liquid-glass flex items-center gap-3 rounded-full py-1.5 pl-6 pr-1.5 focus-within:ring-2 focus-within:ring-primary/50">
              <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Frag Mythos irgendwas …" aria-label="Deine Frage an Mythos"
                className="min-w-0 flex-1 border-none bg-transparent text-sm text-foreground outline-none placeholder:text-foreground/60 sm:text-base" />
              <button type="submit" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-transform duration-300 hover:scale-105 sm:px-6">
                Loslegen <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </form>
          <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2" aria-label="Beispiele">
            {EXAMPLES.slice(0, 3).map(e => (
              <button key={e} type="button" onClick={() => { setQ(e); inputRef.current?.focus(); }}
                className="rounded-full border border-border/70 bg-background/40 px-3.5 py-1.5 text-xs text-foreground/75 backdrop-blur transition-colors hover:border-primary/60 hover:text-foreground">
                {e}
              </button>
            ))}
          </div>
          <p className="mt-6 text-xs text-foreground/70">Ohne Anmeldung testen · Kostenlos · Made in Germany</p>
        </div>

        <a href="#funktionen" aria-label="Weiter nach unten" className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 text-foreground/50 transition-colors hover:text-foreground">
          <ChevronDown className="h-6 w-6 animate-bounce motion-reduce:animate-none" />
        </a>
      </section>

      {/* ===== Funktionen ===== */}
      <section id="funktionen" className="relative scroll-mt-8 px-6 py-24 sm:py-32">
        <SectionTitle kicker="Funktionen" title={<>Eine KI für <em className="italic">alles</em></>} text="Statt zehn Tools: ein Chat, der schreibt, programmiert, zeichnet, komponiert, recherchiert und telefoniert." />
        <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 80}>
              <article className="group h-full rounded-3xl border border-border bg-card/60 p-6 backdrop-blur transition-colors hover:border-primary/50">
                <div className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-primary/15 text-primary transition-transform group-hover:scale-110">
                  <f.icon className="h-5 w-5" aria-hidden />
                </div>
                <h3 className="mb-1.5 text-lg font-semibold">{f.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ===== So funktioniert's ===== */}
      <section className="border-y border-border bg-card/30 px-6 py-24 sm:py-32">
        <SectionTitle kicker="So einfach" title={<>In drei Schritten <em className="italic">fertig</em></>} />
        <ol className="mx-auto grid max-w-5xl gap-8 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.n} delay={i * 100} className="relative text-center md:text-left">
              <span className="mb-4 inline-grid h-12 w-12 place-items-center rounded-full border border-primary/40 font-serif-instrument text-2xl text-primary">{s.n}</span>
              <h3 className="mb-2 text-lg font-semibold">{s.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* ===== Modelle ===== */}
      <section className="px-6 py-24 sm:py-32">
        <SectionTitle kicker="Modelle" title={<>Das passende Modell für <em className="italic">jede Aufgabe</em></>} text="Von blitzschnell bis maximal gründlich – und du entscheidest, wie viel Aufwand Mythos treibt." />
        <div className="mx-auto grid max-w-6xl gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {families.map((f, i) => (
            <Reveal key={f.id} delay={i * 60}>
              <div className="flex h-full flex-col rounded-2xl border border-border bg-card/60 p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{f.kind === "code" ? "Code" : "Chat"}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", f.minTier === "free" ? "bg-secondary text-secondary-foreground" : "bg-primary/15 text-foreground")}>
                    {f.minTier === "free" ? "Free" : f.minTier === "light" ? "Light" : "Pro"}
                  </span>
                </div>
                <h3 className="font-semibold">{familyLabel(f)}</h3>
                <p className="mt-1 flex-1 text-sm text-muted-foreground">{f.desc}</p>
                <div className="mt-4 space-y-1.5">
                  {([["Tempo", f.scores.speed], ["Köpfchen", f.scores.smart], ["Code", f.scores.code]] as const).map(([k, v]) => (
                    <div key={k} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="w-14">{k}</span>
                      <span role="img" className="flex flex-1 gap-0.5" aria-label={`${k}: ${v} von 5`}>
                        {Array.from({ length: 5 }, (_, n) => <span key={n} className={cn("h-1.5 flex-1 rounded-full", n < v ? "bg-primary" : "bg-muted")} />)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ===== Preise ===== */}
      <section id="preise" className="scroll-mt-8 border-y border-border bg-card/30 px-6 py-24 sm:py-32">
        <SectionTitle kicker="Preise" title={<>Fair und <em className="italic">günstig</em></>} text="Starte kostenlos. Upgraden kannst du jederzeit." />
        <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-3">
          {(["free", "light", "pro"] as Tier[]).map((t, i) => {
            const plan = TIER_LIMITS[t];
            const best = t === "pro";
            const [price, per] = plan.priceLabel.split("/");
            return (
              <Reveal key={t} delay={i * 90}>
                <div className={cn("relative flex h-full flex-col rounded-3xl border bg-card p-7", best ? "border-primary shadow-lg shadow-primary/10" : "border-border")}>
                  {best && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">Beliebt</span>}
                  <h3 className="text-lg font-semibold">{plan.label}</h3>
                  <p className="mt-3"><span className="font-serif-instrument text-5xl">{price.trim()}</span>{per && <span className="text-sm text-muted-foreground"> / {per}</span>}</p>
                  <ul className="mb-7 mt-6 flex-1 space-y-2.5 text-sm">
                    {PLAN_FEATURES[t].map(x => (
                      <li key={x} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />{x}</li>
                    ))}
                  </ul>
                  <button type="button" onClick={() => nav(user ? (t === "free" ? "/app" : "/settings/tarif") : `/auth?mode=signup${t === "free" ? "" : "&next=%2Fsettings%2Ftarif"}`)}
                    className={cn("w-full rounded-full py-2.5 text-sm font-medium transition-transform hover:scale-[1.02]", best ? "bg-primary text-primary-foreground" : "border border-border bg-background hover:border-primary/60")}>
                    {t === "free" ? "Kostenlos starten" : `${plan.label} wählen`}
                  </button>
                </div>
              </Reveal>
            );
          })}
        </div>
        <p className="mx-auto mt-6 max-w-xl text-center text-xs text-muted-foreground">Für alle Pläne gelten faire Token-Limits pro Stunde, Woche und Monat. Eine laufende Aufgabe wird trotzdem immer fertig.</p>
      </section>

      {/* ===== Überall dabei ===== */}
      <section className="px-6 py-24 sm:py-32">
        <SectionTitle kicker="Überall dabei" title={<>Im Browser, auf dem PC und <em className="italic">unterwegs</em></>} />
        <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Globe, title: "Web", text: "Direkt im Browser, ohne Installation.", to: "/auth?mode=signup" },
            { icon: AppWindow, title: "Mythos Code", text: "Coding-Agent als Windows-App.", to: "/downloads" },
            { icon: Terminal, title: "CLI", text: "Mythos im Terminal, per npm.", to: "/downloads" },
            { icon: Zap, title: "Browser-Erweiterung", text: "Mythos steuert deinen Browser.", to: "/downloads" },
          ].map((x, i) => (
            <Reveal key={x.title} delay={i * 70}>
              <Link to={x.to} className="group flex h-full flex-col rounded-2xl border border-border bg-card/60 p-5 transition-colors hover:border-primary/50">
                <x.icon className="mb-3 h-5 w-5 text-primary" aria-hidden />
                <span className="font-semibold">{x.title}</span>
                <span className="mt-1 flex-1 text-sm text-muted-foreground">{x.text}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs text-primary">Ansehen <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ===== FAQ ===== */}
      <section className="border-t border-border px-6 py-24 sm:py-32">
        <SectionTitle kicker="Fragen" title={<>Gut zu <em className="italic">wissen</em></>} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org", "@type": "FAQPage",
          mainEntity: FAQ.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        }).replace(/</g, "\\u003c") }} />
        <div className="mx-auto max-w-3xl divide-y divide-border rounded-3xl border border-border bg-card/60">
          {FAQ.map((f, i) => {
            const isOpen = open === i;
            return (
              <div key={f.q}>
                <h3>
                  <button type="button" aria-expanded={isOpen} aria-controls={`faq-${i}`} onClick={() => setOpen(isOpen ? null : i)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-medium transition-colors hover:text-primary">
                    {f.q}
                    <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", isOpen && "rotate-180")} aria-hidden />
                  </button>
                </h3>
                <div id={`faq-${i}`} role="region" hidden={!isOpen} className="px-6 pb-5 text-sm leading-relaxed text-muted-foreground">{f.a}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===== Abschluss ===== */}
      <section className="relative overflow-hidden px-6 py-24 text-center sm:py-32">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[360px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-[110px]" />
        <Reveal className="relative">
          <h2 className="mx-auto max-w-3xl font-serif-instrument text-5xl tracking-tight sm:text-6xl">Was baust du <em className="italic text-primary">heute</em>?</h2>
          <p className="mx-auto mt-4 max-w-md text-foreground/75">Ein Konto, kostenlos, in einer Minute erstellt.</p>
          <button type="button" onClick={() => start()} className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 font-medium text-primary-foreground transition-transform hover:scale-105">
            Jetzt kostenlos starten <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </Reveal>
      </section>

      {/* ===== Fußzeile ===== */}
      <footer className="border-t border-border px-6 py-12 text-sm">
        <div className="mx-auto grid max-w-6xl gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2"><LogoMark size="sm" className="h-6 w-6" /><span className="font-semibold">Mythos AI</span></div>
            <p className="mt-3 max-w-xs text-muted-foreground">Die KI vom Team hinter mythoscraft.online.</p>
            <div className="mt-4 flex gap-2">
              {[
                { href: "https://www.youtube.com/@MinePro641", icon: Youtube, label: "YouTube" },
                { href: "https://mythoscraft.online", icon: Globe, label: "Mythoscraft" },
                { href: "/mc", icon: MessageCircle, label: "Minecraft-Support" },
              ].map(({ href, icon: Icon, label }) => (
                <a key={label} href={href} title={label} aria-label={label} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer"
                  className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground">
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
          {[
            { title: "Produkt", links: [["#funktionen", "Funktionen"], ["#preise", "Preise"], ["/galerie", "Galerie"], ["/try", "Ohne Konto testen"]] },
            { title: "Für Entwickler", links: [["/docs", "API-Doku"], ["/downloads", "Downloads"], ["/code", "Mythos Code"]] },
            { title: "Rechtliches", links: [["/impressum", "Impressum"], ["/datenschutz", "Datenschutz"], ["/nutzungsbedingungen", "AGB"], ["/cookie", "Cookies"], ["/ki-regeln", "KI-Regeln"]] },
          ].map(col => (
            <nav key={col.title} aria-label={col.title}>
              <h3 className="mb-3 font-medium">{col.title}</h3>
              <ul className="space-y-2 text-muted-foreground">
                {col.links.map(([to, label]) => (
                  <li key={to}>{to.startsWith("#") ? <a href={to} className="hover:text-foreground">{label}</a> : <Link to={to} className="hover:text-foreground">{label}</Link>}</li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mx-auto mt-10 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Mythoscraft</span>
          <span className="inline-flex items-center gap-1.5"><Shield className="h-3.5 w-3.5" aria-hidden /> Kein Tracking, keine Werbe-Cookies</span>
          <Link to="/downloads" className="inline-flex items-center gap-1.5 hover:text-foreground"><Download className="h-3.5 w-3.5" aria-hidden /> Apps herunterladen</Link>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
