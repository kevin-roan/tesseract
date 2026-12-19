import { useEffect, useRef } from "react";

import { useSandboxLink } from "./use-sandbox-events";

/** Calls back each time the events socket comes back after an outage, so a stream that gave up can open again. */
export function useLinkRestored(onRestored: () => void): void {
  const link = useSandboxLink();
  const previous = useRef(link);
  const callback = useRef(onRestored);

  useEffect(() => {
    callback.current = onRestored;
  }, [onRestored]);

  useEffect(() => {
    const was = previous.current;
    previous.current = link;
    if (link === "open" && was !== "open" && was !== "idle") callback.current();
  }, [link]);
}
