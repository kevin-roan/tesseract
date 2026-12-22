import { useCallback, useEffect, useRef, useState, type FocusEvent } from "react";
import { currentPlatform } from "../../app/runtime";
import { captureKeys } from "../../lib/key-capture";
import { MAX_STROKES } from "./constants";
import { strokeFromInput } from "./stroke";

export interface KeyRecorderOptions {
  onConfirm(keys: string): void;
  onCancel(): void;
  maxStrokes?: number;
  /** Rewrites the recorded strokes before they are saved. */
  format?(strokes: readonly string[]): string;
  /** The problem with the keys, or null when they can be saved. */
  validate?(keys: string): string | null;
}

const plain = (event: KeyboardEvent) => !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;

export function addStroke(strokes: readonly string[], stroke: string, maxStrokes: number): readonly string[] {
  if (maxStrokes === 1) return [stroke];
  return strokes.length < maxStrokes ? [...strokes, stroke] : strokes;
}

export function useKeyRecorder({ onConfirm, onCancel, maxStrokes = MAX_STROKES, format, validate }: KeyRecorderOptions) {
  const rootRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [strokes, setStrokes] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const update = (next: readonly string[]) => {
    current.current.strokes = next;
    setStrokes(next);
    setError(null);
  };
  const confirm = () => {
    const recorded = current.current.strokes;
    if (recorded.length === 0) return onCancel();
    const keys = format?.(recorded) ?? recorded.join(" ");
    const problem = validate?.(keys) ?? null;
    if (problem === null) onConfirm(keys);
    else setError(problem);
  };
  const press = (event: KeyboardEvent) => {
    if (event.repeat || event.isComposing) return;
    if (plain(event) && event.key === "Enter") return confirm();
    if (plain(event) && event.key === "Escape") return onCancel();
    if (plain(event) && event.key === "Backspace") return update(current.current.strokes.slice(0, -1));
    const stroke = strokeFromInput(event, currentPlatform());
    if (stroke) update(addStroke(current.current.strokes, stroke, maxStrokes));
  };

  const current = useRef({ strokes, press });
  useEffect(() => {
    current.current.press = press;
  });

  useEffect(() => {
    surfaceRef.current?.focus();
    return captureKeys((event) => {
      if (!surfaceRef.current || document.activeElement !== surfaceRef.current) return false;
      current.current.press(event);
      return true;
    });
  }, []);

  const onBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const windowLostFocus = document.activeElement === surfaceRef.current;
      if (windowLostFocus || rootRef.current?.contains(event.relatedTarget)) return;
      onCancel();
    },
    [onCancel],
  );

  return { rootRef, surfaceRef, strokes, error, confirm, onBlur };
}
