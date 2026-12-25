import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { TesseractClient } from "@tesseract/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CLI_PREFS } from "../constants";
import { parseKeys } from "../keys";
import { buildTuiTheme } from "../theme";
import type { ComposerState } from "../types";
import { renderChatView } from "../views/chat-view";
import { attachClipboardImage, pastedFilePaths, pasteText, uploadAttachments } from "./use-attachments";
import { createChatState } from "./use-chat";
import { composerAttachments, createComposerState, handleComposerKey, resetComposerText, setComposerText } from "./use-composer";

const image = { kind: "image", mimeType: "image/png", data: Buffer.from("png") } as const;
let dir: string;
let shot: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tesseract-attach-"));
  shot = join(dir, "my shot.png");
  writeFileSync(shot, "png");
  writeFileSync(join(dir, "notes.txt"), "text");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function press(state: ComposerState, raw: string): ComposerState {
  return parseKeys(raw).reduce((next, ev) => handleComposerKey(next, ev, { vimEscape: "" }).state, state);
}

describe("pastedFilePaths", () => {
  it("accepts raw, quoted, escaped, file:// and ~ paths", async () => {
    for (const text of [shot, `'${shot}' `, `"${shot}"`, shot.replaceAll(" ", "\\ "), pathToFileURL(shot).href, "~/my shot.png"]) {
      expect(await pastedFilePaths(text, dir)).toEqual([shot]);
    }
    expect(await pastedFilePaths(`'${shot}' '${shot}'`, dir)).toEqual([shot, shot]);
  });

  it("leaves prose, other files and missing files as text", async () => {
    for (const text of [`look at '${shot}'`, join(dir, "notes.txt"), join(dir, "gone.png"), "my shot.png", ""]) {
      expect(await pastedFilePaths(text, dir)).toEqual([]);
    }
  });
});

describe("composer attachments", () => {
  it("inserts a token, shows it, and removes it with one backspace", async () => {
    let state = await pasteText(setComposerText(createComposerState(), "see"), shot, dir);
    state = attachClipboardImage(state, image);
    expect(state.text).toBe("see [Image #1] [Image #2] ");
    const ctx = { width: 90, height: 20, theme: buildTuiTheme("graphite", "none"), tick: 0, incognito: false };
    expect(renderChatView(createChatState(DEFAULT_CLI_PREFS), state, [], 0, ctx, []).join("\n")).toContain("my shot.png 3 B");
    state = press(state, "\x7f\x7f");
    expect(state.text).toBe("see [Image #1] ");
    expect(composerAttachments(state.text, state.attachments).map(({ file }) => file.name)).toEqual(["my shot.png"]);
  });

  it("keeps attachments for prompts recalled from history only", () => {
    const attached = attachClipboardImage(createComposerState(), image);
    const recalled = press(resetComposerText(attached, true), "\x1b[A");
    expect(composerAttachments(recalled.text, recalled.attachments)).toHaveLength(1);
    expect(resetComposerText(attached).attachments).toEqual([]);
  });

  it("caps attachments and uploads them in order", async () => {
    let state = createComposerState();
    for (let i = 0; i < 10; i += 1) state = attachClipboardImage(state, image);
    expect(() => attachClipboardImage(state, image)).toThrow(/up to 10/);
    const createUpload = vi.fn(async ({ name }: { name: string }) => ({ id: name }));
    const ids = await uploadAttachments({ createUpload } as unknown as TesseractClient, state.attachments.slice(0, 2));
    expect(ids).toEqual(["image-1.png", "image-2.png"]);
    expect(createUpload.mock.calls[0]?.[0]).toEqual({ name: "image-1.png", mimeType: "image/png", data: image.data.toString("base64") });
  });
});
