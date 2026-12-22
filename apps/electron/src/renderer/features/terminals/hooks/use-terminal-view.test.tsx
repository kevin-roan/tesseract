import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectTerminalSessions, PROJECT_TERMINALS } from "../project-scope";
import { TerminalsScopeContext } from "../scope";
import { useTerminalView } from "./use-terminal-view";

const host = { mount: vi.fn(), unmount: vi.fn(), refit: vi.fn(), focus: vi.fn() };

function View() {
  return <div ref={useTerminalView("term", true)} />;
}

function Page({ terminal }: { terminal: boolean }) {
  return (
    <TerminalsScopeContext value={PROJECT_TERMINALS}>
      <div data-composer="">
        <textarea />
      </div>
      <button type="button">Shell</button>
      {terminal ? <View /> : null}
    </TerminalsScopeContext>
  );
}

describe("useTerminalView", () => {
  beforeEach(() => {
    host.focus.mockClear();
    vi.spyOn(projectTerminalSessions, "get").mockReturnValue({ host } as unknown as ReturnType<typeof projectTerminalSessions.get>);
  });
  afterEach(() => vi.restoreAllMocks());

  it("leaves the caret in a composer when the terminal appears", () => {
    const { rerender } = render(<Page terminal={false} />);
    screen.getByRole("textbox").focus();
    rerender(<Page terminal />);
    expect(host.focus).not.toHaveBeenCalled();
  });

  it("focuses the terminal when it is opened from a button", () => {
    const { rerender } = render(<Page terminal={false} />);
    screen.getByRole("button", { name: "Shell" }).focus();
    rerender(<Page terminal />);
    expect(host.focus).toHaveBeenCalled();
  });
});
