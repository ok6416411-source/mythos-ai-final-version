import { useMemo } from "react";
import { getWeatherPlace } from "@/lib/weatherHint";
import {
  HelpCircle, Image as ImageIcon, Target, Globe, Code2, Lightbulb, Gamepad2, Server, Briefcase, Smile, Compass, MessageSquare, CloudSun, type LucideIcon,
} from "lucide-react";

type Starter = { icon: LucideIcon; label: string; tags: string };

/** Vorrat an Startvorschlägen; jedes Öffnen zeigt eine andere Auswahl. */
const STARTERS: Starter[] = [
  { icon: HelpCircle, label: "Wie verbinde ich mich mit dem Server?", tags: "minecraft server" },
  { icon: Server, label: "Welche Spielmodi gibt es auf dem Mythos-Server?", tags: "minecraft server spiel" },
  { icon: Gamepad2, label: "Gib mir 5 Ideen für ein Minecraft-Bauprojekt", tags: "minecraft bauen spiel" },
  { icon: ImageIcon, label: "Zeichne einen epischen Drachen über Mythoscraft als Grafik", tags: "bild grafik drache" },
  { icon: ImageIcon, label: "Zeichne eine Diamant-Schwert-Textur (16×16)", tags: "textur pixel minecraft" },
  { icon: ImageIcon, label: "Zeichne ein Logo für meinen YouTube-Kanal, minimalistisch", tags: "grafik logo youtube" },
  { icon: Target, label: "Erstelle mir einen kompletten Lernplan für die Matheprüfung", tags: "schule mathe lernen" },
  { icon: Target, label: "Plane mir ein 4-Wochen-Trainingsprogramm für zu Hause", tags: "sport fitness training" },
  { icon: Globe, label: "Was gibt es Neues bei KI diese Woche?", tags: "ki news recherche" },
  { icon: CloudSun, label: "Wie wird das Wetter morgen in Berlin?", tags: "wetter regen ausflug" },
  { icon: CloudSun, label: "Brauche ich heute einen Regenschirm in München?", tags: "wetter regen" },
  { icon: Code2, label: "Programmier mir ein Snake-Spiel in HTML und JavaScript", tags: "code programmieren spiel web" },
  { icon: Code2, label: "Erklär mir, wie ein Minecraft-Plugin in Java aufgebaut ist", tags: "code java minecraft plugin" },
  { icon: Code2, label: "Bau mir eine schicke Landingpage für mein Projekt", tags: "code web seite" },
  { icon: Lightbulb, label: "Erklär mir schwarze Löcher, als wäre ich 12", tags: "wissen physik weltraum" },
  { icon: Lightbulb, label: "Gib mir 10 kreative Ideen für ein Wochenende", tags: "ideen freizeit" },
  { icon: Briefcase, label: "Hilf mir, eine Bewerbung für einen Ferienjob zu schreiben", tags: "bewerbung job schreiben" },
  { icon: Briefcase, label: "Schreib mir eine höfliche E-Mail an meinen Lehrer", tags: "schule mail schreiben" },
  { icon: Smile, label: "Erzähl mir einen richtig guten Witz", tags: "witz spaß" },
  { icon: Smile, label: "Schreib eine kurze Gruselgeschichte mit überraschendem Ende", tags: "geschichte schreiben" },
  { icon: Compass, label: "Plane mir einen Tagesausflug mit kleinem Budget", tags: "reise ausflug" },
  { icon: Gamepad2, label: "Welche Spiele sind gerade angesagt und warum?", tags: "spiel gaming" },
  { icon: Target, label: "Hilf mir, ein eigenes YouTube-Video zu planen", tags: "youtube video planen" },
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
    out[2] = { icon: MessageSquare, label: `Erzähl mir mehr zu „${t}“`, tags: "" };
  }
  // Gespeicherter Wetter-Ort (Einstellungen/Onboarding/zuletzt gefragt) statt Beispielstadt.
  const home = getWeatherPlace();
  return home ? out.map((s) => s.tags.startsWith("wetter") ? { ...s, label: s.label.replace(/in (Berlin|München)\?$/, `in ${home}?`) } : s) : out;
}

export default function StarterPrompts({ titles, onPick }: { titles: string[]; onPick: (text: string) => void }) {
  // Neu würfeln bei jedem Öffnen und sobald die Chatliste geladen ist.
  const key = titles.slice(0, 8).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => pick(titles.slice(0, 8)), [key]);
  return (
    <div className="flex w-full flex-col items-start gap-1">
      {items.map(({ icon: Icon, label }) => (
        <button key={label} onClick={() => onPick(label)}
          className="press -ml-3 inline-flex max-w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
          <Icon className="h-4 w-4 shrink-0" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
