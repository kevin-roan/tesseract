import type { TesseractClient } from "@tesseract/client";
import { describe, expect, it, vi } from "vitest";
import { createTerminalSessions, type SessionContext } from "./sessions";
import { createTerminalsUiStore } from "./store";
import type { TerminalHost } from "./xterm-host";

const context: SessionContext = {
  client: { openTerminal: () => ({ close: vi.fn(), send: vi.fn(), resize: vi.fn() }) } as unknown as TesseractClient,
  scheme: "graphite",
  codeFont: "geist-mono",
  openLink: vi.fn(),
  readClipboard: () => Promise.resolve(""),
  writeClipboard: () => Promise.resolve(),
};

describe("terminal sessions", () => {
  it("creates hosts with the code font and updates attached ones in place", () => {
    const setCodeFont = vi.fn();
    const setScheme = vi.fn();
    const factory = vi.fn(
      () => ({ grid: () => ({ cols: 80, rows: 24 }), setInputEnabled: vi.fn(), setScheme, setCodeFont, dispose: vi.fn() }) as unknown as TerminalHost,
    );
    const sessions = createTerminalSessions(createTerminalsUiStore());
    sessions.setHostFactory(factory);
    sessions.configure(context);
    const session = sessions.attach("term");
    expect(factory).toHaveBeenCalledWith("graphite", "geist-mono", expect.anything());

    sessions.configure({ ...context });
    expect(setCodeFont).not.toHaveBeenCalled();
    sessions.configure({ ...context, codeFont: "fira-code" });
    expect(setCodeFont).toHaveBeenCalledExactlyOnceWith("fira-code");
    expect(setScheme).not.toHaveBeenCalled();
    expect(sessions.get("term")).toBe(session);
    sessions.reset();
  });
});
