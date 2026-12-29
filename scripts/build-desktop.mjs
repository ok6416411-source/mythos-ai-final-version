// Baut die Quellordner für Mythos Code App (Electron) und Mythos CLI aus src/lib –
// genau so, wie buildAppZip()/buildCliZip() in src/lib/mythosCli.ts die ZIPs packen.
// GitHub Actions (.github/workflows/build-apps.yml) macht daraus Setup-EXE und npm-Paket.
//
//   node scripts/build-desktop.mjs [ausgabeordner]   (Standard: build/desktop)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] || path.join(root, "build/desktop"));
const lib = (p) => fs.readFileSync(path.join(root, "src/lib", p), "utf8");

const SITE = process.env.MYTHOS_SITE_URL || "https://mythos-ai-final-versionolololo.lovable.app";
const env = fs.existsSync(path.join(root, ".env")) ? fs.readFileSync(path.join(root, ".env"), "utf8") : "";
// Eigenes Backend (backend.json) hat Vorrang vor Lovable Cloud (.env), wie in vite.config.ts.
const backend = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, "backend.json"), "utf8")); } catch { return {}; } })();
const PROJECT_ID = process.env.VITE_SUPABASE_PROJECT_ID || (backend.url && backend.anonKey && (backend.projectId || new URL(backend.url).hostname.split(".")[0]))
  || env.match(/VITE_SUPABASE_PROJECT_ID="?([\w-]+)"?/)?.[1];
if (!PROJECT_ID) throw new Error("VITE_SUPABASE_PROJECT_ID fehlt (.env)");
const FN_BASE = `https://${PROJECT_ID}.supabase.co/functions/v1`;
const API = `${FN_BASE}/v1-messages`;

const cliTs = lib("mythosCli.ts");
const constant = (name) => cliTs.match(new RegExp(`export const ${name} = "([^"]+)"`))?.[1];
// Automatische Versionsnummer: In GitHub Actions wird aus "2.16.0" → "2.16.<Build-Nummer>".
// So bekommt jede Änderung an App/CLI eine neue, höhere Version und alle Nutzer ein Update –
// ohne dass jemand die Nummer von Hand erhöhen muss.
const RUN = Number(process.env.GITHUB_RUN_NUMBER || 0);
const auto = (v) => (RUN && /^\d+\.\d+\.\d+$/.test(v || "") ? v.split(".").slice(0, 2).join(".") + "." + RUN : v);
const APP_VERSION = auto(constant("APP_VERSION"));
const CLI_VERSION = auto(constant("CLI_VERSION"));
const CLI_PKG = constant("CLI_PKG");
const APP_PKG = constant("APP_PKG");
if (!APP_VERSION || !CLI_VERSION || !CLI_PKG || !APP_PKG) throw new Error("Versionen in src/lib/mythosCli.ts nicht gefunden");

// Wie fill() in mythosCli.ts: Platzhalter ersetzen, Zeilenenden auf LF.
const fill = (src, vars = {}) =>
  Object.entries(vars).reduce((o, [k, v]) => o.split(k).join(v.replace(/\r\n/g, "\n")), src.replace(/\r\n/g, "\n"));
const gunzipB64 = (b64) => zlib.gunzipSync(Buffer.from(b64.replace(/\s+/g, ""), "base64")).toString("utf8");
const write = (dir, file, content, mode) => {
  const p = path.join(dir, file);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
  if (mode) fs.chmodSync(p, mode);
};

