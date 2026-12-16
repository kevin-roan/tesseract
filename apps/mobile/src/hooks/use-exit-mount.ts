import { useEffect, useRef, useState } from "react";

/** Keeps something mounted for `duration` after `visible` turns false, so it can animate out; `onExited` follows. */
export function useExitMount(visible: boolean, duration: number, onExited?: () => void): boolean {
  const [mounted, setMounted] = useState(visible);
  const exited = useRef(onExited);

  useEffect(() => {
    exited.current = onExited;
  }, [onExited]);

  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible || !mounted) return;
    const timer = setTimeout(() => {
      setMounted(false);
      exited.current?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [visible, mounted, duration]);

  return mounted;
}
