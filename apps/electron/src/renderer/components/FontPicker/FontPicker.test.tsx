import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CODE_FONTS } from "../../../shared/fonts";
import { FontPicker } from "./FontPicker";
import { FONT_GALLERY_SAMPLES } from "./gallery-samples";

const { label, sample } = FONT_GALLERY_SAMPLES.code;

describe("FontPicker", () => {
  it("shows the sample in each font's own stack", () => {
    render(<FontPicker fonts={CODE_FONTS} value="geist-mono" onSelect={vi.fn()} label={label} sample={sample} />);
    const samples = screen.getAllByText(sample);
    expect(samples).toHaveLength(CODE_FONTS.length);
    samples.forEach((node, index) => expect(node.style.fontFamily).toContain(CODE_FONTS[index]?.family ?? "ui-monospace"));
  });

  it("selects a font by click and never re-fires for the current one", () => {
    const onSelect = vi.fn();
    render(<FontPicker fonts={CODE_FONTS} value="geist-mono" onSelect={onSelect} label={label} sample={sample} />);
    expect(screen.getByRole("radiogroup", { name: label })).toBeTruthy();
    const current = screen.getByRole("radio", { name: "Geist Mono" });
    expect(current.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(current);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: "Fira Code" }));
    expect(onSelect).toHaveBeenCalledWith("fira-code");
  });

  it("selects with the keyboard and ignores input while busy", () => {
    const onSelect = vi.fn();
    const { rerender } = render(<FontPicker fonts={CODE_FONTS} value="geist-mono" onSelect={onSelect} label={label} sample={sample} />);
    const current = screen.getByRole("radio", { name: "Geist Mono" });
    fireEvent.keyDown(current, { key: "ArrowRight" });
    expect(onSelect).toHaveBeenLastCalledWith(CODE_FONTS[1]?.id);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: CODE_FONTS[1]?.name }));
    fireEvent.keyDown(current, { key: "ArrowLeft" });
    expect(onSelect).toHaveBeenLastCalledWith(CODE_FONTS.at(-1)?.id);
    fireEvent.keyDown(screen.getByRole("radio", { name: "JetBrains Mono" }), { key: "Enter" });
    expect(onSelect).toHaveBeenLastCalledWith("jetbrains-mono");
    onSelect.mockClear();
    rerender(<FontPicker fonts={CODE_FONTS} value="geist-mono" onSelect={onSelect} label={label} sample={sample} busy />);
    fireEvent.click(screen.getByRole("radio", { name: "Fira Code" }));
    fireEvent.keyDown(current, { key: "ArrowRight" });
    expect(onSelect).not.toHaveBeenCalled();
  });
});
