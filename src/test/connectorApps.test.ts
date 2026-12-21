import { describe, expect, it } from "vitest";
import { CONNECTOR_APPS, CONNECTOR_TARGETS, normalizeToken, pkce, readState, signState, targetFor } from "../../supabase/functions/_shared/connectorApps";

describe("Mythos-Apps für Connectoren", () => {
  it("signiert den Zustand und erkennt Änderungen", async () => {
    const s = { u: "user-1", t: "https://mcp.slack.com/mcp", c: "web" as const, n: "abc", e: Date.now() + 60_000, cs: "xyz" };
    const raw = await signState("geheim", s);
    expect(await readState("geheim", raw)).toEqual(s);
    expect(await readState("anders", raw)).toBeNull();
    const [body, sig] = raw.split(".");
    expect(await readState("geheim", body.slice(0, -2) + "AA." + sig)).toBeNull();
    expect(await readState("geheim", await signState("geheim", { ...s, e: Date.now() - 1 }))).toBeNull();
  });

  it("leitet PKCE fest aus dem Zustand ab", async () => {
    const a = await pkce("geheim", "n1"), b = await pkce("geheim", "n1"), c = await pkce("geheim", "n2");
    expect(a).toEqual(b);
    expect(a.verifier).not.toBe(c.verifier);
    expect(a.verifier.length).toBeGreaterThanOrEqual(43);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(a.verifier)));
    expect(btoa(String.fromCharCode(...digest)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")).toBe(a.challenge);
  });

  it("liest Token-Antworten aller Anbieter", () => {
    expect(normalizeToken({ access_token: "a", refresh_token: "r", expires_in: 3600 })?.refreshToken).toBe("r");
    expect(normalizeToken({ ok: true, authed_user: { access_token: "xoxp", refresh_token: "xoxe" } })?.accessToken).toBe("xoxp");
    expect(normalizeToken({ error: "bad" })).toBeNull();
    expect(normalizeToken({ access_token: "gh" })?.expiresAt).toBeUndefined();
  });

  it("ordnet jede Connector-Adresse einer App zu", () => {
    expect(targetFor("https://mcp.hubspot.com")?.app).toBe("hubspot");
    expect(targetFor("https://api.githubcopilot.com/mcp")?.app).toBe("github");
    expect(targetFor("https://mcp.notion.com/mcp")).toBeNull();
    for (const t of Object.values(CONNECTOR_TARGETS)) expect(CONNECTOR_APPS[t.app]).toBeTruthy();
  });
});

import { looksCut } from "../../supabase/functions/_shared/continueStream";
describe("abgebrochene Antworten erkennen", () => {
  it("erkennt halbe Sätze und Listen", () => {
    expect(looksCut("Damit es startet, müssen zwei Dinge erfüllt sein:\n\n1. **tkinter", "stop")).toBe(true);
    expect(looksCut("Bitte prüfe Folgendes:", "stop")).toBe(true);
    expect(looksCut("Fertig.\n\n1. Python\n2.", "stop")).toBe(true);
    expect(looksCut("Alles klar, das **Skript** läuft jetzt.", "stop")).toBe(false);
    expect(looksCut("```py\nprint('a:')\n```\nFertig.", "stop")).toBe(false);
  });
});
