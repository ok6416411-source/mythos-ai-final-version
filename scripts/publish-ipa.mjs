// Neue iPhone-Version auf die Website legen: node scripts/publish-ipa.mjs <MythosAI-x.y.z.ipa> "Was ist neu"
// Schreibt public/ios/MythosAI-<Version>.ipa und public/ios/apps.json (Quelle für AltStore/SideStore und für den Hinweis in der App).
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const [file, notes = "Verbesserungen und Fehlerbehebungen."] = process.argv.slice(2);
const py = "import sys,zipfile,plistlib,re,json\nz=zipfile.ZipFile(sys.argv[1])\nn=[x for x in z.namelist() if re.fullmatch(r'Payload/[^/]+\\.app/Info\\.plist',x)][0]\np=plistlib.loads(z.read(n))\nprint(json.dumps({'version':p['CFBundleShortVersionString'],'id':p['CFBundleIdentifier'],'min':p.get('MinimumOSVersion','17.0'),'privacy':{k:v for k,v in p.items() if k.endswith('UsageDescription')}}))";
const info = JSON.parse(execFileSync("python3", ["-I", "-c", py, file], { encoding: "utf8" }));
const site = "https://ai.mythoscraft.net", dir = "public/ios", name = `MythosAI-${info.version}.ipa`;
mkdirSync(dir, { recursive: true });
for (const old of readdirSync(dir)) if (/^MythosAI-[\d.]+\.ipa$/.test(old) && old !== name) rmSync(`${dir}/${old}`);
copyFileSync(file, `${dir}/${name}`);
const release = { version: info.version, date: new Date().toISOString(), localizedDescription: notes, downloadURL: `${site}/ios/${name}`, size: statSync(file).size, minOSVersion: info.min };
writeFileSync(`${dir}/apps.json`, JSON.stringify({
  name: "Mythos AI", identifier: "net.mythoscraft.ai", sourceURL: `${site}/ios/apps.json`, website: site, iconURL: `${site}/icon.png`,
  apps: [{
    name: "Mythos AI", bundleIdentifier: info.id, developerName: "MythosCraft", subtitle: "Chat, Code und Projekte",
    localizedDescription: "Mythos AI auf dem iPhone: Chat, Code und Projekte.", iconURL: `${site}/icon.png`, tintColor: "#4F4B45",
    versions: [release], version: release.version, versionDate: release.date, versionDescription: notes, downloadURL: release.downloadURL, size: release.size,
    appPermissions: { entitlements: ["com.apple.security.application-groups"], privacy: info.privacy },
  }], news: [],
}, null, 2) + "\n");
console.log(name, release.size, readFileSync(`${dir}/apps.json`, "utf8").length);
