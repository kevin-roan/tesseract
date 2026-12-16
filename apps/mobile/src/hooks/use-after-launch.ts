import { useEffect, useState } from "react";

import { AFTER_LAUNCH_TIMEOUT_MS } from "@/lib/launch";

/** False until the first frames are drawn and the JS thread goes idle; for work the first screen does not need. */
export function useAfterLaunch(): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const handle = requestIdleCallback(() => setIdle(true), { timeout: AFTER_LAUNCH_TIMEOUT_MS });
    return () => cancelIdleCallback(handle);
  }, []);

  return idle;
}
