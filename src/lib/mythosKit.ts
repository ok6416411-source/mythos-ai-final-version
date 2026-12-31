// Typen für den gemeinsamen Werkzeugkasten (mythos-code-shared/agentkit.js) auf der Website.
import "@/lib/mythos-code-shared/agentkit.js";

export type Skill = { id: string; name: string; description: string; text: string; source?: string; on?: boolean };
export type ToolCall = { name: string; arguments: unknown; start: number; end: number };
export type ImageWish = { mode: "create" | "edit" | "sticker" | "help"; prompt: string; width: number; height: number; command: boolean };
export type Photo = { data: string; width: number; height: number };
export type ImageAnswer = { image?: { data: string; mimeType: string }; error?: string; message?: string };
export type GoalCheck = { done: boolean; weak: boolean; nudge: string; next: string };
/** Connector-Werkzeug für die Auswahl nach Bedarf. */
export type KitTool = { key: string; server: string; name: string; description: string; params: string };
export type KitCommand = { cmd: string; desc: string; server: string; tool?: string; kind: "connector" | "connector-tool" };

type Kit = {
  IMAGE_TOOL: string; SKILL_TOOL: string; SKILL_MAX: number;
  modelLogo(id: string, size?: number): string;
  findCall(text: string, names?: string[]): ToolCall | null;
  cleanReply(text: string, names?: string[]): string;
  hideOpenCall(text: string): string;
  imageWish(text: string, ctx?: { photo?: boolean; last?: boolean }): ImageWish | null;
  gamePics(messages: { role: string; content: unknown }[]): string[];
  fillPics(text: string, pics: string[]): string;
  musicWish(text: string, last?: boolean): { prompt?: string; help?: boolean; again?: boolean; command?: boolean } | null;
  musicSaid(spec: { title: string; label: string; bpm: number; keyName: string; wantsVocals?: boolean }): string;
  MUSIC_HELP: string;
  imageSite(mode: string, prompt: string): string;
  imagePromptAsk(wish: { mode: string; prompt: string }, recent?: string): string;
  imagePromptFrom(answer: string, wish: { prompt: string }): string;
  imageError(r: ImageAnswer, mode: string, prompt: string, said?: string): string;
  createImage(o: { mode: string; prompt: string; width?: number; height?: number; photo?: Photo }, opts?: { signal?: AbortSignal; onWait?: (i: number) => void }): Promise<ImageAnswer>;
  routineWish(text: string): { text?: string; help?: boolean; command?: boolean } | null;
  routineAsk(text: string): string;
  routineFrom(answer: string, text: string, now?: number): { title: string; prompt: string; recurrence: string; at: string };
  routineWhen(r: { at?: string; schedule_at?: string; recurrence: string }, en?: boolean): string;
  routineSaid(r: { title: string; recurrence: string; at: string }, en?: boolean): string;
  ROUTINE_HELP: string; PC_TOOL: string;
  pcWish(text: string): { task: string } | null;
  wrappedSeason(now?: number): boolean;
  toolsPrompt(o: { computer?: string; image?: boolean; skills?: { name: string; description: string }[]; syntax?: boolean }): string;
  goalPrompt(goal: string, step: number, max: number): string;
  goalCheck(answer: string, ctx: { step: number; before?: string[]; image?: boolean; tool?: boolean }): GoalCheck;
  goalStep(goal: string, step: number, check?: Partial<GoalCheck>): string;
  connectorCommands(servers: { name: string; tools?: { name: string; description?: string }[] }[], taken: string[]): KitCommand[];
  connectorTask(text: string, commands: KitCommand[]): { server: string; tool: string; task: string; prompt: string } | null;
  parseSkill(md: string, fallback?: string): Skill | null;
  skillFile(s: Skill): string;
  githubSkills(input: string): Promise<{ skills: Skill[]; error: string }>;
  skillHints(text: string, skills: Skill[]): { used: string[]; text: string; rest: { name: string; description: string }[] };
  GAME_FILE: string; PAGE_TEST: string;
  sportPlan(text: string): boolean;
  gameWish(text: string): boolean;
  gamePrompt(text: string, all?: boolean, edit?: boolean): string;
  SHOW_TOOL: string;
  /** Statuszeile bei einem Bauauftrag: „Baut dein cooles Snake-Puzzle …“. */
  buildStatus(text: string): string;
  bigWish(text: string): boolean;
  projectTalk(text: string): boolean;
  bankWish(text: string): boolean;
  adoptFile(messages: unknown[], text: string): { title: string; files: Record<string, string>; wish: string; log: string[] } | null;
  params(schema: unknown, max?: number): string;
  sideRules(o: { wish: string; doing?: string; done?: string[] }): string;
  sideSplit(answer: string, asked: string): { text: string; task: string };
  sideWish(text: string): boolean;
  sideNote(tasks: string[]): string;
  /** Welche Anleitungen und Werkzeuge braucht genau diese Frage? */
  brief(o: { text: string; recent?: string; ui?: string; work?: string; files?: string; tools?: KitTool[]; used?: string[]; busy?: boolean; edit?: boolean }): { ui: string; work: string; files: string; tools: string; about: boolean; servers: boolean };
  showTools(tools: KitTool[], name: string): { server: string; text: string };
  NO_ANSWER_TEXT: string;
  /** Hat kein Anbieter geantwortet (Fehlerzeile des Servers statt einer Antwort)? */
  noAnswer(text: string): boolean;
  /** Der n-te neue Versuch danach; null = aufgeben. */
  noAnswerNext(n: number, model: string, patient?: boolean): { wait: number; model: string; lean: boolean; note: string } | null;
  dropBroken(text: string): { text: string; broken: boolean };
  /** Dieselbe Frage ganz schlank, wenn lange kein Wort kommt. */
  leanTurn<T extends { role: string; content: unknown }>(messages: T[]): T[];
  slimHistory<T extends { role: string; content: unknown }>(messages: T[]): T[];
  proseCut(text: string): boolean;
  /** Ergebnis nur angekündigt? Dann der Auftrag, es jetzt zu liefern, sonst „“. */
  promised(ask: string, answer: string): string;
  smallTalk(text: string): boolean;
  editing(messages: { role: string; content: unknown }[]): boolean;
  gameKind(text: string): string;
  /** Erinnerung an die Spiele-Engine hinter der letzten Nutzer-Nachricht (nur bei Spielwünschen). */
  /** Spiele-Engine und Sprache des Nutzers hinter der letzten Nachricht. */
  lastTurn<T extends { role: string; content: unknown }>(messages: T[], opts?: { edits?: boolean }): T[];
  parseEdits(text: string): { search: string; replace: string }[];
  editStarts(text: string): number;
  applyEdit(src: string, e: { search: string; replace: string }): string | null;
  latestFiles(messages: { role: string; content: unknown }[]): { info: string; code: string }[];
  editNote(messages: { role: string; content: unknown }[]): string;
  /** Änderungs-Blöcke auf die Dateien im Chat anwenden (null = keine Blöcke in der Antwort). */
  applyAnswer(answer: string, messages: { role: string; content: unknown }[]): { text: string; applied: number; failed: { search: string; replace: string }[] } | null;
  editProse(text: string): string;
  editFix(failed: { search: string; replace: string }[]): string;
  editBackup(url: string): string;
  closeTool(text: string): string;
  rewriteOf(out: string, messages: { role: string; content: unknown }[]): string;
  rewriteFix(path: string): string;
  /** „Mach das Bild zu 3D“: fertige Antwort samt Datei (pics: Bildadressen, das neueste zuletzt) oder null. */
  modelAnswer(text: string, pics: string[]): string | null;
  editFilm(text: string): boolean;
  takeToken(text: string): { text: string; token: string }; TEST_DIR: string; TEST_SYSTEM: string; testAsk(o: { wish: string; files?: { path: string; text: string }[]; list?: string[]; part?: string }): string; ruleParts(wish: string, max?: number): string[];
  recount(wish: string, cases: [string, unknown][], ask: (text: string, i: number) => Promise<string>): Promise<[string, unknown][]>;
  proofCalls(o: { wish: string; files: { path: string; text: string }[]; list?: string[]; dir?: string; ask(system: string, text: string, i: number): Promise<string> }): Promise<ReturnType<typeof kit.testPlan>>;
  testPlan(text: string, dir?: string): { name: string; path?: string; cmd?: string; url?: string; content?: string; steps?: object[]; module?: string; test?: string }[];
  caseScore(report: string): { ok: number; n: number; bad: string[] };
  contest(o: { call: { cmd?: string; module?: string; test?: string }; write?: { path?: string; content?: string }; wish: string; files: { path: string; text: string }[]; model: string; ask(system: string, text: string, i: number): Promise<string>; tool(t: Record<string, unknown>): Promise<string>; say(text: string): void; stopped(): boolean }): Promise<string>;
  openStream(url: string, init: RequestInit, body: Record<string, unknown>, o?: { wait?: number; signal?: AbortSignal; onLight?: (light: boolean) => void }): Promise<Response>;
  oneShot(url: string, init: RequestInit, body: { messages: { role: string; content: unknown }[] } & Record<string, unknown>, o?: { wait?: number; first?: number; rest?: number; signal?: AbortSignal; usage?: (u: { input_tokens?: number; output_tokens?: number }) => void }): Promise<string>;
  lightNote(name: string, light: boolean, told: boolean): string;
  langOf(text: string): string; chatLang(messages: { role: string; content: unknown }[], home?: string): string; langNote(lang: string, last?: string): string; PASTE_MARK: string;
  gameTurn<T extends { role: string; content: unknown }>(messages: T[]): T[];
  usesGame(html: string): boolean;
  usesFilm(html: string): boolean;
  usesSite(html: string): boolean;
  filmWish(text: string): boolean;
  siteWish(text: string): boolean;
  /** Die passende Engine-Anleitung: Film, Website, Spiel oder nichts. connected = verbundene Connectoren. */
  enginePrompt(ask: string, before?: string, all?: boolean, edit?: boolean, connected?: { name: string }[]): string;
  /** Welche Dienste würden dieser Website helfen (Login, Zahlungen, Domain)? */
  siteServices(text: string, connected?: { name: string }[], lang?: string, html?: string): { id: string; name: string; why: string; connected: boolean; ask: string }[];
  siteSql(site: string): string;
  inlineGame(html: string, engine: string, film?: string, site?: string): string;
  gameFix(problems: string[], round: number): string;
  fixStatus(problems: string[], round: number): string;
  noEmoji(text: string): string; cutOff(text: string): boolean; runaway(text: string): string | null; joinCut(before: string, more: string): string; CONTINUE: string;
  VOICE_RULES: string;
  /** Regeln fürs Gespräch in einer festen Sprache; info = Stand des Coders. */
  auditWish(history: { role: string; content: unknown }[]): string; auditNeeded(wish: string, lines: number): boolean; AUDIT_SYSTEM: string;
  /** Abnahme: Auftrag gegen Dateien und echte Ergebnisse. */
  auditAsk(o: { proof?: string; wish: string; answer: string; files?: { path: string; text: string }[]; evidence?: string[]; list?: string[]; open?: { what: string; why: string }[] }): string;
  auditRead(text: string): { yes: number; open: { what: string; why: string }[] } | null;
  auditTask(r: { yes: number; open: { what: string; why: string }[] }, proof?: string): string;
  VOICE_CLIPS: Record<"de" | "en", Record<string, string>>;
  voiceRules(lang: string, info?: string): string;
  voiceLang(text: string, base: string): string; voiceLocale(lang: string): string;
  voiceClip(key: "web" | "coder" | "order" | "wait" | "first" | "hello", lang: string): VoiceLine;
  /** first = allererste Nachricht im Gespräch: „Einen Moment bitte.“ */
  voiceFiller(text: string, lang: string, first?: boolean): VoiceLine | null;
  /** Hallo, Datum, Uhrzeit …: sofortige Antwort ohne KI (key leer = Text wird vertont). */
  voiceQuick(text: string, lang: string, now?: number): VoiceLine | null;
  voiceDate(lang: string, now?: number): string;
  voiceAsk(text: string, active: boolean): "status" | "stop" | "";
  voiceStatus(job: { active: boolean; queued?: boolean; seconds?: number; step?: string }, lang: string): string;
  voicePause(text: string): number;
  voiceHeard(heard: string, spoken: string): string;
  voiceClipPath(voice: string, line: { lang: string; key?: string; clip?: string }): string;
  stretch(pcm: Float32Array, rate: number, factor: number): Float32Array;
  voiceTask(text: string, o?: { coding?: boolean; lang?: string }): { task: string; say: string; clip: string; lang: string } | null;
  voiceSplit(answer: string): { text: string; task: string };
  voiceDone(answer: string, ok?: boolean): string;
  skillCommand(text: string, skills: Skill[]): { skill: Skill; task: string } | null;
};
/** Fester kurzer Satz mit mitgelieferter Aufnahme. */
export type VoiceLine = { key: string; lang: string; say: string };
export const kit = (globalThis as unknown as { MythosKit: Kit }).MythosKit;
