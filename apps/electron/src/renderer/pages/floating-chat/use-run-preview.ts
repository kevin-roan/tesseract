import { useCallback, useEffect, useRef } from "react";
import { ipc } from "../../lib/ipc";
import { RUN_PREVIEW } from "./constants";

/** Previews a chat in its own window next to this one while the pointer rests on its card. */
export function useRunPreview() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const hide = useCallback(() => {
    cancel();
    if (!shown.current) return;
    shown.current = false;
    void ipc.window.previewChat(null).catch(() => undefined);
  }, [cancel]);

  const show = useCallback(
    (runId: string) => {
      cancel();
      timer.current = setTimeout(() => {
        shown.current = true;
        void ipc.window.previewChat(runId).catch(() => undefined);
      }, RUN_PREVIEW.openDelayMs);
    },
    [cancel],
  );

  useEffect(() => hide, [hide]);

  return { show, hide };
}
