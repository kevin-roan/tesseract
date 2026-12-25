import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ChatChoice } from "../../../features/verdicts/types";
import { ChatPicker, type ChatPickerProps } from "./ChatPicker";

const choices: ChatChoice[] = [
  { id: "a", title: "Pull the changes", projectId: "alpha", running: true, errored: false, activeAt: null },
  { id: "b", title: "Fix the border", projectId: "alpha", running: false, errored: false, activeAt: null },
  { id: "c", title: "Update flutter", projectId: "beta", running: false, errored: false, activeAt: null },
  { id: "d", title: "Ask again", projectId: null, running: false, errored: true, activeAt: null },
];

function renderPicker(props: Partial<ChatPickerProps> = {}) {
  const onToggle = vi.fn();
  render(
    <ChatPicker
      choices={choices}
      selected={["b"]}
      names={{ alpha: "Alpha", beta: "Beta" }}
      initialProject={null}
      onToggle={onToggle}
      onClear={vi.fn()}
      {...props}
    />,
  );
  return onToggle;
}

const titles = () => screen.queryAllByRole("checkbox").map((row) => row.title);

describe("ChatPicker", () => {
  it("filters by status", () => {
    renderPicker();
    expect(titles()).toEqual(["Fix the border", "Pull the changes", "Update flutter", "Ask again"]);
    fireEvent.click(screen.getByRole("radio", { name: "Running 1" }));
    expect(titles()).toEqual(["Pull the changes"]);
    fireEvent.click(screen.getByRole("radio", { name: "Completed 2" }));
    expect(titles()).toEqual(["Fix the border", "Update flutter"]);
    fireEvent.click(screen.getByRole("radio", { name: "Errored 1" }));
    expect(titles()).toEqual(["Ask again"]);
  });

  it("filters by project and updates the counts", () => {
    renderPicker();
    fireEvent.click(screen.getByRole("button", { name: "Project" }));
    fireEvent.click(screen.getByRole("option", { name: "Beta" }));
    expect(titles()).toEqual(["Update flutter"]);
    expect(screen.getByRole("radio", { name: "Running 0" })).toBeTruthy();
  });

  it("starts on the given project and searches titles", () => {
    renderPicker({ initialProject: "alpha" });
    expect(titles()).toEqual(["Fix the border", "Pull the changes"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "BORDER" } });
    expect(titles()).toEqual(["Fix the border"]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nothing" } });
    expect(screen.getByText("No chats match these filters.")).toBeTruthy();
  });

  it("says when there are no chats at all", () => {
    renderPicker({ choices: [], selected: [] });
    expect(screen.getByText("No chats yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  it("toggles chats and keeps the selection count", () => {
    const onToggle = renderPicker();
    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(screen.getByRole("checkbox", { checked: true }).title).toBe("Fix the border");
    fireEvent.click(screen.getByRole("checkbox", { name: /Update flutter/ }));
    expect(onToggle).toHaveBeenCalledWith("c");
  });

  it("clears the selection and shows why the form was refused", () => {
    const onClear = vi.fn();
    renderPicker({ onClear, error: "Pick at least one chat." });
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Pick at least one chat.");
  });
});
