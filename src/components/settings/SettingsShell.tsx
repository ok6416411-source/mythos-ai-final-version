import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, ChevronRight, type LucideIcon } from "lucide-react";

export type ShellSection = { id: string; label: string; icon: LucideIcon; group: string; href?: string };

/**
 * Gemeinsamer Rahmen für Einstellungen und Admin: links eine feste Seitenleiste mit Gruppen,
 * auf dem Handy eine waagerechte Leiste zum Wischen. Jeder Abschnitt hat seine eigene Adresse.
 */
export default function SettingsShell({ title, back, sections, active, basePath, children }: {
  title: string;
  back: { to: string; label: string };
  sections: ShellSection[];
  active: string;
  basePath: string;
  children: ReactNode;
}) {
  const groups = [...new Set(sections.map(s => s.group))];
  const hrefOf = (s: ShellSection) => s.href ?? `${basePath}/${s.id}`;
  const isActive = (s: ShellSection) => !s.href && s.id === active;
  // Handy: aktiven Abschnitt in der Wischleiste sichtbar machen.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const box = bar.current;
    if (el && box) box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-[max(env(safe-area-inset-top),1.5rem)] pb-16">
        <Link to={back.to} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {back.label}
        </Link>
        <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight">{title}</h1>

        {/* Handy: Abschnitte als wischbare Leiste */}
        <nav aria-label={title} className="md:hidden sticky top-0 z-20 -mx-4 mt-4 border-b border-border bg-background/95 px-4 backdrop-blur">
          <div ref={bar} className="relative flex gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sections.map(s => (
              <Link
                key={s.id}
                to={hrefOf(s)}
                aria-current={isActive(s) ? "page" : undefined}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors ${isActive(s) ? "bg-foreground text-background" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
              >
                <s.icon className="h-3.5 w-3.5" aria-hidden />{s.label}
              </Link>
            ))}
          </div>
        </nav>

        <div className="mt-6 md:mt-8 md:grid md:grid-cols-[210px_minmax(0,1fr)] md:gap-10">
          {/* Desktop: Seitenleiste */}
          <nav aria-label={title} className="hidden md:block">
            <div className="sticky top-8 space-y-5">
              {groups.map(g => (
                <div key={g}>
                  <div className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">{g}</div>
                  <div className="space-y-0.5">
                    {sections.filter(s => s.group === g).map(s => (
                      <Link
                        key={s.id}
                        to={hrefOf(s)}
                        aria-current={isActive(s) ? "page" : undefined}
                        className={`group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${isActive(s) ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"}`}
                      >
                        <s.icon className={`h-4 w-4 shrink-0 ${isActive(s) ? "text-primary" : ""}`} aria-hidden />
                        <span className="flex-1 truncate">{s.label}</span>
                        {s.href && <ArrowUpRight className="h-3.5 w-3.5 opacity-50" aria-hidden />}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </nav>

          <main className="min-w-0 space-y-6">{children}</main>
        </div>
      </div>
    </div>
  );
}

/** Überschrift eines Abschnitts. */
export const SectionHeader = ({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
    {action}
  </div>
);

/** Karte mit optionalem Titel. */
export const SettingsCard = ({ title, description, children, className = "" }: { title?: string; description?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`rounded-2xl bg-card [&.divide-y>*+*]:border-border/50 ${className}`}>
    {title && (
      <div className="px-5 pt-5">
        <h3 className="font-medium">{title}</h3>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
    )}
    {children}
  </section>
);

/** Eine Zeile mit Symbol, Text und Bedienelement rechts (Schalter, Knopf …). */
export const SettingsRow = ({ icon: Icon, title, description, htmlFor, children }: { icon?: LucideIcon; title: string; description?: ReactNode; htmlFor?: string; children?: ReactNode }) => (
  <div className="flex items-start gap-3.5 p-4 sm:p-5">
    {Icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-primary"><Icon className="h-[18px] w-[18px]" aria-hidden /></span>}
    <div className="min-w-0 flex-1">
      {htmlFor ? <label htmlFor={htmlFor} className="block font-medium leading-snug">{title}</label> : <div className="font-medium leading-snug">{title}</div>}
      {description && <div className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{description}</div>}
    </div>
    {children && <div className="shrink-0 self-center">{children}</div>}
  </div>
);

/** Liste von Verweisen zu anderen Seiten. */
export const LinkList = ({ links }: { links: { to: string; icon: LucideIcon; label: string; hint?: string }[] }) => (
  <div className="p-1.5">
    {links.map(l => (
      <Link key={l.to} to={l.to} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-secondary">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-primary/10 text-primary"><l.icon className="h-4 w-4" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block">{l.label}</span>
          {l.hint && <span className="block truncate text-xs text-muted-foreground">{l.hint}</span>}
        </span>
        <ChevronRight className="h-4 w-4 text-muted-foreground/60 transition-colors group-hover:text-foreground" aria-hidden />
      </Link>
    ))}
  </div>
);
