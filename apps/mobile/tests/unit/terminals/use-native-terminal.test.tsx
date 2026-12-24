import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { TerminalHandlers, TesseractClient } from "@tesseract/client";

import { useNativeTerminal } from "@/features/terminals/hooks/use-native-terminal";

describe("useNativeTerminal", () => {
  it("attaches once measured, shows the output and sends input", async () => {
    let handlers: TerminalHandlers = {};
    const socket = { state: "open", send: jest.fn(), resize: jest.fn(), close: jest.fn(), reconnect: jest.fn() };
    const openTerminal = jest.fn((_id: string, next: TerminalHandlers) => {
      handlers = next;
      return socket;
    });
    const stream = { client: { openTerminal } as unknown as TesseractClient, sessionId: "trm_1" };

    const { result, unmount } = await renderHook(() => useNativeTerminal(stream, true));
    expect(openTerminal).not.toHaveBeenCalled();
    await act(async () => result.current.resize({ cols: 40, rows: 10 }));
    expect(socket.resize).toHaveBeenCalledWith(40, 10);

    await act(async () => {
      handlers.onStateChange?.("open");
      handlers.onOutput?.("hello");
    });
    await waitFor(() => expect(result.current.snapshot.lines[0]?.[0]?.text).toContain("hello"));
    expect(result.current.connection).toBe("connected");

    await act(async () => result.current.submit("ls"));
    expect(socket.send).toHaveBeenCalledWith("ls\r");

    await unmount();
    expect(socket.close).toHaveBeenCalled();
  });
});
