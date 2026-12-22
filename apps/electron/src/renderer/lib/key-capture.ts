/** Returns true to consume the key. */
export type KeyCapture = (event: KeyboardEvent) => boolean;

const captures: KeyCapture[] = [];

function onKeyDown(event: KeyboardEvent) {
  if (!captures[captures.length - 1]?.(event)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

/** Listens from import time, before any effect adds a window listener, so a capture sees every key first. */
window.addEventListener("keydown", onKeyDown, true);

/** Gives the newest capture every key press before shortcuts, dialogs and Vim mode. */
export function captureKeys(capture: KeyCapture): () => void {
  captures.push(capture);
  return () => {
    const index = captures.lastIndexOf(capture);
    if (index !== -1) captures.splice(index, 1);
  };
}
