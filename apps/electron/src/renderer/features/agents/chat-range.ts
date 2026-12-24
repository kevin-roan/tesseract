import type { TesseractClient } from "@tesseract/client";
import type { ChatRange } from "@tesseract/protocol";
import { create } from "zustand";

/** Which chats the lists show. Not persisted, so every launch starts on the recent ones. */
export const useChatRange = create<{ range: ChatRange }>(() => ({ range: "recent" }));

export function resetChatRange(): void {
  useChatRange.setState({ range: "recent" });
}

export function listChatRuns(client: TesseractClient, signal: AbortSignal) {
  return client.listAgentRuns(useChatRange.getState().range === "all" ? { all: true } : undefined, { signal });
}
