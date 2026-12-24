import { LEAVE_GRACE_MS } from "./constants";
import { stopSpeech, useSpeechStore } from "./player";

const viewers = new Set<readonly string[]>();
let timer: ReturnType<typeof setTimeout> | undefined;

function review(): void {
  const { activeId } = useSpeechStore.getState();
  if (activeId !== null && ![...viewers].some((ids) => ids.includes(activeId))) stopSpeech();
}

/** Registers a view of replies; the reading stops once no view shows the reply being read. */
export function enterSpeechView(ids: readonly string[]): () => void {
  viewers.add(ids);
  return () => {
    viewers.delete(ids);
    clearTimeout(timer);
    timer = setTimeout(review, LEAVE_GRACE_MS);
  };
}
