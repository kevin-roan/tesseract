import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RunTile } from "./RunTile";

describe("RunTile", () => {
  it("uses the info tone while running", () => {
    const { container } = render(<RunTile state="running" logo={null} />);
    expect(container.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("info");
  });

  it("turns red when the run failed", () => {
    const { container } = render(<RunTile state="failed" logo={null} />);
    expect(container.querySelector("[data-state]")?.getAttribute("data-tone")).toBe("danger");
  });

  it("renders no status dot", () => {
    const { container } = render(<RunTile state="failed" logo={null} />);
    expect(container.querySelector('[role="img"]')).toBeNull();
  });
});
