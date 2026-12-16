import { fireEvent, render, screen } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { describe, expect, it, vi } from "vitest";
import { ALL_PROJECTS_KEY, NO_PROJECT_KEY } from "../../../features/agents/constants";
import { ProjectFilterBar } from "./ProjectFilterBar";

MotionGlobalConfig.skipAnimations = true;

const OPTIONS = [
  { id: "mobile", label: "@tesseract/mobile", projectId: "mobile" },
  { id: NO_PROJECT_KEY, label: "No project", projectId: null },
];

describe("ProjectFilterBar", () => {
  it("renders an All chip and one chip per project without dots", () => {
    render(<ProjectFilterBar options={OPTIONS} value={ALL_PROJECTS_KEY} onChange={() => undefined} />);
    const chips = screen.getAllByRole("radio");
    expect(chips.map((chip) => chip.textContent)).toEqual(["All", "@tesseract/mobile", "No project"]);
    expect(chips[0]?.getAttribute("aria-checked")).toBe("true");
    expect(chips.some((chip) => chip.querySelector("[aria-hidden]"))).toBe(false);
  });

  it("selects a project and ignores the current one", () => {
    const onChange = vi.fn();
    render(<ProjectFilterBar options={OPTIONS} value="mobile" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "@tesseract/mobile" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(onChange).toHaveBeenCalledWith(ALL_PROJECTS_KEY);
    fireEvent.keyDown(screen.getByRole("radio", { name: "@tesseract/mobile" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith(NO_PROJECT_KEY);
  });

  it("hides with a single project and no filter", () => {
    const { container } = render(<ProjectFilterBar options={OPTIONS.slice(0, 1)} value={ALL_PROJECTS_KEY} onChange={() => undefined} />);
    expect(container.firstChild).toBeNull();
  });
});
