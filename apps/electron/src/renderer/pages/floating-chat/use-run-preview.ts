import { useCallback, useEffect } from "react";
import { ipc } from "../../lib/ipc";

const preview = (runId: string | null) => void ipc.window.previewChat(runId).catch(() => undefined);

/** Previews a chat in its own window next to this one on a right-click on its card, until a click elsewhere or Escape. */
export function useRunPreview() {
  const hide = useCallback(() => preview(null), []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (event.button === 0) hide();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      hide();
    };
  }, [hide]);

  /** A second right-click on the previewed card closes it. */
  return { toggle: preview, hide };
}
