import { DA1_QUERY, EMPTY_TERMINAL_COLORS, TERMINAL_PALETTE_INDEXES, TERMINAL_PROBE_TIMEOUT_MS } from "./constants";
import type { TerminalColors } from "./types";

const OSC_COLOR_SOURCE = "\\x1b\\](?:(10|11)|4;(\\d+));([^\\x07\\x1b]*)(?:\\x07|\\x1b\\\\)";
const DA1_SOURCE = "\\x1b\\[\\?[\\d;]*c";

export interface ProbeInput {
  on(event: "data", listener: (chunk: Buffer) => void): unknown;
  removeListener(event: "data", listener: (chunk: Buffer) => void): unknown;
}

export interface ProbeOutput {
  write(text: string): unknown;
}

function channelToHex(raw: string): string {
  const value = Number.parseInt(raw, 16) / (16 ** raw.length - 1);
  return Math.round(value * 255).toString(16).padStart(2, "0");
}

export function parseTerminalColor(value: string): string | null {
  const match = /^rgba?:([0-9a-f]{1,4})\/([0-9a-f]{1,4})\/([0-9a-f]{1,4})(?:\/[0-9a-f]{1,4})?$/i.exec(value.trim());
  if (!match) return null;
  return `#${channelToHex(match[1]!)}${channelToHex(match[2]!)}${channelToHex(match[3]!)}`;
}

export function terminalColorQuery(): string {
  const palette = TERMINAL_PALETTE_INDEXES.map((index) => `\x1b]4;${index};?\x1b\\`).join("");
  return `\x1b]10;?\x1b\\\x1b]11;?\x1b\\${palette}${DA1_QUERY}`;
}

export function parseTerminalReplies(data: string): { colors: TerminalColors; rest: string; done: boolean } {
  const colors: TerminalColors = { fg: null, bg: null, palette: {} };
  const withoutColors = data.replace(new RegExp(OSC_COLOR_SOURCE, "g"), (_match, role: string | undefined, index: string | undefined, value: string) => {
    const hex = parseTerminalColor(value);
    if (hex && role === "10") colors.fg = hex;
    else if (hex && role === "11") colors.bg = hex;
    else if (hex && index !== undefined) colors.palette[Number(index)] = hex;
    return "";
  });
  const rest = withoutColors.replace(new RegExp(DA1_SOURCE), "");
  return { colors, rest, done: rest.length !== withoutColors.length };
}

/** Every terminal answers DA1, and answers in order, so its reply means no more colors are coming. */
export function probeTerminalColors(
  input: ProbeInput,
  output: ProbeOutput,
  timeoutMs: number = TERMINAL_PROBE_TIMEOUT_MS,
): Promise<{ colors: TerminalColors; rest: Buffer }> {
  return new Promise((resolve) => {
    let received = "";
    const finish = () => {
      clearTimeout(timer);
      input.removeListener("data", onData);
      const { colors, rest } = received ? parseTerminalReplies(received) : { colors: EMPTY_TERMINAL_COLORS, rest: "" };
      resolve({ colors, rest: Buffer.from(rest, "latin1") });
    };
    const onData = (chunk: Buffer) => {
      received += chunk.toString("latin1");
      if (parseTerminalReplies(received).done) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    input.on("data", onData);
    output.write(terminalColorQuery());
  });
}
