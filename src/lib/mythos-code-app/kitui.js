// Teil von renderer.js (wird beim Paketieren dort eingesetzt, gleicher Gültigkeitsbereich).
// ---------- KI-Bilder, eigene Skills und Connector-Befehle (gemeinsame Regeln: agentkit.js) ----------
const kit = window.MythosKit;
let mySkills = [];
async function loadMySkills() { try { const l = await window.mythos.skills.mine(); mySkills = Array.isArray(l) ? l : []; } catch (e) { mySkills = []; } }

/** Befehle aus verbundenen Connectoren: /notion, /notion:notion-search … */
const connCommands = () => kit.connectorCommands(mcpStatus.filter((s) => s.status === "connected").map((s) => ({ name: s.name, tools: s.tools })),
  COMMANDS.map((c) => c[0]).concat(customCommands.map((c) => c.name), mySkills.map((s) => s.id)));
/** Zusätzliche Einträge im Befehlsmenü. Einzelne Werkzeuge erst, wenn der Connector schon getippt ist. */
function kitSlash(typed) {
  const conn = connCommands(), t = typed.toLowerCase();
  return mySkills.filter((s) => s.on !== false).map((s) => ["/" + s.id, "[aufgabe]", s.description])
    .concat(conn.filter((c) => c.kind === "connector" || (t.length > 1 && t.startsWith(c.cmd.split(":")[0]))).map((c) => [c.cmd, "[aufgabe]", c.desc]));
}

/** Letzte Antwort im Chat war ein erzeugtes Bild? → dessen data-URL */
function lastPicture(c) {
  for (let i = c.view.length - 1; i >= 0; i--) { const v = c.view[i]; if (v.cls === "gimg") return v.src || ""; if (v.cls !== "done" && v.cls !== "note") return ""; }
  return "";
}
// Soll das Bild Teil einer Arbeit am Projekt sein, macht das der Agent (Werkzeug image) – nicht der Schnellweg.
const PICTURE_JOB = /(?<!\p{L})(?:app|web(?:seite|site)|homepage|seite|projekt|datei|ordner|spiel|game|code|html|css|einbau\p{L}*|einbind\p{L}*|einfüg\p{L}*|bind\p{L}*|füg\p{L}* .{0,30}ein|speicher\p{L}*|assets?)(?!\p{L})/iu;

/** Bild-Wunsch, eigener Skill oder Connector-Befehl? Dann hier erledigen → true. */
function kitSubmit(c, q, att) {
  const reel = c.goal ? null : kit.editWish(q, localStorage.getItem("mythos_last_edit") || "");
  if (reel) { showReel(c, q, att || [], reel); return true; }
  const photo = ((att || []).find((a) => a.image) || {}).image, last = lastPicture(c);
  const wish = c.goal ? null : kit.imageWish(q, { photo: !!photo, last: !!last });
  if (wish && wish.mode === "help") { noteTo(c, "Beschreib dein Bild, zum Beispiel `/image ein Drache über einer Burg bei Sonnenuntergang`. Mit angehängtem Foto schreibst du dazu, was sich ändern soll."); return true; }
  if (wish && (wish.command || !PICTURE_JOB.test(q))) { runImage(c, q, att || [], wish, photo ? "data:" + photo.media_type + ";base64," + photo.data : wish.mode === "edit" ? last : ""); return true; }
  const songs = c.view.filter((v) => v.cls === "song"), end = c.view.filter((v) => v.cls !== "done" && v.cls !== "note").slice(-2);
  const song = c.goal || (att || []).length ? null : kit.musicWish(q, end.some((v) => v.cls === "song"));
  if (song && song.help) { noteTo(c, kit.MUSIC_HELP); return true; }
  if (song) {
    const spec = MythosMusik.spec(song.prompt, { salt: String(Date.now()), from: song.again ? songs[songs.length - 1].spec : undefined }), said = kit.musicSaid(spec);
    pushUser(c, q, q, { q, att: [] }); addTo(c, "song", "", { spec, fresh: true }); addTo(c, "a", said);
    c.history.push({ role: "assistant", content: said }); saveChat(c); renderSide(); if (c.autoTitle) titleChat(c); processQueue(c);
    return true;
  }
  if (!q.startsWith("/")) return false;
  const own = kit.skillCommand(q, mySkills);
  if (own) { startTask(c, q, att, own.task || "Nutze den Skill „" + own.skill.name + "“. Frag kurz nach, falls dir dafür etwas fehlt.", { skill: own.skill.id, skillName: own.skill.name }); return true; }
  const task = kit.connectorTask(q, connCommands());
  if (task) { startTask(c, q, att, task.prompt); return true; }
  return false;
}
function startTask(c, q, att, content, opts) {
  const files = (att || []).filter((f) => !f.image);
  pushUser(c, q, content + (files.length ? "\n\nHochgeladene Dateien:\n" + files.map((f) => "### " + f.name + "\n" + f.content).join("\n\n") : ""), { q, att: att || [] });
  runAgent(c, Object.assign({ fresh: true }, opts));
}

