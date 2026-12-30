import { kit } from "@/lib/mythosKit";
import JSZip from "jszip";
// Quelltexte von CLI und Desktop-App liegen als echte Dateien daneben und werden roh in die ZIPs gepackt.
import CLI_JS from "./mythos-code-cli/mythos.js?raw";
import SHARED_TOOLS_RAW from "./mythos-code-shared/tools.js?raw";
import TOOL_PARSE_RAW from "./mythos-code-shared/toolparse.js?raw";
import SKILLS_JS from "./mythos-code-shared/skills.js?raw";
import SMART_UI from "./mythos-code-shared/smartui.js?raw";
import STEPS from "./mythos-code-shared/steps.js?raw";
import AGENT_KIT from "./mythos-code-shared/agentkit.js?raw";
import BANK_PATTERNS from "./mythos-code-shared/werkmuster.js?raw";
import BANK_BIG from "./mythos-code-shared/werkgross.js?raw";
import BANK_KIT from "./mythos-code-shared/werkbank.js?raw";
import GAME_KIT from "./mythos-code-shared/gamekit.js?raw";
import FILM_KIT from "./mythos-code-shared/filmkit.js?raw";
import SITE_KIT from "./mythos-code-shared/sitekit.js?raw";
import WIDGET_KIT from "./mythos-code-shared/widgetkit.js?raw";
import MUSIC_KIT from "./mythos-code-shared/musikkit.js?raw";
import MUSIC_UI from "./mythos-code-shared/musikui.js?raw";
import KIT_NODE from "./mythos-code-shared/kitnode.js?raw";
import FX_ENGINE from "./mythos-code-shared/fxengine.js?raw";
import { MODEL_FAMILIES, EFFORTS } from "../../supabase/functions/_shared/modelCatalog";
import { MYTHOS_PLAYBOOK } from "../../supabase/functions/_shared/playbook";
import { skillsJson } from "../../supabase/functions/_shared/skills";
import { CONNECTOR_CATALOG } from "./connectorCatalog";
import { BRAND_FILES, BRAND_LOGOS } from "./connectorLogos";
/** Katalog für App/CLI – ohne die echte Technik (Anbieter-Modelle bleiben auf dem Server). */
const modelCatalogJson = () => JSON.stringify({ families: MODEL_FAMILIES.map(({ efforts, changelog: _c, ...f }) => ({ ...f, efforts: efforts.map((e) => ({ id: e.id, minTier: e.minTier })) })), efforts: Object.fromEntries(Object.entries(EFFORTS).map(([k, v]) => [k, { label: v.label, hint: v.hint }])) });
import APP_MAIN from "./mythos-code-app/main.js?raw";
import APP_PRELOAD from "./mythos-code-app/preload.js?raw";
import APP_HTML from "./mythos-code-app/index.html?raw";
import APP_RENDERER from "./mythos-code-app/renderer.js?raw";
import APP_TEAM from "./mythos-code-app/team.js?raw";
import APP_ACCOUNT from "./mythos-code-app/account.js?raw";
import APP_KITUI from "./mythos-code-app/kitui.js?raw";
import APP_MARKDOWN from "./mythos-code-app/markdown.js?raw";
import APP_MCP from "./mythos-code-app/mcp.js?raw";
import BILD_3D from "./mythos-code-shared/bild3d.js?raw";
import APP_PC from "./mythos-code-app/pc.js?raw";
import APP_BLENDER from "./mythos-code-app/blender.js?raw";
import BLENDER_KIT from "./mythos-code-shared/blenderkit.py?raw";
import APP_CONNSYNC from "./mythos-code-app/connsync.js?raw";
import APP_VOICE from "./mythos-code-app/voice.js?raw";
// Gebündelte Sprach-Worker (npm run build:app-voice): Piper (Stimme) und Whisper (Erkennung), gzip + base64.
import APP_TTS_WORKER_GZ from "./mythos-code-app/tts-worker.js.gz.b64?raw";
import APP_STT_WORKER_GZ from "./mythos-code-app/stt-worker.js.gz.b64?raw";
// Mythos-Handy-App: native SwiftUI-App (Chat, Wetter, PC-Fernsteuerung), direkt mit dem Backend verbunden.
import HANDY_PROJECT_YML from "./mythos-handy/project.yml?raw";
const HANDY_SOURCES = import.meta.glob("./mythos-handy/{Sources,Shared,Widget}/*.swift", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
import HANDY_LOGO_CONTENTS from "./mythos-handy/Resources/Assets.xcassets/Logo.imageset/Contents.json?raw";
import HANDY_ASSETS_CONTENTS from "./mythos-handy/Resources/Assets.xcassets/Contents.json?raw";
import HANDY_APPICON_CONTENTS from "./mythos-handy/Resources/Assets.xcassets/AppIcon.appiconset/Contents.json?raw";
import HANDY_ACCENT_CONTENTS from "./mythos-handy/Resources/Assets.xcassets/AccentColor.colorset/Contents.json?raw";

/** base64-kodiertes gzip entpacken (im Browser beim ZIP-Bau). */
async function gunzipB64(b64: string): Promise<string> {
  const bytes = Uint8Array.from(atob(b64.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

/** Platzhalter ersetzen (alle Vorkommen). Zeilenenden auf LF, sonst bricht z. B. die Shebang-Zeile unter Linux/macOS. */
const fill = (src: string, vars: Record<string, string> = {}) =>
  Object.entries(vars).reduce((out, [k, v]) => out.split(k).join(v.replace(/\r\n/g, "\n")), src.replace(/\r\n/g, "\n"));

// Werkzeug-Parser steckt in tools.js (CLI, App-Hauptprozess) und wird zusätzlich in renderer.js eingefügt.
const TOOL_PARSE = TOOL_PARSE_RAW + "\n" + SKILLS_JS;
const SHARED_TOOLS = fill(SHARED_TOOLS_RAW, { "/*@@SKILLS@@*/ []": skillsJson(), "// @@TOOL_PARSE@@": TOOL_PARSE, "/*@@MODEL_CATALOG@@*/ { families: [], efforts: {} }": modelCatalogJson(), "/*@@PLAYBOOK@@*/ \"\"": JSON.stringify(MYTHOS_PLAYBOOK) });

export const CLI_PKG = "mythos-code";
export const CLI_VERSION = "1.30.0"; // in GitHub Actions automatisch 1.26.<Build-Nummer>
/** Version für die ZIP von der Website (zum selbst `npm publish`en): jede ZIP bekommt eine neue,
 *  höhere Nummer (Minuten seit 2026), damit npm nie „Version existiert schon“ meldet und alle Nutzer
 *  beim nächsten Start automatisch updaten. */
const zipCliVersion = () => CLI_VERSION.replace(/\.\d+$/, "." + Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 60000));
const API = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/v1-messages`;

const pkgJson = (ver = zipCliVersion()) => JSON.stringify({
  name: CLI_PKG,
  version: ver,
  description: "Mythos Code – KI-Coding-Agent im Terminal (by Mythoscraft)",
  bin: { "mythos": "bin/mythos.js", "mythos-code": "bin/mythos.js" },
  type: "module",
  files: ["bin", "README.md"],
  engines: { node: ">=18" },
  keywords: ["ai", "cli", "agent", "mythos", "coding"],
  license: "MIT",
}, null, 2);

const readme = () => `# Mythos Code

KI-Coding-Agent im Terminal – by Mythoscraft.

\`\`\`
npm install -g ${CLI_PKG}
mythos login
mythos
\`\`\`
`;

const cliConnectors = () => JSON.stringify(CONNECTOR_CATALOG.map(({ id, name, desc, url, mode, tokenHint, tokenUrl }) => ({ id, name, desc, url, mode, tokenHint, tokenUrl })));

export async function buildCliZip(site: string): Promise<Blob> {
  const zip = new JSZip();
  const root = zip.folder(CLI_PKG)!;
  const ver = zipCliVersion();
  root.file("package.json", pkgJson(ver));
  root.file("README.md", readme());
  root.folder("bin")!.file("mythos.js", fill(CLI_JS, { "// @@SHARED_TOOLS@@": SHARED_TOOLS, "__API__": API, "__SITE__": site, "__CLI_VERSION__": ver, "__CLI_PKG__": CLI_PKG, "/*@@CLI_CONNECTORS@@*/[]": cliConnectors() }), { unixPermissions: "755" });
  // Connectoren: dieselben Module wie in der Desktop-App (CommonJS, deshalb .cjs).
  root.folder("bin")!.file("mcp.cjs", fill(APP_MCP));
  root.folder("bin")!.file("blender.cjs", fill(APP_BLENDER));
  root.folder("bin")!.file("blenderkit.py", BLENDER_KIT);
  root.folder("bin")!.file("bild3d.cjs", BILD_3D);
  root.folder("bin")!.file("connsync.cjs", fill(APP_CONNSYNC));
  root.folder("bin")!.file("agentkit.cjs", AGENT_KIT);
  root.folder("bin")!.file("gamekit.cjs", GAME_KIT);
  root.folder("bin")!.file("filmkit.cjs", FILM_KIT);
  root.folder("bin")!.file("sitekit.cjs", SITE_KIT);
  root.folder("bin")!.file("musikkit.cjs", MUSIC_KIT);
  root.folder("bin")!.file("kitnode.cjs", KIT_NODE);
  return zip.generateAsync({ type: "blob", platform: "UNIX" });
}

export const ADMIN_GUIDE = `## ✦ Mythos Code – Paket bereit

Die ZIP **${CLI_PKG}.zip** wurde heruntergeladen. So lädst du sie bei npm hoch:

1. ZIP entpacken, dann in CMD in den Ordner wechseln:
\`\`\`cmd
cd Downloads\\${CLI_PKG}\\${CLI_PKG}
\`\`\`
2. Kostenlosen Account auf https://www.npmjs.com/signup erstellen und einloggen:
\`\`\`cmd
npm login
\`\`\`
3. Lokal testen (optional):
\`\`\`cmd
npm link
mythos
\`\`\`
4. Veröffentlichen:
\`\`\`cmd
npm publish --access public
\`\`\`
> Falls der Name \`${CLI_PKG}\` schon vergeben ist: in \`package.json\` den \`name\` z. B. auf \`@deinname/mythos-code\` ändern.

Für Updates: \`version\` in package.json erhöhen und erneut \`npm publish\`.
Danach können Pro-Nutzer im Chat **/code** eingeben.`;

export const USER_GUIDE = `## ✦ Mythos Code installieren

Öffne **CMD** (oder PowerShell / Terminal) und gib ein:
\`\`\`cmd
npm install -g ${CLI_PKG}
\`\`\`
Dann anmelden – dein Browser öffnet sich, dort auf **Authentifizieren** klicken:
\`\`\`cmd
mythos login
\`\`\`
Und starten – in dem Projektordner, an dem Mythos arbeiten soll:
\`\`\`cmd
mythos
\`\`\`
Mythos Code kann Dateien lesen/schreiben und Befehle ausführen – vor jeder Aktion fragt es dich (\`a\` = immer erlauben, oder mit \`mythos --yes\` starten).
Voraussetzung: [Node.js](https://nodejs.org) ab Version 18.

**Im Terminal:** \`/hilfe\` zeigt alle Befehle, **Strg+C** stoppt Mythos. \`/goal <ziel>\` arbeitet selbstständig bis zum Ziel (mit Zusammenfassung), \`/merken <text>\` schreibt ins Projekt-Gedächtnis \`MYTHOS.md\`, \`/commit\` committet mit einer von Mythos geschriebenen Nachricht, \`/handy <ntfy-link>\` schickt dir eine Nachricht aufs Handy. Bilder: Datei einfach ins Terminal ziehen. Mythos kann im Internet suchen, \`/modell\` wechselt das Modell, \`/tokens\` zeigt den Verbrauch. Neu: \`/review\`, \`/pr\`, \`/stats\`, \`/export\`, \`/kompakt\`, Dateien mit \`@pfad\` erwähnen und eigene Befehle aus \`.mythos/commands/\`.`;

// ================= Mythos Code Desktop-App (Electron) =================
export const APP_PKG = "mythos-code-app";
export const APP_DOWNLOAD_SETTING = "codeprogram_download_url";
export const APP_UPDATE_SETTING = "codeprogram_update";
export const APP_VERSION = "2.38.0"; // in GitHub Actions automatisch 2.34.<Build-Nummer>

/** Google-Drive-Freigabelink -> direkter Download-Link (andere https-Links bleiben unverändert). */
export function toDirectDownloadUrl(input: string): string | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  if (/(^|\.)google\.com$/.test(u.hostname)) {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || u.searchParams.get("id");
    if (id) return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;
  }
  return u.toString();
}

export const APP_USER_GUIDE = (url: string) => `## ✦ Mythos Code App

Der Download von **${decodeURIComponent(url.split("/").pop() || "MythosCode-Setup.exe")}** startet gleich. Falls nicht: [hier klicken](${url}).

1. Die heruntergeladene **Setup-EXE** ausführen. Falls Windows „Der Computer wurde durch Windows geschützt“ zeigt: **Weitere Informationen → Trotzdem ausführen**.
2. App öffnen → **Mit MythosAI anmelden** → im Browser auf **Authentifizieren** klicken.
3. Ordner wählen, optional **Vollzugriff** einschalten – fertig. Mit 📎 kannst du Dateien hochladen, oben siehst du Laufzeit und Usage (Pro = unbegrenzt).
4. Links findest du deine **Projekte** und **gespeicherten Chats**. Mit ✎ bearbeitest du eine Nachricht, mit ■ (oder Esc) stoppst du Mythos.
5. Tippe **/** für Befehle. Mit **/goal <ziel>** arbeitet Mythos selbstständig, bis das Ziel erreicht ist – du kannst das Fenster schließen (Mythos läuft im Tray weiter), der PC muss aber anbleiben. Nach einem Neustart geht es mit **▶ Weitermachen** weiter.
6. Dateien und Bilder einfach ins Fenster ziehen oder mit **Strg+V** einfügen. Während Mythos arbeitet, reiht **Enter** weitere Aufgaben in die **Warteschlange** ein.
7. \`/merken\` füllt das Projekt-Gedächtnis (\`MYTHOS.md\`), \`/commit\` und \`/push\` erledigen Git, \`/handy <ntfy-link>\` schickt dir Nachrichten aufs Handy.
8. Oben: Modell wählen, 👁 Live-Vorschau, 🗂 Dateibaum mit Editor, ⌨ Terminal, ☀ helles Design. Mehrere Chats können gleichzeitig arbeiten. **Automatisch testen** unten einschalten – Mythos repariert fehlschlagende Tests selbst. \`/mcp\` und \`/hooks\` richten MCP-Server und Hooks ein.
9. 🎙 **Sprachmodus**: einfach mit Mythos reden – er hört zu (Whisper), arbeitet und antwortet mit natürlicher Stimme (Piper). Beides läuft lokal, beim ersten Mal werden die Sprachmodelle geladen. „Hey Mythos“, 📷 Kamera und 🖥 Bildschirm lassen sich dazuschalten.
10. Mythos plant größere Aufgaben als **📋 Aufgabenliste**. \`/review\` prüft deine Änderungen, \`/pr\` erstellt einen Pull Request, \`/stats\` zeigt Projektzahlen, \`/export\` speichert den Chat. Eigene Befehle legst du mit \`/befehl-neu\` an. Tastenkürzel: \`/tasten\`.
11. Mit **@** erwähnst du Dateien (ihr Inhalt geht mit), **✨** formuliert deine Aufgabe präziser, **📌** pinnt Chats an, **↻** generiert die letzte Antwort neu. \`/später 22:00 <aufgabe>\` plant Aufgaben, \`/kompakt\` fasst lange Chats zusammen, \`/ton aus\` schaltet den Fertig-Ton ab.
12. **Updates**: Beim ersten Öffnen am Tag zeigt die App oben, ob sie aktuell ist. Gibt es eine neue Version, bleibt der Hinweis stehen. Ein Klick auf **Jetzt updaten** lädt und installiert sie, danach startet Mythos Code neu. \`/update\` sucht sofort.`;
const FN_BASE = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1`;

const appPkg = () => JSON.stringify({
  name: APP_PKG,
  productName: "Mythos Code",
  version: APP_VERSION,
  description: "Mythos Code – KI-Coding-Agent als App (by Mythoscraft)",
  main: "main.js",
  author: "Mythoscraft",
  license: "MIT",
  scripts: { start: "electron .", dist: "electron-builder --win nsis --publish never" },
  dependencies: { "electron-updater": "^6.1.8" },
  devDependencies: { electron: "^31.0.0", "electron-builder": "^24.13.3" },
  build: {
    appId: "online.mythoscraft.mythoscode",
    productName: "Mythos Code",
    publish: { provider: "generic", url: "https://github.com/ok6416411-source/mythos-ai-final-version/releases/download/code-latest" },
    files: ["main.js", "preload.js", "index.html", "agentkit.js", "gamekit.js", "filmkit.js", "sitekit.js", "musikkit.js", "musikui.js", "kitnode.js", "smartui.js", "steps.js", "markdown.js", "mcp.js", "pc.js", "blender.js", "blenderkit.py", "bild3d.js", "connsync.js", "voice.js", "tts-worker.js", "stt-worker.js", "renderer.js", "config.json", "icon.png"],
    win: { target: "nsis", icon: "icon.png" },
    nsis: { oneClick: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, shortcutName: "Mythos Code", artifactName: "MythosCode-Setup-${version}.exe" },
  },
}, null, 2);

const appWorkflow = () => `name: Build Mythos Code Setup
on:
  push:
  workflow_dispatch:
jobs:
  build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm install
      - run: npm run dist
      - uses: actions/upload-artifact@v4
        with:
          name: MythosCode-Setup
          path: dist/*.exe
`;

/** Connector-Verzeichnis für die Code-App (wie scripts/build-desktop.mjs); Bild-Logos als data:-URL wegen der CSP der App. */
async function connectorsJson(site: string): Promise<string> {
  const toDataUrl = async (file: string) => {
    const buf = await fetch(new URL(file, site)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    if (!buf) return undefined;
    let bin = ""; new Uint8Array(buf).forEach((b) => { bin += String.fromCharCode(b); });
    return `data:${file.endsWith(".svg") ? "image/svg+xml" : "image/png"};base64,${btoa(bin)}`;
  };
  const list = await Promise.all(CONNECTOR_CATALOG.map(async ({ from: _f, to: _t, icon: _i, ...c }) => {
    const logo = BRAND_LOGOS[c.id];
    if (logo) return { ...c, path: logo.path, color: logo.color };
    const img = BRAND_FILES[c.id] ? await toDataUrl(BRAND_FILES[c.id]) : undefined;
    return img ? { ...c, img } : c;
  }));
  return JSON.stringify(list);
}

export async function buildAppZip(site: string): Promise<Blob> {
  const zip = new JSZip();
  const root = zip.folder(APP_PKG)!;
  // Mythoscraft-Logo: App-Icon, Setup-EXE-Icon und Logo in der Oberfläche.
  const icon = await fetch(new URL("/icon.png", site)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  if (!icon) throw new Error("Logo (/icon.png) konnte nicht geladen werden.");
  root.file("icon.png", icon);
  root.file("package.json", appPkg());
  root.file("main.js", fill(APP_MAIN, { "// @@SHARED_TOOLS@@": SHARED_TOOLS }));
  root.file("preload.js", fill(APP_PRELOAD));
  root.file("index.html", fill(APP_HTML));
  root.file("smartui.js", fill(SMART_UI));
  root.file("steps.js", STEPS);
  root.file("agentkit.js", AGENT_KIT);
  root.file("gamekit.js", GAME_KIT);
  root.file("filmkit.js", FILM_KIT);
  root.file("sitekit.js", SITE_KIT);
  root.file("musikkit.js", MUSIC_KIT);
  root.file("musikui.js", MUSIC_UI);
  root.file("kitnode.js", KIT_NODE);
  root.file("markdown.js", fill(APP_MARKDOWN));
  root.file("mcp.js", fill(APP_MCP));
  root.file("blender.js", fill(APP_BLENDER));
  root.file("pc.js", APP_PC);
  root.file("blenderkit.py", BLENDER_KIT);
  root.file("bild3d.js", BILD_3D);
  root.file("connsync.js", fill(APP_CONNSYNC));
  root.file("voice.js", fill(APP_VOICE));
  root.file("tts-worker.js", await gunzipB64(APP_TTS_WORKER_GZ));
  root.file("stt-worker.js", await gunzipB64(APP_STT_WORKER_GZ));
  root.file("renderer.js", fill(APP_RENDERER, { "// @@TEAM@@": APP_TEAM, "// @@ACCOUNT@@": APP_ACCOUNT + "\n" + APP_KITUI, "// @@FX_ENGINE@@": FX_ENGINE, "// @@TOOL_PARSE@@": TOOL_PARSE, "/*@@CONNECTORS@@*/[]": await connectorsJson(site), "__SITE__": site, "__FN__": FN_BASE }));
  root.file("config.json", JSON.stringify({ site }, null, 2));
  root.file("README.md", "# Mythos Code App\n\nWird per GitHub Actions zu `MythosCode-Setup.exe` gebaut.\n");
  root.folder(".github")!.folder("workflows")!.file("build.yml", appWorkflow());
  return zip.generateAsync({ type: "blob", platform: "UNIX" });
}

export const APP_ADMIN_GUIDE = `## ✦ Mythos Code App – Paket bereit

Die ZIP **${APP_PKG}.zip** wurde heruntergeladen. So wird daraus eine **Setup-EXE**:

1. ZIP entpacken.
2. Auf https://github.com/new ein neues Repository erstellen, z. B. \`mythos-code-app\` (Privat geht auch).
3. Auf der Repo-Seite **„uploading an existing file“** klicken und **den Inhalt** des Ordners \`${APP_PKG}\` hineinziehen – **inklusive dem Ordner \`.github\`** (versteckter Ordner! In Windows unter *Ansicht → Ausgeblendete Elemente* einschalten). → **Commit changes**.
4. Oben auf **Actions** klicken. Der Build „Build Mythos Code Setup“ startet automatisch (ca. 3–5 Min.). Falls nicht: links auswählen → **Run workflow**.
5. Wenn er grün ist: den Build öffnen → unten bei **Artifacts** auf **MythosCode-Setup** klicken → ZIP entpacken → darin liegt **MythosCode-Setup.exe**.
6. Die EXE in **Google Drive** hochladen → Rechtsklick → **Freigeben** → „Jeder mit dem Link“ → Link kopieren.
7. Hier im Chat eingeben:
\`\`\`
/codeprogrammadminupload <dein Google-Drive-Link>
\`\`\`
Danach kann jeder mit **/codeprogramm** die Setup-EXE herunterladen.`;

// ================= Mythos-Handy-App (iOS, per AltStore/AltServer sideloaden) =================
export const HANDY_PKG = "mythos-handy-app";
export const HANDY_DOWNLOAD_SETTING = "handyapp_download_url";
export const HANDY_VERSION = "3.34.0";

/** PNG im Browser auf Zielgröße bringen (für die iOS-App-Icons in allen nötigen Auflösungen). */
async function resizePng(buf: ArrayBuffer, size: number, transparent = false): Promise<ArrayBuffer> {
  const bitmap = await createImageBitmap(new Blob([buf], { type: "image/png" }));
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d", { alpha: transparent });
  if (!ctx) throw new Error("App-Symbol konnte nicht erzeugt werden.");
  ctx.drawImage(bitmap, 0, 0, size, size);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  return blob.arrayBuffer();
}

const handyWorkflow = () => `name: Mythos-Handy-App bauen
on:
  push:
    branches: [main]
  workflow_dispatch: {}
jobs:
  build:
    runs-on: macos-15
    steps:
      - uses: actions/checkout@v4
      - name: Neuestes Xcode wählen (iOS 26 SDK für Liquid Glass)
        run: |
          XC=$(ls -d /Applications/Xcode_26*.app 2>/dev/null | sort -V | tail -1)
          [ -n "$XC" ] || XC=$(ls -d /Applications/Xcode_*.app | sort -V | tail -1)
          sudo xcode-select -s "$XC/Contents/Developer"
      - name: XcodeGen installieren
        run: brew install xcodegen
      - name: Xcode-Projekt erzeugen
        run: xcodegen generate
      - name: Ohne Signatur für ein echtes Gerät bauen
        run: |
          xcodebuild -project MythosHandy.xcodeproj -scheme MythosHandy -configuration Release \\
            -sdk iphoneos -derivedDataPath build \\
            CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \\
            build
      - name: .ipa packen (unsigniert – AltStore/AltServer signiert beim Installieren)
        run: |
          set -e
          mkdir -p ipa/Payload
          cp -R "build/Build/Products/Release-iphoneos/Mythos.app" ipa/Payload/
          # Ad-hoc-Signatur mit App-Group, damit AltStore die Gruppe für App und Widget registriert.
          APP=ipa/Payload/Mythos.app
          test -d "$APP/PlugIns/MythosWidget.appex"
          codesign --force --sign - --timestamp=none --entitlements MythosWidget.entitlements "$APP/PlugIns/MythosWidget.appex"
          codesign --force --sign - --timestamp=none --entitlements Mythos.entitlements "$APP"
          cd ipa && zip -qr ../Mythos.ipa Payload
      - uses: actions/upload-artifact@v4
        with:
          name: Mythos-ipa
          path: Mythos.ipa
`;

/** Stimmen, zu denen es fertige Aufnahmen gibt (public/stimme/v1). */
const HANDY_VOICES = ["90042f76", "c5b66a80", "d83fade7", "693f341f", "88b18e0d"];
export async function buildHandyZip(site: string): Promise<Blob> {
  const zip = new JSZip();
  const root = zip.folder(HANDY_PKG)!;
  const icon = await fetch(new URL("/icon.png", site)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  if (!icon) throw new Error("Logo (/icon.png) konnte nicht geladen werden.");
  root.file("project.yml", fill(HANDY_PROJECT_YML, { "__APP_VERSION__": HANDY_VERSION }));
  const backend = {
    "__SITE__": site.replace(/\/$/, ""),
    "__SUPABASE_URL__": import.meta.env.VITE_SUPABASE_URL,
    "__SUPABASE_KEY__": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  };
  // Sources = App, Shared = App + Widget, Widget = Home-Bildschirm-Widget (eigenes App-Extension-Ziel).
  for (const [path, text] of Object.entries(HANDY_SOURCES)) {
    const [folder, name] = path.split("/").slice(-2);
    root.folder(folder)!.file(name, fill(text, backend));
  }
  root.folder("Resources")!.file("smartui.js", [SMART_UI, AGENT_KIT, BANK_PATTERNS, BANK_BIG, BANK_KIT].join("\n"));
  root.folder("Resources")!.file("gamekit.js", GAME_KIT);
  root.folder("Resources")!.file("filmkit.js", FILM_KIT);
  root.folder("Resources")!.file("sitekit.js", SITE_KIT);
  root.folder("Shared")!.file("widgetkit.js", WIDGET_KIT);
  root.folder("Resources")!.file("musikkit.js", MUSIC_KIT);
  root.folder("Resources")!.file("musikui.js", MUSIC_UI);
  root.folder("Resources")!.file("connectors.json", JSON.stringify(CONNECTOR_CATALOG.filter((c) => c.mode !== "local"))); // lokale Programme gibt es nur am PC
  // Fertige kurze Sätze für den Sprachmodus („Einen Moment bitte.“); fehlt einer, wird er vertont.
  await Promise.all(HANDY_VOICES.flatMap((v) => (["de", "en"] as const).flatMap((lang) => Object.keys(kit.VOICE_CLIPS[lang]).map(async (key) => {
    const path = kit.voiceClipPath(v, { key, lang });
    const clip = await fetch(new URL(path, site)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    if (clip) root.folder("Resources")!.file(path.split("/").pop()!, clip);
  }))));
  const assets = root.folder("Resources")!.folder("Assets.xcassets")!;
  assets.file("Contents.json", HANDY_ASSETS_CONTENTS);
  assets.folder("AccentColor.colorset")!.file("Contents.json", HANDY_ACCENT_CONTENTS);
  const appicon = assets.folder("AppIcon.appiconset")!;
  appicon.file("Contents.json", HANDY_APPICON_CONTENTS);
  for (const size of [40, 60, 58, 87, 80, 120, 180, 1024]) {
    appicon.file(`icon-${size}.png`, await resizePng(icon, size));
  }
  const logo = assets.folder("Logo.imageset")!;
  logo.file("Contents.json", HANDY_LOGO_CONTENTS);
  logo.file("logo.png", await resizePng(icon, 512, true));
  root.file(".gitignore", "MythosHandy.xcodeproj/\nbuild/\nipa/\nDerivedData/\nGenerated-Info.plist\n");
  root.file("README.md", "# Mythos AI iPhone\n\nNative SwiftUI-App: Chat mit Live-Antworten und Wetterkarte, Fernsteuerung der Mythos-Code-App am PC und Einstellungen, direkt mit dem Mythos-Backend verbunden. Wird per GitHub Actions zu einer unsignierten `Mythos.ipa` gebaut. Installation über AltStore Classic und AltServer; kostenlose Apple-IDs müssen alle sieben Tage erneut signieren. Keine App-Store-Signatur.\n");
  root.folder(".github")!.folder("workflows")!.file("build-ipa.yml", handyWorkflow());
  return zip.generateAsync({ type: "blob", platform: "UNIX" });
}

export const HANDY_ADMIN_GUIDE = `## ✦ Mythos-Handy-App – Paket bereit

Die ZIP **${HANDY_PKG}.zip** wurde heruntergeladen. So wird daraus eine installierbare iPhone-App:

1. ZIP entpacken.
2. Auf https://github.com/new ein neues Repository erstellen, z. B. \`mythos-handy-app\` (Privat geht auch).
3. Auf der Repo-Seite **„uploading an existing file“** klicken und **den Inhalt** des Ordners \`${HANDY_PKG}\` hineinziehen – **inklusive dem Ordner \`.github\`** (versteckter Ordner! In Windows unter *Ansicht → Ausgeblendete Elemente* einschalten). → **Commit changes**.
4. Oben auf **Actions** klicken. Der Build „Mythos-Handy-App bauen“ startet automatisch (ca. 5–10 Min., da Xcode). Falls nicht: links auswählen → **Run workflow**.
5. Wenn er grün ist: den Build öffnen → unten bei **Artifacts** auf **Mythos-ipa** klicken → ZIP entpacken → darin liegt **Mythos.ipa**.
6. Die \`.ipa\` in **Google Drive** hochladen → Rechtsklick → **Freigeben** → „Jeder mit dem Link“ → Link kopieren.
7. Hier im Chat eingeben:
\`\`\`
/handyappupload <dein Google-Drive-Link>
\`\`\`
Danach kann jeder mit **/handyapp** die Anleitung zum Installieren bekommen.

**Wichtig:** Die \`.ipa\` ist absichtlich unsigniert – erst **AltStore/AltServer** signiert sie beim Installieren mit einer kostenlosen Apple-ID. Ohne das lässt sich die Datei nicht auf einem iPhone installieren.`;

export const HANDY_USER_GUIDE = (url: string) => `## ✦ Mythos-Handy-App installieren

Native iPhone-App: Chats mit Live-Antworten und Wetterkarte, dein Verlauf von der Website und die Fernsteuerung deines PCs, schnell und ohne eingebettete Website.

**Installation mit AltStore Classic und AltServer:**
Die IPA ist unsigniert. AltStore PAL kann diese Datei nicht direkt installieren.

1. AltServer auf einem Windows/Mac-PC installieren: https://altstore.io
2. iPhone per Kabel verbinden, in AltServer **„Install AltStore“** wählen, mit kostenloser Apple-ID anmelden.
3. Die \`.ipa\` (${url}) auf das iPhone übertragen (AirDrop/Dateien) und über AltStore installieren.
4. **Wichtig:** Mit einer kostenlosen Apple-ID läuft die Signatur nach **7 Tagen** ab – AltServer muss dafür ab und zu (mit dem iPhone im selben WLAN) laufen, damit es sich automatisch erneuert.

**Danach in der App:**
- **Chat:** mit deinem Mythos-Konto anmelden. Deine Chats sind dieselben wie auf der Website. Frag z. B. „Wie wird das Wetter morgen?“
- **PC:** in der Mythos-Code-App auf dem PC \`/koppeln\` eingeben, den Link kopieren und in der App auf **Link einfügen** tippen. Schon kannst du dem PC von unterwegs Aufgaben schicken, Ende-zu-Ende verschlüsselt.
- **Einstellungen:** Modell, Wetter-Ort oder Standort, Hell/Dunkel, Konto & Tarif.`;
