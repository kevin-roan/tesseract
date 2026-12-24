import { speechPlayer } from "../services/speech-player";
import { useSpeechStore } from "../store/speech-store";

export type ChatViewer = {
  /** Replies the chat shows. */
  ids: readonly string[];
  /** `false` until the chat knows its earlier replies. */
  settled: boolean;
};

/** Following on to the next turn or expanding the floating chat replaces the view, so another one may be about to show the same chat. */
export const LEAVE_GRACE_MS = 500;

const viewers = new Set<ChatViewer>();
let leaving: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function review() {
  timer = null;
  const id = leaving;
  if (id === null) return;
  const open = [...viewers];
  const reading = useSpeechStore.getState().activeId === id;
  const shown = open.some((viewer) => viewer.ids.includes(id));
  if (reading && !shown && open.some((viewer) => !viewer.settled)) return;
  leaving = null;
  if (reading && !shown) speechPlayer.stop();
}

/** Registers a view of a chat; once no view shows the reply being read, the reading stops. */
export function enterChat(viewer: ChatViewer): () => void {
  viewers.add(viewer);
  return () => {
    viewers.delete(viewer);
    const { activeId } = useSpeechStore.getState();
    if (activeId !== null && viewer.ids.includes(activeId)) leaving = activeId;
    if (leaving !== null) timer ??= setTimeout(review, LEAVE_GRACE_MS);
  };
}
