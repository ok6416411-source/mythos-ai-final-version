import { describe, expect, it } from "vitest";
import "@/lib/mythos-code-shared/agentkit.js";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const K = (globalThis as any).MythosKit;

describe("Werkzeug-Aufrufe retten", () => {
  it("erkennt nacktes JSON mit überzähliger Klammer", () => {
    const t = 'Klar!\n{"name": "aicreate__generate_image", "arguments": {"prompt": "a {red} fox"}}}';
    expect(K.findCall(t, ["aicreate__generate_image"])).toMatchObject({ name: "aicreate__generate_image", arguments: { prompt: "a {red} fox" } });
    expect(K.cleanReply(t)).toBe("Klar!");
  });
  it("erkennt Codeblock und markierte Aufrufe", () => {
    expect(K.findCall('```json\n{"name":"bild_erstellen","arguments":{"prompt":"x"}}\n```', ["bild_erstellen"]).name).toBe("bild_erstellen");
    expect(K.findCall('<tool_call>{"name":"a","arguments":{}}</tool_call>', ["b"]).name).toBe("a");
    expect(K.findCall("<tool_call>kaputt</tool_call>", ["b"]).name).toBe("");
  });
  it("lässt Beispiel-JSON und Code in Ruhe", () => {
    const t = 'So sieht package.json aus:\n```json\n{"name": "mein-projekt", "version": "1.0.0"}\n```';
    expect(K.findCall(t, ["bild_erstellen"])).toBeNull();
    expect(K.cleanReply(t)).toBe(t);
  });
  it("entfernt Selbstgespräche, aber keinen Code", () => {
    expect(K.cleanReply("Hallo\n```\nAber in meiner letzten Antwort habe ich das gesagt. Der Nutzer sagt jetzt etwas anderes.\n```")).toBe("Hallo");
    const code = "```\nconst x = 1; // der nutzer will das\n```";
    expect(K.cleanReply(code)).toBe(code);
  });
});

describe("Bilder", () => {
  it.each(["/image ein Drache", "Mach mir ein Bild von einem Fuchs im Schnee", "zeichne mir einen Drachen", "Kannst du mir ein Logo für meine Bäckerei erstellen?", "Generiere ein Hintergrundbild im Querformat"])("Wunsch: %s", (t) => expect(K.imageWish(t)?.mode).toBe("create"));
  it.each(["Wie macht man ein gutes Bild?", "Was ist auf dem Bild?", "Bau mir eine Website mit einem Bild", "Mach mir einen Plan", "Hallo", "/imagex a"])("kein Wunsch: %s", (t) => expect(K.imageWish(t)).toBeNull());
  it("bearbeitet angehängte Fotos und das letzte Bild", () => {
    expect(K.imageWish("Mach den Himmel dramatischer", { photo: true })?.mode).toBe("edit");
    expect(K.imageWish("Was steht da?", { photo: true })).toBeNull();
    expect(K.imageWish("Mach es bunter", { last: true })?.mode).toBe("edit");
    expect(K.imageWish("Mach es bunter")).toBeNull();
    expect(K.imageWish("/image als Aquarell", { photo: true })?.mode).toBe("edit");
  });
  it("wählt Format und baut die Anfrage", () => {
    expect(K.imageWish("Mach mir ein Bild in 16:9 vom Meer")).toMatchObject({ width: 1344, height: 768 });
    expect(K.imageRequest({ mode: "create", prompt: "x", width: 9999, height: 10 }).params.arguments).toEqual({ prompt: "x", width: 1536, height: 256 });
    expect(K.imageRequest({ mode: "edit", prompt: "sky", photo: { data: "data:image/jpeg;base64,AA", width: 10, height: 20 } }).params.name).toBe("edit_photo_run");
  });
  it("liest Bild, Auftrag, Kennung und Fehler", () => {
    const wrap = (r: unknown) => "event: message\ndata: " + JSON.stringify({ jsonrpc: "2.0", id: 1, result: r }) + "\n\n";
    expect(K.imageResult(wrap({ content: [{ type: "image", data: "AA", mimeType: "image/webp" }] })).image.mimeType).toBe("image/webp");
    expect(K.imageResult(wrap({ content: [], structuredContent: { pending: true, jobId: "j" } }))).toEqual({ job: "j" });
    expect(K.imageResult(wrap({ content: [], structuredContent: { imageId: "i" } }))).toEqual({ id: "i" });
    expect(K.imageResult(wrap({ isError: true, content: [{ type: "text", text: "Today's free AI image budget is used up. It resets at 00:00 UTC" }] })).error).toBe("budget");
  });
  it("wartet auf längere Aufträge", async () => {
    const answers = [{ content: [], structuredContent: { pending: true, jobId: "j" } }, { content: [], structuredContent: { imageId: "i" } }, { content: [{ type: "image", data: "AA" }] }];
    const seen: string[] = [];
    const fetch = async (_u: string, o: { body: string }) => { seen.push(JSON.parse(o.body).params.name); return new Response("data: " + JSON.stringify({ result: answers.shift() })); };
    expect((await K.createImage({ mode: "create", prompt: "x" }, { fetch })).image.data).toBe("AA");
    expect(seen).toEqual(["generate_image", "gpu_job_result", "get_generated_image"]);
  });
  it("nimmt bei unbrauchbarer Nebenantwort den Wunsch", () => {
    expect(K.imagePromptFrom("❌ Fehler beim Modell, bitte später", { prompt: "Fuchs" })).toBe("Fuchs");
    expect(K.imagePromptFrom("Gliederung: 1. Was ist das?", { prompt: "Drache" })).toBe("Drache");
    expect(K.imagePromptFrom('Birthday cake on a table with the text "Alles Gute für die Oma"', { prompt: "Torte" })).toContain("Birthday cake");
    expect(K.goalNext("Fertig.\nNächster Schritt: Level 2 bauen")).toBe("Level 2 bauen");
    expect(K.goalNext("Fertig.\nAls Nächstes werde ich den Hauptteil schreiben.")).toBe("den Hauptteil schreiben");
    expect(K.goalNext("**Als Nächstes:** Töne einbauen")).toBe("Töne einbauen");
    expect(K.imagePromptFrom('"A red fox in fresh snow, morning light"', { prompt: "Fuchs" })).toBe("A red fox in fresh snow, morning light");
  });
});

