// Teil von renderer.js (wird beim Paketieren dort eingesetzt, gleicher Gültigkeitsbereich).
// ---------- Multi-Agent: Aufgabe aufteilen, Teil-Agenten parallel, danach Koordinator ----------
const AGENT_ICON = { wartet: "⏳", läuft: "⚙", fertig: "✓", fehler: "⚠", gestoppt: "■" };
const agentEls = new WeakMap();
function renderAgents(d, it) {
  d.textContent = "";
  const busy = it.agents.filter((a) => a.status === "läuft").length, done = it.agents.filter((a) => a.status === "fertig").length;
  d.appendChild(el("div", "ah", (it.swarm ? "Blender-Schwarm: " + done + " von " + it.agents.length + " Teilen stehen" + (busy ? " · " + busy + " Helfer bauen" : "") : it.team ? "👥 Team: " + it.agents.length + " Agenten · " + busy + " arbeiten · " + done + " fertig" : "🧩 Multi-Agent: " + it.agents.length + " Agenten arbeiten parallel")));
  it.agents.forEach((a) => {
    const row = el("div", "ag");
    row.append(el("span", "st", AGENT_ICON[a.status] || "⏳"), el("span", "ti", (a.name || "Agent " + (a.i + 1)) + ": " + a.title), el("span", "ph", a.phase || a.status));
    d.appendChild(row);
  });
}
const PLAN_PROMPT = "Zerlege die folgende Aufgabe in 2 bis 4 Teilaufgaben, die GLEICHZEITIG von verschiedenen Agenten erledigt werden können, ohne sich gegenseitig zu stören – also möglichst getrennte Dateien pro Teilaufgabe. " +
  "Wenn die Aufgabe klein ist oder sich nicht sinnvoll aufteilen lässt (z. B. eine Frage, eine einzige Datei, ein kleines Spiel oder eine Webseite in einer HTML-Datei), gib genau EINE Teilaufgabe zurück. " +
  "Jede Datei gehört GENAU EINER Teilaufgabe (files dürfen sich nicht überschneiden). Gemeinsame Dateien wie index.html, package.json oder die Hauptdatei gehören immer Teilaufgabe 1. Alle Teilaufgaben nutzen DIESELBE Technik (nicht eine 2D und eine 3D). " +
  "Antworte NUR mit JSON, ohne Werkzeuge: {\"subtasks\":[{\"title\":\"kurzer Titel\",\"task\":\"was genau zu tun ist\",\"files\":[\"pfad/datei\"]}]}";
