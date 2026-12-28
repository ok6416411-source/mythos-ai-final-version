import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, BookOpen, Github, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { kit, type Skill } from "@/lib/mythosKit";
import { getSkills, onSkillsChange, saveSkills, setSkills } from "@/lib/userSkills";

const EMPTY = { name: "", description: "", text: "" };

/** Eigene Skills: schreiben, aus GitHub laden, ein- und ausschalten. Gilt fürs ganze Konto. */
export default function SkillsPanel() {
  const [list, setList] = useState<Skill[]>(getSkills);
  const [edit, setEdit] = useState<(typeof EMPTY & { id?: string; source?: string }) | null>(null);
  const [repo, setRepo] = useState<string | null>(null);
  const [found, setFound] = useState<Skill[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => onSkillsChange(() => setList(getSkills())), []);

  const load = async () => {
    setBusy(true); setErr(""); setFound([]);
    const r = await kit.githubSkills(repo || "");
    setBusy(false); setErr(r.error); setFound(r.skills);
    setPicked(new Set(r.skills.length === 1 ? [r.skills[0].id] : []));
  };
  const add = () => {
    const add = found.filter((s) => picked.has(s.id));
    const e = saveSkills(add);
    if (e) { setErr(e); return; }
    toast.success(add.length === 1 ? `Skill „${add[0].name}“ hinzugefügt` : `${add.length} Skills hinzugefügt`);
    setRepo(null); setFound([]);
  };
  const save = () => {
    if (!edit) return;
    const s = kit.parseSkill(kit.skillFile({ id: "", ...edit, name: edit.name.trim(), description: edit.description.trim() || edit.name.trim() }));
    if (!s || !edit.text.trim()) { setErr("Name und Anleitung fehlen noch."); return; }
    const e = saveSkills([{ ...s, ...(edit.source ? { source: edit.source } : {}) }], edit.id);
    if (e) { setErr(e); return; }
    toast.success(`Skill „${s.name}“ gespeichert`); setEdit(null); setErr("");
  };
  const back = (fn: () => void) => (
    <button type="button" onClick={() => { fn(); setErr(""); }} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Zurück</button>
  );

  if (edit) return (
    <div className="space-y-3">
      {back(() => setEdit(null))}
      <div className="space-y-1.5"><label htmlFor="sk-name" className="text-sm font-medium">Name</label>
        <Input id="sk-name" value={edit.name} maxLength={60} placeholder="Referate" onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
      <div className="space-y-1.5"><label htmlFor="sk-desc" className="text-sm font-medium">Wann soll Mythos ihn benutzen?</label>
        <Input id="sk-desc" value={edit.description} maxLength={400} placeholder="Wenn ich ein Referat oder eine Präsentation für die Schule brauche" onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
      <div className="space-y-1.5"><label htmlFor="sk-text" className="text-sm font-medium">Anleitung</label>
        <Textarea id="sk-text" value={edit.text} maxLength={kit.SKILL_MAX} rows={10} className="text-sm" placeholder={"1. Frag nach Thema und Dauer.\n2. Erst eine Gliederung, dann der Text.\n3. Am Ende drei mögliche Fragen der Klasse."} onChange={(e) => setEdit({ ...edit, text: e.target.value })} /></div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <Button onClick={save} className="w-full">Speichern</Button>
    </div>
  );

  if (repo !== null) return (
    <div className="space-y-3">
      {back(() => { setRepo(null); setFound([]); })}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <Input autoFocus aria-label="GitHub-Repo" value={repo} placeholder="github.com/name/repo" onChange={(e) => setRepo(e.target.value)} />
        <Button type="submit" disabled={busy || !repo.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Suchen"}</Button>
      </form>
      <p className="text-xs text-muted-foreground">Ein öffentliches Repo, ein Ordner darin oder eine SKILL.md. Ein Skill ist eine Anleitung, der Mythos folgt: Lade nur, was du kennst, und lies vorher hinein.</p>
      {err && <p className="text-sm text-destructive">{err}</p>}
      {found.length > 0 && <>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {found.map((s) => (
            <li key={s.source || s.id} className="p-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" checked={picked.has(s.id)} onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(s.id); else n.delete(s.id); return n; })} />
                <span className="min-w-0"><span className="block text-sm font-medium">{s.name}</span><span className="line-clamp-2 text-xs text-muted-foreground">{s.description}</span></span>
              </label>
              <details className="ml-7 mt-1"><summary className="cursor-pointer text-xs text-muted-foreground">Anleitung ansehen</summary><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-2 text-xs">{s.text}</pre></details>
            </li>
          ))}
        </ul>
        <Button className="w-full" disabled={!picked.size} onClick={add}>{picked.size > 1 ? `${picked.size} Skills hinzufügen` : "Hinzufügen"}</Button>
      </>}
    </div>
  );

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Ein Skill bringt Mythos bei, wie du etwas haben willst. Passt er zur Frage, benutzt Mythos ihn von selbst, oder du rufst ihn mit „/“ auf. Gilt auf allen Geräten.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setEdit({ ...EMPTY })}><Plus className="mr-1.5 h-4 w-4" />Neuer Skill</Button>
        <Button size="sm" variant="outline" onClick={() => setRepo("")}><Github className="mr-1.5 h-4 w-4" />Aus GitHub laden</Button>
      </div>
      {list.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {list.map((s) => (
            <li key={s.id} className="flex items-center gap-3 p-3">
              <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{s.name} <span className="font-mono text-xs font-normal text-muted-foreground">/{s.id}</span></div>
                <div className="truncate text-xs text-muted-foreground">{s.source || s.description}</div>
              </div>
              <Switch checked={s.on !== false} aria-label={`${s.name} ein oder aus`} onCheckedChange={(v) => setSkills(list.map((x) => x.id === s.id ? { ...x, on: v ? undefined : false } : x))} />
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`${s.name} bearbeiten`} onClick={() => setEdit({ ...s })}><Pencil className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`${s.name} löschen`} onClick={() => { if (confirm(`„${s.name}“ löschen? Das gilt für alle deine Geräte.`)) setSkills(list.filter((x) => x.id !== s.id)); }}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
