import { useState, type ComponentType } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import Logo from "./Logo";
import MinecraftAvatar from "./MinecraftAvatar";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import {
  BookOpen, ChevronDown, Code2, Compass, Download, Globe, Image as ImageIcon, Key, LogOut, Menu, MessageSquare, Settings2,
  Shield, Sparkles, Tag, Users, Wand2,
} from "lucide-react";

const DISCORD_URL = "https://discord.gg/MewpPph3aw";

type Item = { to: string; label: string; icon: ComponentType<{ className?: string }>; external?: boolean };

const GUEST: Item[] = [
  { to: "/#funktionen", label: "Funktionen", icon: Sparkles },
  { to: "/#preise", label: "Preise", icon: Tag },
  { to: "/downloads", label: "Downloads", icon: Download },
  { to: "/galerie", label: "Galerie", icon: ImageIcon },
  { to: "/docs", label: "API", icon: BookOpen },
];

const MEMBER: Item[] = [
  { to: "/app", label: "Chat", icon: MessageSquare },
  { to: "/create", label: "Erstellen", icon: Wand2 },
  { to: "/build", label: "Coding", icon: Code2 },
  { to: "/raeume", label: "Räume", icon: Users },
  { to: "/entdecken", label: "Entdecken", icon: Compass },
  { to: "/downloads", label: "Downloads", icon: Download },
];

const MORE: Item[] = [
  { to: "/browser", label: "Browser-Agent", icon: Globe },
  { to: "/docs", label: "API-Doku", icon: BookOpen },
  { to: "/dashboard", label: "Dashboard & API-Schlüssel", icon: Key },
  { to: DISCORD_URL, label: "Discord", icon: MessageSquare, external: true },
];

/** Obere Leiste für Unterseiten: deutsch, mit aktivem Eintrag, auf dem Handy als Seitenmenü. */
const TopNav = () => {
  const { user, isAdmin, profile, signOut } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  const displayName = profile?.display_name || user?.email?.split("@")?.[0] || "Konto";
  const items = user ? MEMBER : GUEST;
  const more = user ? [...MORE, ...(isAdmin ? [{ to: "/admin", label: "Admin", icon: Shield }] : [])] : [{ to: DISCORD_URL, label: "Discord", icon: MessageSquare, external: true }];
  const active = (to: string) => !to.includes("#") && (pathname === to || (to !== "/" && pathname.startsWith(to + "/")));

  const linkFor = (it: Item, cls: string, onClick?: () => void) => it.external
    ? <a key={it.to} href={it.to} target="_blank" rel="noopener noreferrer" className={cls} onClick={onClick}><it.icon className="h-4 w-4" />{it.label}</a>
    : <Link key={it.to} to={it.to} className={cls} onClick={onClick} aria-current={active(it.to) ? "page" : undefined}><it.icon className="h-4 w-4" />{it.label}</Link>;

  return (
    <header className="sticky top-0 z-40 glass border-b border-glass-border pt-[max(env(safe-area-inset-top),0px)]">
      <div className="container flex h-14 items-center justify-between gap-2 sm:h-16">
        <Link to="/" className="shrink-0" aria-label="Mythos AI Startseite"><Logo size="sm" /></Link>

        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Hauptnavigation">
          {items.map(it => linkFor(it, cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
            active(it.to) ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
            // Auf mittleren Bildschirmen wird die Leiste sonst zu voll.
            user && (it.to === "/entdecken" || it.to === "/raeume") && "hidden lg:inline-flex",
          )))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="rounded-full text-muted-foreground">Mehr <ChevronDown className="ml-1 h-3.5 w-3.5" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-strong w-60">
              {user && (
                <>
                  {MEMBER.filter(it => it.to === "/entdecken" || it.to === "/raeume").map(it => (
                    <DropdownMenuItem key={it.to} asChild className="lg:hidden">
                      <Link to={it.to}><it.icon className="mr-2 h-4 w-4" />{it.label}</Link>
                    </DropdownMenuItem>
                  ))}
                </>
              )}
              {more.map(it => (
                <DropdownMenuItem key={it.to} asChild>
                  {it.external
                    ? <a href={it.to} target="_blank" rel="noopener noreferrer"><it.icon className="mr-2 h-4 w-4" />{it.label}</a>
                    : <Link to={it.to}><it.icon className="mr-2 h-4 w-4" />{it.label}</Link>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Konto-Menü" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-secondary/50 sm:pr-3">
                  <MinecraftAvatar username={profile?.mc_username} fallback={displayName} size={32} />
                  <span className="hidden max-w-[120px] truncate text-sm font-medium sm:inline">{profile?.mc_username || displayName}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="glass-strong w-60">
                <DropdownMenuLabel className="flex items-center gap-2">
                  <MinecraftAvatar username={profile?.mc_username} fallback={displayName} size={36} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{displayName}</div>
                    <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => nav("/dashboard")}><Key className="mr-2 h-4 w-4" /> Dashboard & API-Schlüssel</DropdownMenuItem>
                <DropdownMenuItem onClick={() => nav("/settings")}><Settings2 className="mr-2 h-4 w-4" /> Einstellungen</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await signOut(); nav("/"); }}><LogOut className="mr-2 h-4 w-4" /> Abmelden</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm"><Link to="/auth">Anmelden</Link></Button>
              <Button asChild size="sm" className="hidden bg-gradient-primary text-primary-foreground hover:opacity-90 sm:inline-flex">
                <Link to="/auth?mode=signup">Kostenlos starten</Link>
              </Button>
            </>
          )}

          {/* Handy: Seitenmenü */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9 md:hidden" aria-label="Menü öffnen">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="glass-strong w-[280px] p-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-[max(env(safe-area-inset-top),1rem)]">
              <SheetTitle className="sr-only">Menü</SheetTitle>
              <nav className="mt-8 flex flex-col gap-1" aria-label="Menü">
                {[...items, ...more].map(it => linkFor(it, cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active(it.to) ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                ), () => setOpen(false)))}
              </nav>
              {!user && (
                <Button asChild className="mt-6 w-full bg-gradient-primary text-primary-foreground">
                  <Link to="/auth?mode=signup" onClick={() => setOpen(false)}>Kostenlos starten</Link>
                </Button>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
};

export default TopNav;