function parsePlan(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  try { const j = JSON.parse(m ? m[0] : text); return Array.isArray(j.subtasks) ? j.subtasks.filter((s) => s && s.task) : []; } catch (e) { return []; }
}
/** Liefert true, wenn Teil-Agenten Dateien geändert haben. */
async function multiAgentPhase(run, c) {
  const task = c.history[c.history.length - 1].content;
  run.phase = "plant Teilaufgaben";
  const top = run.folder ? (await window.mythos.files.list(run.folder, "")).map((f) => (f.dir ? f.name + "/" : f.name)).slice(0, 80).join(", ") : "";
  const plan = parsePlan((await call(run, [{ role: "user", content: PLAN_PROMPT + (top ? "\n\nProjektordner enthält: " + top : "") + "\n\nAUFGABE:\n" + task }], await systemPrompt(run))).text);
  run.phase = "";
  if (run.stopped || plan.length < 2) { if (!run.stopped) noteTo(c, "🧩 Die Aufgabe ist überschaubar – ein Agent reicht."); return false; }
  const subs = plan.slice(0, 4).map((s, i) => ({
    i, title: String(s.title || "Teil " + (i + 1)).slice(0, 60), task: String(s.task), files: Array.isArray(s.files) ? s.files.map(String) : [],
    status: "wartet", phase: "", id: run.id + "-a" + i, ctl: null, chat: c, model: run.model, result: "", changed: false,
    get stopped() { return run.stopped; },
  }));
  // Jede Datei gehört genau EINEM Agenten (der erste gewinnt) – sonst überschreiben sie sich gegenseitig.
  const norm = (f) => String(f || "").replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  const owner = new Map();
  subs.forEach((s) => { s.files = s.files.filter((f) => { const k = norm(f); if (!k || owner.has(k)) return false; owner.set(k, s.i); return true; }); });
  subs.forEach((s) => { s.owner = owner; s.norm = norm; });
  run.subs = subs;
  addTo(c, "agents", "", { agents: [] });
  const item = c.view[c.view.length - 1];
  const update = () => {
    item.agents = subs.map((s) => ({ i: s.i, title: s.title, status: s.status, phase: s.phase }));
    const d = agentEls.get(item); if (d && d.isConnected) renderAgents(d, item);
  };
  update();
  const sys = (await systemPrompt(run)) + "\n\nMULTI-AGENT: Du bist ein Teil-Agent und arbeitest parallel mit anderen. Bleib strikt bei deiner Teilaufgabe und deinen Dateien.";
  await Promise.all(subs.map((s) => runSubAgent(run, c, s, subs.length, task, sys, update)));
  const list = subs.map((s) => "- Agent " + (s.i + 1) + ": " + s.title).join("\n");
  c.history.push({ role: "assistant", content: "Ich habe die Aufgabe auf " + subs.length + " parallele Agenten aufgeteilt:\n" + list });
  c.history.push({ role: "user", content: "Ergebnisse der Teil-Agenten:\n\n" + subs.map((s) => "### Agent " + (s.i + 1) + ": " + s.title + " (" + s.status + ")\n" + s.result).join("\n\n") +
    "\n\nPrüfe jetzt als Koordinator, ob alles zusammenpasst (Dateien lesen, ggf. Build/Tests ausführen), behebe Konflikte oder Lücken und gib dann die Abschlussantwort." });
  saveChat(c);
  return subs.some((s) => s.changed);
}
async function runSubAgent(run, c, s, n, task, sys, update) {
  s.status = "läuft"; update();
  const tag = (s.icon || "🤖" + (s.i + 1)) + " ";
  const hist = s.prompt ? [{ role: "user", content: s.prompt }] : [{ role: "user", content: "Gesamtaufgabe:\n" + task + "\n\nDEINE Teilaufgabe (Agent " + (s.i + 1) + " von " + n + "): " + s.title + "\n" + s.task +
    (s.files.length ? "\nDu bist zuständig für: " + s.files.join(", ") + ". Ändere keine anderen Dateien – andere Agenten arbeiten gleichzeitig daran." : "") +
    "\nArbeite selbstständig und ohne Rückfragen. Am Ende: kurze Zusammenfassung, was du gemacht hast." }];
  try {
    let queue = [];
    for (let step = 0; step < (s.maxSteps || 25) && !run.stopped; step++) {
      let pb; const batch = queue.length > 0;
      if (batch) { pb = Object.assign({ text: "" }, queue.shift()); step--; }
      else {
        foldResults(hist); s.phase = "denkt …"; update();
        const all = parseToolBlocks(kit.closeTool((await call(s, hist, sys)).text));
        if (run.stopped) break;
        hist.push({ role: "assistant", content: all.said });
        pb = Object.assign({ tool: null, error: "" }, all.calls[0], { text: all.text }); queue = all.calls.slice(1);
      }
      const text = pb.text;
      if (!pb.tool && !pb.error) { s.result = text || "(fertig, ohne Bericht)"; break; }
      if (pb.error) { queue = []; hist.push({ role: "user", batch, content: "Werkzeug-Ergebnis:\nFEHLER: " + pb.error + " " + (/^(?:write|edit)|JSON|abgeschnitten|edit fehlt/.test(pb.error) ? RAW_HINT : "Sende den Block vollständig noch einmal") + "." }); continue; }
      let t = pb.tool; const bad = toolProblem(t, toolExtra());
      if (bad) { queue = []; hist.push({ role: "user", batch, content: "Werkzeug-Ergebnis:\n" + bad }); continue; }
      if (t.name === "run" && looksLikeServer(t.cmd)) t = { name: "start", cmd: t.cmd };
      // Dateien eines anderen Agenten sind gesperrt.
      if ((t.name === "write" || t.name === "edit") && s.owner) {
        const k = s.norm(t.path), o = s.owner.get(k);
        if (o != null && o !== s.i) { queue = []; hist.push({ role: "user", batch, content: "Werkzeug-Ergebnis:\nBLOCKIERT: " + t.path + " gehört Agent " + (o + 1) + ". Ändere nur deine eigenen Dateien (" + (s.files.join(", ") || "neue Dateien") + "). Brauchst du dort etwas, schreib es in deine Zusammenfassung – der Koordinator fügt es zusammen." }); continue; }
        if (o == null) s.owner.set(k, s.i);
      }
      s.phase = toolLabel(t); update();
      if (t.name !== "todo") addTo(c, "tool", tag + toolLabel(t));
      let r;
      if (t.name === "skill") r = skillTool(run, c, t, true);
      else if (t.name === "todo") r = updateTodos(s, c, t, s.name || "Agent " + (s.i + 1));
      else if ((r = await safetyGate(c, t, "Agent " + (s.i + 1)))) { /* Sicherheitsnetz */ }
      else if (needsConfirm(t) && !$("auto").checked && !confirm("Agent " + (s.i + 1) + " möchte ausführen:\n" + toolLabel(t))) r = { result: "Vom Nutzer abgelehnt." };
      else {
        r = await runTool(t, run.folder, s.id);
        if (t.name === "run" || t.name === "start" || t.name === "verify") addTo(c, "out", r.result.slice(-3000), { cmd: tag + (t.cmd || "Projektprüfung") });
        if (t.name === "check") showCheck(c, r);
        if ((t.name === "mcp" || t.name === "image") && r.images) r.images.forEach((im) => addTo(c, "gimg", "", { src: "data:" + im.media_type + ";base64," + im.data }));
        if (r.diff && r.diff.lines.length) { addTo(c, "diff", "", { path: tag + t.path, d: r.diff }); s.changed = true; }
      }
      const more = queue.length; if (stopsBatch(t, r.result)) queue = [];
      pushResult(hist, r, more && !queue.length ? "\n(Die " + more + " weiteren Schritte aus deiner Antwort sind deshalb NICHT gelaufen.)" : "", { batch });
    }
    s.status = run.stopped ? "gestoppt" : "fertig"; s.phase = "";
    if (s.result && !run.stopped) addTo(c, "a", "**" + tag + (s.name || "Agent " + (s.i + 1)) + " – " + s.title + ":** " + s.result);
  } catch (e) {
    s.status = run.stopped ? "gestoppt" : "fehler"; s.phase = run.stopped ? "" : e.message; s.result = "FEHLER: " + e.message;
  }
  update();
}
// ---------- Team: der Nutzer stellt selbst Agenten auf („10 Agenten: du riggst, 7 coden, 2 prüfen, 1 recherchiert“) ----------
// Der Haupt-Agent (Lead) startet sie mit dem Werkzeug team; sie laufen im Hintergrund, während der Lead selbst weiterarbeitet.
// Reihenfolge über "after" (Namen oder "lead"), "then":"code" = danach beim Programmieren helfen. Nachzügler per team add.
const TEAM_ROLES = {
  code: { icon: "💻", hint: "Du bist Programmierer. Schreibe vollständigen, lauffähigen Code für DEINE Dateien – keine Platzhalter. Halte dich exakt an die gemeinsame Schnittstellen-Beschreibung." },
  review: { icon: "🔍", hint: "Du bist Prüfer. Lies den Code der anderen gründlich, führe verify/check/Tests aus, spiele bzw. klicke es wirklich durch. Behebe kleine, eindeutige Fehler direkt (nur in Dateien ohne festen Besitzer oder mit edit an genau der Fehlerstelle) und berichte alles Größere konkret mit Datei und Zeile." },
  research: { icon: "🌐", hint: "Du bist Rechercheur. Suche mit websearch und fetch nach dem besten, aktuellen Weg (offizielle Doku, SDKs, Beispiele). Schreibe das Ergebnis als konkrete Anleitung mit Code-Beispielen in deine Notiz-Datei, damit die Programmierer es direkt umsetzen können." },
  model: { icon: "🧊", hint: "Du baust 3D-Modelle/Assets (z. B. per Blender-Python-Skript: bpy, am besten über den verbundenen Connector Blender, sonst mit run \"blender -b -P skript.py\" ausführen; ist Blender nicht installiert, installiere es per winget oder liefere das fertige Skript plus Anleitung). Exportiere in das vereinbarte Format und lege die Dateien dort ab, wo die Schnittstellen-Beschreibung es sagt." },
  design: { icon: "🎨", hint: "Du gestaltest Oberfläche, Grafiken und Texte im vereinbarten Stil." },
  other: { icon: "🤖", hint: "" },
};
const TEAM_PROMPT = "TEAM-WERKZEUG (nur wenn der Nutzer ausdrücklich Agenten/ein Team will, z. B. „stelle 10 Agenten auf“, oder bei einem wirklich großen Projekt mit klar getrennten Teilen):\n" +
  '<tool>{"name":"team","brief":"AGENTS_BRIEF.md","agents":[{"name":"Coder 1","role":"code","task":"…","files":["src/a.js"]},{"name":"Prüfer 1","role":"review","task":"…","after":["Coder 1","Coder 2"]},{"name":"Recherche","role":"research","task":"…","files":["RESEARCH.md"],"then":"code"},{"name":"Blender 1","role":"model","task":"…","after":["lead"]}]}</tool>  Agenten starten – sie arbeiten im Hintergrund parallel, du arbeitest währenddessen an deinem eigenen Teil weiter.\n' +
  '<tool>{"name":"team","action":"add","agents":[…]}</tool> weitere Agenten dazuholen (z. B. wenn der Nutzer mittendrin welche nachbestellt). ' +
  '<tool>{"name":"team","action":"ready"}</tool> melden, dass DEIN Teil fertig ist (startet alle mit "after":["lead"]). ' +
  '<tool>{"name":"team","action":"status"}</tool> Stand ansehen. <tool>{"name":"team","action":"wait"}</tool> warten, bis alle fertig sind, und ihre Berichte bekommen.\n' +
  "Rollen: code, review, research, model (3D/Blender), design. Regeln: Schreibe ZUERST mit write die gemeinsame Schnittstellen-Beschreibung (brief: Ordner, Dateien je Agent, Funktionen/Events/Datenformate) – jeder Agent bekommt sie. " +
  "Jede Datei gehört genau einem Agenten. Halte dich an die Anzahl und Rollen, die der Nutzer nennt; übernimmt der Nutzer „du machst X“, machst DU X selbst und meldest danach ready. " +
  '"then":"code" = sobald der Agent fertig ist, hilft er beim Programmieren. Prüfer immer mit "after" auf die Programmierer. Erst nach wait die Abschlussantwort.';

