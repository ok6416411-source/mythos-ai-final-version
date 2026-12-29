import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";

const mitBild = (text: string) => [{ role: "user", content: [{ type: "text", text }, { type: "image_url", image_url: { url: "https://x/a.jpg" } }] }];

describe("Eigene Bilder und Physik in Spielen", () => {
  it("nummeriert Bilder und setzt die echte Adresse ein", () => {
    const chat = mitBild("Bau ein Spiel mit der Person aus dem Bild");
    expect(kit.gamePics(chat)).toEqual(["https://x/a.jpg"]);
    expect(kit.fillPics('images: { held: "mythos-bild-1" }', kit.gamePics(chat))).toBe('images: { held: "https://x/a.jpg" }');
    expect(kit.fillPics('"mythos-bild-1"', [])).toBe('"mythos-bild-1"');
  });
  it("sagt dem Modell nur bei Spielen, wie das Bild hineinkommt", () => {
    expect(JSON.stringify(kit.lastTurn(mitBild("Bau ein Spiel, wo die Person Münzen sammelt und Gegnern ausweicht")))).toContain("mythos-bild-1");
    expect(JSON.stringify(kit.lastTurn(mitBild("Was ist auf dem Bild?")))).not.toContain("mythos-bild-1");
  });
  it("wählt für Haken und Schleuder die Physik-Vorlage", () => {
    expect(kit.gamePrompt("Bau mir ein Stickman Hook Game")).toContain("g.swing(");
    expect(kit.gamePrompt("Mach ein Angry Birds")).toContain("g.sling(");
  });
});
