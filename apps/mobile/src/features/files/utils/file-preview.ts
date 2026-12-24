import { formatBytes } from "@/features/sandbox/utils/format";

export const PREVIEW_MAX_BYTES = 256 * 1024;
const CHUNK_LINES = 100;

export const PREVIEW_COPY = {
  failedTitle: "Couldn't open this file",
  retry: "Try again",
  empty: "This file is empty.",
  binaryTitle: "Not a text file",
  binaryMessage: "Go back to download or share it instead.",
  truncated: `Only the first ${formatBytes(PREVIEW_MAX_BYTES)} of this file are shown.`,
} as const;

export type FilePreview = {
  /** Runs of lines, so a long file renders as a virtualized list. */
  chunks: string[];
  binary: boolean;
  truncated: boolean;
};

export function toFilePreview(content: string, truncated: boolean): FilePreview {
  if (content.includes("\u0000")) return { chunks: [], binary: true, truncated: false };
  const lines = content ? content.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n") : [];
  const chunks: string[] = [];
  for (let start = 0; start < lines.length; start += CHUNK_LINES) {
    chunks.push(lines.slice(start, start + CHUNK_LINES).join("\n"));
  }
  return { chunks, binary: false, truncated };
}