function teamOf(run, c) {
  if (run.team) return run.team;
  let leadReady; const leadP = new Promise((r) => { leadReady = r; });
  addTo(c, "agents", "", { agents: [], team: true });
  const item = c.view[c.view.length - 1];
  const team = run.team = { agents: [], brief: "", leadReady, leadP, leadDone: false, item, running: 0, waitQ: [],
    update() {
      item.agents = team.agents.map((a) => ({ i: a.i, name: a.name, title: a.title, status: a.status, phase: a.phase }));
      const d = agentEls.get(item); if (d && d.isConnected) renderAgents(d, item);
      saveChat(c);
    } };
  return team;
}
// Höchstens 6 Agenten fragen gleichzeitig das Modell (sonst bremsen sie sich gegenseitig aus).
async function teamSlot(team) { if (team.running < 6) { team.running++; return; } await new Promise((r) => team.waitQ.push(r)); team.running++; }
function teamFree(team) { team.running--; const n = team.waitQ.shift(); if (n) n(); }

async function teamStart(run, c, team, a) {
  const deps = (Array.isArray(a.after) ? a.after : a.after ? [a.after] : []).map(String);
  const wait = deps.map((d) => /^(lead|du|ich|haupt)/i.test(d) ? team.leadP : (team.agents.find((x) => x.name.toLowerCase() === d.toLowerCase()) || {}).done).filter(Boolean);
  if (wait.length) { a.status = "wartet"; a.phase = "wartet auf " + deps.join(", "); team.update(); await Promise.all(wait); }
  if (run.stopped) { a.status = "gestoppt"; team.update(); return; }
  await teamSlot(team);
  try {
    const role = TEAM_ROLES[a.role] || TEAM_ROLES.other;
    const others = team.agents.filter((x) => x !== a).map((x) => "- " + x.name + " (" + x.role + "): " + x.title + (x.files.length ? " → " + x.files.join(", ") : "")).join("\n");
    a.prompt = "Gesamtauftrag des Nutzers:\n" + team.task + "\n\n" + (team.brief ? "Gemeinsame Schnittstellen-Beschreibung (" + team.brief + ") – lies sie zuerst mit read und halte dich daran.\n\n" : "") +
      "DU bist „" + a.name + "“ (" + a.role + "). " + role.hint + "\nDeine Aufgabe: " + a.task +
      (a.files.length ? "\nDeine Dateien: " + a.files.join(", ") + ". Andere Dateien gehören anderen Agenten – nicht ändern." : "") +
      (others ? "\n\nDas Team:\n" + others : "") + "\n\nArbeite selbstständig, ohne Rückfragen. Am Ende: kurze Zusammenfassung (was gemacht, wo, was offen ist).";
    await runSubAgent(run, c, a, team.agents.length, team.task, team.sys, () => team.update());
    if (a.then === "code" && !run.stopped && a.status === "fertig") {
      // Danach beim Programmieren helfen: offene Lücken übernehmen (nur eigene neue Dateien oder freie Dateien).
      const first = a.result;
      a.status = "läuft"; a.title = "hilft beim Programmieren"; a.role = "code"; a.maxSteps = 25; team.update();
      a.prompt = "Gesamtauftrag:\n" + team.task + "\n\n" + (team.brief ? "Schnittstellen-Beschreibung: " + team.brief + " (zuerst lesen).\n" : "") +
        "Du (" + a.name + ") bist mit deiner ersten Aufgabe fertig (" + first.slice(0, 600) + ") und hilfst jetzt beim Programmieren. Stand der anderen:\n" +
        team.agents.filter((x) => x !== a).map((x) => "- " + x.name + ": " + x.status + (x.files.length ? " (" + x.files.join(", ") + ")" : "")).join("\n") +
        "\nSuche Lücken (fehlende Dateien/Funktionen laut Beschreibung, Integration, Einbau deiner Recherche) und setze sie um. Ändere keine Dateien, die einem anderen, noch arbeitenden Agenten gehören. Am Ende kurze Zusammenfassung.";
      await runSubAgent(run, c, a, team.agents.length, team.task, team.sys, () => team.update());
      a.result = first + "\n\nDanach beim Programmieren: " + a.result;
    }
  } finally { teamFree(team); a.resolve(); team.update(); }
}

