import { useMemo } from "react";
import { useMutation } from "@tanstack/react-query";

import { showToast } from "@/components/ui/toast";
import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";
import { describeError } from "@/features/sandbox/utils/errors";
import { peerForHost, useTailnetStatus } from "@/features/tailnet";

import { pickAndSend } from "../services/files";
import { TAILDROP_COPY } from "../utils/content";
import { hostOfUrl } from "../utils/files";

/** "Send file" for the active computer, when it is a peer on the phone's tailnet that Taildrop can reach. */
export function useSendFile() {
  const sandbox = useActiveSandbox();
  const status = useTailnetStatus();
  const peer = useMemo(() => {
    if (status?.state !== "running" || !sandbox) return null;
    const host = hostOfUrl(sandbox.baseUrl);
    const match = host ? peerForHost(status.peers, host) : null;
    return match?.id && match.online ? match : null;
  }, [status, sandbox]);
  const target = sandbox?.name ?? peer?.hostName ?? "";

  const send = useMutation({
    mutationFn: async () => (peer?.id ? pickAndSend(peer.id, (name) => showToast({ message: TAILDROP_COPY.sending(name), tone: "info" })) : null),
    onSuccess: (name) => {
      if (name) showToast({ message: TAILDROP_COPY.sent(name, target), tone: "success" });
    },
    onError: (error) => showToast({ message: describeError(error), tone: "danger" }),
  });

  return {
    available: peer !== null,
    subtitle: TAILDROP_COPY.sendFileSubtitle(target),
    send: send.mutate,
    sending: send.isPending,
  };
}
