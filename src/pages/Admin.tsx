import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import SettingsShell, { SectionHeader, type ShellSection } from "@/components/settings/SettingsShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, Edit, Trash2, Users, Phone, Gift, Cloud, AudioLines, Gauge, BookOpen, Search, Settings2, Clapperboard, Plug, Activity, Bug } from "lucide-react";
import { toast } from "sonner";
import PhoneInbox from "@/components/PhoneInbox";
import RewardsAdmin from "@/components/RewardsAdmin";
import OffloadAdmin from "@/components/OffloadAdmin";
import ConnectorAppsAdmin from "@/components/ConnectorAppsAdmin";
import SystemStatusAdmin from "@/components/SystemStatusAdmin";
import ErrorReportsAdmin from "@/components/ErrorReportsAdmin";
import VoiceAdmin from "@/components/VoiceAdmin";
import VideoAdmin from "@/components/VideoAdmin";
import TokenLimitsAdmin, { MediaKeyAdmin } from "@/components/TokenLimitsAdmin";
import { SERVER_KNOWLEDGE, SERVER_KNOWLEDGE_VERSION } from "../../supabase/functions/_shared/serverKnowledge.ts";
import { CRAFT_ARTICLES, CRAFT_KNOWLEDGE_VERSION } from "../../supabase/functions/_shared/craftKnowledge.ts";

type Article = { id: string; title: string; category: string; body: string; is_published: boolean; created_at: string };
const SECTIONS: ShellSection[] = [
  { id: "posteingang", label: "Telefon-Posteingang", icon: Phone, group: "Support" },
  { id: "nutzer", label: "Nutzer & Rollen", icon: Users, group: "Nutzer" },
  { id: "abos", label: "Abos & Boost-Codes", icon: Gift, group: "Nutzer" },
  { id: "status", label: "Systemstatus", icon: Activity, group: "Betrieb" },
  { id: "fehler", label: "Fehlerberichte", icon: Bug, group: "Betrieb" },
  { id: "offload", label: "Offload Cloud", icon: Cloud, group: "KI & Backend" },
  { id: "connectoren", label: "Connector-Apps", icon: Plug, group: "KI & Backend" },
  { id: "stimme", label: "Mythos-Stimme", icon: AudioLines, group: "KI & Backend" },
  { id: "video", label: "Video-Export", icon: Clapperboard, group: "KI & Backend" },
  { id: "limits", label: "Limits & Medien-Keys", icon: Gauge, group: "KI & Backend" },
  { id: "wissen", label: "Wissensdatenbank", icon: BookOpen, group: "KI & Backend" },
  { id: "einstellungen", label: "Meine Einstellungen", icon: Settings2, group: "Konto", href: "/settings" },
];

type UserRow = { user_id: string; email: string; display_name: string | null; role?: string };

