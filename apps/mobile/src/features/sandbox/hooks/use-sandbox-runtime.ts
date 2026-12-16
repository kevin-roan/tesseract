import { sandboxFeature } from "@/lib/features";

import { isHostRuntime, runtimeBadge } from "../utils/runtime";
import { useSandboxStatus } from "./use-sandbox-queries";

/** Whether the paired controller runs its projects directly on the computer instead of in a sandbox. */
export function useSandboxRuntime() {
  const runtime = useSandboxStatus().data?.runtime;
  return { onHost: isHostRuntime(runtime), badge: runtimeBadge(runtime), sandbox: sandboxFeature(runtime) };
}
