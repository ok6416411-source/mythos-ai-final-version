import { describe, expect, it } from "vitest";
import { accountStep, personOf, readConfig } from "../../supabase/functions/_shared/firebaseToken";
import { appLink, appReturn, loginError } from "./firebaseLogin";

const key = "AIza" + "x".repeat(35);
describe("Firebase-Anmeldung", () => {
  it("nimmt nur brauchbare Einstellungen an", () => {
    expect(readConfig(JSON.stringify({ apiKey: key, projectId: "mythos-ai-123", authDomain: "mythos-ai-123.firebaseapp.com", extra: 1 }))).toEqual({ apiKey: key, projectId: "mythos-ai-123", authDomain: "mythos-ai-123.firebaseapp.com" });
    expect(readConfig({ apiKey: key, projectId: "mythos-ai-123" })?.authDomain).toBe("mythos-ai-123.firebaseapp.com");
    const ios = "830106377798-abcdefghij0123456789abcdefghij01.apps.googleusercontent.com";
    expect(readConfig({ apiKey: key, projectId: "mythos-ai-123", iosClientId: ios })?.iosClientId).toBe(ios);
    expect(readConfig({ apiKey: key, projectId: "mythos-ai-123", googleAgentClientId: ios })?.googleAgentClientId).toBe(ios);
    expect(readConfig({ apiKey: key, projectId: "mythos-ai-123", googleAgentClientId: "https://boese.example" })?.googleAgentClientId).toBeUndefined();
    expect(readConfig({ apiKey: key, projectId: "mythos-ai-123", githubClientId: "Ov23liAbCdEf01234567" })?.githubClientId).toBe("Ov23liAbCdEf01234567");
    expect(readConfig({ apiKey: key, projectId: "mythos-ai-123", githubClientId: "x\"><script>" })?.githubClientId).toBeUndefined();
    expect(readConfig({ apiKey: key, projectId: "mythos-ai-123", iosClientId: "https://boese.example" })?.iosClientId).toBeUndefined();
    for (const bad of [null, "", "kein json", {}, { apiKey: "x", projectId: "mythos-ai-123" }, { apiKey: key, projectId: "../a" }]) expect(readConfig(bad)).toBeNull();
  });
  it("öffnet Konten nur mit bestätigter E-Mail", () => {
    expect(personOf({ sub: "u1", email: "A@B.de", email_verified: true, name: "Ada" })).toEqual({ uid: "u1", email: "a@b.de", name: "Ada" });
    expect(personOf({ sub: "u1", email: "a@b.de", email_verified: false })).toBe("unverified");
    expect(personOf({ sub: "u1", email: "a@b.de", email_verified: "true" })).toBe("unverified");
    expect(personOf({ sub: "u1" })).toBeNull();
  });
  it("übernimmt nie ein unbestätigtes Konto, das jemand Fremdes angelegt haben kann", () => {
    expect([accountStep(null), accountStep({ confirmed: true }), accountStep({ confirmed: false })]).toEqual(["create", "link", "replace"]);
  });
  it("führt nur mit gültigem Zufallswert zurück in die App", () => {
    const state = "abcdefghijklmnop_-12";
    expect(appReturn(new URLSearchParams({ app: "ios", state }))).toEqual({ state });
    expect(appReturn(new URLSearchParams({ app: "ios", state: "kurz" }))).toBeNull();
    expect(appReturn(new URLSearchParams({ state }))).toBeNull();
    expect(appLink("a&b", { state })).toBe(`mythosai://login?token_hash=a%26b&state=${state}`);
  });
  it("erklärt Fehler ohne Fachwörter und schweigt beim Schließen", () => {
    expect(loginError({ code: "auth/popup-closed-by-user" })).toBe("");
    expect(loginError({ code: "auth/invalid-credential" })).toBe("E-Mail oder Passwort stimmt nicht.");
    expect(loginError(new Error("Bitte bestätige"))).toBe("Bitte bestätige");
  });
});
