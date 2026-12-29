// Findet Namen, die nirgends angelegt sind (die Syntaxprüfung allein sieht das nicht): node scripts/check-names.mjs <ordner>
import { Linter } from "eslint"; import globals from "globals"; import fs from "node:fs"; import path from "node:path";
const out = process.argv[2], linter = new Linter(); let bad = 0;
const files = { "app/main.js": globals.node, "app/preload.js": { ...globals.node, ...globals.browser }, "app/mcp.js": globals.node, "app/voice.js": globals.browser, "app/renderer.js": globals.browser, "cli.mjs": { ...globals.node, ...globals.browser } };
const pageNames = ["agentkit", "gamekit", "filmkit", "sitekit", "musikkit", "musikui", "steps", "smartui", "markdown", "connsync", "voice"].flatMap((f) => [...fs.readFileSync(path.join(out, "app", f + ".js"), "utf8").matchAll(/^(?:async )?(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)|(?:window|root|globalThis|self|global)\.([A-Z][\w$]*)\s*=/gm)].map((m) => m[1] || m[2])).concat("MythosKit", "MythosMusik", "MythosMusikUI");
for (const [f, names] of Object.entries(files)) {
  const code = fs.readFileSync(path.join(out, f), "utf8");
  // Aus eigenen Skript-Dateien der Seite
  const extra = f === "app/renderer.js" || f === "app/voice.js" ? Object.fromEntries(pageNames.map((n) => [n, "readonly"])) : {};
  const r = linter.verify(code, [{ files: ["**/*"], languageOptions: { ecmaVersion: "latest", sourceType: f.endsWith(".mjs") ? "module" : "script", globals: { ...names, ...extra } }, linterOptions: { reportUnusedDisableDirectives: "off" }, rules: { "no-undef": "error" } }], { filename: "x.js" });
  for (const m of r.filter((m) => m.ruleId === "no-undef" || m.fatal)) { bad++; console.log(f + ":" + m.line + " " + m.message); }
}
if (bad) { console.log(bad + " unbekannte Namen"); process.exit(1); }
