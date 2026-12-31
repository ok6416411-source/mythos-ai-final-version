import { uploadFast } from "@/lib/fastUpload";
import { chatRows, getChatFilter, getPcProjects, getPins, getRepoChats, setChatFilter, setPins, togglePin, type ChatFilter, type ChatRow } from "@/lib/chatList";
import { STILLS_NOTE, videoStills } from "@/lib/videoStills";
import { BookOpen, Settings2, ArrowDown, Keyboard, Pin, PinOff, ListFilter, ChevronDown, Check } from "lucide-react";
import { detectClientCommand } from "@/lib/commandIntent";
import ShortcutsDialog from "@/components/chat/ShortcutsDialog";
import { copyText } from "@/lib/copyText";
import { wrappedSeason, wrappedYear } from "@/lib/wrapped";
import { MAX_CONTINUE, CONTINUE_PROMPT, looksCut } from "@/lib/codeContinue";
import { readChatRecovery, writeChatRecovery, shouldFollowChat } from "@/lib/chatRecovery";
import { useState, useEffect, useRef, useMemo, useLayoutEffect } from "react";
import ImageGeneration, { type GeneratedImage } from "@/components/chat/ImageGeneration";
import WeatherCard, { type WeatherData } from "@/components/chat/WeatherCard";
import { isWeatherQuestion, rememberWeatherPlace, requestWeatherLocation, weatherHint } from "@/lib/weatherHint";
import { askAI } from "@/lib/labs";
import { kit, type ImageWish } from "@/lib/mythosKit";
import { makeImage, writeImagePrompt } from "@/lib/aiImage";
import { getSkills } from "@/lib/userSkills";
import ConnectorLogo from "@/components/chat/ConnectorLogo";
import { catalogIdFor } from "@/lib/connectorCatalog";
import { grafikPrompt, grafikRequest, pixelImagePrompt } from "@/lib/grafik";
import { draftDeckPrompt, draftTheme } from "@/lib/draft";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import MinecraftAvatar from "@/components/MinecraftAvatar";
import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import MarkdownMessage from "@/components/MarkdownMessage";
import { adDue, pickAd, adMarkdown } from "@/lib/mythosAds";
import LogoOrb from "@/components/LogoOrb";
import {
  Plus, Send, Trash2, MessageSquare, Loader2, Sparkles, Brain, HelpCircle, Menu,
  AppWindow, Mic, MicOff, Volume2, VolumeX, Paperclip, X as XIcon, Drama, Copy, Download, Lightbulb,
  Image as ImageIcon, Music, Globe, FileText, Languages, UserCog, WifiOff, Smile, Film,
  PanelLeftClose, PanelLeft, LogOut, Key, Shield, Bot, Users, BarChart3,
  Crown, Gamepad2, Server, Ticket, User as UserIcon, Search, Puzzle,
  ArrowLeft, ArrowRight, FolderOpen, Shapes, Clock, Briefcase, Target, Square, Code2, Wrench, ChevronRight,
  Globe2, Compass, ArrowUp, MoreHorizontal, Monitor, Clapperboard, CalendarHeart, Gift, Phone, Pencil, Plug, Store, CloudSun, MapPin,
} from "lucide-react";
import { LegalLinks } from "@/components/CookieConsent";
import { DayDivider, LiveMark, SuggestionBar, StepsTimeline, ThinkingBlock, ThinkingLine, TimelineRow, ToolRow, dayKey, dayLabel, relTime, useMinuteTick } from "@/components/chat/ChatTimeline";
import { useSubscription } from "@/hooks/useSubscription";
import Paywall from "@/components/Paywall";
import { toast } from "sonner";
import { useVoiceMode } from "@/hooks/useVoiceMode";
import SongPlayer from "@/components/SongPlayer";
import type { Song, SongSpec } from "@/lib/musik";
import AgentBrowser from "@/components/AgentBrowser";
import BrowserExtensionPanel from "@/components/BrowserExtensionPanel";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { isPuterModel, getPuterLabel } from "@/lib/puterAi";
import ModelPicker from "@/components/ModelPicker";
import { DEFAULT_MYTHOS_ID, isAllowed, mythosLabel, renameLegacyModels } from "@/lib/mythosModels";

import { nvidiaChat, nvidiaLLM } from "@/lib/nvidiaApi";
import CustomizeDialog from "@/components/chat/CustomizeDialog";
import ArtifactsDialog from "@/components/chat/ArtifactsDialog";
import ProjectsDialog from "@/components/chat/ProjectsDialog";
import StarterPrompts from "@/components/chat/StarterPrompts";
import { FEATURED_COMMANDS, SLASH_COMMANDS } from "@/lib/slashCommands";
import { getInstructions, getMcpServers, getProjects, projectOfChat, setMcpServers, setProjects, type McpServer, type Project } from "@/lib/chatPrefs";
import { Switch } from "@/components/ui/switch";
import { callTool, collectTools, connectorStates, knownTools, paramLine } from "@/lib/mcpClient";
import { FILE_PROMPT } from "@/lib/chatFiles";
import { defaultChatMode } from "@/lib/entry";
import { SMART_UI_PROMPT, SMART_UI_SEND, stripSmartUI, smartUIOptions, work } from "@/components/chat/SmartUI";
import PinnedChecklist from "@/components/chat/PinnedChecklist";
import { ChatSkeleton } from "@/components/chat/ChatSkeleton";
import LivePreview from "@/components/preview/LivePreview";
import { latestPreview } from "@/lib/livePreview";
import UsageDialog from "@/components/UsageDialog";
import FeedbackButtons from "@/components/chat/FeedbackButtons";
import SiteServices from "@/components/chat/SiteServices";
import FileViewer, { type ViewFile } from "@/components/chat/FileViewer";
import { BankStepRow, ProjectCard } from "@/components/chat/ProjectCard";
import { bank, bankView, dropBank, loadBank, MAX_STEPS, projectTitle, runBank, saveBank, type BankMeta, type BankProject, type BankState } from "@/lib/werkbank";
import { filesOfChat, prepareFile } from "@/lib/chatFileParts";
import { repairView } from "@/lib/repairView";
import { MAX_REPAIRS, checkAnswer, repairPrompt } from "@/lib/selfCheck";
import { checklistStatusPrompt, latestChecklist } from "@/lib/pinnedChecklist";
import { identityPrompt, capabilitiesPrompt } from "@/lib/mythosCapabilities";
import { fallbackTitle, generateChatTitle } from "@/lib/chatTitle";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Persona = { id: string; name: string; avatar_emoji: string | null };
type Attachment = { url: string; name: string; mime: string; text?: string; /** lädt noch hoch */ busy?: boolean; /** 0–1 */ progress?: number; /** Standbilder eines Videos */ stills?: string };
type Conv = { id: string; title: string; mode: string; updated_at: string };
type Msg = { id?: string; /** Kein Anbieter hat geantwortet: dieselbe Frage noch einmal stellen (Knopf unter der Meldung). */ retry?: () => void; role: "user" | "assistant" | "tool"; content: string; metadata?: any; videoNotes?: { name: string; text: string }[]; image?: GeneratedImage; imagePending?: { prompt: string }; song?: Song; agent?: { task: string }; search?: string; weather?: WeatherData; ext?: { task: string }; attachments?: Attachment[]; agents?: AgentStatus[]; thinking?: string; thinkingMs?: number; steps?: string[]; /** Was gerade passiert, z. B. „Wartet auf Notion …“ (nur während der Antwort). */ status?: string; created_at?: string };
/** Status eines Teil-Agenten im Multi-Agent-Modus (vom agent-Endpunkt gestreamt). */
type AgentStatus = { i: number; title: string; status: "läuft" | "fertig" | "fehler"; phase?: string };

const MODES = [
  { value: "general", label: "General", icon: Sparkles, desc: "Allgemeiner KI-Chat" },
  { value: "agent", label: "Agent", icon: Brain, desc: "Mit Web-Suche & Tools" },
  { value: "support", label: "Support", icon: HelpCircle, desc: "Mythoscraft Server-Support" },
];

const SIDEBAR_KEY = "mythos.sidebar.collapsed";

/** Braucht die Anfrage Werkzeuge/Helfer? Recherche, Aktuelles, Vergleiche, mehrere gleichartige Ergebnisse. */
export function needsAgent(text: string): boolean {
  const t = text.toLowerCase();
  if (t.length < 12) return false;
  // Bauen/Umbauen von Code, Apps und Seiten: direkt und gestreamt im Chat, ohne Planungsschritte und Helfer –
  // außer es wird ausdrücklich recherchiert.
  const research = /recherchier|im internet|im web|quellen|news|was kostet/.test(t);
  if (!research && /\b(bau|baue|code|coden|umcoden|umbauen|programmier|html|css|javascript|python|skript|script|app|website|webseite|seite|spiel|game|fix|fixe|reparier|fehler|bug|ändere|änder|mach (es|das|die|den))\w*/.test(t)) return false;
  return /recherchier|such(e)? (im|nach)|im internet|im web|quellen|aktuell|neueste|news|heute|preis(e)? |vergleich|unterschied zwischen|was kostet|wer ist (der|die) (aktuelle|neue)/.test(t)
    || /\b([2-9]|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)\s+(verschiedene\s+)?(modelle|hüte|dateien|seiten|webseiten|plugins|skins|ideen|varianten|versionen|items|texturen|level|bilder|logos|songs|rezepte)\b/.test(t)
    || /\bjeweils\b|\bfür jede[nrs]?\b/.test(t);
}

/** Echte Fehlermeldung einer Edge Function (statt „Edge Function returned a non-2xx status code“). */
async function fnErrorText(error: unknown, data?: { error?: string } | null): Promise<string> {
  if (data?.error) return data.error;
  const e = error as { message?: string; context?: Response } | null;
  const res = e?.context;
  if (res && typeof res.clone === "function") {
    const status = res.status;
    let msg = "";
    try { const j = await res.clone().json(); msg = j?.error || j?.message || ""; } catch { try { msg = (await res.clone().text()).slice(0, 200); } catch { /* egal */ } }
    if (status === 404) return "Server-Funktion nicht gefunden (404) – sie ist auf dem Mythos-Server noch nicht bereitgestellt.";
    if (status === 401) return "Nicht angemeldet (401) – bitte neu einloggen.";
    return (msg || e?.message || "Unbekannter Fehler") + (status ? ` (HTTP ${status})` : "");
  }
  return e?.message || "Unbekannter Fehler";
}

// /goal: so viele Arbeitsschritte darf Mythos höchstens machen, bevor es von selbst anhält.
const GOAL_MAX_STEPS = 40;
// Obergrenze für alle Antworten einer Runde (Schritte + Werkzeug-Aufrufe).
const MAX_TURNS = 60;
const GOAL_DONE = /\[ZIEL ERREICHT\]/i;
// Werkzeug-Aufruf: <tool_call>…</tool_call>, aber auch <tool>/<tool_use> und ohne End-Tag (Modelle sind da nicht sauber).
const TOOL_BLOCK = /<(tool_call|tool_use|tool)(?:\s[^>]*)?>[\s\S]*?(?:<\/\1\s*>|$)/gi;
// So oft darf das Modell hintereinander ein Werkzeug erfinden, bevor wir abbrechen.
const MAX_BAD_TOOLS = 2;
// Bilder je Auftrag (AI Create ist kostenlos und für alle da).
const MAX_PICTURES = 6;

type ApiMsg = { role: string; content: any };
/** Connector-Werkzeuge in der Form, aus der das MythosKit auswählt. */
const kitTools = (tools: Awaited<ReturnType<typeof collectTools>>) => tools.map(t => ({ key: t.key, server: t.server.name, name: t.tool.name, description: t.tool.description || "", params: paramLine(t.tool.inputSchema) }));
// auto: Mythos hat selbst entschieden, dass die Aufgabe mehrere Schritte braucht ([WEITER: …] am Ende der Antwort).
type GoalState = { text: string; step: number; status: "läuft" | "erreicht" | "gestoppt" | "limit"; auto?: boolean; weak?: boolean };
type MythosUsage = { input_tokens?: number; output_tokens?: number; total_tokens?: number; measured: boolean };
type StreamResult = { full: string; image?: GeneratedImage; weather?: WeatherData; agents?: AgentStatus[]; thinking: string; thinkingMs?: number; steps?: string[]; aborted: boolean; usage?: MythosUsage; interrupted?: boolean; rewrite?: boolean; videoNotes?: { name: string; text: string }[]; workMs?: number };

/** Nachricht aus dem Verlauf so umwandeln, wie das Modell sie bekommt. */
const toApi = (m: Msg): ApiMsg =>
  m.role === "tool"
    ? { role: "user", content: `Ergebnis von Werkzeug ${m.metadata?.tool || ""}:\n${m.content}` }
    : { role: m.role, content: m.role === "user" ? expandPastes(m.content, m.attachments) : m.content || (m.image ? `[Bild erstellt und gezeigt: ${m.image.prompt}] ${m.image.url}` : "") };

/** Eingefügte lange Texte stehen als „[Eingefügt #1]“ in der Nachricht und als Anhang daneben (wie bei Claude).
 *  Für die KI wird der Text genau an dieser Stelle eingesetzt; nicht mehr im Text markierte kommen ans Ende. */
const PASTE_RE = /\[Eingefügt #(\d+)\]/g;
function expandPastes(text: string, atts?: Attachment[]): string {
  const pastes = (atts || []).filter(a => typeof a.text === "string");
  if (!pastes.length) return text;
  const used = new Set<string>();
  let out = text.replace(PASTE_RE, (m) => {
    const a = pastes.find(p => `[${p.name}]` === m);
    if (!a) return m;
    used.add(a.name);
    return `\n<eingefügter-text name="${a.name}">\n${a.text}\n</eingefügter-text>\n`;
  });
  for (const a of pastes) if (!used.has(a.name)) out += `\n\n<eingefügter-text name="${a.name}">\n${a.text}\n</eingefügter-text>`;
  return out;
}

/** Technische Markierungen aus einer Antwort entfernen, bevor sie angezeigt wird. */
const forDisplay = (raw: string, text = kit.editStarts(raw) ? kit.editProse(raw) : raw) =>
  kit.hideOpenCall(kit.cleanReply(renameLegacyModels(text))).replace(TOOL_BLOCK, "").replace(/<\/(?:tool_call|tool_use|tool)\s*>/gi, "").replace(GOAL_DONE, "").replace(/\n?[ \t]*\[WEITER(?:\s*[:：-]\s*[^\]\n]{0,300})?\][ \t]*(?=\n|$)/gi, "").trimEnd();

type RoomProps = {
  chatId?: string;
  /** Nur ein Raum steht auf dem Bildschirm; die anderen arbeiten unsichtbar weiter. */
  visible: boolean;
  /** Chats, in denen Mythos gerade im Hintergrund antwortet. */
  working: string[];
  onBusy: (busy: boolean) => void;
  onCreated: (id: string) => void;
};
const CHATS_CHANGED = "mythos-chats", CHAT_STOP = "mythos-chat-stop";

/** Eine Route (/app/*) für alle Chats. Wechselst du, während Mythos antwortet, bleibt dieser Chat unsichtbar offen und arbeitet weiter. */
const Chat = () => {
  const splat = useParams()["*"] || "";
  const routeId = splat.match(/^c\/([^/]+)/)?.[1];
  const [rooms, setRooms] = useState<{ key: number; id?: string }[]>(() => [{ key: 0, id: routeId }]);
  const [front, setFront] = useState(0);
  const busy = useRef(new Map<number, boolean>()), lastKey = useRef(0);
  const live = useRef({ rooms, front }); live.current = { rooms, front };
  useLayoutEffect(() => {
    const { rooms: all, front: cur } = live.current;
    if (all.find((r) => r.key === cur)?.id === routeId) return;
    const open = routeId ? all.find((r) => r.id === routeId) : undefined;
    // Den verlassenen Raum behalten, solange er arbeitet.
    if (open || busy.current.get(cur)) {
      const key = open ? open.key : ++lastKey.current;
      setRooms(open ? all.filter((r) => r.key === key || busy.current.get(r.key)) : [...all, { key, id: routeId }]);
      setFront(key);
    } else setRooms(all.map((r) => (r.key === cur ? { ...r, id: routeId } : r)));
  }, [routeId]);
  const setBusy = (key: number, on: boolean) => {
    busy.current.set(key, on);
    if (on || live.current.front === key || !live.current.rooms.some((r) => r.key === key)) return;
    busy.current.delete(key);
    setRooms((all) => all.filter((r) => r.key !== key || r.key === live.current.front));
    window.dispatchEvent(new Event(CHATS_CHANGED));
  };
  const working = rooms.filter((r) => r.key !== front && r.id).map((r) => r.id!);
  return <>{rooms.map((r) => (
    <ChatRoom key={r.key} chatId={r.id} visible={r.key === front} working={working}
      onBusy={(on) => setBusy(r.key, on)}
      onCreated={(id) => setRooms((all) => all.map((x) => (x.key === r.key ? { ...x, id } : x)))} />
  ))}</>;
};

