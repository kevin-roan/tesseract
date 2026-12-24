import type { Upload } from "@tesseract/protocol";

/** Audio is left out: its transcript already is the prompt, the recording is only kept for replay. */
export function readableAttachments(attachments: readonly Upload[]): Upload[] {
  return attachments.filter((upload) => upload.kind !== "audio");
}

export function attachmentBlock(attachments: readonly Upload[]): string {
  if (attachments.length === 0) return "";
  const lines = attachments.map((upload) => `- ${upload.path} (${upload.mimeType})`);
  return `\n\nAttached files (read them with the Read tool):\n${lines.join("\n")}`;
}
