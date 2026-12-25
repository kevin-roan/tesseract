import { SandboxScope } from "@/features/sandbox/hooks/sandbox-scope";

import { useBrainWatch, useWatchedSandboxes } from "../../hooks/use-brain-watch";

const SandboxWatch = () => {
  useBrainWatch();
  return null;
};

/** Follows the summaries asked for on this device, on whichever computer they are written. */
const BrainWatcher = () =>
  useWatchedSandboxes().map((id) => (
    <SandboxScope key={id} id={id}>
      <SandboxWatch />
    </SandboxScope>
  ));

export default BrainWatcher;