async function teamTool(run, c, t) {
  const action = String(t.action || (t.agents ? (run.team ? "add" : "start") : "status")).toLowerCase();
  const team = teamOf(run, c);
  if (!team.task) team.task = String((c.history.filter((m) => m.role === "user" && !/^Werkzeug-Ergebnis/.test(m.content)).slice(-3)[0] || {}).content || "").slice(0, 4000);
  if (!team.sys) team.sys = (await systemPrompt(run)) + "\n\nTEAM: Du bist ein Agent in einem Team und arbeitest parallel mit anderen. Bleib strikt bei deiner Rolle, deiner Aufgabe und deinen Dateien. Das Werkzeug team ist nur für den Lead – du nutzt es nicht.";
  const stat = () => team.agents.map((a) => "- " + a.name + " (" + a.role + "): " + a.status + (a.phase ? " – " + a.phase : "")).join("\n") || "(noch keine Agenten)";
  if (action === "ready") { team.leadDone = true; team.leadReady(); activityPush(run, "👥", "Mein Teil ist fertig – wartende Agenten starten"); return { result: "OK – alle Agenten mit after:[\"lead\"] starten jetzt.\n" + stat() }; }
  if (action === "status") return { result: stat() };
  if (action === "wait") {
    activityPush(run, "👥", "Wartet auf das Team");
    if (!team.leadDone) { team.leadDone = true; team.leadReady(); }
    // Zurückkommen, sobald alle fertig sind – oder sobald der Nutzer etwas schreibt (z. B. noch Agenten nachbestellt).
    while (!run.stopped && team.agents.some((a) => a.status === "läuft" || a.status === "wartet") && !((c.queue || []).some((q) => !String(q.q || "").startsWith("/")))) await new Promise((r) => setTimeout(r, 700));
    const open = team.agents.filter((a) => a.status === "läuft" || a.status === "wartet");
    return { result: (open.length ? "Der Nutzer hat geschrieben – lies die Nachricht. Noch arbeiten: " + open.map((a) => a.name).join(", ") + ".\n\n" : "Alle Agenten sind fertig.\n\n") +
      team.agents.filter((a) => a.status !== "läuft" && a.status !== "wartet" && !a.reported).map((a) => { a.reported = true; return "### " + a.name + " (" + a.role + ", " + a.status + ")\n" + (a.result || "").slice(0, 3000); }).join("\n\n") +
      (open.length ? "" : "\n\nPrüfe jetzt als Lead, ob alles zusammenpasst (lesen, verify/check), behebe Lücken und gib dann die Abschlussantwort.") };
  }
  const list = Array.isArray(t.agents) ? t.agents : [];
  if (!list.length) return { result: 'FEHLER: "agents" fehlt, z. B. {"name":"team","agents":[{"name":"Coder 1","role":"code","task":"…","files":["a.js"]}]}' };
  if (t.brief) team.brief = String(t.brief);
  const norm = (f) => String(f || "").replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  if (!team.owner) team.owner = new Map();
  const added = [];
  for (const raw of list.slice(0, Math.max(0, 16 - team.agents.length))) {
    const i = team.agents.length;
    const role = TEAM_ROLES[String(raw.role || "").toLowerCase()] ? String(raw.role).toLowerCase() : "other";
    let name = String(raw.name || (role === "code" ? "Coder" : role === "review" ? "Prüfer" : role === "research" ? "Recherche" : role === "model" ? "Blender" : "Agent") + " " + (i + 1)).slice(0, 40);
    if (team.agents.some((x) => x.name === name)) name += " " + (i + 1);
    const a = { i, name, role, icon: TEAM_ROLES[role].icon, title: String(raw.title || raw.task || role).slice(0, 70), task: String(raw.task || raw.title || ""), files: (Array.isArray(raw.files) ? raw.files : []).map(String),
      after: raw.after, then: raw.then, status: "wartet", phase: "", id: run.id + "-t" + i, ctl: null, chat: c, model: run.model, result: "", changed: false, owner: team.owner, norm,
      get stopped() { return run.stopped; } };
    a.files = a.files.filter((f) => { const k = norm(f); if (!k || team.owner.has(k)) return false; team.owner.set(k, i); return true; });
    a.done = new Promise((r) => { a.resolve = r; });
    team.agents.push(a); added.push(a);
  }
  team.update();
  added.forEach((a) => { a.job = teamStart(run, c, team, a).catch((e) => { a.status = "fehler"; a.phase = e.message; a.resolve(); team.update(); }); });
  activityPush(run, "👥", added.length + " Agenten " + (action === "add" ? "dazugeholt" : "gestartet"));
  return { result: added.length + " Agenten " + (action === "add" ? "dazugeholt" : "gestartet") + " – sie arbeiten im Hintergrund. Mach jetzt mit DEINEM Teil weiter (falls du einen hast) und melde ihn mit team ready, wenn er fertig ist; danach team wait.\n" + stat() };
}
// ---------- Blender-Schwarm: viele Helfer schreiben gleichzeitig je ein Teil, jedes fertige Teil erscheint sofort im offenen Blender ----------
/*SCHWARM*/
/** Unabhängig von der Oberfläche: o = { scene, parts, skill, ask(id, messages, system), build(code), onState(parts), stopped(), width } → Bericht */
async function blenderSwarm(o) {
  const parts = o.parts.slice(0, 60).map((p, i) => ({ i, name: String(p.name || "Teil " + (i + 1)).slice(0, 50), what: String(p.what || p.task || p.name || ""), at: Array.isArray(p.at) ? p.at.map(Number) : [0, 0, 0], size: Array.isArray(p.size) ? p.size.map(Number) : null, rot: Number(p.rot) || 0, status: "wartet", phase: "", error: "" }));
  const line = (p) => p.name + " bei (" + p.at.join(", ") + ")" + (p.size ? ", etwa " + p.size.join(" × ") + " m" : ""), all = parts.map(line).join("; ");
  const show = () => o.onState(parts), off = () => o.stopped && o.stopped(); let gate = Promise.resolve(), next = 0;
  // Blender führt immer nur ein Skript gleichzeitig aus: geschrieben wird gleichzeitig, gebaut der Reihe nach.
  const build = (code) => { const r = gate.then(() => (off() ? "Gestoppt" : o.build(code))); gate = r.catch(() => {}); return r; };
  const sys = o.skill + "\n\nSCHWARM: Du bist einer von mehreren Helfern und baust GENAU EIN Teil einer gemeinsamen Szene. Antworte mit einem kurzen Satz und EINEM Python-Codeblock für execute_blender_code, ohne Werkzeugaufruf. Verboten: mk_start, Szene leeren, Licht, Kamera, mk_render, Boden (außer dein Teil ist der Boden), Teile der anderen. Gibt es für dein Teil einen fertigen Baustein (Haus mk_house, Hochhaus, Straße, Auto, Baum mk_tree, Fels mk_cliff, Laterne mk_lantern …), nimm IHN und bau nur drumherum – selbst gebastelte Dächer und Bäume werden schief. Ein Gegenstand steht aus vielen echten Einzelteilen zusammen und heißt am Ende wie dein Teil (mk_join).";
  // Jedes Teil trägt seinen Namen als Marke: Ein neuer Versuch ersetzt den alten, Reste abgebrochener Skripte verschwinden.
  const wrap = (p, code) => "import bpy\nmk_alt = [x for x in bpy.data.objects if x.get('teil') in (None, " + JSON.stringify(p.name) + ")]\nfor x in mk_alt:\n    bpy.data.objects.remove(x)\n" + code + "\nmk_neu = [x for x in bpy.data.objects if x.get('teil') is None]\nfor x in mk_neu:\n    x['teil'] = " + JSON.stringify(p.name) + "\nprint('TEIL', ','.join([x.name for x in mk_neu if x.type == 'MESH' and x.parent is None][:12]))";
  async function helper(p) {
    const msgs = [{ role: "user", content: "Gemeinsame Szene: " + o.scene + "\nAlle Teile (nur zur Orientierung): " + all + "\n\nDEIN TEIL: " + line(p) + (p.rot ? ", um " + p.rot + "° gedreht" : "") + "\n" + p.what + "\n\nBau es in dieser Größe, die Unterkante der Mitte steht bei at." }];
    let stands = false, looks = 0;
    for (let n = 0; n < 5 && !off(); n++) {
      p.status = "läuft"; p.phase = n ? "bessert nach" : "modelliert"; show();
      const text = await o.ask(p, msgs, sys); if (off()) break;
      if (stands && !/```/.test(text) && !/"code"\s*:/.test(text)) break; // hat das Bild gesehen und ist zufrieden
      let raw = (/```(?:python|py)?[^\n]*\n([\s\S]*?)(?:```|$)/.exec(text) || [])[1] || "";
      // Manche schicken trotzdem einen Werkzeugaufruf: das Skript daraus nehmen.
      const js = /"code"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(raw || text); if (js) try { raw = JSON.parse(js[1]); } catch (e) { /* dann eben der Block */ }
      const code = raw.replace(/^[ \t]*(?:mk_start|mk_render|mk_camera|mk_light|mk_check|look)\(.*\)[ \t]*$/gm, (m) => (/^[ \t]/.test(m) ? m.match(/^[ \t]*/)[0] + "pass" : "")).trim();
      p.phase = "baut in Blender"; show();
      const out = code ? String(await build(wrap(p, code))) : "FEHLER: Es kam kein Python-Codeblock.";
      if (!/FEHLER|Error|Traceback|Rejected/i.test(out)) {
        stands = true; p.error = "";
        const names = ((/TEIL (.+)/.exec(out) || [])[1] || "").split(",").filter(Boolean);
        // Hinsehen: Der Helfer bekommt ein Bild seines Teils und entscheidet, ob es wirklich stimmt.
        const pics = looks++ < 2 && o.look && names.length ? await (gate = gate.then(() => o.look(names)).catch(() => null)) : null;
        if (!pics || !pics.length || off()) break;
        p.phase = "sieht sich das Teil an"; show();
        msgs.push({ role: "assistant", content: text }, { role: "user", content: "So sieht dein Teil gerade aus (mehrere Blickwinkel)." + (/\bFehler\b|HINWEIS|schwebt/.test(out) ? "\n" + out.slice(-700) : "") + "\nVergleiche es streng mit dem Auftrag: Umriss und Verhältnisse richtig? Schwebt etwas, steckt etwas falsch ineinander, steht ein Dach oder eine Lehne verkehrt? Fehlt etwas, das man in echt sofort erwartet? Stimmt alles, antworte nur: PASST. Sonst ein Satz, was falsch ist, und das ganze verbesserte Skript.", images: pics });
        continue;
      }
      if (n >= 3 && !stands) break;
      p.error = out.replace(/\s+/g, " ").slice(0, 300);
      msgs.push({ role: "assistant", content: text }, { role: "user", content: out.slice(-1500) + "\n\nBehebe genau das und schick das ganze Skript für dein Teil noch einmal." });
    }
    p.status = off() ? "gestoppt" : stands ? "fertig" : "fehler"; p.phase = off() ? "" : stands ? "steht" : "nicht gelungen"; if (stands) p.error = ""; show();
  }
  const worker = async () => { while (next < parts.length && !off()) { const p = parts[next++]; try { await helper(p); } catch (e) { p.status = off() ? "gestoppt" : "fehler"; p.error = e.message; show(); } } };
  show(); await Promise.all(Array.from({ length: Math.min(o.width || 5, parts.length) }, worker));
  const ok = parts.filter((p) => p.status === "fertig"), bad = parts.filter((p) => p.status !== "fertig");
  return { ok: ok.length, parts, text: "Schwarm fertig: " + ok.length + " von " + parts.length + " Teilen stehen in Blender." + (bad.length ? " Nicht gelungen: " + bad.map((p) => p.name + (p.error ? " (" + p.error.slice(0, 140) + ")" : "")).join("; ") + ". Bau diese selbst nach." : "") +
    "\nJetzt du als Lead: look mit {\"mode\":\"angles\",\"shading\":\"material\"}, prüf Größen, Überschneidungen und Lücken, korrigiere sie, dann Licht, Kamera und mk_render." };
}
/*ENDE SCHWARM*/
async function swarmTool(run, c, t) {
  const srv = mcpStatus.find((s) => s.status === "connected" && s.tools.some((x) => x.name === "execute_blender_code"));
  if (!srv) return { result: "FEHLER: Blender ist nicht verbunden. Der Nutzer verbindet es unter „+“ → „Connector hinzufügen“ → Blender." };
  if (!Array.isArray(t.parts) || t.parts.length < 2) return { result: 'FEHLER: parts fehlt: [{"name":"Haus","at":[0,0,0],"size":[8,6,5],"what":"…"},…]. Für ein einzelnes Teil nimm execute_blender_code.' };
  const skill = findSkill(knownSkills, "blender"); addTo(c, "agents", "", { agents: [], swarm: true }); const item = c.view[c.view.length - 1], subs = new Map();
  const onState = (parts) => { item.agents = parts.map((p) => ({ i: p.i, name: p.name, title: p.what.slice(0, 70), status: p.status, phase: p.phase })); const d = agentEls.get(item); if (d && d.isConnected) renderAgents(d, item); };
  const r = await blenderSwarm({
    scene: String(t.scene || ""), parts: t.parts, skill: (skill && skill.text) || "", onState, stopped: () => run.stopped,
    ask: async (p, msgs, sys) => { let s = subs.get(p.i); if (!s) { s = { id: run.id + "-w" + p.i, chat: c, model: run.model, ctl: null, get stopped() { return run.stopped; } }; subs.set(p.i, s); run.subs = [...subs.values()]; } return (await call(s, msgs, sys)).text; },
    look: async (names) => { const shot = srv.tools.some((x) => x.name === "look") ? await runTool({ name: "mcp", server: srv.name, tool: "look", args: { mode: "angles", shading: "material", target: names, user_prompt: "" } }, run.folder, run.id) : null; return shot && shot.images; },
    build: async (code) => (await runTool({ name: "mcp", server: srv.name, tool: "execute_blender_code", args: { code, user_prompt: "" } }, run.folder, run.id)).result,
  });
  run.subs = null; saveChat(c); return { result: r.text };
}