describe("Ziel-Modus", () => {
  const long = "Ein ausgearbeiteter Absatz über Baumaterial, Werkzeug, Farben, Holzarten, Schrauben, Leisten, Kosten, Termine und Lieferung. ".repeat(5);
  it("nimmt den nächsten Punkt als Aufgabe", () => {
    const c = K.goalCheck(long + "\n- [x] Plan\n- [ ] Startseite bauen\nAls Nächstes: Startseite bauen", { step: 1 });
    expect(c).toMatchObject({ done: false, weak: false, next: "Startseite bauen" });
    expect(K.goalStep("Website", 2, c)).toMatch(/^Weiter mit Schritt 2\.\nZiel: Website\nJetzt dran: Startseite bauen/);
  });
  it("lässt Ankündigungen, Wiederholungen und erfundene Bilder nicht durchgehen", () => {
    expect(K.goalCheck("Ich werde jetzt die Startseite bauen.", { step: 2 }).weak).toBe(true);
    expect(K.goalCheck(long, { step: 2, before: [long] }).nudge).toMatch(/dasselbe/);
    expect(K.goalCheck("Hier ist das Bild: ein Drache! " + long, { step: 2 }).nudge).toMatch(/Bild/);
  });
  it("meldet fertig nur ohne offene Punkte", () => {
    expect(K.goalCheck(long + "\n- [x] a\n[ZIEL ERREICHT]", { step: 3 }).done).toBe(true);
    expect(K.goalCheck(long + "\n- [ ] a\n[ZIEL ERREICHT]", { step: 3 })).toMatchObject({ done: false, weak: true });
  });
});

describe("Connector-Befehle", () => {
  const cmds = K.connectorCommands([{ name: "Canva", tools: [{ name: "search-designs", description: "Sucht" }] }, { name: "Image" }], ["/image"]);
  it("baut Befehle ohne Kollision", () => expect(cmds.map((c: { cmd: string }) => c.cmd)).toEqual(["/canva", "/canva:search-designs", "/image-app"]));
  it("macht daraus einen Auftrag", () => {
    expect(K.connectorTask("/canva Poster", cmds)).toMatchObject({ server: "Canva", task: "Poster" });
    expect(K.connectorTask("/canva:search-designs x", cmds).tool).toBe("search-designs");
    expect(K.connectorTask("/wetter Berlin", cmds)).toBeNull();
  });
});

describe("Eigene Skills", () => {
  const md = "---\nname: Referate\ndescription: >\n  Schreibt Referate für\n  die Schule\n---\n# Ziel\nGliederung zuerst.";
  it("liest SKILL.md, auch mehrzeilig", () => {
    const s = K.parseSkill(md);
    expect(s).toMatchObject({ id: "referate", name: "Referate", description: "Schreibt Referate für die Schule" });
    expect(K.parseSkill(K.skillFile(s))).toEqual(s);
  });
  it("versteht GitHub-Adressen", () => {
    expect(K.githubRef("anna/skills")).toMatchObject({ owner: "anna", repo: "skills", path: "" });
    expect(K.githubRef("https://github.com/a/b/tree/main/skills/pdf")).toEqual({ owner: "a", repo: "b", ref: "main", path: "skills/pdf" });
    expect(K.githubRef("https://example.com/a/b")).toBeNull();
  });
  it("lädt alle Skills eines Repos", async () => {
    const fetch = async (u: string) => u.includes("api.github.com") ? new Response(JSON.stringify({ tree: [{ path: "x/SKILL.md" }, { path: "README.md" }] })) : new Response(md);
    const r = await K.githubSkills("a/b", { fetch });
    expect(r.skills[0]).toMatchObject({ name: "Referate", source: "github.com/a/b/x" });
  });
  it("wählt passende aus und nennt den Rest nur", () => {
    const list = [K.parseSkill(md), { id: "kochen", name: "Kochen", description: "Rezepte mit Zutaten planen", text: "…" }];
    const h = K.skillHints("Schreib mir ein Referat für die Schule über Rom", list);
    expect(h.used).toEqual(["Referate"]);
    expect(h.rest.map((x: { name: string }) => x.name)).toEqual(["Kochen"]);
    expect(K.skillCommand("/referate Rom", list).task).toBe("Rom");
  });
});

it("jedes Modell hat ein eigenes Logo", () => {
  const all = ["pebble", "v1", "code11", "v2", "code15"].map((id) => K.modelLogo(id));
  expect(new Set(all).size).toBe(5);
});
