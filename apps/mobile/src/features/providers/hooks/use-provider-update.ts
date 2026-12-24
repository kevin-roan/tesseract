import { useCallback, useRef, useState } from "react";
import type { UpdateProvider } from "@tesseract/protocol";

import { useUpdateProvider } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { describeError } from "@/features/sandbox/utils/errors";

/** Saves one change of a provider at a time: its lists are replaced whole, so a second save made meanwhile would undo the first. */
export function useProviderUpdate(id: string) {
  const { mutate, isPending, error } = useUpdateProvider();
  const busy = useRef(false);
  const [part, setPart] = useState<string | null>(null);

  const save = useCallback(
    (saving: string, body: UpdateProvider, onSaved?: () => void) => {
      if (busy.current) return;
      busy.current = true;
      setPart(saving);
      mutate({ id, ...body }, { onSuccess: onSaved, onSettled: () => (busy.current = false) });
    },
    [id, mutate],
  );

  return {
    save,
    pending: isPending,
    /** The part being saved, for its own button. */
    saving: isPending ? part : null,
    error: error ? describeError(error) : null,
  };
}

export type ProviderUpdate = ReturnType<typeof useProviderUpdate>;
