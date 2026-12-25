import type { TesseractClient } from "@tesseract/client";

let source: TesseractClient | null = null;

/** The computer whose Piper voices read the next reply: the one the reply is on. */
export function setSpeechSource(client: TesseractClient | null): void {
  source = client;
}

export const speechSource = (): TesseractClient | null => source;
