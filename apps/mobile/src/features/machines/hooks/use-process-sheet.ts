import { useRef, useState } from "react";
import type { ProcessInfo } from "@tesseract/protocol";

import { useConfirmedStop } from "@/features/sandbox/hooks/use-confirmed-stop";
import { useFixWithAi } from "@/features/sandbox/hooks/use-fix-with-ai";
import { useLogStream } from "@/features/sandbox/hooks/use-log-stream";
import { useOpenSite } from "@/features/sandbox/hooks/use-open-site";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useListeningPorts, useProcesses } from "@/features/sandbox/hooks/use-sandbox-queries";
import { processMeta } from "@/features/sandbox/utils/describe";
import { describeError } from "@/features/sandbox/utils/errors";
import { canFixProcess } from "@/features/sandbox/utils/fix-prompt";
import { commandLabel, isActiveProcess } from "@/features/sandbox/utils/projects";
import { processSite, siteLabel, siteUrl } from "@/features/sandbox/utils/sites";

/** One process with its live log and everything to do with it. Screens open only once the sheet is gone. */
export function useProcessSheet() {
  const nav = useSandboxNavigation();
  const [openId, setOpenId] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const process = (useProcesses().data ?? []).find(({ id }) => id === openId) ?? null;
  const ports = useListeningPorts().data?.ports;
  const log = useLogStream(visible && process ? { kind: "process", id: process.id } : null);
  const stop = useConfirmedStop();
  const site = useOpenSite();
  const fix = useFixWithAi();

  const closeThen = (action: () => void) => {
    pending.current = action;
    setVisible(false);
  };

  const active = process ? isActiveProcess(process) : false;
  const listening = process && active ? processSite(ports, process.id) : undefined;
  const url = listening ? siteUrl(listening) : null;
  const projectId = process?.projectId;

  return {
    open: (target: ProcessInfo) => {
      setOpenId(target.id);
      setVisible(true);
    },
    stop,
    error: fix.error,
    sheet: {
      visible,
      title: process?.name ?? "",
      command: process ? commandLabel(process.command) : "",
      meta: process ? processMeta(process) : "",
      lines: log.lines,
      error: site.error ?? fix.error ?? (stop.error ? describeError(stop.error) : log.error),
      siteLabel: listening ? siteLabel(listening) : "",
      stopping: process !== null && stop.stoppingId === process.id,
      fixing: process !== null && fix.pendingId === process.id,
      onSite: url ? () => site.open(url) : undefined,
      onProject: projectId ? () => closeThen(() => nav.project(projectId, process?.id)) : undefined,
      onFix: process && canFixProcess(process) ? () => closeThen(() => void fix.fixProcess(process)) : undefined,
      onStop: process && active ? () => stop.stop(process.id) : undefined,
      onClose: () => setVisible(false),
      onDismissed: () => {
        const action = pending.current;
        pending.current = null;
        action?.();
      },
    },
  };
}
