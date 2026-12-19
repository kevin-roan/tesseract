import { useSandboxQuery, type SandboxQueryOptions } from "@/features/sandbox/hooks/use-sandbox-query";

import { sessionKeys } from "../api/query-keys";

export const useSessionMessages = (sessionId: string, options: SandboxQueryOptions = {}) =>
  useSandboxQuery(
    (sandboxId) => sessionKeys.messages(sandboxId, sessionId),
    (client, signal) => client.sessionMessages(sessionId, { signal }),
    options,
  );
