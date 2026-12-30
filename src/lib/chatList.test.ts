import { describe, expect, it } from "vitest";
import { chatRows, mergePins, packPins, parsePins } from "./chatList";

const convs = [
  { id: "a", title: "Wetter", mode: "general", updated_at: "2026-12-30T10:00:00Z" },
  { id: "b", title: "Repo", mode: "code", updated_at: "2026-12-30T09:00:00Z" },
  { id: "c", title: "Altes Repo", mode: "general", updated_at: "2026-12-29T09:00:00Z" },
];
const pc = [{ path: "C:\\Spiele\\Quest", name: "Quest", chats: [{ id: "x", title: "Endgegner", updated: Date.parse("2026-12-30T09:30:00Z") }] }];

describe("Chatliste", () => {
  it("zeigt Code-Sitzungen und PC-Chats als Code, nach Zeit gemischt", () => {
    const { recent } = chatRows(convs, { pc, repos: ["c"] });
    expect(recent.map((r) => [r.title, r.code])).toEqual([["Wetter", false], ["Endgegner", true], ["Repo", true], ["Altes Repo", true]]);
  });
  it("Angepinntes steht oben und nicht doppelt, Filter lässt es stehen", () => {
    const r = chatRows(convs, { pc, pins: ["pc:C:\\Spiele\\Quest|x", "a", "weg"], filter: "code" });
    expect(r.pinned.map((x) => x.title)).toEqual(["Endgegner", "Wetter"]);
    expect(r.recent.map((x) => x.title)).toEqual(["Repo"]);
  });
  it("Liste im Konto ist lesbar, eindeutig und wird beim ersten Mal zusammengeführt", () => {
    expect(parsePins('["a","a",3]')).toEqual(["a"]);
    expect(parsePins("kaputt")).toBeNull();
    expect(packPins(["a", "b"])).toBe('["a","b"]');
    expect(mergePins(["a"], ["b", "a"])).toEqual(["a", "b"]);
  });
});
