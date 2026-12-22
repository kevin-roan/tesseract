import { useMutation } from "@tanstack/react-query";

import { showToast } from "@/components/ui/toast";
import { describeError } from "@/features/sandbox/utils/errors";

import { pickAndSend } from "../services/files";
import { TAILDROP_COPY } from "../utils/content";
import { useComputerPeer } from "./use-computer-peer";

/** "Send file" for the active computer, when it is a peer on the phone's tailnet that Taildrop can reach. */
export function useSendFile() {
  const { peerId, name: target } = useComputerPeer();

  const send = useMutation({
    mutationFn: async () => (peerId ? pickAndSend(peerId, (name) => showToast({ message: TAILDROP_COPY.sending(name), tone: "info" })) : null),
    onSuccess: (name) => {
      if (name) showToast({ message: TAILDROP_COPY.sent(name, target), tone: "success" });
    },
    onError: (error) => showToast({ message: describeError(error), tone: "danger" }),
  });

  return {
    available: peerId !== null,
    subtitle: TAILDROP_COPY.sendFileSubtitle(target),
    send: send.mutate,
    sending: send.isPending,
  };
}
