import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";
import { useSandboxIdentity, useSandboxStatus } from "@/features/sandbox/hooks/use-sandbox-queries";
import { isTailscaleIdentityMissing, profileView } from "@/features/sandbox/utils/profile";

/** Who this device is on the machine's tailnet. Only a sandbox is worth a hint when it does not say. */
export function useMachineIdentity() {
  const sandbox = useActiveSandbox();
  const identity = useSandboxIdentity().data;
  const status = useSandboxStatus().data;
  if (!sandbox || !identity) return null;
  const missing = isTailscaleIdentityMissing(identity);
  if (missing && status?.runtime !== "sandbox") return null;
  return { missing, person: profileView(identity, sandbox, status) };
}
