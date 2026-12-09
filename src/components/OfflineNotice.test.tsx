import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const { warning, success, dismiss } = vi.hoisted(() => ({ warning: vi.fn(), success: vi.fn(), dismiss: vi.fn() }));
vi.mock("sonner", () => ({ toast: { warning, success, dismiss } }));
import OfflineNotice from "./OfflineNotice";

describe("OfflineNotice", () => {
  afterEach(() => vi.clearAllMocks());

  it("meldet Verbindungsabbruch und Rückkehr", () => {
    render(<OfflineNotice />);
    window.dispatchEvent(new Event("online"));
    expect(success).not.toHaveBeenCalled(); // ohne vorherigen Abbruch kein „Wieder online“
    window.dispatchEvent(new Event("offline"));
    expect(warning).toHaveBeenCalledWith("Keine Internetverbindung", expect.objectContaining({ id: "mythos-offline" }));
    window.dispatchEvent(new Event("online"));
    expect(dismiss).toHaveBeenCalledWith("mythos-offline");
    expect(success).toHaveBeenCalledWith("Wieder online", expect.anything());
  });
});