const Admin = () => {
  const { section = "posteingang" } = useParams();
  const [q, setQ] = useState("");
  const [articles, setArticles] = useState<Article[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [editing, setEditing] = useState<Article | null>(null);
  const [open, setOpen] = useState(false);

  const loadArticles = async () => {
    const { data } = await supabase.from("knowledge_articles").select("*").order("category").order("title");
    if (data) setArticles(data as any);
  };
  const loadUsers = async () => {
    const { data: profs } = await supabase.from("profiles").select("user_id,email,display_name");
    const { data: roles } = await supabase.from("user_roles").select("user_id,role");
    if (profs) {
      const merged = profs.map((p: any) => ({ ...p, role: roles?.find((r: any) => r.user_id === p.user_id)?.role || "user" }));
      setUsers(merged);
    }
  };
  useEffect(() => { loadArticles(); loadUsers(); }, []);

  const save = async (a: Partial<Article>) => {
    if (a.id) {
      await supabase.from("knowledge_articles").update({ title: a.title, category: a.category, body: a.body, is_published: a.is_published }).eq("id", a.id);
    } else {
      await supabase.from("knowledge_articles").insert({ title: a.title!, category: a.category!, body: a.body!, is_published: a.is_published ?? true });
    }
    setOpen(false); setEditing(null); loadArticles();
    toast.success("Gespeichert");
  };
  // Server-Wissen aus dem MythosCraft-Plugin in die Knowledge Base schreiben (aktualisiert vorhandene Plugin-Artikel).
  const importPluginKnowledge = async () => {
    const { data: existing } = await supabase.from("knowledge_articles").select("id,title,category").like("category", "plugin-%");
    let n = 0;
    for (const a of SERVER_KNOWLEDGE) {
      const hit = existing?.find((e: any) => e.title === a.title && e.category === a.category);
      const { error } = hit
        ? await supabase.from("knowledge_articles").update({ body: a.body, is_published: true }).eq("id", hit.id)
        : await supabase.from("knowledge_articles").insert({ title: a.title, category: a.category, body: a.body, is_published: true });
      if (!error) n++;
    }
    loadArticles();
    if (n === SERVER_KNOWLEDGE.length) toast.success(`${n} Plugin-Artikel eingespielt (${SERVER_KNOWLEDGE_VERSION})`);
    else toast.error(`Nur ${n}/${SERVER_KNOWLEDGE.length} Artikel gespeichert – Admin-Rechte?`);
  };
  // KI-Wissen (Arbeitsweise, Fähigkeiten, .bbmodel, Skins, Web, Plugins) einspielen. Danach im Admin bearbeitbar –
  // die Chat-Funktion nimmt dann den Text aus der Datenbank statt den aus dem Code.
  const importCraftKnowledge = async () => {
    const { data: existing } = await supabase.from("knowledge_articles").select("id,category").like("category", "ki-%");
    let n = 0;
    for (const a of CRAFT_ARTICLES) {
      const hit = existing?.find((e: { id: string; category: string }) => e.category === a.category);
      const { error } = hit
        ? await supabase.from("knowledge_articles").update({ title: a.title, body: a.body, is_published: true }).eq("id", hit.id)
        : await supabase.from("knowledge_articles").insert({ title: a.title, category: a.category, body: a.body, is_published: true });
      if (!error) n++;
    }
    loadArticles();
    if (n === CRAFT_ARTICLES.length) toast.success(`${n} KI-Wissens-Artikel eingespielt (${CRAFT_KNOWLEDGE_VERSION})`);
    else toast.error(`Nur ${n}/${CRAFT_ARTICLES.length} Artikel gespeichert – Admin-Rechte?`);
  };
  // Feedback → Regel: Vorschlag an den Artikel „ki-gelernt“ anhängen (gilt in allen Chats), Feedback löschen.
  const adoptRule = async (a: { id: string; body: string }) => {
    const rule = (/\*\*Regel-Vorschlag:\*\*\s*(.+)/.exec(a.body)?.[1] || "").trim();
    if (!rule || rule === "(keiner)") { toast.error("Kein Regel-Vorschlag – bitte Artikel bearbeiten."); return; }
    const { data: ex } = await supabase.from("knowledge_articles").select("id,body").eq("category", "ki-gelernt").maybeSingle();
    const { error } = ex
      ? await supabase.from("knowledge_articles").update({ body: `${ex.body}\n- ${rule}`, is_published: true }).eq("id", ex.id)
      : await supabase.from("knowledge_articles").insert({ title: "Gelernte Regeln (aus Feedback)", category: "ki-gelernt", is_published: true, body: `## Gelernte Regeln (aus Nutzer-Feedback)\n- ${rule}` });
    if (error) { toast.error(error.message); return; }
    await supabase.from("knowledge_articles").delete().eq("id", a.id);
    toast.success("Regel übernommen – gilt ab sofort in allen Chats");
    loadArticles();
  };
  const del = async (id: string) => { if (!confirm("Löschen?")) return; await supabase.from("knowledge_articles").delete().eq("id", id); loadArticles(); };

  const toggleAdmin = async (uid: string, isAdmin: boolean) => {
    if (isAdmin) await supabase.from("user_roles").delete().eq("user_id", uid).eq("role", "admin");
    else await supabase.from("user_roles").insert({ user_id: uid, role: "admin" });
    loadUsers();
    toast.success("Rolle aktualisiert");
  };

  if (!SECTIONS.some(x => x.id === section && !x.href)) return <Navigate to="/admin" replace />;
  const ql = q.trim().toLowerCase();
  const shownUsers = ql ? users.filter(u => `${u.email} ${u.display_name || ""}`.toLowerCase().includes(ql)) : users;

  return (
    <SettingsShell title="Admin" back={{ to: "/app", label: "Zurück zum Chat" }} sections={SECTIONS} active={section} basePath="/admin">
          {section === "status" && <><SectionHeader title="Systemstatus" description="Was auf dem Server wirklich läuft." /><SystemStatusAdmin /></>}
          {section === "fehler" && <><SectionHeader title="Fehlerberichte" description="Abstürze aus Website, iPhone-App und Mythos Code. Ohne Chat-Inhalte." /><ErrorReportsAdmin /></>}
          {section === "stimme" && <><SectionHeader title="Mythos-Stimme" description="Fish Audio für Vorlesen und Sprachmodus." /><VoiceAdmin /></>}
          {section === "video" && <><SectionHeader title="Video-Export" description="Animationen als MP4 über GitHub Actions." /><VideoAdmin /></>}
          {section === "connectoren" && <><SectionHeader title="Connector-Apps" description="Slack, Google, GitHub & Co. für alle Nutzer mit einem Klick." /><ConnectorAppsAdmin /></>}
          {section === "offload" && <><SectionHeader title="Offload Cloud" description="Zentraler KI-Anbieter für alle Clients." /><OffloadAdmin /></>}
          {section === "posteingang" && <><SectionHeader title="Telefon-Posteingang" /><PhoneInbox /></>}
          {section === "wissen" && <>
            <SectionHeader title="Wissensdatenbank" description={`${articles.length} Artikel · „ki-…“ gilt in allen Chats, der Rest im Support-Modus.`} />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={importCraftKnowledge} title="Arbeitsweise, Fähigkeiten, Blockbench, Skins & Animationen, Web, Plugins">
                KI-Wissen einspielen
              </Button>
              <Button variant="outline" onClick={importPluginKnowledge} title="Befehle, Ränge, Events, Kisten usw. aus dem Server-Plugin übernehmen">
                Plugin-Wissen einspielen
              </Button>
              <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
                <DialogTrigger asChild>
                  <Button onClick={() => setEditing({ id: "", title: "", category: "general", body: "", is_published: true } as Article)} className="bg-gradient-primary text-primary-foreground hover:opacity-90">
                    <Plus className="h-4 w-4 mr-1.5" />Neuer Artikel
                  </Button>
                </DialogTrigger>
                <DialogContent className="glass-strong max-w-2xl">
                  <DialogHeader><DialogTitle>{editing?.id ? "Artikel bearbeiten" : "Neuer Artikel"}</DialogTitle></DialogHeader>
                  {editing && (
                    <div className="space-y-3">
                      <div><Label>Titel</Label><Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="mt-1.5" /></div>
                      <div><Label>Kategorie</Label><Input value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className="mt-1.5" placeholder="rules, commands, plugins, faq..." /></div>
                      <div><Label>Inhalt (Markdown)</Label><Textarea value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} className="mt-1.5 min-h-[200px] font-mono text-sm" /></div>
                    </div>
                  )}
                  <DialogFooter>
                    <Button onClick={() => editing && save(editing)} disabled={!editing?.title?.trim()} className="bg-gradient-primary text-primary-foreground">Speichern</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
            <div className="rounded-2xl border border-border bg-card divide-y divide-border">
              {articles.map(a => (
                <div key={a.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium">{a.title}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-primary/20 text-primary">{a.category}</span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">{a.body}</p>
                  </div>
                  <div className="flex gap-1">
                    {a.category === "feedback" && (
                      <Button size="sm" variant="outline" onClick={() => adoptRule(a)} title="Regel-Vorschlag in „Gelernte Regeln“ übernehmen">Als Regel übernehmen</Button>
                    )}
                    <Button size="icon" variant="ghost" onClick={() => { setEditing(a); setOpen(true); }}><Edit className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => del(a.id)} className="hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              ))}
            </div>
          </>}

          {section === "nutzer" && <>
            <SectionHeader title="Nutzer & Rollen" description={users.length === 1 ? "1 Konto" : `${users.length} Konten`} />
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nach Name oder E-Mail suchen" aria-label="Nutzer suchen" className="pl-9" />
            </div>
            <div className="rounded-2xl border border-border bg-card divide-y divide-border">
              {shownUsers.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">Keine Treffer.</div>}
              {shownUsers.map(u => (
                <div key={u.user_id} className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <div className="font-medium text-sm">{u.display_name || u.email}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </div>
                  </div>
                  <Button size="sm" variant={u.role === "admin" ? "default" : "outline"} onClick={() => toggleAdmin(u.user_id, u.role === "admin")}>
                    {u.role === "admin" ? "Admin entfernen" : "Zum Admin machen"}
                  </Button>
                </div>
              ))}
            </div>
          </>}

          {section === "limits" && <><SectionHeader title="Limits & Medien-Keys" description="Token-Limits je Tarif und Schlüssel für Bild-, Video- und Audio-Anbieter." /><TokenLimitsAdmin /><MediaKeyAdmin /></>}
          {section === "abos" && <><SectionHeader title="Abos & Boost-Codes" /><RewardsAdmin /></>}
    </SettingsShell>
  );
};
export default Admin;
