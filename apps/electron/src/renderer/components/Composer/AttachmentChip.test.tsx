import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { describe, expect, it, vi } from "vitest";
import { AttachmentChip } from "./AttachmentChip";

MotionGlobalConfig.skipAnimations = true;

describe("AttachmentChip", () => {
  it("opens an image thumbnail in the viewer and closes it on Escape", async () => {
    const onRemove = vi.fn();
    render(<AttachmentChip name="shot.png" kind="image" thumbnailUrl="blob:shot" onRemove={onRemove} />);
    fireEvent.click(screen.getByRole("button", { name: "View shot.png" }));
    const viewer = await screen.findByRole("dialog", { name: "shot.png" });
    expect(viewer.querySelector("img")?.getAttribute("src")).toBe("blob:shot");
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("has no viewer for files without a thumbnail", () => {
    render(<AttachmentChip name="notes.txt" kind="file" />);
    expect(screen.queryByRole("button", { name: "View notes.txt" })).toBeNull();
  });
});
