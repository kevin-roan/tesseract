import { useEffect, useMemo, useState } from "react";
import type { ResolvedBinding } from "./bindings";
import { KEY_HINTS_DELAY_MS, SHORTCUTS, type ShortcutId } from "./constants";
import { useKeySequence } from "./sequence-store";

export interface KeyHint {
  id: ShortcutId;
  keys: string;
  title: string;
}

export function sequenceHints(candidates: readonly ResolvedBinding[], depth: number): KeyHint[] {
  const seen = new Set<string>();
  return candidates.flatMap((binding) => {
    if (seen.has(binding.id)) return [];
    seen.add(binding.id);
    return [{ id: binding.id, keys: binding.strokes.slice(depth).join(" "), title: SHORTCUTS[binding.id].title }];
  });
}

/** The typed strokes show at once; the list of next keys only when the user hesitates. */
export function useKeySequenceHints() {
  const strokes = useKeySequence((state) => state.strokes);
  const candidates = useKeySequence((state) => state.candidates);
  const pending = strokes.length > 0;
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setExpanded(true), KEY_HINTS_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setExpanded(false);
    };
  }, [pending]);
  const hints = useMemo(() => (expanded ? sequenceHints(candidates, strokes.length) : []), [expanded, candidates, strokes]);
  return { strokes, hints };
}