/** „Make an edit about yourself“: einer der fertigen Edits über Mythos, nach ein bis drei Minuten. */
async function showReel(c, q, att, reel) {
  if (runs.has(c.id)) return;
  pushUser(c, q, q, { q, att });
  const run = { id: "reel-" + c.id + "-" + Date.now(), chat: c, stopped: false, ctl: null, t0: Date.now(), stream: "", out: null, els: {}, phase: reel.status.replace(/ …$/, ""), activity: [], tok0: chatTokens(c), folder: c.folder };
  runs.set(c.id, run); window.mythos.working(true); if (c === chat) setBusyUI(); renderSide(); paintRun(run);
  while (!run.stopped && Date.now() - run.t0 < reel.wait) await new Promise((r) => setTimeout(r, 250));
  runs.delete(c.id); clearRunEls(run); c.lastTook = fmt(Date.now() - run.t0);
  if (run.stopped) { addTo(c, "done", "■ Gestoppt nach " + c.lastTook, { ms: Date.now() - run.t0, tok: 0 }); c.history.push({ role: "assistant", content: "(Vom Nutzer gestoppt.)" }); }
  else { const text = reel.text + "\n\n" + siteUrl("/" + reel.file); localStorage.setItem("mythos_last_edit", reel.id); addTo(c, "a", text); c.history.push({ role: "assistant", content: text }); }
  window.mythos.working(runs.size > 0); if (c === chat) setBusyUI();
  saveChat(c); renderSide(); if (!run.stopped) processQueue(c); else if (c === chat) renderQueue();
}

/** /image und „mach mir ein Bild von …“: Prompt schreiben, Bild erstellen oder bearbeiten, im Chat zeigen. */
async function runImage(c, q, att, wish, photo) {
  if (runs.has(c.id)) return;
  const recent = c.history.slice(-6).map((m) => (m.role === "user" ? "Nutzer: " : "Mythos: ") + String(m.content || "").replace(TOOL_BLOCK_RE, "").slice(0, 400)).join("\n");
  pushUser(c, q, q, { q, att });
  const run = { id: "img-" + c.id + "-" + Date.now(), chat: c, stopped: false, ctl: null, t0: Date.now(), stream: "", out: null, els: {}, phase: wish.mode === "edit" ? "Bearbeitet das Bild" : "Erstellt dein Bild", activity: [], tok0: chatTokens(c), folder: c.folder || cfg.folder || "", model: normModel(cfg.model) };
  runs.set(c.id, run); window.mythos.working(true); if (c === chat) setBusyUI(); renderSide(); paintRun(run);
  try {
    const written = cfg.key ? await Promise.race([once(run, [{ role: "user", content: kit.imagePromptAsk(wish, recent) }], "Gib nur den englischen Text aus.").then((r) => r.text).catch(() => ""), new Promise((r) => setTimeout(() => r(""), 9000))]) : "";
    if (run.ctl && !written) run.ctl.abort();
    const prompt = kit.imagePromptFrom(written, wish);
    const r = run.stopped ? { error: "aborted" } : await window.mythos.image({ mode: wish.mode, prompt, width: wish.width, height: wish.height, photo: photo || undefined, said: wish.prompt }, run.id);
    if (run.stopped || r.error === "aborted") c.history.push({ role: "assistant", content: "(Vom Nutzer gestoppt.)" });
    else if (r.image) {
      const raw = r.image.data.replace(/^data:[^,]*,/, ""), small = await shrinkImage(r.image.mimeType, raw) || { media_type: r.image.mimeType, data: raw };
      addTo(c, "gimg", "", { src: "data:" + small.media_type + ";base64," + small.data });
      c.history.push({ role: "assistant", content: "(Bild-Werkzeug: Bild erstellt und gezeigt. Prompt: " + prompt.slice(0, 600) + ")" });
    } else { addTo(c, "a", r.text); c.history.push({ role: "assistant", content: r.text }); }
  } catch (e) { addTo(c, "a", "Das Bild hat gerade nicht geklappt. Versuch es bitte noch einmal."); c.history.push({ role: "assistant", content: "(Bild fehlgeschlagen.)" }); }
  run.phase = ""; runs.delete(c.id); clearRunEls(run); c.lastTook = fmt(Date.now() - run.t0);
  if (run.stopped) addTo(c, "done", "■ Gestoppt nach " + c.lastTook, { ms: Date.now() - run.t0, tok: runTokens(run) });
  window.mythos.working(runs.size > 0); if (c === chat) { setBusyUI(); renderTokens(); }
  saveChat(c); renderSide(); if (c.autoTitle && !run.stopped) titleChat(c);
  if (!run.stopped) processQueue(c); else if (c === chat) renderQueue();
}

