import { LEAVE_GRACE_MS } from "./constants";
import { setSpeechInBackground, stopSpeech, useSpeechStore } from "./player";

const viewers = new Set<readonly string[]>();
let hosts = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function review(): void {
  const { activeId, source } = useSpeechStore.getState();
  if (activeId === null || [...viewers].some((ids) => ids.includes(activeId))) return;
  if (source && hosts > 0) setSpeechInBackground(true);
  else stopSpeech();
}

/** Registers a view of replies. Once none shows the reply being read, it goes on in the background, or stops where nothing hosts that. */
export function enterSpeechView(ids: readonly string[]): () => void {
  viewers.add(ids);
  const { activeId } = useSpeechStore.getState();
  if (activeId !== null && ids.includes(activeId)) setSpeechInBackground(false);
  return () => {
    viewers.delete(ids);
    clearTimeout(timer);
    timer = setTimeout(review, LEAVE_GRACE_MS);
  };
}

/** Lets chats' replies be read on after leaving the chat, in a window with a player of its own. */
export function hostBackgroundSpeech(): () => void {
  hosts += 1;
  return () => {
    hosts -= 1;
    if (hosts === 0 && useSpeechStore.getState().background) stopSpeech();
  };
}
