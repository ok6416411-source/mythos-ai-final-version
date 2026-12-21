// Schreibt den Stand der Server-Funktionen (Prüfsumme über supabase/functions) in _shared/version.ts.
// Aufruf: node scripts/stamp-functions.mjs         → Datei aktualisieren
//         node scripts/stamp-functions.mjs --check → nur prüfen (Tests/CI)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "supabase/functions"), file = path.join(dir, "_shared/version.ts"), list = path.join(dir, "_shared/functionList.ts");
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(ts|js|json)$/.test(e.name) && p !== file && p !== list) files.push(p);
  }
})(dir);
const h = crypto.createHash("sha256");
for (const f of files.map((p) => path.relative(dir, p).split(path.sep).join("/")).sort()) h.update(f + "\0" + fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n") + "\0");
const names = fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, "index.ts"))).sort();
const want = `// Automatisch erzeugt: node scripts/stamp-functions.mjs\nexport const BACKEND_VERSION = "${h.digest("hex").slice(0, 12)}";\n`;
const wantList = `// Automatisch erzeugt: node scripts/stamp-functions.mjs\nexport const FUNCTION_NAMES = ${JSON.stringify(names)};\n`;
const cur = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n") : "");
if (process.argv.includes("--check")) {
  if (cur(file) !== want || cur(list) !== wantList) { console.error("Stand der Server-Funktionen ist veraltet – bitte „node scripts/stamp-functions.mjs“ ausführen."); process.exit(1); }
  console.log("Stand stimmt.");
} else { fs.writeFileSync(file, want); fs.writeFileSync(list, wantList); console.log(want.split("\n")[1]); }
