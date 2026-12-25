import type { CreateVerdict, UpdateVerdict } from "@tesseract/protocol";

import { useSandboxMutation } from "@/features/sandbox/hooks/use-sandbox-mutations";

import { removeVerdict, storeVerdict } from "../api/cache";

export const useCreateVerdict = () =>
  useSandboxMutation(
    (client, body: CreateVerdict) => client.createVerdict(body),
    (queryClient, sandboxId, verdict) => storeVerdict(queryClient, sandboxId, verdict),
  );

export const useUpdateVerdict = () =>
  useSandboxMutation(
    (client, { verdictId, ...body }: UpdateVerdict & { verdictId: string }) => client.updateVerdict(verdictId, body),
    (queryClient, sandboxId, verdict) => storeVerdict(queryClient, sandboxId, verdict),
  );

export const useCancelVerdict = () =>
  useSandboxMutation(
    (client, verdictId: string) => client.cancelVerdict(verdictId),
    (queryClient, sandboxId, verdict) => storeVerdict(queryClient, sandboxId, verdict),
  );

export const useRunVerdict = () =>
  useSandboxMutation(
    (client, verdictId: string) => client.runVerdict(verdictId),
    (queryClient, sandboxId, verdict) => storeVerdict(queryClient, sandboxId, verdict),
  );

export const useRetryVerdict = () =>
  useSandboxMutation(
    (client, verdictId: string) => client.retryVerdict(verdictId),
    (queryClient, sandboxId, verdict) => storeVerdict(queryClient, sandboxId, verdict),
  );

export const useDeleteVerdict = () =>
  useSandboxMutation(
    (client, verdictId: string) => client.deleteVerdict(verdictId),
    (queryClient, sandboxId, _verdict, verdictId) => removeVerdict(queryClient, sandboxId, verdictId),
  );
