// Einstellungen über das Konto abgleichen (Web ↔ Mythos Code ↔ iPhone ↔ CLI):
// Design, Farbe, Textgröße, Stimme, eigene Anweisungen und Projekte. Je Einstellung gewinnt die neueste Änderung.
// Läuft unsichtbar, nur wenn angemeldet.
import { useEffect } from "react";
import { useTheme } from "next-themes";
import { supabase } from "@/integrations/supabase/client";
import { COLOR_THEMES, applyColorTheme, getColorTheme, type ColorThemeId } from "@/lib/colorTheme";
import { TEXT_SIZES, getTextSize, setTextSize, type TextSize } from "@/lib/appearance";
import { VOICES, getVoice, setVoice } from "@/lib/mythosVoice";
import { getInstructions, getProjects, setInstructions, setProjects } from "@/lib/chatPrefs";
import { getSkills, mergeSkills, onSkillsChange, packSkills, parseSkills, setSkills } from "@/lib/userSkills";
import { clearChatList, getPins, mergePins, packPins, parsePins, setPins, takePcProjects, takeRepoChats } from "@/lib/chatList";
import { mergeInstructions, mergeProjects, outgoing, packProjects, parseProjects, takeRemote, type Entry } from "@/lib/accountPrefs";

const SEEN = "mythos.sync.seen", USER = "mythos.sync.user";
const readSeen = (): Record<string, Entry> => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch { return {}; } };
const writeSeen = (v: Record<string, Entry>) => { try { localStorage.setItem(SEEN, JSON.stringify(v)); } catch { /* egal */ } };

export default function AccountSync() {
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    let off = false, busy = false, soon = 0;
    const run = async () => {
      if (busy || document.hidden) return;
      const { data: s } = await supabase.auth.getSession();
      if (!s.session || off) return;
      busy = true;
      try {
        // Anderes Konto in diesem Browser: persönliche Texte des vorigen Kontos nicht übernehmen.
        const uid = s.session.user.id, before = localStorage.getItem(USER);
        if (before && before !== uid) { writeSeen({}); setInstructions(""); setProjects([]); setSkills([]); clearChatList(); }
        localStorage.setItem(USER, uid);

        const own = getInstructions(), proj = packProjects(getProjects()), skills = packSkills(getSkills()), pins = packPins(getPins());
        const local: Record<string, unknown> = {
          theme: theme === "light" || theme === "dark" ? theme : undefined, colorTheme: getColorTheme(), textSize: getTextSize(), voice: getVoice(),
          instructions: own, chatProjects: proj, skills, pinnedChats: pins,
        };
        const seen = readSeen(), out = outgoing(local, seen, Date.now());
        const { data, error } = await supabase.functions.invoke("remote", { body: { kind: "state_put", settings: out } });
        if (error || !data?.settings || off) return;
        takePcProjects(data.projects);
        const next: Record<string, Entry> = { ...out };
        for (const [k, r] of Object.entries(data.settings as Record<string, Entry>)) {
          if (!takeRemote(r, out[k], seen[k])) continue;
          if (k === "theme" && (r.value === "light" || r.value === "dark")) setTheme(r.value);
          else if (k === "colorTheme" && COLOR_THEMES.some((t) => t.id === r.value)) applyColorTheme(r.value as ColorThemeId);
          else if (k === "textSize" && TEXT_SIZES.some((t) => t.id === r.value)) setTextSize(r.value as TextSize);
          else if (k === "voice" && VOICES.some((v) => v.id === r.value)) setVoice(String(r.value));
          else if (k === "instructions" && typeof r.value === "string") {
            if (getInstructions() !== own) { delete next[k]; if (seen[k]) next[k] = seen[k]; continue; } // gerade geändert → nächste Runde
            setInstructions(seen[k] ? r.value : mergeInstructions(r.value, own));
          } else if (k === "chatProjects") {
            const list = parseProjects(r.value);
            if (!list) continue;
            if (packProjects(getProjects()) !== proj) { delete next[k]; if (seen[k]) next[k] = seen[k]; continue; }
            setProjects(seen[k] ? list : mergeProjects(list, getProjects()));
            // In unserer Schreibweise merken, sonst gälte dieselbe Liste vom iPhone jede Runde als Änderung.
            next[k] = { value: packProjects(list), at: r.at };
            continue;
          } else if (k === "skills") {
            const list = parseSkills(r.value);
            if (!list) continue;
            if (packSkills(getSkills()) !== skills) { delete next[k]; if (seen[k]) next[k] = seen[k]; continue; }
            setSkills(seen[k] ? list : mergeSkills(list, getSkills()));
            next[k] = { value: packSkills(list), at: r.at };
            continue;
          } else if (k === "pinnedChats") {
            const list = parsePins(r.value);
            if (!list) continue;
            if (packPins(getPins()) !== pins) { delete next[k]; if (seen[k]) next[k] = seen[k]; continue; }
            setPins(seen[k] ? list : mergePins(list, getPins()));
            next[k] = { value: packPins(list), at: r.at };
            continue;
          } else if (k === "repoChats") {
            takeRepoChats(r.value);
            continue;
          } else continue;
          next[k] = r;
        }
        // Noch nie abgeglichen und im Konto nichts da: als bekannt merken, damit spätere Änderungen zählen.
        for (const k of ["instructions", "chatProjects", "skills", "pinnedChats"]) if (!next[k]) next[k] = { value: local[k], at: 1 };
        writeSeen(next);
        window.dispatchEvent(new Event("mythos-synced"));
      } catch { /* nächstes Mal */ } finally { busy = false; }
    };
    const first = setTimeout(run, 2500);
    const t = setInterval(run, 90_000);
    const onVis = () => { if (!document.hidden) void run(); };
    const onPrefs = () => { clearTimeout(soon); soon = window.setTimeout(run, 3000); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("mythos-prefs", onPrefs);
    const offSkills = onSkillsChange(onPrefs);
    return () => { off = true; offSkills(); clearTimeout(first); clearTimeout(soon); clearInterval(t); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("mythos-prefs", onPrefs); };
  }, [theme, setTheme]);
  return null;
}
