import { useCallback } from "react";
import { useMutation } from "@tanstack/react-query";

import { showToast } from "@/components/ui/toast";
import { useSandboxLink } from "@/features/sandbox/hooks/use-sandbox-events";
import { describeError } from "@/features/sandbox/utils/errors";
import { shareUri, useComputerPeer } from "@/features/taildrop";
import { useTailnetStatus } from "@/features/tailnet";
import { createLogger } from "@/lib/logger";

import { sendLogReport, writeLogReport } from "../services/device-logs";
import type { AboutInfo } from "../utils/about";
import { ABOUT_COPY } from "../utils/constants";
import { logFileName, logReportHeader } from "../utils/logs";

const log = createLogger("diagnostics");

/** Settings › About: sends the on-device log to the active computer with Taildrop, or shares it elsewhere. */
export function useDeviceLogs(info: AboutInfo) {
  const { peerId, name: computer } = useComputerPeer();
  const tailnet = useTailnetStatus();
  const link = useSandboxLink();

  const prepare = useCallback(() => {
    const now = new Date();
    log.info("log report", { computer, link });
    return {
      name: logFileName(info.platform, now),
      header: logReportHeader(info, { computer: computer || null, link, tailnet, now }),
    };
  }, [computer, info, link, tailnet]);

  const send = useMutation({
    mutationFn: async () => {
      if (!peerId) throw new Error(ABOUT_COPY.logsNoComputer);
      const { name, header } = prepare();
      return sendLogReport(peerId, name, header);
    },
    onSuccess: (name) => showToast({ message: ABOUT_COPY.logsSent(name, computer), tone: "success" }),
    onError: (error) => showToast({ message: describeError(error), tone: "danger" }),
  });

  const share = useMutation({
    mutationFn: async () => {
      const { name, header } = prepare();
      const report = writeLogReport(name, header);
      await shareUri(report.uri, report.name);
    },
    onError: (error) => showToast({ message: describeError(error), tone: "danger" }),
  });

  return {
    canSend: peerId !== null,
    sendSubtitle: peerId ? ABOUT_COPY.logsSendSubtitle(computer) : ABOUT_COPY.logsNoComputer,
    send: send.mutate,
    sending: send.isPending,
    share: share.mutate,
    sharing: share.isPending,
  };
}
