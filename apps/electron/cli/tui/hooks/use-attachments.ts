import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { TesseractClient } from "@tesseract/client";
import {
  ATTACHMENT_LABELS,
  attachmentData,
  IMAGE_MIME_PREFIX,
  MAX_ATTACHMENTS,
  mimeTypeOf,
  PDF_MIME_TYPE,
  readAttachment,
  uploadName,
} from "../../../src/core/attachments";
import type { AttachmentFileData } from "../../../src/shared/contracts/attachments";
import type { ClipboardContent } from "../clipboard";
import { MAX_PASTED_PATHS_LENGTH } from "../constants";
import { TUI_LABELS } from "../labels";
import type { ComposerAttachment, ComposerState } from "../types";
import { composerAttachments, insertComposerText } from "./use-composer";

function shellTokens(line: string): string[] {
  const tokens: string[] = [];
  for (const match of line.matchAll(/(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s"'\\])+/g)) {
    tokens.push(
      match[0].replace(/"((?:\\.|[^"\\])*)"|'([^']*)'|\\(.)/g, (_part, double?: string, single?: string, escaped?: string) =>
        double !== undefined ? double.replace(/\\(.)/g, "$1") : (single ?? escaped ?? ""),
      ),
    );
  }
  return tokens;
}

function localPath(raw: string, home: string): string | null {
  if (raw.startsWith("file://")) {
    try {
      return fileURLToPath(raw);
    } catch {
      return null;
    }
  }
  if (raw.startsWith("~/")) return join(home, raw.slice(2));
  return isAbsolute(raw) ? raw : null;
}

async function attachablePath(raw: string, home: string): Promise<string | null> {
  const path = localPath(raw, home);
  if (!path) return null;
  const mimeType = mimeTypeOf(path);
  if (!mimeType.startsWith(IMAGE_MIME_PREFIX) && mimeType !== PDF_MIME_TYPE) return null;
  return stat(path).then((info) => (info.isFile() ? path : null), () => null);
}

export async function pastedFilePaths(text: string, home: string = homedir()): Promise<string[]> {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_PASTED_PATHS_LENGTH) return [];
  const paths: string[] = [];
  for (const line of trimmed.split(/[\r\n]+/)) {
    const whole = await attachablePath(line.trim(), home);
    if (whole) {
      paths.push(whole);
      continue;
    }
    for (const token of shellTokens(line)) {
      const path = await attachablePath(token, home);
      if (!path) return [];
      paths.push(path);
    }
  }
  return paths;
}

export function attachFile(state: ComposerState, file: AttachmentFileData): ComposerState {
  if (composerAttachments(state.text, state.attachments).length >= MAX_ATTACHMENTS) {
    throw new Error(ATTACHMENT_LABELS.tooMany(MAX_ATTACHMENTS));
  }
  const id = state.nextAttachmentId;
  const token = file.mimeType.startsWith(IMAGE_MIME_PREFIX) ? TUI_LABELS.attachments.image(id) : TUI_LABELS.attachments.file(id);
  const before = state.text.slice(0, state.cursor);
  const lead = before && !/\s$/.test(before) ? " " : "";
  return {
    ...insertComposerText(state, `${lead}${token} `),
    attachments: [...state.attachments, { token, file }],
    nextAttachmentId: id + 1,
  };
}

export async function attachPaths(state: ComposerState, paths: readonly string[]): Promise<ComposerState> {
  let next = state;
  for (const path of paths) next = attachFile(next, await readAttachment(path));
  return next;
}

export async function pasteText(state: ComposerState, text: string, home?: string): Promise<ComposerState> {
  const paths = await pastedFilePaths(text, home);
  return paths.length > 0 ? attachPaths(state, paths) : insertComposerText(state, text);
}

export function attachClipboardImage(state: ComposerState, content: Extract<ClipboardContent, { kind: "image" }>): ComposerState {
  const extension = content.mimeType.slice(IMAGE_MIME_PREFIX.length);
  return attachFile(state, attachmentData(`image-${state.nextAttachmentId}.${extension}`, content.mimeType, content.data));
}

export async function uploadAttachments(
  client: TesseractClient,
  attachments: readonly ComposerAttachment[],
  signal?: AbortSignal,
): Promise<string[]> {
  const uploads = await Promise.all(
    attachments.map(({ file }) =>
      client.createUpload({ name: uploadName(file.name), mimeType: file.mimeType, data: file.base64 }, signal ? { signal } : undefined),
    ),
  );
  return uploads.map((upload) => upload.id);
}
