import { useCallback, useEffect, useRef, useState } from "react";
import { captureKeys } from "../../lib/key-capture";

export interface InlineEditOptions {
  initial: string;
  onSubmit(value: string): void;
  onCancel(): void;
  /** The problem with a value, or null when it can be saved. */
  validate?(value: string): string | null;
}

function leavesVimInsert(event: KeyboardEvent): boolean {
  const mode = event.target instanceof HTMLElement ? event.target.dataset.vimMode : undefined;
  return mode !== undefined && mode !== "normal";
}

export function useInlineEdit({ initial, onSubmit, onCancel, validate }: InlineEditOptions) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const problem = validate?.(value.trim()) ?? null;

  const change = useCallback((next: string) => {
    setValue(next);
    setTouched(true);
  }, []);
  const submit = () => {
    setTouched(true);
    if (problem === null) onSubmit(value.trim());
  };

  const latest = useRef({ submit, onCancel });
  useEffect(() => {
    latest.current = { submit, onCancel };
  });

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    return captureKeys((event) => {
      if (event.target !== inputRef.current || event.isComposing) return false;
      if (event.key === "Enter") latest.current.submit();
      else if (event.key === "Escape" && !leavesVimInsert(event)) latest.current.onCancel();
      else return false;
      return true;
    });
  }, []);

  return { inputRef, value, change, submit, error: touched ? problem : null };
}
