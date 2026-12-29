import { useMemo } from "react";
import { getWeatherPlace } from "@/lib/weatherHint";
import {
  HelpCircle, Image as ImageIcon, Target, Globe, Code2, Lightbulb, Gamepad2, Server, Briefcase, Smile, Compass, MessageSquare, CloudSun, type LucideIcon,
} from "lucide-react";

type Starter = { icon: LucideIcon; short: string; label: string; tags: string };

/** Vorrat an Startvorschlägen; jedes Öffnen zeigt eine andere Auswahl. */
const STARTERS: Starter[] = [
  { icon: HelpCircle, short: "Server beitreten", label: "Wie verbinde ich mich mit dem Server?", tags: "minecraft server" },
  { icon: Server, short: "Spielmodi", label: "Welche Spielmodi gibt es auf dem Mythos-Server?", tags: "minecraft server spiel" },
  { icon: Gamepad2, short: "Minecraft-Bauidee", label: "Gib mir 5 Ideen für ein Minecraft-Bauprojekt", tags: "minecraft bauen spiel" },
  { icon: ImageIcon, short: "Drachen zeichnen", label: "Zeichne einen epischen Drachen über Mythoscraft als Grafik", tags: "bild grafik drache" },
  { icon: ImageIcon, short: "Pixel-Textur", label: "Zeichne eine Diamant-Schwert-Textur (16×16)", tags: "textur pixel minecraft" },
  { icon: ImageIcon, short: "Logo entwerfen", label: "Zeichne ein Logo für meinen YouTube-Kanal, minimalistisch", tags: "grafik logo youtube" },
  { icon: Target, short: "Lernplan", label: "Erstelle mir einen kompletten Lernplan für die Matheprüfung", tags: "schule mathe lernen" },
  { icon: Target, short: "Trainingsplan", label: "Plane mir ein 4-Wochen-Trainingsprogramm für zu Hause", tags: "sport fitness training" },
  { icon: Globe, short: "KI-Neuigkeiten", label: "Was gibt es Neues bei KI diese Woche?", tags: "ki news recherche" },
  { icon: CloudSun, short: "Wetter morgen", label: "Wie wird das Wetter morgen in Berlin?", tags: "wetter regen ausflug" },
  { icon: CloudSun, short: "Regenschirm heute?", label: "Brauche ich heute einen Regenschirm in München?", tags: "wetter regen" },
  { icon: Code2, short: "Spiel bauen", label: "Programmier mir ein Snake-Spiel in HTML und JavaScript", tags: "code programmieren spiel web" },
  { icon: Code2, short: "Minecraft-Plugin", label: "Erklär mir, wie ein Minecraft-Plugin in Java aufgebaut ist", tags: "code java minecraft plugin" },
  { icon: Code2, short: "Website bauen", label: "Bau mir eine schicke Landingpage für mein Projekt", tags: "code web seite" },
  { icon: Lightbulb, short: "Schwarze Löcher", label: "Erklär mir schwarze Löcher, als wäre ich 12", tags: "wissen physik weltraum" },
  { icon: Lightbulb, short: "Wochenend-Ideen", label: "Gib mir 10 kreative Ideen für ein Wochenende", tags: "ideen freizeit" },
  { icon: Briefcase, short: "Bewerbung", label: "Hilf mir, eine Bewerbung für einen Ferienjob zu schreiben", tags: "bewerbung job schreiben" },
  { icon: Briefcase, short: "E-Mail schreiben", label: "Schreib mir eine höfliche E-Mail an meinen Lehrer", tags: "schule mail schreiben" },
  { icon: Smile, short: "Witz erzählen", label: "Erzähl mir einen richtig guten Witz", tags: "witz spaß" },
  { icon: Smile, short: "Gruselgeschichte", label: "Schreib eine kurze Gruselgeschichte mit überraschendem Ende", tags: "geschichte schreiben" },
  { icon: Compass, short: "Ausflug planen", label: "Plane mir einen Tagesausflug mit kleinem Budget", tags: "reise ausflug" },
  { icon: Gamepad2, short: "Angesagte Spiele", label: "Welche Spiele sind gerade angesagt und warum?", tags: "spiel gaming" },
  { icon: Target, short: "YouTube-Video planen", label: "Hilf mir, ein eigenes YouTube-Video zu planen", tags: "youtube video planen" },
];

const shuffle = <T,>(a: T[]) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

/** 3 Vorschläge: bis zu zwei passend zu den letzten Chats, eine Anknüpfung an den letzten Chat, der Rest zufällig. */
function pick(titles: string[]): Starter[] {
  const words = titles.join(" ").toLowerCase();
  const all = shuffle(STARTERS);
  const out = all.filter((s) => s.tags.split(" ").some((k) => k.length > 2 && words.includes(k))).slice(0, 2);
  for (const s of all) { if (out.length >= 3) break; if (!out.includes(s)) out.push(s); }
  const last = titles.find((t) => t && !/^neuer chat$/i.test(t.trim()));
  if (last && Math.random() < 0.7) {
    const t = last.length > 40 ? last.slice(0, 39) + "…" : last;
    out[2] = { icon: MessageSquare, short: `Weiter: ${last.length > 22 ? last.slice(0, 21) + "…" : last}`, label: `Erzähl mir mehr zu „${t}“`, tags: "" };
  }
  // Gespeicherter Wetter-Ort (Einstellungen/Onboarding/zuletzt gefragt) statt Beispielstadt.
  const home = getWeatherPlace();
  return home ? out.map((s) => s.tags.startsWith("wetter") ? { ...s, label: s.label.replace(/in (Berlin|München)\?$/, `in ${home}?`) } : s) : out;
}

/** Kleine Knöpfe unter dem Eingabefeld (PC) oder als Reihe darüber (Handy). Ein Klick legt die ganze Frage ins Feld. */
export default function StarterPrompts({ titles, onPick, className = "" }: { titles: string[]; onPick: (text: string) => void; className?: string }) {
  // Neu würfeln bei jedem Öffnen und sobald die Chatliste geladen ist.
  const key = titles.slice(0, 8).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => pick(titles.slice(0, 8)), [key]);
  return (
    <div className={"flex gap-2 " + className}>
      {items.map(({ icon: Icon, short, label }) => (
        <button key={label} type="button" onClick={() => onPick(label)} title={label}
          className="press inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-border px-3.5 text-[13.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="whitespace-nowrap">{short}</span>
        </button>
      ))}
    </div>
  );
}
