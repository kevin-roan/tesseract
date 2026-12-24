import { useCallback, useState } from "react";
import type { ChatRange } from "@tesseract/protocol";

import { ALL_SESSIONS_LIMIT } from "../utils/constants";

/** Which chats a list asks for: the recent ones, or the whole history. */
export function useChatRange() {
  const [range, setRange] = useState<ChatRange>("recent");
  const all = range === "all";
  const toggleRange = useCallback(() => setRange((current) => (current === "all" ? "recent" : "all")), []);
  return {
    range,
    setRange,
    toggleRange,
    sessionsFilter: all ? { limit: ALL_SESSIONS_LIMIT, all: true } : null,
    runsFilter: all ? { all: true } : null,
  };
}
