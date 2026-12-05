import { Link } from "react-router-dom";
import { Key, User as UserIcon, Brain, Drama, Crown, Gamepad2, Bot, Users, BarChart3, Server, Ticket, Shield, ArrowLeft } from "lucide-react";
import ColorThemePicker from "@/components/ColorThemePicker";
import { useAuth } from "@/hooks/useAuth";

const LINKS = [
  { to: "/dashboard", icon: Key, label: "Dashboard & API-Keys" },
  { to: "/dashboard?tab=profile", icon: UserIcon, label: "Profil & Skin" },
  { to: "/memories", icon: Brain, label: "Memories" },
  { to: "/personas", icon: Drama, label: "Personas" },
  { to: "/twin", icon: Crown, label: "AI Twin" },
  { to: "/games", icon: Gamepad2, label: "Game Coder" },
  { to: "/agents", icon: Bot, label: "Auto-Agents" },
  { to: "/raeume", icon: Users, label: "Gemeinsame Räume" },
  { to: "/analytics", icon: BarChart3, label: "Analytics" },
  { to: "/mc-servers", icon: Server, label: "Minecraft-Server" },
  { to: "/redeem", icon: Ticket, label: "Boost Code einlösen" },
];

export default function Settings() {
  const { isAdmin } = useAuth();
  const links = isAdmin ? [...LINKS, { to: "/admin", icon: Shield, label: "Admin" }] : LINKS;
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <div className="mx-auto max-w-2xl px-5 py-8">
        <Link to="/app" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Zurück zum Chat</Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Einstellungen</h1>
        <section className="mt-8 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-medium">Farbthema</h2>
          <p className="text-sm text-muted-foreground mb-4">Gilt für die ganze Website.</p>
          <ColorThemePicker className="gap-3 [&>button]:h-9 [&>button]:w-9" />
        </section>
        <section className="mt-6 rounded-2xl border border-border bg-card p-2">
          {links.map(l => (
            <Link key={l.to} to={l.to} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm hover:bg-secondary">
              <l.icon className="h-4 w-4 text-primary" /> {l.label}
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