const TOOL_PARSE = lib("mythos-code-shared/toolparse.js") + "\n" + lib("mythos-code-shared/skills.js");
// Modellkatalog (TypeScript) mit esbuild laden – gleiche Daten wie Website und Server.
const { transformSync, buildSync } = await import("esbuild");
const catSrc = transformSync(fs.readFileSync(path.join(root, "supabase/functions/_shared/modelCatalog.ts"), "utf8"), { loader: "ts", format: "esm" }).code;
const CAT = await import("data:text/javascript;base64," + Buffer.from(catSrc).toString("base64"));
const MODEL_CATALOG_JSON = JSON.stringify({ families: CAT.MODEL_FAMILIES.map(({ efforts, changelog: _c, ...f }) => ({ ...f, efforts: efforts.map((e) => ({ id: e.id, minTier: e.minTier })) })), efforts: Object.fromEntries(Object.entries(CAT.EFFORTS).map(([k, v]) => [k, { label: v.label, hint: v.hint }])) });
// Connector-Verzeichnis + echte Logos (gleich wie auf der Website); Bild-Logos als data:-URL (CSP der App).
const tsModule = async (file) => import("data:text/javascript;base64," + Buffer.from(transformSync(fs.readFileSync(path.join(root, file), "utf8"), { loader: "ts", format: "esm" }).code).toString("base64"));
const { CONNECTOR_CATALOG } = await tsModule("src/lib/connectorCatalog.ts");
const { BRAND_LOGOS, BRAND_FILES } = await tsModule("src/lib/connectorLogos.ts");
const dataUrl = (file) => "data:" + (file.endsWith(".svg") ? "image/svg+xml" : "image/png") + ";base64," + fs.readFileSync(path.join(root, "public", file)).toString("base64");
const CONNECTORS_JSON = JSON.stringify(CONNECTOR_CATALOG.map(({ from: _f, to: _t, icon: _i, ...c }) => ({
  ...c, ...(BRAND_LOGOS[c.id] ? { path: BRAND_LOGOS[c.id].path, color: BRAND_LOGOS[c.id].color } : BRAND_FILES[c.id] ? { img: dataUrl(BRAND_FILES[c.id]) } : {}),
})));
const CLI_CONNECTORS = JSON.stringify(CONNECTOR_CATALOG.map(({ id, name, desc, url, mode, tokenHint, tokenUrl }) => ({ id, name, desc, url, mode, tokenHint, tokenUrl })));
// Arbeitsweise: dieselbe Quelle wie Website und iPhone-App (supabase/functions/_shared/playbook.ts).
const { MYTHOS_PLAYBOOK } = await tsModule("supabase/functions/_shared/playbook.ts");
// Skills (Fachanleitungen): skills.ts samt craftKnowledge.ts bündeln, weil die Datei eigene Importe hat.
const skillsSrc = buildSync({ entryPoints: [path.join(root, "supabase/functions/_shared/skills.ts")], bundle: true, format: "esm", write: false, charset: "utf8" }).outputFiles[0].text;
const { skillsJson } = await import("data:text/javascript;base64," + Buffer.from(skillsSrc).toString("base64"));
const SHARED_TOOLS = fill(lib("mythos-code-shared/tools.js"), { "/*@@SKILLS@@*/ []": skillsJson(), "/*@@PLAYBOOK@@*/ \"\"": JSON.stringify(MYTHOS_PLAYBOOK), "// @@TOOL_PARSE@@": TOOL_PARSE, "/*@@MODEL_CATALOG@@*/ { families: [], efforts: {} }": MODEL_CATALOG_JSON });
fs.rmSync(out, { recursive: true, force: true });