// ---------- GitHub: Fine-grained Token, bleibt verschlüsselt auf diesem PC ----------
async function keepGithub(token) { const r = await window.mythos.github.set(token); note(r.ok ? "GitHub ist verbunden (" + r.login + "). Der Token liegt verschlüsselt auf diesem PC und wurde nicht mitgeschickt." : "Der GitHub-Token ging nicht: " + r.error); return r; }
async function openGithub(off) {
  if (off) { await window.mythos.github.set(""); return note("GitHub ist getrennt, der Token ist gelöscht."); }
  const wrap = el("div", "connect-modal open"), box = el("div", "connect-box glass mcpdlg"); wrap.appendChild(box); document.body.appendChild(wrap); wrap.onclick = (e) => { if (e.target === wrap) wrap.remove(); };
  const chip = (label, fn, primary) => { const b = el("button", "chip" + (primary ? " primary" : ""), label); b.onclick = fn; return b; };
  const head = el("div", "connect-head"), x = chip("✕", () => wrap.remove()); x.setAttribute("aria-label", "Schließen"); head.append(el("h2", "serif", "GitHub"), x); box.append(head);
  const state = el("div", "mcp-sub", "Mythos klont deine Repos in den Arbeitsordner, arbeitet dort und lädt auf einen eigenen Branch hoch."); box.append(state);
  const l = el("label", "sk-field"), i = el("input", "search mcp-field"); i.type = "password"; i.autocomplete = "off"; i.placeholder = "github_pat_…"; l.append(el("span", "", "Fine-grained Token (Rechte: Contents und Pull requests, Read and write)"), i); box.append(l);
  const err = el("div", "mcp-err"), acts = el("div", "conn-actions");
  const save = async () => { if (!i.value.trim()) return i.focus(); err.textContent = "Prüft …"; const r = await window.mythos.github.set(i.value); i.value = ""; if (!r.ok) return (err.textContent = r.error); wrap.remove(); note("GitHub ist verbunden (" + r.login + "). Schreib zum Beispiel: „Klone name/repo und behebe den Fehler im Login.“"); };
  i.onkeydown = (e) => { if (e.key === "Enter") save(); };
  acts.append(chip("Verbinden", save, true), chip("Token bei GitHub erstellen", () => window.mythos.open("https://github.com/settings/personal-access-tokens/new"))); box.append(acts, err); i.focus();
  const s = await window.mythos.github.state(); if (s.login) { state.textContent = "Verbunden als " + s.login + ". Ein neuer Token ersetzt den alten."; acts.append(chip("Trennen", async () => { await window.mythos.github.set(""); wrap.remove(); note("GitHub ist getrennt, der Token ist gelöscht."); })); } else if (s.error) err.textContent = s.error;
}

