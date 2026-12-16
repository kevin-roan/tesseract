import { type RefObject, useEffect, useRef } from "react";

/** Puts the caret back in the input once an overlay that replaced it (the recording bar) goes away. */
export function useRefocusAfter(active: boolean, input: RefObject<HTMLTextAreaElement | null>): void {
  const was = useRef(active);
  useEffect(() => {
    if (was.current && !active) input.current?.focus();
    was.current = active;
  }, [active, input]);
}