// ---- Desktop-App ----
const app = path.join(out, "app");
write(app, "package.json", JSON.stringify({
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
    // Update-Quelle für electron-updater: das Release "code-latest" (latest.yml + versionierte Setup-EXE).
    publish: { provider: "generic", url: "https://github.com/ok6416411-source/mythos-ai-final-version/releases/download/code-latest" },
    files: ["main.js", "preload.js", "index.html", "agentkit.js", "gamekit.js", "filmkit.js", "sitekit.js", "musikkit.js", "musikui.js", "kitnode.js", "smartui.js", "steps.js", "markdown.js", "mcp.js", "pc.js", "blender.js", "blenderkit.py", "bild3d.js", "connsync.js", "voice.js", "tts-worker.js", "stt-worker.js", "renderer.js", "config.json", "icon.png"],
    win: { target: "nsis", icon: "icon.png" },
    nsis: { oneClick: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, shortcutName: "Mythos Code", artifactName: "MythosCode-Setup-${version}.exe" },
  },
}, null, 2));
fs.copyFileSync(path.join(root, "public/icon.png"), path.join(app, "icon.png"));
write(app, "main.js", fill(lib("mythos-code-app/main.js"), { "// @@SHARED_TOOLS@@": SHARED_TOOLS }));
for (const f of ["preload.js", "index.html", "markdown.js", "mcp.js", "pc.js", "blender.js", "connsync.js", "voice.js"]) write(app, f, fill(lib(`mythos-code-app/${f}`)));
write(app, "smartui.js", fill(lib("mythos-code-shared/smartui.js")));
for (const f of ["steps.js", "agentkit.js", "gamekit.js", "filmkit.js", "sitekit.js", "musikkit.js", "musikui.js", "kitnode.js", "bild3d.js", "blenderkit.py"]) write(app, f, lib(`mythos-code-shared/${f}`));
write(app, "tts-worker.js", gunzipB64(lib("mythos-code-app/tts-worker.js.gz.b64")));
write(app, "stt-worker.js", gunzipB64(lib("mythos-code-app/stt-worker.js.gz.b64")));
write(app, "renderer.js", fill(lib("mythos-code-app/renderer.js"), { "// @@TEAM@@": lib("mythos-code-app/team.js"), "// @@ACCOUNT@@": lib("mythos-code-app/account.js") + "\n" + lib("mythos-code-app/kitui.js"), "// @@FX_ENGINE@@": lib("mythos-code-shared/fxengine.js"), "// @@TOOL_PARSE@@": TOOL_PARSE, "/*@@CONNECTORS@@*/[]": CONNECTORS_JSON, "__SITE__": SITE, "__FN__": FN_BASE }));
write(app, "config.json", JSON.stringify({ site: SITE }, null, 2));

// ---- CLI (npm-Paket) ----
const cli = path.join(out, "cli");
write(cli, "package.json", JSON.stringify({
  name: CLI_PKG,
  version: CLI_VERSION,
  description: "Mythos Code – KI-Coding-Agent im Terminal (by Mythoscraft)",
  bin: { "mythos": "bin/mythos.js", "mythos-code": "bin/mythos.js" },
  type: "module",
  files: ["bin", "README.md"],
  engines: { node: ">=18" },
  keywords: ["ai", "cli", "agent", "mythos", "coding"],
  license: "MIT",
}, null, 2));
write(cli, "README.md", `# Mythos Code\n\nKI-Coding-Agent im Terminal – by Mythoscraft.\n\n\`\`\`\nnpm install -g ${CLI_PKG}\nmythos login\nmythos\n\`\`\`\n\nUpdates kommen automatisch beim Start (abschalten: \`MYTHOS_NO_UPDATE=1\`). Manuell: \`mythos update\`.\n`);
write(cli, "bin/mythos.js", fill(lib("mythos-code-cli/mythos.js"), { "// @@SHARED_TOOLS@@": SHARED_TOOLS, "__API__": API, "__SITE__": SITE, "__CLI_VERSION__": CLI_VERSION, "__CLI_PKG__": CLI_PKG, "/*@@CLI_CONNECTORS@@*/[]": CLI_CONNECTORS }), 0o755);
// Connectoren: dieselben Module wie in der Desktop-App (CommonJS, deshalb .cjs).
write(cli, "bin/mcp.cjs", fill(lib("mythos-code-app/mcp.js")));
write(cli, "bin/blender.cjs", fill(lib("mythos-code-app/blender.js")));
write(cli, "bin/blenderkit.py", lib("mythos-code-shared/blenderkit.py"));
write(cli, "bin/connsync.cjs", fill(lib("mythos-code-app/connsync.js")));
for (const f of ["agentkit", "gamekit", "filmkit", "sitekit", "musikkit", "kitnode", "bild3d"]) write(cli, `bin/${f}.cjs`, lib(`mythos-code-shared/${f}.js`));

const summary = { appVersion: APP_VERSION, cliVersion: CLI_VERSION, cliPackage: CLI_PKG, out };
console.log(JSON.stringify(summary));
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `app_version=${APP_VERSION}\ncli_version=${CLI_VERSION}\ncli_package=${CLI_PKG}\n`);
}
