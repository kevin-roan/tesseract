import { useEffect } from "react";

import { setWidgetSnapshot } from "@/modules/tesseract-island";

/** Empties the widgets once no computer is paired, so they stop showing its chats. */
export function useWidgetReset(unpaired: boolean): void {
  useEffect(() => {
    if (unpaired) setWidgetSnapshot(null).catch(() => undefined);
  }, [unpaired]);
}