const ChatRoom = ({ chatId, visible, working, onBusy, onCreated }: RoomProps) => {
  const { user, session, profile, isAdmin, signOut } = useAuth();
  const nav = useNavigate();
  const visibleRef = useRef(visible); visibleRef.current = visible;
  const [searchParams, setSearchParams] = useSearchParams();
  // Chat, der gerade beim Senden neu angelegt wurde – dessen URL-Wechsel darf die laufende Antwort nicht neu laden.
  const createdIdRef = useRef<string | null>(null);
  const taskIdRef = useRef<string | null>(null);
  // Neu angelegter Chat, der nach der ersten Antwort noch seinen KI-Titel bekommt (temp = vorläufiger Titel).
  const pendingTitleRef = useRef<{ id: string; temp: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Pick<Conv, "id" | "title"> | null>(null);
  const sub = useSubscription();
  const [paywall, setPaywall] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [convs, setConvs] = useState<Conv[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIdRef = useRef(activeId); activeIdRef.current = activeId;
  const [messages, setMessages] = useState<Msg[]>([]);
  // Angefangener Text überlebt Neuladen und versehentliches Wegklicken (nur in diesem Tab).
  const [input, setInput] = useState(() => { try { return sessionStorage.getItem("mythos.chatDraft") || ""; } catch { return ""; } });
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => { try { if (input.trim()) sessionStorage.setItem("mythos.chatDraft", input.slice(0, 20000)); else sessionStorage.removeItem("mythos.chatDraft"); } catch { /* privat */ } }, 300);
    return () => clearTimeout(t);
  }, [input, visible]);
  const [sending, setSending] = useState(false);
  // Beginn der laufenden Antwort, damit die Zeit unten nicht bei jedem Schritt neu zählt.
  const sendStart = useMemo(() => (sending ? Date.now() : undefined), [sending]);
  const [mode, setMode] = useState(defaultChatMode);
  const [mythosId, setMythosId] = useState<string>(() => {
    if (typeof window === "undefined") return DEFAULT_MYTHOS_ID;
    return localStorage.getItem("mythos.model") || DEFAULT_MYTHOS_ID;
  });
  // Handy-Tastatur wie in einer App: Die Seite wird genau so hoch wie der sichtbare Bereich über der Tastatur,
  // Kopfzeile bleibt stehen, das Eingabefeld sitzt direkt auf der Tastatur – kein Hochrutschen, kein Zoom-Gefühl.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let frame = 0;
    let fullHeight = vv.height;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Ignore pinch zoom; keep accessibility zoom available without shrinking the chat.
        if (Math.abs(vv.scale - 1) > 0.05) return;
        fullHeight = Math.max(fullHeight, vv.height);
        const editing = document.activeElement?.matches('input, textarea, [contenteditable="true"]') ?? false;
        const keyboardOpen = editing && fullHeight - vv.height > 100;
        if (!editing) fullHeight = vv.height;
        root.style.setProperty("--app-h", `${vv.height}px`);
        root.style.setProperty("--app-top", `${vv.offsetTop}px`);
        root.classList.toggle("kb-open", keyboardOpen);
        const box = scrollRef.current;
        if (box && followRef.current) box.scrollTop = box.scrollHeight;
      });
    };
    fit();
    vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit);
    document.addEventListener("focusin", fit); document.addEventListener("focusout", fit);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit);
      document.removeEventListener("focusin", fit); document.removeEventListener("focusout", fit);
      root.style.removeProperty("--app-h"); root.style.removeProperty("--app-top"); root.classList.remove("kb-open");
    };
  }, []);
  // Unsichtbare KI-Anfrage für interaktive Bausteine (z. B. Mitspieler in Spielen): erscheint nicht im Chat.
  useEffect(() => {
    (window as any).mythosAskHidden = async (prompt: string): Promise<string> => {
      const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
        // Beginnt mit „/“: keine Internetsuche; schnelles Modell mit kurzem Aufwand.
        body: JSON.stringify({ userId: user?.id, mythos: "v1:low", messages: [{ role: "user", content: "/spiel\n" + prompt }], mode: "general" }),
      });
      if (!r.ok || !r.body) throw new Error("HTTP " + r.status);
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = "", out = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          try { const d = JSON.parse(line.slice(5).trim())?.choices?.[0]?.delta?.content; if (typeof d === "string") out += d; } catch { /* [DONE] */ }
        }
      }
      return out.trim();
    };
    return () => { delete (window as any).mythosAskHidden; };
  }, [session?.access_token, user?.id]);
  const mythosRef = useRef(mythosId);
  const lastUserTextRef = useRef("");
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(SIDEBAR_KEY) === "1";
  });
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [personaId, setPersonaId] = useState<string>("none");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [navMore, setNavMore] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const suggestBodyRef = useRef<unknown>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [convSearch, setConvSearch] = useState("");
  // Chats, in deren Nachrichten der Suchtext vorkommt (nicht nur im Titel).
  const [contentHits, setContentHits] = useState<Set<string>>(new Set());
  // Nachrichten, die während einer laufenden Antwort eingegeben wurden – werden danach der Reihe nach gesendet.
  // Warteschlange: gehört immer zu einem bestimmten Chat (sonst landet sie nach einem Chat-Wechsel im falschen).
  const [queue, setQueue] = useState<{ id: string; text: string; chat: string | null }[]>([]);
  const [dragging, setDragging] = useState(false);
  // Seitenleiste wie bei Claude
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projects, setProjectsState] = useState<Project[]>(() => getProjects());
  const [pins, setPinsState] = useState<string[]>(() => getPins());
  const [accountLists, setAccountLists] = useState(() => ({ pc: getPcProjects(), repos: getRepoChats() }));
  const [chatFilter, setChatFilterState] = useState<ChatFilter>(() => getChatFilter());
  const [pinsOpen, setPinsOpen] = useState(true);
  const skillRef = useRef<string | null>(null);
  const [customizeTab, setCustomizeTab] = useState<"connectors" | "skills">("connectors");
  const [dialog, setDialog] = useState<null | "projects" | "artifacts" | "customize">(null);
  const [customizeStore, setCustomizeStore] = useState(false);
  const [storeQuery, setStoreQuery] = useState("");
  const [mcpList, setMcpList] = useState<McpServer[]>(() => getMcpServers());
  const toggleMcp = (id: string, enabled: boolean) => { const next = getMcpServers().map(x => x.id === id ? { ...x, enabled } : x); setMcpServers(next); setMcpList(next); };
  const searchRef = useRef<HTMLInputElement>(null);
  // /goal
  const [goal, setGoal] = useState<GoalState | null>(null);
  const stopRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const loadEpochRef = useRef(0);
  const [loadingChat, setLoadingChat] = useState(false);
  const followRef = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const lastSpokenRef = useRef<string>("");
    const sendRef = useRef<(text?: string) => void>(() => {});
  const voice = useVoiceMode({
    lang: "de-DE",
    onTranscript: (t) => { sendRef.current?.(t); },
    onDictation: (t) => { setInput(prev => (prev ? prev.trimEnd() + " " + t : t)); },
  });

  useEffect(() => { localStorage.setItem(SIDEBAR_KEY, sidebarCollapsed ? "1" : "0"); }, [sidebarCollapsed]);
  useEffect(() => { localStorage.setItem("mythos.model", mythosId); mythosRef.current = mythosId; }, [mythosId]);
  useEffect(() => {
    const sync = () => { setProjectsState(getProjects()); setPinsState(getPins()); };
    // PC-Chats und Code-Sitzungen kommen mit dem Kontoabgleich.
    const synced = () => { sync(); setAccountLists({ pc: getPcProjects(), repos: getRepoChats() }); };
    window.addEventListener("mythos-prefs", sync);
    window.addEventListener("mythos-synced", synced);
    return () => { window.removeEventListener("mythos-prefs", sync); window.removeEventListener("mythos-synced", synced); };
  }, []);
  // downgrade silently if the stored choice is not covered by the current plan
  useEffect(() => {
    if (!sub.loading && !isAllowed(mythosId, sub.tier)) setMythosId(DEFAULT_MYTHOS_ID);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub.loading, sub.tier]);

  // Anfrage geschickt und Seite verlassen? Der Server rechnet weiter und speichert die Antwort selbst.
  // Steht beim Öffnen als Letztes noch die Frage da, kurz nachschauen, bis die Antwort angekommen ist.
  useEffect(() => {
    if (!activeId || sending || loadingChat) return;
    const last = messages[messages.length - 1] as (Msg & { created_at?: string }) | undefined;
    if (!last || last.role !== "user" || !last.created_at) return;
    if (Date.now() - new Date(last.created_at).getTime() > 6 * 60_000) return;
    const id = activeId, since = last.created_at;
    let n = 0;
    const t = setInterval(async () => {
      if (sendingRef.current || ++n > 72) return clearInterval(t);
      const { count } = await supabase.from("messages").select("id", { count: "exact", head: true })
        .eq("conversation_id", id).eq("role", "assistant").gt("created_at", since);
      if (count) { clearInterval(t); void loadMessages(id); }
    }, 5000);
    return () => clearInterval(t);
  }, [messages, activeId, sending, loadingChat]); // eslint-disable-line react-hooks/exhaustive-deps

  const [convsLoaded, setConvsLoaded] = useState(false);
  const loadConvs = async () => {
    const { data } = await supabase.from("conversations").select("*").order("updated_at", { ascending: false });
    if (data) setConvs(data as any);
    setConvsLoaded(true);
  };

  useEffect(() => { if (user && visible) loadConvs(); }, [user, visible]);
  // Ein Chat im Hintergrund ist fertig: Titel und Reihenfolge neu holen. Gelöschter Chat: dort nicht weiterarbeiten.
  useEffect(() => {
    const changed = () => { if (visibleRef.current) void loadConvs(); };
    const halt = (e: Event) => { if ((e as CustomEvent<string>).detail === activeIdRef.current && sendingRef.current) stop(); };
    window.addEventListener(CHATS_CHANGED, changed); window.addEventListener(CHAT_STOP, halt);
    return () => { window.removeEventListener(CHATS_CHANGED, changed); window.removeEventListener(CHAT_STOP, halt); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase.from("ai_personas").select("id,name,avatar_emoji").or(`user_id.eq.${user.id},is_public.eq.true`).then(({ data }) => {
      if (data) setPersonas(data as Persona[]);
    });
  }, [user]);

  // Anhänge sind sofort zu sehen und laden gleichzeitig hoch; Fotos werden vorher verkleinert.
  const uploadFiles = async (files: FileList | null) => {
    if (!files || !user) return;
    const picked = Array.from(files).slice(0, 5).filter(f => {
      const max = f.type.startsWith("video/") ? 200 : 20;
      if (f.size > max * 1024 * 1024) { toast.error(`${f.name}: höchstens ${max} MB`); return false; }
      return true;
    });
    await Promise.all(picked.map(async file => {
      const local = URL.createObjectURL(file);
      setAttachments(prev => [...prev, { url: local, name: file.name, mime: file.type, busy: true }]);
      try {
        const stills = file.type.startsWith("video/") ? videoStills(file).then(f => f ? uploadFast(f, user.id) : null).catch(() => null) : null;
        const up = await uploadFast(file, user.id, p => setAttachments(prev => prev.map(a => a.url === local ? { ...a, progress: p } : a)));
        const still = (await stills)?.url;
        setAttachments(prev => prev.map(a => a.url === local ? { url: up.url, name: file.name, mime: up.mime, ...(still ? { stills: still } : {}) } : a));
      } catch {
        setAttachments(prev => prev.filter(a => a.url !== local));
        toast.error(`${file.name}: Hochladen fehlgeschlagen. Versuch es noch einmal.`);
      } finally { setTimeout(() => URL.revokeObjectURL(local), 4000); }
    }));
  };
  const uploading = attachments.some(a => a.busy);
  // Schon abgeschickt, während noch etwas hochlädt: geht von selbst raus, sobald alles da ist.
  const waitingSendRef = useRef<string | null>(null);
  const [waitingSend, setWaitingSend] = useState(false);
  useEffect(() => {
    if (uploading || waitingSendRef.current === null) return;
    const text = waitingSendRef.current; waitingSendRef.current = null; setWaitingSend(false);
    void send(text);
  }, [uploading]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadMessages = async (id: string) => {
    if (!user) return;
    const epoch = ++loadEpochRef.current;
    setActiveId(id);
    setMobileSidebar(false);
    const cached = readChatRecovery<Msg>(user.id, id);
    setMessages(cached);
    setLoadingChat(true);
    try {
    const { data: conv, error } = await supabase.from("conversations").select("id,mode").eq("id", id).maybeSingle();
    if (epoch !== loadEpochRef.current) return;
    if (!conv) { toast.error(error ? "Chat derzeit nicht erreichbar. Gesicherter Verlauf bleibt erhalten." : "Chat nicht gefunden"); return; }
    // „code“ kennzeichnet nur Sitzungen vom iPhone im Repo; hier läuft der Chat ganz normal weiter.
    const m = (conv as { mode: string }).mode;
    setMode(m === "code" ? "general" : m);
    const { data: rows } = await supabase.from("messages").select("*").eq("conversation_id", id).order("created_at");
    // Rohtext eines Bauschritts, den der Server nach einem Abriss gespeichert hat: gehört nicht in den Chat.
    const data = rows?.filter(m => !(m.role === "assistant" && /<tool name="(?:write|edit)" path=/.test(m.content || "")));
    if (epoch !== loadEpochRef.current) return;
    if (data) {
      const enriched = (data as any[]).map(m => ({
        ...m,
        image: m.metadata?.image,
        weather: m.metadata?.weather,
        song: m.metadata?.song ?? (m.metadata?.music ? { prompt: `Funk ${m.metadata.music.title ?? ""}` } : undefined),
        offline: m.metadata?.offline,
        attachments: m.metadata?.attachments,
        ext: m.metadata?.ext,
        agents: m.metadata?.agents,
        thinking: m.metadata?.thinking,
        thinkingMs: m.metadata?.thinkingMs,
        videoNotes: m.metadata?.videoNotes,
        steps: m.metadata?.steps,
      })) as Msg[];
      setMessages(cached.length > enriched.length ? cached : enriched);
    }
    } finally { if (epoch === loadEpochRef.current) setLoadingChat(false); }
  };

  // Die URL bestimmt den offenen Chat: /app = neuer Chat, /app/c/<id> = genau dieser Chat.
  useEffect(() => {
    if (!user) return;
    ++loadEpochRef.current;
    if (chatId) {
      if (createdIdRef.current === chatId) { createdIdRef.current = null; return; }
      if (sending) stop();
      setGoal(null);
      loadMessages(chatId);
    } else {
      if (sending) stop();
      setGoal(null);
      setActiveId(null);
      setLoadingChat(false);
      setMessages([]);
      setMode(defaultChatMode());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, user?.id]);

  const openChat = (id: string) => {
    setMobileSidebar(false);
    if (id !== chatId) nav(`/app/c/${id}`);
  };

  useMinuteTick();
  // Neue Nachrichten bekommen sofort einen Zeitstempel (für "gerade eben", "vor 5 Minuten" und Tages-Trenner).
  useEffect(() => {
    if (messages.some(m => !m.created_at)) {
      const now = new Date().toISOString();
      setMessages(prev => prev.map(m => (m.created_at ? m : { ...m, created_at: now })));
    }
  }, [messages]);

  useEffect(() => {
    const box = scrollRef.current;
    if (box && followRef.current) box.scrollTop = box.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (!user || !activeId || !messages.length) return;
    const save = () => writeChatRecovery(user.id, activeId, messages);
    const timer = window.setTimeout(save, 200);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", save);
    return () => { window.clearTimeout(timer); window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", save); };
  }, [messages, activeId, user?.id]);

  const newChat = () => {
    setMobileSidebar(false);
    // Hier antwortet Mythos noch: Dieser Chat läuft im Hintergrund weiter.
    if (sendingRef.current && chatId) { nav("/app"); return; }
    setActiveId(null);
    setMessages([]);
    if (chatId) nav("/app");
  };

  const deleteChat = async (id: string) => {
    const { error } = await supabase.from("conversations").delete().eq("id", id);
    if (error) { toast.error("Chat konnte nicht gelöscht werden"); return; }
    window.dispatchEvent(new CustomEvent(CHAT_STOP, { detail: id }));
    if (pendingTitleRef.current?.id === id) pendingTitleRef.current = null;
    setConvs(prev => prev.filter(c => c.id !== id));
    if (getPins().includes(id)) setPins(getPins().filter(x => x !== id));
    if (getProjects().some(p => p.chatIds.includes(id))) setProjects(getProjects().map(p => ({ ...p, chatIds: p.chatIds.filter(x => x !== id) })));
    if (activeId === id) { setActiveId(null); setMessages([]); nav("/app", { replace: true }); }
    toast.success("Chat gelöscht");
    loadConvs();
  };

  const renameChat = async (id: string, value: string) => {
    setRenaming(null);
    const title = value.replace(/\s+/g, " ").trim().slice(0, 80);
    const old = convs.find(c => c.id === id);
    if (!title || title === old?.title) return;
    // Selbst benannt: der KI-Titel überschreibt das nicht mehr.
    if (pendingTitleRef.current?.id === id) pendingTitleRef.current = null;
    setConvs(prev => prev.map(c => c.id === id ? { ...c, title } : c));
    const { error } = await supabase.from("conversations").update({ title }).eq("id", id);
    if (error) { toast.error("Umbenennen fehlgeschlagen"); loadConvs(); }
  };

  // Nach der ersten Antwort: passenden Titel von der KI holen, außer der Chat wurde inzwischen umbenannt.
  const autoTitle = async (convId: string, userText: string, answer: string) => {
    const pending = pendingTitleRef.current;
    if (!pending || pending.id !== convId) return;
    pendingTitleRef.current = null;
    const title = await generateChatTitle(userText, answer);
    if (!title || title === pending.temp) return;
    const { data } = await supabase.from("conversations").update({ title }).eq("id", convId).eq("title", pending.temp).select("id");
    if (data?.length) setConvs(prev => prev.map(c => c.id === convId ? { ...c, title } : c));
  };

  // „/“-Menü: feste Befehle, dann verbundene Connectoren (und ihre Werkzeuge), dann eigene Skills.
  type SlashItem = { cmd: string; args: string; desc: string; icon?: typeof Globe; logo?: { id?: string; name: string } };
  const connectorCmds = () => kit.connectorCommands(knownTools(getMcpServers()), SLASH_COMMANDS.map(c => c.cmd));
  const slashItems = (q: string): SlashItem[] => {
    const base: SlashItem[] = SLASH_COMMANDS.filter(c => !("admin" in c) || isAdmin).map(c => ({ cmd: c.cmd, args: c.args, desc: c.desc, icon: c.icon }));
    const servers = getMcpServers();
    const conn: SlashItem[] = connectorCmds()
      .filter(c => c.kind === "connector" || (q && c.cmd.slice(1).startsWith(q)))
      .map(c => ({ cmd: c.cmd, args: "<auftrag>", desc: c.desc, logo: { id: catalogIdFor(servers.find(s => s.name === c.server)?.url || ""), name: c.server } }));
    const skills: SlashItem[] = getSkills().filter(s => s.on !== false && !base.some(b => b.cmd === `/${s.id}`)).map(s => ({ cmd: `/${s.id}`, args: "<auftrag>", desc: s.description, icon: BookOpen }));
    // Nur „/“: die paar, die man wirklich braucht. Beim Weitertippen findet man alles.
    if (!q) return [...FEATURED_COMMANDS.map(f => base.find(b => b.cmd === f)).filter((b): b is SlashItem => !!b), ...conn.slice(0, 6), ...skills.slice(0, 6)];
    return [...base, ...conn, ...skills].filter(c => c.cmd.slice(1).startsWith(q)).slice(0, 80);
  };

  const send = async (override?: string) => {
    let text = (override ?? input).trim();
    if (!text || sending || sendingRef.current || !user) return;
    if (attachments.some(a => a.busy)) { waitingSendRef.current = text; setWaitingSend(true); return; }
    // Auto-detect generation commands
    // Alle Befehle auch in normaler Sprache („Erstelle mir ein Pixelbild von …“, „Koppel dich mit meinem PC“ …).
    if (!attachments.length) { const cmd = detectClientCommand(text); if (cmd) text = cmd; }
    // Bild-Wünsche in normaler Sprache ("generiere mir das als Bild") erkennt der Server selbst
    // und löst "das" über den Chatverlauf auf. Hier nur für Paywall und Routing.
    // Bilder zeichnet Mythos jetzt selbst als Grafik (SVG) im normalen Chat – kein Bild-Pfad mehr.
    // Echte Bilder: /image, „Mach mir ein Bild von …“, ein Foto bearbeiten oder das letzte Bild ändern (AI Create).
    const lastPicture = [...messages].reverse().find(m => m.role === "assistant" && (m.image || m.content))?.image;
    const photoAtt = attachments.find(a => a.mime.startsWith("image/"));
    const wish = kit.imageWish(text, { photo: !!photoAtt, last: !!lastPicture });
    const lastSong = [...messages].reverse().find(m => m.role === "assistant")?.song;
    const songWish = wish || attachments.length ? null : kit.musicWish(text, !!lastSong);
    // Eigene Befehle: verbundene Connectoren („/canva …“) und eigene Skills („/referate …“).
    const ownSkill = kit.skillCommand(text, getSkills());
    const viaConnector = ownSkill ? null : kit.connectorTask(text, connectorCmds());
    const localReply = (content: string) => setMessages(prev => [...prev, { role: "user", content: text }, { role: "assistant", content }]);
    const downloadBlob = (blob: Blob, name: string) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    };
    if (/^\/codeadmin\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const { buildCliZip, ADMIN_GUIDE, CLI_PKG, CLI_VERSION } = await import("@/lib/mythosCli");
      if (localStorage.getItem("mythos_cli_built") === CLI_VERSION) {
        localReply(`Das Mythos-Code-Paket v${CLI_VERSION} wurde bereits erstellt. **/codeadmin** geht nur einmal pro Version.`);
        return;
      }
      downloadBlob(await buildCliZip(window.location.origin), `${CLI_PKG}.zip`);
      localStorage.setItem("mythos_cli_built", CLI_VERSION);
      localReply(ADMIN_GUIDE);
      return;
    }
    if (/^\/apikeyadmin\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const parts = text.replace(/^\/apikeyadmin\b/i, "").trim().split(/\s+/).filter(Boolean);
      const which = /^(2|zweit|backup)$/i.test(parts[0] ?? "") ? "google2" : "google";
      const value = which === "google2" ? parts[1] : parts[0];
      // Den Schlüssel nie im Chat anzeigen – nur maskiert.
      const reply = (content: string) => setMessages(prev => [...prev, { role: "user", content: `/apikeyadmin ${which === "google2" ? "2 " : ""}${value ? "AIza••••" : ""}` }, { role: "assistant", content }]);
      if (!value) { reply("So geht's:\n```\n/apikeyadmin AIza…      (Google-AI-Ausweichschlüssel, gratis)\n/apikeyadmin 2 AIza…    (zweiter, falls der erste ausgeschöpft ist)\n```\nGratis-Schlüssel: aistudio.google.com → „Get API key“ → „Create API key“.\nDer Schlüssel wird nur geschützt auf dem Server gespeichert und nie wieder angezeigt."); return; }
      const { data, error } = await supabase.functions.invoke("nvidia", { body: { kind: "setkey", which, value } });
      if (error || data?.error) { const why = await fnErrorText(error, data); toast.error("Speichern fehlgeschlagen: " + why); reply("✗ " + why); return; }
      reply(`✓ Google-AI-Ausweichschlüssel${which === "google2" ? " #2" : ""} sicher auf dem Server gespeichert. Wird automatisch genutzt, wenn Lovable-Credits leer sind.`);
      return;
    }
    if (/^\/nvidiakeyadmin\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const parts = text.replace(/^\/nvidiakeyadmin\b/i, "").trim().split(/\s+/).filter(Boolean);
      const which = /^(bild|image)$/i.test(parts[0] ?? "") ? "image" : "main";
      const value = which === "image" ? parts[1] : parts[0];
      // Den Schlüssel nie im Chat anzeigen – nur maskiert.
      const reply = (content: string) => setMessages(prev => [...prev, { role: "user", content: `/nvidiakeyadmin ${which === "image" ? "bild " : ""}${value ? "nvapi-••••" : ""}` }, { role: "assistant", content }]);
      if (!value) { reply("So geht's:\n```\n/nvidiakeyadmin nvapi-…        (Chat & Vorlesen, auch Bilder)\n/nvidiakeyadmin bild nvapi-…   (nur Bilder)\n```\nDer Schlüssel wird nur geschützt auf dem Server gespeichert und nie wieder angezeigt."); return; }
      const { data, error } = await supabase.functions.invoke("nvidia", { body: { kind: "setkey", which, value } });
      if (error || data?.error) { const why = await fnErrorText(error, data); toast.error("Speichern fehlgeschlagen: " + why); reply("✗ " + why); return; }
      reply(`✓ NVIDIA-Schlüssel${which === "image" ? " für Bilder" : ""} sicher auf dem Server gespeichert.`);
      return;
    }
    if (/^\/exeupdateadmin\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const { toDirectDownloadUrl, APP_DOWNLOAD_SETTING, APP_UPDATE_SETTING, APP_VERSION } = await import("@/lib/mythosCli");
      const [rawLink = "", rawVersion] = text.replace(/^\/exeupdateadmin\b/i, "").trim().split(/\s+/);
      const url = toDirectDownloadUrl(rawLink);
      const version = rawVersion || APP_VERSION;
      if (!url || !/^\d+\.\d+\.\d+$/.test(version)) {
        localReply("So geht's:\n```\n/exeupdateadmin https://drive.google.com/file/d/…/view 1.3.0\n```\nOhne Version wird die Version der aktuellen ZIP (" + APP_VERSION + ") genommen.");
        return;
      }
      const now = new Date().toISOString();
      const { error } = await supabase.from("app_settings").upsert([
        { key: APP_UPDATE_SETTING, value: JSON.stringify({ version, url }), updated_at: now },
        { key: APP_DOWNLOAD_SETTING, value: url, updated_at: now },
      ]);
      if (error) { toast.error("Speichern fehlgeschlagen: " + error.message); return; }
      localReply(`✓ Update **v${version}** veröffentlicht. Neue Downloads über **/codeprogramm** bekommen ab jetzt diese Version.\n\nDirekter Link: ${url}`);
      return;
    }
    if (/^\/handyappupload\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const { toDirectDownloadUrl, HANDY_DOWNLOAD_SETTING } = await import("@/lib/mythosCli");
      const url = toDirectDownloadUrl(text.replace(/^\/handyappupload\b/i, ""));
      if (!url) { localReply("Bitte einen gültigen https-Link zur .ipa angeben:\n```\n/handyappupload https://drive.google.com/file/d/…/view\n```"); return; }
      const { error } = await supabase.from("app_settings")
        .upsert({ key: HANDY_DOWNLOAD_SETTING, value: url, updated_at: new Date().toISOString() });
      if (error) { toast.error("Speichern fehlgeschlagen: " + error.message); return; }
      localReply(`✓ Download-Link gespeichert. Ab jetzt kann jeder mit **/handyapp** die Installationsanleitung bekommen.\n\nDirekter Link: ${url}`);
      return;
    }
    if (/^\/handyappadmin\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const { buildHandyZip, HANDY_ADMIN_GUIDE, HANDY_PKG } = await import("@/lib/mythosCli");
      downloadBlob(await buildHandyZip(window.location.origin), `${HANDY_PKG}.zip`);
      localReply(HANDY_ADMIN_GUIDE);
      return;
    }
    if (/^\/handyapp\b/i.test(text)) {
      if (!override) setInput("");
      const { HANDY_DOWNLOAD_SETTING, HANDY_USER_GUIDE } = await import("@/lib/mythosCli");
      const { data } = await supabase.from("app_settings").select("value").eq("key", HANDY_DOWNLOAD_SETTING).maybeSingle();
      if (!data?.value) { localReply("Die Mythos-Handy-App ist noch nicht verfügbar – schau bald wieder vorbei."); return; }
      localReply(HANDY_USER_GUIDE(data.value));
      return;
    }
    if (/^\/codeprogrammadminupload\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const { toDirectDownloadUrl, APP_DOWNLOAD_SETTING } = await import("@/lib/mythosCli");
      const url = toDirectDownloadUrl(text.replace(/^\/codeprogrammadminupload\b/i, ""));
      if (!url) { localReply("Bitte einen gültigen https-Link angeben:\n```\n/codeprogrammadminupload https://drive.google.com/file/d/…/view\n```"); return; }
      const { error } = await supabase.from("app_settings")
        .upsert({ key: APP_DOWNLOAD_SETTING, value: url, updated_at: new Date().toISOString() });
      if (error) { toast.error("Speichern fehlgeschlagen: " + error.message); return; }
      localReply(`✓ Download-Link gespeichert. Ab jetzt kann jeder mit **/codeprogramm** die Setup-EXE herunterladen.\n\nDirekter Link: ${url}`);
      return;
    }
    if (/^\/codeprogrammadmin\b/i.test(text)) {
      if (!override) setInput("");
      if (!isAdmin) { toast.error("Nur für Admins."); return; }
      const { buildAppZip, APP_ADMIN_GUIDE, APP_PKG } = await import("@/lib/mythosCli");
      downloadBlob(await buildAppZip(window.location.origin), `${APP_PKG}.zip`);
      localReply(APP_ADMIN_GUIDE);
      return;
    }
    if (/^\/koppeln\b/i.test(text)) {
      if (!override) setInput("");
      // Den Code zeigt die Mythos-Code-App auf dem PC nach /koppeln an – hier wird er eingegeben.
      const code = text.replace(/^\/koppeln\b/i, "").replace(/\D/g, "").slice(0, 6);
      nav(code ? `/code?code=${code}` : "/code");
      return;
    }
    if (/^\/codeprogramm\b/i.test(text)) {
      if (!override) setInput("");
      // Die Setup-EXE wird automatisch von GitHub Actions gebaut (build-apps.yml) und liegt immer aktuell im Release.
      const { APP_USER_GUIDE } = await import("@/lib/mythosCli");
      const { APPS, latestDownloadUrl } = await import("@/lib/downloads");
      const url = await latestDownloadUrl(APPS.find((x) => x.id === "code")!);
      const a = document.createElement("a");
      a.href = url; a.target = "_blank"; a.rel = "noopener"; a.click();
      localReply(APP_USER_GUIDE(url));
      return;
    }
    if (/^\/code\s*$/i.test(text)) {
      if (!override) setInput("");
      if (!sub.isPro) { setPaywall({ open: true, reason: "Mythos Code (CLI) ist eine Pro-Funktion." }); return; }
      const { USER_GUIDE } = await import("@/lib/mythosCli");
      setMessages(prev => [...prev, { role: "user", content: text }, { role: "assistant", content: USER_GUIDE }]);
      return;
    }
    // /goal <ziel> — Mythos arbeitet selbstständig in mehreren Schritten, bis das Ziel erreicht ist.
    let goalText: string | undefined;
    const goalMatch = text.match(/^\/goal\b\s*([\s\S]*)$/i);
    if (goalMatch) {
      goalText = goalMatch[1].trim();
      if (!goalText) {
        if (!override) setInput("");
        localReply("So geht's:\n```\n/goal <dein Ziel>\n```\nBeispiel: `/goal Schreib mir einen kompletten Businessplan für einen Minecraft-Server`\n\nMythos macht dann einen Plan und arbeitet Schritt für Schritt selbstständig weiter, bis das Ziel erreicht ist. Oben siehst du das Ziel, mit **Stopp** hältst du es jederzeit an.");
        return;
      }
      text = `Ziel: ${goalText}`;
    }
    // Alltagsbefehle: öffnen direkt den passenden Bereich (gleiche Namen wie in den Apps).
    const open = {
      "/neu": () => { setProjectId(null); newChat(); }, "/suche": () => { setSidebarCollapsed(false); setMobileSidebar(true); setTimeout(() => searchRef.current?.focus(), 80); },
      "/projekte": () => setDialog("projects"), "/connectoren": () => { setCustomizeTab("connectors"); setCustomizeStore(true); setDialog("customize"); },
      "/skills": () => { setCustomizeTab("skills"); setCustomizeStore(false); setDialog("customize"); },
      "/anpassen": () => { setCustomizeTab("connectors"); setCustomizeStore(false); setDialog("customize"); }, "/erinnerungen": () => nav("/memories"), "/einstellungen": () => nav("/settings"),
      "/hilfe": () => { localReply(SLASH_COMMANDS.filter(c => !("admin" in c)).map(c => `- **${c.cmd}** ${c.args ? `\`${c.args}\` ` : ""}– ${c.desc}`).join("\n") + "\n\nDu musst nichts davon tippen: Normale Sätze wie „Zeichne mir ein Logo“ funktionieren genauso."); },
    }[text.trim().toLowerCase()];
    if (open) { if (!override) setInput(""); open(); return; }
    // /einladen — Freunde einladen (Einstellungen)
    if (/^\/(?:einladen|invite)\b/i.test(text.trim())) {
      if (!override) setInput("");
      nav("/settings/einladen");
      return;
    }
    // /rückblick — Jahresrückblick („Dein Mythos <Jahr>“)
    if (/^\/(?:r(?:ü|ue)ckblick|jahresr(?:ü|ue)ckblick|wrapped)\b/i.test(text.trim())) {
      if (!override) setInput("");
      nav("/wrapped");
      return;
    }
    // Routinen plant Mythos selbst: „Schick mir jeden Morgen um 7 …“, „Mach eine Routine für …“.
    const plainAsk = !wish && !songWish && !ownSkill && !viaConnector && !attachments.length;
    const routine = plainAsk ? kit.routineWish(text) : null;
    if (routine?.help) { if (!override) setInput(""); localReply(kit.ROUTINE_HELP); return; }
    // Eigener Computer, direkt hier im Chat.
    const pc = plainAsk && !routine ? kit.pcWish(text) : null;
    if (pc && !pc.task) { if (!override) setInput(""); localReply("Sag mir einfach, was ich auf meinem Computer machen soll, zum Beispiel: „Rechne auf deinem Computer aus, wie viele Primzahlen es bis 100.000 gibt“."); return; }
    if (wish?.mode === "help") { if (!override) setInput(""); localReply("Beschreib dein Bild, z. B. `/image ein Fuchs im Schnee bei Sonnenaufgang`. Hängst du ein Foto an, bearbeite ich es: `/image mach den Himmel dramatisch`."); return; }
    if (sub.chatLimitReached) { setPaywall({ open: true, reason: `Du hast dein tägliches Free-Limit (${20} Chats) erreicht.` }); return; }
    if (songWish?.help) { if (!override) setInput(""); localReply(kit.MUSIC_HELP); return; }
    if (songWish && !sub.canGenerateMusic) { setPaywall({ open: true, reason: "Musik generieren ist eine Pro-Funktion." }); return; }
    if (/^\/agent\b/i.test(text) && !sub.isPro) { setPaywall({ open: true, reason: "Der Browser-Agent ist eine Pro-Funktion." }); return; }
    if (/^\/browser\b/i.test(text) && !sub.isPro) { setPaywall({ open: true, reason: "Browser-Steuerung ist eine Pro-Funktion." }); return; }
    if (!override) setInput("");
    sendingRef.current = true;
    setSending(true);
    followRef.current = true;
    const fileAtts = attachments.filter(a => typeof a.text !== "string");
    const displayContent = fileAtts.length
      ? text + "\n" + fileAtts.map(a => `${a.name}`).join("\n")
      : text;
    setMessages(prev => [...prev, { role: "user", content: displayContent, attachments: [...attachments] }]);

    try {
    let convId = activeId;
    if (!convId) {
      const { data, error } = await supabase.from("conversations")
        .insert({ user_id: user.id, title: fallbackTitle(text), mode })
        .select().single();
      if (error || !data) { toast.error("Chat konnte nicht erstellt werden"); setSending(false); return; }
      convId = data.id;
      pendingTitleRef.current = { id: data.id, temp: data.title };
      setActiveId(convId);
      createdIdRef.current = convId;
      onCreated(data.id);
      // Im geöffneten Projekt angelegt -> gehört zu diesem Projekt.
      if (projectId) setProjects(getProjects().map(p => p.id === projectId ? { ...p, chatIds: [data.id, ...p.chatIds] } : p));
      if (visibleRef.current) nav(`/app/c/${convId}`, { replace: true });
      loadConvs();
    }

    // /browser — echte Browser-Steuerung über die Mythos-Erweiterung
    const extMatch = text.match(/^\/browser\b\s*(.*)$/i);
    if (extMatch) {
      const t = extMatch[1].trim();
      const userMsg: Msg = { role: "user", content: text };
      const aiMsg: Msg = {
        role: "assistant",
        content: "**Browser Control** — ich steuere deinen echten Browser: klicken, tippen, Seiten öffnen. Beim ersten Mal einmalig die Erweiterung installieren, danach reicht `/browser <anweisung>`.",
        ext: { task: t },
      };
      setMessages(prev => [...prev, aiMsg]);
      await supabase.from("messages").insert([
        { conversation_id: convId, role: "user", content: text },
        { conversation_id: convId, role: "assistant", content: aiMsg.content, metadata: { ext: { task: t } } },
      ]);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      setSending(false); loadConvs(); return;
    }

    // /agent — Browser-Agent live im Chat
    const agentMatch = text.match(/^\/agent\s+(.+)$/i);
    if (agentMatch) {
      const task = agentMatch[1].trim();
      const userMsg: Msg = { role: "user", content: text };
      const aiMsg: Msg = { role: "assistant", content: "", agent: { task } };
      setMessages(prev => [...prev, aiMsg]);
      await supabase.from("messages").insert([
        { conversation_id: convId, role: "user", content: text },
      ]);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      setSending(false); loadConvs(); return;
    }


    if (routine?.text) {
      const en = kit.langOf(text) === "en";
      const show = (content: string, status?: string) => setMessages(prev => [...(prev[prev.length - 1]?.role === "assistant" ? prev.slice(0, -1) : prev), { role: "assistant", content, status }]);
      show("", en ? "Planning your routine …" : "Plant deine Routine …");
      // Das Modell wählt Titel, Auftrag und fehlende Zeiten; braucht es zu lange, reichen die Regeln.
      const answer = await Promise.race([askAI("Du planst wiederkehrende Aufgaben. Antworte nur mit JSON.", [{ role: "user", content: kit.routineAsk(routine.text) }]).catch(() => ""), new Promise<string>(r => setTimeout(() => r(""), 9000))]);
      const r = kit.routineFrom(answer, routine.text);
      const { error } = await supabase.from("agent_tasks").insert({ user_id: user.id, title: r.title, prompt: r.prompt, schedule_at: r.at, recurrence: r.recurrence, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin" });
      const content = error ? (/20/.test(error.message) ? "Du hast schon 20 Routinen. Lösch zuerst eine unter Mehr → Routinen." : "Die Routine konnte gerade nicht gespeichert werden. Versuch es gleich noch einmal.")
        : kit.routineSaid(r, en) + (en ? "\n\n[Change or delete](/agents)" : "\n\n[Ändern oder löschen](/agents)");
      show(content);
      await supabase.from("messages").insert([{ conversation_id: convId, role: "user", content: text }, { conversation_id: convId, role: "assistant", content }]);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      autoTitle(convId!, text, content).catch(() => {});
      setSending(false); loadConvs(); return;
    }

    if (pc?.task && !goalText) {
      stopRef.current = false;
      setMessages(prev => [...prev, { role: "assistant", content: "", status: "Startet seinen Computer …" }]);
      await supabase.from("messages").insert({ conversation_id: convId, role: "user", content: text });
      const content = await runComputer(pc.task);
      setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content }]);
      await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content });
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      autoTitle(convId!, text, content).catch(() => {});
      setSending(false); loadConvs(); return;
    }

    if (songWish?.prompt && !goalText) {
      const { songSpec } = await import("@/lib/musik");
      const song: Song = { prompt: songWish.prompt, spec: songSpec(songWish.prompt, songWish.again ? { from: lastSong?.spec } : {}), createdAt: Date.now() };
      const content = kit.musicSaid(song.spec!);
      setMessages(prev => [...prev, { role: "assistant", content, song }]);
      const { data: rows } = await supabase.from("messages").insert([
        { conversation_id: convId, role: "user", content: text },
        { conversation_id: convId, role: "assistant", content, metadata: { song } },
      ]).select("id,role");
      const id = rows?.find(r => r.role === "assistant")?.id;
      if (id) setMessages(prev => prev.map(m => m.song === song ? { ...m, id } : m));
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      autoTitle(convId!, text, content).catch(() => {});
      setSending(false); loadConvs(); return;
    }


    // /code command – Meta Llama coding assistance
    const codeMatch = text.match(/^\/code\s+(.+)$/i);
    if (codeMatch) {
      const prompt = codeMatch[1].trim();
      const aiContent = await nvidiaLLM("meta/llama-3.3-70b-instruct", [{ role: "user", content: prompt }]);
      const userMsg: Msg = { role: "user", content: text };
      const aiMsg: Msg = { role: "assistant", content: aiContent };
      setMessages(prev => [...prev, aiMsg]);
      await supabase.from("messages").insert([
        { conversation_id: convId, role: "user", content: text },
        { conversation_id: convId, role: "assistant", content: aiContent },
      ]);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      setSending(false);
      loadConvs();
      return;
    }


    const buildContent = (raw: string) => {
      const txt = expandPastes(raw, attachments);
      if (!fileAtts.length) return txt;
      const parts: any[] = [{ type: "text", text: txt }];
      for (const a of fileAtts) {
        if (a.mime.startsWith("video/")) {
          parts.push({ type: "video_url", video_url: { url: a.url, name: a.name, mime: a.mime } });
          if (a.stills) parts.push({ type: "text", text: STILLS_NOTE }, { type: "image_url", image_url: { url: a.stills } });
        }
        else if (a.mime.startsWith("image/")) parts.push({ type: "image_url", image_url: { url: a.url } });
        else parts.push({ type: "text", text: `\n[Anhang: ${a.name} (${a.mime}) — ${a.url}]` });
      }
      return parts;
    };
    // Grafik-Wunsch (/grafik oder „zeichne …“, „mach ein Logo …“): als SVG-Auftrag an die KI.
    // /pixelbild: Pixelbild in fester Größe (1024×1024, „hd“ 1920×1080), als PNG oder P6 speicherbar.
    const pixelPrompt = pixelImagePrompt(text);
    const grafikMotif = pixelPrompt || wish || ownSkill || viaConnector ? null : grafikRequest(text, attachments.length > 0);
    const draftT = draftTheme(text);
    const userContentForAI = buildContent(ownSkill ? ownSkill.task || `Hilf mir mit dem Skill „${ownSkill.skill.name}“. Sag kurz, was du dafür von mir brauchst.` : viaConnector ? viaConnector.prompt : pixelPrompt ?? (draftT ? draftDeckPrompt(draftT) : grafikMotif ? grafikPrompt(grafikMotif) : text));
    setMessages(prev => [...prev, { role: "assistant", content: "" }]);
    // Nicht auf das Speichern warten: die KI-Anfrage startet sofort (spart eine Server-Runde).
    supabase.from("messages").insert({
      conversation_id: convId, role: "user", content: displayContent,
      metadata: attachments.length ? { attachments } : null,
    }).then(({ error }) => { if (error) console.warn("Nachricht nicht gespeichert", error.message); });
    setAttachments([]);

    if (goalText) setGoal({ text: goalText, step: 1, status: "läuft" });
    else setGoal(null);
    const history: ApiMsg[] = messages.filter(m => !(m as any).ad).map(toApi);
    history.push({ role: "user", content: userContentForAI });
    skillRef.current = ownSkill?.skill.name ?? null;
    const model3d = !goalText && convId && !ownSkill && !viaConnector ? kit.modelAnswer(text, kit.gamePics(history)) : null;
    if (model3d && convId) {
      setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content: model3d }]);
      await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: model3d });
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      loadConvs(); autoTitle(convId, text, "Bild als 3D-Figur").catch(() => {}); return;
    }
    if (wish && convId && !goalText) { await runImage(convId, wish, wish.mode === "edit" ? photoAtt?.url || lastPicture?.url : undefined); return; }
      // Große Bauwünsche (und Änderungen an einem Projekt aus diesem Chat) laufen an der Werkbank.
      const lastProject = [...messages].reverse().find(m => m.metadata?.projekt)?.metadata?.projekt as BankProject | undefined;
      const plain = !goalText && !ownSkill && !viaConnector && !attachments.length && !text.startsWith("/");
      const bigBuild = plain && kit.bankWish(text);
      const file = plain && !bigBuild && !lastProject && !loadBank(convId) ? kit.adoptFile(history, text) : null;
      const goesOn = plain && !bigBuild && (lastProject || loadBank(convId)) && kit.projectTalk(text);
      lastUserTextRef.current = text;
      if (convId && (bigBuild || goesOn || file)) {
        const S: BankState = lastProject && goesOn ? continueProject(lastProject, text) : goesOn ? loadBank(convId)! : file ? continueProject(file, text) : bank.begin(text);
        if (goesOn && !lastProject) { S.wish += "\n\nNEUE NACHRICHT DES NUTZERS (hat jetzt Vorrang): " + text; S.report = "Das Projekt lief zuletzt ohne Fehler. Setz jetzt die neue Nachricht um."; }
        autoTitle(convId, text, "Projekt").catch(() => {});
        await runBuild(convId, S, !!file);
      } else if (convId) await runAgent(convId, history, ownSkill || viaConnector ? String(ownSkill?.task || viaConnector?.prompt || "Los geht's") : text, goalText);
      if (convId) await workOff(convId);
    } catch (e) {
      console.error(e);
      toast.error("Verbindungsfehler");
    } finally {
      abortRef.current = null;
      sendingRef.current = false;
      setSending(false);
    }
  };

  /** Bild-Wunsch direkt ausführen: Prompt ausarbeiten, erstellen lassen, speichern. Zeigt alles in der letzten Nachricht. */
  /** „Neue Version“ am Song: im Verlauf behalten, damit überall dieselbe Version spielt. */
  const keepSong = async (m: Msg, spec: SongSpec) => {
    const song: Song = { prompt: m.song!.prompt, spec }, content = kit.musicSaid(spec);
    setMessages(prev => prev.map(x => (m.id ? x.id === m.id : x === m) ? { ...x, content, song: { ...x.song!, spec } } : x));
    if (m.id) await supabase.from("messages").update({ content, metadata: { ...(m.metadata ?? {}), song } }).eq("id", m.id);
  };
  const runImage = async (convId: string, wish: ImageWish, photoUrl?: string) => {
    const ctrl = new AbortController(); abortRef.current = ctrl; stopRef.current = false;
    const patch = (p: Partial<Msg>) => setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], role: "assistant", ...p }]);
    patch({ imagePending: { prompt: wish.prompt || "Bild bearbeiten" } });
    const recent = messages.slice(-6).map(m => `${m.role === "user" ? "Nutzer" : "Mythos"}: ${m.image ? `[Bild: ${m.image.prompt}] ` : ""}${forDisplay(m.content).slice(0, 400)}`).join("\n");
    const prompt = await writeImagePrompt(wish, recent);
    const r = ctrl.signal.aborted ? { error: "Abgebrochen." } : await makeImage({ ...wish, prompt, photoUrl, label: wish.prompt || prompt }, user!.id, ctrl.signal);
    const image = "url" in r ? r : undefined, content = "error" in r ? r.error : "";
    patch({ image, imagePending: undefined, content });
    await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content, metadata: image ? { image } : null });
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
    loadConvs();
    autoTitle(convId, wish.prompt || "Bild bearbeiten", prompt).catch(() => {});
  };

  /** Ein Modell-Aufruf mit Streaming in die letzte (leere) Assistent-Nachricht. null = fehlgeschlagen. */
  const streamOnce = async (apiMessages: ApiMsg[], convId: string, prefix = "", modelOverride?: string, build = false, bench?: BankState): Promise<StreamResult | null> => {
    const chosenModel = (profile as any)?.ai_model as string | undefined;
    const modelForCall = isPuterModel(chosenModel) ? chosenModel : undefined;
    // Bild-Wünsche laufen immer über die Chat-Funktion (dort sitzen Erkennung und Backup-Kette).
    const lastUser = [...apiMessages].reverse().find(m => m.role === "user");
    const lastUserText = typeof lastUser?.content === "string" ? lastUser.content
      : Array.isArray(lastUser?.content) ? (lastUser.content as { type?: string; text?: string }[]).find(p => p.type === "text")?.text ?? "" : "";
    const toChat = false;
    // Bild-Wunsch erkannt: Text vom Sprachmodell erst zeigen, wenn der Server das Bild übernommen hat.
    // Sonst antwortet eine alte Server-Version „nutze /image“, obwohl das Bild trotzdem kommt.
    const hasPicture = Array.isArray(lastUser?.content) && (lastUser.content as { type?: string }[]).some(p => p.type === "image_url");
    const expectImage = false && !hasPicture;
    // Agent mit Werkzeugen & Helfern: im Agent-Modus immer, im General-Modus automatisch bei Recherche
    // oder vielen/gleichartigen Aufgaben (wie Claude). Anhänge (Bilder/Videos) laufen über die Chat-Funktion.
    const hasAttachmentParts = Array.isArray(lastUser?.content) && (lastUser.content as { type?: string }[]).some(p => p.type !== "text");
    // Wetterfragen bleiben im Chat: dort gibt es echte Wetterdaten und die Wetter-Karte.
    const prevUserText = (() => { const u = apiMessages.filter(m => m.role === "user"); const p = u[u.length - 2]?.content; return typeof p === "string" ? p : ""; })();
    const asksWeather = !build && isWeatherQuestion(lastUserText, prevUserText);
    const autoAgent = !build && mode === "general" && !hasAttachmentParts && !lastUserText.startsWith("/") && !asksWeather && needsAgent(lastUserText);
    const weather = asksWeather ? await weatherHint(lastUserText, prevUserText) : undefined;
    const fnUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${((mode === "agent" && !build) || autoAgent) && !toChat ? "agent" : "chat"}`;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    // Schnelle Modelle schicken Hunderte Wortstücke pro Sekunde. Jedes einzeln zu zeichnen macht lange Chats ruckelig:
    // Text wird gesammelt und höchstens alle 45 ms gezeichnet, alles andere sofort (mit dem neuesten Text).
    let waitingText: string | null = null, paintTimer = 0;
    const applyLast = (patch: Partial<Msg>) => setMessages(prev => {
      const next = [...prev];
      next[next.length - 1] = { ...next[next.length - 1], role: "assistant", ...patch };
      return next;
    });
    const setLast = (patch: Partial<Msg>) => {
      window.clearTimeout(paintTimer); paintTimer = 0;
      const text = waitingText; waitingText = null;
      applyLast(text === null || "content" in patch ? patch : { content: text, ...patch });
    };
    let status = "";
    const paintText = (raw: string) => {
      // Bauen: nur die Sätze zeigen, den Code als Statuszeile („Schreibt welt.js …“).
      const v = build ? bankView(raw) : null, content = v ? v.say : raw;
      if (v && v.status !== status) { status = v.status; applyLast({ status }); }
      waitingText = content;
      if (!paintTimer) paintTimer = window.setTimeout(() => { paintTimer = 0; if (waitingText !== null) { const t = waitingText; waitingText = null; applyLast({ content: t }); } }, 45);
    };
    const flushText = () => { if (waitingText !== null) setLast({}); };
    // Kommt lange kein Wort (überlasteter Anbieter), geht dieselbe Frage einmal ganz schlank raus statt still zu hängen.
    let lean = false, late = false, call = new AbortController();
    ctrl.signal.addEventListener("abort", () => call.abort());
    const doFetch = () => fetch(fnUrl, {
      method: "POST",
      signal: call.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
      body: JSON.stringify({
        conversationId: convId,
        taskId: taskIdRef.current,
        userId: user?.id,
        personaId: personaId !== "none" ? personaId : undefined,
        model: modelForCall,
        mythos: modelOverride || mythosId,
        messages: (lean ? kit.leanTurn(apiMessages) : apiMessages).slice(-150),
        mode,
        weather,
      }),
    });

    let full = "", thinking = "";
    let measuredUsage: MythosUsage | undefined;
    let thinkStart = 0, thinkingMs = 0;
    let steps: string[] = [];
    let pendingImage: string | null = null;
    let serverReasons: string[] = [];
    let imageData: GeneratedImage | undefined;
    let weatherData: WeatherData | undefined;
    let agentsData: AgentStatus[] | undefined;
    let videoNotes: { name: string; text: string }[] = [];
    const t0 = Date.now();
    let firstWord = 0, sawDone = false;
    const heard = () => { window.clearTimeout(firstWord); firstWord = 0; };
    const waitForWord = () => { heard(); if (!prefix) firstWord = window.setTimeout(() => { late = true; call.abort(); }, lean ? 30_000 : 20_000); };
    try {
      reading: while (true) {
      waitForWord();
      try {
      // Automatisch neu versuchen: 429 (zu viele Anfragen) und kurze Server-Aussetzer (5xx, Zeitlimit, Netz).
      // Passiert still im Hintergrund – der User merkt davon nichts.
      const transient = (st: number) => st === 429 || st >= 500;
      let resp: Response | null = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        try { resp = await doFetch(); }
        catch (e) { if (late || (e as Error)?.name === "AbortError") throw e; resp = null; }
        // Token-Limit erreicht ist kein Aussetzer – nicht still wiederholen.
        if (resp && (!transient(resp.status) || resp.headers.get("x-mythos-limit"))) break;
        if (attempt < 3) await new Promise(r => setTimeout(r, [800, 2000, 4000][attempt]));
      }
      if (!resp) throw new Error("Netzwerkfehler");

      if (!resp.ok || !resp.body) {
        if (resp.status === 429 && resp.headers.get("x-mythos-limit")) {
          const info = await resp.json().catch(() => null) as { error?: string } | null;
          const text = info?.error || "Dein MythosAI-Token-Limit ist erreicht. Neue Aufgaben gehen wieder, sobald das Zeitfenster frei wird.";
          setLast({ content: "" + text });
          toast.error("Limit erreicht", { description: text, action: { label: "Nutzung ansehen", onClick: () => setUsageOpen(true) } });
          return { full: "", thinking: "", aborted: true };
        } else if (resp.status === 429) {
          toast.error("Zu viele Anfragen. Warte kurz und probier's nochmal.");
        } else if (resp.status === 402) {
          // Fallback to NVIDIA OSS model when credits are exhausted
          try {
            // Über den Server – der NVIDIA-Schlüssel ist nie im Browser.
            const asText = (c: unknown) => typeof c === "string" ? c : Array.isArray(c) ? c.map((p: { text?: string }) => p.text || "").join("\n") : "";
            const content = await nvidiaChat(apiMessages.map(m => ({ role: m.role, content: asText(m.content) })));
            setLast({ content });
            return { full: content, thinking: "", aborted: false };
          } catch (e) {
            console.error("Fallback error:", e);
            toast.error("Gerade ist kein Modell erreichbar", { description: "Bitte versuch es in einer Minute noch einmal." });
          }
        } else if (!prefix) {
          const info = await resp.json().catch(() => null) as { error?: string } | null;
          const why = resp.status === 401 ? "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an."
            : resp.status >= 500 ? "Der Server hat gerade ein Problem. Bitte versuch es gleich noch einmal."
            : info?.error || `Unerwartete Antwort (HTTP ${resp.status}).`;
          toast.error("Nachricht konnte nicht gesendet werden", { description: why });
        }
        // Bei einer Fortsetzung die schon geschriebene Antwort nie wegwerfen.
        if (!prefix) setMessages(prev => prev.slice(0, -1));
        return null;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n")) !== -1) {
          let line = buf.slice(0, idx); buf = buf.slice(idx + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") { sawDone = true; break; }
          try {
            const p = JSON.parse(json);
            heard();
            if (p.mythos_usage) { measuredUsage = p.mythos_usage; setLast({ metadata: { mythos_usage: measuredUsage } }); continue; }
            if (p.imagePending) { pendingImage = p.imagePending.prompt; setLast({ imagePending: p.imagePending }); continue; }
            if (p.imageFailed) {
              const { prompt, reasons } = p.imageFailed as { prompt: string; reasons?: string[] };
              pendingImage = null; serverReasons = reasons ?? [];
              imageData = { url: "", prompt, reasons: serverReasons.length ? serverReasons : ["Kein Anbieter hat ein Bild geliefert."] };
              setLast({ image: imageData, imagePending: undefined });
              continue;
            }
            if (p.tool) {
              // Werkzeug-Schritte erscheinen als Zeitleiste über der Antwort (wie bei Lovable).
              steps = [...steps, String(p.tool).replace(/^\p{Extended_Pictographic}\s*/u, "")];
              setLast({ steps });
              continue;
            }
            if (p.agents) { agentsData = p.agents; setLast({ agents: p.agents }); continue; }
            if (p.videoAnalysis) { videoNotes = [...videoNotes, p.videoAnalysis]; setLast({ videoNotes }); continue; }
            if (p.search) { setLast({ search: p.search }); continue; }
            if (p.weather) { weatherData = p.weather; rememberWeatherPlace(p.weather.place); setLast({ weather: p.weather }); continue; }
            if (p.image) { imageData = p.image; pendingImage = null; setLast({ image: p.image, imagePending: undefined }); continue; }
            // Only explicit public work summaries may be displayed, never raw model reasoning.
            const d = p.choices?.[0]?.delta;
            const r = typeof p.activity === "string" ? p.activity : "";
            if (r) {
              if (!thinkStart) thinkStart = Date.now();
              thinking += r; setLast({ thinking });
            }
            const c = d?.content;
            if (c) {
              if (thinkStart && !thinkingMs) { thinkingMs = Date.now() - thinkStart; setLast({ thinkingMs }); }
              full += c;
              // Das Modell hängt in einer Schleife: aufhören und den brauchbaren Teil behalten.
              const good = kit.runaway(full); if (good != null) { full = good; sawDone = true; reader.cancel().catch(() => {}); }
              if (bench && bank.heavy(bench, full)) { reader.cancel().catch(() => {}); heard(); return { full: "", thinking: "", aborted: false, rewrite: true }; }
              if (!expectImage || pendingImage || imageData) paintText(prefix ? kit.joinCut(prefix, full) : full);
            }
          } catch { /* Ignore malformed events rather than blocking every later token. */ }
        }
      }
      break;
      } catch (e) {
        // Nur die Frist ist abgelaufen (nicht „Stopp“): neu und schlank fragen.
        if (!late || ctrl.signal.aborted || full || imageData) throw e;
        late = false; call = new AbortController();
        if (lean) return { full: "❌ Antwort fehlgeschlagen", thinking: "", aborted: false }; // auch schlank kein Wort: runAgent wechselt Modell und wartet
        lean = true;
        continue reading;
      }
      }
      const cut = kit.dropBroken(full);
      if (cut.broken) sawDone = false;
      if (cut.text !== full) { full = cut.text; paintText(prefix ? kit.joinCut(prefix, full) : full); }
      flushText();
      if (thinkStart && !thinkingMs) { thinkingMs = Date.now() - thinkStart; setLast({ thinkingMs }); }
      // Bild-Wunsch, aber der Server hat nur Text geschickt (alte Server-Version) oder die Verbindung brach ab:
      // den Text verwerfen und das Bild direkt über image-gen holen (gleiche Kette: Nano Banana, dann FLUX).
      if (expectImage && !pendingImage && !imageData) {
        full = "";
        pendingImage = lastUserText.replace(/^\/image\s+/i, "").trim();
        setLast({ content: prefix, imagePending: { prompt: pendingImage } });
      }
      if (pendingImage && !imageData) {
        const prompt = pendingImage;
        const { data, error } = await supabase.functions.invoke("image-gen", { body: { prompt } });
        let body = data as { url?: string; reasons?: string[]; error?: string } | null;
        if (!body && error) body = await (error as { context?: Response }).context?.json?.().catch(() => null) ?? null;
        imageData = body?.url
          ? { url: body.url, prompt }
          : { url: "", prompt, reasons: [...serverReasons, ...(body?.reasons ?? []), ...(body?.reasons?.length ? [] : [body?.error || error?.message || "Kein Anbieter hat ein Bild geliefert."])] };
        setLast({ image: imageData, imagePending: undefined });
      }
      // Stream endete ohne [DONE] (z. B. Zeitlimit der Server-Funktion bei langer Arbeit): als unterbrochen
      // melden – runAgent setzt dann unauffällig an derselben Stelle fort.
      const interrupted = !sawDone && !!full && !imageData;
      return { full, image: imageData, weather: weatherData, agents: agentsData, thinking, thinkingMs, steps, aborted: false, usage: measuredUsage, interrupted, videoNotes: videoNotes.length ? videoNotes : undefined, workMs: Date.now() - t0 };
    } catch (e) {
      heard();
      flushText();
      if ((e as Error)?.name === "AbortError") {
        // Gestoppt: was schon da ist, bleibt stehen.
        if (!full && !imageData) { if (!prefix) setMessages(prev => prev.slice(0, -1)); return null; }
        return { full, image: imageData, weather: weatherData, agents: agentsData, thinking, thinkingMs, steps, aborted: true };
      }
      if (full || imageData) {
        // Verbindung mitten in der Antwort weg: Teilantwort behalten, runAgent macht automatisch weiter.
        return { full, image: imageData, weather: weatherData, agents: agentsData, thinking, thinkingMs, steps, aborted: false, interrupted: !!full };
      }
      if (prefix) return null; // Fortsetzung fehlgeschlagen: bisherige Antwort bleibt stehen
      setMessages(prev => prev.slice(0, -1));
      throw e;
    }
  };

  /** Welche Connectoren es gerade wirklich gibt – sonst hält sich Mythos an alte Chats oder Erinnerungen (z. B. „nur Higgsfield“). */
  const connectorsHint = () => {
    const states = connectorStates(getMcpServers());
    const line = (s: { name: string; state: string; tools: string[] }) =>
      `- ${s.name}: ${s.state}` + (s.tools.length ? ` (${s.tools.length} Werkzeuge: ${s.tools.slice(0, 15).join(", ")}${s.tools.length > 15 ? ", …" : ""})` : "");
    return "## Deine Connectoren (MCP) – aktueller Stand, nur diese Liste gilt\n" +
      (states.length ? states.map(line).join("\n") : "- Keine Connectoren eingerichtet.") +
      "\nFragt der Nutzer, womit du verbunden bist oder welche MCPs du hast, nenne genau diese Liste mit Stand. " +
      "Was in früheren Nachrichten oder Erinnerungen über Connectoren steht, kann veraltet sein – verlass dich nur hierauf. " +
      "Nicht verbundene Connectoren kannst du nicht benutzen; sag dem Nutzer, dass er sie unter Anpassungen → Connectoren anmelden oder prüfen kann.";
  };

  /** Zusätzliche Hinweise fürs Modell: eigene Anweisungen, Projekt, Werkzeuge und /goal. */
  /** Eigener Computer: jeder Schritt steht in der Statuszeile, zurück kommt die fertige Antwort mit Dateien. */
  const runComputer = async (task: string) => {
    const { computerInChat, pcAnswer } = await import("@/lib/cloudPc/inChat");
    return pcAnswer(await computerInChat(task, {
      status: (status) => setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], status }]),
      stopped: () => stopRef.current,
    }));
  };

  const buildHints = (
    tools: Awaited<ReturnType<typeof collectTools>>,
    goalNow: { text: string; step: number } | null,
    convId: string,
    history: ApiMsg[],
    usedServers: string[],
  ) => {
    const parts: string[] = [];
    // Nur mitschicken, was genau diese Frage braucht: Jede Anleitung zu viel kostet Sekunden bis zum ersten Wort.
    const ask = lastUserTextRef.current, before = [...messages].reverse().find(m => m.role === "assistant" && m.content)?.content || "";
    const edit = kit.editing(history);
    const need = kit.brief({ text: ask, recent: before, ui: SMART_UI_PROMPT, work: work.PROMPT, files: FILE_PROMPT, tools: kitTools(tools), used: usedServers, busy: !!goalNow || usedServers.length > 0, edit });
    const own = getInstructions();
    if (own) parts.push(`## Anweisungen des Nutzers\n${own}`);
    const proj = projectOfChat(convId);
    if (proj?.instructions) parts.push(`## Projekt „${proj.name}"\n${proj.instructions}`);
    // Eigene Skills: der passende ganz, die übrigen nur als Zeile – Mythos lädt sie bei Bedarf nach.
    const skills = getSkills(), forced = skills.filter(s => s.name === skillRef.current);
    const own2 = kit.skillHints(lastUserTextRef.current, skills);
    const used = forced.length ? forced : skills.filter(s => own2.used.includes(s.name));
    for (const s of used) parts.push(`## Skill des Nutzers: ${s.name}\n${s.text}`);
    parts.push(kit.toolsPrompt({ computer: edit ? "" : ask, image: true, skills: skills.filter(s => s.on !== false && !used.includes(s)).slice(0, 40).map(s => ({ name: s.name, description: s.description.slice(0, 160) })) }));
    parts.push(need.tools);
    if (need.servers) parts.push(connectorsHint());
    parts.push(need.files);
    // Spiele, Filme, Websites: fertige Engine statt alles selbst zu schreiben – auch bei Änderungswünschen an einer Datei aus diesem Chat.
    parts.push(kit.enginePrompt(ask, before, false, edit, getMcpServers().filter(s => s.enabled)));
    parts.push(need.ui, need.work);
    const status = checklistStatusPrompt(pinnedRef.current, convId);
    if (status) parts.push(status);
    if (need.about) parts.push(capabilitiesPrompt(SLASH_COMMANDS, isAdmin));
    // Modell-/Mythos-Wissen nur mitschicken, wenn es um Mythos selbst geht – hält die Anfrage klein.
    const lastAsk = lastUserTextRef.current.toLowerCase();
    if (/modell|model|mythos|wer bist du|was bist du|wie heißt du|welche ki|amber|spark|bolt|atlas|pebble|aufwand|abo|pro\b|light\b|preis|kostet|kannst du|funktion/.test(lastAsk)) parts.push(identityPrompt(mythosRef.current));
    if (goalNow) parts.push(kit.goalPrompt(goalNow.text, goalNow.step, GOAL_MAX_STEPS));
    return parts.filter(Boolean).join("\n\n");
  };

  /** Arbeitet so lange weiter, wie Werkzeug-Aufrufe oder ein /goal es verlangen. */
  /** Werkbank: großer Bauwunsch in echten Schritten. Jeder Schritt ist eine eigene Nachricht, danach läuft das Projekt und wird geprüft. */
  const runBuild = async (convId: string, S: BankState, adopted = false) => {
    stopRef.current = false; taskIdRef.current = crypto.randomUUID(); skillRef.current = null;
    const t0 = Date.now(), model = mythosId.replace(/:(?:instant|low)$/, ":normal");
    const put = (patch: Partial<Msg>) => setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], role: "assistant", ...patch } as Msg]);
    const save = (content: string, metadata: Record<string, unknown>) => supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content, metadata: metadata as never })
      .then(({ error }) => { if (error) console.warn("Schritt nicht gespeichert", error.message); });
    const finish = async (say: string) => {
      const files = S.good || S.files, project: BankProject | null = files["index.html"] ? { title: projectTitle(files), files, wish: S.wish, log: S.log.slice(-20) } : null;
      put({ content: say, status: undefined, metadata: { projekt: project, workMs: Date.now() - t0 } });
      await save(say, { projekt: project, workMs: Date.now() - t0 }); dropBank(convId);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId); loadConvs();
    };
    // Datei aus dem Chat übernommen: erst laufen lassen, damit Mythos den echten Fehler samt Zeile sieht, statt zu raten.
    if (adopted) {
      put({ content: "", status: "Startet die Datei und sucht den Fehler …" });
      const ctrl = new AbortController(); abortRef.current = ctrl;
      const run = await runBank(S, null, ctrl.signal);
      if (ctrl.signal.aborted) stopRef.current = true; else { bank.report(S, run, []); if (run.errors.length) S.good = null; }
    }
    for (let steps = 0; ; steps++) {
      let text = "";
      bank.hear(S, takeInbox());
      // Nie aufgeben: Pause, anderes Modell, weiter. Nur „Stopp“ beendet den Bau.
      for (let n = 0; !text && !stopRef.current; n++) {
        const next = n ? kit.noAnswerNext(n - 1, model, true) : null;
        if (next) {
          put({ content: "", status: next.note });
          for (const until = Date.now() + next.wait; Date.now() < until && !stopRef.current;) await new Promise(r => setTimeout(r, 200));
          if (stopRef.current) break;
        }
        const res = await streamOnce([{ role: "system", content: bank.system(S) }, { role: "user", content: bank.next(S) }], convId, "", next?.model || model, true, S).catch(() => null);
        // Wollte eine große Datei komplett neu schreiben: gestoppt, gleich noch einmal, nur mit den Änderungen.
        if (res?.rewrite) { put({ content: "", status: "Ändert nur die nötigen Stellen …" }); n = -1; continue; }
        if (res?.aborted) { stopRef.current = true; break; }
        if (!res) setMessages(prev => prev[prev.length - 1]?.role === "assistant" && !prev[prev.length - 1].content && !prev[prev.length - 1].metadata ? prev : [...prev, { role: "assistant", content: "" }]);
        else if (!kit.noAnswer(res.full)) text = res.full;
      }
      if (stopRef.current) { saveBank(convId, S); setMessages(prev => prev[prev.length - 1]?.role === "assistant" && !prev[prev.length - 1].metadata ? prev : [...prev, { role: "assistant", content: "" }]); await finish(S.good ? "Angehalten. Das ist der letzte Stand, der ohne Fehler lief. Schreib einfach, wie es weitergehen soll." : "Angehalten, bevor etwas Lauffähiges fertig war."); return; }
      const step = bank.take(S, text);
      const early = step.done && (S.n < 4 || /^FEHLER/m.test(S.report)) && ++S.idle < 3;
      if (step.done && !early && inboxRef.current.length) { put({ content: step.say || "", status: undefined }); if (step.say) await save(step.say, {}); setMessages(prev => [...prev, { role: "assistant", content: "" }]); continue; }
      if (step.done && !early) { await finish(step.say || "Fertig."); return; }
      const changed: BankMeta["changed"] = step.changed.map(c => ({ path: c.path, kind: c.kind, lines: c.lines, n: c.n }));
      put({ content: step.say, status: "Startet das Projekt und schaut, was zu sehen ist …", metadata: { bank: { n: S.n, changed } } });
      const ctrl = new AbortController(); abortRef.current = ctrl;
      const run = await runBank(S, step.check, ctrl.signal);
      if (ctrl.signal.aborted) { stopRef.current = true; continue; }
      bank.report(S, run, step.problems); if (early) S.report += "\nEs ist noch nicht fertig.";
      saveBank(convId, S);
      const meta: BankMeta = { n: S.n, changed, acts: S.acts, ok: !run.errors.length, note: run.errors.length ? "Fehler gefunden, wird behoben" : step.problems.length && !changed.length ? "nicht übernommen, wird wiederholt" : "läuft" };
      put({ status: undefined, metadata: { bank: meta } });
      if (step.say) await save(step.say, { bank: meta });
      if (steps + 1 >= MAX_STEPS) { setMessages(prev => [...prev, { role: "assistant", content: "" }]); await finish(run.errors.length && !S.good ? "Ich habe alle Schritte dieses Laufs verbraucht, und es läuft noch nicht. Schreib „weiter“, dann mache ich genau hier weiter." : "Das ist der Stand nach " + (steps + 1) + " Schritten, er läuft ohne Fehlermeldung. Sag mir, was als Nächstes besser werden soll."); return; }
      setMessages(prev => [...prev, { role: "assistant", content: "" }]);
    }
  };

  // ---------- Zwischennachrichten: sofort beantworten, während die Arbeit daneben weiterläuft ----------
  const inboxRef = useRef<string[]>([]);
  const messagesRef = useRef<Msg[]>(messages);
  messagesRef.current = messages;
  /** Was der Nutzer dazwischen geschrieben hat und jetzt in die Arbeit muss. */
  const takeInbox = () => inboxRef.current.splice(0);
  /** Nachricht während der Arbeit: Ein kleines schnelles Modell antwortet sofort, ein Wunsch geht an die laufende Aufgabe. */
  const sendSide = async (text: string) => {
    const id = crypto.randomUUID(), list = messagesRef.current, live = list[list.length - 1], convId = activeIdRef.current!;
    const direct = kit.sideWish(text); if (direct) inboxRef.current.push(text);
    // Immer vor die laufende Nachricht: Die bleibt die letzte und wird weiter gefüllt.
    setMessages(prev => [...prev.slice(0, -1), { role: "user", content: text }, { role: "assistant", content: "", metadata: { side: id } }, prev[prev.length - 1]]);
    const save = (role: "user" | "assistant", content: string) => supabase.from("messages").insert({ conversation_id: convId, role, content, metadata: { side: true } as never }).then(({ error }) => { if (error) console.warn("Nachricht nicht gespeichert", error.message); });
    void save("user", text);
    const from = list.map(m => m.role === "user" && !m.metadata?.auto && !m.metadata?.side).lastIndexOf(true);
    const done = list.slice(from + 1, -1).filter(m => m.role === "assistant" && m.content && !m.metadata?.side).map(m => m.content.replace(/```[\s\S]*?(?:```|$)/g, "").trim());
    const wish = lastUserTextRef.current || list[from]?.content || "";
    const answer = await Promise.race([
      askAI(kit.sideRules({ wish, doing: live?.status || live?.steps?.slice(-1)[0] || "", done }), [{ role: "user", content: text }], "v1:instant").catch(() => ""),
      new Promise<string>(r => setTimeout(() => r(""), 10_000)),
    ]);
    const said = kit.sideSplit(answer, text);
    if (said.task && !direct && !stopRef.current) inboxRef.current.push(said.task);
    setMessages(prev => prev.map(m => m.metadata?.side === id ? { ...m, content: said.text } : m));
    await save("assistant", said.text);
    // Die Arbeit war inzwischen fertig: den Wunsch gleich noch umsetzen.
    if (!sendingRef.current && inboxRef.current.length && !stopRef.current) {
      sendingRef.current = true; setSending(true);
      try { await workOff(convId); } catch (e) { console.error(e); toast.error("Verbindungsfehler"); }
      finally { abortRef.current = null; sendingRef.current = false; setSending(false); }
    }
  };
  /** Wünsche von unterwegs, die nach dem Ende der Aufgabe noch offen sind. */
  const workOff = async (convId: string) => {
    while (inboxRef.current.length && !stopRef.current) {
      await new Promise(r => setTimeout(r, 60)); // letzten Stand der Nachrichten abwarten
      const tasks = takeInbox(), text = tasks.join("\n"), list = messagesRef.current.filter(m => !(m as { ad?: boolean }).ad);
      const project = [...list].reverse().find(m => m.metadata?.projekt)?.metadata?.projekt as BankProject | undefined;
      setMessages(prev => [...prev, { role: "assistant", content: "" }]);
      if (project && kit.projectTalk(text)) { await runBuild(convId, continueProject(project, text)); continue; }
      await runAgent(convId, [...list.map(toApi), { role: "user", content: kit.sideNote(tasks).trim() }], text);
    }
  };
  /** Fertiges Projekt weiterbauen: gleicher Stand, neuer Wunsch zuerst. */
  const continueProject = (project: BankProject, text: string): BankState => Object.assign(bank.begin(project.wish), {
    files: { ...project.files }, good: { ...project.files }, log: [...project.log], n: 4,
    wish: project.wish + "\n\nNEUE NACHRICHT DES NUTZERS (hat jetzt Vorrang): " + text, report: "Das Projekt lief zuletzt ohne Fehler. Setz jetzt die neue Nachricht um.",
  });

  const runAgent = async (convId: string, history: ApiMsg[], userText: string, goalText?: string) => {
    stopRef.current = false;
    lastUserTextRef.current = userText;
    taskIdRef.current = crypto.randomUUID();
    const servers = getMcpServers().filter(s => s.enabled);
    const tools = servers.length ? await collectTools(servers) : [];
    let step = 1;
    let final = "";
    let badTools = 0;
    let repairs = 0;
    let patches = 0;
    let patchFix = "";
    // Ziel-Modus: frühere Schritte merken, damit Wiederholungen und leere Ankündigungen auffallen.
    const stepsDone: string[] = [];
    let pictures = 0, pcRuns = 0;
    const lastImg = (m: ApiMsg) => Array.isArray(m.content) ? (m.content as { type?: string; image_url?: { url?: string } }[]).find(p => p.type === "image_url")?.image_url?.url : undefined;
    let lastPicture = lastImg(history[history.length - 1]) || [...messages].reverse().find(m => m.image)?.image?.url || [...history].reverse().map(lastImg).find(Boolean);
    let stepImage = false, stepTool = false, weak = 0;
    // Ziele brauchen Platz zum Arbeiten: statt Instant/Low läuft derselbe Modelltyp auf Normal.
    const goalModel = goalText && /:(?:instant|low)$/.test(mythosId) ? mythosId.replace(/:.*/, ":normal") : undefined;
    const usedServers: string[] = [];
    const names = [kit.PC_TOOL, kit.IMAGE_TOOL, kit.SKILL_TOOL, kit.SHOW_TOOL, ...tools.map(t => t.key)];
    // Selbstständige Schritte ohne /goal: nur wenn Mythos am Ende „[WEITER: …]“ schreibt.
    let auto = 0;
    const stopped = () => { if (goalText || auto) setGoal(g => g && { ...g, status: "gestoppt" }); };
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const news = turn ? takeInbox() : [];
      if (news.length) history.push({ role: "user", content: kit.sideNote(news).trim() });
      const hints = buildHints(tools, goalText ? { text: goalText, step } : null, convId, history, usedServers);
      // Hinweise als eigene System-Nachricht direkt vor der letzten Nutzer-Nachricht – so bleiben Slash-Befehle unverändert.
      const apiMessages = hints && !/^\//.test(userText)
        ? kit.lastTurn([...history.slice(0, -1), { role: "system", content: hints }, history[history.length - 1]], { edits: true })
        : kit.slimHistory(history);
      let res = await streamOnce(apiMessages, convId, "", goalModel);
      // Kein Anbieter hat geantwortet: von selbst weiter versuchen (anderes Modell, schlanke Anfrage, längere Pausen).
      for (let n = 0; res && !res.aborted && !stopRef.current && kit.noAnswer(res.full); n++) {
        const next = kit.noAnswerNext(n, goalModel || mythosId, !!goalText || auto > 0);
        if (!next) break;
        setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content: "", status: next.note }]);
        for (const until = Date.now() + next.wait; Date.now() < until && !stopRef.current;) await new Promise(r => setTimeout(r, 200));
        if (stopRef.current) { res = null; setMessages(prev => prev.slice(0, -1)); break; }
        res = await streamOnce(next.lean ? kit.leanTurn(apiMessages) : apiMessages, convId, "", next.model);
      }
      if (!res) { stopped(); break; }
      if (kit.noAnswer(res.full)) {
        // Ehrlich sagen und nicht speichern: Eine Fehlerzeile ist keine Antwort und gehört nicht in den Verlauf.
        const retry = async () => {
          if (sendingRef.current) return;
          sendingRef.current = true; setSending(true);
          setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content: "" }]);
          try { await runAgent(convId, history, userText, goalText); } catch (e) { console.error(e); toast.error("Verbindungsfehler"); }
          finally { abortRef.current = null; sendingRef.current = false; setSending(false); }
        };
        setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content: kit.NO_ANSWER_TEXT, retry }]);
        stopped(); break;
      }
      // Abgeschnittener Code (offener ```-Block, HTML ohne </html>): automatisch an derselben Stelle weiterschreiben lassen.
      // Auch nach Verbindungsabbruch/Zeitlimit (interrupted) unauffällig weiterschreiben lassen.
      for (let more = 0; more < MAX_CONTINUE && !res.aborted && !stopRef.current && (res.interrupted || looksCut(res.full) || (more < 2 && kit.proseCut(res.full))); more++) {
        const next = await streamOnce([
          ...apiMessages,
          { role: "assistant", content: res.full },
          { role: "user", content: CONTINUE_PROMPT },
        ], convId, res.full);
        if (!next || !next.full) break;
        res.full = kit.joinCut(res.full, next.full);
        if (next.usage?.measured) res.usage = { measured: true, input_tokens: (res.usage?.input_tokens ?? 0) + (next.usage.input_tokens ?? 0), output_tokens: (res.usage?.output_tokens ?? 0) + (next.usage.output_tokens ?? 0), total_tokens: (res.usage?.total_tokens ?? 0) + (next.usage.total_tokens ?? 0) };
        res.interrupted = next.interrupted;
        if (next.aborted) { res.aborted = true; break; }
      }
      // „Let me build this …“ und dann Schluss: Das Ergebnis sofort nachholen, in derselben Nachricht.
      const push = !res.aborted && !stopRef.current && !res.interrupted && !res.image && !res.weather ? kit.promised(userText, res.full) : "";
      if (push) {
        const said = res.full.trim() + "\n\n";
        for (let more = 0, ask = push; more < 5 && !stopRef.current; more++, ask = CONTINUE_PROMPT) {
          const next = await streamOnce([...apiMessages, { role: "assistant", content: res.full }, { role: "user", content: ask }], convId, more ? res.full : said);
          if (!next?.full) break;
          res.full = more ? kit.joinCut(res.full, next.full) : said + next.full;
          if (next.aborted) { res.aborted = true; break; }
          if (!next.interrupted && !looksCut(res.full)) break;
        }
      }
      res.full = renameLegacyModels(res.full);
      // Nur die geänderten Stellen kamen an: Hier entsteht daraus wieder die ganze Datei.
      const patch = kit.applyAnswer(res.full, history);
      if (patch) {
        const again = !!patch.failed.length && patches < 2 && !res.aborted && !stopRef.current;
        if (again && !patch.applied) {
          patches++;
          history.push({ role: "assistant", content: res.full }, { role: "user", content: kit.editFix(patch.failed) });
          setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content: "" }]);
          continue;
        }
        res.full = patch.applied ? patch.text : patch.text + "\n\nIch habe die Stelle in der Datei nicht sicher gefunden, deshalb ist nichts geändert. Schreib „neu schreiben“, dann baue ich die Datei komplett neu.";
        setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], content: res.full }]);
        if (again) patchFix = kit.editFix(patch.failed);
      }
      // Eigene Bilder im Spiel: Platzhalter „mythos-bild-1“ durch die echte Adresse ersetzen.
      if (/mythos-bild-\d/.test(res.full)) {
        res.full = kit.fillPics(res.full, kit.gamePics(history));
        setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], content: res.full }]);
      }
      if (res.full || res.image || res.weather) {
        await supabase.from("messages").insert({
          conversation_id: convId, role: "assistant", content: res.full,
          metadata: { workMs: res.steps?.length ? res.workMs : undefined, videoNotes: res.videoNotes, image: res.image, weather: res.weather, agents: res.agents, thinking: res.thinking || undefined, thinkingMs: res.thinkingMs || undefined, steps: res.steps?.length ? res.steps : undefined, goal: goalText ? step : undefined, mythos_usage: res.usage },
        });
      }
      history.push({ role: "assistant", content: res.full });
      final = res.full;
      if (res.aborted || stopRef.current) { stopped(); break; }

      // Ein Teil der Änderungen hat nicht gepasst: den Rest still nachholen, bevor irgendetwas geprüft wird.
      if (patchFix) {
        const fix = patchFix, meta = { auto: true, selfCheck: true };
        patchFix = ""; patches++;
        setMessages(prev => [...prev, { role: "user", content: fix, metadata: meta }, { role: "assistant", content: "" }]);
        await supabase.from("messages").insert({ conversation_id: convId, role: "user", content: fix, metadata: meta });
        history.push({ role: "user", content: fix });
        continue;
      }

      const call = kit.findCall(res.full, names);
      // Eingebaute Werkzeuge: Skill nachladen oder ein echtes Bild erstellen.
      if (call && call.name === kit.SHOW_TOOL) {
        const args = (call.arguments || {}) as { dienst?: string; name?: string };
        const shown = kit.showTools(kitTools(tools), String(args.dienst || args.name || ""));
        if (shown.server && !usedServers.includes(shown.server)) usedServers.push(shown.server);
        setMessages(prev => [...prev, { role: "assistant", content: "", status: shown.server ? `Öffnet ${shown.server} …` : undefined }]);
        history.push({ role: "user", content: `Ergebnis von Werkzeug ${call.name}:\n${shown.text}` });
        if (stopRef.current) { setMessages(prev => prev.slice(0, -1)); stopped(); break; }
        continue;
      }
      if (call && call.name === kit.PC_TOOL) {
        const args = (call.arguments || {}) as { aufgabe?: string; task?: string };
        setMessages(prev => [...prev, { role: "assistant", content: "", status: "Startet seinen Computer …" }]);
        const result = ++pcRuns > 2 ? "Der Computer war in dieser Aufgabe schon zweimal an. Antworte jetzt mit dem, was du hast." : await runComputer(String(args.aufgabe || args.task || userText));
        history.push({ role: "user", content: `Ergebnis von Werkzeug ${call.name}:\n${result.slice(0, 12000)}\n\nAntworte jetzt dem Nutzer damit. Dateien, die er bekommen soll, schreibst du vollständig als Datei-Block.` });
        setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], status: undefined }]);
        if (stopRef.current) { setMessages(prev => prev.slice(0, -1)); stopped(); break; }
        continue;
      }
      if (call && (call.name === kit.SKILL_TOOL || call.name === kit.IMAGE_TOOL)) {
        const args = (call.arguments || {}) as { name?: string; prompt?: string; width?: number; height?: number; edit?: boolean };
        let result: string;
        if (call.name === kit.SKILL_TOOL) {
          const s = getSkills().find(x => x.name.toLowerCase() === String(args.name || "").toLowerCase() || x.id === String(args.name || "").toLowerCase());
          result = s ? s.text : "Diesen Skill gibt es nicht.";
          setMessages(prev => [...prev, { role: "assistant", content: "" }]);
        } else {
          const ctrl = new AbortController(); abortRef.current = ctrl;
          setMessages(prev => [...prev, { role: "assistant", content: "", imagePending: { prompt: String(args.prompt || "") } }]);
          const r = pictures >= MAX_PICTURES ? { error: "In dieser Aufgabe sind schon genug Bilder entstanden. Mach ohne weiteres Bild weiter." }
            : await makeImage({ mode: args.edit ? "edit" : "create", prompt: String(args.prompt || userText), width: args.width, height: args.height, photoUrl: lastPicture }, user!.id, ctrl.signal);
          if ("url" in r) {
            pictures++; stepImage = true; lastPicture = r.url;
            const image = { url: r.url, prompt: r.prompt };
            setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content: "", image }, { role: "assistant", content: "" }]);
            await supabase.from("messages").insert({ conversation_id: convId, role: "assistant", content: "", metadata: { image } });
            result = `Das Bild ist fertig und der Nutzer sieht es schon. Adresse (zum Einbauen in Dateien): ${r.url}\nSchreib das Bild nicht noch einmal hin.`;
          } else {
            setMessages(prev => [...prev.slice(0, -1), { role: "assistant", content: "" }]);
            result = `Kein Bild: ${r.error}\nSag das dem Nutzer ehrlich mit dem Link, versuch es nicht noch einmal und mach mit dem Rest weiter.`;
          }
        }
        history.push({ role: "user", content: `Ergebnis von Werkzeug ${call.name}:\n${result}` });
        if (stopRef.current) { setMessages(prev => prev.slice(0, -1)); stopped(); break; }
        continue;
      }
      const entry = call ? tools.find(t => t.key === call.name) : undefined;
      // Erfundenes oder kaputtes Werkzeug: nichts anzeigen, dem Modell still sagen, was es gibt, und neu antworten lassen.
      if (call && !entry) {
        if (++badTools > MAX_BAD_TOOLS) break;
        const fix = (call.name ? `Das Werkzeug „${call.name}" gibt es hier nicht.` : "Dein Werkzeug-Block war ungültig.") +
          (tools.length ? ` Verfügbar sind nur: ${tools.map(t => t.key).join(", ")}.` : " In diesem Chat sind keine Werkzeuge verbunden.") +
          " Schreibe keinen Werkzeug-Block mehr dafür, sondern antworte direkt als Text.";
        // Bestand die Antwort nur aus dem Block, die leere Blase gleich weiterverwenden.
        const keep = forDisplay(res.full).trim() || res.image || res.weather;
        setMessages(prev => keep ? [...prev, { role: "assistant", content: "" }] : [...prev.slice(0, -1), { role: "assistant", content: "" }]);
        history.push({ role: "user", content: fix });
        continue;
      }
      if (call && entry) {
        // Während der Connector arbeitet, sagt die Statuszeile, worauf gewartet wird.
        const setStatus = (status?: string) => setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], status }]);
        if (!usedServers.includes(entry.server.name)) usedServers.push(entry.server.name);
        setStatus(`Wartet auf ${entry.server.name} …`);
        let result: string;
        try {
          result = await callTool(entry.server, entry.tool.name, call.arguments);
        } catch (e) { result = "FEHLER: " + ((e as Error)?.message || "unbekannt"); }
        setStatus();
        result = result.slice(0, 12000) || "(leer)";
        const meta = { tool: call.name, args: call.arguments as any };
        setMessages(prev => [...prev, { role: "tool", content: result, metadata: meta }, { role: "assistant", content: "" }]);
        await supabase.from("messages").insert({ conversation_id: convId, role: "tool", content: result, metadata: meta });
        history.push({ role: "user", content: `Ergebnis von Werkzeug ${call.name}:\n${result}` });
        stepTool = true;
        if (stopRef.current) { setMessages(prev => prev.slice(0, -1)); break; }
        continue;
      }

      // Selbst prüfen: Dateien testen (Würfel zählen, HTML starten) – bei Problemen bessert Mythos selbst nach.
      if (repairs < MAX_REPAIRS && /```/.test(res.full)) {
        setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], status: "Testet das Ergebnis …" }]);
        const problems = await checkAnswer(res.full).catch(() => [] as string[]);
        setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], status: undefined }]);
        if (problems.length && !stopRef.current) {
          repairs++;
          const fix = repairPrompt(problems, repairs);
          const meta = { auto: true, selfCheck: true };
          setMessages(prev => [...prev, { role: "user", content: fix, metadata: meta }, { role: "assistant", content: "", status: kit.fixStatus(problems, repairs) }]);
          await supabase.from("messages").insert({ conversation_id: convId, role: "user", content: fix, metadata: meta });
          history.push({ role: "user", content: fix });
          continue;
        }
      }

      if (goalText) {
        const check = kit.goalCheck(res.full, { step, before: stepsDone, image: stepImage, tool: stepTool });
        stepsDone.push(res.full); stepImage = false; stepTool = false;
        weak = check.weak ? weak + 1 : 0;
        // Meldet Mythos dreimal hintereinander „fertig“ oder liefert nichts Neues, endet das Ziel statt Kontingent zu verbrauchen.
        if (weak >= 3 && !GOAL_DONE.test(res.full)) { setGoal(g => g && { ...g, status: "limit", weak: true }); break; }
        if (check.done || (weak >= 3 && GOAL_DONE.test(res.full))) { setGoal(g => g && { ...g, status: "erreicht" }); toast.success("🎯 Ziel erreicht"); break; }
        if (step >= GOAL_MAX_STEPS) { setGoal(g => g && { ...g, status: "limit" }); break; }
        step++;
        setGoal(g => g && { ...g, step });
        const cont = kit.goalStep(goalText, step, check);
        const meta = { auto: true, step };
        setMessages(prev => [...prev, { role: "user", content: cont, metadata: meta }, { role: "assistant", content: "" }]);
        await supabase.from("messages").insert({ conversation_id: convId, role: "user", content: cont, metadata: meta });
        history.push({ role: "user", content: cont });
        continue;
      }
      // Große Aufgabe ohne /goal: Mythos hat „[WEITER: …]“ geschrieben → automatisch weiterarbeiten lassen.
      const nextStep = work.next(res.full);
      if (nextStep && auto < work.MAX_STEPS && !stopRef.current) {
        auto++;
        setGoal({ text: userText.replace(/\s+/g, " ").slice(0, 120), step: auto + 1, status: "läuft", auto: true });
        const cont = `Weiter: ${nextStep}`;
        const meta = { auto: true, step: auto + 1 };
        setMessages(prev => [...prev, { role: "user", content: cont, metadata: meta }, { role: "assistant", content: "" }]);
        await supabase.from("messages").insert({ conversation_id: convId, role: "user", content: cont, metadata: meta });
        history.push({ role: "user", content: cont });
        continue;
      }
      if (auto) setGoal(g => g && g.auto ? { ...g, status: nextStep ? "limit" : "erreicht" } : g);
      break;
    }
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
    loadConvs();
    if (!final) return;
    if (adDue(isAdmin ? "admin" : sub.tier)) { const o = window.location.origin; pickAd(o).then(ad => setMessages(prev => [...prev, { role: "assistant", content: adMarkdown(ad, o), ad: true } as any])); }
    supabase.functions.invoke("extract-memory", { body: { text: userText } }).catch(() => {});
    autoTitle(convId, userText, final).catch(() => {});
    if (goalText) return;
    suggestBodyRef.current = { messages: [...history.slice(-6).map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : userText })), { role: "assistant", content: final }] };
    loadSuggestions();
  };

  const loadSuggestions = () => {
    if (!suggestBodyRef.current) return;
    setSuggestLoading(true);
    supabase.functions.invoke("suggest", { body: suggestBodyRef.current })
      .then(({ data }) => { if (data?.items?.length) setSuggestions(data.items); })
      .catch(() => {})
      .finally(() => setSuggestLoading(false));
  };

  const stop = () => {
    stopRef.current = true; inboxRef.current = [];
    abortRef.current?.abort();
    // Wartende Nachrichten bleiben stehen (wie bei Claude) – sie gehen raus, sobald du sie abschickst.
    queuePausedRef.current = true;
  };
  const queuePausedRef = useRef(false);

  useEffect(() => { if (input) setSuggestions([]); }, [input]);
  useEffect(() => { setSuggestions([]); suggestBodyRef.current = null; }, [activeId]);

  const copyMessage = async (text: string) => {
    if (await copyText(text)) toast.success("Kopiert"); else toast.error("Kopieren fehlgeschlagen");
  };

  const exportChat = () => {
    if (!messages.length) { toast.error("Nichts zu exportieren"); return; }
    const conv = convs.find(c => c.id === activeId);
    const md = `# ${conv?.title || "Mythos AI Chat"}\n\n_Exportiert: ${new Date().toLocaleString("de-DE")}_\n\n---\n\n` +
      messages.map(m => `## ${m.role === "user" ? "Du" : "Mythos AI"}\n\n${m.content}${m.image ? `\n\n![${m.image.prompt}](${m.image.url})` : ""}`).join("\n\n---\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${(conv?.title || "chat").replace(/[^a-z0-9]+/gi, "_")}.md`;
    a.click(); URL.revokeObjectURL(url);
  };

  useEffect(() => { sendRef.current = send; });

  // Checklisten im Verlauf nur als Hinweis zeigen – die aktuelle ist unten angeheftet.
  useEffect(() => { smartUIOptions.pinChecklists = true; return () => { smartUIOptions.pinChecklists = false; }; }, []);
  const pinned = useMemo(() => latestChecklist(messages), [messages]);
  const repairs = useMemo(() => repairView(messages, sending), [messages, sending]);
  const [viewAtt, setViewAtt] = useState<ViewFile | null>(null);
  const [usageOpen, setUsageOpen] = useState(false);
  const chatFiles = useMemo(() => filesOfChat(messages), [messages]);
  const [filesOpen, setFilesOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const openChatFile = (f: { name: string; content: string; base64: boolean }) => {
    const p = prepareFile(f.name, f.content, f.base64);
    setFilesOpen(false);
    setViewAtt({ name: f.name, content: p.content, base64: f.base64, blob: p.blob, note: p.note });
  };
  const openAttachment = (a: Attachment) => typeof a.text === "string"
    ? setViewAtt({ name: a.name + ".txt", content: a.text, base64: false, blob: new Blob([a.text], { type: "text/plain;charset=utf-8" }), note: `${a.text.split("\n").length} Zeilen` })
    : setViewAtt({ name: a.name, content: "", base64: false, blob: null, url: a.url, mime: a.mime,
    note: a.mime.startsWith("video/") ? "Video" : undefined });
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;

  // Buttons in der intelligenten Oberfläche (```mythos-ui) schicken ihren Text als neue Nachricht.
  useEffect(() => {
    const onSmart = (e: Event) => {
      const t = (e as CustomEvent<string>).detail; if (!t || !visibleRef.current) return;
      // Schreibt Mythos gerade noch, geht der Klick nicht verloren: Er wird direkt danach gesendet.
      if (sendingRef.current || sendingStateRef.current) enqueueRef.current?.(t);
      else sendRef.current?.(t);
    };
    window.addEventListener(SMART_UI_SEND, onSmart);
    return () => window.removeEventListener(SMART_UI_SEND, onSmart);
  }, []);
  const enqueueRef = useRef<((t: string) => void) | null>(null);
  const sendingStateRef = useRef(false);
  sendingStateRef.current = sending;


  // /app?mode=support (Minecraft-Link) stellt den Modus für den neuen Chat ein.
  useEffect(() => {
    const m = searchParams.get("mode");
    if (!visible || !m || searchParams.get("q") || chatId || !MODES.some(x => x.value === m)) return;
    setMode(m);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, chatId]);

  // Von der Startseite: /app?open=connectors öffnet direkt den Connector-Store.
  useEffect(() => {
    const want = searchParams.get("open");
    if (!visible || !want || !["connectors", "customize", "projects", "artifacts"].includes(want)) return;
    if (want === "connectors" || want === "customize") { setCustomizeTab("connectors"); setCustomizeStore(want === "connectors"); setDialog("customize"); } else setDialog(want as "projects" | "artifacts");
    const next = new URLSearchParams(searchParams); next.delete("open");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Von der Startseite: /app?q=... schickt die Nachricht direkt in einem neuen Chat ab.
  const startedFromHomeRef = useRef(false);
  useEffect(() => {
    const q = searchParams.get("q");
    if (!visible || !q || startedFromHomeRef.current || !user || sub.loading || chatId) return;
    startedFromHomeRef.current = true;
    const m = searchParams.get("mode");
    if (m && MODES.some(x => x.value === m)) setMode(m);
    setSearchParams({}, { replace: true });
    setTimeout(() => sendRef.current?.(q), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, user, sub.loading, chatId]);

  
    useEffect(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
      }
    }, [input]);

  useEffect(() => {
    const q = convSearch.trim();
    if (q.length < 2 || !user) { setContentHits(new Set()); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from("messages").select("conversation_id")
        .ilike("content", `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`).limit(300);
      setContentHits(new Set((data || []).map((m: { conversation_id: string }) => m.conversation_id)));
    }, 300);
    return () => clearTimeout(t);
  }, [convSearch, user]);

  const filteredConvs = convSearch
    ? convs.filter(c => c.title.toLowerCase().includes(convSearch.toLowerCase()) || contentHits.has(c.id))
    : convs;

  const enqueue = (text: string) => { queuePausedRef.current = false; setQueue((q) => [...q, { id: Math.random().toString(36).slice(2), text, chat: activeId }]); };
  enqueueRef.current = enqueue;
  const myQueue = queue.filter((q) => q.chat === activeId);
  const occupied = sending || (myQueue.length > 0 && !queuePausedRef.current);
  useEffect(() => { onBusy(occupied); }, [occupied]); // eslint-disable-line react-hooks/exhaustive-deps
  // Warteschlange abarbeiten, sobald die aktuelle Antwort wirklich fertig ist (inkl. Selbstprüfung).
  // Kurz warten und erst dann nehmen: so geht nichts verloren, wenn direkt danach noch etwas läuft.
  const [queueTick, setQueueTick] = useState(0);
  useEffect(() => {
    if (sending || queuePausedRef.current || loadingChat) return;
    const next = queue.find((q) => q.chat === activeId);
    if (!next) return;
    const t = setTimeout(() => {
      if (sendingRef.current) { setQueueTick((n) => n + 1); return; }
      setQueue((q) => q.filter((x) => x.id !== next.id));
      void send(next.text);
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending, queue, activeId, queueTick, loadingChat]);

  const submitOrQueue = () => {
    const text = input.trim();
    if (!text) return;
    // Mythos arbeitet: sofort beantworten, die Arbeit läuft weiter. Nur Befehle und Anhänge warten, bis er fertig ist.
    if (sending) { setInput(""); if (activeId && !text.startsWith("/") && !attachments.length) { followRef.current = true; void sendSide(text); } else enqueue(text); return; }
    queuePausedRef.current = false;
    send();
  };

  const displayName = profile?.display_name || user?.email?.split("@")[0] || "Account";

  const activeProject = projects.find(p => p.id === projectId) || null;
  const sidebarConvs = activeProject ? filteredConvs.filter(c => activeProject.chatIds.includes(c.id)) : filteredConvs;

  const rows = chatRows(sidebarConvs, activeProject ? { repos: accountLists.repos } : {
    repos: accountLists.repos, pins: convSearch ? [] : pins, filter: chatFilter,
    pc: convSearch ? accountLists.pc.map(p => ({ ...p, chats: p.chats.filter(c => (c.title + " " + p.name).toLowerCase().includes(convSearch.toLowerCase())) })) : accountLists.pc,
  });
  const recentRows = rows.recent;
  const pickFilter = (f: ChatFilter) => { setChatFilter(f); setChatFilterState(f); };

  const chatRow = (c: ChatRow, pinned: boolean) => (
            <div
              key={c.id}
              className={`group flex items-center gap-2 rounded-lg pl-3 pr-1 py-2 text-sm cursor-pointer transition-colors ${
                activeId === c.id ? "bg-white/10 text-foreground" : "hover:bg-white/5 text-foreground/80"
              }`}
              onClick={() => renaming?.id !== c.id && (c.pc ? nav(`/code?project=${encodeURIComponent(c.pc.project)}&chat=${encodeURIComponent(c.pc.chat)}`) : openChat(c.id))}
              title={c.pc ? `Mythos Code · ${c.pc.name}` : undefined}
            >
              {pinned && (c.code ? <Code2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Code" /> : <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />)}
              {renaming?.id === c.id ? (
                <input
                  autoFocus
                  value={renaming.value}
                  maxLength={80}
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenaming({ id: c.id, value: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") renameChat(c.id, renaming.value);
                    if (e.key === "Escape") setRenaming(null);
                  }}
                  onBlur={() => renameChat(c.id, renaming.value)}
                  className="flex-1 min-w-0 bg-white/10 rounded px-1.5 py-0.5 text-sm outline-none ring-1 ring-primary/50"
                  aria-label="Neuer Chatname"
                />
              ) : (
                <span className="truncate flex-1" onDoubleClick={(e) => { e.stopPropagation(); if (!c.pc) setRenaming({ id: c.id, value: c.title }); }}>{c.title}</span>
              )}
              {(working.includes(c.id) || (sending && activeId === c.id)) && <Loader2 className="h-3 w-3 shrink-0 animate-spin text-foreground/50" aria-label="Mythos arbeitet hier" />}
              {c.code && !pinned && renaming?.id !== c.id && <Code2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Code" />}
              {renaming?.id !== c.id && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      onClick={(e) => e.stopPropagation()}
                      className="md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100 transition-opacity p-1 rounded hover:bg-white/10"
                      aria-label="Chat-Optionen"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenuItem onSelect={() => togglePin(c.id)}>
                      {pinned ? <PinOff className="h-4 w-4 mr-2" /> : <Pin className="h-4 w-4 mr-2" />} {pinned ? "Nicht mehr anpinnen" : "Anpinnen"}
                    </DropdownMenuItem>
                    {!c.pc && <>
                    <DropdownMenuItem onSelect={() => setTimeout(() => setRenaming({ id: c.id, value: c.title }), 0)}>
                      <Pencil className="h-4 w-4 mr-2" /> Umbenennen
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setConfirmDelete({ id: c.id, title: c.title })} className="text-destructive focus:text-destructive">
                      <Trash2 className="h-4 w-4 mr-2" /> Löschen
                    </DropdownMenuItem>
                    </>}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
  );

  const NavItem = ({ icon: Icon, label, onClick, badge, active }: { icon: typeof Plus; label: string; onClick: () => void; badge?: string; active?: boolean }) => (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-[15px] text-left transition-colors ${active ? "bg-white/10" : "hover:bg-white/5"} text-foreground/90`}
    >
      <Icon className="h-[18px] w-[18px] shrink-0 text-foreground/80" />
      <span className="truncate">{label}</span>
      {badge && <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] text-foreground/70">{badge}</span>}
    </button>
  );

  // Handy: die ganze Seitenleiste scrollt als ein Stück (Kopf, Menü und Chats zusammen).
  // Desktop: Kopf und Menü bleiben stehen, nur die Chat-Liste scrollt.
  const SidebarContentBlock = (
    <div className="block md:flex md:flex-col h-full min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] md:overflow-hidden">
      {/* Kopfzeile wie bei Claude: einklappen, zurück/vor, Chat/Code */}
      <div className="flex items-center gap-0.5 pl-2 pr-10 md:pr-2 pt-2 pb-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 hidden md:inline-flex" onClick={() => setSidebarCollapsed(true)} aria-label="Seitenleiste einklappen">
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Seitenleiste einklappen</TooltipContent>
        </Tooltip>
        <Link to="/" className="md:hidden flex items-center px-1 whitespace-nowrap shrink-0" aria-label="Startseite"><LogoMark size="sm" /></Link>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => nav(-1)} aria-label="Zurück"><ArrowLeft className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => nav(1)} aria-label="Vor"><ArrowRight className="h-4 w-4 opacity-60" /></Button>
        <div className="ml-auto flex items-center rounded-xl bg-white/5 p-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex h-7 w-8 items-center justify-center rounded-lg bg-white/10"><MessageSquare className="h-4 w-4" /></span>
            </TooltipTrigger>
            <TooltipContent side="bottom">Chat</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button onClick={() => nav("/code")} className="flex h-7 w-8 items-center justify-center rounded-lg text-foreground/60 hover:text-foreground" aria-label="Code">
                <Code2 className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Mythos Code</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Suchen */}
      <div className="px-2 pb-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            ref={searchRef}
            value={convSearch}
            onChange={(e) => setConvSearch(e.target.value)}
            placeholder="Suchen (Strg+K)"
            className="w-full bg-white/[0.04] border border-white/10 rounded-xl pl-9 pr-2 py-2 text-[15px] placeholder:text-muted-foreground focus:outline-none focus:border-white/25"
          />
        </div>
      </div>

      {/* Hauptmenü */}
      <div className="px-2 space-y-0.5">
        <button onClick={() => { setProjectId(null); newChat(); }} className="w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-[15px] text-left hover:bg-white/5">
          <span className="flex h-[22px] w-[22px] -ml-0.5 items-center justify-center rounded-full bg-white/10"><Plus className="h-3.5 w-3.5" /></span>
          <span>Neu</span>
        </button>
        <NavItem icon={FolderOpen} label="Projekte" onClick={() => setDialog("projects")} active={!!activeProject} />
        <NavItem icon={AppWindow} label="Apps bauen" onClick={() => nav("/build")} />
        <NavItem icon={Shapes} label="Artifacts" onClick={() => setDialog("artifacts")} />
        {kit.wrappedSeason() && <NavItem icon={CalendarHeart} label="Rückblick" onClick={() => nav("/wrapped")} />}
        <button type="button" onClick={() => setNavMore(o => !o)} aria-expanded={navMore}
          className="w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-[15px] text-left text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground">
          <ChevronRight className={`h-[18px] w-[18px] shrink-0 transition-transform ${navMore ? "rotate-90" : ""}`} />
          <span>Mehr</span>
        </button>
        {navMore && <NavItem icon={Clock} label="Routinen" onClick={() => nav("/agents")} />}
      </div>

      {/* Chats */}
      <div className="flex-1 px-2 pt-4 md:min-h-0 md:overflow-y-auto">
        {!activeProject && !convSearch && rows.pinned.length > 0 && (
          <div className="mb-3">
            <button type="button" onClick={() => setPinsOpen(o => !o)} aria-expanded={pinsOpen}
              className="flex w-full items-center justify-between px-2.5 py-1 text-[13px] text-muted-foreground hover:text-foreground">
              <span>Angepinnt</span><ChevronDown className={`h-3.5 w-3.5 transition-transform ${pinsOpen ? "rotate-180" : ""}`} />
            </button>
            {pinsOpen && <div className="space-y-0.5">{rows.pinned.map(r => chatRow(r, true))}</div>}
          </div>
        )}
        <div className="flex items-center gap-1 px-2.5 py-1 text-[13px] text-muted-foreground">
          {activeProject ? (
            <>
              <button onClick={() => setProjectId(null)} className="hover:text-foreground">Chats</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="truncate text-foreground/80">{activeProject.name}</span>
            </>
          ) : (
            <>
              <span className="flex-1">{convSearch ? "Treffer" : "Zuletzt verwendet"}</span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Liste filtern" className={`-mr-1 rounded p-1 hover:bg-white/10 ${chatFilter === "all" ? "" : "text-primary"}`}><ListFilter className="h-3.5 w-3.5" /></button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {([["all", "Alle"], ["chat", "Nur Chats"], ["code", "Nur Code"]] as const).map(([f, label]) => (
                    <DropdownMenuItem key={f} onSelect={() => pickFilter(f)}><Check className={`h-4 w-4 mr-2 ${chatFilter === f ? "" : "opacity-0"}`} /> {label}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
        <div className="space-y-0.5 pb-2">
          {!convsLoaded && Array.from({ length: 9 }).map((_, i) => <div key={i} className="mx-2.5 my-2 h-4 rounded-full bg-white/[0.06] animate-pulse" style={{ width: `${55 + ((i * 37) % 40)}%` }} />)}
          {convsLoaded && recentRows.length === 0 && (
            <p className="text-xs text-muted-foreground p-3 text-center">
              {convSearch ? "Keine Treffer" : activeProject ? "Noch keine Chats in diesem Projekt – klick auf „Neu“." : chatFilter === "code" ? "Noch keine Code-Chats" : "Noch keine Chats"}
            </p>
          )}
          {recentRows.map(r => chatRow(r, false))}
        </div>
      </div>

      {/* User footer – auf dem Handy unten angeheftet */}
      <div className="sticky bottom-0 z-10 bg-sidebar border-t border-white/5 p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="w-full flex items-center gap-2 rounded-lg hover:bg-white/5 p-2 transition-colors">
              <MinecraftAvatar username={profile?.mc_username} fallback={displayName} size={32} />
              <div className="flex-1 min-w-0 text-left">
                <div className="text-sm font-medium truncate">{profile?.mc_username || displayName}</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {sub.tier === "pro" ? "Pro" : sub.tier === "light" ? "· Light" : "Free"}
                </div>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="glass-strong w-64">
            <DropdownMenuLabel className="text-xs text-muted-foreground truncate">{user?.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setUsageOpen(true)}><BarChart3 className="h-4 w-4 mr-2" /> Nutzung</DropdownMenuItem>
            <DropdownMenuItem onClick={() => nav("/settings/profil")}><UserIcon className="h-4 w-4 mr-2" /> Profil</DropdownMenuItem>
            <DropdownMenuItem onClick={() => nav("/settings")}><Settings2 className="h-4 w-4 mr-2" /> Einstellungen</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShortcutsOpen(true)} className="hidden md:flex"><Keyboard className="h-4 w-4 mr-2" /> Tastenkürzel</DropdownMenuItem>
            <DropdownMenuSeparator />
            {sub.tier === "free" && (
              <DropdownMenuItem onClick={() => setPaywall({ open: true, reason: "Upgrade auf Pro für alle Features." })}>
                <Crown className="h-4 w-4 mr-2 text-primary" /> Auf Pro upgraden
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={async () => { await signOut(); nav("/"); }}>
              <LogOut className="h-4 w-4 mr-2" /> Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  // Live-Vorschau: neuestes Ergebnis (HTML/SVG/bbmodel) läuft rechts neben dem Chat.
  const preview = useMemo(() => latestPreview(messages as any), [messages]);
  const [previewHidden, setPreviewHidden] = useState<string | null>(null);
  const [previewOn, setPreviewOn] = useState(true);
  const showPreview = !!preview && previewOn && previewHidden !== preview.key;
  useEffect(() => { if (preview && previewHidden && previewHidden !== preview.key) setPreviewHidden(null); }, [preview?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tastenkürzel: Strg+K Suche, Strg+Umschalt+O neuer Chat, Strg+. Vorschau an/aus, Esc schließt Vorschau
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); setSidebarCollapsed(false); setTimeout(() => searchRef.current?.focus(), 50); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === "o") { e.preventDefault(); newChat(); }
      else if (mod && e.key === "/") { e.preventDefault(); setShortcutsOpen(o => !o); }
      else if (mod && e.key === ".") { e.preventDefault(); if (preview) { if (showPreview) setPreviewHidden(preview.key); else { setPreviewHidden(null); setPreviewOn(true); } } }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Befehlsmenü: für Screenreader mit dem Eingabefeld verknüpft (Combobox-Muster).
  const slashQ = input.startsWith("/") ? input.slice(1).split(/\s/)[0].toLowerCase() : null;
  const slashCount = slashQ === null ? 0 : slashItems(slashQ).length;
  // Leerer Chat: Begrüßung und Eingabefeld stehen am PC in der Mitte, sonst nichts.
  const starting = messages.length === 0 && !loadingChat && !(chatId && activeId !== chatId);
  const pickStarter = (text: string) => { setInput(text); setTimeout(() => textareaRef.current?.focus(), 0); };
  if (!visible) return null;
  return (
    <TooltipProvider delayDuration={200}>
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <div className="fixed inset-x-0 flex overflow-hidden bg-background" style={{ height: "var(--app-h, 100dvh)", top: "var(--app-top, 0px)" }}>
        {/* Desktop sidebar */}
        <aside
          className={`hidden md:flex shrink-0 flex-col h-full transition-[width] duration-200 ease-out bg-sidebar text-sidebar-foreground ${
            sidebarCollapsed ? "w-0" : "w-[260px]"
          } overflow-hidden`}
        >
          <div className="w-[260px] h-full">{SidebarContentBlock}</div>
        </aside>

        {/* Mobile sidebar */}
        <Sheet open={mobileSidebar} onOpenChange={setMobileSidebar}>
          <SheetContent
            side="left"
            className="w-[280px] p-0 bg-sidebar text-sidebar-foreground border-r border-white/5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          >
            {SidebarContentBlock}
          </SheetContent>
        </Sheet>

        {/* Main column */}
        <main
          className="relative flex-1 min-w-0 flex flex-col h-full"
          onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault(); setDragging(false);
            uploadFiles(e.dataTransfer.files);
          }}
        >
          {dragging && (
            <div className="pointer-events-none absolute inset-2 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-primary/70 bg-background/70 backdrop-blur-sm">
              <div className="glass-strong rounded-2xl px-6 py-4 text-sm">Dateien oder Bilder hier ablegen</div>
            </div>
          )}
          {/* Top bar */}
          <header className="shrink-0 flex items-center gap-1 sm:gap-2 px-2 sm:px-3 h-14 pt-[env(safe-area-inset-top)]">
            {/* Sidebar toggle */}
            <Button variant="ghost" size="icon" className="md:hidden h-9 w-9" onClick={() => setMobileSidebar(true)} aria-label="Sidebar öffnen">
              <Menu className="h-5 w-5" />
            </Button>
            {sidebarCollapsed && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="hidden md:inline-flex h-9 w-9" onClick={() => setSidebarCollapsed(false)} aria-label="Sidebar öffnen">
                    <PanelLeft className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Sidebar öffnen</TooltipContent>
              </Tooltip>
            )}
            {sidebarCollapsed && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="hidden md:inline-flex h-9 w-9" onClick={newChat} aria-label="Neuer Chat">
                    <Plus className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Neuer Chat</TooltipContent>
              </Tooltip>
            )}

            {/* Model + effort in one */}
            <ModelPicker
              value={mythosId}
              tier={sub.tier}
              onChange={setMythosId}
              onLocked={(reason) => setPaywall({ open: true, reason })}
            />


            <div className="flex-1" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost" size="icon" className="h-9 w-9"
                  onClick={() => { if (sub.canUseVoice) nav(activeId ? `/voice?c=${activeId}` : "/voice"); else setPaywall({ open: true, reason: "Live-Anrufe mit Mythos sind eine Pro-Funktion." }); }}
                  aria-label="Mythos anrufen"
                >
                  <Phone className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Mythos anrufen</TooltipContent>
            </Tooltip>

            <Button variant="ghost" size="icon" className={`h-9 w-9 ${moreOpen ? "bg-white/10" : ""}`} onClick={() => setMoreOpen(o => !o)} aria-label="Weitere Optionen" aria-expanded={moreOpen}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </header>
          {moreOpen && (
            <div className="shrink-0 flex flex-wrap items-center gap-2 px-2 sm:px-3 py-2 border-b border-border">
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger aria-label={`Modus: ${MODES.find(m => m.value === mode)?.label ?? "Auto"}`} className="h-9 w-auto gap-1.5 rounded-full border-0 bg-white/[0.06] px-3 text-xs hover:bg-white/[0.12] focus:ring-0">
                <span>{MODES.find(m => m.value === mode)?.label ?? "Auto"}</span>
              </SelectTrigger>
              <SelectContent align="start">
                {MODES.map(m => (
                  <SelectItem key={m.value} value={m.value}>
                    <div className="flex items-center gap-2">
                      <m.icon className="h-3.5 w-3.5" />
                      <span>{m.label}</span>
                      <span className="hidden sm:inline text-xs text-muted-foreground">— {m.desc}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {personas.length > 0 && (
              <Select value={personaId} onValueChange={setPersonaId}>
                <SelectTrigger className="w-[130px] sm:w-[160px] h-9 text-xs border-white/10 bg-white/5">
                  <Drama className="h-3.5 w-3.5 mr-1" />
                  <SelectValue placeholder="Persona" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none"><span className="text-muted-foreground">Standard</span></SelectItem>
                  {personas.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      <span className="flex items-center gap-1.5">{p.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {chatFiles.length > 0 && (
              <div className="relative">
                <Button variant="ghost" size="sm" className="h-9 gap-1.5 px-2.5" onClick={() => setFilesOpen(o => !o)} aria-label="Dateien in diesem Chat" title="Alle Dateien in diesem Chat">
                  <Paperclip className="h-4 w-4" /><span className="text-xs tabular-nums">{chatFiles.length}</span>
                </Button>
                {filesOpen && (
                  <div className="absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
                    <div className="border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground">Dateien in diesem Chat</div>
                    <div className="max-h-80 overflow-y-auto p-1">
                      {chatFiles.slice().reverse().map((f) => (
                        <button key={f.name} type="button" onClick={() => openChatFile(f)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted">
                          <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{f.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {messages.length > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-9 w-9" onClick={exportChat} aria-label="Chat exportieren">
                    <Download className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Als Markdown exportieren</TooltipContent>
              </Tooltip>
            )}
            </div>
          )}

          {goal && (
            <div className="shrink-0 border-b border-primary/15 bg-primary/[0.06] animate-fade-in">
              <div className="max-w-3xl mx-auto flex items-center gap-2 px-3 sm:px-6 py-2 text-sm">
                <Target className="h-4 w-4 text-primary shrink-0" />
                <span className="truncate flex-1"><span className="text-muted-foreground">{goal.auto ? "Arbeitet selbstständig: " : "Ziel: "}</span>{goal.text}</span>
                <span className="text-xs text-muted-foreground shrink-0 flex items-center gap-1.5">
                  {goal.status === "läuft" && <><Loader2 className="h-3 w-3 animate-spin" /> Schritt {goal.step}</>}
                  {goal.status === "erreicht" && <span className="text-primary">✓ {goal.auto ? "Fertig" : "Erreicht"} nach {goal.step} {goal.step === 1 ? "Schritt" : "Schritten"}</span>}
                  {goal.status === "gestoppt" && "Gestoppt"}
                  {goal.status === "limit" && (goal.weak ? "Pause: kam nicht weiter" : `Pause nach ${goal.auto ? goal.step : GOAL_MAX_STEPS} Schritten`)}
                </span>
                {goal.status === "läuft" ? (
                  <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs border-white/15" onClick={stop}>
                    <Square className="h-3 w-3 mr-1 fill-current" /> Stopp
                  </Button>
                ) : (
                  <>
                    {(goal.status === "gestoppt" || goal.status === "limit") && !sending && (
                      <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs border-white/15" onClick={() => send(goal.auto ? "Mach genau dort weiter, wo du aufgehört hast." : `/goal ${goal.text}`)}>Weitermachen</Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setGoal(null)} aria-label="Ziel ausblenden"><XIcon className="h-3.5 w-3.5" /></Button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} onScroll={() => {
            const box = scrollRef.current; if (!box) return;
            followRef.current = shouldFollowChat(box.scrollTop, box.scrollHeight, box.clientHeight);
            const far = box.scrollHeight - box.scrollTop - box.clientHeight > 400;
            setShowJump(prev => prev === far ? prev : far);
          }} className={`flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain min-h-0 ${starting ? "md:flex-none md:h-[36vh]" : "fade-edges"}`}>
            {messages.length === 0 && (loadingChat || (chatId && activeId !== chatId)) ? (
              <ChatSkeleton />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 md:justify-end md:pb-7">
                <h1 className="!font-sans flex flex-col items-center gap-4 text-center text-[27px] leading-tight md:flex-row md:gap-3 md:text-[32px] font-medium !tracking-[-0.025em]">
                  <LiveMark />
                  <span>{greeting()}{firstName(displayName) ? `, ${firstName(displayName)}` : ""}</span>
                </h1>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto px-3 sm:px-6 py-6 space-y-6">
                {messages.map((m, i) => repairs.hide.has(i) ? null : (
                  <div key={i} className="animate-fade-in">
                    {(i === 0 || dayKey(messages[i - 1].created_at) !== dayKey(m.created_at)) && (
                      <DayDivider label={dayLabel(m.created_at)} />
                    )}
                    {m.role === "user" && m.metadata?.auto ? (
                      <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                        <div className="h-px flex-1 bg-white/10" />
                        <span className="flex items-center gap-1.5"><Target className="h-3 w-3 text-primary" /> Schritt {m.metadata.step}</span>
                        <div className="h-px flex-1 bg-white/10" />
                      </div>
                    ) : m.role === "tool" ? (
                      <div className="not-prose">
                        <ToolRow toolKey={m.metadata?.tool}>
                          {m.metadata?.args && <pre className="mb-2 whitespace-pre-wrap break-all text-muted-foreground">{JSON.stringify(m.metadata.args, null, 2)}</pre>}
                          <div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-foreground/80">{m.content}</div>
                        </ToolRow>
                      </div>
                    ) : m.role === "user" ? (
                      <div className="flex flex-col items-end gap-1.5">
                        {m.attachments && m.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {m.attachments.map((a, j) => a.mime.startsWith("video/")
                              ? <button key={j} type="button" onClick={() => openAttachment(a)} title="Video ansehen" className="relative h-20 w-32 overflow-hidden rounded-xl border border-white/10 bg-black">
                                  <video src={a.url + "#t=0.5"} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white text-lg"></span>
                                  <span className="absolute bottom-1 left-1 max-w-[90%] truncate rounded bg-black/70 px-1.5 text-[10px] text-white">{a.name}</span>
                                </button>
                              : a.mime.startsWith("image/")
                              ? <button key={j} type="button" onClick={() => openAttachment(a)} title="Ansehen"><img src={a.url} alt={a.name} className="h-20 w-20 rounded-xl object-cover border border-white/10" loading="lazy" /></button>
                              : <button key={j} type="button" onClick={() => openAttachment(a)} title="Ansehen" className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs hover:bg-white/10"><Paperclip className="h-3 w-3" />{a.name}</button>)}
                          </div>
                        )}
                        <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-[hsl(var(--bubble))] text-foreground">
                          <p className="text-[15px] whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                        </div>
                        <span className="text-xs text-muted-foreground">{relTime(m.created_at)}</span>
                      </div>
                    ) : (
                      <div>
                        <div className="min-w-0">
                          <div className="prose-mythos text-[15px] break-words">
                            {m.agents && m.agents.length > 0 && (
                              <div className="not-prose mb-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
                                <div className="mb-1 font-semibold text-primary">Multi-Agent: {m.agents.length} Agenten parallel</div>
                                {m.agents.map(a => (
                                  <div key={a.i} className="flex items-center gap-2 py-0.5">
                                    <span className="w-4 text-center">{a.status === "fertig" ? "✓" : a.status === "fehler" ? "" : <Loader2 className="inline h-3 w-3 animate-spin" />}</span>
                                    <span className="flex-1 truncate text-foreground/90">Agent {a.i + 1}: {a.title}</span>
                                    {a.phase && <span className="max-w-[45%] truncate text-muted-foreground">{a.phase}</span>}
                                  </div>
                                ))}
                              </div>
                            )}
                            {m.thinking && m.content && (
                              <ThinkingBlock ms={m.thinkingMs} />
                            )}
                            {m.steps && m.steps.length > 0 && <StepsTimeline steps={m.steps} live={sending && i === messages.length - 1 && !m.content} ms={m.metadata?.workMs} />}
                            {m.videoNotes?.map((v, k) => (
                              <div key={k} className="not-prose mb-3">
                                <TimelineRow label={`Video angesehen: ${v.name}`} detail="Was Mythos gesehen hat">
                                  <div className="prose-mythos max-h-96 overflow-y-auto text-[13px]"><MarkdownMessage content={v.text} /></div>
                                </TimelineRow>
                              </div>
                            ))}
                            {m.weather && <WeatherCard data={m.weather} />}
                            {m.search && m.content && (
                              <div className="not-prose mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-muted-foreground">
                                <Globe className="h-3 w-3" /> Im Internet gesucht: <span className="text-foreground/80">{m.search}</span>
                              </div>
                            )}
                            {m.content ? (
                              <>
                                <MarkdownMessage content={forDisplay(m.content)} live={sending && i === messages.length - 1} />
                                {GOAL_DONE.test(m.content) && (
                                  <div className="not-prose mt-3 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs text-primary">
                                    <Target className="h-3 w-3" /> Ziel erreicht
                                  </div>
                                )}
                              </>
                            ) : !m.image && !m.imagePending && !m.song && !m.agent && !m.ext ? (
                              // Der laufende Schritt steht schon in der Zeile darüber, dann reichen Logo und Zeit.
                              <ThinkingLine since={sendStart} label={m.steps?.length ? null : m.status ? m.status : m.search ? `Sucht im Internet nach „${m.search}“ …` : (messages[i - 1]?.role === "user" && kit.buildStatus(messages[i - 1].content)) || undefined} />
                            ) : null}
                            {/* Beschreibung als Text, darunter das Bild als Karte. */}
                            {!m.content && m.image?.prompt && <p>{m.image.prompt}</p>}
                            {(m.image || m.imagePending) && <ImageGeneration image={m.image} pending={m.imagePending} />}
                            {m.retry && !sending && i === messages.length - 1 && (
                              <Button size="sm" variant="outline" className="mt-2 rounded-full" onClick={m.retry}>Erneut versuchen</Button>
                            )}
                            {m.content && sending && i === messages.length - 1 && <ThinkingLine since={sendStart} label={m.status ?? (kit.editStarts(m.content) ? `Ändert Stelle ${kit.editStarts(m.content)} …` : "Schreibt …")} />}
                            {i === repairs.live && <ThinkingLine since={sendStart} label={messages[messages.length - 1].status ?? "Bessert nach, was im Test aufgefallen ist …"} />}
                            {m.song && <SongPlayer song={m.song} onSpec={(spec) => void keepSong(m, spec)} />}
                            {m.ext && <BrowserExtensionPanel initialTask={m.ext.task || undefined} />}
                            {m.agent && (
                              <AgentBrowser
                                task={m.agent.task}
                                onDone={(ans) => {
                                  if (!ans) return;
                                  supabase.from("messages").insert({
                                    conversation_id: activeId,
                                    role: "assistant",
                                    content: ans,
                                    metadata: { agentAnswer: true },
                                  });
                                }}
                              />
                            )}
                          </div>
                          {m.metadata?.bank && <BankStepRow step={m.metadata.bank as BankMeta} />}
                          {m.metadata?.projekt && <ProjectCard project={m.metadata.projekt as BankProject} />}
                          {m.metadata?.mythos_usage && <div className="mt-2 text-xs text-muted-foreground">{m.metadata.mythos_usage.measured ? `${Number(m.metadata.mythos_usage.total_tokens).toLocaleString("de-DE")} MythosAI Tokens · ${Number(m.metadata.mythos_usage.input_tokens).toLocaleString("de-DE")} Eingabe · ${Number(m.metadata.mythos_usage.output_tokens).toLocaleString("de-DE")} Ausgabe` : "MythosAI Tokens: Anbieterwerte nicht verfügbar"}</div>}
                          {!sending && i === messages.length - 1 && kit.usesSite(m.content) && (
                            <SiteServices key={m.id} answer={m.content} connected={mcpList.filter(s => s.enabled)}
                              ask={messages.filter(x => x.role === "user").slice(-6).map(x => x.content).join("\n")}
                              onConnect={(name) => { setStoreQuery(name); setCustomizeTab("connectors"); setCustomizeStore(true); setDialog("customize"); }} />
                          )}
                          {forDisplay(m.content) && !m.metadata?.bank && i !== repairs.live && !(sending && i === messages.length - 1) && (
                            <div className="flex items-center gap-0.5 mt-2 -ml-1.5 text-muted-foreground">
                              <span className="px-1.5 text-xs">{relTime(m.created_at)}</span>
                              <button onClick={() => copyMessage(stripSmartUI(forDisplay(m.content)))} title="Kopieren" className="p-1.5 rounded-md hover:bg-white/5">
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              {voice.supported && (
                                <button
                                  onClick={() => { if (voice.status === "speaking") voice.stopSpeaking(); else { voice.prepare(); voice.speak(stripSmartUI(m.content)); } }}
                                  title={voice.status === "speaking" ? "Stop" : "Vorlesen"}
                                  className="p-1.5 rounded-md hover:bg-white/5"
                                >
                                  {voice.status === "speaking" ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                                </button>
                              )}
                              {!(m as { ad?: boolean }).ad && (
                                <FeedbackButtons messageId={m.id} answer={stripSmartUI(forDisplay(m.content))}
                                  question={[...messages.slice(0, i)].reverse().find(x => x.role === "user")?.content || ""} />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className={`chat-composer relative shrink-0 px-3 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 ${starting ? "md:flex md:flex-1 md:flex-col md:min-h-0" : ""}`}>
            {showJump && messages.length > 0 && (
              <button
                type="button"
                onClick={() => { const box = scrollRef.current; if (!box) return; followRef.current = true; box.scrollTo({ top: box.scrollHeight, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }}
                className="absolute -top-12 left-1/2 z-10 -translate-x-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/95 text-foreground shadow-md backdrop-blur transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Zum Ende des Chats springen"
                title="Nach unten"
              >
                <ArrowDown className="h-4 w-4" aria-hidden />
              </button>
            )}
            <div className={starting ? "mx-auto w-full max-w-2xl md:flex md:flex-1 md:flex-col" : "max-w-3xl mx-auto"}>
              {starting && !input && <StarterPrompts titles={convs.map(c => c.title)} onPick={pickStarter} className="kb-hide -mx-3 mb-3 overflow-x-auto px-3 [scrollbar-width:none] md:hidden" />}
              {myQueue.length > 0 && (
                <div className="mb-2 rounded-2xl border border-border bg-muted/30 p-2" role="status" aria-live="polite">
                  <div className="px-1.5 pb-1 text-[11px] text-muted-foreground">
                    {sending ? `Wartet – wird gesendet, sobald Mythos fertig ist` : queuePausedRef.current ? "Gestoppt – wartende Nachrichten" : "Wird gleich gesendet …"}
                  </div>
                  {myQueue.map((q) => (
                    <div key={q.id} className="group flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-white/5">
                      <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground/90" title={q.text}>{q.text}</span>
                      <button onClick={() => { setQueue((prev) => prev.filter((x) => x.id !== q.id)); setInput(q.text); }} className="rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-white/10 hover:text-foreground" title="Zurück ins Eingabefeld holen">Bearbeiten</button>
                      <button onClick={() => setQueue((prev) => prev.filter((x) => x.id !== q.id))} className="rounded-md p-1 text-muted-foreground hover:bg-white/10 hover:text-destructive" aria-label="Aus Warteschlange entfernen"><XIcon className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                  {!sending && queuePausedRef.current && (
                    <button onClick={() => { queuePausedRef.current = false; setQueueTick((n) => n + 1); }} className="mt-1 rounded-full border border-border px-3 py-1 text-xs hover:bg-muted">Jetzt abschicken</button>
                  )}
                </div>
              )}

              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {attachments.map((a, i) => (
                    <div key={i} className="relative flex items-center gap-1.5 overflow-hidden rounded-lg border border-border bg-foreground/5 px-2 py-1 text-xs">
                      {a.busy && <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/15 transition-[width] duration-200" style={{ width: `${Math.round((a.progress ?? 0) * 100)}%` }} />}
                      <button type="button" onClick={() => openAttachment(a)} className="relative flex items-center gap-1.5" title="Ansehen">
                        {a.mime.startsWith("video/") ? <span className="flex h-5 w-7 items-center justify-center rounded bg-black text-[10px] text-white"></span>
                          : a.mime.startsWith("image/") ? <img src={a.url} alt={a.name} className="h-5 w-5 rounded object-cover" />
                          : <Paperclip className="h-3 w-3" />}
                        <span className="max-w-[120px] truncate">{a.name}</span>
                        {a.busy && <span role="status" className="tabular-nums text-muted-foreground">{(a.progress ?? 0) >= 1 ? "gleich fertig" : `${Math.round((a.progress ?? 0) * 100)} %`}</span>}
                      </button>
                      <button onClick={() => setAttachments(prev => prev.filter((_, j) => j !== i))} aria-label="Entfernen" className="relative">
                        <XIcon className="h-3 w-3 hover:text-destructive" />
                      </button>
                    </div>
                  ))}
                  {waitingSend && uploading && <span className="self-center text-xs text-muted-foreground">Wird gesendet, sobald alles hochgeladen ist</span>}
                </div>
              )}

              {input.startsWith("/") && (() => {
                const q = input.slice(1).split(/\s/)[0].toLowerCase();
                const filtered = slashItems(q);
                if (!filtered.length) return null;
                const pick = (cmd: string, args: string) => {
                  setInput(args ? `${cmd} ` : cmd + " ");
                  setSlashIndex(0);
                };
                return (
                  <div id="slash-menu" role="listbox" aria-label="Befehle" className="glass-strong rounded-2xl p-1.5 mb-2 max-h-64 overflow-y-auto animate-fade-in">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-2 py-1 flex items-center justify-between">
                      <span>{input === "/" ? "Befehle – weitertippen zeigt alle" : "Befehle"}</span>
                      <span className="text-[9px]" aria-hidden>↑↓ Tab ↵</span>
                    </div>
                    {filtered.map((c, i) => {
                      const Icon = c.icon;
                      const active = i === Math.min(slashIndex, filtered.length - 1);
                      return (
                        <button
                          key={c.cmd}
                          type="button"
                          id={`slash-opt-${i}`}
                          role="option"
                          aria-selected={active}
                          tabIndex={-1}
                          onMouseEnter={() => setSlashIndex(i)}
                          onClick={() => pick(c.cmd, c.args)}
                          className={`w-full flex items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition-colors ${active ? "bg-white/10" : "hover:bg-white/5"}`}
                        >
                          {c.logo ? <ConnectorLogo id={c.logo.id} name={c.logo.name} size="xs" /> : Icon && <Icon className="h-3.5 w-3.5 text-foreground/80 shrink-0" aria-hidden />}
                          <span className="font-mono font-semibold">{c.cmd}</span>
                          {c.args && <span className="text-muted-foreground font-mono">{c.args}</span>}
                          <span className="text-muted-foreground truncate ml-auto hidden sm:inline">{c.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              <input
                ref={fileInputRef} type="file" multiple hidden
                accept="image/*,video/*,.pdf,.txt,.md,.json,.csv"
                onChange={(e) => { uploadFiles(e.target.files); if (fileInputRef.current) fileInputRef.current.value = ""; }}
              />

              <SuggestionBar
                items={sending || loadingChat || (chatId && activeId !== chatId) ? [] : suggestions}
                onPick={(s) => { setSuggestions([]); send(s); }}
                onRefresh={loadSuggestions}
                refreshing={suggestLoading}
                onClose={() => setSuggestions([])}
              />

              {pinned && <PinnedChecklist list={pinned} convId={activeId} />}
              <FileViewer file={viewAtt} onClose={() => setViewAtt(null)} />
              <UsageDialog open={usageOpen} onOpenChange={setUsageOpen} />

              <div className="chat-composer-box rounded-[26px] border border-border bg-card shadow-[0_1px_2px_hsl(0_0%_0%/0.04)] focus-within:border-input transition-colors">
                <Textarea ref={textareaRef}
                  value={input}
                  aria-label="Nachricht an Mythos"
                  aria-controls={slashCount > 0 ? "slash-menu" : undefined}
                  aria-activedescendant={slashCount > 0 ? `slash-opt-${Math.min(slashIndex, slashCount - 1)}` : undefined}
                  onPaste={(e) => {
                    // Bilder/Dateien aus der Zwischenablage (Strg+V) direkt anhängen.
                    if (e.clipboardData.files.length) { e.preventDefault(); uploadFiles(e.clipboardData.files); return; }
                    // Lange Texte nicht ins Feld kippen, sondern als Anhang – Platzhalter an der Einfügestelle.
                    const t = e.clipboardData.getData("text/plain");
                    if (!t || (t.length < 1500 && t.split("\n").length < 30)) return;
                    e.preventDefault();
                    const n = attachments.filter(a => typeof a.text === "string").length + 1;
                    const name = `Eingefügt #${n}`;
                    setAttachments(prev => [...prev, { url: "", name, mime: "text/plain", text: t }]);
                    const el = e.currentTarget, a0 = el.selectionStart ?? input.length, b0 = el.selectionEnd ?? input.length;
                    const tag = `[${name}]`;
                    setInput(input.slice(0, a0) + tag + input.slice(b0));
                    requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a0 + tag.length; });
                  }}
                  onChange={(e) => { setInput(e.target.value); setSlashIndex(0); }}
                  onKeyDown={(e) => {
                    if (input.startsWith("/")) {
                      const q = input.slice(1).split(/\s/)[0].toLowerCase();
                      const filtered = slashItems(q);
                      if (filtered.length && !input.includes(" ")) {
                        if (e.key === "ArrowDown") { e.preventDefault(); setSlashIndex(i => (i + 1) % filtered.length); return; }
                        if (e.key === "ArrowUp")   { e.preventDefault(); setSlashIndex(i => (i - 1 + filtered.length) % filtered.length); return; }
                        if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)) {
                          e.preventDefault();
                          const c = filtered[Math.min(slashIndex, filtered.length - 1)];
                          setInput(c.args ? `${c.cmd} ` : c.cmd + " ");
                          setSlashIndex(0);
                          return;
                        }
                      }
                    }
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submitOrQueue(); }
                  }}
                  placeholder={
                    sending ? "Schreib ruhig weiter, Mythos antwortet sofort" :
                    mode === "support" ? "Frage Mythos AI…" :
                    mode === "agent" ? "Was soll der Agent tun?" : "Frag mich alles…"
                  }
                  className="min-h-[46px] max-h-[200px] overflow-y-auto resize-none border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-[16px] px-4 pt-3.5 pb-0.5 shadow-none placeholder:text-muted-foreground/70"
                />
                {/* Aktionszeile wie bei Lovable: + · … · Modus links, Mikro und Senden rechts */}
                <div className="flex items-center gap-1 px-2 pb-2">
                  <DropdownMenu onOpenChange={(o) => { if (o) setMcpList(getMcpServers()); }}>
                    <DropdownMenuTrigger asChild>
                      <button type="button" aria-label="Hinzufügen" title="Dateien, Connectoren und mehr"
                        className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/[0.12] data-[state=open]:bg-white/[0.14] transition-colors">
                        <Plus className="h-5 w-5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" side="top" className="glass-strong w-72">
                      <DropdownMenuItem disabled={sending} onSelect={() => setTimeout(() => fileInputRef.current?.click(), 0)}>
                        <Paperclip className="h-4 w-4 mr-2" /> Dateien oder Bilder hinzufügen
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => { setInput("/image "); setTimeout(() => textareaRef.current?.focus(), 0); }}>
                        <ImageIcon className="h-4 w-4 mr-2" /> Bild erstellen
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => { setInput("/research "); setTimeout(() => textareaRef.current?.focus(), 0); }}>
                        <Globe className="h-4 w-4 mr-2" /> Im Internet recherchieren
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-xs text-muted-foreground">Connectoren</DropdownMenuLabel>
                      {mcpList.length === 0 && <div className="px-2 py-1.5 text-xs text-muted-foreground">Noch nichts verbunden.</div>}
                      {mcpList.map(m => (
                        <DropdownMenuItem key={m.id} onSelect={(e) => e.preventDefault()} className="gap-2">
                          <Plug className="h-4 w-4 shrink-0" />
                          <span className="flex-1 truncate">{m.name}</span>
                          <Switch checked={m.enabled} onCheckedChange={(v) => toggleMcp(m.id, v)} aria-label={`${m.name} ein- oder ausschalten`} />
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuItem onSelect={() => { setCustomizeTab("connectors"); setCustomizeStore(true); setDialog("customize"); }}>
                        <Store className="h-4 w-4 mr-2" /> Connectoren hinzufügen
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <div className="flex-1" />

                  {voice.supported && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => { if (voice.status === "listening") voice.stopListening(); else voice.startDictation(); }}
                          disabled={sending}
                          aria-label="Diktieren"
                          className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
                            voice.status === "listening" ? "bg-foreground text-background" : "hover:bg-white/[0.08]"
                          }`}
                        >
                          {voice.status === "listening" ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top">{voice.status === "listening" ? "Diktat stoppen" : "Diktieren"}</TooltipContent>
                    </Tooltip>
                  )}

                  {sending && !input.trim() ? (
                    <button
                      onClick={stop}
                      aria-label="Stopp"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground text-background hover:bg-foreground/90"
                    >
                      <Square className="h-4 w-4 fill-current" />
                    </button>
                  ) : (
                    <button
                      onClick={submitOrQueue}
                      disabled={!input.trim() && !sending}
                      aria-label="Senden"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground text-background hover:bg-foreground/90 disabled:bg-white/10 disabled:text-muted-foreground transition-colors"
                    >
                      <ArrowUp className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </div>
              {starting && <StarterPrompts titles={convs.map(c => c.title)} onPick={pickStarter} className={`mt-4 hidden flex-wrap justify-center transition-opacity md:flex ${input ? "pointer-events-none opacity-0" : ""}`} />}
              <div className="kb-hide md:mt-auto">
                <p className="text-[10px] text-muted-foreground text-center mt-2">
                  Mythos AI ist eine KI und kann Fehler machen. Wichtige Infos bitte prüfen.
                </p>
                {messages.length === 0 && <LegalLinks className="mt-1" />}
              </div>
            </div>
          </div>
        </main>

        {showPreview && preview && (
          <LivePreview item={preview} prompt={[...messages].reverse().find(m => m.role === "user")?.content?.slice(0, 1000)} onClose={() => setPreviewHidden(preview.key)} />
        )}

        <ProjectsDialog
          open={dialog === "projects"}
          onOpenChange={(o) => setDialog(o ? "projects" : null)}
          onOpenProject={(id) => { setProjectId(id); newChat(); }}
        />
        <ArtifactsDialog open={dialog === "artifacts"} onOpenChange={(o) => setDialog(o ? "artifacts" : null)} onOpenChat={openChat} />
        <CustomizeDialog open={dialog === "customize"} onOpenChange={(o) => { setDialog(o ? "customize" : null); if (!o) { setCustomizeStore(false); setStoreQuery(""); setMcpList(getMcpServers()); } }} openStore={customizeStore} storeQuery={storeQuery} tab={customizeTab} />
        <AlertDialog open={!!confirmDelete} onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Chat löschen?</AlertDialogTitle>
              <AlertDialogDescription>
                „{confirmDelete?.title}“ und alle Nachrichten darin werden endgültig gelöscht.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Abbrechen</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => { if (confirmDelete) deleteChat(confirmDelete.id); setConfirmDelete(null); }}
              >
                Löschen
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Paywall open={paywall.open} onOpenChange={(o) => setPaywall({ open: o })} reason={paywall.reason} />
      </div>
    </TooltipProvider>
  );
};

export default Chat;


/** Begrüßung nach Tageszeit – kurz und persönlich statt „Womit kann ich helfen?“ in Riesenschrift. */
function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : h < 22 ? "Guten Abend" : "Gute Nacht";
}
/** Nur der Vorname, und nur wenn es wie ein Name aussieht (kein E-Mail-Teil mit Zahlen). */
function firstName(name: string) {
  const f = String(name || "").trim().split(/\s+/)[0] || "";
  return f && f !== "Account" && /^[\p{L}][\p{L}'-]{1,20}$/u.test(f) ? f[0].toUpperCase() + f.slice(1) : "";
}
