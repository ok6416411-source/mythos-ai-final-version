import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import MarkdownMessage from "./MarkdownMessage";

describe("MarkdownMessage", () => {
  it("packt Tabellen in einen scrollbaren Bereich", () => {
    render(<MarkdownMessage content={"| Stadt | Temp |\n|---|---|\n| Hamburg | 4 °C |"} />);
    const region = screen.getByRole("region", { name: "Tabelle" });
    expect(region.className).toMatch(/overflow-x-auto/);
    expect(region.querySelector("table")).not.toBeNull();
    expect(screen.getByText("Hamburg")).toBeTruthy();
  });

  it("öffnet externe Links in neuem Tab, interne nicht", () => {
    render(<MarkdownMessage content={"[Quelle](https://example.com/a) und [Chat](/app)"} />);
    const ext = screen.getByRole("link", { name: "Quelle" });
    expect(ext.getAttribute("target")).toBe("_blank");
    expect(ext.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByRole("link", { name: "Chat" }).getAttribute("target")).toBeNull();
  });
});
