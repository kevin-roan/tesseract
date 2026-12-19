import { LIMITS } from "@tesseract/protocol";
import { useCallback, useRef, type ClipboardEvent, type DragEvent, type RefObject } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { uploadMarkdown } from "../../../components/MarkdownView/parser";
import { showToast } from "../../../components/Toast";
import { bytesToBase64, mimeTypeOf, tooLargeMessage, uploadName } from "../../agents/attachments";
import { UPLOAD_TIMEOUT_MS } from "../../agents/constants";
import { MEDIA_LABELS } from "../labels";

export interface MediaPaste {
  onPaste(event: ClipboardEvent<HTMLTextAreaElement>): void;
  onDrop(event: DragEvent<HTMLTextAreaElement>): void;
  onDragOver(event: DragEvent<HTMLTextAreaElement>): void;
}

function isMedia(file: File): boolean {
  return file.type.startsWith("image/") || file.type.startsWith("video/");
}

function insertAt(text: string, at: number, snippet: string): string {
  const position = Math.min(Math.max(at, 0), text.length);
  const before = text.slice(0, position);
  const after = text.slice(position);
  const lead = before === "" || before.endsWith("\n") ? "" : "\n";
  const tail = after.startsWith("\n") ? "" : "\n";
  return `${before}${lead}${snippet}${tail}${after}`;
}

/** Pasting or dropping images and videos into a markdown textarea uploads them and inserts an upload reference. */
export function useMediaPaste(ref: RefObject<HTMLTextAreaElement | null>, setText: (text: string) => void): MediaPaste {
  const client = useApiClient();
  const clientRef = useRef(client);
  clientRef.current = client;

  const attach = useCallback(
    (files: File[], at: number) => {
      void (async () => {
        let position = at;
        for (const file of files) {
          if (file.size > LIMITS.maxUploadBytes) {
            showToast(tooLargeMessage(file.name || MEDIA_LABELS.pasted));
            continue;
          }
          const active = clientRef.current;
          if (!active) {
            showToast(describeError(new Error("Not connected")));
            return;
          }
          try {
            const data = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
            const name = uploadName(file.name || MEDIA_LABELS.pasted);
            const upload = await active.createUpload({ name, mimeType: mimeTypeOf(file.type), data }, { timeoutMs: UPLOAD_TIMEOUT_MS });
            const snippet = uploadMarkdown(name, upload.id);
            const insertedAt = position;
            setText(insertAt(ref.current?.value ?? "", insertedAt, snippet));
            position += snippet.length + 2;
          } catch (error) {
            showToast(`${MEDIA_LABELS.failed}: ${describeError(error)}`);
          }
        }
      })();
    },
    [ref, setText],
  );

  const caret = () => ref.current?.selectionStart ?? ref.current?.value.length ?? 0;

  return {
    onPaste(event) {
      const files = Array.from(event.clipboardData.files).filter(isMedia);
      if (files.length === 0) return;
      event.preventDefault();
      attach(files, caret());
    },
    onDrop(event) {
      const files = Array.from(event.dataTransfer.files).filter(isMedia);
      if (files.length === 0) return;
      event.preventDefault();
      attach(files, caret());
    },
    onDragOver(event) {
      if (Array.from(event.dataTransfer.items).some((item) => item.kind === "file")) event.preventDefault();
    },
  };
}
