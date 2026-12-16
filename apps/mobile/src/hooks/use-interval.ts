import { useEffect, useEffectEvent } from "react";

/** Calls `tick` every `delay` ms; `null` pauses it. */
export function useInterval(tick: () => void, delay: number | null): void {
  const onTick = useEffectEvent(tick);

  useEffect(() => {
    if (delay === null) return;
    const timer = setInterval(() => onTick(), delay);
    return () => clearInterval(timer);
  }, [delay]);
}
