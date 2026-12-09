import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ShortcutsDialog from "./ShortcutsDialog";

describe("ShortcutsDialog", () => {
  it("listet die Tastenkürzel", () => {
    render(<ShortcutsDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Tastenkürzel" })).toBeTruthy();
    expect(screen.getByText("Neuer Chat")).toBeTruthy();
    expect(screen.getByText("Chats durchsuchen")).toBeTruthy();
  });
});
