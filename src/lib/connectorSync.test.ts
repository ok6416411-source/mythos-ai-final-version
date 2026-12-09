import { describe, expect, it } from "vitest";
import { canonLocal, canonRow, connectorKey, mergeConnectors, type ConnectorRow } from "./connectorSync";
import type { McpServer } from "./chatPrefs";

const tok = (a: string) => ({ accessToken: a, tokenEndpoint: "https://x/token", clientId: "c", resource: "https://x/mcp" });
const srv = (url: string, extra: Partial<McpServer> = {}): McpServer => ({ id: url, name: "S", url, enabled: true, ...extra });
const row = (url: string, extra: Partial<ConnectorRow> = {}): ConnectorRow => ({ url, name: "S", enabled: true, config: {}, oauth: null, ...extra });
const snapOf = (...rs: ConnectorRow[]) => Object.fromEntries(rs.map(r => [connectorKey(r.url), { c: canonRow(r), url: r.url }]));

describe("connectorKey", () => {
  it("ignoriert Groß/Klein im Host und Schrägstrich am Ende", () => {
    expect(connectorKey("https://MCP.Notion.com/mcp/")).toBe(connectorKey("https://mcp.notion.com/mcp"));
  });
});

describe("mergeConnectors", () => {
  it("übernimmt Connectoren vom Konto (z. B. in Mythos Code verbunden)", () => {
    const { list, map } = mergeConnectors([], [row("https://mcp.canva.com/mcp", { name: "Canva", oauth: tok("A") })], {});
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe("Canva");
    expect(list[0].oauth?.accessToken).toBe("A");
    expect(Object.keys(map)).toHaveLength(1);
  });

  it("lässt neue lokale Connectoren zum Hochladen stehen", () => {
    const { list, map } = mergeConnectors([srv("https://a/mcp")], [], {});
    expect(list).toHaveLength(1);
    expect(map).toEqual({}); // nicht im Schnappschuss -> push lädt hoch
  });

  it("entfernt lokal, was auf einem anderen Gerät gelöscht wurde", () => {
    const r = row("https://a/mcp");
    const { list } = mergeConnectors([srv("https://a/mcp")], [], snapOf(r));
    expect(list).toHaveLength(0);
  });

  it("Server gewinnt, wenn sich dort etwas geändert hat (neues Token)", () => {
    const old = row("https://a/mcp", { oauth: tok("A") });
    const { list } = mergeConnectors([srv("https://a/mcp", { oauth: tok("A") })], [row("https://a/mcp", { oauth: tok("B") })], snapOf(old));
    expect(list[0].oauth?.accessToken).toBe("B");
  });

  it("behält eine nur lokale Änderung zum Hochladen", () => {
    const old = row("https://a/mcp");
    const local = srv("https://a/mcp", { oauth: tok("L") });
    const { list, map } = mergeConnectors([local], [old], snapOf(old));
    expect(list[0].oauth?.accessToken).toBe("L");
    expect(map[connectorKey(old.url)].c).not.toBe(canonLocal(local)); // Unterschied -> push
  });

  it("merkt lokal gelöschte Connectoren zum Löschen auf dem Server vor", () => {
    const r = row("https://a/mcp");
    const { list, map } = mergeConnectors([], [r], snapOf(r));
    expect(list).toHaveLength(0);
    expect(map[connectorKey(r.url)]).toBeDefined();
  });

  it("gleicher Stand: nichts zu tun", () => {
    const r = row("https://a/mcp", { config: { headers: { X: "1" } } });
    const l = srv("https://a/mcp", { headers: { X: "1" } });
    expect(canonLocal(l)).toBe(canonRow(r));
  });
});
