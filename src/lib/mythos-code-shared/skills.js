// ---------- Skills: Fachanleitungen nur bei Bedarf laden (CLI, Desktop-App: Haupt- und Fensterprozess) ----------
// Wird beim Paketieren hinter toolparse.js eingefügt. Keine Abhängigkeiten. Die Texte stehen in supabase/functions/_shared/skills.ts.
// Ein geladener Skill ist { id, full }: full = das Modell hat ihn selbst angefordert, dann immer der ganze Text.

// Nur wenn etwas getan werden soll – „Was ist 3D?“ braucht keine Bauanleitung.
const SKILL_ACT_RE = /(?<!\p{L})(?:bau|trainier|erstell|programmier|entwickl|entwirf|implementier|generier|schreib|mach|zeichne|animier|design|gestalt|erweiter|ergänz|füg|änder|ersetz|verbesser|optimier|fix|beheb|reparier|debug|korrigier|öffne|start|such|find|installier|richte|veröffentlich|publish|deploy|stell|render|lösch|räum|verschieb|konvertier|wandel|exportier|commit|push|merg|test|prüf|zeig|spiel|plan|vergleich|leg|brauche|möchte|hätte|will|geht nicht|klappt nicht|funktioniert nicht|build|make|create|write|open|install|convert)|(?:fehler|error|exception|traceback|wo (?:ist|liegt|sind|finde))/iu;

/** Passende Skills zu einer Nachricht, die wichtigsten zuerst. */
function matchSkills(all, text, max) {
  const t = String(text || "").slice(0, 6000), act = t.length > 160 || SKILL_ACT_RE.test(t);
  const scored = [];
  for (const s of all || []) {
    if (!s.re || (!act && !s.always)) continue;
    let hits; try { hits = new Set([...t.matchAll(new RegExp(s.re, s.flags.replace("g", "") + "g"))].map((m) => m[0].toLowerCase())); } catch { continue; }
    if (hits.size) scored.push({ s, n: Math.min(3, hits.size) * (s.weight || 1) });
  }
  scored.sort((a, b) => b.n - a.n);
  // Eine Werbe-Animation ist kein Minecraft-Skin, auch wenn „Animation“ im Text steht.
  // Film und neue Website: die Engine-Anleitung zuerst, allgemeine Web- und Design-Regeln widersprechen ihr.
  const kit = gameKitOf(), eng = kit.filmWish && kit.filmWish(t) ? "film" : kit.siteWish && kit.siteWish(t) ? "site" : "", es = eng && (all || []).find((s) => s.id === eng);
  if (es) {
    const drop = eng === "film" ? ["saas", "skin", "graphics", "design", "web", "app", "3d"] : ["web", "design", "app", "saas", "fullstack", "pydata", "webstart"];
    for (let i = scored.length - 1; i >= 0; i--) if (scored[i].s.id === eng || drop.includes(scored[i].s.id)) scored.splice(i, 1);
    scored.unshift({ s: es, n: 99 });
  }
  // Eigene KI: „Modell“ meint hier kein 3D-Modell und keine App-Vorlage.
  if (scored.some((x) => x.s.id === "ki")) for (let i = scored.length - 1; i >= 0; i--) if (["3d", "bbmodel", "skin", "graphics", "app", "pydata", "web", "design"].includes(scored[i].s.id)) scored.splice(i, 1);
  // Turnier, Liga, Verein: „Spiele“ sind hier Begegnungen.
  if (kit.sportPlan && kit.sportPlan(t)) for (let i = scored.length - 1; i >= 0; i--) if (GAME_SKILLS.includes(scored[i].s.id)) scored.splice(i, 1);
  const ids = new Set(scored.map((x) => x.s.id));
  // Browserspiele: nur EINE Spiele-Anleitung (Engine); 3D-/Web-Regeln von Hand widersprechen ihr.
  const game = ids.has("plugin") || ids.has("packs") ? "" : ids.has("game2d") ? "game2d" : ids.has("game") ? "game" : "";
  const list = scored.filter((x) => !(game && x.s.id !== game && ["game", "game2d", "3d", "web", "design", "app"].includes(x.s.id)) && !(x.s.id === "skin" && ids.has("saas")) && !(x.s.id === "web" && ids.has("design")));
  const out = []; let size = 0;
  for (const { s } of list) {
    if (out.length >= (max || 3)) break;
    const n = (s.text || "").length + (s.pc || "").length;
    if (out.length && size + n > 26000) continue; // höchstens etwa 6.500 Tokens auf einmal
    out.push(s); size += n;
  }
  return out;
}

