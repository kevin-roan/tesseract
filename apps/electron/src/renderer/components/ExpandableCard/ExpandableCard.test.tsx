import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ExpandableCard } from "./ExpandableCard";

describe("ExpandableCard", () => {
  it("shows its content only while open", () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <ExpandableCard title="Build" open={false} onToggle={onToggle}>
        details
      </ExpandableCard>,
    );
    const toggle = screen.getByRole("button", { name: "Build" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("details")).toBeNull();
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledOnce();
    rerender(
      <ExpandableCard title="Build" open onToggle={onToggle}>
        details
      </ExpandableCard>,
    );
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("details")).toBeTruthy();
  });

  it("does not toggle from its actions", () => {
    const onToggle = vi.fn();
    render(<ExpandableCard title="Build" open={false} onToggle={onToggle} actions={<button type="button">More</button>} />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(onToggle).not.toHaveBeenCalled();
  });
});
