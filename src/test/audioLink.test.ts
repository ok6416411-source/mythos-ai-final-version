import { describe, expect, it } from "vitest";
import { isAudioUrl } from "@/lib/audioLink";
import { CONNECTOR_CATALOG, catalogIdFor } from "@/lib/connectorCatalog";
import { BRAND_FILES, BRAND_LOGOS } from "@/lib/connectorLogos";

describe("Fish Audio und Audio-Links", () => {
  it("erkennt nur https-Links auf Audiodateien", () => {
    expect(isAudioUrl("https://cdn.example.com/a/b.mp3")).toBe(true);
    expect(isAudioUrl("https://cdn.example.com/b.WAV?sig=1")).toBe(true);
    expect(isAudioUrl("http://cdn.example.com/b.mp3")).toBe(false);
    expect(isAudioUrl("https://example.com/seite?datei=b.mp3")).toBe(false);
    expect(isAudioUrl(undefined)).toBe(false);
  });
  it("steht im Verzeichnis, und jeder Connector hat ein Logo", () => {
    expect(catalogIdFor("https://api.fish.audio/mcp/")).toBe("fishaudio");
    expect(catalogIdFor("https://connect.composio.dev/mcp")).toBe("composio");
    expect(catalogIdFor("https://mcp.higgsfield.ai/mcp")).toBe("higgsfield");
    for (const id of ["lovable", "expo", "runway", "heygen", "replicate", "fal"]) expect(CONNECTOR_CATALOG.some((c) => c.id === id && c.mode === "oauth")).toBe(true);
    expect(new Set(CONNECTOR_CATALOG.map((c) => c.id)).size).toBe(CONNECTOR_CATALOG.length);
    expect(CONNECTOR_CATALOG.filter((c) => !BRAND_LOGOS[c.id] && !BRAND_FILES[c.id]).map((c) => c.id)).toEqual([]);
  });
});
