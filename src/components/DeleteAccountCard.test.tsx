import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { invoke, signOut } = vi.hoisted(() => ({ invoke: vi.fn(), signOut: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke }, auth: { signOut } } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import DeleteAccountCard from "./DeleteAccountCard";

describe("DeleteAccountCard", () => {
  it("löscht erst nach getippter Bestätigung", async () => {
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
    signOut.mockResolvedValue({});
    render(<MemoryRouter><DeleteAccountCard /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /Konto löschen/ }));
    const go = await screen.findByRole("button", { name: "Endgültig löschen" });
    expect((go as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Bestätigung"), { target: { value: "konto löschen" } });
    expect((go as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(go);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("delete-account", { body: { confirm: "KONTO LÖSCHEN" } }));
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "local" }));
  });
});
