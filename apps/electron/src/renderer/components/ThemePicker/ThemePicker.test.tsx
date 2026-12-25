import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_THEME, themeById, themesFor } from "../../../shared/themes";
import { ThemePicker } from "./ThemePicker";

const DARK = themesFor("dark");
const FIRST = themeById(DEFAULT_THEME.dark);

describe("ThemePicker", () => {
  it("selects a theme by click and never re-fires for the current one", () => {
    const onSelect = vi.fn();
    render(<ThemePicker themes={DARK} value={DEFAULT_THEME.dark} onSelect={onSelect} label="Dark theme" />);
    expect(screen.getByRole("radiogroup", { name: "Dark theme" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: FIRST.name }));
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: "Gruvbox Dark" }));
    expect(onSelect).toHaveBeenCalledWith("gruvbox-dark");
  });

  it("moves with arrow keys and ignores input while busy", () => {
    const onSelect = vi.fn();
    const { rerender } = render(<ThemePicker themes={DARK} value={DEFAULT_THEME.dark} onSelect={onSelect} label="Dark theme" />);
    fireEvent.keyDown(screen.getByRole("radio", { name: FIRST.name }), { key: "ArrowRight" });
    expect(onSelect).toHaveBeenCalledWith(DARK[1]?.id);
    onSelect.mockClear();
    rerender(<ThemePicker themes={DARK} value={DEFAULT_THEME.dark} onSelect={onSelect} label="Dark theme" busy />);
    fireEvent.click(screen.getByRole("radio", { name: "Nord" }));
    expect(onSelect).not.toHaveBeenCalled();
  });
});
