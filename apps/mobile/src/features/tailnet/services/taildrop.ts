import type { TailnetFileTarget, TailnetWaitingFile } from "@tesseract/protocol";

import * as Tailnet from "@/modules/tesseract-tailnet";

import { TailnetUnavailableError, taildropSendError } from "../utils/errors";

function requireNetwork(): void {
  if (!Tailnet.isTailnetAvailable()) throw new TailnetUnavailableError();
}

export async function taildropTargets(): Promise<TailnetFileTarget[]> {
  requireNetwork();
  return Tailnet.fileTargets();
}

export async function taildropSend(peerId: string, uri: string, name: string): Promise<void> {
  requireNetwork();
  try {
    await Tailnet.sendFile(peerId, uri, name);
  } catch (error) {
    throw taildropSendError(error);
  }
}

export async function taildropWaiting(): Promise<TailnetWaitingFile[]> {
  if (!Tailnet.isTailnetAvailable()) return [];
  return Tailnet.waitingFiles();
}

/** Moves a received file into the app's documents and returns its `file://` URI. */
export async function taildropReceive(name: string): Promise<string> {
  requireNetwork();
  const path = await Tailnet.receiveFile(name);
  return path.startsWith("file://") ? path : `file://${path.split("/").map(encodeURIComponent).join("/")}`;
}

export async function taildropDelete(name: string): Promise<void> {
  requireNetwork();
  await Tailnet.deleteWaitingFile(name);
}
