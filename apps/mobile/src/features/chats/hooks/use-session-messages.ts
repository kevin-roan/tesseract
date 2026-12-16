import { useSandboxQuery } from "@/features/sandbox/hooks/use-sandbox-query";

import { sessionKeys } from "../api/query-keys";

export const useSessionMessages = (sessionId: string) =>
  useSandboxQuery(
    (sandboxId) => sessionKeys.messages(sandboxId, sessionId),
    (client, signal) => client.sessionMessages(sessionId, { signal }),
  );
