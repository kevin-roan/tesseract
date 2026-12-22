import { act, fireEvent, screen } from "@testing-library/react";
import { useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { overrideIpcFixtures } from "../../fixtures/registry";
import { renderRoutes } from "../../test/render";
import { resetConnectionRuntime } from "../connection";
import { runtime } from "../runtime";
import type { ShortcutId } from "./constants";
import { useShortcutActions } from "./use-shortcut-actions";

function Probe({ id }: { id: ShortcutId }) {
  const actions = useShortcutActions();
  return (
    <button type="button" onClick={() => actions[id]?.()}>
      {useLocation().pathname}
    </button>
  );
}

const press = (id: ShortcutId, path: string) => {
  const view = renderRoutes([{ path: "*", element: <Probe id={id} /> }], path);
  act(() => void fireEvent.click(screen.getByRole("button")));
  const { textContent } = screen.getByRole("button");
  view.unmount();
  return textContent;
};

describe("useShortcutActions", () => {
  afterEach(() => {
    runtime.windowKind = "main";
    resetConnectionRuntime();
  });

  it("opens the Shell page for shell commands no screen handles", () => {
    for (const id of ["shellOpen", "shellNew", "terminalToggle", "splitRight"] as const) expect(press(id, "/overview")).toBe("/shell");
  });

  it("never navigates a chat window away from its chat", () => {
    const openFloating = vi.fn();
    const restore = overrideIpcFixtures({ window: { openFloating } });
    runtime.windowKind = "chat";
    for (const id of ["shellOpen", "goChats", "back", "preferences", "newConversation"] as const) expect(press(id, "/chat/run_1")).toBe("/chat/run_1");
    expect(openFloating).toHaveBeenCalledOnce();
    restore();
  });
});
