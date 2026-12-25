import { PNG_MIME_TYPE } from "../../src/core/attachments";
import { runCommand, type CommandResult } from "../../src/core/process";
import { CLIPBOARD_IMAGE_TYPES, CLIPBOARD_TIMEOUT_MS } from "./constants";

export type ClipboardContent = { kind: "image"; mimeType: string; data: Buffer } | { kind: "text"; text: string };

export type ClipboardRunner = (file: string, args: readonly string[], encoding?: BufferEncoding) => Promise<CommandResult>;

export interface ClipboardOptions {
  env: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  run?: ClipboardRunner;
}

interface LinuxTool {
  file: string;
  types: readonly string[];
  read(type: string): readonly string[];
  text: readonly string[];
}

const WAYLAND_TOOL: LinuxTool = {
  file: "wl-paste",
  types: ["--list-types"],
  read: (type) => ["--no-newline", "--type", type],
  text: ["--no-newline", "--type", "text"],
};

const X11_TOOL: LinuxTool = {
  file: "xclip",
  types: ["-selection", "clipboard", "-t", "TARGETS", "-o"],
  read: (type) => ["-selection", "clipboard", "-t", type, "-o"],
  text: ["-selection", "clipboard", "-o"],
};

const MAC_IMAGE_SCRIPT = "the clipboard as «class PNGf»";
const WINDOWS_IMAGE_SCRIPT = [
  "Add-Type -AssemblyName System.Windows.Forms,System.Drawing",
  "$image = [System.Windows.Forms.Clipboard]::GetImage()",
  "if ($image) { $stream = New-Object System.IO.MemoryStream; $image.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png); [Convert]::ToBase64String($stream.ToArray()) }",
].join("; ");

function imageContent(data: Buffer, mimeType: string = PNG_MIME_TYPE): ClipboardContent | null {
  return data.length > 0 ? { kind: "image", mimeType, data } : null;
}

function textContent(result: CommandResult): ClipboardContent | null {
  return result.code === 0 && result.stdout ? { kind: "text", text: result.stdout } : null;
}

async function readLinux(tool: LinuxTool, run: ClipboardRunner): Promise<ClipboardContent | null> {
  const listed = await run(tool.file, tool.types);
  if (listed.code !== 0) return null;
  const offered = new Set(listed.stdout.split(/\s+/));
  const imageType = CLIPBOARD_IMAGE_TYPES.find((type) => offered.has(type));
  if (imageType) {
    const image = await run(tool.file, tool.read(imageType), "base64");
    const content = image.code === 0 ? imageContent(Buffer.from(image.stdout, "base64"), imageType) : null;
    if (content) return content;
  }
  return textContent(await run(tool.file, tool.text));
}

async function readMac(run: ClipboardRunner): Promise<ClipboardContent | null> {
  const image = await run("osascript", ["-e", MAC_IMAGE_SCRIPT]);
  const hex = image.code === 0 ? /PNGf([0-9A-F]+)/i.exec(image.stdout)?.[1] : undefined;
  return (hex ? imageContent(Buffer.from(hex, "hex")) : null) ?? textContent(await run("pbpaste", []));
}

async function readWindows(run: ClipboardRunner): Promise<ClipboardContent | null> {
  const shell = (script: string) => run("powershell.exe", ["-NoProfile", "-STA", "-Command", script]);
  const image = await shell(WINDOWS_IMAGE_SCRIPT);
  const content = image.code === 0 ? imageContent(Buffer.from(image.stdout.trim(), "base64")) : null;
  return content ?? textContent(await shell("Get-Clipboard -Raw"));
}

export async function readClipboard({ env, platform = process.platform, run }: ClipboardOptions): Promise<ClipboardContent | null> {
  const execute: ClipboardRunner =
    run ?? ((file, args, encoding) => runCommand(file, args, { env, encoding, timeoutMs: CLIPBOARD_TIMEOUT_MS }));
  if (platform === "darwin") return readMac(execute);
  if (platform === "win32") return readWindows(execute);
  const wayland = env.WAYLAND_DISPLAY ? await readLinux(WAYLAND_TOOL, execute) : null;
  return wayland ?? (env.DISPLAY ? readLinux(X11_TOOL, execute) : null);
}
