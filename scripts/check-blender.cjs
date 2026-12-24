// Richtet den Blender-Connector auf diesem Rechner wirklich ein (GitHub Actions, Windows) und spricht mit dem Server.
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mythos blender ")); // Leerzeichen im Pfad mit Absicht
for (const f of ["blender", "mcp"]) fs.copyFileSync(path.join(__dirname, "../src/lib/mythos-code-app", f + ".js"), path.join(tmp, f + ".cjs"));
const blender = require(path.join(tmp, "blender.cjs")), { McpManager } = require(path.join(tmp, "mcp.cjs"));
const fail = (m) => { console.error("✗ " + m); process.exit(1); };
(async () => {
  const r = await blender.setup((m) => console.log("· " + m)); console.log(JSON.stringify(r, null, 1));
  if (!r.ok) {
    // Warum lädt Blender das Add-on nicht? Den echten Python-Fehler zeigen.
    const exe = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".mythos", "blender", "state.json"), "utf8")).exe;
    if (exe) for (const factory of [false, true]) {
      const x = spawnSync(exe, [...(factory ? ["--factory-startup"] : []), "--background", "--python-expr", "import addon_utils, traceback, sys\nimport bpy; print('Ordner:', bpy.utils.user_resource('SCRIPTS'))\ntry:\n    import blender_mcp; print('import ok')\nexcept BaseException: traceback.print_exc()\nprint('enable', addon_utils.enable('blender_mcp'))"], { encoding: "utf8", timeout: 90000 });
      console.log("--- Diagnose", factory ? "ohne Einstellungen" : "", x.status, "\n" + (x.stdout + x.stderr).slice(-5000));
    }
    fail("Einrichtung");
  }
  const m = new McpManager({ onChange() {}, store: { get: () => null } }); m.configure({ Blender: r.entry }, null);
  for (let i = 0; i < 300 && m.status()[0].status === "connecting"; i++) await new Promise((x) => setTimeout(x, 200));
  const s = m.status()[0]; console.log(s.status, s.error || "", s.tools.map((t) => t.name).join(", "));
  if (s.status !== "connected" || !s.tools.some((t) => t.name === "execute_blender_code")) fail("Server antwortet nicht");
  // Fenster braucht eine Grafikkarte; auf Rechnern ohne bleibt es bei der Meldung.
  const e = await blender.ensureRunning(45000); console.log(e ? "ℹ Blender-Fenster: " + e : "✓ Blender läuft und antwortet");
  if (!e) { const x = await m.call("Blender", "get_scene_info", {}); console.log(x.output.slice(0, 300)); if (x.error) fail("Werkzeug"); }
  m.stopAll(); console.log("✓ Blender-Connector in Ordnung"); process.exit(0);
})().catch((e) => fail(e.stack));
