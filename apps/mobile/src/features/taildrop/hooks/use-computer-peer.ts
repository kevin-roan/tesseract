import { useMemo } from "react";

import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";
import { peerForHost, useTailnetStatus } from "@/features/tailnet";

import { hostOfUrl } from "../utils/files";

/** The active computer as a Taildrop target: its tailnet peer when it is online, and the name to show for it. */
export function useComputerPeer() {
  const sandbox = useActiveSandbox();
  const status = useTailnetStatus();
  const peer = useMemo(() => {
    if (status?.state !== "running" || !sandbox) return null;
    const host = hostOfUrl(sandbox.baseUrl);
    const match = host ? peerForHost(status.peers, host) : null;
    return match?.id && match.online ? match : null;
  }, [status, sandbox]);
  return { peerId: peer?.id ?? null, name: sandbox?.name ?? peer?.hostName ?? "" };
}
