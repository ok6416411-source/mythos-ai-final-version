import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PageErrorBoundary from "./PageErrorBoundary";

function Boom(): JSX.Element { throw new Error("kaputt"); }

describe("PageErrorBoundary", () => {
  it("zeigt statt weißer Seite eine Fehlermeldung mit Neu-laden", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<MemoryRouter><PageErrorBoundary><Boom /></PageErrorBoundary></MemoryRouter>);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Hier ist etwas schiefgelaufen")).toBeTruthy();
    expect(screen.getByText("kaputt")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Neu laden/ })).toBeTruthy();
    spy.mockRestore();
  });

  it("zeigt Inhalte normal, wenn nichts abstürzt", () => {
    render(<MemoryRouter><PageErrorBoundary><p>alles gut</p></PageErrorBoundary></MemoryRouter>);
    expect(screen.getByText("alles gut")).toBeTruthy();
  });
});
