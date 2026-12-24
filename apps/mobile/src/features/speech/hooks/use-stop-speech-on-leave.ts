import { useEffect } from "react";

import { enterChat } from "../utils/viewers";

/** Stops reading a reply of this chat when its last view goes away; tabs and follow-up turns keep it going. */
export function useStopSpeechOnLeave(ids: readonly string[], settled: boolean) {
  useEffect(() => enterChat({ ids, settled }), [ids, settled]);
}
