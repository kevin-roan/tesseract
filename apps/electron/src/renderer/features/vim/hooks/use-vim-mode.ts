import { useEffect, useRef } from "react";
import { useSettings } from "../../../app/settings";
import { VimController } from "../controller";

/** Vim keys in every text field of the window while the setting is on. */
export function useVimMode(): void {
  const { vimMode, vimEscape } = useSettings();
  const controller = useRef<VimController | null>(null);
  const escape = useRef(vimEscape);

  useEffect(() => {
    escape.current = vimEscape;
    controller.current?.setEscape(vimEscape);
  }, [vimEscape]);

  useEffect(() => {
    if (!vimMode) return;
    const created = new VimController(escape.current);
    controller.current = created;
    return () => {
      controller.current = null;
      created.dispose();
    };
  }, [vimMode]);
}
