import type { SessionsFilter } from "@tesseract/protocol";

import { useSandboxQuery, type SandboxQueryOptions } from "@/features/sandbox/hooks/use-sandbox-query";

import { sessionKeys } from "../api/query-keys";

export const useSessions = (filter: SessionsFilter = {}, options: SandboxQueryOptions = {}) =>
  useSandboxQuery(
    (sandboxId) => sessionKeys.list(sandboxId, filter),
    (client, signal) => client.sessions(filter, { signal }),
    options,
  );
