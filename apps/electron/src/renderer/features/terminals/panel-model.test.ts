import type { TerminalInfo } from "@tesseract/protocol";
import { describe, expect, it } from "vitest";
import { clampPanelSize, closingNeighbor, groupOf, joinGroup, paneBox, panelBounds, panelGroups, panelTabs, resizeGroup, type PanelTab } from "./panel-model";

const info = (id: string, overrides: Partial<TerminalInfo>): TerminalInfo => ({
  id,
  kind: "shell",
  projectId: "p1",
  title: "",
  cwd: "",
  pid: null,
  cols: 0,
  rows: 0,
  state: "running",
  exitCode: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

describe("panelTabs", () => {
  it("keeps only this project's running sessions, oldest first, numbering repeats", () => {
    const tabs = panelTabs(
      [
        info("late", { createdAt: "2026-01-03T00:00:00.000Z" }),
        info("early", { createdAt: "2026-01-02T00:00:00.000Z" }),
        info("claude", { kind: "claude" }),
        info("other", { projectId: "p2" }),
        info("done", { state: "exited" }),
      ],
      "p1",
    );
    expect(tabs.map((tab) => [tab.id, tab.label])).toEqual([
      ["claude", "Claude Code"],
      ["early", "Shell"],
      ["late", "Shell 2"],
    ]);
  });

  it("is empty until the list has loaded", () => {
    expect(panelTabs(null, "p1")).toEqual([]);
  });
});

describe("panel sizing", () => {
  it("leaves room for the page content", () => {
    expect(panelBounds("bottom", 800)).toEqual({ min: 140, max: 540 });
    expect(panelBounds("right", 1000)).toEqual({ min: 280, max: 680 });
  });

  it("never drops the maximum below the minimum in a cramped window", () => {
    expect(panelBounds("right", 400)).toEqual({ min: 280, max: 280 });
  });

  it("clamps a stored size to the current bounds", () => {
    expect(clampPanelSize(900, { min: 140, max: 640 })).toBe(640);
    expect(clampPanelSize(20, { min: 140, max: 640 })).toBe(140);
  });
});

const tab = (id: string): PanelTab => ({ id, kind: "shell", label: id });

describe("panelGroups", () => {
  it("keeps stored groups in tab order, drops gone ids and adds the rest as single groups", () => {
    const groups = panelGroups([tab("a"), tab("b"), tab("c"), tab("d")], [{ split: "column", ids: ["c", "gone", "b"] }]);
    expect(groups.map((group) => [group.split, group.tabs.map((entry) => entry.id)])).toEqual([
      ["row", ["a"]],
      ["column", ["c", "b"]],
      ["row", ["d"]],
    ]);
    expect(groupOf(groups, "b")?.id).toBe("c");
    expect(groupOf(groups, null)).toBeNull();
  });

  it("joins a new terminal after its anchor and takes the new split direction", () => {
    const groups = panelGroups([tab("a"), tab("b"), tab("n")], [{ split: "row", ids: ["a", "b"] }]);
    expect(joinGroup(groups, "a", "n", "column")).toEqual([{ split: "column", ids: ["a", "n", "b"] }]);
    expect(joinGroup(panelGroups([tab("a")], []), "a", "n", "row")).toEqual([{ split: "row", ids: ["a", "n"] }]);
  });
});

describe("paneBox", () => {
  it("tiles panes side by side or stacked", () => {
    expect(paneBox(1, [0.5, 0.5], "row")).toEqual({ left: "50%", top: "0%", width: "50%", height: "100%" });
    expect(paneBox(1, [0.25, 0.25, 0.25, 0.25], "column")).toEqual({ left: "0%", top: "25%", width: "100%", height: "25%" });
  });
});

describe("resizeGroup", () => {
  const tabs = [tab("a"), tab("b"), tab("c")];
  const groups = panelGroups(tabs, [{ split: "row", ids: ["a", "b", "c"], shares: { a: 0.5, b: 0.25, c: 0.25 } }]);

  it("reads stored sizes, older groups without them included", () => {
    expect(groups[0]?.shares).toEqual([0.5, 0.25, 0.25]);
    expect(panelGroups([tab("a"), tab("b")], [{ split: "row", ids: ["a", "b"] }])[0]?.shares).toEqual([0.5, 0.5]);
    expect(panelGroups([tab("a"), tab("b")], [{ split: "row", ids: ["a", "gone", "b"], shares: { a: 0.6, gone: 0.2, b: 0.2 } }])[0]?.shares.map((share) => share.toFixed(2))).toEqual(["0.75", "0.25"]);
  });

  it("moves the divider after a pane, and the one before the last pane", () => {
    expect(resizeGroup(groups, "a", -0.1)[0]?.shares).toEqual({ a: 0.4, b: 0.35, c: 0.25 });
    expect(resizeGroup(groups, "c", 0.05)[0]?.shares?.c).toBeCloseTo(0.2);
  });

  it("stops at the smallest pane", () => {
    expect(resizeGroup(groups, "a", 1)[0]?.shares?.b).toBeCloseTo(0.1);
    expect(resizeGroup(groups, "a", -1)[0]?.shares?.a).toBeCloseTo(0.1);
  });
});

describe("closingNeighbor", () => {
  it("hands over to the pane before, else after", () => {
    const [group] = panelGroups([tab("a"), tab("b")], [{ split: "row", ids: ["a", "b"] }]);
    expect(closingNeighbor(group ?? null, "b")).toBe("a");
    expect(closingNeighbor(group ?? null, "a")).toBe("b");
    expect(closingNeighbor(panelGroups([tab("a")], [])[0] ?? null, "a")).toBeNull();
  });
});
