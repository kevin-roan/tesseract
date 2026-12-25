import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../../../test/render";
import { ActivityGroup } from "./ActivityGroup";
import { timelineItem } from "./model";

const START = "2026-10-07T10:00:00.000Z";
const END = "2026-10-07T10:00:14.000Z";
const NOW = Date.parse(START) / 1000 + 12;

const steps = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    timelineItem(`tool-${index}`, "tool", {
      tool: index === count - 1 ? "edit_file" : "read_file",
      text: `/workspace/file-${index}.ts`,
      status: index === count - 1 ? "error" : "ok",
    }),
  );

describe("ActivityGroup", () => {
  it("shows only the latest step while live and expands all steps on demand", () => {
    const activity = timelineItem("activity-0", "activity", {
      startedAt: START,
      endedAt: null,
      steps: steps(5),
    });
    renderWithProviders(<ActivityGroup activity={activity} now={NOW} />);

    expect(screen.getByText("Working")).toBeTruthy();
    expect(screen.getByText("· 5 steps")).toBeTruthy();
    expect(screen.getByText("/workspace/file-4.ts")).toBeTruthy();
    expect(screen.queryByText("/workspace/file-0.ts")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show 4 earlier steps" }));
    expect(screen.getByText("/workspace/file-0.ts")).toBeTruthy();
    expect(screen.getByText("/workspace/file-4.ts")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Hide steps" }));
    expect(screen.queryByText("/workspace/file-0.ts")).toBeNull();
    expect(screen.getByText("/workspace/file-4.ts")).toBeTruthy();
  });

  it("omits the earlier steps button for a single live step", () => {
    const activity = timelineItem("activity-0", "activity", {
      startedAt: START,
      endedAt: null,
      steps: steps(1),
    });
    renderWithProviders(<ActivityGroup activity={activity} now={NOW} />);

    expect(screen.getByText("/workspace/file-0.ts")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /earlier step/ })).toBeNull();
    expect(screen.queryByText(/· 1 step/)).toBeNull();
  });

  it("folds a finished activity down to its duration and step count", () => {
    const activity = timelineItem("activity-0", "activity", {
      startedAt: START,
      endedAt: END,
      steps: steps(4),
    });
    renderWithProviders(<ActivityGroup activity={activity} now={NOW} />);

    expect(screen.getByText("Worked for")).toBeTruthy();
    expect(screen.getByText("14s")).toBeTruthy();
    expect(screen.getByText("· 4 steps")).toBeTruthy();
    expect(screen.queryByText("/workspace/file-3.ts")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show steps" }));
    expect(screen.getByText("/workspace/file-0.ts")).toBeTruthy();
    expect(screen.getByText("/workspace/file-3.ts")).toBeTruthy();
  });
});
