import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquare, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { kit } from "@/lib/mythosKit";
import TopNav from "@/components/TopNav";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

type Task = { id: string; title: string; prompt: string; schedule_at: string; recurrence: string; status: string; last_run_at: string | null; last_result: string | null };

/** Routinen: angelegt werden sie im Chat, hier sieht man sie, pausiert oder löscht sie. */
export default function Agents() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[] | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("agent_tasks").select("*").order("schedule_at", { ascending: true });
    if (error) toast.error("Routinen konnten nicht geladen werden");
    setTasks((data ?? []) as Task[]);
  }, []);
  useEffect(() => { if (user) void load(); }, [user, load]);

  const remove = async (t: Task) => {
    if (!confirm(`„${t.title}“ löschen?`)) return;
    const { error } = await supabase.from("agent_tasks").delete().eq("id", t.id);
    if (error) toast.error("Löschen hat nicht geklappt");
    void load();
  };
  const pause = async (t: Task, on: boolean) => {
    // Beim Einschalten zählt der nächste Termin, nicht der verpasste.
    const at = new Date(t.schedule_at);
    while (on && at.getTime() < Date.now()) {
      if (t.recurrence === "monthly") at.setMonth(at.getMonth() + 1); else at.setDate(at.getDate() + (t.recurrence === "weekly" ? 7 : 1));
      if (t.recurrence === "weekdays" && (at.getDay() === 0 || at.getDay() === 6)) at.setDate(at.getDate() + (at.getDay() === 6 ? 2 : 1));
    }
    const { error } = await supabase.from("agent_tasks").update({ status: on ? "pending" : "paused", schedule_at: at.toISOString() }).eq("id", t.id);
    if (error) toast.error("Das hat nicht geklappt");
    void load();
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="container max-w-2xl py-8">
        <h1 className="text-2xl font-semibold">Routinen</h1>
        <p className="mt-1 text-sm text-muted-foreground">Aufgaben, die Mythos regelmäßig von selbst erledigt. Jedes Ergebnis kommt als neuer Chat.</p>

        <div className="mt-6 space-y-2">
          {tasks?.map(t => {
            const over = t.status === "done" || t.status === "failed";
            return (
              <div key={t.id} className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{t.title}</div>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {t.status === "paused" ? "Pausiert" : t.status === "done" ? "Erledigt" : t.status === "failed" ? "Hat nicht geklappt" : kit.routineWhen(t).replace(/^./, c => c.toUpperCase())}
                  </p>
                  <p className="mt-2 line-clamp-3 text-sm">{t.prompt}</p>
                  {t.last_run_at && <p className="mt-2 text-xs text-muted-foreground">Zuletzt {new Date(t.last_run_at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}{/^Hat gerade nicht/.test(t.last_result || "") ? ": " + t.last_result : ""}</p>}
                </div>
                {!over && <Switch checked={t.status !== "paused"} onCheckedChange={on => void pause(t, on)} aria-label={`${t.title} an oder aus`} />}
                <Button size="icon" variant="ghost" className="-my-1.5 h-9 w-9" onClick={() => void remove(t)} aria-label={`${t.title} löschen`}><Trash2 className="h-4 w-4" /></Button>
              </div>
            );
          })}
          {tasks?.length === 0 && (
            <div className="rounded-xl border border-border bg-card p-6 text-center">
              <p className="font-medium">Noch keine Routinen</p>
              <p className="mt-1 text-sm text-muted-foreground">Sag Mythos im Chat, was es regelmäßig machen soll, zum Beispiel: „Schick mir jeden Morgen um 7 die wichtigsten Nachrichten“.</p>
            </div>
          )}
        </div>
        <Button asChild className="mt-5"><Link to="/app"><MessageSquare className="mr-2 h-4 w-4" />Neue Routine im Chat</Link></Button>
      </main>
    </div>
  );
}