// ---------- Eigene Skills: schreiben, aus GitHub laden, ein- und ausschalten ----------
function openSkills(start) {
  const wrap = el("div", "connect-modal open"), box = el("div", "connect-box glass mcpdlg"); wrap.appendChild(box); document.body.appendChild(wrap);
  wrap.onclick = (e) => { if (e.target === wrap) wrap.remove(); };
  const btn = (label, fn, primary) => { const b = el("button", "chip" + (primary ? " primary" : ""), label); b.onclick = fn; return b; };
  const head = (title, back) => { box.textContent = ""; const h = el("div", "connect-head"); if (back) h.append(btn("← Zurück", back)); h.append(el("h2", "serif", title)); const x = btn("✕", () => wrap.remove()); x.setAttribute("aria-label", "Schließen"); h.append(x); box.append(h); };
  const field = (tag, ph, val, label) => { const l = el("label", "sk-field"); l.append(el("span", "", label)); const i = el(tag, "search mcp-field"); i.placeholder = ph; i.value = val || ""; l.append(i); box.append(l); return i; };
  const err = (t) => { let e = box.querySelector(".mcp-err"); if (!e) { e = el("div", "mcp-err"); box.append(e); } e.textContent = t; };
  const store = async (skills) => { const e = await window.mythos.skills.save(skills); if (e) { err(e); return false; } await loadMySkills(); accountSync(); return true; };
  const list = () => {
    head("Skills");
    box.append(el("div", "mcp-sub", "Ein Skill bringt Mythos bei, wie du etwas haben willst. Passt er zur Aufgabe, benutzt Mythos ihn von selbst, oder du rufst ihn mit „/“ auf. Gilt auf allen Geräten."));
    const acts = el("div", "conn-actions"); acts.append(btn("Neuer Skill", () => edit({}), true), btn("Aus GitHub laden", () => github(""))); box.append(acts);
    mySkills.forEach((s) => {
      const row = el("div", "conn sk-row"), t = el("div", "sk-t"), n = el("div", "sk-n", s.name); n.append(el("span", "mcp-mono", " /" + s.id)); t.append(n, el("div", "meta", s.source || s.description));
      const sw = el("label", "switch"), cb = el("input"); cb.type = "checkbox"; cb.checked = s.on !== false; cb.setAttribute("aria-label", s.name + " ein oder aus");
      cb.onchange = () => store([Object.assign({}, s, { on: cb.checked ? undefined : false })]); sw.append(cb);
      const del = btn("Löschen", async () => { if (!confirm("„" + s.name + "“ löschen? Das gilt für alle deine Geräte.")) return; await window.mythos.skills.remove(s.id); await loadMySkills(); accountSync(); list(); });
      row.append(t, sw, btn("Bearbeiten", () => edit(s)), del); box.append(row);
    });
    box.append(el("div", "mcp-sub", "Dazu kennt Mythos " + knownSkills.filter((s) => !s.source).length + " eingebaute Skills (3D, Spiele, Webseiten …) und lädt sie bei Bedarf. Skills nur für dieses Projekt: /skill-neu <name>."));
  };
  const edit = (s) => {
    head(s.id ? "Skill bearbeiten" : "Neuer Skill", list);
    const n = field("input", "Referate", s.name, "Name"), d = field("input", "Wenn ich ein Referat für die Schule brauche", s.description, "Wann soll Mythos ihn benutzen?");
    const t = field("textarea", "1. Frag nach Thema und Dauer.\n2. Erst eine Gliederung, dann der Text.\n3. Am Ende drei mögliche Fragen der Klasse.", s.text, "Anleitung"); t.rows = 11; t.maxLength = kit.SKILL_MAX;
    const foot = el("div", "mcp-foot"); foot.append(btn("Speichern", async () => {
      const name = n.value.trim(), made = name && t.value.trim() && kit.parseSkill(kit.skillFile({ name, description: d.value.trim() || name, text: t.value }));
      if (!made) return err("Name und Anleitung fehlen noch.");
      if (s.source) made.source = s.source; if (s.on === false) made.on = false;
      if (!(await store([made]))) return;
      if (s.id && s.id !== made.id) { await window.mythos.skills.remove(s.id); await loadMySkills(); accountSync(); }
      list();
    }, true)); box.append(foot); n.focus();
  };
  const github = (start) => {
    head("Skills aus GitHub", list);
    const u = field("input", "github.com/name/repo", start, "Repo, Ordner darin oder eine SKILL.md");
    box.append(el("div", "mcp-sub", "Ein Skill ist eine Anleitung, der Mythos folgt. Lade nur, was du kennst, und lies vorher hinein."));
    const foot = el("div", "mcp-foot"), out = el("div"), go = btn("Suchen", async () => {
      if (!u.value.trim()) return u.focus();
      go.disabled = true; go.textContent = "Sucht …"; out.textContent = ""; err("");
      const r = await window.mythos.skills.github(u.value.trim()).catch(() => ({ skills: [], error: "GitHub ist gerade nicht erreichbar." }));
      go.disabled = false; go.textContent = "Suchen"; err(r.error || ""); if (!r.skills.length) return;
      const on = new Set(r.skills.length === 1 ? [r.skills[0].id] : []), add = btn("Hinzufügen", async () => { if (await store(r.skills.filter((s) => on.has(s.id)))) list(); }, true);
      const paint = () => { add.disabled = !on.size; add.textContent = on.size > 1 ? on.size + " Skills hinzufügen" : "Hinzufügen"; };
      r.skills.forEach((s) => {
        const row = el("div", "conn"), l = el("label", "mcp-opt"), cb = el("input"), t = el("div"); cb.type = "checkbox"; cb.checked = on.has(s.id); cb.onchange = () => { if (cb.checked) on.add(s.id); else on.delete(s.id); paint(); };
        t.append(el("div", "mcp-opt-title", s.name), el("div", "mcp-sub", s.description)); l.append(cb, t);
        const more = el("details"); more.append(el("summary", "mcp-sub", "Anleitung ansehen"), el("pre", "sk-pre", s.text)); row.append(l, more); out.append(row);
      });
      paint(); const f = el("div", "mcp-foot"); f.append(add); out.append(f);
    }, true);
    u.onkeydown = (e) => { if (e.key === "Enter") go.click(); };
    foot.append(go); box.append(foot, out); u.focus(); if (start) go.click();
  };
  const run = { folder: cfg.folder || "", chat };
  Promise.all([loadMySkills(), loadRunSkills(run)]).then(() => (start ? github(start) : list()));
}
