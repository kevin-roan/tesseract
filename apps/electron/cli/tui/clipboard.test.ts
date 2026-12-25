import { describe, expect, it } from "vitest";
import { readClipboard, type ClipboardRunner } from "./clipboard";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

function runner(replies: Record<string, string>): ClipboardRunner {
  return async (file, args) => {
    const stdout = replies[[file, ...args].join(" ")];
    return { code: stdout === undefined ? 1 : 0, stdout: stdout ?? "", stderr: "", timedOut: false };
  };
}

describe("readClipboard", () => {
  it("prefers an image on Wayland and falls back to X11 text", async () => {
    const wayland = runner({
      "wl-paste --list-types": "text/html\nimage/png\n",
      "wl-paste --no-newline --type image/png": PNG.toString("base64"),
    });
    expect(await readClipboard({ env: { WAYLAND_DISPLAY: "wayland-0" }, platform: "linux", run: wayland })).toEqual({
      kind: "image",
      mimeType: "image/png",
      data: PNG,
    });
    const x11 = runner({
      "xclip -selection clipboard -t TARGETS -o": "TARGETS\nUTF8_STRING\n",
      "xclip -selection clipboard -o": "hello",
    });
    expect(await readClipboard({ env: { WAYLAND_DISPLAY: "wayland-0", DISPLAY: ":0" }, platform: "linux", run: x11 })).toEqual({
      kind: "text",
      text: "hello",
    });
  });

  it("decodes the macOS hex form and returns null without a clipboard", async () => {
    const mac = runner({ "osascript -e the clipboard as «class PNGf»": "«data PNGf89504E47»\n" });
    expect(await readClipboard({ env: {}, platform: "darwin", run: mac })).toMatchObject({ kind: "image", data: PNG });
    expect(await readClipboard({ env: {}, platform: "linux", run: runner({}) })).toBeNull();
  });
});
