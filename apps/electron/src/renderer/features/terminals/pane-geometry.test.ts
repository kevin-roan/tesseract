import { describe, expect, it } from "vitest";
import { neighborPane, type PaneRect } from "./pane-geometry";

const rect = (id: string, left: number, top: number, width: number, height: number): PaneRect => ({ id, left, top, right: left + width, bottom: top + height });

const BOTTOM = [rect("chat", 0, 0, 1000, 500), rect("a", 0, 501, 400, 300), rect("b", 400, 501, 400, 300)];
const RIGHT = [rect("chat", 0, 0, 500, 800), rect("a", 501, 0, 300, 400), rect("b", 501, 400, 300, 400)];

describe("neighborPane", () => {
  it("moves between the chat and a panel below it", () => {
    expect(neighborPane(BOTTOM, "a", "right")).toBe("b");
    expect(neighborPane(BOTTOM, "b", "left")).toBe("a");
    expect(neighborPane(BOTTOM, "b", "up")).toBe("chat");
    expect(neighborPane(BOTTOM, "chat", "down")).toBe("a");
  });

  it("moves between the chat and stacked panes on its right", () => {
    expect(neighborPane(RIGHT, "a", "down")).toBe("b");
    expect(neighborPane(RIGHT, "b", "left")).toBe("chat");
    expect(neighborPane(RIGHT, "chat", "right")).toBe("a");
  });

  it("stays put at an edge", () => {
    expect(neighborPane(BOTTOM, "a", "left")).toBeNull();
    expect(neighborPane(BOTTOM, "chat", "up")).toBeNull();
    expect(neighborPane(RIGHT, "chat", "down")).toBeNull();
    expect(neighborPane(RIGHT, "gone", "down")).toBeNull();
  });
});
