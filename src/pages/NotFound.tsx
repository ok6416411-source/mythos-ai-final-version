import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Download, Home, MessageSquare } from "lucide-react";
import Logo from "@/components/Logo";

const LINKS = [
  { to: "/", icon: Home, label: "Startseite", text: "Zurück zum Anfang" },
  { to: "/app", icon: MessageSquare, label: "Chat", text: "Direkt mit Mythos loslegen" },
  { to: "/downloads", icon: Download, label: "Downloads", text: "Apps, CLI und Erweiterung" },
];

const NotFound = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = "Seite nicht gefunden – Mythos AI";
    // Eine SPA liefert für jede Adresse 200: Suchmaschinen sollen 404-Seiten trotzdem nicht aufnehmen.
    const robots = document.createElement("meta");
    robots.name = "robots"; robots.content = "noindex";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);
  // Oft ist die Seite neu und nur der Offline-Speicher alt: einmal nach einer neuen Version suchen und neu laden.
  useEffect(() => {
    const key = "mythos.404-update:" + pathname;
    if (sessionStorage.getItem(key)) return;
    navigator.serviceWorker?.getRegistration().then(async (reg) => {
      if (!reg) return;
      await reg.update().catch(() => {});
      const next = reg.waiting || reg.installing;
      if (!next) return;
      sessionStorage.setItem(key, "1");
      next.postMessage({ type: "SKIP_WAITING" });
      setTimeout(() => window.location.reload(), 900);
    }).catch(() => {});
  }, [pathname]);
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center px-4 py-16 text-center">
      <Logo size="lg" />
      <p className="mt-10 font-serif-instrument text-8xl leading-none text-primary sm:text-9xl" aria-hidden>404</p>
      <h1 className="mt-4 text-2xl font-semibold">Diese Dimension existiert nicht</h1>
      <p className="mt-2 max-w-md text-muted-foreground">
        Unter <code className="rounded bg-muted px-1.5 py-0.5 text-sm text-foreground">{pathname}</code> gibt es keine Seite. Vielleicht hilft dir eines davon weiter:
      </p>
      <nav className="mt-8 grid w-full max-w-2xl gap-3 sm:grid-cols-3" aria-label="Vorschläge">
        {LINKS.map(l => (
          <Link key={l.to} to={l.to} className="group rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/60">
            <l.icon className="mb-2 h-5 w-5 text-primary" aria-hidden />
            <span className="block font-medium">{l.label}</span>
            <span className="block text-sm text-muted-foreground">{l.text}</span>
          </Link>
        ))}
      </nav>
      <button type="button" onClick={() => window.history.length > 1 ? window.history.back() : (window.location.href = "/")}
        className="mt-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Eine Seite zurück
      </button>
    </main>
  );
};
export default NotFound;
