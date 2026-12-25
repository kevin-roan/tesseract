import { useSandboxQuery } from "@/features/sandbox/hooks/use-sandbox-query";

import { brainKeys } from "../api/query-keys";
import { BRAIN_POLL_MS } from "../utils/constants";
import { isWriting } from "../utils/contexts";

/** Every context of the computer, without texts; read again now and then while one is being written. */
export const useBrainContexts = (enabled = true) =>
  useSandboxQuery(
    (sandboxId) => brainKeys.list(sandboxId),
    (client, signal) => client.listBrainContexts(undefined, { signal }),
    { enabled, pollWhile: { intervalMs: BRAIN_POLL_MS, when: (contexts) => contexts.some(isWriting) } },
  );

export const useBrainContext = (contextId: string) =>
  useSandboxQuery(
    (sandboxId) => brainKeys.detail(sandboxId, contextId),
    (client, signal) => client.getBrainContext(contextId, { signal }),
    { enabled: contextId.length > 0, pollWhile: { intervalMs: BRAIN_POLL_MS, when: isWriting } },
  );
