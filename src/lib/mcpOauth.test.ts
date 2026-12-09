import { describe, expect, it } from "vitest";
import { parseCallbackUrl } from "./mcpOauth";

describe("parseCallbackUrl", () => {
  it("liest den Code aus der kopierten 127.0.0.1-Adresse", () => {
    expect(parseCallbackUrl("http://127.0.0.1:53682/mcp-callback?code=abc&state=s1", "s1")).toEqual({ code: "abc" });
  });
  it("findet die Adresse auch mit Text drumherum", () => {
    expect(parseCallbackUrl("  Adresse: http://127.0.0.1:53682/mcp-callback?state=s1&code=x%2By  ", "s1")).toEqual({ code: "x+y" });
  });
  it("lehnt einen fremden Anmeldeversuch ab", () => {
    expect(parseCallbackUrl("http://127.0.0.1:53682/mcp-callback?code=abc&state=alt", "neu").error).toMatch(/älteren/);
  });
  it("meldet Fehler des Anbieters", () => {
    expect(parseCallbackUrl("http://127.0.0.1:53682/mcp-callback?error=access_denied&state=s1", "s1").error).toBe("access_denied");
  });
  it("erkennt fehlenden Code", () => {
    expect(parseCallbackUrl("hallo", "s1").error).toBeTruthy();
  });
});
