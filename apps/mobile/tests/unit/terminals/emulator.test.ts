import { createEmulator, type TerminalEmulator } from "@/features/terminals/utils/emulator";

const open = (onReply = jest.fn()) => createEmulator({ cols: 20, rows: 4, onReply });
const write = (terminal: TerminalEmulator, data: string, replay = false) =>
  new Promise<void>((done) => terminal.write(data, done, replay));
const plain = (terminal: TerminalEmulator) => terminal.snapshot().lines.map((line) => line.map((run) => run.text).join(""));

describe("terminal emulator", () => {
  it("keeps scrollback and colors, and copies wrapped lines as one", async () => {
    const terminal = open();
    await write(terminal, `\x1b[31mred\x1b[0m\r\n${"a".repeat(30)}\r\n1\r\n2\r\n3\r\n4\x1b[?25l`);
    expect(plain(terminal)[0]).toBe("red");
    expect(terminal.snapshot().lines[0]?.[0]?.style.color).toBe("#ef5350");
    expect(terminal.text()).toBe(`red\n${"a".repeat(30)}\n1\n2\n3\n4`);
  });

  it("wraps a paste only when the program asked for it", async () => {
    const terminal = open();
    expect(terminal.paste("a\nb")).toBe("a\rb");
    await write(terminal, "\x1b[?2004h");
    expect(terminal.paste("a\nb")).toBe("\x1b[200~a\rb\x1b[201~");
  });

  it("turns swipes into wheel reports for full-screen programs", async () => {
    const terminal = open();
    expect(terminal.snapshot().takesWheel).toBe(false);
    await write(terminal, "\x1b[?1049h");
    expect(terminal.snapshot().takesWheel).toBe(true);
    expect(terminal.wheel("up")).toBe("\x1b[A");
    await write(terminal, "\x1b[?1000h\x1b[?1006h");
    expect(terminal.wheel("down")).toBe("\x1b[<65;10;2M");
  });

  it("answers queries in live output but not in replayed scrollback", async () => {
    const onReply = jest.fn();
    const terminal = open(onReply);
    await write(terminal, "\x1b[6n", true);
    expect(onReply).not.toHaveBeenCalled();
    await write(terminal, "\x1b[6n");
    expect(onReply).toHaveBeenCalledWith("\x1b[1;1R");
  });
});
