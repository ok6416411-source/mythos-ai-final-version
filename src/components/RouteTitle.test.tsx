import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RouteTitle from "./RouteTitle";

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><RouteTitle /></MemoryRouter>);
const meta = (sel: string) => document.head.querySelector<HTMLMetaElement>(sel)?.content;

describe("RouteTitle", () => {
  it("setzt Titel und Beschreibung je Seite", () => {
    at("/downloads");
    expect(document.title).toBe("Downloads · Mythos AI");
    expect(meta('meta[name="description"]')).toMatch(/herunterladen/);
    expect(meta('meta[property="og:description"]')).toBe(meta('meta[name="description"]'));
    expect(meta('meta[property="og:url"]')).toMatch(/\/downloads$/);
  });

  it("nutzt Unterseiten und Standardtext", () => {
    at("/s/abc123");
    expect(document.title).toBe("Geteilt · Mythos AI");
    at("/");
    expect(document.title).toMatch(/^Mythos AI – /);
    expect(meta('meta[name="description"]')).toMatch(/KI-Assistent/);
  });
});
