import { useEffect } from "react";

import { Timings } from "@/theme";

import { useToastStore } from "./store";

/** The toast on screen; it goes away on its own. */
export function useToast() {
  const toast = useToastStore((state) => state.toast);
  const dismiss = useToastStore((state) => state.dismiss);
  const id = toast?.id;

  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(dismiss, Timings.toast);
    return () => clearTimeout(timer);
  }, [id, dismiss]);

  return { toast, dismiss };
}
