import Banner from "@/components/ui/banner";
import { recoverTailnet } from "@/features/tailnet";
import { useConnectionStore } from "@/features/sandbox/store/connection-store";

import { useConnectionPhase } from "../../hooks/use-connection-phase";
import { CONNECTION_COPY, PHASE_COLORS, phaseLabel } from "../../utils/content";

const retryNow = () => {
  void recoverTailnet({ restart: false })
    .catch(() => undefined)
    .then(() => useConnectionStore.getState().retry());
};

/**
 * App-wide connection state as a bar under the status bar: dark red while disconnected (the only state with a "Try Again" button),
 * amber while the computer is being reached again, a green beat once it is back, then it goes away.
 */
const ConnectionIsland = () => {
  const { phase, name } = useConnectionPhase();
  if (!phase) return null;
  return (
    <Banner
      message={phaseLabel(phase, name)}
      color={PHASE_COLORS[phase]}
      actionLabel={phase === "offline" ? CONNECTION_COPY.retry : undefined}
      onAction={phase === "offline" ? retryNow : undefined}
      loading={phase === "reconnecting"}
      testID="connection-island"
    />
  );
};

export default ConnectionIsland;
