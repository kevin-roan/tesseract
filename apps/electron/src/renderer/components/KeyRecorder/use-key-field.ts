import { useEffect, useRef } from "react";

export type KeyEditMode = "record" | "text";

/** Returns the focus to the keys once they are no longer edited. */
export function useKeyField(editing: KeyEditMode | null) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    const focusLost = !document.activeElement || document.activeElement === document.body;
    if (wasEditing.current && editing === null && focusLost) buttonRef.current?.focus();
    wasEditing.current = editing !== null;
  }, [editing]);
  return buttonRef;
}
