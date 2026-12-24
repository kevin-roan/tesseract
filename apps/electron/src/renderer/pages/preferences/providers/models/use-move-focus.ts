import type { ProviderModel } from "@tesseract/protocol";
import { useCallback, useEffect, useRef } from "react";

/** Keeps the keyboard on a row's move buttons while it changes place, on the other one once it reaches an end. */
export function useMoveFocus(models: readonly ProviderModel[]) {
  const listRef = useRef<HTMLUListElement>(null);
  const pending = useRef<{ id: string; step: -1 | 1 } | null>(null);
  const moved = useCallback((id: string, step: -1 | 1) => {
    pending.current = { id, step };
  }, []);

  useEffect(() => {
    const move = pending.current;
    if (!move) return;
    pending.current = null;
    const row = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-model]") ?? []).find((element) => element.dataset.model === move.id);
    const buttons = [move.step, -move.step].map((step) => row?.querySelector<HTMLButtonElement>(`[data-move="${step}"]:not(:disabled)`));
    buttons.find(Boolean)?.focus();
  }, [models]);

  return { listRef, moved };
}