const findSkill = (all, id) => { const k = String(id || "").trim().toLowerCase(); return (all || []).find((s) => s.id === k) || (all || []).find((s) => s.name.toLowerCase() === k) || null; };

const GAME_SKILLS = ["game", "game2d"], ENGINE_SKILLS = GAME_SKILLS.concat("film", "site"), gameKitOf = () => globalThis.MythosKit || {};
/** Neue Auswahl zu den schon geladenen: neue zuerst, höchstens fünf. → { list, added } */
function addSkills(loaded, skills, full, ask) {
  const old = Array.isArray(loaded) ? loaded : [], added = [];
  const list = skills.map((s) => { const o = old.find((x) => x.id === s.id); if (!o || (full && !o.full)) added.push(s); const q = ENGINE_SKILLS.includes(s.id) ? ((s.id === "film" ? gameKitOf().filmWish : s.id === "site" ? gameKitOf().siteWish : gameKitOf().gameWish)(ask || "") || !(o && o.q) ? String(ask || (o && o.q) || "").slice(0, 600) : o.q) : ""; return Object.assign({ id: s.id, full: !!(full || (o && o.full)) }, q ? { q } : {}); });
  return { list: list.concat(old.filter((o) => !list.some((x) => x.id === o.id))).slice(0, 5), added };
}

/** Text eines Skills. craft = false: der Server schickt das Fachwissen noch selbst mit, dann nur der PC-Teil. */
function skillText(s, full, craft, ask) {
  // Spiele: die Anleitung zur Engine geht immer mit, passend zum Genre – auch wenn der Server sein eigenes Fachwissen schickt.
  const k = gameKitOf();
  if (s.id === "film" && k.filmPrompt) return k.filmPrompt(false, ask) + "\n\n" + s.pc;
  // Backend: Ob ein Connector verbunden ist, steht in der Connector-Liste der Anleitung.
  if (s.id === "site" && k.sitePrompt) return k.sitePrompt(ask || "", false, "", [{ name: "supabase" }, { name: "stripe" }]) + "\n\n" + s.pc;
  if (GAME_SKILLS.includes(s.id) && gameKitOf().gamePrompt) return gameKitOf().gamePrompt(ask || "") + (s.pc ? "\n\n" + s.pc : "");
  const body = [s.pc, full || craft ? s.text : ""].filter(Boolean).join("\n\n");
  return body + (body && s.dir ? "\n(Ordner dieses Skills: " + s.dir + ")" : "");
}

/** Liste + geladene Skills für die Anleitung. late = schon weit in der Arbeit: Code-Vorlagen weglassen (spart Tokens). */
function skillsPrompt(all, loaded, opts) {
  if (!all || !all.length) return "";
  const o = opts || {}, have = (loaded || []).map((l) => ({ l, s: findSkill(all, l.id) })).filter((x) => x.s);
  const texts = have.map(({ l, s }) => skillText(s, l.full, o.craft, l.q)).filter(Boolean)
    .map((t) => (o.late ? t.replace(/```[a-z]*\n[\s\S]*?```/g, "(Vorlage gekürzt – bau auf dem bisherigen Code im Projekt auf.)") : t));
  return "\n\nSKILLS (Fachanleitungen, werden nur bei Bedarf geladen): Passt einer zur Aufgabe und steht noch nicht unter GELADEN, lade ihn VOR der Arbeit mit " +
    '<tool>{"name":"skill","id":"<id>"}</tool>. Einfache Fragen brauchen keinen.\n' +
    all.map((s) => "- " + s.id + ": " + s.when).join("\n") +
    (texts.length ? "\n\nGELADENE SKILLS (verbindlich für diese Aufgabe):\n\n" + texts.join("\n\n") : "");
}

const skillMissing = (all, id) => "FEHLER: Skill „" + String(id || "") + "“ gibt es nicht. Vorhanden: " + (all || []).map((s) => s.id).join(", ") + ". Mach sonst ohne Skill weiter.";
