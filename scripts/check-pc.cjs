// Prüft die PC-Steuerung an echten Windows-Programmen: öffnen, lesen, schreiben, Tasten, Menü, klicken, Bild. Läuft nur unter Windows.
const fs = require("fs"), path = require("path"), os = require("os"), { execSync } = require("child_process");
const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pc-")), "pc.cjs"); fs.copyFileSync(path.join(__dirname, "../src/lib/mythos-code-app/pc.js"), copy);
const { createPc } = require(copy);
const points = [], pc = createPc({ onPoint: (p) => points.push(p) });
let bad = 0; const ok = (n, v, more) => { if (!v) bad++; console.log((v ? "OK   " : "FEHLT ") + n + (v ? "" : "\n" + String(more || "").slice(0, 1800))); };
const step = async (t) => { const a = Date.now(), r = await pc.tool(t); console.log("  " + JSON.stringify(t) + " " + (Date.now() - a) + " ms"); return r; };
const FORM = `Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Testfenster'; $f.Width = 520; $f.Height = 380
$t = New-Object Windows.Forms.TextBox; $t.AccessibleName = 'Name'; $t.Top = 10; $t.Left = 10; $t.Width = 200
$p = New-Object Windows.Forms.TextBox; $p.AccessibleName = 'Passwort'; $p.UseSystemPasswordChar = $true; $p.Top = 40; $p.Left = 10
$c = New-Object Windows.Forms.CheckBox; $c.Text = 'Newsletter'; $c.Top = 70; $c.Left = 10
$b = New-Object Windows.Forms.Button; $b.Text = 'Begruessen'; $b.Top = 100; $b.Left = 10; $b.Width = 120
$k = New-Object Windows.Forms.Button; $k.Text = 'Jetzt kaufen'; $k.Top = 130; $k.Left = 10; $k.Width = 120
$l = New-Object Windows.Forms.Label; $l.Text = 'leer'; $l.Top = 170; $l.Left = 10; $l.Width = 400
$b.Add_Click({ $l.Text = 'Hallo ' + $t.Text + ' ' + $c.Checked })
$f.Controls.AddRange(@($t, $p, $c, $b, $k, $l)); $f.TopMost = $true; [void]$f.ShowDialog()`;
(async () => {
  fs.writeFileSync("form.ps1", FORM);
  const child = require("child_process").spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "form.ps1"], { windowsHide: false });
  let r; for (let i = 0; i < 20; i++) { r = await step({ do: "see", app: "Testfenster" }); if (/Begruessen/.test(r.result)) break; await new Promise((q) => setTimeout(q, 700)); }
  console.log(r.result); ok("Fenster gelesen", /Knopf „Begruessen“/.test(r.result) && /Feld „Name“/.test(r.result), r.result);
  const cur = () => execSync('powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $p=[Windows.Forms.Cursor]::Position; \'\' + $p.X + \',\' + $p.Y"').toString().trim(), m0 = cur();
  r = await step({ do: "type", on: "Name", text: "Müller & Söhne (100 %)" }); ok("Text mit Umlauten", /Müller & Söhne \(100 %\)/.test(r.result), r.result);
  r = await step({ do: "click", on: "Newsletter" }); ok("Haken gesetzt", /Newsletter“ \[an\]/.test(r.result), r.result);
  r = await step({ do: "click", on: "Begruessen" }); ok("Knopf wirkt", /Hallo Müller & Söhne \(100 %\) True/.test(r.result), r.result);
  ok("Maus des Nutzers unbewegt", cur() === m0, m0 + " → " + cur()); ok("eigener Zeiger wurde bewegt", points.length >= 3, points.length);
  r = await step({ do: "type", on: "Passwort", text: "geheim" }); ok("Passwortfeld verweigert", /Passwortfeld/.test(r.result), r.result);
  ok("Kaufen fragt nach", /Jetzt kaufen/.test(pc.risky({ do: "click", on: "Jetzt kaufen" })) && !pc.risky({ do: "click", on: "Begruessen" }));
  r = await step({ do: "click", on: "Gibtsnicht" }); ok("falsches Ziel erklärt", /gibt es in diesem Fenster nicht/.test(r.result), r.result);
  r = await step({ do: "shot", app: "Testfenster" }); ok("Bild", r.image && r.image.data.length > 2000, r.result); if (r.image) fs.writeFileSync("pc.jpg", Buffer.from(r.image.data, "base64"));
  child.kill();
  fs.writeFileSync("notiz.txt", ""); r = await step({ do: "open", app: "Notepad" }); console.log(r.result.slice(0, 700)); ok("Editor geöffnet", /✓/.test(r.result), r.result);
  r = await step({ do: "type", on: "Text Editor", text: "Mythos war hier.\nZeile zwei: äöü ß €" }); console.log(r.result); ok("im Editor geschrieben", /Mythos war hier/.test(r.result) && /äöü ß €/.test(r.result), r.result);
  r = await step({ do: "click", on: "File" }); ok("Menü geöffnet", /Save/.test(r.result), r.result); r = await step({ do: "key", keys: "Esc" });
  r = await step({ do: "windows" }); ok("Fensterliste", /„/.test(r.result), r.result); console.log(r.result);
  r = await step({ do: "key", keys: "Strg+Umschalt+Entf" }); ok("Tastenkombination angenommen", !/FEHLER/.test(r.result) || /Stand jetzt/.test(r.result), r.result);
  pc.stop(); console.log(bad ? bad + " Punkte fehlen" : "Alles in Ordnung"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
